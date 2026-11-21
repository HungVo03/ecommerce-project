import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Pool, PoolClient } from 'pg';

export interface Staff { id: string; username: string; display_name: string; password_hash: string; active: boolean; permissions: string[]; mfa_secret_encrypted: string | null; last_totp_step: string }

@Injectable()
export class AccessRepository implements OnModuleDestroy {
  private readonly pool = new Pool({ connectionString: process.env.DATABASE_URL });

  /** Closes database connections during shutdown. */
  async onModuleDestroy(): Promise<void> { await this.pool.end(); }

  /** Applies a shared fixed-window limit for an opaque key. */
  async allow(key: string): Promise<boolean> {
    const r = await this.pool.query<{attempts: number}>(`INSERT INTO staff_login_limits (key_hash, window_start, attempts) VALUES ($1, now(), 1)
      ON CONFLICT (key_hash) DO UPDATE SET attempts = CASE WHEN staff_login_limits.window_start < now() - interval '15 minutes' THEN 1 ELSE staff_login_limits.attempts + 1 END,
      window_start = CASE WHEN staff_login_limits.window_start < now() - interval '15 minutes' THEN now() ELSE staff_login_limits.window_start END RETURNING attempts`, [key]);
    return r.rows[0].attempts <= 10;
  }

  /** Reads the staff record by login name. */
  async findStaff(username: string): Promise<Staff | undefined> {
    return (await this.pool.query<Staff>('SELECT * FROM staff_members WHERE username = $1', [username])).rows[0];
  }

  /** Atomically revokes an unexpired session belonging to an active staff member. */
  async revokeSession(tokenHash: string): Promise<boolean> {
    const result = await this.pool.query(`DELETE FROM staff_sessions s USING staff_members m
      WHERE s.token_hash=$1 AND s.staff_id=m.id AND s.expires_at > now() AND m.active RETURNING s.token_hash`, [tokenHash]);
    return result.rowCount === 1;
  }

  /** Reads the current active identity from a valid session. */
  async findSessionStaff(tokenHash: string): Promise<Staff | undefined> {
    return (await this.pool.query<Staff>(`SELECT m.*, ARRAY(SELECT DISTINCT p FROM (
      SELECT unnest(m.permissions) AS p UNION ALL
      SELECT unnest(r.permissions) FROM staff_member_roles mr JOIN staff_roles r ON r.id=mr.role_id WHERE mr.staff_id=m.id
      ) permissions) AS permissions FROM staff_sessions s JOIN staff_members m ON m.id=s.staff_id
      WHERE s.token_hash=$1 AND s.expires_at > now() AND m.active`, [tokenHash])).rows[0];
  }

  /** Reads a stable page of redacted audit entries ordered by timestamp and ID. */
  async listAudit(filters: {resourceId?: string; actorId?: string; action?: string; dateFrom?: string; dateTo?: string; cursor?: string; limit: number}): Promise<object> {
    const result = await this.pool.query<{
      id:string; actor_id:string; action:string; resource_id:string; request_id:string; occurred_at:Date;
      ip_address:string | null; before_data:Record<string, unknown> | null; after_data:Record<string, unknown> | null;
    }>(`SELECT a.id,a.actor_id,a.action,a.resource_id,a.request_id,a.occurred_at,a.ip_address::text,a.before_data,a.after_data
      FROM audit_entries a WHERE ($1::text IS NULL OR a.resource_id=$1) AND ($2::text IS NULL OR a.actor_id=$2)
      AND ($3::text IS NULL OR a.action=$3) AND ($4::timestamptz IS NULL OR a.occurred_at >= $4)
      AND ($5::timestamptz IS NULL OR a.occurred_at < $5)
      AND ($6::text IS NULL OR (a.occurred_at,a.id) < (SELECT occurred_at,id FROM audit_entries WHERE id=$6))
      ORDER BY a.occurred_at DESC,a.id DESC LIMIT $7`,
      [filters.resourceId ?? null,filters.actorId ?? null,filters.action ?? null,filters.dateFrom ?? null,filters.dateTo ?? null,filters.cursor ?? null,filters.limit + 1]);
    const redact = (data: Record<string,unknown> | null): object | null => {
      if (!data) return null;
      const keys = ['id','version','active','roleIds','pickupEnabled','deliveryEnabled','pickup_enabled','delivery_enabled','deliveryFeeVnd','deliveryRadiusKm','overloadOrderLimit'];
      return Object.fromEntries(Object.entries(data).filter(([key]) => keys.includes(key)));
    };
    const page = result.rows.slice(0,filters.limit);
    return {items:page.map(row => ({id:row.id,actorId:row.actor_id,action:row.action,resourceId:row.resource_id,requestId:row.request_id,occurredAt:row.occurred_at.toISOString(),ipAddress:row.ip_address,before:redact(row.before_data),after:redact(row.after_data)})),
      nextCursor:result.rows.length > filters.limit ? page[page.length - 1].id : null};
  }

  /** Lists staff and roles within the administrator's grantable permission scope. */
  async listMembers(permissions: string[], filters: {q?:string;cursor?:string;limit:number}): Promise<object> {
    const members = await this.pool.query<{id:string;username:string;display_name:string;active:boolean;version:number;role_ids:string[]}>(`
      SELECT m.id,m.username,m.display_name,m.active,m.version,
        ARRAY(SELECT mr.role_id FROM staff_member_roles mr WHERE mr.staff_id=m.id ORDER BY mr.role_id) AS role_ids
      FROM staff_members m WHERE ($1::text IS NULL OR strpos(lower(m.username),lower($1))>0 OR strpos(lower(m.display_name),lower($1))>0)
        AND ($2::text IS NULL OR m.id>$2)
        AND m.permissions <@ $3::text[]
        AND NOT EXISTS (SELECT 1 FROM staff_member_roles mr JOIN staff_roles r ON r.id=mr.role_id
          WHERE mr.staff_id=m.id AND NOT r.permissions <@ $3::text[])
      ORDER BY m.id LIMIT $4`, [filters.q ?? null,filters.cursor ?? null,permissions,filters.limit + 1]);
    const roles = await this.pool.query<{id:string;name:string}>('SELECT id,name FROM staff_roles WHERE permissions <@ $1::text[] ORDER BY id',[permissions]);
    const page = members.rows.slice(0,filters.limit);
    return {items:page.map(m=>({id:m.id,username:m.username,displayName:m.display_name,active:m.active,version:m.version,roleIds:m.role_ids})),
      roles:roles.rows,nextCursor:members.rows.length > filters.limit ? page[page.length-1].id : null};
  }

  /** Reads the configured store's operational settings. */
  async readStoreSettings(storeId: string): Promise<object | undefined> {
    const result = await this.pool.query(`SELECT id,version,display_name,time_zone,pickup_enabled,delivery_enabled,
      hotline,delivery_fee_vnd,delivery_radius_km,overload_order_limit,hours,custom_config FROM store_settings WHERE id=$1`,[storeId]);
    const row = result.rows[0];
    if (!row) return undefined;
    return {id:row.id,version:row.version,displayName:row.display_name,timeZone:row.time_zone,pickupEnabled:row.pickup_enabled,
      deliveryEnabled:row.delivery_enabled,hotline:row.hotline,deliveryFeeVnd:row.delivery_fee_vnd,deliveryRadiusKm:Number(row.delivery_radius_km),
      overloadOrderLimit:row.overload_order_limit,hours:row.hours,customConfig:row.custom_config ?? {}};
  }

  /** Persists a short-lived, single-use challenge. */
  async createChallenge(hash: string, staffId: string): Promise<void> {
    await this.pool.query("INSERT INTO staff_mfa_challenges (id_hash, staff_id, expires_at) VALUES ($1, $2, now() + interval '5 minutes')", [hash, staffId]);
  }

  /** Runs challenge verification and session creation in a single transaction. */
  async transaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try { await client.query('BEGIN'); const value = await fn(client); await client.query('COMMIT'); return value; }
    catch (error) { await client.query('ROLLBACK'); throw error; }
    finally { client.release(); }
  }
}
