import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { HttpException } from '@nestjs/common';
import { CustomersService } from './customers.service';
import type { AccessService } from '../access/access.service';
import type { CustomersRepository } from './customers.repository';

function createStubService(repoOverrides: Partial<CustomersRepository> = {}): CustomersService {
  const accessStub = {
    authorizeWrite: async () => '1000000002',
    requirePermission: async () => {},
  } as unknown as AccessService;

  const repoStub = {
    transaction: async <T>(cb: (client: unknown) => Promise<T>) => cb({}),
    ...repoOverrides,
  } as unknown as CustomersRepository;

  return new CustomersService(accessStub, repoStub);
}

test('updateCareCase maps missing case (NOT_FOUND) to HTTP 404', async () => {
  const service = createStubService({
    updateCareCase: async () => {
      throw new Error('NOT_FOUND');
    },
  });

  await assert.rejects(
    () =>
      service.updateCareCase('tok', 'csrf', 'missing_case', {
        command: 'RESOLVE',
        expectedVersion: 1,
        note: 'Done',
      }),
    (err: unknown) => {
      if (!(err instanceof HttpException) || err.getStatus() !== 404) return false;
      const body = err.getResponse() as { error?: { code?: string } };
      return body?.error?.code === 'NOT_FOUND';
    }
  );
});

test('updateCareCase maps stale expectedVersion (VERSION_CONFLICT) to HTTP 409', async () => {
  const service = createStubService({
    updateCareCase: async () => {
      throw new Error('VERSION_CONFLICT');
    },
  });

  await assert.rejects(
    () =>
      service.updateCareCase('tok', 'csrf', 'case_101', {
        command: 'RESOLVE',
        expectedVersion: 1,
        note: 'Done',
      }),
    (err: unknown) => {
      if (!(err instanceof HttpException) || err.getStatus() !== 409) return false;
      const body = err.getResponse() as { error?: { code?: string } };
      return body?.error?.code === 'VERSION_CONFLICT';
    }
  );
});

test('processPrivacyRequest maps NOT_FOUND to HTTP 404 and VERSION_CONFLICT to HTTP 409', async () => {
  const notFoundService = createStubService({
    processPrivacyRequest: async () => {
      throw new Error('NOT_FOUND');
    },
  });

  await assert.rejects(
    () => notFoundService.processPrivacyRequest('tok', 'csrf', 'missing_req', { command: 'COMPLETE', expectedVersion: 1 }),
    (err: unknown) => err instanceof HttpException && err.getStatus() === 404
  );

  const conflictService = createStubService({
    processPrivacyRequest: async () => {
      throw new Error('VERSION_CONFLICT');
    },
  });

  await assert.rejects(
    () => conflictService.processPrivacyRequest('tok', 'csrf', 'prv_102', { command: 'COMPLETE', expectedVersion: 1 }),
    (err: unknown) => err instanceof HttpException && err.getStatus() === 409
  );
});

test('createCareCase rejects empty issue with HTTP 400 and delegates valid creation', async () => {
  const capturedInputs: Array<Record<string, unknown>> = [];
  const service = createStubService({
    createCareCase: async (_client, _actorId, input) => {
      capturedInputs.push(input as unknown as Record<string, unknown>);
      return { caseId: 'cas_123', status: 'OPEN', version: 1 };
    },
  });

  await assert.rejects(
    () => service.createCareCase('tok', 'csrf', { customerName: 'Khách', issue: '   ' }),
    (err: unknown) => err instanceof HttpException && err.getStatus() === 400
  );

  const res = (await service.createCareCase('tok', 'csrf', {
    customerName: 'Hoàng Long',
    phone: '0901234567',
    orderCode: 'VRT-8812',
    stars: 9,
    priority: 'high',
    issue: 'Đổ trà khi giao',
  })) as { caseId: string; status: string; version: number };

  assert.equal(res.caseId, 'cas_123');
  assert.equal(res.status, 'OPEN');
  assert.equal(res.version, 1);
  assert.equal(capturedInputs[0]?.stars, 5);
  assert.equal(capturedInputs[0]?.priority, 'HIGH');
  assert.equal(capturedInputs[0]?.issue, 'Đổ trà khi giao');
});
