import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { hash as hashPassword } from 'argon2';
import { AccessService, hasPermission } from './access.service';
import { AccessRepository, Staff } from './access.repository';

test('valid credentials issue an MFA challenge without a session', async () => {
  const staff: Staff = { id: 'u1', username: 'staff', display_name: 'Staff', password_hash: await hashPassword('correct'), active: true, permissions: ['pos.sell'], mfa_secret_encrypted: 'configured', last_totp_step: '-1' };
  let stored = '';
  const repository = { allow: async () => true, findStaff: async () => staff, createChallenge: async (id: string) => { stored = id; } } as unknown as AccessRepository;
  const result = await new AccessService(repository).login({ username: 'staff', password: 'correct' }, '127.0.0.1');
  assert.equal((result.data as {state: string}).state, 'MFA_REQUIRED');
  assert.equal(result.token, undefined);
  assert.equal(stored.length, 64);
});

test('invalid password is rejected without creating a challenge', async () => {
  const staff = { id: 'u1', active: true, password_hash: await hashPassword('correct'), mfa_secret_encrypted: 'configured' };
  const repository = { allow: async () => true, findStaff: async () => staff, createChallenge: async () => { throw new Error('unexpected challenge'); } } as unknown as AccessRepository;
  await assert.rejects(() => new AccessService(repository).login({ username: 'staff', password: 'wrong' }, '127.0.0.1'), { status: 401 });
});

test('rate limit rejects before looking up credentials', async () => {
  const repository = { allow: async () => false } as unknown as AccessRepository;
  await assert.rejects(() => new AccessService(repository).login({ username: 'staff', password: 'x' }, '127.0.0.1'), { status: 429 });
});

test('hasPermission maps catalog permissions to backend checks without escalating write access', () => {
  assert.equal(hasPermission(['finance.read'], 'payments.read'), true);
  assert.equal(hasPermission(['cash.manage'], 'payments.read'), true);
  assert.equal(hasPermission(['pricing.manage'], 'pricing.promotions'), true);
  assert.equal(hasPermission(['pricing.promotions'], 'pricing.promotions'), true);
  assert.equal(hasPermission(['pricing.promotions'], 'pricing.manage'), false);
  assert.equal(hasPermission(['reports.read'], 'reports.analytics'), true);
  assert.equal(hasPermission(['care.read'], 'crm.read'), true);
  assert.equal(hasPermission(['care.read'], 'crm.identity.manage'), false);
});

test('identity distinguishes role_admin from role_manager and preserves roleNames', async () => {
  process.env.STORE_ID = 'store_test';
  const token = 'a'.repeat(43);
  const makeService = (roleIds: string[], roleNames: string[]) => new AccessService({
    findSessionStaff: async () => ({
      id: '1000000008', username: 'quan-ly', display_name: 'Nguyễn Văn Quản Lý',
      password_hash: 'h', active: true, permissions: ['staff.manage'],
      mfa_secret_encrypted: null, last_totp_step: '0', role_ids: roleIds, role_names: roleNames,
    } as Staff),
  } as unknown as AccessRepository);

  const manager = await makeService(['role_manager'], ['Quản Lý Cửa Hàng']).identity(token) as { role: string; roleIds: string[]; roleNames: string[] };
  assert.equal(manager.role, 'manager');
  assert.deepEqual(manager.roleIds, ['role_manager']);
  assert.deepEqual(manager.roleNames, ['Quản Lý Cửa Hàng']);

  const admin = await makeService(['admin'], ['Tổng Quản Lý']).identity(token) as { role: string; roleIds: string[]; roleNames: string[] };
  assert.equal(admin.role, 'admin');
  assert.deepEqual(admin.roleIds, ['role_admin']);
  assert.deepEqual(admin.roleNames, ['Tổng Quản Lý']);
});
