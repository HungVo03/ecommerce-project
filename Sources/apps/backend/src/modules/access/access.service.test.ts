import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { hash as hashPassword } from 'argon2';
import { AccessService } from './access.service';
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
