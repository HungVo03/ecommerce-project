import EmbeddedPostgres from 'embedded-postgres';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm } from 'node:fs/promises';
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

const directory = join(backendDir, '.dev-pg-data');
const dbDir = join(directory, 'db');
await mkdir(directory, { recursive: true });
const isInitialized = existsSync(join(dbDir, 'PG_VERSION'));
if (isInitialized && existsSync(join(dbDir, 'postmaster.pid'))) {
  await rm(join(dbDir, 'postmaster.pid'), { force: true });
}
const pg = new EmbeddedPostgres({
  databaseDir: dbDir,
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
process.on('uncaughtException', (err) => {
  console.error('⚠️ Uncaught Exception in run-dev:', err);
});
process.on('unhandledRejection', (reason) => {
  console.error('⚠️ Unhandled Rejection in run-dev:', reason);
});

  const key = Buffer.from('0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef', 'hex');

  async function seedCareDemoData(dbClient) {
    const custCheck = await dbClient.query(`SELECT id FROM customers WHERE id = 'cust_seed_01'`);
    const custSeedId = custCheck.rows[0]?.id ?? null;

    const existingCases = (await dbClient.query(`SELECT count(*)::int AS n FROM care_cases`)).rows[0]?.n ?? 0;
    if (existingCases === 0) {
      const cskhAcc = await dbClient.query(`SELECT id FROM "Account" WHERE id = '1000000005'`);
      const cskhAccountId = cskhAcc.rows[0]?.id ?? null;
      const mgrAcc = await dbClient.query(`SELECT id FROM "Account" WHERE id = '1000000002'`);
      const managerAccountId = mgrAcc.rows[0]?.id ?? null;

      await dbClient.query(
        `INSERT INTO care_cases (id, order_id, customer_id, status, priority, assignee_id, due_at, version, created_at) VALUES
          ('case_101', NULL, $1, 'OPEN', 'HIGH', NULL, now() + interval '24 hours', 1, now() - interval '30 minutes'),
          ('case_104', NULL, NULL, 'OPEN', 'HIGH', $2, now() + interval '20 hours', 1, now() - interval '1 hour'),
          ('case_103', NULL, NULL, 'IN_PROGRESS', 'MEDIUM', $3, now() + interval '18 hours', 2, now() - interval '2 hours'),
          ('case_102', NULL, NULL, 'CLOSED', 'LOW', $3, now() + interval '48 hours', 3, now() - interval '1 day')
         ON CONFLICT (id) DO NOTHING`,
        [custSeedId, managerAccountId, cskhAccountId]
      );

      await dbClient.query(
        `INSERT INTO care_case_messages (id, case_id, actor_id, visibility, body, created_at) VALUES
          ('msg_seed_101_meta', 'case_101', NULL, 'META', '{"customerName":"Hoàng Long","phone":"0901234567","orderCode":"VRT-8812","stars":2}', now() - interval '30 minutes'),
          ('msg_seed_101_pub', 'case_101', NULL, 'PUBLIC', 'Trà Ô Long Sen Vàng giao đến bị đổ ra túi do nắp ly ép chưa kín viền, đá tan gần hết làm nhạt vị nguyên bản của trà Shan Tuyết.', now() - interval '29 minutes'),
          ('msg_seed_104_meta', 'case_104', NULL, 'META', '{"customerName":"Lê Thị Hương Trà","phone":"0934567112","orderCode":"VRT-8755","stars":1}', now() - interval '1 hour'),
          ('msg_seed_104_pub', 'case_104', NULL, 'PUBLIC', 'Khách yêu cầu 0% đường vì lý do sức khỏe kiêng ngọt, tuy nhiên Barista pha nhầm công thức chuẩn 100% đường.', now() - interval '59 minutes'),
          ('msg_seed_103_meta', 'case_103', NULL, 'META', '{"customerName":"Trần Quốc Tuấn","phone":"0912348899","orderCode":"VRT-8790","stars":3}', now() - interval '2 hours'),
          ('msg_seed_103_pub', 'case_103', NULL, 'PUBLIC', 'Giao trễ 25 phút so với thời gian hẹn trên hệ thống. Chất lượng đồ uống vẫn đạt chuẩn nhưng khách bị lỡ giờ tiếp khách.', now() - interval '119 minutes'),
          ('msg_seed_103_int', 'case_103', $1, 'INTERNAL', 'Đang liên hệ bên đối tác giao vận Ahamove để xác minh lý do ùn tắc và gọi xin lỗi khách.', now() - interval '115 minutes'),
          ('msg_seed_102_meta', 'case_102', NULL, 'META', '{"customerName":"Nguyễn Mai Anh","phone":"0988776655","orderCode":"VRT-8805","stars":5,"voucherCode":"VRT-THANKS"}', now() - interval '1 day'),
          ('msg_seed_102_pub', 'case_102', NULL, 'PUBLIC', 'Khách hàng khen ngợi hương vị kem sen tuyết bùi ngậy và mùi hương trà đậm đà tao nhã.', now() - interval '23 hours'),
          ('msg_seed_102_int', 'case_102', $1, 'INTERNAL', 'Đã gửi thư cảm ơn tri ân từ Trưởng Barista và tặng mã voucher VRT-THANKS giảm 10%.', now() - interval '22 hours')
         ON CONFLICT (id) DO NOTHING`,
        [cskhAccountId]
      );
    }

    const existingPrivacy = (await dbClient.query(`SELECT count(*)::int AS n FROM privacy_requests`)).rows[0]?.n ?? 0;
    if (existingPrivacy === 0) {
      await dbClient.query(
        `INSERT INTO privacy_requests (id, customer_id, request_type, status, encrypted_contact, version, created_at, updated_at) VALUES
          ('prv_101', $1, 'DATA_EXPORT', 'COMPLETED', '0901234567 / long.hoang@verite.vn', 2, now() - interval '1 day', now() - interval '22 hours'),
          ('prv_102', NULL, 'DELETE', 'PROCESSING', '0977889900 / dat.nv@agency.vn', 1, now() - interval '4 hours', now() - interval '4 hours'),
          ('prv_103', NULL, 'RECTIFY', 'PROCESSING', '0934567112', 1, now() - interval '2 hours', now() - interval '2 hours')
         ON CONFLICT (id) DO NOTHING`,
        [custSeedId]
      );
    }
  }

try {
  if (!isInitialized) {
    await pg.initialise();
  }
  await pg.start();
  console.log(`✓ Embedded PostgreSQL is running on port 55432 (${isInitialized ? 'existing data' : 'fresh init'})`);

  if (isInitialized) {
    // Nâng cấp DB cũ: 013 và 014 là migration idempotent cho phân quyền & bảng Account.
    const upgrade = pg.getPgClient();
    await upgrade.connect();
    try {
      await upgrade.query("SET client_encoding TO 'UTF8';");
      await upgrade.query(await readFile(new URL('../../database/013-role-management.sql', import.meta.url), 'utf8'));
      const hasCustCol = (await upgrade.query(`SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'Account' AND column_name = 'customer_id') AS ok`)).rows[0]?.ok;
      if (hasCustCol) {
        await upgrade.query(await readFile(new URL('../../database/014-account-password-drop-role.sql', import.meta.url), 'utf8'));
      }
      await upgrade.query(await readFile(new URL('../../database/015-account-10digit-id-drop-customer-id.sql', import.meta.url), 'utf8'));
      await upgrade.query(await readFile(new URL('../../database/016-role-admin-full-permissions.sql', import.meta.url), 'utf8'));
      await seedCareDemoData(upgrade);
    } finally {
      await upgrade.end();
    }
  }

  if (!isInitialized) {
    const client = pg.getPgClient();
    await client.connect();
    await client.query("SET client_encoding TO 'UTF8';");

    console.log('📦 Applying database schemas (001 - 012)...');
    await client.query(await readFile(new URL('../../database/001-access.sql', import.meta.url), 'utf8'));
    await client.query(await readFile(new URL('../../database/002-staff-management.sql', import.meta.url), 'utf8'));
    await client.query(await readFile(new URL('../../database/003-store-settings.sql', import.meta.url), 'utf8'));
    await client.query(await readFile(new URL('../../database/004-audit-ip.sql', import.meta.url), 'utf8'));
    await client.query(await readFile(new URL('../../database/005-catalog.sql', import.meta.url), 'utf8'));
    await client.query(await readFile(new URL('../../database/006-p0-core.sql', import.meta.url), 'utf8'));
    await client.query(await readFile(new URL('../../database/007-availability.sql', import.meta.url), 'utf8'));
    await client.query(await readFile(new URL('../../database/008-availability-scheduler.sql', import.meta.url), 'utf8'));
    await client.query(await readFile(new URL('../../database/009-promotions-rule-engine.sql', import.meta.url), 'utf8'));
    await client.query(await readFile(new URL('../../database/010-performance-indexes.sql', import.meta.url), 'utf8'));
    await client.query(await readFile(new URL('../../database/011-google-drive-media.sql', import.meta.url), 'utf8'));
    await client.query(await readFile(new URL('../../database/012-account.sql', import.meta.url), 'utf8'));
    await client.query(await readFile(new URL('../../database/013-role-management.sql', import.meta.url), 'utf8'));
    await client.query(await readFile(new URL('../../database/014-account-password-drop-role.sql', import.meta.url), 'utf8'));
    await client.query(await readFile(new URL('../../database/015-account-10digit-id-drop-customer-id.sql', import.meta.url), 'utf8'));
    await client.query(await readFile(new URL('../../database/016-role-admin-full-permissions.sql', import.meta.url), 'utf8'));
    console.log('✓ Schemas applied successfully');

    // Encryption setup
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
    ('role_admin', 'Tổng Quản Lý', ARRAY['pos.sell', 'pos.receipt', 'cash.manage', 'finance.read', 'orders.read', 'kitchen.read', 'kitchen.write', 'catalog.read', 'catalog.write', 'inventory.read', 'inventory.write', 'pricing.promotions', 'pricing.manage', 'reports.read', 'reports.export', 'care.read', 'care.write', 'cskh.manage', 'privacy.manage', 'cms.write', 'cms.manage', 'staff.manage', 'settings.read', 'settings.write', 'audit.read', 'customer.portal']),
    ('role_manager', 'Quản Lý Cửa Hàng', ARRAY['staff.manage', 'settings.write', 'settings.read', 'audit.read', 'catalog.read', 'catalog.write', 'kitchen.read', 'kitchen.write', 'pos.sell', 'pos.receipt', 'cash.manage', 'inventory.read', 'inventory.write', 'orders.read', 'finance.read', 'pricing.promotions', 'cskh.manage']),
    ('role_cashier', 'Thu Ngân POS', ARRAY['pos.sell', 'pos.receipt', 'cash.manage', 'orders.read']),
    ('role_barista', 'Barista Pha Chế', ARRAY['kitchen.read', 'kitchen.write']),
    ('role_inventory', 'Thủ Kho / Vật Tư', ARRAY['inventory.read', 'inventory.write', 'catalog.read']),
    ('role_cskh', 'Chăm Sóc CSKH', ARRAY['care.read', 'care.write', 'orders.read']),
    ('staff', 'Nhân Viên', ARRAY['pos.sell', 'orders.read']),
    ('role_customer', 'Khách Hàng Hội Viên', ARRAY['customer.portal', 'customer.profile', 'customer.coupons', 'customer.orders'])
    ON CONFLICT (id) DO UPDATE SET permissions = EXCLUDED.permissions, name = EXCLUDED.name;
  `);
  await client.query(`UPDATE staff_roles SET is_system = true`);

  // Specific role accounts seeding
  const adminUsername = process.env.DEV_ADMIN_USERNAME || 'admin';
  const adminPassword = process.env.DEV_ADMIN_PASSWORD || 'Admin@Verite2026!';
  if (adminPassword.length < 12) throw new Error('DEV_ADMIN_PASSWORD must contain at least 12 characters');
  const passwordHash = await hashPassword(adminPassword);

  // 1. Manager (Tổng Quản Lý)
  await client.query(`INSERT INTO "Account" (id,username,display_name,password,password_hash,permissions)
    VALUES ('1000000002',$1,'Tổng Quản Lý',$2,$3,ARRAY['pos.sell','pos.receipt','cash.manage','finance.read','orders.read','kitchen.read','kitchen.write','catalog.read','catalog.write','inventory.read','inventory.write','pricing.promotions','pricing.manage','reports.read','reports.export','care.read','care.write','cskh.manage','privacy.manage','cms.write','cms.manage','staff.manage','settings.read','settings.write','audit.read'])
    ON CONFLICT (id) DO UPDATE SET password = EXCLUDED.password, password_hash = EXCLUDED.password_hash, permissions = EXCLUDED.permissions, username = EXCLUDED.username`,
    [adminUsername, adminPassword, passwordHash]);
  await client.query(`INSERT INTO staff_member_roles (staff_id, role_id) VALUES ('1000000002', 'role_admin') ON CONFLICT DO NOTHING`);

  await client.query(`INSERT INTO "Account" (id,username,display_name,password,password_hash,permissions)
    VALUES ('1000000008','quan-ly','Nguyễn Văn Quản Lý',$1,$2,ARRAY['staff.manage','settings.write','settings.read','audit.read','catalog.read','catalog.write','kitchen.read','kitchen.write','pos.sell','pos.receipt','cash.manage','inventory.read','inventory.write','orders.read','finance.read','pricing.manage','care.read','care.write','cms.write'])
    ON CONFLICT (id) DO UPDATE SET password = EXCLUDED.password, password_hash = EXCLUDED.password_hash, permissions = EXCLUDED.permissions, username = EXCLUDED.username`,
    [adminPassword, passwordHash]);
  await client.query(`INSERT INTO staff_member_roles (staff_id, role_id) VALUES ('1000000008', 'role_manager') ON CONFLICT (staff_id, role_id) DO NOTHING`);

  // 2. Cashier (Thu Ngân POS)
  await client.query(`INSERT INTO "Account" (id,username,display_name,password,password_hash,permissions)
    VALUES ('1000000004','thu-ngan','Trần Thị Thu Ngân',$1,$2,ARRAY['pos.sell','pos.receipt','cash.manage','orders.read'])
    ON CONFLICT (id) DO UPDATE SET password = EXCLUDED.password, password_hash = EXCLUDED.password_hash, permissions = EXCLUDED.permissions`,
    [adminPassword, passwordHash]);
  await client.query(`INSERT INTO staff_member_roles (staff_id, role_id) VALUES ('1000000004', 'role_cashier') ON CONFLICT DO NOTHING`);

  // 3. Barista (Pha Chế KDS)
  await client.query(`INSERT INTO "Account" (id,username,display_name,password,password_hash,permissions)
    VALUES ('1000000003','barista','Lê Hoàng Barista',$1,$2,ARRAY['kitchen.read','kitchen.write'])
    ON CONFLICT (id) DO UPDATE SET password = EXCLUDED.password, password_hash = EXCLUDED.password_hash, permissions = EXCLUDED.permissions`,
    [adminPassword, passwordHash]);
  await client.query(`INSERT INTO staff_member_roles (staff_id, role_id) VALUES ('1000000003', 'role_barista') ON CONFLICT DO NOTHING`);

  // 4. Inventory (Thủ Kho)
  await client.query(`INSERT INTO "Account" (id,username,display_name,password,password_hash,permissions)
    VALUES ('1000000007','thu-kho','Phạm Minh Thủ Kho',$1,$2,ARRAY['inventory.read','inventory.write','catalog.read'])
    ON CONFLICT (id) DO UPDATE SET password = EXCLUDED.password, password_hash = EXCLUDED.password_hash, permissions = EXCLUDED.permissions`,
    [adminPassword, passwordHash]);
  await client.query(`INSERT INTO staff_member_roles (staff_id, role_id) VALUES ('1000000007', 'role_inventory') ON CONFLICT DO NOTHING`);

  // 5. CSKH (Chăm Sóc Khách Hàng)
  await client.query(`INSERT INTO "Account" (id,username,display_name,password,password_hash,permissions)
    VALUES ('1000000005','cskh','Đỗ Thị CSKH',$1,$2,ARRAY['care.read','care.write','orders.read'])
    ON CONFLICT (id) DO UPDATE SET password = EXCLUDED.password, password_hash = EXCLUDED.password_hash, permissions = EXCLUDED.permissions`,
    [adminPassword, passwordHash]);
  await client.query(`INSERT INTO staff_member_roles (staff_id, role_id) VALUES ('1000000005', 'role_cskh') ON CONFLICT DO NOTHING`);

  // 6. Staff (Nhân Viên Vận Hành Chung)
  await client.query(`INSERT INTO "Account" (id,username,display_name,password,password_hash,permissions)
    VALUES ('1000000009','nhan-vien','Nguyễn Văn Nhân Viên',$1,$2,ARRAY['pos.sell','orders.read'])
    ON CONFLICT (id) DO UPDATE SET password = EXCLUDED.password, password_hash = EXCLUDED.password_hash, permissions = EXCLUDED.permissions`,
    [adminPassword, passwordHash]);
  await client.query(`INSERT INTO staff_member_roles (staff_id, role_id) VALUES ('1000000009', 'staff') ON CONFLICT DO NOTHING`);

  // 7. Customer (Khách Hàng Hội Viên)
  await client.query(`INSERT INTO "Account" (id,username,display_name,password,password_hash,phone,permissions)
    VALUES ('1000000006','khach-hang','Nguyễn Hoàng Long',$1,$2,'0901234567',ARRAY['customer.portal'])
    ON CONFLICT (id) DO UPDATE SET password = EXCLUDED.password, password_hash = EXCLUDED.password_hash, permissions = EXCLUDED.permissions`,
    [adminPassword, passwordHash]);
  await client.query(`INSERT INTO customers (id, display_name, account_id) VALUES ('cust_seed_01', 'Nguyễn Hoàng Long', '1000000006') ON CONFLICT (id) DO UPDATE SET account_id = EXCLUDED.account_id`);
  await client.query(`INSERT INTO staff_member_roles (staff_id, role_id) VALUES ('1000000006', 'role_customer') ON CONFLICT DO NOTHING`);
  await client.query(`SELECT setval('account_id_seq', GREATEST(1000000009, COALESCE((SELECT max(id::bigint) FROM "Account" WHERE id ~ '^[0-9]{10}$'), 1000000000)), true)`);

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

  // Modifier Groups & Options
  await client.query(`
    INSERT INTO catalog_modifier_groups (id, product_id, name, min_selections, max_selections, sort_order, active) VALUES
      ('grp_sugar_oolong', 'prod_oolong', 'Mức Độ Ngọt', 1, 1, 1, true),
      ('grp_ice_oolong', 'prod_oolong', 'Mức Độ Đá / Nhiệt', 1, 1, 2, true),
      ('grp_top_oolong', 'prod_oolong', 'Topping Chọn Thêm', 0, 3, 3, true)
    ON CONFLICT (id) DO NOTHING;
  `);

  await client.query(`
    INSERT INTO catalog_modifier_options (id, group_id, name, is_default, active, suspended) VALUES
      ('opt_s0', 'grp_sugar_oolong', '0% Đường', false, true, false),
      ('opt_s30', 'grp_sugar_oolong', '30% Đường', false, true, false),
      ('opt_s50', 'grp_sugar_oolong', '50% Đường', true, true, false),
      ('opt_s70', 'grp_sugar_oolong', '70% Đường', false, true, false),
      ('opt_s100', 'grp_sugar_oolong', '100% Đường', false, true, false),
      ('opt_sg_0', 'grp_sugar_oolong', '0% Đường Mộc', false, true, false),
      ('opt_sg_30', 'grp_sugar_oolong', '30% Đường Mộc', false, true, false),
      ('opt_sg_50', 'grp_sugar_oolong', '50% Đường Mộc', false, true, false),
      ('opt_sg_70', 'grp_sugar_oolong', '70% Đường Mộc', false, true, false),
      ('opt_sg_100', 'grp_sugar_oolong', '100% Đường Mộc', false, true, false),
      ('opt_ice_hot', 'grp_ice_oolong', 'Ấm nóng', false, true, false),
      ('opt_ice_none', 'grp_ice_oolong', 'Không đá', false, true, false),
      ('opt_ice_0', 'grp_ice_oolong', 'Không đá', false, true, false),
      ('opt_ice_50', 'grp_ice_oolong', '50% Đá', true, true, false),
      ('opt_ice_70', 'grp_ice_oolong', '70% Đá', false, true, false),
      ('opt_ice_100', 'grp_ice_oolong', '100% Đá', false, true, false),
      ('opt_pearl', 'grp_top_oolong', 'Trân Châu Hoàng Kim', false, true, false),
      ('opt_cheese', 'grp_top_oolong', 'Kem Phô Mai Cheese', false, true, false),
      ('opt_coconut_jelly', 'grp_top_oolong', 'Thạch Dừa Giòn', false, true, false),
      ('opt_grass_jelly', 'grp_top_oolong', 'Sương Sáo Thảo Mộc', false, true, false),
      ('opt_top_sen', 'grp_top_oolong', 'Hạt Sen Tươi Mộc', false, true, false),
      ('opt_top_kem_sen', 'grp_top_oolong', 'Kem Sen Tuyết Macchiato', false, true, false),
      ('opt_top_tc_hk', 'grp_top_oolong', 'Trân Châu Hoàng Kim Thủ Công', false, true, false),
      ('opt_top_suong_sao', 'grp_top_oolong', 'Sương Sáo Cổ Thụ', false, true, false),
      ('opt_top_thach_nhai', 'grp_top_oolong', 'Thạch Lục Trà Nhài Tây Bắc', false, true, false)
    ON CONFLICT (id) DO NOTHING;
  `);

  await client.query(`
    INSERT INTO modifier_prices (option_id, amount_vnd) VALUES
      ('opt_pearl', 10000),
      ('opt_cheese', 12000),
      ('opt_coconut_jelly', 8000),
      ('opt_grass_jelly', 8000),
      ('opt_top_sen', 12000),
      ('opt_top_kem_sen', 15000),
      ('opt_top_tc_hk', 10000),
      ('opt_top_suong_sao', 10000),
      ('opt_top_thach_nhai', 10000)
    ON CONFLICT (option_id) DO NOTHING;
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

    await seedCareDemoData(client);
    await client.end();
    console.log('✓ Seeding complete: Users, Menu, Coupons, Inventory are ready!');
  }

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
    stdio: ['ignore', 'inherit', 'inherit']
  });

  apiProcess.on('exit', (code) => {
    console.log(`Backend API exited with code ${code}`);
    cleanup();
  });

} catch (err) {
  console.error('Fatal error starting dev backend:', err?.stack || err);
  await cleanup();
}
