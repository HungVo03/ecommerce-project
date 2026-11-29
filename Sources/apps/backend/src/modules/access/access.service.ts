import { HttpException, Injectable } from '@nestjs/common';
import { createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { hash as hashPassword, verify } from 'argon2';
import { authenticator } from 'otplib';
import { AccessRepository, Staff } from './access.repository';
import { publicSettings } from './public-settings';
import { StoreHour } from './sales-policy';
import type { PoolClient } from 'pg';
import { ALL_PERMISSION_CODES, PERMISSION_CATALOG, formatPermissionLabel } from './permission-catalog';

const hash = (value: string): string => createHash('sha256').update(value).digest('hex');
const randomToken = (): string => randomBytes(32).toString('base64url');
const csrfToken = (token: string): string => {
  const secret = process.env.MFA_ENCRYPTION_KEY || 'staff-session-csrf-secret';
  return createHmac('sha256', secret).update(token).digest('base64url');
};
const invalid = (): HttpException => new HttpException({ error: { code: 'AUTH_INVALID', message: 'Thông tin đăng nhập không hợp lệ.' } }, 401);
export type LoginInput = { username: string; password: string } | { mfaChallengeId: string; mfaCode: string };
export type MemberInput = { memberId: string | null; username: string; displayName: string; roleIds: string[]; active: boolean; expectedVersion: number | null; password?: string; email?: string | null; phone?: string | null; permissions?: string[] };
export type RoleInput = { roleId: string | null; name: string; description: string; permissions: string[]; expectedVersion: number | null };
export type CustomerAccountInput = { memberId: string | null; username: string; displayName: string; active: boolean; expectedVersion: number | null; password?: string; email?: string | null; phone?: string | null };
export type StoreSettingsInput = {expectedVersion: number; displayName: string; timeZone: string; pickupEnabled: boolean; deliveryEnabled: boolean; hotline: string; deliveryFeeVnd: number; deliveryRadiusKm: number; overloadOrderLimit: number; hours: {dayOfWeek: number; opensAt: string; closesAt: string}[]; customConfig?: Record<string, unknown>};
export type SalesSettings = {version: number; timeZone: string; pickupEnabled: boolean; deliveryEnabled: boolean; deliveryFeeVnd: number; freeDeliveryThreshold: number | null; hours: StoreHour[]};

const PERMISSION_IMPLICATIONS: Record<string, string[]> = {
  'payments.read': ['finance.read', 'cash.manage'],
  'finance.read': ['cash.manage'],
  'pricing.promotions': ['pricing.manage'],
  'catalog.read': ['catalog.write'],
  'inventory.read': ['inventory.write'],
  'kitchen.read': ['kitchen.write'],
  'fulfillment.write': ['kitchen.write', 'pos.sell'],
  'care.read': ['care.write', 'cskh.manage'],
  'care.write': ['cskh.manage'],
  'crm.read': ['care.read', 'care.write', 'cskh.manage'],
  'crm.identity.manage': ['care.write', 'cskh.manage'],
  'privacy.read': ['privacy.manage', 'care.read', 'cskh.manage'],
  'settings.read': ['settings.write'],
  'reports.read': ['reports.export'],
  'reports.analytics': ['reports.read', 'reports.export'],
  'reports.finance': ['reports.read', 'reports.export', 'finance.read'],
  'reports.inventory': ['reports.read', 'reports.export', 'inventory.read'],
  'reports.customers': ['reports.read', 'reports.export', 'care.read', 'cskh.manage'],
  'reports.care': ['reports.read', 'reports.export', 'care.read', 'cskh.manage'],
};

export function hasPermission(permissions: string[], required: string): boolean {
  if (permissions.includes(required) || permissions.includes('*')) return true;
  const impliedBy = PERMISSION_IMPLICATIONS[required];
  if (impliedBy?.some(p => permissions.includes(p))) return true;
  if (required.startsWith('cms.')) {
    if (permissions.includes('cms.*')) return true;
    if (required === 'cms.publish') return permissions.includes('cms.manage');
    return permissions.includes('cms.write') || permissions.includes('cms.manage');
  }
  return false;
}

function normalizeRoleId(role: string): string {
  const lower = role.toLowerCase();
  if (lower === 'customer') return 'role_customer';
  if (lower === 'admin') return 'role_admin';
  if (lower === 'manager') return 'role_manager';
  return lower.startsWith('role_') ? role : `role_${lower}`;
}

@Injectable()
export class AccessService {
  constructor(private readonly repository: AccessRepository) {}

  /** Locks and reads the settings used for a transactional quote or order. */
  async readSalesSettings(client: PoolClient): Promise<SalesSettings> {
    const storeId = process.env.STORE_ID;
    if (!storeId) throw new Error('STORE_ID is required');
    const result = await client.query<{version: number; time_zone: string; pickup_enabled: boolean; delivery_enabled: boolean; delivery_fee_vnd: number; hours: StoreHour[]; custom_config: Record<string, unknown>}>(
      'SELECT version,time_zone,pickup_enabled,delivery_enabled,delivery_fee_vnd,hours,custom_config FROM store_settings WHERE id=$1 FOR SHARE', [storeId]);
    const row = result.rows[0];
    if (!row) throw new HttpException({error:{code:'NOT_FOUND',message:'Không tìm thấy cấu hình cửa hàng.'}},404);
    const threshold = row.custom_config?.freeDeliveryThreshold;
    return {version: row.version, timeZone: row.time_zone, pickupEnabled: row.pickup_enabled, deliveryEnabled: row.delivery_enabled,
      deliveryFeeVnd: row.delivery_fee_vnd, freeDeliveryThreshold: Number.isSafeInteger(threshold) && Number(threshold) >= 0 ? Number(threshold) : null, hours: row.hours};
  }

  /** Reads the explicitly public subset of the store configuration. */
  async readPublicStoreSettings(): Promise<object> {
    const storeId = process.env.STORE_ID;
    if (!storeId) throw new Error('STORE_ID is required');
    const settings = await this.repository.readStoreSettings(storeId);
    if (!settings) throw new HttpException({error:{code:'NOT_FOUND',message:'Không tìm thấy cấu hình cửa hàng.'}},404);
    return publicSettings(settings as Record<string, unknown>);
  }

  /** Verifies a live staff session and the requested permission. */
  async requirePermission(token: string, permission: string): Promise<void> {
    const staff = /^[A-Za-z0-9_-]{43}$/.test(token) ? await this.repository.findSessionStaff(hash(token)) : undefined;
    if (!staff) throw new HttpException({error:{code:'UNAUTHENTICATED',message:'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.'}},401);
    if (!hasPermission(staff.permissions, permission)) {
      throw new HttpException({
        error: {
          code: 'FORBIDDEN',
          message: `Bạn không đủ quyền thực hiện thao tác này. Cần quyền: ${formatPermissionLabel(permission)}.`,
          requiredPermission: permission,
        }
      }, 403);
    }
  }

  /** Verifies a live staff session and returns the staff record. */
  async getSessionStaff(token: string): Promise<Staff> {
    const staff = /^[A-Za-z0-9_-]{43}$/.test(token) ? await this.repository.findSessionStaff(hash(token)) : undefined;
    if (!staff) throw new HttpException({error:{code:'UNAUTHENTICATED',message:'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.'}},401);
    return staff;
  }

  /** Verifies session, CSRF and permission for a state-changing command. */
  async authorizeWrite(client:import('pg').PoolClient, token:string, csrf:string, permission:string): Promise<string> {
    const staff = /^[A-Za-z0-9_-]{43}$/.test(token) ? (await client.query<Staff>(`SELECT m.*, ARRAY(SELECT DISTINCT p FROM (
      SELECT unnest(m.permissions) AS p UNION ALL SELECT unnest(r.permissions) FROM staff_member_roles mr
      JOIN staff_roles r ON r.id=mr.role_id WHERE mr.staff_id=m.id) permissions) AS permissions
      FROM staff_sessions s JOIN "Account" m ON m.id=s.staff_id
      WHERE s.token_hash=$1 AND s.expires_at>now() AND m.active FOR UPDATE OF m`, [hash(token)])).rows[0] : undefined;
    if (!staff) throw new HttpException({error:{code:'UNAUTHENTICATED',message:'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.'}},401);
    const expected = Buffer.from(csrfToken(token)); const actual = Buffer.from(csrf);
    if (actual.length !== expected.length || !timingSafeEqual(actual,expected)) {
      throw new HttpException({error:{code:'FORBIDDEN',message:'Phiên thao tác không hợp lệ (lỗi xác thực CSRF). Vui lòng tải lại trang và thử lại.'}},403);
    }
    if (!hasPermission(staff.permissions, permission)) {
      throw new HttpException({
        error: {
          code: 'FORBIDDEN',
          message: `Bạn không đủ quyền thực hiện thao tác này. Cần quyền: ${formatPermissionLabel(permission)}.`,
          requiredPermission: permission,
        }
      }, 403);
    }
    return staff.id;
  }

  /** Saves the specified settings with optimistic concurrency and an audit entry. */
  async saveStoreSettings(token: string, csrf: string, input: StoreSettingsInput, requestId: string, ip: string | undefined): Promise<object> {
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw new HttpException({error:{code:'UNAUTHENTICATED',message:'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.'}}, 401);
    const expected = Buffer.from(csrfToken(token)); const actual = Buffer.from(csrf);
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) throw new HttpException({error:{code:'FORBIDDEN',message:'Phiên thao tác không hợp lệ (lỗi xác thực CSRF). Vui lòng tải lại trang và thử lại.'}},403);
    const storeId = process.env.STORE_ID;
    if (!storeId) throw new Error('STORE_ID is required');
    return this.repository.transaction(async client => {
      const actorResult = await client.query<Staff>(`SELECT m.*, ARRAY(SELECT DISTINCT p FROM (
        SELECT unnest(m.permissions) AS p UNION ALL SELECT unnest(r.permissions) FROM staff_member_roles mr
        JOIN staff_roles r ON r.id=mr.role_id WHERE mr.staff_id=m.id) permissions) AS permissions
        FROM staff_sessions s JOIN "Account" m ON m.id=s.staff_id
        WHERE s.token_hash=$1 AND s.expires_at>now() AND m.active FOR UPDATE OF m`, [hash(token)]);
      const actor = actorResult.rows[0];
      if (!actor) throw new HttpException({error:{code:'UNAUTHENTICATED',message:'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.'}},401);
      if (!actor.permissions.includes('settings.write')) throw new HttpException({error:{code:'FORBIDDEN',message:`Bạn không đủ quyền cập nhật cài đặt cửa hàng. Cần quyền: ${formatPermissionLabel('settings.write')}.`,requiredPermission:'settings.write'}},403);
      const old = await client.query('SELECT * FROM store_settings WHERE id=$1 FOR UPDATE', [storeId]);
      if (!old.rows[0] || old.rows[0].version !== input.expectedVersion) throw new HttpException({error:{code:'VERSION_CONFLICT',message:'Phiên bản không hợp lệ.'}},409);
      const version = input.expectedVersion + 1;
      const customConfig = input.customConfig ?? old.rows[0].custom_config ?? {};
      await client.query('UPDATE store_settings SET display_name=$2,time_zone=$3,pickup_enabled=$4,delivery_enabled=$5,hours=$6,version=$7,hotline=$8,delivery_fee_vnd=$9,delivery_radius_km=$10,overload_order_limit=$11,custom_config=$12 WHERE id=$1',
        [storeId,input.displayName,input.timeZone,input.pickupEnabled,input.deliveryEnabled,JSON.stringify(input.hours),version,input.hotline,input.deliveryFeeVnd,input.deliveryRadiusKm,input.overloadOrderLimit,JSON.stringify(customConfig)]);
      const oldRow = old.rows[0];
      const before = {
        id: oldRow.id,
        version: oldRow.version,
        displayName: oldRow.display_name,
        timeZone: oldRow.time_zone,
        pickupEnabled: oldRow.pickup_enabled,
        deliveryEnabled: oldRow.delivery_enabled,
        hours: oldRow.hours,
        hotline: oldRow.hotline,
        deliveryFeeVnd: oldRow.delivery_fee_vnd,
        deliveryRadiusKm: Number(oldRow.delivery_radius_km),
        overloadOrderLimit: oldRow.overload_order_limit,
        customConfig: oldRow.custom_config,
      };
      const after = {id:storeId,version,displayName:input.displayName,timeZone:input.timeZone,pickupEnabled:input.pickupEnabled,deliveryEnabled:input.deliveryEnabled,hours:input.hours,hotline:input.hotline,deliveryFeeVnd:input.deliveryFeeVnd,deliveryRadiusKm:input.deliveryRadiusKm,overloadOrderLimit:input.overloadOrderLimit,customConfig};
      await client.query('INSERT INTO audit_entries(id,actor_id,action,resource_id,request_id,before_data,after_data,ip_address) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
        ['aud_'+randomBytes(16).toString('hex'),actor.id,'settings.save',storeId,requestId,before,after,ip ?? null]);
      return {id:storeId,version};
    });
  }

  /** Creates or updates a staff member and records a redacted audit entry atomically. */
  async saveMember(token: string, csrf: string, input: MemberInput, requestId: string, ip: string | undefined): Promise<object> {
    const forbidden = (message: string) => new HttpException({error:{code:'FORBIDDEN', message}}, 403);
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw new HttpException({error:{code:'UNAUTHENTICATED',message:'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.'}}, 401);
    const expected = Buffer.from(csrfToken(token)); const actual = Buffer.from(csrf);
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
      throw forbidden('Phiên thao tác không hợp lệ (lỗi xác thực CSRF). Vui lòng tải lại trang và thử lại.');
    }
    const passwordHash = input.password ? await hashPassword(input.password) : null;
    try {
      return await this.repository.transaction(async client => {
        const actorResult = await client.query<Staff>(`SELECT m.*, ARRAY(SELECT DISTINCT p FROM (
          SELECT unnest(m.permissions) AS p UNION ALL SELECT unnest(r.permissions) FROM staff_member_roles mr
          JOIN staff_roles r ON r.id=mr.role_id WHERE mr.staff_id=m.id) permissions) AS permissions
          FROM staff_sessions s JOIN "Account" m ON m.id=s.staff_id
          WHERE s.token_hash=$1 AND s.expires_at>now() AND m.active FOR UPDATE OF m`, [hash(token)]);
        const actor = actorResult.rows[0];
        if (!actor) throw new HttpException({error:{code:'UNAUTHENTICATED',message:'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.'}}, 401);
        if (!actor.permissions.includes('staff.manage')) {
          throw forbidden(`Bạn không đủ quyền quản lý nhân sự. Cần quyền: ${formatPermissionLabel('staff.manage')}.`);
        }
        const roles = await client.query<{id:string;permissions:string[]}>('SELECT id, permissions FROM staff_roles WHERE id=ANY($1::text[])', [input.roleIds]);
        if (roles.rowCount !== input.roleIds.length) throw new HttpException({error:{code:'VALIDATION_ERROR',message:'Vai trò không hợp lệ.'}}, 400);
        const missingRolePerms = Array.from(new Set(roles.rows.flatMap(r => r.permissions).filter(p => !actor.permissions.includes(p))));
        if (missingRolePerms.length > 0) {
          throw forbidden(`Không thể gán vai trò chứa quyền vượt quá phạm vi của bạn: ${missingRolePerms.map(formatPermissionLabel).join(', ')}.`);
        }
        if (input.permissions) {
          if (input.permissions.some(p => !ALL_PERMISSION_CODES.includes(p))) throw new HttpException({error:{code:'VALIDATION_ERROR',message:'Quyền không hợp lệ.'}}, 400);
          const missingDirectPerms = input.permissions.filter(p => !actor.permissions.includes(p));
          if (missingDirectPerms.length > 0) {
            throw forbidden(`Bạn không thể cấp quyền vượt quá phạm vi của mình: ${missingDirectPerms.map(formatPermissionLabel).join(', ')}.`);
          }
        }
        let id = input.memberId; let version = 1; let before: object | null = null;
        if (id) {
          const existing = await client.query<{version:number;username:string;display_name:string;active:boolean}>(`SELECT version,username,display_name,active FROM "Account" m WHERE m.id=$1 AND NOT EXISTS (SELECT 1 FROM customers c WHERE c.account_id = m.id) FOR UPDATE`, [id]);
          if (!existing.rows[0] || existing.rows[0].version !== input.expectedVersion) throw new HttpException({error:{code:'VERSION_CONFLICT',message:'Phiên bản dữ liệu đã thay đổi. Vui lòng tải lại trước khi lưu.'}}, 409);
          const targetPermissions = await client.query<{permission:string}>(`SELECT unnest(permissions) AS permission FROM "Account" WHERE id=$1
            UNION SELECT unnest(r.permissions) FROM staff_member_roles mr JOIN staff_roles r ON r.id=mr.role_id WHERE mr.staff_id=$1`, [id]);
          const missingTargetPerms = targetPermissions.rows.map(p => p.permission).filter(p => !actor.permissions.includes(p));
          if (missingTargetPerms.length > 0) {
            throw forbidden(`Không thể chỉnh sửa tài khoản có quyền cao hơn bạn: ${missingTargetPerms.map(formatPermissionLabel).join(', ')}.`);
          }
          const oldRoles = await client.query<{role_id:string}>('SELECT role_id FROM staff_member_roles WHERE staff_id=$1 ORDER BY role_id', [id]);
          before = {...existing.rows[0], roleIds: oldRoles.rows.map(r => r.role_id)}; version = existing.rows[0].version + 1;
          await client.query(`UPDATE "Account" SET username=$2,display_name=$3,active=$4,version=$5,email=$6,phone=$7,
            password=COALESCE($8,password), password_hash=COALESCE($9,password_hash), permissions=COALESCE($10::text[],permissions) WHERE id=$1`, [id,input.username,input.displayName,input.active,version,input.email ?? null,input.phone ?? null,input.password ?? null,passwordHash,input.permissions ?? null]);
          if (!input.active || passwordHash) {
            await client.query('DELETE FROM staff_sessions WHERE staff_id=$1', [id]);
            await client.query('DELETE FROM staff_mfa_challenges WHERE staff_id=$1', [id]);
          }
          await client.query('DELETE FROM staff_member_roles WHERE staff_id=$1', [id]);
        } else {
          id = (await client.query<{ id: string }>(`SELECT nextval('account_id_seq')::text AS id`)).rows[0].id;
          await client.query('INSERT INTO "Account"(id,username,display_name,password,password_hash,active,email,phone,permissions) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)', [id,input.username,input.displayName,input.password ?? null,passwordHash,input.active,input.email ?? null,input.phone ?? null,input.permissions ?? []]);
        }
        for (const roleId of input.roleIds) await client.query('INSERT INTO staff_member_roles(staff_id,role_id) VALUES($1,$2)', [id,roleId]);
        const after = {id, username:input.username, displayName:input.displayName, active:input.active, roleIds:input.roleIds, permissions:input.permissions, version};
        await client.query('INSERT INTO audit_entries(id,actor_id,action,resource_id,request_id,before_data,after_data,ip_address) VALUES($1,$2,$3,$4,$5,$6,$7,$8)', ['aud_'+randomBytes(16).toString('hex'),actor.id,'staff.save',id,requestId,before,after,ip ?? null]);
        return {id,version};
      });
    } catch (error) {
      if ((error as {code?:string}).code === '23505') throw new HttpException({error:{code:'VALIDATION_ERROR',message:'Tên đăng nhập đã tồn tại.'}}, 400);
      throw error;
    }
  }

  /** Loads and locks the acting staff member with merged permissions inside a transaction. */
  private async lockActor(client: PoolClient, token: string, csrf: string): Promise<Staff> {
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw new HttpException({error:{code:'UNAUTHENTICATED',message:'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.'}}, 401);
    const expected = Buffer.from(csrfToken(token)); const actual = Buffer.from(csrf);
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
      throw new HttpException({error:{code:'FORBIDDEN', message:'Phiên thao tác không hợp lệ (lỗi xác thực CSRF). Vui lòng tải lại trang và thử lại.'}}, 403);
    }
    const result = await client.query<Staff>(`SELECT m.*, ARRAY(SELECT DISTINCT p FROM (
      SELECT unnest(m.permissions) AS p UNION ALL SELECT unnest(r.permissions) FROM staff_member_roles mr
      JOIN staff_roles r ON r.id=mr.role_id WHERE mr.staff_id=m.id) permissions) AS permissions
      FROM staff_sessions s JOIN "Account" m ON m.id=s.staff_id
      WHERE s.token_hash=$1 AND s.expires_at>now() AND m.active FOR UPDATE OF m`, [hash(token)]);
    const actor = result.rows[0];
    if (!actor) throw new HttpException({error:{code:'UNAUTHENTICATED',message:'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.'}}, 401);
    if (!actor.permissions.includes('staff.manage')) {
      throw new HttpException({error:{code:'FORBIDDEN', message:`Bạn không đủ quyền quản lý vai trò & nhân sự. Cần quyền: ${formatPermissionLabel('staff.manage')}.`, requiredPermission:'staff.manage'}}, 403);
    }
    return actor;
  }

  /** Lists roles with member counts, plus the permission catalog. */
  async listRoles(token: string): Promise<object> {
    const staff = /^[A-Za-z0-9_-]{43}$/.test(token) ? await this.repository.findSessionStaff(hash(token)) : undefined;
    if (!staff) throw new HttpException({error:{code:'UNAUTHENTICATED',message:'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.'}},401);
    if (!staff.permissions.includes('staff.manage')) {
      throw new HttpException({error:{code:'FORBIDDEN',message:`Bạn không đủ quyền xem danh sách vai trò. Cần quyền: ${formatPermissionLabel('staff.manage')}.`,requiredPermission:'staff.manage'}},403);
    }
    return this.repository.listRoles(staff.permissions, PERMISSION_CATALOG);
  }

  /** Creates or updates a role with optimistic concurrency and an audit entry. */
  async saveRole(token: string, csrf: string, input: RoleInput, requestId: string, ip: string | undefined): Promise<object> {
    const forbidden = (message: string) => new HttpException({error:{code:'FORBIDDEN', message}}, 403);
    const bad = (message: string) => new HttpException({error:{code:'VALIDATION_ERROR', message}}, 400);
    return this.repository.transaction(async client => {
      const actor = await this.lockActor(client, token, csrf);
      if (input.permissions.some(p => !ALL_PERMISSION_CODES.includes(p))) throw bad('Quyền không hợp lệ.');
      const missingInputPerms = input.permissions.filter(p => !actor.permissions.includes(p));
      if (missingInputPerms.length > 0) {
        throw forbidden(`Bạn không thể gán quyền vượt quá phạm vi của mình: ${missingInputPerms.map(formatPermissionLabel).join(', ')}.`);
      }
      let id = input.roleId; let version = 1; let before: object | null = null;
      if (id) {
        const existing = await client.query<{name:string;description:string;permissions:string[];version:number}>('SELECT name,description,permissions,version FROM staff_roles WHERE id=$1 FOR UPDATE', [id]);
        const row = existing.rows[0];
        if (!row || row.version !== input.expectedVersion) throw new HttpException({error:{code:'VERSION_CONFLICT',message:'Phiên bản vai trò đã thay đổi. Vui lòng tải lại trước khi lưu.'}}, 409);
        if (['admin','role_admin','customer','role_customer'].includes(id)) throw forbidden('Không thể chỉnh sửa vai trò hệ thống mặc định này.');
        const missingRowPerms = row.permissions.filter(p => !actor.permissions.includes(p));
        if (missingRowPerms.length > 0) {
          throw forbidden(`Không thể chỉnh sửa vai trò có quyền vượt quá phạm vi của bạn: ${missingRowPerms.map(formatPermissionLabel).join(', ')}.`);
        }
        if (!input.permissions.includes('staff.manage')) {
          const mine = await client.query('SELECT 1 FROM staff_member_roles WHERE staff_id=$1 AND role_id=$2', [actor.id, id]);
          if (mine.rowCount) throw bad('Không thể gỡ quyền quản lý nhân sự khỏi vai trò của chính bạn.');
        }
        before = {name: row.name, description: row.description, permissions: row.permissions, version: row.version}; version = row.version + 1;
        await client.query('UPDATE staff_roles SET name=$2,description=$3,permissions=$4,version=$5 WHERE id=$1', [id, input.name, input.description, input.permissions, version]);
      } else {
        id = 'role_c_' + randomBytes(8).toString('hex');
        await client.query('INSERT INTO staff_roles(id,name,description,permissions,is_system) VALUES($1,$2,$3,$4,false)', [id, input.name, input.description, input.permissions]);
      }
      await client.query('INSERT INTO audit_entries(id,actor_id,action,resource_id,request_id,before_data,after_data,ip_address) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
        ['aud_'+randomBytes(16).toString('hex'), actor.id, 'role.save', id, requestId, before, {id, name: input.name, description: input.description, permissions: input.permissions, version}, ip ?? null]);
      return {id, version};
    });
  }

  /** Deletes an unused custom role. */
  async deleteRole(token: string, csrf: string, roleId: string, requestId: string, ip: string | undefined): Promise<object> {
    return this.repository.transaction(async client => {
      const actor = await this.lockActor(client, token, csrf);
      const existing = await client.query<{name:string;permissions:string[];is_system:boolean}>('SELECT name,permissions,is_system FROM staff_roles WHERE id=$1 FOR UPDATE', [roleId]);
      const row = existing.rows[0];
      if (!row) throw new HttpException({error:{code:'NOT_FOUND',message:'Không tìm thấy vai trò.'}}, 404);
      if (row.is_system) throw new HttpException({error:{code:'FORBIDDEN',message:'Không thể xóa vai trò hệ thống.'}}, 403);
      if (row.permissions.some(p => !actor.permissions.includes(p))) throw new HttpException({error:{code:'FORBIDDEN',message:'Không có quyền thực hiện.'}}, 403);
      const used = await client.query('SELECT 1 FROM staff_member_roles WHERE role_id=$1 LIMIT 1', [roleId]);
      if (used.rowCount) throw new HttpException({error:{code:'ROLE_IN_USE',message:'Vai trò đang được gán cho người dùng.'}}, 409);
      await client.query('DELETE FROM staff_roles WHERE id=$1', [roleId]);
      await client.query('INSERT INTO audit_entries(id,actor_id,action,resource_id,request_id,before_data,after_data,ip_address) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
        ['aud_'+randomBytes(16).toString('hex'), actor.id, 'role.delete', roleId, requestId, {name: row.name, permissions: row.permissions}, null, ip ?? null]);
      return {id: roleId, deleted: true};
    });
  }

  /** Reads the identity only while both the session and staff account are active. */
  async identity(token: string): Promise<object> {
    const staff = /^[A-Za-z0-9_-]{43}$/.test(token) ? await this.repository.findSessionStaff(hash(token)) : undefined;
    if (!staff) throw new HttpException({ error: { code: 'UNAUTHENTICATED', message: 'Phiên không hợp lệ.' } }, 401);
    const storeId = process.env.STORE_ID;
    if (!storeId) throw new Error('STORE_ID is required to identify the store');
    const rawRoles = staff.role_ids ?? [];
    const roleIds = rawRoles.length > 0 ? [...new Set(rawRoles.map(normalizeRoleId))] : [staff.customer_id ? 'role_customer' : 'role_staff'];
    const roleNames = staff.role_names ?? [];
    const role = staff.customer_id ? 'customer' : roleIds.includes('role_admin') ? 'admin' : roleIds.includes('role_manager') ? 'manager' : 'staff';
    const defaultAddress = staff.customer_id ? await this.repository.findLatestCustomerAddress(staff.customer_id) : null;
    return { id: staff.id, username: staff.username, displayName: staff.display_name, role, permissions: staff.permissions, roleIds, roleNames, customerId: staff.customer_id, phone: staff.phone ?? null, defaultAddress, storeId, csrfToken: csrfToken(token) };
  }

  /** Lists redacted audit entries after checking the current session and permission. */
  async listAudit(token: string, filters: {resourceId?: string; actorId?: string; action?: string; dateFrom?: string; dateTo?: string; cursor?: string; limit: number}): Promise<object> {
    const staff = /^[A-Za-z0-9_-]{43}$/.test(token) ? await this.repository.findSessionStaff(hash(token)) : undefined;
    if (!staff) throw new HttpException({error:{code:'UNAUTHENTICATED',message:'Phiên không hợp lệ.'}},401);
    if (!staff.permissions.includes('audit.read')) throw new HttpException({error:{code:'FORBIDDEN',message:'Không có quyền thực hiện.'}},403);
    return this.repository.listAudit(filters);
  }

  /** Lists the members and roles the current administrator can manage. */
  async listMembers(token: string, filters: {q?:string;cursor?:string;limit:number}): Promise<object> {
    const staff = /^[A-Za-z0-9_-]{43}$/.test(token) ? await this.repository.findSessionStaff(hash(token)) : undefined;
    if (!staff) throw new HttpException({error:{code:'UNAUTHENTICATED',message:'Phiên không hợp lệ.'}},401);
    if (!staff.permissions.includes('staff.manage')) throw new HttpException({error:{code:'FORBIDDEN',message:'Không có quyền thực hiện.'}},403);
    return this.repository.listMembers(staff.permissions,filters);
  }

  /** Lists customer accounts for backoffice administration. */
  async listCustomerAccounts(token: string, filters: {q?:string;cursor?:string;limit:number}): Promise<object> {
    const staff = /^[A-Za-z0-9_-]{43}$/.test(token) ? await this.repository.findSessionStaff(hash(token)) : undefined;
    if (!staff) throw new HttpException({error:{code:'UNAUTHENTICATED',message:'Phiên không hợp lệ.'}},401);
    if (!staff.permissions.includes('staff.manage')) throw new HttpException({error:{code:'FORBIDDEN',message:'Không có quyền thực hiện.'}},403);
    return this.repository.listCustomerAccounts(filters);
  }

  /** Creates or updates a customer account and records an audit entry atomically. */
  async saveCustomerAccount(token: string, csrf: string, input: CustomerAccountInput, requestId: string, ip: string | undefined): Promise<object> {
    const forbidden = () => new HttpException({error:{code:'FORBIDDEN', message:'Không có quyền thực hiện.'}}, 403);
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw new HttpException({error:{code:'UNAUTHENTICATED',message:'Phiên không hợp lệ.'}}, 401);
    const expected = Buffer.from(csrfToken(token)); const actual = Buffer.from(csrf);
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) throw forbidden();
    const passwordHash = input.password ? await hashPassword(input.password) : null;
    try {
      return await this.repository.transaction(async client => {
        const actorResult = await client.query<Staff>(`SELECT m.*, ARRAY(SELECT DISTINCT p FROM (
          SELECT unnest(m.permissions) AS p UNION ALL SELECT unnest(r.permissions) FROM staff_member_roles mr
          JOIN staff_roles r ON r.id=mr.role_id WHERE mr.staff_id=m.id) permissions) AS permissions
          FROM staff_sessions s JOIN "Account" m ON m.id=s.staff_id
          WHERE s.token_hash=$1 AND s.expires_at>now() AND m.active FOR UPDATE OF m`, [hash(token)]);
        const actor = actorResult.rows[0];
        if (!actor) throw new HttpException({error:{code:'UNAUTHENTICATED',message:'Phiên không hợp lệ.'}}, 401);
        if (!actor.permissions.includes('staff.manage')) throw forbidden();

        let id = input.memberId; let customerId: string | null = null; let version = 1; let before: object | null = null;
        if (id) {
          const existing = await client.query<{version:number;username:string;display_name:string;active:boolean;customer_id:string|null;phone:string|null;email:string|null}>(
            `SELECT m.version,m.username,m.display_name,m.active,c.id AS customer_id,m.phone,m.email FROM "Account" m INNER JOIN customers c ON c.account_id=m.id WHERE m.id=$1 FOR UPDATE OF m`, [id]);
          if (!existing.rows[0] || existing.rows[0].version !== input.expectedVersion) {
            throw new HttpException({error:{code:'VERSION_CONFLICT',message:'Phiên bản không hợp lệ.'}}, 409);
          }
          customerId = existing.rows[0].customer_id;
          before = {
            id,
            username: existing.rows[0].username,
            displayName: existing.rows[0].display_name,
            active: existing.rows[0].active,
            version: existing.rows[0].version,
          };
          version = existing.rows[0].version + 1;
          await client.query(
            `UPDATE "Account" SET username=$2, display_name=$3, active=$4, version=$5, email=$6, phone=$7,
             password=COALESCE($8,password), password_hash=COALESCE($9,password_hash) WHERE id=$1`,
            [id, input.username, input.displayName, input.active, version, input.email ?? null, input.phone ?? null, input.password ?? null, passwordHash]
          );
          if (customerId) {
            await client.query('UPDATE customers SET display_name=$2 WHERE id=$1', [customerId, input.displayName]);
          }
          if (!input.active || passwordHash) {
            await client.query('DELETE FROM staff_sessions WHERE staff_id=$1', [id]);
            await client.query('DELETE FROM staff_mfa_challenges WHERE staff_id=$1', [id]);
          }
        } else {
          if (!input.phone || !/^0[0-9]{9}$/.test(input.phone)) {
            throw new HttpException({error:{code:'VALIDATION_ERROR',message:'Số điện thoại khách hàng phải gồm 10 chữ số bắt đầu bằng 0.'}}, 400);
          }
          customerId = 'cus_' + randomBytes(12).toString('hex');
          id = (await client.query<{ id: string }>(`SELECT nextval('account_id_seq')::text AS id`)).rows[0].id;
          await client.query(
            `INSERT INTO "Account"(id, username, display_name, password, password_hash, active, email, phone, permissions)
             VALUES($1,$2,$3,$4,$5,$6,$7,$8,ARRAY['customer.portal'])`,
            [id, input.username, input.displayName, input.password ?? null, passwordHash, input.active, input.email ?? null, input.phone]
          );
          await client.query('INSERT INTO customers(id, display_name, account_id) VALUES($1,$2,$3)', [customerId, input.displayName, id]);
          await client.query(
            `INSERT INTO customer_identities(id, customer_id, type, value_hash, verified_at)
             VALUES($1, $2, 'PHONE', $3, now()) ON CONFLICT (type, value_hash) DO NOTHING`,
            ['cid_' + randomBytes(8).toString('hex'), customerId, hash(input.phone)]
          );
          await client.query(`INSERT INTO staff_member_roles(staff_id, role_id) VALUES($1, 'role_customer') ON CONFLICT DO NOTHING`, [id]);
        }
        const after = { id, username: input.username, displayName: input.displayName, active: input.active, customerId, version };
        await client.query(
          'INSERT INTO audit_entries(id,actor_id,action,resource_id,request_id,before_data,after_data,ip_address) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
          ['aud_'+randomBytes(16).toString('hex'), actor.id, 'customer_account.save', id, requestId, before, after, ip ?? null]
        );
        return { id, customerId, version };
      });
    } catch (error) {
      if ((error as {code?:string}).code === '23505') {
        throw new HttpException({error:{code:'VALIDATION_ERROR',message:'Tên đăng nhập hoặc số điện thoại đã tồn tại.'}}, 400);
      }
      throw error;
    }
  }

  /** Returns store configuration only to staff with settings.read. */
  async readStoreSettings(token: string): Promise<object> {
    const staff = /^[A-Za-z0-9_-]{43}$/.test(token) ? await this.repository.findSessionStaff(hash(token)) : undefined;
    if (!staff) throw new HttpException({error:{code:'UNAUTHENTICATED',message:'Phiên không hợp lệ.'}},401);
    if (!hasPermission(staff.permissions, 'settings.read')) throw new HttpException({error:{code:'FORBIDDEN',message:'Không có quyền thực hiện.'}},403);
    const storeId = process.env.STORE_ID;
    if (!storeId) throw new Error('STORE_ID is required');
    const settings = await this.repository.readStoreSettings(storeId);
    if (!settings) throw new HttpException({error:{code:'NOT_FOUND',message:'Không tìm thấy cấu hình cửa hàng.'}},404);
    return settings;
  }

  /** Rejects invalid sessions and CSRF tokens before revoking a session. */
  async logout(token: string, csrf: string): Promise<void> {
    const unauthenticated = () => new HttpException({ error: { code: 'UNAUTHENTICATED', message: 'Phiên không hợp lệ.' } }, 401);
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw unauthenticated();
    const expected = Buffer.from(csrfToken(token));
    const actual = Buffer.from(csrf);
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) throw new HttpException({ error: { code: 'FORBIDDEN', message: 'CSRF token không hợp lệ.' } }, 403);
    if (!await this.repository.revokeSession(hash(token))) throw unauthenticated();
  }

  /** Creates a customer account and profile without granting staff permissions. */
  async registerCustomer(input: { username: string; password: string; displayName: string; phone: string }, ip: string): Promise<object> {
    if (!await this.repository.allow(hash(`register-ip:${ip}`))) throw new HttpException({ error: { code: 'RATE_LIMITED', message: 'Vui lòng thử lại sau.' } }, 429);
    const passwordHash = await hashPassword(input.password);
    try {
      return await this.repository.transaction(async client => {
        const customerId = 'cus_' + randomBytes(12).toString('hex');
        const accountId = (await client.query<{ id: string }>(`SELECT nextval('account_id_seq')::text AS id`)).rows[0].id;
        await client.query(`INSERT INTO "Account"(id, username, display_name, password, password_hash, phone, permissions)
          VALUES($1,$2,$3,$4,$5,$6,ARRAY['customer.portal'])`, [accountId, input.username, input.displayName, input.password, passwordHash, input.phone]);
        await client.query('INSERT INTO customers(id, display_name, account_id) VALUES($1,$2,$3)', [customerId, input.displayName, accountId]);
        await client.query(
          `INSERT INTO customer_identities(id, customer_id, type, value_hash, verified_at)
           VALUES($1, $2, 'PHONE', $3, now()) ON CONFLICT (type, value_hash) DO NOTHING`,
          ['cid_' + randomBytes(8).toString('hex'), customerId, hash(input.phone)]
        );
        await client.query(`INSERT INTO staff_member_roles(staff_id, role_id) VALUES($1, 'role_customer') ON CONFLICT DO NOTHING`, [accountId]);
        return { accountId };
      });
    } catch (error) {
      if ((error as { code?: string }).code === '23505') throw new HttpException({ error: { code: 'ACCOUNT_EXISTS', message: 'Tên đăng nhập hoặc số điện thoại đã được sử dụng.' } }, 409);
      throw error;
    }
  }

  /** Authenticates credentials or completes an MFA challenge. */
  async login(input: LoginInput, ip: string): Promise<{ data: object; token?: string }> {
    if (!await this.repository.allow(hash(`ip:${ip}`))) throw new HttpException({ error: { code: 'RATE_LIMITED', message: 'Vui lòng thử lại sau.' } }, 429);
    if ('username' in input) {
      if (!await this.repository.allow(hash(`user:${input.username.toLowerCase()}`))) throw new HttpException({ error: { code: 'RATE_LIMITED', message: 'Vui lòng thử lại sau.' } }, 429);
      const staff = await this.repository.findStaff(input.username);
      if (!staff || !staff.active || !await verify(staff.password_hash, input.password).catch(() => false)) throw invalid();
      const skipMfa = process.env.NODE_ENV !== 'production' && process.env.SKIP_MFA === 'true';
      if (staff.mfa_secret_encrypted && !skipMfa) {
        const challengeId = randomToken();
        await this.repository.createChallenge(hash(challengeId), staff.id);
        return { data: { state: 'MFA_REQUIRED', challengeId, maskedTarget: '***', expiresInSeconds: 300, actor: null } };
      }
      return this.repository.transaction(async client => {
        const locked = await client.query<Staff>('SELECT a.*, c.id AS customer_id FROM "Account" a LEFT JOIN customers c ON c.account_id = a.id WHERE a.id=$1 FOR UPDATE OF a', [staff.id]);
        if (!locked.rows[0]?.active || locked.rows[0].password_hash !== staff.password_hash || (locked.rows[0].mfa_secret_encrypted && !skipMfa)) throw invalid();
        return this.createSession(client, locked.rows[0]);
      });
    }
    const result = await this.repository.transaction(async client => {
      const result = await client.query<Staff & { attempts: number }>(`SELECT s.*, cust.id AS customer_id, c.attempts FROM staff_mfa_challenges c JOIN "Account" s ON s.id=c.staff_id
        LEFT JOIN customers cust ON cust.account_id = s.id
        WHERE c.id_hash=$1 AND c.consumed_at IS NULL AND c.expires_at > now() AND c.attempts < 5 FOR UPDATE OF c, s`, [hash(input.mfaChallengeId)]);
      const staff = result.rows[0];
      if (!staff || !staff.active || !staff.mfa_secret_encrypted) return null;
      await client.query('UPDATE staff_mfa_challenges SET attempts=attempts+1 WHERE id_hash=$1', [hash(input.mfaChallengeId)]);
      const key = Buffer.from(process.env.MFA_ENCRYPTION_KEY ?? '', 'hex');
      if (key.length !== 32) throw new Error('MFA_ENCRYPTION_KEY must be a 32-byte hex key');
      const [iv, tag, ciphertext] = staff.mfa_secret_encrypted.split(':').map(x => Buffer.from(x, 'base64'));
      if (!iv || !tag || !ciphertext) throw new Error('Invalid encrypted MFA secret');
      const decipher = createDecipheriv('aes-256-gcm', key, iv); decipher.setAuthTag(tag);
      const secret = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
      const checker = authenticator.clone(); checker.options = { window: 1 };
      const isDevBypass = process.env.NODE_ENV !== 'production' && process.env.ALLOW_DEV_MFA === 'true' && input.mfaCode === '123456';
      if (!isDevBypass) {
        const delta = checker.checkDelta(input.mfaCode, secret);
        const step = Math.floor(Date.now() / 30000) + (delta ?? 0);
        if (delta === null || step <= Number(staff.last_totp_step)) return null;
        await client.query('UPDATE "Account" SET last_totp_step=$2 WHERE id=$1', [staff.id, step]);
      }
      await client.query('UPDATE staff_mfa_challenges SET consumed_at=now() WHERE id_hash=$1', [hash(input.mfaChallengeId)]);
      return this.createSession(client, staff);
    });
    if (!result) throw invalid();
    return result;
  }

  /** Stores a hashed bearer token and returns its raw value once for the cookie. */
  private async createSession(client: import('pg').PoolClient, staff: Staff): Promise<{data: object; token: string}> {
    const token = randomToken();
    await client.query("INSERT INTO staff_sessions (token_hash, staff_id, expires_at) VALUES ($1,$2,now() + interval '8 hours')", [hash(token), staff.id]);
    const roles = await client.query<{permission:string; role_id:string; role_name:string}>(`SELECT unnest(r.permissions) AS permission, mr.role_id, r.name AS role_name FROM staff_member_roles mr
      JOIN staff_roles r ON r.id=mr.role_id WHERE mr.staff_id=$1 ORDER BY mr.role_id`, [staff.id]);
    const permissions = [...new Set([...staff.permissions, ...roles.rows.map(r => r.permission)])];
    const roleIds = roles.rows.length > 0 ? [...new Set(roles.rows.map(r => normalizeRoleId(r.role_id)))] : [staff.customer_id ? 'role_customer' : 'role_staff'];
    const roleNames = [...new Set(roles.rows.map(r => r.role_name))];
    const role = staff.customer_id ? 'customer' : roleIds.includes('role_admin') ? 'admin' : roleIds.includes('role_manager') ? 'manager' : 'staff';
    let defaultAddress: string | null = null;
    if (staff.customer_id) {
      const addrRes = await client.query<{ street: string }>(
        `SELECT delivery_address->>'street' AS street FROM orders
         WHERE customer_id = $1 AND delivery_address IS NOT NULL AND delivery_address->>'street' IS NOT NULL
         ORDER BY created_at DESC LIMIT 1`,
        [staff.customer_id]
      );
      defaultAddress = addrRes.rows[0]?.street ?? null;
    }
    return { data: { state: 'AUTHENTICATED', actor: { id: staff.id, username: staff.username, displayName: staff.display_name, role, permissions, roleIds, roleNames, customerId: staff.customer_id, phone: staff.phone ?? null, defaultAddress }, csrfToken: csrfToken(token) }, token };
  }
}
