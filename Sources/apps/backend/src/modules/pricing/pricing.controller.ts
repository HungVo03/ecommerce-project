import { BadRequestException, Body, Controller, Get, HttpCode, Post, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { PricingService } from './pricing.service';
import { OrderChannel } from './promotions.types';

@Controller()
export class PricingController {
  constructor(private readonly service: PricingService) {}

  private extractToken(request: Request): string {
    const cookies = (request.headers.cookie ?? '')
      .split(';')
      .map(x => x.trim())
      .filter(x => x.startsWith('staff_session='));
    return cookies.length === 1 ? cookies[0].slice('staff_session='.length) : '';
  }

  /** Q01: Calculate price breakdown and issue quote. */
  @Post('quotes')
  @HttpCode(201)
  async createQuote(@Body() body: unknown): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ.' } });
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    const b = body as Record<string, unknown>;
    if (!b.cartId || !Number.isSafeInteger(b.cartVersion) || !b.fulfillment || typeof b.fulfillment !== 'object') throw invalid();

    const f = b.fulfillment as Record<string, unknown>;
    if (f.kind !== 'PICKUP' && f.kind !== 'DELIVERY') throw invalid();

    const data = await this.service.calculateQuote({
      cartId: b.cartId as string,
      cartVersion: Number(b.cartVersion),
      couponCode: (b.couponCode as string) || null,
      channel: (b.channel as OrderChannel) || 'WEB',
      fulfillment: {
        kind: f.kind as 'PICKUP' | 'DELIVERY',
        zoneId: (f.zoneId as string) || undefined,
      },
    });
    return { data };
  }

  /** Q02: Save or create coupon rule for admin. */
  @Post('pricing/admin/coupons')
  @HttpCode(200)
  async saveCoupon(
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response
  ): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ.' } });
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    const b = body as Record<string, unknown>;

    const token = this.extractToken(request);
    const data = await this.service.saveCouponRule(
      token,
      request.header('X-CSRF-Token') ?? '',
      {
        couponId: (b.couponId as string) ?? null,
        expectedVersion: b.expectedVersion !== undefined && b.expectedVersion !== null ? Number(b.expectedVersion) : null,
        code: String(b.code || ''),
        title: (b.title as string) || undefined,
        description: (b.description as string) || null,
        targetConfig: b.targetConfig,
        conditionRules: b.conditionRules,
        rewardRules: b.rewardRules,
        ruleType: b.ruleType as 'PERCENT' | 'FIXED',
        percentBasisPoints: b.percentBasisPoints !== undefined && b.percentBasisPoints !== null ? Number(b.percentBasisPoints) : null,
        amountVnd: b.amountVnd !== undefined && b.amountVnd !== null ? Number(b.amountVnd) : null,
        startsAt: (b.startsAt as string) || null,
        endsAt: (b.endsAt as string) || null,
        usageLimit: b.usageLimit !== undefined && b.usageLimit !== null ? Number(b.usageLimit) : null,
        maxUsagePerCustomer: b.maxUsagePerCustomer !== undefined && b.maxUsagePerCustomer !== null ? Number(b.maxUsagePerCustomer) : null,
        active: b.active !== false,
      },
      String(response.getHeader('X-Request-Id')),
      request.ip
    );
    return { data };
  }

  /** Q03: List coupon rules for admin. */
  @Get('pricing/admin/coupons')
  async listCoupons(@Query() query: Record<string, unknown>, @Req() request: Request): Promise<object> {
    const q = query as Record<string, string>;
    const token = this.extractToken(request);
    const data = await this.service.listCouponRules(token, {
      q: q.q,
      active: q.active === undefined ? undefined : q.active === 'true',
      cursor: q.cursor,
      limit: q.limit ? Number(q.limit) : 25,
    });
    return { data };
  }

  /** Q04: Public checkout fulfillment options. */
  @Get('checkout/fulfillment-options')
  async getFulfillmentOptions(): Promise<object> {
    const data = await this.service.listCheckoutFulfillmentOptions();
    return { data };
  }
}
