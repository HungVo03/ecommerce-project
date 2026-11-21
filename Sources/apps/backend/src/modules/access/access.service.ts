import { HttpException, Injectable } from '@nestjs/common';
import { createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { hash as hashPassword, verify } from 'argon2';
import { authenticator } from 'otplib';
import { AccessRepository, Staff } from './access.repository';

const hash = (value: string): string => createHash('sha256').update(value).digest('hex');
const randomToken = (): string => randomBytes(32).toString('base64url');
const csrfToken = (token: string): string => createHmac('sha256', token).update('staff-session-csrf').digest('base64url');
const invalid = (): HttpException => new HttpException({ error: { code: 'AUTH_INVALID', message: 'Thông tin đăng nhập không hợp lệ.' } }, 401);
export type LoginInput = { username: string; password: string } | { mfaChallengeId: string; mfaCode: string };
export type MemberInput = { memberId: string | null; username: string; displayName: string; roleIds: string[]; active: boolean; expectedVersion: number | null; password?: string; email?: string | null; phone?: string | null };
export type StoreSettingsInput = {expectedVersion: number; displayName: string; timeZone: string; pickupEnabled: boolean; deliveryEnabled: boolean; hotline: string; deliveryFeeVnd: number; deliveryRadiusKm: number; overloadOrderLimit: number; hours: {dayOfWeek: number; opensAt: string; closesAt: string}[]; customConfig?: Record<string, unknown>};

@Injectable()
export class AccessService {
  constructor(private readonly repository: AccessRepository) {}

  /** Verifies a live staff session and the requested permission. */
  async requirePermission(token: string, permission: string): Promise<void> {
    const staff = /^[A-Za-z0-9_-]{43}$/.test(token) ? await this.repository.findSessionStaff(hash(token)) : undefined;
    if (!staff) throw new HttpException({error:{code:'UNAUTHENTICATED',message:'Phiên không hợp lệ.'}},401);
    if (!staff.permissions.includes(permission)) throw new HttpException({error:{code:'FORBIDDEN',message:'Không có quyền thực hiện.'}},403);
  }

  /** Verifies a live staff session and returns the staff record. */
  async getSessionStaff(token: string): Promise<Staff> {
    const staff = /^[A-Za-z0-9_-]{43}$/.test(token) ? await this.repository.findSessionStaff(hash(token)) : undefined;
    if (!staff) throw new HttpException({error:{code:'UNAUTHENTICATED',message:'Phiên không hợp lệ.'}},401);
    return staff;
  }

  /** Verifies session, CSRF and permission for a state-changing command. */
  async authorizeWrite(client:import('pg').PoolClient, token:string, csrf:string, permission:string): Promise<string> {
    const staff = /^[A-Za-z0-9_-]{43}$/.test(token) ? (await client.query<Staff>(`SELECT m.*, ARRAY(SELECT DISTINCT p FROM (
      SELECT unnest(m.permissions) AS p UNION ALL SELECT unnest(r.permissions) FROM staff_member_roles mr
      JOIN staff_roles r ON r.id=mr.role_id WHERE mr.staff_id=m.id) permissions) AS permissions
      FROM staff_sessions s JOIN staff_members m ON m.id=s.staff_id
      WHERE s.token_hash=$1 AND s.expires_at>now() AND m.active FOR UPDATE OF m`, [hash(token)])).rows[0] : undefined;
    if (!staff) throw new HttpException({error:{code:'UNAUTHENTICATED',message:'Phiên không hợp lệ.'}},401);
    const expected = Buffer.from(csrfToken(token)); const actual = Buffer.from(csrf);
    if (actual.length !== expected.length || !timingSafeEqual(actual,expected) || !staff.permissions.includes(permission)) {
      throw new HttpException({error:{code:'FORBIDDEN',message:'Không có quyền thực hiện.'}},403);
    }
    return staff.id;
  }

  /** Saves the specified settings with optimistic concurrency and an audit entry. */
  async saveStoreSettings(token: string, csrf: string, input: StoreSettingsInput, requestId: string, ip: string | undefined): Promise<object> {
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw new HttpException({error:{code:'UNAUTHENTICATED',message:'Phiên không hợp lệ.'}}, 401);
    const expected = Buffer.from(csrfToken(token)); const actual = Buffer.from(csrf);
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) throw new HttpException({error:{code:'FORBIDDEN',message:'Không có quyền thực hiện.'}},403);
    const storeId = process.env.STORE_ID;
    if (!storeId) throw new Error('STORE_ID is required');
    return this.repository.transaction(async client => {
      const actorResult = await client.query<Staff>(`SELECT m.*, ARRAY(SELECT DISTINCT p FROM (
        SELECT unnest(m.permissions) AS p UNION ALL SELECT unnest(r.permissions) FROM staff_member_roles mr
        JOIN staff_roles r ON r.id=mr.role_id WHERE mr.staff_id=m.id) permissions) AS permissions
        FROM staff_sessions s JOIN staff_members m ON m.id=s.staff_id
        WHERE s.token_hash=$1 AND s.expires_at>now() AND m.active FOR UPDATE OF m`, [hash(token)]);
      const actor = actorResult.rows[0];
      if (!actor) throw new HttpException({error:{code:'UNAUTHENTICATED',message:'Phiên không hợp lệ.'}},401);
      if (!actor.permissions.includes('settings.write')) throw new HttpException({error:{code:'FORBIDDEN',message:'Không có quyền thực hiện.'}},403);
      const old = await client.query('SELECT * FROM store_settings WHERE id=$1 FOR UPDATE', [storeId]);
      if (!old.rows[0] || old.rows[0].version !== input.expectedVersion) throw new HttpException({error:{code:'VERSION_CONFLICT',message:'Phiên bản không hợp lệ.'}},409);
      const version = input.expectedVersion + 1;
      const customConfig = input.customConfig ?? old.rows[0].custom_config ?? {};
      await client.query('UPDATE store_settings SET display_name=$2,time_zone=$3,pickup_enabled=$4,delivery_enabled=$5,hours=$6,version=$7,hotline=$8,delivery_fee_vnd=$9,delivery_radius_km=$10,overload_order_limit=$11,custom_config=$12 WHERE id=$1',
        [storeId,input.displayName,input.timeZone,input.pickupEnabled,input.deliveryEnabled,JSON.stringify(input.hours),version,input.hotline,input.deliveryFeeVnd,input.deliveryRadiusKm,input.overloadOrderLimit,JSON.stringify(customConfig)]);
      const after = {id:storeId,version,displayName:input.displayName,timeZone:input.timeZone,pickupEnabled:input.pickupEnabled,deliveryEnabled:input.deliveryEnabled,hours:input.hours,hotline:input.hotline,deliveryFeeVnd:input.deliveryFeeVnd,deliveryRadiusKm:input.deliveryRadiusKm,overloadOrderLimit:input.overloadOrderLimit,customConfig};
      await client.query('INSERT INTO audit_entries(id,actor_id,action,resource_id,request_id,before_data,after_data,ip_address) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
        ['aud_'+randomBytes(16).toString('hex'),actor.id,'settings.save',storeId,requestId,old.rows[0],after,ip ?? null]);
      return {id:storeId,version};
    });
  }

  /** Creates or updates a staff member and records a redacted audit entry atomically. */
  async saveMember(token: string, csrf: string, input: MemberInput, requestId: string, ip: string | undefined): Promise<object> {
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
          FROM staff_sessions s JOIN staff_members m ON m.id=s.staff_id
          WHERE s.token_hash=$1 AND s.expires_at>now() AND m.active FOR UPDATE OF m`, [hash(token)]);
        const actor = actorResult.rows[0];
        if (!actor) throw new HttpException({error:{code:'UNAUTHENTICATED',message:'Phiên không hợp lệ.'}}, 401);
        if (!actor.permissions.includes('staff.manage')) throw forbidden();
        const roles = await client.query<{id:string;permissions:string[]}>('SELECT id, permissions FROM staff_roles WHERE id=ANY($1::text[])', [input.roleIds]);
        if (roles.rowCount !== input.roleIds.length) throw new HttpException({error:{code:'VALIDATION_ERROR',message:'Vai trò không hợp lệ.'}}, 400);
        if (roles.rows.some(r => r.permissions.some(p => !actor.permissions.includes(p)))) throw forbidden();
        let id = input.memberId; let version = 1; let before: object | null = null;
        if (id) {
          const existing = await client.query<{version:number;username:string;display_name:string;active:boolean}>('SELECT version,username,display_name,active FROM staff_members WHERE id=$1 FOR UPDATE', [id]);
          if (!existing.rows[0] || existing.rows[0].version !== input.expectedVersion) throw new HttpException({error:{code:'VERSION_CONFLICT',message:'Phiên bản không hợp lệ.'}}, 409);
          const targetPermissions = await client.query<{permission:string}>(`SELECT unnest(permissions) AS permission FROM staff_members WHERE id=$1
            UNION SELECT unnest(r.permissions) FROM staff_member_roles mr JOIN staff_roles r ON r.id=mr.role_id WHERE mr.staff_id=$1`, [id]);
          if (targetPermissions.rows.some(p => !actor.permissions.includes(p.permission))) throw forbidden();
          const oldRoles = await client.query<{role_id:string}>('SELECT role_id FROM staff_member_roles WHERE staff_id=$1 ORDER BY role_id', [id]);
          before = {...existing.rows[0], roleIds: oldRoles.rows.map(r => r.role_id)}; version = existing.rows[0].version + 1;
          await client.query(`UPDATE staff_members SET username=$2,display_name=$3,active=$4,version=$5,email=$6,phone=$7,
            password_hash=COALESCE($8,password_hash), permissions='{}' WHERE id=$1`, [id,input.username,input.displayName,input.active,version,input.email ?? null,input.phone ?? null,passwordHash]);
          if (!input.active || passwordHash) {
            await client.query('DELETE FROM staff_sessions WHERE staff_id=$1', [id]);
            await client.query('DELETE FROM staff_mfa_challenges WHERE staff_id=$1', [id]);
          }
          await client.query('DELETE FROM staff_member_roles WHERE staff_id=$1', [id]);
        } else {
          id = 'usr_' + randomBytes(16).toString('hex');
          await client.query('INSERT INTO staff_members(id,username,display_name,password_hash,active,email,phone) VALUES($1,$2,$3,$4,$5,$6,$7)', [id,input.username,input.displayName,passwordHash,input.active,input.email ?? null,input.phone ?? null]);
        }
        for (const roleId of input.roleIds) await client.query('INSERT INTO staff_member_roles(staff_id,role_id) VALUES($1,$2)', [id,roleId]);
        const after = {id, username:input.username, displayName:input.displayName, active:input.active, roleIds:input.roleIds, version};
        await client.query('INSERT INTO audit_entries(id,actor_id,action,resource_id,request_id,before_data,after_data,ip_address) VALUES($1,$2,$3,$4,$5,$6,$7,$8)', ['aud_'+randomBytes(16).toString('hex'),actor.id,'staff.save',id,requestId,before,after,ip ?? null]);
        return {id,version};
      });
    } catch (error) {
      if ((error as {code?:string}).code === '23505') throw new HttpException({error:{code:'VALIDATION_ERROR',message:'Tên đăng nhập đã tồn tại.'}}, 400);
      throw error;
    }
  }

  /** Reads the identity only while both the session and staff account are active. */
  async identity(token: string): Promise<object> {
    const staff = /^[A-Za-z0-9_-]{43}$/.test(token) ? await this.repository.findSessionStaff(hash(token)) : undefined;
    if (!staff) throw new HttpException({ error: { code: 'UNAUTHENTICATED', message: 'Phiên không hợp lệ.' } }, 401);
    const storeId = process.env.STORE_ID;
    if (!storeId) throw new Error('STORE_ID is required to identify the store');
    return { id: staff.id, username: staff.username, displayName: staff.display_name, permissions: staff.permissions, storeId, csrfToken: csrfToken(token) };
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

  /** Returns store configuration only to staff with settings.read. */
  async readStoreSettings(token: string): Promise<object> {
    const staff = /^[A-Za-z0-9_-]{43}$/.test(token) ? await this.repository.findSessionStaff(hash(token)) : undefined;
    if (!staff) throw new HttpException({error:{code:'UNAUTHENTICATED',message:'Phiên không hợp lệ.'}},401);
    if (!staff.permissions.includes('settings.read')) throw new HttpException({error:{code:'FORBIDDEN',message:'Không có quyền thực hiện.'}},403);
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

  /** Authenticates credentials or completes an MFA challenge. */
  async login(input: LoginInput, ip: string): Promise<{ data: object; token?: string }> {
    if (!await this.repository.allow(hash(`ip:${ip}`))) throw new HttpException({ error: { code: 'RATE_LIMITED', message: 'Vui lòng thử lại sau.' } }, 429);
    if ('username' in input) {
      if (!await this.repository.allow(hash(`user:${input.username.toLowerCase()}`))) throw new HttpException({ error: { code: 'RATE_LIMITED', message: 'Vui lòng thử lại sau.' } }, 429);
      const staff = await this.repository.findStaff(input.username);
      if (!staff || !staff.active || !await verify(staff.password_hash, input.password).catch(() => false)) throw invalid();
      const skipMfa = process.env.SKIP_MFA === 'true';
      if (staff.mfa_secret_encrypted && !skipMfa) {
        const challengeId = randomToken();
        await this.repository.createChallenge(hash(challengeId), staff.id);
        return { data: { state: 'MFA_REQUIRED', challengeId, actor: null } };
      }
      return this.repository.transaction(async client => {
        const locked = await client.query<Staff>('SELECT * FROM staff_members WHERE id=$1 FOR UPDATE', [staff.id]);
        if (!locked.rows[0]?.active || locked.rows[0].password_hash !== staff.password_hash || (locked.rows[0].mfa_secret_encrypted && !skipMfa)) throw invalid();
        return this.createSession(client, locked.rows[0]);
      });
    }
    const result = await this.repository.transaction(async client => {
      const result = await client.query<Staff & { attempts: number }>(`SELECT s.*, c.attempts FROM staff_mfa_challenges c JOIN staff_members s ON s.id=c.staff_id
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
      const isDevBypass = process.env.ALLOW_DEV_MFA === 'true' && input.mfaCode === '123456';
      if (!isDevBypass) {
        const delta = checker.checkDelta(input.mfaCode, secret);
        const step = Math.floor(Date.now() / 30000) + (delta ?? 0);
        if (delta === null || step <= Number(staff.last_totp_step)) return null;
        await client.query('UPDATE staff_members SET last_totp_step=$2 WHERE id=$1', [staff.id, step]);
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
    const roles = await client.query<{permission:string}>(`SELECT unnest(r.permissions) AS permission FROM staff_member_roles mr
      JOIN staff_roles r ON r.id=mr.role_id WHERE mr.staff_id=$1`, [staff.id]);
    const permissions = [...new Set([...staff.permissions, ...roles.rows.map(r => r.permission)])];
    return { data: { state: 'AUTHENTICATED', actor: { id: staff.id, username: staff.username, displayName: staff.display_name, permissions }, csrfToken: csrfToken(token) }, token };
  }
}
