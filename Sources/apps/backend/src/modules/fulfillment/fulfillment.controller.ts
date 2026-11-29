import { BadRequestException, Body, Controller, Get, HttpCode, Param, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { randomBytes } from 'node:crypto';
import { FulfillmentService } from './fulfillment.service';

@Controller('fulfillment')
export class FulfillmentController {
  constructor(private readonly service: FulfillmentService) {}

  private extractToken(request: Request): string {
    const auth = request.header('Authorization');
    if (auth && auth.startsWith('Bearer ')) return auth.slice(7).trim();
    const cookies = (request.headers.cookie ?? '')
      .split(';')
      .map(x => x.trim())
      .filter(x => x.startsWith('staff_session='));
    return cookies.length === 1 ? cookies[0].slice('staff_session='.length) : '';
  }

  /** F01: View preparation queue and estimated wait time. */
  @Get('preparation-queue')
  async getPreparationQueue(@Req() request: Request): Promise<object> {
    const token = this.extractToken(request);
    const data = await this.service.readPreparationQueue(token);
    return { data };
  }

  /** F02: Start preparation of a drink unit. */
  @Post('order-units/:unitId/start')
  @HttpCode(200)
  async startPreparation(
    @Param('unitId') unitId: string,
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response
  ): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ.' } });
    if (!unitId || !body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    const b = body as Record<string, unknown>;
    if (!Number.isSafeInteger(b.expectedVersion) || Number(b.expectedVersion) < 1) throw invalid();
    const key = request.header('Idempotency-Key') ?? '';
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(key)) throw invalid();

    const token = this.extractToken(request);
    const data = await this.service.startPreparation(
      token,
      request.header('X-CSRF-Token') ?? '',
      key,
      unitId,
      Number(b.expectedVersion),
      String(response.getHeader('X-Request-Id')),
      request.ip
    );
    return { data };
  }

  /** F03: Update preparation status (READY / REPORT_ISSUE). */
  @Post(['order-units/:unitId/status-commands', 'order-units/:unitId/ready'])
  @HttpCode(200)
  async updatePreparationStatus(
    @Param('unitId') unitId: string,
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response
  ): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ.' } });
    if (!unitId) throw invalid();
    const b = (body && typeof body === 'object' && !Array.isArray(body)) ? body as Record<string, unknown> : {};
    const command = b.command || (request.url.includes('/ready') ? 'READY' : undefined);
    if (command !== 'READY' && command !== 'REPORT_ISSUE') throw invalid();
    if (command === 'REPORT_ISSUE' && (typeof b.reason !== 'string' || !b.reason.trim())) throw invalid();
    const key = request.header('Idempotency-Key') || ('auto_status_' + randomBytes(8).toString('hex'));

    const token = this.extractToken(request);
    const data = await this.service.updatePreparationStatus(
      token,
      request.header('X-CSRF-Token') ?? '',
      key,
      unitId,
      {
        expectedVersion: Number(b.expectedVersion ?? 1),
        command: command as 'READY' | 'REPORT_ISSUE',
        reason: (b.reason as string) ?? null,
      },
      String(response.getHeader('X-Request-Id')),
      request.ip
    );
    return { data };
  }

  /** F04: Remake drink unit due to issue. */
  @Post(['order-units/:unitId/remakes', 'order-units/:unitId/remake'])
  @HttpCode(201)
  async remakeUnit(
    @Param('unitId') unitId: string,
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response
  ): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ.' } });
    if (!unitId) throw invalid();
    const b = (body && typeof body === 'object' && !Array.isArray(body)) ? body as Record<string, unknown> : {};
    const key = request.header('Idempotency-Key') || ('auto_remake_' + randomBytes(8).toString('hex'));

    const token = this.extractToken(request);
    const data = await this.service.remakeUnit(
      token,
      request.header('X-CSRF-Token') ?? '',
      key,
      unitId,
      {
        expectedVersion: Number(b.expectedVersion ?? 1),
        reason: String(b.reason || 'Remake requested'),
      },
      String(response.getHeader('X-Request-Id')),
      request.ip
    );
    return { data };
  }

  /** F05: Hand off order to customer or courier. */
  @Post(['orders/:orderId/handoffs', 'orders/:orderId/handoff'])
  @HttpCode(201)
  async handoffOrder(
    @Param('orderId') orderId: string,
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response
  ): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ.' } });
    if (!orderId) throw invalid();
    const b = (body && typeof body === 'object' && !Array.isArray(body)) ? body as Record<string, unknown> : {};
    const recipientType = (b.recipientType === 'COURIER' ? 'COURIER' : 'CUSTOMER');
    const recipientRef = String(b.recipientRef || 'Direct Handoff');
    const key = request.header('Idempotency-Key') || ('auto_handoff_' + randomBytes(8).toString('hex'));

    const token = this.extractToken(request);
    const data = await this.service.handoffOrder(
      token,
      request.header('X-CSRF-Token') ?? '',
      key,
      orderId,
      {
        expectedVersion: Number(b.expectedVersion ?? 1),
        recipientType,
        recipientRef,
      },
      String(response.getHeader('X-Request-Id')),
      request.ip
    );
    return { data };
  }

  /** F06: Record delivery outcome from courier. */
  @Post('orders/:orderId/delivery-outcomes')
  @HttpCode(200)
  async recordDeliveryOutcome(
    @Param('orderId') orderId: string,
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response
  ): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ.' } });
    if (!orderId || !body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    const b = body as Record<string, unknown>;
    if (!Number.isSafeInteger(b.expectedVersion) || Number(b.expectedVersion) < 1) throw invalid();
    if (b.outcome !== 'DELIVERED') throw invalid();
    if (typeof b.reference !== 'string' || !b.reference.trim()) throw invalid();
    const key = request.header('Idempotency-Key') ?? '';
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(key)) throw invalid();

    const token = this.extractToken(request);
    const data = await this.service.recordDeliveryOutcome(
      token,
      request.header('X-CSRF-Token') ?? '',
      key,
      orderId,
      {
        expectedVersion: Number(b.expectedVersion),
        outcome: b.outcome,
        reference: b.reference,
      },
      String(response.getHeader('X-Request-Id')),
      request.ip
    );
    return { data };
  }

  /** F07: Record fulfillment exception (failed delivery / customer refused). */
  @Post('orders/:orderId/exceptions')
  @HttpCode(200)
  async recordFulfillmentException(
    @Param('orderId') orderId: string,
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response
  ): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ.' } });
    if (!orderId || !body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    const b = body as Record<string, unknown>;
    if (!Number.isSafeInteger(b.expectedVersion) || Number(b.expectedVersion) < 1) throw invalid();
    if (typeof b.reason !== 'string' || !b.reason.trim()) throw invalid();
    if (b.returnAction !== 'RETURN_TO_STORE' && b.returnAction !== 'DISCARD') throw invalid();
    const key = request.header('Idempotency-Key') ?? '';
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(key)) throw invalid();

    const token = this.extractToken(request);
    const data = await this.service.recordFulfillmentException(
      token,
      request.header('X-CSRF-Token') ?? '',
      key,
      orderId,
      {
        expectedVersion: Number(b.expectedVersion),
        reason: b.reason,
        returnAction: b.returnAction,
      },
      String(response.getHeader('X-Request-Id')),
      request.ip
    );
    return { data };
  }
}
