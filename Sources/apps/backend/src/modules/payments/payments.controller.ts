import { BadRequestException, Body, Controller, Get, HttpCode, Param, Post, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { PaymentsService } from './payments.service';

@Controller()
export class PaymentsController {
  constructor(private readonly service: PaymentsService) {}

  private extractToken(request: Request): string {
    const auth = request.header('Authorization');
    if (auth && auth.startsWith('Bearer ')) return auth.slice(7).trim();
    const cookies = (request.headers.cookie ?? '')
      .split(';')
      .map(x => x.trim())
      .filter(x => x.startsWith('staff_session='));
    return cookies.length === 1 ? cookies[0].slice('staff_session='.length) : '';
  }

  /** P01: Start an online payment attempt. */
  @Post('orders/:orderId/payment-attempts')
  @HttpCode(200)
  async startPayment(@Param('orderId') orderId: string, @Body() body: unknown): Promise<object> {
    const b = (body && typeof body === 'object' && !Array.isArray(body)) ? body as Record<string, unknown> : {};
    const method = String(b.paymentMethod || 'GATEWAY');
    const data = await this.service.startOnlinePayment(orderId, method);
    return { data };
  }

  /** P02: Read payment attempt status. */
  @Get('orders/:orderId/payment-attempts/:attemptId')
  async getPaymentAttempt(@Param('orderId') orderId: string, @Param('attemptId') attemptId: string): Promise<object> {
    const data = await this.service.readPaymentAttempt(orderId, attemptId);
    return { data };
  }

  /** P03: Webhook from payment gateway. */
  @Post('webhooks/payments/:provider')
  @HttpCode(200)
  async receiveWebhook(@Param('provider') provider: string, @Body() body: unknown, @Req() request: Request): Promise<object> {
    const payload = (body && typeof body === 'object' && !Array.isArray(body)) ? body as Record<string, unknown> : {};
    const signature = request.header('X-Webhook-Signature') ?? request.header('X-Signature') ?? '';
    const data = await this.service.receivePaymentWebhook(provider, payload, signature);
    return { data };
  }

  /** P04: List payment exceptions. */
  @Get('payments/exceptions')
  async listExceptions(
    @Req() request: Request,
    @Query('kind') kind?: string,
    @Query('status') status?: string,
    @Query('cursor') cursor?: string,
    @Query('limit') limitStr?: string
  ): Promise<object> {
    const token = this.extractToken(request);
    const limit = Math.min(Math.max(parseInt(limitStr ?? '20', 10) || 20, 1), 100);
    const data = await this.service.listPaymentExceptions(token, { kind, status, cursor, limit });
    return { data };
  }

  /** P05: Resolve payment exception. */
  @Post('payments/exceptions/:exceptionId/commands')
  @HttpCode(200)
  async resolveException(
    @Param('exceptionId') exceptionId: string,
    @Body() body: unknown,
    @Req() request: Request
  ): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ.' } });
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    const b = body as Record<string, unknown>;
    if (!Number.isSafeInteger(b.expectedVersion) || !b.command) throw invalid();

    const token = this.extractToken(request);
    const csrf = request.header('X-CSRF-Token') ?? '';
    const data = await this.service.resolvePaymentException(token, csrf, exceptionId, {
      expectedVersion: Number(b.expectedVersion),
      command: String(b.command),
      reason: String(b.reason ?? ''),
    });
    return { data };
  }

  /** P06: Record cash collection at POS counter or COD. */
  @Post(['orders/:orderId/cash-collections', 'payments/cash/collect'])
  @HttpCode(200)
  async recordCashCollection(
    @Param('orderId') orderIdParam: string | undefined,
    @Body() body: unknown,
    @Req() request: Request
  ): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ.' } });
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    const b = body as Record<string, unknown>;
    const orderId = orderIdParam || String(b.orderId || '');
    if (!orderId) throw invalid();
    const method = String(b.method || 'CASH');
    const tendered = typeof b.tenderedAmount === 'number' ? b.tenderedAmount : Number(b.amount || 0);

    const token = this.extractToken(request);
    const csrf = request.header('X-CSRF-Token') ?? '';
    const data = await this.service.recordCashCollection(token, csrf, orderId, {
      method,
      expectedOrderVersion: Number(b.expectedOrderVersion ?? 1),
      shiftId: b.shiftId ? String(b.shiftId) : null,
      tenderedAmount: tendered,
      collectorId: b.collectorId ? String(b.collectorId) : null,
    });
    return { data };
  }

  /** P07: Request refund. */
  @Post('orders/:orderId/refunds')
  @HttpCode(200)
  async requestRefund(
    @Param('orderId') orderId: string,
    @Body() body: unknown,
    @Req() request: Request
  ): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ.' } });
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    const b = body as Record<string, unknown>;
    if (!Number.isSafeInteger(b.expectedOrderVersion) || !Array.isArray(b.unitIds)) throw invalid();

    const token = this.extractToken(request);
    const csrf = request.header('X-CSRF-Token') ?? '';
    const data = await this.service.requestRefund(token, csrf, orderId, {
      expectedOrderVersion: Number(b.expectedOrderVersion),
      unitIds: b.unitIds.map(String),
      reason: String(b.reason ?? ''),
      returnDeliveryFee: Boolean(b.returnDeliveryFee),
    });
    return { data };
  }

  /** P08: List refunds for an order. */
  @Get('orders/:orderId/refunds')
  async listRefunds(@Param('orderId') orderId: string, @Req() request: Request): Promise<object> {
    const token = this.extractToken(request);
    const data = await this.service.listRefunds(token, orderId);
    return { data };
  }

  /** P09: Read order invoice status. */
  @Get('orders/:orderId/invoice')
  async getInvoice(@Param('orderId') orderId: string): Promise<object> {
    const data = await this.service.readInvoiceStatus(orderId);
    return { data };
  }

  /** P10: Open cash shift. */
  @Post(['cash-shifts', 'payments/cash-shifts'])
  @HttpCode(201)
  async openCashShift(@Body() body: unknown, @Req() request: Request): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ.' } });
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    const b = body as Record<string, unknown>;
    const amount = typeof b.openingAmount === 'number' ? b.openingAmount : Number(b.amount || 0);

    const token = this.extractToken(request);
    const csrf = request.header('X-CSRF-Token') ?? '';
    const data = await this.service.openCashShift(token, csrf, amount);
    return { data };
  }

  /** P11: Close cash shift and balance cash. */
  @Post(['cash-shifts/:shiftId/close', 'payments/cash-shifts/:shiftId/close'])
  @HttpCode(200)
  async closeCashShift(
    @Param('shiftId') shiftId: string,
    @Body() body: unknown,
    @Req() request: Request
  ): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ.' } });
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    const b = body as Record<string, unknown>;
    const amount = typeof b.countedAmount === 'number' ? b.countedAmount : Number(b.amount || 0);

    const token = this.extractToken(request);
    const csrf = request.header('X-CSRF-Token') ?? '';
    const data = await this.service.closeCashShift(token, csrf, shiftId, {
      expectedVersion: Number(b.expectedVersion ?? 1),
      countedAmount: amount,
      varianceReason: b.varianceReason ? String(b.varianceReason) : undefined,
    });
    return { data };
  }

  /** P12: Read POS receipt for an order. */
  @Get('orders/:orderId/receipt')
  async getReceipt(@Param('orderId') orderId: string, @Req() request: Request): Promise<object> {
    const token = this.extractToken(request);
    const data = await this.service.readPosReceipt(token, orderId);
    return { data };
  }

  /** P13: List cash shifts history. */
  @Get(['cash-shifts', 'payments/cash-shifts'])
  async listCashShifts(
    @Req() request: Request,
    @Query('status') status?: string,
    @Query('cursor') cursor?: string,
    @Query('limit') limitStr?: string
  ): Promise<object> {
    const token = this.extractToken(request);
    const limit = Math.min(Math.max(parseInt(limitStr ?? '20', 10) || 20, 1), 100);
    const data = await this.service.listCashShifts(token, { status, cursor, limit });
    return { data };
  }

  /** P14: Reconcile refund. */
  @Post('orders/:orderId/refunds/:refundId/reconciliation-commands')
  @HttpCode(200)
  async reconcileRefund(
    @Param('orderId') orderId: string,
    @Param('refundId') refundId: string,
    @Body() body: unknown,
    @Req() request: Request
  ): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ.' } });
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    const b = body as Record<string, unknown>;
    if (!b.command || !Number.isSafeInteger(b.expectedRefundVersion)) throw invalid();

    const token = this.extractToken(request);
    const csrf = request.header('X-CSRF-Token') ?? '';
    const data = await this.service.reconcileRefund(token, csrf, orderId, refundId, {
      command: String(b.command),
      expectedRefundVersion: Number(b.expectedRefundVersion),
      reason: String(b.reason ?? ''),
    });
    return { data };
  }
}
