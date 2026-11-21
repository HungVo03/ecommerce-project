import EmbeddedPostgres from 'embedded-postgres';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes, createCipheriv, createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { hash as hashPassword } from 'argon2';
import { authenticator } from 'otplib';

import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

const backendDir = fileURLToPath(new URL('.', import.meta.url));

function killPort(port) {
  try {
    if (process.platform === 'win32') {
      const out = execSync(`netstat -ano | findstr :${port} | findstr LISTENING`, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] });
      const lines = out.trim().split('\n');
      for (const line of lines) {
        const parts = line.trim().split(/\s+/);
        const pid = parts[parts.length - 1];
        if (pid && pid !== '0' && pid !== String(process.pid)) {
          try { execSync(`taskkill /F /PID ${pid}`, { stdio: 'ignore' }); } catch {}
        }
      }
    }
  } catch {}
}

killPort(55432);
killPort(3001);

console.log('----------------------------------------------------');
console.log('🍃 VÉRITÉ Swiss Modern Luxury E-Commerce Backend 🍃');
console.log('----------------------------------------------------');
console.log('⚡ Initializing embedded PostgreSQL instance...');

const directory = await mkdtemp(join(tmpdir(), 'verite-dev-db-'));
const pg = new EmbeddedPostgres({
  databaseDir: join(directory, 'db'),
  user: 'postgres',
  password: 'test-local-only',
  port: 55432,
  persistent: true,
  autoRehydrateSymlinks: true,
  initdbFlags: ['--encoding=UTF8', '--locale=C'],
  onLog: () => {}
});

let apiProcess = null;

async function cleanup() {
  console.log('\n🛑 Shutting down backend and embedded database...');
  if (apiProcess) {
    try { apiProcess.kill(); } catch {}
  }
  try { await pg.stop(); } catch {}
  process.exit(0);
}

process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);

try {
  await pg.initialise();
  await pg.start();
  console.log('✓ Embedded PostgreSQL is running on port 55432');

  const client = pg.getPgClient();
  await client.connect();
  await client.query("SET client_encoding TO 'UTF8';");

  console.log('📦 Applying database schemas (001 - 008)...');
  await client.query(await readFile(new URL('../../database/001-access.sql', import.meta.url), 'utf8'));
  await client.query(await readFile(new URL('../../database/002-staff-management.sql', import.meta.url), 'utf8'));
  await client.query(await readFile(new URL('../../database/003-store-settings.sql', import.meta.url), 'utf8'));
  await client.query(await readFile(new URL('../../database/004-audit-ip.sql', import.meta.url), 'utf8'));
  await client.query(await readFile(new URL('../../database/005-catalog.sql', import.meta.url), 'utf8'));
  await client.query(await readFile(new URL('../../database/006-p0-core.sql', import.meta.url), 'utf8'));
  await client.query(await readFile(new URL('../../database/007-availability.sql', import.meta.url), 'utf8'));
  await client.query(await readFile(new URL('../../database/008-availability-scheduler.sql', import.meta.url), 'utf8'));
  console.log('✓ Schemas applied successfully');

  // Encryption setup
  const key = Buffer.from('0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef', 'hex');
  const iv = randomBytes(12);
  const secret = authenticator.generateSecret();
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  const storedMfa = [iv, cipher.getAuthTag(), encrypted].map(x => x.toString('base64')).join(':');

  console.log('🌱 Seeding initial accounts and store configuration...');
  // Store settings
  await client.query(`
    INSERT INTO store_settings (
      id, display_name, time_zone, pickup_enabled, delivery_enabled, hotline, delivery_fee_vnd, delivery_radius_km, overload_order_limit
    ) VALUES (
      'store_pasteur_01', 'VÉRITÉ Pasteur Atelier', 'Asia/Ho_Chi_Minh', true, true, '1900-888-999', 15000, 10, 50
    ) ON CONFLICT (id) DO NOTHING;
  `);

  // Staff & Customer Roles
  await client.query(`
    INSERT INTO staff_roles (id, name, permissions) VALUES
    ('admin', 'Tổng Quản Lý', ARRAY['staff.manage', 'settings.write', 'settings.read', 'audit.read', 'catalog.read', 'catalog.write', 'kitchen.read', 'kitchen.write', 'pos.sell', 'pos.receipt', 'cash.manage', 'inventory.read', 'inventory.write', 'orders.read', 'finance.read', 'pricing.promotions', 'cskh.manage', 'cms.manage', 'customer.portal']),
    ('cashier', 'Thu Ngân POS', ARRAY['pos.sell', 'pos.receipt', 'cash.manage', 'orders.read']),
    ('barista', 'Barista Bếp KDS', ARRAY['kitchen.read', 'kitchen.write']),
    ('inventory', 'Thủ Kho & Nguyên Liệu', ARRAY['inventory.read', 'inventory.write', 'catalog.read']),
    ('cskh', 'Chuyên Viên CSKH', ARRAY['care.read', 'care.write', 'orders.read']),
    ('customer', 'Khách Hàng Hội Viên', ARRAY['customer.portal', 'customer.profile', 'customer.coupons', 'customer.orders'])
    ON CONFLICT (id) DO NOTHING;
  `);

  // Staff & Customer Members
  const passwordHash = await hashPassword('test-password');
  const allPermissions = [
    'staff.manage', 'settings.write', 'settings.read', 'audit.read',
    'catalog.read', 'catalog.write', 'kitchen.read', 'kitchen.write',
    'pos.sell', 'pos.receipt', 'cash.manage', 'inventory.read',
    'inventory.write', 'orders.read', 'finance.read', 'pricing.promotions',
    'cskh.manage', 'cms.manage', 'customer.portal'
  ];

  await client.query(`
    INSERT INTO staff_members (id, username, display_name, password_hash, permissions, mfa_secret_encrypted)
    VALUES
      ('usr_manager_01', 'quan-ly', 'Nguyễn Văn Quản Lý', $1, $2, NULL),
      ('usr_cashier_01', 'thu-ngan', 'Trần Thị Thu Ngân', $1, ARRAY['pos.sell', 'pos.receipt', 'cash.manage', 'orders.read'], NULL),
      ('usr_barista_01', 'barista', 'Lê Hoàng Barista', $1, ARRAY['kitchen.read', 'kitchen.write'], NULL),
      ('usr_inventory_01', 'thu-kho', 'Phạm Minh Thủ Kho', $1, ARRAY['inventory.read', 'inventory.write', 'catalog.read'], NULL),
      ('usr_cskh_01', 'cskh', 'Đỗ Thị CSKH', $1, ARRAY['care.read', 'care.write', 'orders.read'], NULL),
      ('usr_customer_01', 'khach-hang', 'Nguyễn Hoàng Long', $1, ARRAY['customer.portal', 'customer.profile', 'customer.coupons', 'customer.orders'], NULL)
    ON CONFLICT (id) DO UPDATE SET mfa_secret_encrypted = NULL, password_hash = EXCLUDED.password_hash;
  `, [passwordHash, allPermissions]);

  // Categories
  await client.query(`
    INSERT INTO catalog_categories (id, name, slug, sort_order, active) VALUES
      ('cat_artisan_tea', 'Trà Thượng Hạng', 'tra-thuong-hang', 1, true),
      ('cat_milk_tea', 'Trà Sữa Nguyên Bản', 'tra-sua-nguyen-ban', 2, true),
      ('cat_cold_brew', 'Cold Brew & Tinh Khiết', 'cold-brew-tinh-khiet', 3, true)
    ON CONFLICT (id) DO NOTHING;
  `);

  // Products
  await client.query(`
    INSERT INTO catalog_products (id, name, slug, category_id, taste_description, active, suspended) VALUES
      ('prod_oolong', 'VÉRITÉ Grand Cru Oolong', 'verite-grand-cru-oolong', 'cat_artisan_tea', 'Hương hoa mộc lan thanh khiết, hậu vị ngọt sâu đậm nét khoáng chất thổ nhưỡng vùng cao.', true, false),
      ('prod_matcha', 'Ceremonial Uji Matcha', 'ceremonial-uji-matcha', 'cat_artisan_tea', 'Vị umami tròn đầy, đắng nhẹ tao nhã cùng bọt trà mịn như nhung chuẩn nghi thức Trà Đạo.', true, false),
      ('prod_milky_oolong', 'Trà Sữa Ô Long Nướng Thượng Uyển', 'tra-sua-o-long-nuong', 'cat_milk_tea', 'Lá trà rang chậm trên than hoa, hòa quyện cùng sữa tươi thanh trùng béo ngậy tự nhiên.', true, false),
      ('prod_jasmine', 'Bạch Trà Nhài Tuyết Sơn', 'bach-tra-nhai-tuyet-son', 'cat_artisan_tea', 'búp trà phủ lông tơ tuyết ướp đẫm nụ hoa nhài Tây Bắc bung nở lúc nửa đêm.', true, false),
      ('prod_coldbrew', 'Emerald Spring Cold Brew', 'emerald-spring-cold-brew', 'cat_cold_brew', 'Ủ lạnh 16 giờ trong tháp pha lê Thụy Sĩ, chiết xuất từng giọt tinh chất thanh mát.', true, false)
    ON CONFLICT (id) DO NOTHING;
  `);

  // Variants & Prices
  await client.query(`
    INSERT INTO catalog_variants (id, product_id, name, active, suspended) VALUES
      ('var_oolong_m', 'prod_oolong', 'Size M (Tiêu chuẩn)', true, false),
      ('var_oolong_l', 'prod_oolong', 'Size L (Lớn)', true, false),
      ('var_matcha_m', 'prod_matcha', 'Size M (Tiêu chuẩn)', true, false),
      ('var_matcha_l', 'prod_matcha', 'Size L (Lớn)', true, false),
      ('var_milky_m', 'prod_milky_oolong', 'Size M (Tiêu chuẩn)', true, false),
      ('var_milky_l', 'prod_milky_oolong', 'Size L (Lớn)', true, false),
      ('var_jasmine_m', 'prod_jasmine', 'Size M (Tiêu chuẩn)', true, false),
      ('var_jasmine_l', 'prod_jasmine', 'Size L (Lớn)', true, false),
      ('var_coldbrew_m', 'prod_coldbrew', 'Size M (Tiêu chuẩn)', true, false),
      ('var_coldbrew_l', 'prod_coldbrew', 'Size L (Lớn)', true, false)
    ON CONFLICT (id) DO NOTHING;
  `);

  await client.query(`
    INSERT INTO variant_prices (variant_id, amount_vnd) VALUES
      ('var_oolong_m', 65000), ('var_oolong_l', 79000),
      ('var_matcha_m', 75000), ('var_matcha_l', 89000),
      ('var_milky_m', 68000), ('var_milky_l', 82000),
      ('var_jasmine_m', 72000), ('var_jasmine_l', 86000),
      ('var_coldbrew_m', 69000), ('var_coldbrew_l', 85000)
    ON CONFLICT (variant_id) DO NOTHING;
  `);

  // Coupons
  await client.query(`
    INSERT INTO coupons (id, code, rule_type, percent_basis_points, amount_vnd, active) VALUES
      ('coup_1', 'SWISS10', 'PERCENT', 1000, NULL, true),
      ('coup_2', 'SWISS20', 'FIXED', NULL, 20000, true),
      ('coup_3', 'WELCOME', 'PERCENT', 1500, NULL, true)
    ON CONFLICT (id) DO NOTHING;
  `);

  // Ingredients for Inventory
  await client.query(`
    INSERT INTO ingredients (id, name, unit, on_hand) VALUES
      ('ing_oolong', 'Lá trà Ô Long Alishan Grand Cru', 'G', 8500),
      ('ing_matcha', 'Bột Ceremonial Uji Matcha A-Grade', 'G', 2400),
      ('ing_milk', 'Sữa tươi thanh trùng nguyên bản Đà Lạt', 'ML', 35000),
      ('ing_jasmine', 'Búp Bạch Trà Nhài Tuyết Sơn', 'G', 4200),
      ('ing_sugar', 'Nước đường mía thô hữu cơ', 'ML', 18000),
      ('ing_boba', 'Trân châu Hoàng Kim thủ công', 'G', 12000)
    ON CONFLICT (id) DO NOTHING;
  `);

  await client.end();
  console.log('✓ Seeding complete: Users, Menu, Coupons, Inventory are ready!');

  // Start API server
  console.log('\n🚀 Starting NestJS API server on port 3001...');
  apiProcess = spawn(process.execPath, ['dist/api.js'], {
    cwd: backendDir,
    env: {
      ...process.env,
      DATABASE_URL: 'postgres://postgres:test-local-only@127.0.0.1:55432/postgres',
      MFA_ENCRYPTION_KEY: key.toString('hex'),
      STORE_ID: 'store_pasteur_01',
      PORT: '3001',
      ALLOW_DEV_MFA: 'true',
      SKIP_MFA: 'true'
    },
    stdio: 'inherit'
  });

  apiProcess.on('exit', (code) => {
    console.log(`Backend API exited with code ${code}`);
    cleanup();
  });

} catch (err) {
  console.error('Fatal error starting dev backend:', err?.stack || err);
  await cleanup();
}
