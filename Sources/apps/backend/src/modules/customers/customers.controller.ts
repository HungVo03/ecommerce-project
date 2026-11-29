import { BadRequestException, Body, Controller, Get, HttpCode, Param, Post, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { CustomersService } from './customers.service';

@Controller()
export class CustomersController {
  constructor(private readonly service: CustomersService) {}

  private extractToken(request: Request): string {
    const auth = request.header('Authorization');
    if (auth && auth.startsWith('Bearer ')) return auth.slice(7).trim();
    const cookies = (request.headers.cookie ?? '')
      .split(';')
      .map(x => x.trim())
      .filter(x => x.startsWith('staff_session='));
    return cookies.length === 1 ? cookies[0].slice('staff_session='.length) : '';
  }

  /** U01: List customer profiles CRM. */
  @Get('customers')
  async listCustomerProfiles(@Req() request: Request, @Query('q') q?: string, @Query('limit') limitStr?: string): Promise<object> {
    const token = this.extractToken(request);
    const limit = Math.min(Math.max(parseInt(limitStr ?? '20', 10) || 20, 1), 100);
    const data = await this.service.listCustomerProfiles(token, q, limit);
    return { data };
  }

  /** U02: Read customer profile. */
  @Get('customers/:customerId')
  async readCustomerProfile(@Param('customerId') customerId: string, @Req() request: Request): Promise<object> {
    const token = this.extractToken(request);
    const data = await this.service.readCustomerProfile(token, customerId);
    return { data };
  }

  /** U03: Change/Merge customer identity. */
  @Post('customers/identity-commands')
  @HttpCode(200)
  async changeCustomerIdentity(@Body() body: unknown, @Req() request: Request): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ.' } });
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    const b = body as Record<string, unknown>;
    const command = b.command ? String(b.command).toUpperCase() : '';
    if (!command || !b.sourceCustomerId) throw invalid();
    if (command === 'MERGE' && !b.targetCustomerId) throw invalid();

    const token = this.extractToken(request);
    const csrf = request.header('X-CSRF-Token') ?? '';
    const data = await this.service.changeCustomerIdentity(token, csrf, {
      command,
      sourceCustomerId: String(b.sourceCustomerId),
      targetCustomerId: b.targetCustomerId ? String(b.targetCustomerId) : '',
      expectedSourceVersion: Number(b.expectedSourceVersion ?? 1),
      expectedTargetVersion: Number(b.expectedTargetVersion ?? 1),
      reason: String(b.reason ?? ''),
      identityIds: Array.isArray(b.identityIds) ? b.identityIds.map(String) : undefined,
      orderIds: Array.isArray(b.orderIds) ? b.orderIds.map(String) : undefined,
      displayName: b.displayName ? String(b.displayName) : undefined,
    });
    return { data };
  }

  /** U04: Read consent ledger. */
  @Get('customers/:customerId/consents')
  async readConsentLedger(@Param('customerId') customerId: string, @Req() request: Request): Promise<object> {
    const token = this.extractToken(request);
    const data = await this.service.readConsentLedger(token, customerId);
    return { data };
  }

  /** U05: Record consent choice. */
  @Post('privacy/consents')
  @HttpCode(200)
  async recordConsentChoice(@Body() body: unknown): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ.' } });
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    const b = body as Record<string, unknown>;
    if (!b.purpose || !b.channel || typeof b.granted !== 'boolean') throw invalid();

    const data = await this.service.recordConsentChoice({
      customerId: b.customerId ? String(b.customerId) : undefined,
      subjectKeyHash: b.subjectKeyHash ? String(b.subjectKeyHash) : undefined,
      noticeVersion: String(b.noticeVersion ?? 'v1.0'),
      purpose: String(b.purpose),
      channel: String(b.channel),
      granted: Boolean(b.granted),
      source: String(b.source ?? 'BANNER'),
    });
    return { data };
  }

  /** U06: Submit privacy request. */
  @Post('privacy/requests')
  @HttpCode(202)
  async submitPrivacyRequest(@Body() body: unknown): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ.' } });
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    const b = body as Record<string, unknown>;
    if (!b.requestType) throw invalid();

    const data = await this.service.submitPrivacyRequest({
      requestType: String(b.requestType),
      contact: b.contact ? String(b.contact) : undefined,
      customerId: b.customerId ? String(b.customerId) : undefined,
    });
    return { data };
  }

  /** U07: Process privacy request. */
  @Post('privacy/requests/:requestId/commands')
  @HttpCode(200)
  async processPrivacyRequest(
    @Param('requestId') requestId: string,
    @Body() body: unknown,
    @Req() request: Request
  ): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ.' } });
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    const b = body as Record<string, unknown>;
    if (!b.command || !Number.isSafeInteger(b.expectedVersion)) throw invalid();

    const token = this.extractToken(request);
    const csrf = request.header('X-CSRF-Token') ?? '';
    const data = await this.service.processPrivacyRequest(token, csrf, requestId, {
      command: String(b.command),
      expectedVersion: Number(b.expectedVersion),
      reason: b.reason ? String(b.reason) : undefined,
    });
    return { data };
  }

  /** U08: Submit order feedback. */
  @Post('feedback')
  @HttpCode(201)
  async submitFeedback(@Body() body: unknown): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ.' } });
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    const b = body as Record<string, unknown>;
    if (!b.orderId || typeof b.rating !== 'number' || b.rating < 1 || b.rating > 5) throw invalid();

    const data = await this.service.submitOrderFeedback({
      orderId: String(b.orderId),
      rating: Number(b.rating),
      comment: b.comment ? String(b.comment) : undefined,
    });
    return { data };
  }

  /** U09: List care cases. */
  @Get('care/cases')
  async listCareCases(@Req() request: Request, @Query('limit') limitStr?: string): Promise<object> {
    const token = this.extractToken(request);
    const limit = Math.min(Math.max(parseInt(limitStr ?? '20', 10) || 20, 1), 100);
    const data = await this.service.listCareCases(token, limit);
    return { data };
  }

  /** Create a new care case manually. */
  @Post('care/cases')
  @HttpCode(201)
  async createCareCase(@Body() body: unknown, @Req() request: Request): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ.' } });
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    const b = body as Record<string, unknown>;
    if (typeof b.issue !== 'string' || !b.issue.trim()) throw invalid();

    const token = this.extractToken(request);
    const csrf = request.header('X-CSRF-Token') ?? '';
    const data = await this.service.createCareCase(token, csrf, {
      customerName: b.customerName ? String(b.customerName) : undefined,
      phone: b.phone ? String(b.phone) : undefined,
      orderCode: b.orderCode ? String(b.orderCode) : undefined,
      orderId: b.orderId ? String(b.orderId) : undefined,
      customerId: b.customerId ? String(b.customerId) : undefined,
      stars: typeof b.stars === 'number' ? b.stars : Number(b.stars ?? 3),
      priority: b.priority ? String(b.priority) : undefined,
      issue: String(b.issue),
    });
    return { data };
  }

  /** U10: Update care case. */
  @Post('care/cases/:caseId/commands')
  @HttpCode(200)
  async updateCareCase(
    @Param('caseId') caseId: string,
    @Body() body: unknown,
    @Req() request: Request
  ): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ.' } });
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    const b = body as Record<string, unknown>;
    if (!b.command || !Number.isSafeInteger(b.expectedVersion)) throw invalid();

    const token = this.extractToken(request);
    const csrf = request.header('X-CSRF-Token') ?? '';
    const data = await this.service.updateCareCase(token, csrf, caseId, {
      command: String(b.command),
      expectedVersion: Number(b.expectedVersion),
      assigneeId: b.assigneeId ? String(b.assigneeId) : undefined,
      note: b.note ? String(b.note) : undefined,
      voucherCode: b.voucherCode ? String(b.voucherCode) : undefined,
    });
    return { data };
  }

  /** U11: Read privacy request detail. */
  @Get('privacy/requests/:requestId')
  async readPrivacyRequest(@Param('requestId') requestId: string): Promise<object> {
    const data = await this.service.readPrivacyRequest(requestId);
    return { data };
  }

  /** U12: Read care case detail. */
  @Get('care/cases/:caseId')
  async readCareCase(@Param('caseId') caseId: string, @Req() request: Request): Promise<object> {
    const token = this.extractToken(request);
    const data = await this.service.readCareCase(token, caseId);
    return { data };
  }

  /** U13: List privacy requests admin. */
  @Get('privacy/requests')
  async listPrivacyRequests(@Req() request: Request, @Query('limit') limitStr?: string): Promise<object> {
    const token = this.extractToken(request);
    const limit = Math.min(Math.max(parseInt(limitStr ?? '20', 10) || 20, 1), 100);
    const data = await this.service.listPrivacyRequests(token, limit);
    return { data };
  }
}
