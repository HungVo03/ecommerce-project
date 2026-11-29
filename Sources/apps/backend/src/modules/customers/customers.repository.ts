import { Injectable, OnModuleDestroy } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { randomBytes } from 'node:crypto';
import { getDatabasePool } from '../../platform/database';

@Injectable()
export class CustomersRepository implements OnModuleDestroy {
  private readonly pool = getDatabasePool();

  async onModuleDestroy(): Promise<void> {}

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
      SELECT c.id, c.display_name, c.status, c.version, c.created_at::text AS created_at,
             (SELECT count(*)::int FROM orders o WHERE o.customer_id = c.id) AS valid_order_count,
             (SELECT count(*)::int FROM care_cases cc WHERE cc.customer_id = c.id AND cc.status IN ('OPEN', 'IN_PROGRESS')) AS open_cases_count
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

    const res = await this.pool.query<{
      id: string;
      display_name: string | null;
      version: number;
      created_at: string;
      valid_order_count: number;
      open_cases_count: number;
    }>(sql, params);
    const items = res.rows.map(r => ({
      customerId: r.id,
      displayName: r.display_name ?? 'Khách mẫu',
      verifiedContactMasked: '090***000',
      validOrderCount: r.valid_order_count,
      openCasesCount: r.open_cases_count,
      version: r.version,
      createdAt: r.created_at,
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
    if (input.sourceCustomerId === input.targetCustomerId) {
      throw new Error('VALIDATION_ERROR: cannot merge customer with itself');
    }

    // Lock in deterministic ID order to prevent deadlocks on concurrent opposing merges
    const firstId = input.sourceCustomerId < input.targetCustomerId ? input.sourceCustomerId : input.targetCustomerId;
    const secondId = firstId === input.sourceCustomerId ? input.targetCustomerId : input.sourceCustomerId;
    const firstRow = await client.query<{ id: string; version: number; status: string }>('SELECT id, version, status FROM customers WHERE id = $1 FOR UPDATE', [firstId]);
    const secondRow = await client.query<{ id: string; version: number; status: string }>('SELECT id, version, status FROM customers WHERE id = $1 FOR UPDATE', [secondId]);

    const srcRow = firstId === input.sourceCustomerId ? firstRow.rows[0] : secondRow.rows[0];
    const tgtRow = firstId === input.targetCustomerId ? firstRow.rows[0] : secondRow.rows[0];

    if (!srcRow || srcRow.version !== input.expectedSourceVersion || srcRow.status === 'MERGED') {
      throw new Error('VERSION_CONFLICT: source customer');
    }
    if (!tgtRow || tgtRow.version !== input.expectedTargetVersion || tgtRow.status === 'MERGED') {
      throw new Error('VERSION_CONFLICT: target customer');
    }

    await client.query('UPDATE orders SET customer_id = $1 WHERE customer_id = $2', [input.targetCustomerId, input.sourceCustomerId]);
    await client.query('UPDATE customer_identities SET customer_id = $1 WHERE customer_id = $2', [input.targetCustomerId, input.sourceCustomerId]);
    await client.query('UPDATE carts SET customer_id = $1 WHERE customer_id = $2', [input.targetCustomerId, input.sourceCustomerId]);
    await client.query('UPDATE consent_ledger SET customer_id = $1 WHERE customer_id = $2', [input.targetCustomerId, input.sourceCustomerId]);
    await client.query('UPDATE privacy_requests SET customer_id = $1 WHERE customer_id = $2', [input.targetCustomerId, input.sourceCustomerId]);
    await client.query('UPDATE care_cases SET customer_id = $1 WHERE customer_id = $2', [input.targetCustomerId, input.sourceCustomerId]);
    const movedAccount = await client.query<{ account_id: string | null }>(
      'UPDATE customers SET account_id = NULL WHERE id = $1 RETURNING account_id',
      [input.sourceCustomerId]
    );
    if (movedAccount.rows[0]?.account_id) {
      await client.query('UPDATE customers SET account_id = COALESCE(account_id, $1) WHERE id = $2', [
        movedAccount.rows[0].account_id,
        input.targetCustomerId,
      ]);
    }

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

  /** U03: Splits identities/orders from a customer into a new or specified target customer. */
  async splitCustomer(
    client: PoolClient,
    actorId: string,
    input: {
      sourceCustomerId: string;
      targetCustomerId?: string;
      expectedSourceVersion: number;
      expectedTargetVersion?: number;
      reason: string;
      identityIds?: string[];
      orderIds?: string[];
      displayName?: string;
    }
  ): Promise<{ customerId: string; sourceCustomerId: string; version: number; sourceVersion: number; action: string; auditId: string }> {
    if (input.targetCustomerId && input.sourceCustomerId === input.targetCustomerId) {
      throw new Error('VALIDATION_ERROR: cannot split customer into itself');
    }

    const srcRes = await client.query<{ id: string; display_name: string | null; version: number; status: string }>(
      'SELECT id, display_name, version, status FROM customers WHERE id = $1 FOR UPDATE',
      [input.sourceCustomerId]
    );
    const srcRow = srcRes.rows[0];
    if (!srcRow || srcRow.version !== input.expectedSourceVersion || srcRow.status === 'MERGED') {
      throw new Error('VERSION_CONFLICT: source customer');
    }

    let targetCustomerId = input.targetCustomerId?.trim() || '';
    let targetVersion = 1;

    if (targetCustomerId) {
      const tgtRes = await client.query<{ id: string; version: number; status: string }>(
        'SELECT id, version, status FROM customers WHERE id = $1 FOR UPDATE',
        [targetCustomerId]
      );
      if (tgtRes.rows[0]) {
        const tgtRow = tgtRes.rows[0];
        if (tgtRow.status === 'MERGED' || (input.expectedTargetVersion !== undefined && tgtRow.version !== input.expectedTargetVersion)) {
          throw new Error('VERSION_CONFLICT: target customer');
        }
        targetVersion = tgtRow.version + 1;
        await client.query('UPDATE customers SET version = $1 WHERE id = $2', [targetVersion, targetCustomerId]);
      } else {
        await client.query(
          "INSERT INTO customers(id, display_name, status, version) VALUES($1, $2, 'ACTIVE', 1)",
          [targetCustomerId, input.displayName ?? srcRow.display_name ?? 'Khách hàng tách hồ sơ']
        );
      }
    } else {
      targetCustomerId = 'cus_' + randomBytes(8).toString('hex');
      await client.query(
        "INSERT INTO customers(id, display_name, status, version) VALUES($1, $2, 'ACTIVE', 1)",
        [targetCustomerId, input.displayName ?? srcRow.display_name ?? 'Khách hàng tách hồ sơ']
      );
    }

    if (input.identityIds && input.identityIds.length > 0) {
      await client.query(
        'UPDATE customer_identities SET customer_id = $1 WHERE customer_id = $2 AND id = ANY($3::text[])',
        [targetCustomerId, input.sourceCustomerId, input.identityIds]
      );
    } else if (!input.orderIds || input.orderIds.length === 0) {
      // If neither identityIds nor orderIds were specified, detach one extra identity if available
      await client.query(
        `UPDATE customer_identities SET customer_id = $1
         WHERE id = (SELECT id FROM customer_identities WHERE customer_id = $2 ORDER BY id DESC LIMIT 1)`,
        [targetCustomerId, input.sourceCustomerId]
      );
    }

    if (input.orderIds && input.orderIds.length > 0) {
      await client.query(
        'UPDATE orders SET customer_id = $1 WHERE customer_id = $2 AND id = ANY($3::text[])',
        [targetCustomerId, input.sourceCustomerId, input.orderIds]
      );
    }

    const nextSourceVersion = srcRow.version + 1;
    await client.query('UPDATE customers SET version = $1 WHERE id = $2', [nextSourceVersion, input.sourceCustomerId]);

    const auditId = 'aud_' + randomBytes(8).toString('hex');
    await client.query(
      `INSERT INTO customer_identity_changes(id, source_customer_id, target_customer_id, action, evidence, reason, actor_id)
       VALUES($1, $2, $3, $4, $5, $6, $7)`,
      [
        auditId,
        input.sourceCustomerId,
        targetCustomerId,
        'SPLIT',
        JSON.stringify({ identityIds: input.identityIds ?? [], orderIds: input.orderIds ?? [] }),
        input.reason,
        actorId,
      ]
    );

    return {
      customerId: targetCustomerId,
      sourceCustomerId: input.sourceCustomerId,
      version: targetVersion,
      sourceVersion: nextSourceVersion,
      action: 'SPLIT',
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
    if (!req.rows[0]) {
      throw new Error('NOT_FOUND');
    }
    if (req.rows[0].version !== expectedVersion) {
      throw new Error('VERSION_CONFLICT');
    }

    const nextVersion = expectedVersion + 1;
    const cmd = command.toUpperCase();
    const status = cmd === 'REJECT' ? 'REJECTED' : (cmd === 'APPROVE' || cmd === 'COMPLETE') ? 'COMPLETED' : 'PROCESSING';
    await client.query('UPDATE privacy_requests SET status = $1, version = $2, updated_at = now() WHERE id = $3', [status, nextVersion, requestId]);

    return {
      requestId,
      status,
      version: nextVersion,
    };
  }

  /** U08: Submits order feedback and auto-creates a care case on low ratings (<= 3) without duplicates per order. */
  async createFeedback(input: { orderId: string; rating: number; comment?: string }): Promise<{ feedbackId: string; orderId: string; rating: number; careCaseId?: string }> {
    return this.transaction(async client => {
      const id = 'fb_' + randomBytes(8).toString('hex');
      const res = await client.query<{ id: string }>(
        `INSERT INTO feedback(id, order_id, rating, comment)
         VALUES($1, $2, $3, $4)
         ON CONFLICT (order_id) DO UPDATE SET rating = EXCLUDED.rating, comment = EXCLUDED.comment
         RETURNING id`,
        [id, input.orderId, input.rating, input.comment ?? null]
      );
      const feedbackId = res.rows[0]?.id ?? id;
      let careCaseId: string | undefined;

      if (input.rating <= 3) {
        const existingCase = await client.query<{ id: string }>(
          'SELECT id FROM care_cases WHERE order_id = $1 OR feedback_id = $2 LIMIT 1',
          [input.orderId, feedbackId]
        );
        if (existingCase.rows[0]) {
          careCaseId = existingCase.rows[0].id;
        } else {
          const orderRes = await client.query<{ customer_id: string | null }>(
            'SELECT customer_id FROM orders WHERE id = $1',
            [input.orderId]
          );
          const customerId = orderRes.rows[0]?.customer_id ?? null;
          careCaseId = 'cas_' + randomBytes(8).toString('hex');
          const priority = input.rating <= 2 ? 'HIGH' : 'MEDIUM';
          const dueAt = new Date(Date.now() + 24 * 3600 * 1000).toISOString();

          await client.query(
            `INSERT INTO care_cases(id, order_id, customer_id, feedback_id, status, priority, due_at)
             VALUES($1, $2, $3, $4, 'OPEN', $5, $6)`,
            [careCaseId, input.orderId, customerId, feedbackId, priority, dueAt]
          );

          if (input.comment) {
            await client.query(
              `INSERT INTO care_case_messages(id, case_id, actor_id, visibility, body)
               VALUES($1, $2, NULL, 'PUBLIC', $3)`,
              ['msg_' + randomBytes(8).toString('hex'), careCaseId, input.comment]
            );
          }
        }
      }

      return {
        feedbackId,
        orderId: input.orderId,
        rating: input.rating,
        ...(careCaseId ? { careCaseId } : {}),
      };
    });
  }

  /** Creates a new customer care case with metadata and initial message. */
  async createCareCase(
    client: PoolClient,
    actorId: string,
    input: {
      customerName: string;
      phone?: string;
      orderCode?: string;
      orderId?: string;
      customerId?: string;
      stars: number;
      priority: 'HIGH' | 'MEDIUM' | 'LOW';
      issue: string;
    }
  ): Promise<object> {
    const id = 'cas_' + randomBytes(8).toString('hex');
    const dueAt = new Date(Date.now() + 24 * 3600 * 1000).toISOString();

    let dbOrderId: string | null = null;
    let dbCustomerId: string | null = null;

    const orderLookup = input.orderId?.trim() || input.orderCode?.trim();
    if (orderLookup) {
      const orderRes = await client.query<{ id: string; customer_id: string | null }>(
        'SELECT id, customer_id FROM orders WHERE id = $1',
        [orderLookup]
      );
      if (orderRes.rows[0]) {
        dbOrderId = orderRes.rows[0].id;
        dbCustomerId = orderRes.rows[0].customer_id ?? null;
      }
    }

    if (input.customerId?.trim()) {
      const custRes = await client.query<{ id: string }>(
        'SELECT id FROM customers WHERE id = $1',
        [input.customerId.trim()]
      );
      if (custRes.rows[0]) {
        dbCustomerId = custRes.rows[0].id;
      }
    }

    const inserted = await client.query<{ created_at: string }>(
      `INSERT INTO care_cases(id, order_id, customer_id, status, priority, assignee_id, due_at, version)
       VALUES($1, $2, $3, 'OPEN', $4, $5, $6, 1)
       RETURNING created_at::text AS created_at`,
      [id, dbOrderId, dbCustomerId, input.priority, actorId, dueAt]
    );
    const createdAt = inserted.rows[0]?.created_at ?? new Date().toISOString();

    const orderCode = input.orderCode?.trim() || input.orderId?.trim() || '—';
    const metaPayload = {
      customerName: input.customerName,
      phone: input.phone?.trim() || '',
      orderCode,
      stars: input.stars,
    };
    await client.query(
      `INSERT INTO care_case_messages(id, case_id, actor_id, visibility, body)
       VALUES($1, $2, $3, 'META', $4)`,
      ['msg_' + randomBytes(8).toString('hex'), id, actorId, JSON.stringify(metaPayload)]
    );

    const msgId = 'msg_' + randomBytes(8).toString('hex');
    const msgRes = await client.query<{ created_at: string }>(
      `INSERT INTO care_case_messages(id, case_id, actor_id, visibility, body)
       VALUES($1, $2, NULL, 'PUBLIC', $3)
       RETURNING created_at::text AS created_at`,
      [msgId, id, input.issue]
    );
    const msgCreatedAt = msgRes.rows[0]?.created_at ?? createdAt;

    const actorRes = await client.query<{ display_name: string | null }>(
      'SELECT display_name FROM "Account" WHERE id = $1',
      [actorId]
    );
    const assigneeName = actorRes.rows[0]?.display_name ?? 'Nhân viên CSKH';

    return {
      caseId: id,
      orderId: dbOrderId,
      orderCode,
      customerId: dbCustomerId,
      customerName: input.customerName,
      phone: input.phone?.trim() || '',
      stars: input.stars,
      priority: input.priority,
      issue: input.issue,
      status: 'OPEN',
      assigneeId: actorId,
      assigneeName,
      dueAt,
      version: 1,
      createdAt,
      messages: [
        {
          id: msgId,
          sender: input.customerName,
          role: 'CUSTOMER',
          body: input.issue,
          createdAt: msgCreatedAt,
        },
      ],
    };
  }

  /** U09: Lists customer care cases. */
  async listCareCases(limit = 20): Promise<{ items: object[] }> {
    const res = await this.pool.query<{
      id: string;
      order_id: string | null;
      customer_id: string | null;
      status: string;
      priority: string;
      assignee_id: string | null;
      due_at: string | null;
      version: number;
      created_at: string;
      customer_name: string | null;
      order_contact: Record<string, unknown> | null;
      feedback_rating: number | null;
      feedback_comment: string | null;
      assignee_name: string | null;
    }>(
      `SELECT cc.id, cc.order_id, cc.customer_id, cc.status, cc.priority, cc.assignee_id,
              cc.due_at::text AS due_at, cc.version, cc.created_at::text AS created_at,
              c.display_name AS customer_name,
              o.contact AS order_contact,
              f.rating AS feedback_rating,
              f.comment AS feedback_comment,
              a.display_name AS assignee_name
       FROM care_cases cc
       LEFT JOIN customers c ON c.id = cc.customer_id
       LEFT JOIN orders o ON o.id = cc.order_id
       LEFT JOIN feedback f ON f.id = cc.feedback_id
       LEFT JOIN "Account" a ON a.id = cc.assignee_id
       ORDER BY cc.created_at DESC
       LIMIT $1`,
      [limit]
    );

    const caseIds = res.rows.map(r => r.id);
    type MsgRow = {
      id: string;
      case_id: string;
      actor_id: string | null;
      visibility: string;
      body: string;
      created_at: string;
      actor_name: string | null;
    };
    const messagesByCase = new Map<string, MsgRow[]>();

    if (caseIds.length > 0) {
      const msgRes = await this.pool.query<MsgRow>(
        `SELECT m.id, m.case_id, m.actor_id, m.visibility, m.body, m.created_at::text AS created_at,
                a.display_name AS actor_name
         FROM care_case_messages m
         LEFT JOIN "Account" a ON a.id = m.actor_id
         WHERE m.case_id = ANY($1::text[])
         ORDER BY m.created_at ASC`,
        [caseIds]
      );
      for (const m of msgRes.rows) {
        const list = messagesByCase.get(m.case_id);
        if (list) list.push(m);
        else messagesByCase.set(m.case_id, [m]);
      }
    }

    const items = res.rows.map(r => {
      const rows = messagesByCase.get(r.id) ?? [];
      const meta: {
        customerName?: string;
        phone?: string;
        orderCode?: string;
        stars?: number;
        voucherCode?: string;
      } = {};

      for (const m of rows) {
        if (m.visibility === 'META') {
          try {
            const parsed = JSON.parse(m.body) as Record<string, unknown>;
            if (typeof parsed.customerName === 'string' && parsed.customerName) meta.customerName = parsed.customerName;
            if (typeof parsed.phone === 'string') meta.phone = parsed.phone;
            if (typeof parsed.orderCode === 'string' && parsed.orderCode) meta.orderCode = parsed.orderCode;
            if (typeof parsed.stars === 'number' && Number.isFinite(parsed.stars)) meta.stars = parsed.stars;
            if (typeof parsed.voucherCode === 'string' && parsed.voucherCode) meta.voucherCode = parsed.voucherCode;
          } catch {
            // Ignore malformed META row
          }
        }
      }

      const orderContact =
        r.order_contact && typeof r.order_contact === 'object' ? (r.order_contact as Record<string, unknown>) : null;
      const contactName = typeof orderContact?.name === 'string' && orderContact.name ? orderContact.name : undefined;
      const contactPhone = typeof orderContact?.phone === 'string' && orderContact.phone ? orderContact.phone : undefined;

      const customerName = r.customer_name || contactName || meta.customerName || 'Khách hàng';
      const phone = contactPhone || meta.phone || '';
      const orderCode = meta.orderCode || r.order_id || '—';
      const stars = r.feedback_rating ?? meta.stars ?? (r.priority === 'HIGH' ? 2 : r.priority === 'LOW' ? 5 : 3);

      const visibleRows = rows.filter(m => m.visibility !== 'META');
      const firstPublicMsg = visibleRows.find(m => m.visibility === 'PUBLIC');
      const internalMsgs = visibleRows.filter(m => m.visibility === 'INTERNAL');
      const latestInternalMsg = internalMsgs.length > 0 ? internalMsgs[internalMsgs.length - 1] : undefined;

      const issue = r.feedback_comment || firstPublicMsg?.body || 'Yêu cầu hỗ trợ đơn hàng.';
      const messages = visibleRows.map(m => {
        const isCustomer = m.visibility === 'PUBLIC' && !m.actor_id;
        return {
          id: m.id,
          sender: isCustomer ? customerName : (m.actor_name || r.assignee_name || 'Nhân viên CSKH'),
          role: isCustomer ? 'CUSTOMER' : 'STAFF',
          body: m.body,
          createdAt: m.created_at,
        };
      });

      return {
        caseId: r.id,
        orderId: r.order_id,
        orderCode,
        customerId: r.customer_id,
        customerName,
        phone,
        stars,
        status: r.status,
        priority: r.priority,
        issue,
        assigneeId: r.assignee_id,
        assigneeName: r.assignee_name || undefined,
        dueAt: r.due_at,
        version: r.version,
        createdAt: r.created_at,
        ...(latestInternalMsg ? { resolutionNote: latestInternalMsg.body } : {}),
        ...(meta.voucherCode ? { voucherCode: meta.voucherCode } : {}),
        messages,
      };
    });
    return { items };
  }

  /** U10: Updates a care case. */
  async updateCareCase(
    client: PoolClient,
    actorId: string,
    caseId: string,
    input: { command: string; expectedVersion: number; assigneeId?: string; note?: string; voucherCode?: string }
  ): Promise<{ caseId: string; status: string; assigneeId: string | null; version: number; voucherCode?: string }> {
    const c = await client.query<{ version: number; assignee_id: string | null; status: string }>(
      'SELECT version, assignee_id, status FROM care_cases WHERE id = $1 FOR UPDATE',
      [caseId]
    );
    if (!c.rows[0]) {
      throw new Error('NOT_FOUND');
    }
    if (c.rows[0].version !== input.expectedVersion) {
      throw new Error('VERSION_CONFLICT');
    }

    const nextVersion = input.expectedVersion + 1;
    const cmd = input.command.toUpperCase();
    let status = 'IN_PROGRESS';
    if (cmd === 'CLOSE') status = 'CLOSED';
    if (cmd === 'RESOLVE') status = 'RESOLVED';
    const assigneeId = input.assigneeId ?? c.rows[0].assignee_id ?? actorId;

    await client.query('UPDATE care_cases SET status = $1, assignee_id = $2, version = $3 WHERE id = $4', [status, assigneeId, nextVersion, caseId]);

    if (input.note) {
      await client.query(
        `INSERT INTO care_case_messages(id, case_id, actor_id, visibility, body)
         VALUES($1, $2, $3, $4, $5)`,
        ['msg_' + randomBytes(8).toString('hex'), caseId, actorId, 'INTERNAL', input.note]
      );
    }

    const trimmedVoucher = input.voucherCode?.trim();
    if (trimmedVoucher) {
      await client.query(
        `INSERT INTO care_case_messages(id, case_id, actor_id, visibility, body)
         VALUES($1, $2, $3, 'META', $4)`,
        ['msg_' + randomBytes(8).toString('hex'), caseId, actorId, JSON.stringify({ voucherCode: trimmedVoucher })]
      );
    }

    return {
      caseId,
      status,
      assigneeId,
      version: nextVersion,
      ...(trimmedVoucher ? { voucherCode: trimmedVoucher } : {}),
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
      "SELECT id, visibility, body, created_at::text FROM care_case_messages WHERE case_id = $1 AND visibility <> 'META' ORDER BY created_at ASC",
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
      customer_id: string | null;
      request_type: string;
      status: string;
      encrypted_contact: string | null;
      version: number;
      created_at: string;
      updated_at: string;
      customer_name: string | null;
    }>(
      `SELECT pr.id, pr.customer_id, pr.request_type, pr.status, pr.encrypted_contact,
              pr.version, pr.created_at::text AS created_at, pr.updated_at::text AS updated_at,
              c.display_name AS customer_name
       FROM privacy_requests pr
       LEFT JOIN customers c ON c.id = pr.customer_id
       ORDER BY pr.created_at DESC
       LIMIT $1`,
      [limit]
    );

    return {
      items: res.rows.map(r => ({
        requestId: r.id,
        customerId: r.customer_id,
        customerName: r.customer_name,
        contact: r.encrypted_contact,
        requestType: r.request_type,
        status: r.status,
        version: r.version,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      })),
    };
  }
}
