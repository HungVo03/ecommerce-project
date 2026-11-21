import { randomBytes } from 'node:crypto';
import type { Pool } from 'pg';

/** Resumes expired suspensions atomically, allowing multiple workers to share the queue. */
export async function resumeDueAvailability(pool:Pool):Promise<number> {
  let count = 0;
  for (const table of ['catalog_products','catalog_variants','catalog_modifier_options']) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const rows = await client.query<{id:string;version:number;resume_requested_by:string}>(`SELECT id,version,resume_requested_by FROM ${table}
        WHERE suspended AND resume_at <= now() AND resume_requested_by IS NOT NULL ORDER BY resume_at,id FOR UPDATE SKIP LOCKED LIMIT 100`);
      for (const row of rows.rows) {
        await client.query(`UPDATE ${table} SET suspended=false,resume_at=NULL,resume_requested_by=NULL,version=version+1 WHERE id=$1`,[row.id]);
        await client.query('INSERT INTO audit_entries(id,actor_id,action,resource_id,request_id,before_data,after_data) VALUES($1,$2,$3,$4,$5,$6,$7)',
          ['aud_'+randomBytes(16).toString('hex'),row.resume_requested_by,'catalog.auto_resume',row.id,'worker_'+randomBytes(16).toString('hex'),{suspended:true,version:row.version},{suspended:false,version:row.version+1}]);
      }
      await client.query('COMMIT'); count += rows.rowCount ?? 0;
    } catch (error) { await client.query('ROLLBACK'); throw error; }
    finally { client.release(); }
  }
  return count;
}
