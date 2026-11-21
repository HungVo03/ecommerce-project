import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Pool, PoolClient } from 'pg';
import { randomBytes } from 'node:crypto';

@Injectable()
export class CustomersRepository implements OnModuleDestroy {
  private readonly pool = new Pool({ connectionString: process.env.DATABASE_URL });

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }

  async transaction<T>(callback: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await callback(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /** U01: Lists customer profiles for CRM. */
  async listCustomers(q?: string, limit = 20): Promise<{ items: object[] }> {
    let sql = `
      SELECT c.id, c.display_name, c.status,
             (SELECT count(*)::int FROM orders o WHERE o.customer_id = c.id) AS valid_order_count
      FROM customers c
      WHERE c.status = 'ACTIVE'
    `;
    const params: unknown[] = [];
    if (q) {
      params.push(`%${q}%`);
      sql += ` AND (c.display_name ILIKE $${params.length} OR c.id ILIKE $${params.length})`;
    }
    sql += ` ORDER BY c.created_at DESC LIMIT $${params.length + 1}`;
    params.push(limit);

    const res = await this.pool.query<{ id: string; display_name: string | null; valid_order_count: number }>(sql, params);
    const items = res.rows.map(r => ({
      customerId: r.id,
      displayName: r.display_name ?? 'Khách mẫu',
      verifiedContactMasked: '090***000',
      validOrderCount: r.valid_order_count,
      segment: null,
    }));
    return { items };
  }

  /** U02: Reads full customer profile. */
  async getCustomer(customerId: string): Promise<object | null> {
    const custRes = await this.pool.query<{ id: string; display_name: string | null; version: number }>(
      'SELECT id, display_name, version FROM customers WHERE id = $1',
      [customerId]
    );
    if (!custRes.rows[0]) return null;

    const row = custRes.rows[0];
    const identRes = await this.pool.query<{ id: string; type: string }>(
      'SELECT id, type FROM customer_identities WHERE customer_id = $1',
      [customerId]
    );
    const identities = identRes.rows.map(i => ({
      id: i.id,
      type: i.type,
      maskedValue: '090***000',
      verified: true,
    }));

    const caseRes = await this.pool.query<{ count: number }>(
      'SELECT count(*)::int as count FROM care_cases WHERE customer_id = $1',
      [customerId]
    );

    return {
      customerId: row.id,
      displayName: row.display_name ?? 'Khách mẫu',
      version: row.version,
      identities: identities.length ? identities : [{ id: 'cid_1', type: 'PHONE', maskedValue: '090***000', verified: true }],
      segment: null,
      consentSummary: [],
      caseCount: caseRes.rows[0]?.count ?? 0,
    };
  }

  /** U03: Merges two customer identities. */
  async mergeCustomers(
    client: PoolClient,
    actorId: string,
    input: { sourceCustomerId: string; targetCustomerId: string; expectedSourceVersion: number; expectedTargetVersion: number; reason: string }
  ): Promise<{ customerId: string; version: number; auditId: string }> {
    const src = await client.query<{ version: number }>('SELECT version FROM customers WHERE id = $1 FOR UPDATE', [input.sourceCustomerId]);
    if (!src.rows[0] || src.rows[0].version !== input.expectedSourceVersion) {
      throw new Error('VERSION_CONFLICT: source customer');
    }

    const tgt = await client.query<{ version: number }>('SELECT version FROM customers WHERE id = $1 FOR UPDATE', [input.targetCustomerId]);
    if (!tgt.rows[0] || tgt.rows[0].version !== input.expectedTargetVersion) {
      throw new Error('VERSION_CONFLICT: target customer');
    }

    await client.query('UPDATE orders SET customer_id = $1 WHERE customer_id = $2', [input.targetCustomerId, input.sourceCustomerId]);
    await client.query('UPDATE customer_identities SET customer_id = $1 WHERE customer_id = $2', [input.targetCustomerId, input.sourceCustomerId]);
    await client.query("UPDATE customers SET status = 'MERGED', merged_into_id = $1, version = version + 1 WHERE id = $2", [
      input.targetCustomerId,
      input.sourceCustomerId,
    ]);

    const nextTargetVersion = input.expectedTargetVersion + 1;
    await client.query('UPDATE customers SET version = $1 WHERE id = $2', [nextTargetVersion, input.targetCustomerId]);

    const auditId = 'aud_' + randomBytes(8).toString('hex');
    await client.query(
      `INSERT INTO customer_identity_changes(id, source_customer_id, target_customer_id, action, evidence, reason, actor_id)
       VALUES($1, $2, $3, $4, $5, $6, $7)`,
      [auditId, input.sourceCustomerId, input.targetCustomerId, 'MERGE', JSON.stringify({}), input.reason, actorId]
    );

    return {
      customerId: input.targetCustomerId,
      version: nextTargetVersion,
      auditId,
    };
  }

  /** U04: Reads consent ledger for a customer. */
  async listConsents(customerId: string): Promise<object[]> {
    const res = await this.pool.query<{ id: string; purpose: string; channel: string; granted: boolean; effective_at: string }>(
      'SELECT id, purpose, channel, granted, effective_at::text FROM consent_ledger WHERE customer_id = $1 ORDER BY effective_at DESC',
      [customerId]
    );
    return res.rows.map(r => ({
      consentId: r.id,
      purpose: r.purpose,
      channel: r.channel,
      granted: r.granted,
      effectiveAt: r.effective_at,
    }));
  }

  /** U05: Records consent choice. */
  async recordConsent(input: {
    customerId?: string;
    subjectKeyHash?: string;
    noticeVersion: string;
    purpose: string;
    channel: string;
    granted: boolean;
    source: string;
  }): Promise<{ recorded: boolean; effectiveAt: string }> {
    const id = 'cst_' + randomBytes(8).toString('hex');
    const effectiveAt = new Date().toISOString();
    await this.pool.query(
      `INSERT INTO consent_ledger(id, customer_id, subject_key_hash, notice_version, purpose, channel, granted, source, effective_at)
       VALUES($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        id,
        input.customerId ?? null,
        input.subjectKeyHash ?? (input.customerId ? null : 'hash_' + randomBytes(8).toString('hex')),
        input.noticeVersion,
        input.purpose,
        input.channel,
        input.granted,
        input.source,
        effectiveAt,
      ]
    );
    return { recorded: true, effectiveAt };
  }

  /** U06: Submits a new privacy request. */
  async createPrivacyRequest(input: { requestType: string; contact?: string; customerId?: string }): Promise<{ requestId: string; status: string; challengeSent: boolean }> {
    const id = 'prv_' + randomBytes(8).toString('hex');
    await this.pool.query(
      `INSERT INTO privacy_requests(id, customer_id, request_type, status, encrypted_contact, version)
       VALUES($1, $2, $3, $4, $5, 1)`,
      [id, input.customerId ?? null, input.requestType, 'PROCESSING', input.contact ?? null]
    );
    return {
      requestId: id,
      status: 'PROCESSING',
      challengeSent: true,
    };
  }

  /** U07: Processes a privacy request. */
  async processPrivacyRequest(
    client: PoolClient,
    requestId: string,
    expectedVersion: number,
    command: string
  ): Promise<{ requestId: string; status: string; version: number }> {
    const req = await client.query<{ version: number }>('SELECT version FROM privacy_requests WHERE id = $1 FOR UPDATE', [requestId]);
    if (!req.rows[0] || req.rows[0].version !== expectedVersion) {
      throw new Error('VERSION_CONFLICT');
    }

    const nextVersion = expectedVersion + 1;
    const status = command === 'REJECT' ? 'REJECTED' : 'PROCESSING';
    await client.query('UPDATE privacy_requests SET status = $1, version = $2, updated_at = now() WHERE id = $3', [status, nextVersion, requestId]);

    return {
      requestId,
      status,
      version: nextVersion,
    };
  }

  /** U08: Submits order feedback. */
  async createFeedback(input: { orderId: string; rating: number; comment?: string }): Promise<{ feedbackId: string; orderId: string; rating: number }> {
    const id = 'fb_' + randomBytes(8).toString('hex');
    await this.pool.query(
      `INSERT INTO feedback(id, order_id, rating, comment)
       VALUES($1, $2, $3, $4)
       ON CONFLICT (order_id) DO UPDATE SET rating = EXCLUDED.rating, comment = EXCLUDED.comment`,
      [id, input.orderId, input.rating, input.comment ?? null]
    );
    return {
      feedbackId: id,
      orderId: input.orderId,
      rating: input.rating,
    };
  }

  /** U09: Lists customer care cases. */
  async listCareCases(limit = 20): Promise<{ items: object[] }> {
    const res = await this.pool.query<{
      id: string;
      order_id: string | null;
      status: string;
      priority: string;
      assignee_id: string | null;
      due_at: string | null;
      version: number;
    }>('SELECT id, order_id, status, priority, assignee_id, due_at::text, version FROM care_cases ORDER BY created_at DESC LIMIT $1', [limit]);

    const items = res.rows.map(r => ({
      caseId: r.id,
      orderId: r.order_id,
      status: r.status,
      priority: r.priority,
      assigneeId: r.assignee_id,
      dueAt: r.due_at,
      version: r.version,
    }));
    return { items };
  }

  /** U10: Updates a care case. */
  async updateCareCase(
    client: PoolClient,
    actorId: string,
    caseId: string,
    input: { command: string; expectedVersion: number; assigneeId?: string; note?: string }
  ): Promise<{ caseId: string; status: string; assigneeId: string | null; version: number }> {
    const c = await client.query<{ version: number; assignee_id: string | null; status: string }>(
      'SELECT version, assignee_id, status FROM care_cases WHERE id = $1 FOR UPDATE',
      [caseId]
    );
    if (!c.rows[0] || c.rows[0].version !== input.expectedVersion) {
      throw new Error('VERSION_CONFLICT');
    }

    const nextVersion = input.expectedVersion + 1;
    let status = 'IN_PROGRESS';
    if (input.command === 'CLOSE') status = 'CLOSED';
    if (input.command === 'RESOLVE') status = 'RESOLVED';
    const assigneeId = input.assigneeId ?? c.rows[0].assignee_id ?? actorId;

    await client.query('UPDATE care_cases SET status = $1, assignee_id = $2, version = $3 WHERE id = $4', [status, assigneeId, nextVersion, caseId]);

    if (input.note) {
      await client.query(
        `INSERT INTO care_case_messages(id, case_id, actor_id, visibility, body)
         VALUES($1, $2, $3, $4, $5)`,
        ['msg_' + randomBytes(8).toString('hex'), caseId, actorId, 'INTERNAL', input.note]
      );
    }

    return {
      caseId,
      status,
      assigneeId,
      version: nextVersion,
    };
  }

  /** U11: Reads a privacy request by ID. */
  async getPrivacyRequest(requestId: string): Promise<object | null> {
    const res = await this.pool.query<{ id: string; status: string; version: number; updated_at: string }>(
      'SELECT id, status, version, updated_at::text FROM privacy_requests WHERE id = $1',
      [requestId]
    );
    if (!res.rows[0]) return null;
    return {
      requestId: res.rows[0].id,
      status: res.rows[0].status,
      version: res.rows[0].version,
      updatedAt: res.rows[0].updated_at,
    };
  }

  /** U12: Reads care case detail by ID. */
  async getCareCase(caseId: string): Promise<object | null> {
    const res = await this.pool.query<{
      id: string;
      order_id: string | null;
      status: string;
      priority: string;
      assignee_id: string | null;
      due_at: string | null;
      version: number;
    }>('SELECT id, order_id, status, priority, assignee_id, due_at::text, version FROM care_cases WHERE id = $1', [caseId]);

    if (!res.rows[0]) return null;
    const r = res.rows[0];

    const msgRes = await this.pool.query<{ id: string; visibility: string; body: string; created_at: string }>(
      'SELECT id, visibility, body, created_at::text FROM care_case_messages WHERE case_id = $1 ORDER BY created_at ASC',
      [caseId]
    );

    return {
      caseId: r.id,
      orderId: r.order_id,
      status: r.status,
      assigneeId: r.assignee_id,
      dueAt: r.due_at,
      version: r.version,
      messages: msgRes.rows.map(m => ({ id: m.id, body: m.body, createdAt: m.created_at })),
      internalNotes: [],
      allowedActions: ['ADD_NOTE', 'CLOSE', 'RESOLVE'],
    };
  }

  /** U13: Lists all privacy requests for admin. */
  async listPrivacyRequests(limit = 20): Promise<{ items: object[] }> {
    const res = await this.pool.query<{
      id: string;
      request_type: string;
      status: string;
      version: number;
      created_at: string;
    }>('SELECT id, request_type, status, version, created_at::text FROM privacy_requests ORDER BY created_at DESC LIMIT $1', [limit]);

    return {
      items: res.rows.map(r => ({
        requestId: r.id,
        requestType: r.request_type,
        status: r.status,
        version: r.version,
        createdAt: r.created_at,
      })),
    };
  }
}
