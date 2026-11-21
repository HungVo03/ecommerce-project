import { HttpException, Injectable } from '@nestjs/common';
import { AccessService } from '../access/access.service';
import { CustomersRepository } from './customers.repository';

@Injectable()
export class CustomersService {
  constructor(
    private readonly access: AccessService,
    private readonly repository: CustomersRepository
  ) {}

  /** U01: Lists customer profiles for CRM. */
  async listCustomerProfiles(token: string, q?: string, limit = 20): Promise<object> {
    await this.access.requirePermission(token, 'crm.read');
    return this.repository.listCustomers(q, limit);
  }

  /** U02: Reads full customer profile. */
  async readCustomerProfile(token: string, customerId: string): Promise<object> {
    await this.access.requirePermission(token, 'crm.read');
    const profile = await this.repository.getCustomer(customerId);
    if (!profile) {
      throw new HttpException({ error: { code: 'NOT_FOUND', message: 'Khách hàng không tồn tại.' } }, 404);
    }
    return profile;
  }

  /** U03: Merges two customer identities. */
  async changeCustomerIdentity(
    token: string,
    csrf: string,
    input: { command: string; sourceCustomerId: string; targetCustomerId: string; expectedSourceVersion: number; expectedTargetVersion: number; reason: string }
  ): Promise<object> {
    return this.repository.transaction(async client => {
      const actorId = await this.access.authorizeWrite(client, token, csrf, 'crm.identity.manage');
      try {
        return await this.repository.mergeCustomers(client, actorId, input);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('VERSION_CONFLICT')) {
          throw new HttpException({ error: { code: 'VERSION_CONFLICT', message: 'Phiên bản khách hàng không khớp.' } }, 409);
        }
        throw err;
      }
    });
  }

  /** U04: Reads consent ledger for a customer. */
  async readConsentLedger(token: string, customerId: string): Promise<object> {
    await this.access.requirePermission(token, 'privacy.read');
    const records = await this.repository.listConsents(customerId);
    return {
      customerId,
      records,
    };
  }

  /** U05: Records consent choice. */
  async recordConsentChoice(input: {
    customerId?: string;
    subjectKeyHash?: string;
    noticeVersion: string;
    purpose: string;
    channel: string;
    granted: boolean;
    source: string;
  }): Promise<object> {
    return this.repository.recordConsent(input);
  }

  /** U06: Submits a new privacy request. */
  async submitPrivacyRequest(input: { requestType: string; contact?: string; customerId?: string }): Promise<object> {
    return this.repository.createPrivacyRequest(input);
  }

  /** U07: Processes a privacy request. */
  async processPrivacyRequest(
    token: string,
    csrf: string,
    requestId: string,
    input: { command: string; expectedVersion: number; reason?: string }
  ): Promise<object> {
    return this.repository.transaction(async client => {
      await this.access.authorizeWrite(client, token, csrf, 'privacy.manage');
      try {
        return await this.repository.processPrivacyRequest(client, requestId, input.expectedVersion, input.command);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('VERSION_CONFLICT')) {
          throw new HttpException({ error: { code: 'VERSION_CONFLICT', message: 'Phiên bản yêu cầu không khớp.' } }, 409);
        }
        throw err;
      }
    });
  }

  /** U08: Submits order feedback. */
  async submitOrderFeedback(input: { orderId: string; rating: number; comment?: string }): Promise<object> {
    return this.repository.createFeedback(input);
  }

  /** U09: Lists customer care cases. */
  async listCareCases(token: string, limit = 20): Promise<object> {
    await this.access.requirePermission(token, 'care.read');
    return this.repository.listCareCases(limit);
  }

  /** U10: Updates a care case. */
  async updateCareCase(
    token: string,
    csrf: string,
    caseId: string,
    input: { command: string; expectedVersion: number; assigneeId?: string; note?: string }
  ): Promise<object> {
    return this.repository.transaction(async client => {
      const actorId = await this.access.authorizeWrite(client, token, csrf, 'care.write');
      try {
        return await this.repository.updateCareCase(client, actorId, caseId, input);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('VERSION_CONFLICT')) {
          throw new HttpException({ error: { code: 'VERSION_CONFLICT', message: 'Phiên bản phiếu khiếu nại không khớp.' } }, 409);
        }
        throw err;
      }
    });
  }

  /** U11: Reads a privacy request by ID. */
  async readPrivacyRequest(requestId: string): Promise<object> {
    const req = await this.repository.getPrivacyRequest(requestId);
    if (!req) {
      throw new HttpException({ error: { code: 'NOT_FOUND', message: 'Yêu cầu quyền riêng tư không tồn tại.' } }, 404);
    }
    return req;
  }

  /** U12: Reads care case detail by ID. */
  async readCareCase(token: string, caseId: string): Promise<object> {
    await this.access.requirePermission(token, 'care.read');
    const c = await this.repository.getCareCase(caseId);
    if (!c) {
      throw new HttpException({ error: { code: 'NOT_FOUND', message: 'Phiếu khiếu nại không tồn tại.' } }, 404);
    }
    return c;
  }

  /** U13: Lists all privacy requests for admin. */
  async listPrivacyRequests(token: string, limit = 20): Promise<object> {
    await this.access.requirePermission(token, 'privacy.manage');
    return this.repository.listPrivacyRequests(limit);
  }
}
