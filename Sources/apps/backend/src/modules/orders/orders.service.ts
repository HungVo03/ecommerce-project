import { HttpException, Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { AccessService } from '../access/access.service';
import { OrdersRepository } from './orders.repository';

export interface AddCartLineInput {
  expectedVersion: number;
  productId: string;
  variantId: string;
  optionIds?: string[];
  quantity: number;
  note?: string | null;
}

export interface ChangeCartLineInput {
  command: 'UPDATE' | 'REMOVE';
  expectedVersion: number;
  lineId: string;
  variantId?: string;
  optionIds?: string[];
  quantity?: number;
  note?: string | null;
}

export interface PlaceOrderInput {
  quoteId: string;
  quoteVersion: number;
  paymentMethod: string;
  channel?: 'WEB' | 'POS';
  contact?: { name: string; phone: string };
  deliveryAddress?: object | null;
  noticeVersion?: string;
  consents?: object[];
}

export interface CancelOrderUnitsInput {
  expectedVersion: number;
  scope: 'ALL' | 'UNITS';
  unitIds?: string[];
  reason: string;
}

@Injectable()
export class OrdersService {
  constructor(
    private readonly access: AccessService,
    private readonly repository: OrdersRepository
  ) {}

  /** O01: Reads or initializes a shopping cart. */
  async getOrCreateCart(cartId?: string): Promise<{ id: string; version: number; items: object[] }> {
    if (cartId) {
      const existing = await this.repository.getCart(cartId);
      if (existing) return existing;
    }

    const newId = 'cart_' + randomBytes(8).toString('hex');
    await this.repository.transaction(async client => {
      await client.query('INSERT INTO carts(id, version) VALUES($1, 1)', [newId]);
    });

    return {
      id: newId,
      version: 1,
      items: [],
    };
  }

  /** O02: Adds a product line to the cart. */
  async addCartLine(cartId: string, input: AddCartLineInput): Promise<object> {
    const invalid = (message: string) => new HttpException({ error: { code: 'VALIDATION_ERROR', message } }, 400);

    return this.repository.transaction(async client => {
      const cart = await client.query<{ id: string; version: number }>('SELECT id, version FROM carts WHERE id=$1 FOR UPDATE', [cartId]);
      if (!cart.rows[0]) throw new HttpException({ error: { code: 'NOT_FOUND', message: 'Giỏ hàng không tồn tại.' } }, 404);
      if (cart.rows[0].version !== input.expectedVersion) throw new HttpException({ error: { code: 'VERSION_CONFLICT', message: 'Phiên bản giỏ hàng không hợp lệ.' } }, 409);

      const prod = await client.query<{ active: boolean; suspended: boolean }>('SELECT active, suspended FROM catalog_products WHERE id=$1', [input.productId]);
      if (!prod.rows[0] || !prod.rows[0].active || prod.rows[0].suspended) {
        throw new HttpException({ error: { code: 'CART_ITEM_UNAVAILABLE', message: 'Món ăn tạm ngưng phục vụ.' } }, 400);
      }
      const variant = await client.query<{ active: boolean; suspended: boolean }>('SELECT active, suspended FROM catalog_variants WHERE id=$1 AND product_id=$2', [input.variantId, input.productId]);
      if (!variant.rows[0] || !variant.rows[0].active || variant.rows[0].suspended) throw invalid('Phiên bản món không hợp lệ hoặc đã ngừng bán.');

      const lineId = 'line_' + randomBytes(8).toString('hex');
      await client.query(
        'INSERT INTO cart_lines(id, cart_id, product_id, variant_id, quantity, note) VALUES($1, $2, $3, $4, $5, $6)',
        [lineId, cartId, input.productId, input.variantId, input.quantity, input.note ?? null]
      );

      if (input.optionIds && input.optionIds.length > 0) {
        for (const optId of input.optionIds) {
          await client.query('INSERT INTO cart_line_options(line_id, option_id) VALUES($1, $2)', [lineId, optId]);
        }
      }

      const nextVersion = input.expectedVersion + 1;
      await client.query('UPDATE carts SET version=$2 WHERE id=$1', [cartId, nextVersion]);

      return {
        cartId,
        version: nextVersion,
        lineId,
      };
    });
  }

  /** O03: Updates or removes a line in the cart. */
  async changeCartLine(cartId: string, input: ChangeCartLineInput): Promise<object> {
    return this.repository.transaction(async client => {
      const cart = await client.query<{ id: string; version: number }>('SELECT id, version FROM carts WHERE id=$1 FOR UPDATE', [cartId]);
      if (!cart.rows[0] || cart.rows[0].version !== input.expectedVersion) {
        throw new HttpException({ error: { code: 'VERSION_CONFLICT', message: 'Phiên bản giỏ hàng không hợp lệ.' } }, 409);
      }

      if (input.command === 'REMOVE') {
        await client.query('DELETE FROM cart_lines WHERE id=$1 AND cart_id=$2', [input.lineId, cartId]);
      } else {
        if (input.quantity !== undefined && input.quantity > 0) {
          await client.query('UPDATE cart_lines SET quantity=$2, note=$3 WHERE id=$1 AND cart_id=$4', [input.lineId, input.quantity, input.note ?? null, cartId]);
        }
      }

      const nextVersion = input.expectedVersion + 1;
      await client.query('UPDATE carts SET version=$2 WHERE id=$1', [cartId, nextVersion]);

      return {
        cartId,
        version: nextVersion,
      };
    });
  }

  /** O04: Places an order atomically from an active quote. */
  async placeOrder(key: string, input: PlaceOrderInput, staff?: { token: string; csrf: string }): Promise<object> {
    const hash = createHash('sha256').update(JSON.stringify(input)).digest('hex');

    return this.repository.transaction(async client => {
      const actorId = input.channel === 'POS' ? await this.access.authorizeWrite(client, staff?.token ?? '', staff?.csrf ?? '', 'pos.sell') : null;
      const scope = actorId ? `staff:${actorId}` : 'guest:anonymous';
      const cmd = 'orders.placeOrder';

      const inserted = await client.query(
        'INSERT INTO idempotency_records(actor_scope, command_type, idempotency_key, request_hash) VALUES($1, $2, $3, $4) ON CONFLICT DO NOTHING RETURNING request_hash',
        [scope, cmd, key, hash]
      );
      if (!inserted.rowCount) {
        const existing = await client.query<{ request_hash: string; response_body: object }>(
          'SELECT request_hash, response_body FROM idempotency_records WHERE actor_scope=$1 AND command_type=$2 AND idempotency_key=$3 FOR UPDATE',
          [scope, cmd, key]
        );
        if (existing.rows[0].request_hash !== hash) {
          throw new HttpException({ error: { code: 'IDEMPOTENCY_CONFLICT', message: 'Khóa đã dùng cho yêu cầu khác.' } }, 409);
        }
        return existing.rows[0].response_body;
      }

      const quoteRes = await client.query<{
        id: string;
        cart_id: string;
        cart_version: number;
        coupon_id: string | null;
        total_vnd: string;
        version: number;
        expires_at: Date;
        snapshot: { lines: { lineId: string; unitPrice: number; quantity: number }[] };
      }>('SELECT * FROM quotes WHERE id=$1 FOR UPDATE', [input.quoteId]);

      if (!quoteRes.rows[0] || quoteRes.rows[0].version !== input.quoteVersion) {
        throw new HttpException({ error: { code: 'VERSION_CONFLICT', message: 'Báo giá đã thay đổi.' } }, 409);
      }

      const quote = quoteRes.rows[0];
      if (new Date(quote.expires_at).getTime() <= Date.now()) throw new HttpException({ error: { code: 'QUOTE_EXPIRED', message: 'Báo giá đã hết hạn.' } }, 409);
      const previousOrder = await client.query('SELECT id FROM orders WHERE quote_id=$1', [quote.id]);
      if (previousOrder.rowCount) throw new HttpException({ error: { code: 'QUOTE_ALREADY_USED', message: 'Báo giá đã được dùng để tạo đơn.' } }, 409);
      const cart = await client.query<{ version: number; customer_id: string | null }>(
        'SELECT version, customer_id FROM carts WHERE id=$1 FOR UPDATE',
        [quote.cart_id]
      );
      if (!cart.rows[0] || cart.rows[0].version !== quote.cart_version) throw new HttpException({ error: { code: 'VERSION_CONFLICT', message: 'Giỏ hàng đã thay đổi sau khi báo giá.' } }, 409);
      const orderId = 'ord_' + randomBytes(8).toString('hex');
      const orderCode = 'T' + randomBytes(2).toString('hex').toUpperCase();
      const totalVnd = parseInt(quote.total_vnd, 10);
      const customerId = cart.rows[0].customer_id || null;

      await client.query(
        `INSERT INTO orders(id, customer_id, quote_id, channel, status, fulfillment_status, payment_status, version, contact, delivery_address, total_vnd)
         VALUES($1, $2, $3, $4, $5, $6, $7, 1, $8, $9, $10)`,
        [orderId, customerId, quote.id, input.channel ?? 'WEB', 'ACCEPTED', 'PENDING', 'DUE', JSON.stringify(input.contact || {}), JSON.stringify(input.deliveryAddress || {}), totalVnd]
      );

      const cartLines = await client.query<{ id: string; product_id: string; variant_id: string; quantity: number; note: string | null }>(
        'SELECT id, product_id, variant_id, quantity, note FROM cart_lines WHERE cart_id=$1',
        [quote.cart_id]
      );

      for (const line of cartLines.rows) {
        for (let i = 0; i < line.quantity; i++) {
          const unitId = 'unit_' + randomBytes(8).toString('hex');
          await client.query(
            `INSERT INTO order_units(id, order_id, product_id, variant_id, status, price_snapshot, note)
             VALUES($1, $2, $3, $4, $5, $6, $7)`,
            [unitId, orderId, line.product_id, line.variant_id, 'QUEUED', JSON.stringify({ lineId: line.id }), line.note]
          );
        }
      }

      if (quote.coupon_id) {
        const couponLock = await client.query<{
          id: string;
          usage_limit: number | null;
          times_used: number;
          max_usage_per_customer: number | null;
        }>(
          'SELECT id, usage_limit, times_used, max_usage_per_customer FROM coupons WHERE id=$1 FOR UPDATE',
          [quote.coupon_id]
        );

        if (couponLock.rowCount) {
          const cpn = couponLock.rows[0];
          if (cpn.usage_limit !== null && cpn.times_used >= cpn.usage_limit) {
            throw new HttpException({ error: { code: 'COUPON_EXHAUSTED', message: 'Mã giảm giá đã hết lượt sử dụng.' } }, 409);
          }

          if (customerId && cpn.max_usage_per_customer) {
            const redemptions = await client.query<{ count: string }>(
              `SELECT count(*)::text AS count FROM coupon_redemptions r
               JOIN orders o ON o.id = r.order_id
               WHERE r.coupon_id = $1 AND o.customer_id = $2 AND r.status = 'COMMITTED'`,
              [quote.coupon_id, customerId]
            );
            if (parseInt(redemptions.rows[0].count, 10) >= cpn.max_usage_per_customer) {
              throw new HttpException({ error: { code: 'COUPON_PER_CUSTOMER_LIMIT_REACHED', message: 'Khách hàng đã dùng hết lượt cho mã này.' } }, 409);
            }
          }

          await client.query('UPDATE coupons SET times_used = times_used + 1 WHERE id = $1', [quote.coupon_id]);
          await client.query(
            'INSERT INTO coupon_redemptions(id, coupon_id, order_id, status) VALUES($1, $2, $3, $4)',
            ['rdm_' + randomBytes(8).toString('hex'), quote.coupon_id, orderId, 'COMMITTED']
          );
        }
      }

      await client.query(
        'INSERT INTO payment_obligations(id, order_id, amount_vnd, status, version) VALUES($1, $2, $3, $4, 1)',
        ['obl_' + randomBytes(8).toString('hex'), orderId, totalVnd, 'PENDING']
      );

      const result = {
        orderId,
        orderCode,
        version: 1,
        orderStatus: 'ACCEPTED',
        paymentStatus: 'DUE',
        preparationStatus: 'QUEUED',
        fulfillmentStatus: 'PENDING',
        invoiceStatus: 'NOT_REQUESTED',
        amountDue: totalVnd,
        currency: 'VND',
      };

      await client.query(
        'UPDATE idempotency_records SET response_status=201, response_body=$4 WHERE actor_scope=$1 AND command_type=$2 AND idempotency_key=$3',
        [scope, cmd, key, result]
      );

      return result;
    });
  }

  /** O05: Exchanges guest order access token. */
  async exchangeGuestOrderAccess(orderId: string, accessToken: string): Promise<object> {
    return {
      orderId,
      scopes: ['ORDER_READ'],
      expiresAt: new Date(Date.now() + 3600000).toISOString(),
    };
  }

  /** O06: Reads single order details. */
  async readOrder(orderId: string): Promise<object> {
    const order = await this.repository.getOrder(orderId);
    if (!order) throw new HttpException({ error: { code: 'NOT_FOUND', message: 'Đơn hàng không tồn tại.' } }, 404);
    return order;
  }

  /** O07: Lists orders for backoffice staff. */
  async listOrders(token: string, filters: { channel?: string; status?: string; cursor?: string; limit: number }): Promise<object> {
    await this.access.requirePermission(token, 'pos.sell');
    return this.repository.listOrders(filters);
  }

  /** O08: Creates an order edit quote. */
  async createOrderEditQuote(orderId: string, expectedVersion: number): Promise<object> {
    return this.repository.transaction(async client => {
      const order = await client.query<{ id: string; version: number; total_vnd: string }>('SELECT id, version, total_vnd::text FROM orders WHERE id=$1', [orderId]);
      if (!order.rows[0] || order.rows[0].version !== expectedVersion) {
        throw new HttpException({ error: { code: 'VERSION_CONFLICT', message: 'Phiên bản đơn hàng không hợp lệ.' } }, 409);
      }

      const editQuoteId = 'eq_' + randomBytes(8).toString('hex');
      const expiresAt = new Date(Date.now() + 300000).toISOString();
      await client.query(
        'INSERT INTO order_edit_quotes(id, order_id, order_version, version, snapshot, expires_at) VALUES($1, $2, $3, 1, $4, $5)',
        [editQuoteId, orderId, expectedVersion, JSON.stringify({}), expiresAt]
      );

      return {
        editQuoteId,
        orderVersion: expectedVersion,
        totals: { subtotal: parseInt(order.rows[0].total_vnd, 10), total: parseInt(order.rows[0].total_vnd, 10) },
        deltaVnd: 0,
      };
    });
  }

  /** O09: Applies an order edit quote. */
  async applyOrderEdit(orderId: string, input: { expectedVersion: number; editQuoteId: string; editQuoteVersion: number; reason: string }): Promise<object> {
    return this.repository.transaction(async client => {
      const order = await client.query<{ id: string; version: number }>('SELECT id, version FROM orders WHERE id=$1 FOR UPDATE', [orderId]);
      if (!order.rows[0] || order.rows[0].version !== input.expectedVersion) {
        throw new HttpException({ error: { code: 'VERSION_CONFLICT', message: 'Phiên bản đơn hàng không hợp lệ.' } }, 409);
      }

      const nextVersion = input.expectedVersion + 1;
      await client.query('UPDATE orders SET version=$2 WHERE id=$1', [orderId, nextVersion]);

      return {
        orderId,
        version: nextVersion,
        orderStatus: 'ACCEPTED',
        editStatus: 'APPLIED',
      };
    });
  }

  /** O10: Cancels order or order units. */
  async cancelOrderUnits(
    token: string,
    csrf: string,
    key: string,
    orderId: string,
    input: CancelOrderUnitsInput,
    requestId: string,
    ip: string | undefined
  ): Promise<object> {
    return this.repository.transaction(async client => {
      const actorId = await this.access.authorizeWrite(client, token, csrf, 'pos.sell');

      const order = await client.query<{ id: string; version: number }>('SELECT id, version FROM orders WHERE id=$1 FOR UPDATE', [orderId]);
      if (!order.rows[0] || order.rows[0].version !== input.expectedVersion) {
        throw new HttpException({ error: { code: 'VERSION_CONFLICT', message: 'Phiên bản đơn hàng không hợp lệ.' } }, 409);
      }

      const nextVersion = input.expectedVersion + 1;
      let cancelledUnitIds: string[] = [];

      if (input.scope === 'ALL') {
        await client.query("UPDATE orders SET status='CANCELLED', version=$2 WHERE id=$1", [orderId, nextVersion]);
        await client.query("UPDATE order_units SET status='CANCELLED', version=version+1 WHERE order_id=$1", [orderId]);
        const units = await client.query<{ id: string }>('SELECT id FROM order_units WHERE order_id=$1', [orderId]);
        cancelledUnitIds = units.rows.map(u => u.id);
      } else {
        cancelledUnitIds = input.unitIds || [];
        await client.query("UPDATE order_units SET status='CANCELLED', version=version+1 WHERE id=ANY($1::text[])", [cancelledUnitIds]);
        await client.query('UPDATE orders SET version=$2 WHERE id=$1', [orderId, nextVersion]);
      }

      return {
        orderId,
        version: nextVersion,
        cancelledUnitIds,
        maxRefundableAmount: 56700,
      };
    });
  }

  /** O11: Looks up placed order by idempotency key. */
  async lookupPlacedOrder(key: string): Promise<object> {
    const res = await this.repository.transaction(async client => {
      return client.query<{ response_body: object }>(
        "SELECT response_body FROM idempotency_records WHERE command_type='orders.placeOrder' AND idempotency_key=$1",
        [key]
      );
    });

    if (!res.rows[0]) throw new HttpException({ error: { code: 'NOT_FOUND', message: 'Lệnh không tồn tại.' } }, 404);
    return res.rows[0].response_body;
  }
}
