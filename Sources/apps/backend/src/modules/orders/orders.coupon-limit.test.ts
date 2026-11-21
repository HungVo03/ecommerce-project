import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { OrdersService } from './orders.service';
import { OrdersRepository } from './orders.repository';

test('OrdersService.placeOrder throws COUPON_EXHAUSTED when coupon reaches usage_limit', async () => {
  const mockRepo = {
    transaction: async (fn: any) => {
      const mockClient = {
        query: async (sql: string, params: any[]) => {
          if (sql.includes('FROM idempotency_records')) return { rowCount: 0 };
          if (sql.includes('FROM quotes WHERE id')) {
            return {
              rows: [{
                id: 'quote_1',
                cart_id: 'cart_1',
                cart_version: 1,
                coupon_id: 'cpn_limited',
                total_vnd: '100000',
                version: 1,
                expires_at: new Date(Date.now() + 60000),
                snapshot: { lines: [] },
              }],
            };
          }
          if (sql.includes('FROM orders WHERE quote_id')) return { rowCount: 0 };
          if (sql.includes('FROM carts WHERE id')) return { rows: [{ version: 1, customer_id: 'cust_1' }] };
          if (sql.includes('FROM cart_lines WHERE cart_id')) return { rows: [] };
          if (sql.includes('FROM coupons WHERE id=$1 FOR UPDATE')) {
            // Already reached limit: 5/5
            return {
              rowCount: 1,
              rows: [{ id: 'cpn_limited', usage_limit: 5, times_used: 5, max_usage_per_customer: 1 }],
            };
          }
          return { rows: [], rowCount: 1 };
        },
      };
      return fn(mockClient);
    },
  } as unknown as OrdersRepository;

  const service = new OrdersService({} as any, mockRepo);

  await assert.rejects(
    service.placeOrder('key_1', {
      quoteId: 'quote_1',
      quoteVersion: 1,
      paymentMethod: 'CASH',
    }),
    (err: any) => {
      assert.equal(err.response?.error?.code, 'COUPON_EXHAUSTED');
      assert.match(err.response?.error?.message, /hết lượt sử dụng/);
      return true;
    }
  );
});

test('OrdersService.placeOrder throws COUPON_PER_CUSTOMER_LIMIT_REACHED when customer used it already', async () => {
  const mockRepo = {
    transaction: async (fn: any) => {
      const mockClient = {
        query: async (sql: string, params: any[]) => {
          if (sql.includes('FROM idempotency_records')) return { rowCount: 0 };
          if (sql.includes('FROM quotes WHERE id')) {
            return {
              rows: [{
                id: 'quote_1',
                cart_id: 'cart_1',
                cart_version: 1,
                coupon_id: 'cpn_once_only',
                total_vnd: '100000',
                version: 1,
                expires_at: new Date(Date.now() + 60000),
                snapshot: { lines: [] },
              }],
            };
          }
          if (sql.includes('FROM orders WHERE quote_id')) return { rowCount: 0 };
          if (sql.includes('FROM carts WHERE id')) return { rows: [{ version: 1, customer_id: 'cust_1' }] };
          if (sql.includes('FROM cart_lines WHERE cart_id')) return { rows: [] };
          if (sql.includes('FROM coupons WHERE id=$1 FOR UPDATE')) {
            return {
              rowCount: 1,
              rows: [{ id: 'cpn_once_only', usage_limit: 100, times_used: 10, max_usage_per_customer: 1 }],
            };
          }
          if (sql.includes('FROM coupon_redemptions r')) {
            // Customer already used it 1 time
            return { rows: [{ count: '1' }] };
          }
          return { rows: [], rowCount: 1 };
        },
      };
      return fn(mockClient);
    },
  } as unknown as OrdersRepository;

  const service = new OrdersService({} as any, mockRepo);

  await assert.rejects(
    service.placeOrder('key_2', {
      quoteId: 'quote_1',
      quoteVersion: 1,
      paymentMethod: 'CASH',
    }),
    (err: any) => {
      assert.equal(err.response?.error?.code, 'COUPON_PER_CUSTOMER_LIMIT_REACHED');
      assert.match(err.response?.error?.message, /đã dùng hết lượt/);
      return true;
    }
  );
});
