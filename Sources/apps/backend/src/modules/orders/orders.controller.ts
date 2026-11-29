import { BadRequestException, Body, Controller, Get, HttpCode, Param, Post, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { OrdersService } from './orders.service';

@Controller()
export class OrdersController {
  constructor(private readonly service: OrdersService) {}

  private extractCartId(request: Request): string | undefined {
    return (
      (request.header('X-Cart-Id') as string) ||
      (request.headers.cookie ?? '')
        .split(';')
        .map(x => x.trim())
        .find(x => x.startsWith('cart_id='))
        ?.slice('cart_id='.length)
    );
  }

  private extractToken(request: Request): string {
    const auth = request.header('Authorization');
    if (auth && auth.startsWith('Bearer ')) return auth.slice(7).trim();
    const cookies = (request.headers.cookie ?? '')
      .split(';')
      .map(x => x.trim())
      .filter(x => x.startsWith('staff_session='));
    return cookies.length === 1 ? cookies[0].slice('staff_session='.length) : '';
  }

  /** O01: View current cart items. */
  @Get(['cart', 'orders/cart'])
  async getCart(@Req() request: Request, @Res({ passthrough: true }) response: Response): Promise<object> {
    const cartId = this.extractCartId(request);
    const data = await this.service.getOrCreateCart(cartId);
    response.setHeader('Set-Cookie', `cart_id=${data.id}; Path=/; HttpOnly; SameSite=Lax`);
    return { data };
  }

  /** Attaches the authenticated customer or a staff-selected member to the cart. */
  @Post('cart/member') @HttpCode(200)
  async attachMember(@Body() body: unknown, @Req() request: Request): Promise<object> {
    const cartId = this.extractCartId(request);
    if (!cartId || !body || typeof body !== 'object' || Array.isArray(body)) throw new BadRequestException();
    const b = body as Record<string, unknown>;
    if (!Number.isSafeInteger(b.expectedVersion) || (b.phone !== undefined && (typeof b.phone !== 'string' || !/^0[0-9]{9}$/.test(b.phone)))) throw new BadRequestException();
    return { data: await this.service.attachMember(cartId, Number(b.expectedVersion), this.extractToken(request), request.header('X-CSRF-Token') ?? '', b.phone as string | undefined) };
  }

  /** O02: Add item to cart. */
  @Post(['cart/lines', 'orders/cart/lines'])
  @HttpCode(201)
  async addCartLine(@Body() body: unknown, @Req() request: Request, @Res({ passthrough: true }) response: Response): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ.' } });
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    const b = body as Record<string, unknown>;
    if (!b.productId || !b.variantId || !Number.isSafeInteger(b.quantity) || Number(b.quantity) < 1) throw invalid();

    let cartId = this.extractCartId(request);
    if (!cartId) {
      const cart = await this.service.getOrCreateCart();
      cartId = cart.id;
      response.setHeader('Set-Cookie', `cart_id=${cartId}; Path=/; HttpOnly; SameSite=Lax`);
    }

    const data = await this.service.addCartLine(cartId, {
      expectedVersion: Number(b.expectedVersion ?? 1),
      productId: b.productId as string,
      variantId: b.variantId as string,
      optionIds: (b.optionIds as string[]) || [],
      quantity: Number(b.quantity),
      note: (b.note as string) || null,
    });
    return { data };
  }

  /** O03: Update or remove cart line. */
  @Post(['cart/line-commands', 'orders/cart/line-commands'])
  @HttpCode(200)
  async changeCartLine(@Body() body: unknown, @Req() request: Request): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ.' } });
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    const b = body as Record<string, unknown>;
    const cartId = this.extractCartId(request);
    if (!cartId) throw invalid();

    const data = await this.service.changeCartLine(cartId, {
      command: b.command as 'UPDATE' | 'REMOVE',
      expectedVersion: Number(b.expectedVersion ?? 1),
      lineId: b.lineId as string,
      variantId: b.variantId as string | undefined,
      optionIds: b.optionIds as string[] | undefined,
      quantity: b.quantity !== undefined ? Number(b.quantity) : undefined,
      note: (b.note as string) || null,
    });
    return { data };
  }

  /** O11: Lookup placed order command result. */
  @Get('orders/command-result')
  async lookupPlacedOrder(@Req() request: Request): Promise<object> {
    const key = request.header('Idempotency-Key') ?? '';
    if (!key) throw new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Thiếu Idempotency-Key.' } });
    const data = await this.service.lookupPlacedOrder(key);
    return { data };
  }

  /** O04: Place order and commit inventory. */
  @Post('orders')
  @HttpCode(201)
  async placeOrder(@Body() body: unknown, @Req() request: Request): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ.' } });
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    const b = body as Record<string, unknown>;
    const key = request.header('Idempotency-Key') ?? '';
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(key)) throw invalid();
    if (b.channel !== undefined && b.channel !== 'WEB' && b.channel !== 'POS') throw invalid();

    const data = await this.service.placeOrder(key, {
      quoteId: b.quoteId as string,
      quoteVersion: Number(b.quoteVersion ?? 1),
      paymentMethod: String(b.paymentMethod || 'ONLINE'),
      channel: b.channel as 'WEB' | 'POS' | undefined,
      contact: b.contact as { name: string; phone: string } | undefined,
      deliveryAddress: b.deliveryAddress as object | null | undefined,
      noticeVersion: b.noticeVersion as string | undefined,
      consents: b.consents as object[] | undefined,
    }, { token: this.extractToken(request), csrf: request.header('X-CSRF-Token') ?? '' });
    return { data };
  }

  /** O05: Exchange guest order access token. */
  @Post('guest/order-sessions')
  @HttpCode(200)
  async exchangeGuestOrderAccess(@Body() body: unknown): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ.' } });
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    const b = body as Record<string, unknown>;
    const data = await this.service.exchangeGuestOrderAccess(String(b.orderId || ''), String(b.accessToken || ''));
    return { data };
  }

  /** O07: List orders for staff. */
  @Get('orders')
  async listOrders(@Query() query: Record<string, unknown>, @Req() request: Request): Promise<object> {
    const q = query as Record<string, string>;
    const token = this.extractToken(request);
    const data = await this.service.listOrders(token, {
      channel: q.channel,
      status: q.status,
      cursor: q.cursor,
      limit: q.limit ? Number(q.limit) : 25,
    });
    return { data };
  }

  /** O06: View order details. */
  @Get('orders/:orderId')
  async getOrder(@Param('orderId') orderId: string, @Req() request: Request): Promise<object> {
    const token = this.extractToken(request);
    const guestToken =
      request.header('X-Guest-Order-Token') ||
      (typeof request.query.accessToken === 'string' ? request.query.accessToken : '') ||
      '';
    const data = await this.service.readOrder(orderId, { token, guestToken });
    return { data };
  }

  /** O08: Create order edit quote. */
  @Post('orders/:orderId/edit-quotes')
  @HttpCode(200)
  async createEditQuote(@Param('orderId') orderId: string, @Body() body: unknown): Promise<object> {
    const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
    const items = Array.isArray(b.items) ? (b.items as any[]) : undefined;
    const data = await this.service.createOrderEditQuote(orderId, Number(b?.expectedVersion ?? 1), items);
    return { data };
  }

  /** O09: Apply order edit. */
  @Post('orders/:orderId/apply-edit')
  @HttpCode(200)
  async applyEdit(@Param('orderId') orderId: string, @Body() body: unknown): Promise<object> {
    const b = body as Record<string, unknown>;
    const data = await this.service.applyOrderEdit(orderId, {
      expectedVersion: Number(b.expectedVersion ?? 1),
      editQuoteId: String(b.editQuoteId || ''),
      editQuoteVersion: Number(b.editQuoteVersion ?? 1),
      reason: String(b.reason || 'Edit'),
    });
    return { data };
  }

  /** O10: Cancel order or units. */
  @Post('orders/:orderId/cancel-commands')
  @HttpCode(200)
  async cancelOrderUnits(
    @Param('orderId') orderId: string,
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response
  ): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ.' } });
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    const b = body as Record<string, unknown>;
    const key = request.header('Idempotency-Key') ?? '';
    const token = this.extractToken(request);

    const data = await this.service.cancelOrderUnits(
      token,
      request.header('X-CSRF-Token') ?? '',
      key,
      orderId,
      {
        expectedVersion: Number(b.expectedVersion ?? 1),
        scope: b.scope as 'ALL' | 'UNITS',
        unitIds: b.unitIds as string[] | undefined,
        reason: String(b.reason || 'Cancel'),
      },
      String(response.getHeader('X-Request-Id')),
      request.ip
    );
    return { data };
  }
}
