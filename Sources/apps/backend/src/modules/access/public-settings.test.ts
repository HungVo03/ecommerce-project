import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { publicSettings } from './public-settings';

test('public settings exposes contact fields but never internal configuration', () => {
  const result = publicSettings({ displayName: 'Cửa hàng', hotline: '1900', hours: [{dayOfWeek: 1, opensAt: '08:00', closesAt: '21:00'}], customConfig: { address: 'Địa chỉ mới', bankAccountNumber: '123', aiSystemPromptSnippet: 'private' } });
  assert.deepEqual(result, { displayName: 'Cửa hàng', hotline: '1900', address: 'Địa chỉ mới', deliveryFeeVnd: 0, freeDeliveryThreshold: null, pickupEnabled: false, deliveryEnabled: false, hours: [{dayOfWeek: 1, opensAt: '08:00', closesAt: '21:00'}] });
});
