import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { deliveryFeeFor, isStoreOpen } from './sales-policy';

test('delivery threshold uses subtotal before discounts and preserves zero fees', () => {
  assert.equal(deliveryFeeFor(149999, 15000, 150000), 15000);
  assert.equal(deliveryFeeFor(150000, 15000, 150000), 0);
  assert.equal(deliveryFeeFor(1, 0, null), 0);
});

test('opening hours use the store timezone and exclude the closing instant', () => {
  const hours = [{dayOfWeek: 1, opensAt: '08:00', closesAt: '21:30'}];
  assert.equal(isStoreOpen(hours, 'Asia/Ho_Chi_Minh', new Date('2026-11-23T01:00:00Z')), true);
  assert.equal(isStoreOpen(hours, 'Asia/Ho_Chi_Minh', new Date('2026-11-23T14:30:00Z')), false);
  assert.equal(isStoreOpen(hours, 'Asia/Ho_Chi_Minh', new Date('2026-11-22T01:00:00Z')), false);
  assert.equal(isStoreOpen([], 'Asia/Ho_Chi_Minh', new Date()), false);
});
