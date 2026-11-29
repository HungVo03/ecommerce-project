import { BadRequestException, Body, Controller, Get, HttpCode, Param, Post, Put, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { InventoryService } from './inventory.service';

@Controller('inventory')
export class InventoryController {
  constructor(private readonly service: InventoryService) {}

  private extractToken(request: Request): string {
    const auth = request.header('Authorization');
    if (auth && auth.startsWith('Bearer ')) return auth.slice(7).trim();
    const cookies = (request.headers.cookie ?? '')
      .split(';')
      .map(x => x.trim())
      .filter(x => x.startsWith('staff_session='));
    return cookies.length === 1 ? cookies[0].slice('staff_session='.length) : '';
  }

  /** I01: Lists ingredients in stock. */
  @Get('ingredients')
  async listIngredients(@Query() query: Record<string, unknown>, @Req() request: Request): Promise<object> {
    const q = query as Record<string, string>;
    const token = this.extractToken(request);
    const data = await this.service.listIngredients(token, {
      q: q.q,
      supplierId: q.supplierId,
      active: q.active === undefined ? undefined : q.active === 'true',
      lowStockOnly: q.lowStockOnly === 'true',
      cursor: q.cursor,
      limit: q.limit ? Number(q.limit) : 25,
    });
    return { data };
  }

  /** I02: Creates or updates an ingredient. */
  @Post('ingredients')
  @HttpCode(200)
  async saveIngredient(
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response
  ): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ.' } });
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    const b = body as Record<string, unknown>;
    if (
      typeof b.name !== 'string' || !b.name.trim() ||
      typeof b.unit !== 'string' || !b.unit.trim()
    ) throw invalid();

    const token = this.extractToken(request);
    const data = await this.service.saveIngredient(
      token,
      request.header('X-CSRF-Token') ?? '',
      {
        ingredientId: (b.ingredientId as string) ?? null,
        expectedVersion: b.expectedVersion !== undefined && b.expectedVersion !== null ? Number(b.expectedVersion) : null,
        name: b.name as string,
        unit: b.unit as string,
        lowStockThreshold: String(b.lowStockThreshold ?? '0'),
        supplierId: (b.supplierId as string) ?? null,
        active: b.active === undefined ? undefined : Boolean(b.active),
      },
      String(response.getHeader('X-Request-Id')),
      request.ip
    );
    return { data };
  }

  /** I07-all: Lists all BOM recipe versions across variants. */
  @Get('recipes')
  async listAllRecipes(@Req() request: Request): Promise<object> {
    const token = this.extractToken(request);
    const data = await this.service.listAllRecipes(token);
    return { data };
  }

  /** I03-update: Updates an existing BOM recipe version in-place. */
  @Put('recipes/:recipeId')
  @HttpCode(200)
  async updateRecipeVersion(
    @Param('recipeId') recipeId: string,
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response
  ): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ.' } });
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    const b = body as Record<string, unknown>;
    if (!Array.isArray(b.baseIngredients)) throw invalid();

    const token = this.extractToken(request);
    const data = await this.service.updateRecipeVersion(
      token,
      request.header('X-CSRF-Token') ?? '',
      recipeId,
      {
        effectiveAt: (b.effectiveAt as string) || new Date().toISOString(),
        baseIngredients: (b.baseIngredients as { ingredientId: string; quantity: string }[]),
        modifierDeltas: (b.modifierDeltas as { optionId: string; ingredients: { ingredientId: string; quantity: string }[] }[]) || [],
      },
      String(response.getHeader('X-Request-Id')),
      request.ip
    );
    return { data };
  }

  /** I03: Creates a new BOM recipe version. */
  @Post('recipes')
  @HttpCode(201)
  async createRecipeVersion(
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response
  ): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ.' } });
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    const b = body as Record<string, unknown>;
    if (!b.variantId || !Array.isArray(b.baseIngredients)) throw invalid();

    const token = this.extractToken(request);
    const data = await this.service.createRecipeVersion(
      token,
      request.header('X-CSRF-Token') ?? '',
      {
        variantId: b.variantId as string,
        expectedActiveVersion: Number(b.expectedActiveVersion ?? 1),
        updateRecipeId: typeof b.updateRecipeId === 'string' ? b.updateRecipeId : undefined,
        effectiveAt: (b.effectiveAt as string) || new Date().toISOString(),
        baseIngredients: (b.baseIngredients as { ingredientId: string; quantity: string }[]),
        modifierDeltas: (b.modifierDeltas as { optionId: string; ingredients: { ingredientId: string; quantity: string }[] }[]) || [],
      },
      String(response.getHeader('X-Request-Id')),
      request.ip
    );
    return { data };
  }

  /** I04: Reads stock levels, ledger movements and reservations. */
  @Get('stock')
  async readStockLedger(@Query() query: Record<string, unknown>, @Req() request: Request): Promise<object> {
    const q = query as Record<string, string>;
    const token = this.extractToken(request);
    const data = await this.service.readStockLedger(token, {
      ingredientId: q.ingredientId,
      cursor: q.cursor,
      limit: q.limit ? Number(q.limit) : 25,
    });
    return { data };
  }

  /** I05: Counts and adjusts on-hand stock. */
  @Post(['stock-adjustments', 'adjustments'])
  @HttpCode(201)
  async applyStockCount(
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response
  ): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ.' } });
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    const b = body as Record<string, unknown>;
    if (!b.ingredientId || !Number.isSafeInteger(b.expectedVersion)) throw invalid();
    const key = request.header('Idempotency-Key') ?? '';
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(key)) throw invalid();

    const token = this.extractToken(request);
    const data = await this.service.applyStockCount(
      token,
      request.header('X-CSRF-Token') ?? '',
      key,
      {
        ingredientId: b.ingredientId as string,
        expectedVersion: Number(b.expectedVersion),
        countedOnHand: String(b.countedOnHand ?? '0'),
        reason: (b.reason as string) || 'Stock count',
        reference: (b.reference as string) || 'REF',
      },
      String(response.getHeader('X-Request-Id')),
      request.ip
    );
    return { data };
  }

  /** I06: Creates or updates a supplier. */
  @Post('suppliers')
  @HttpCode(200)
  async saveSupplier(
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response
  ): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ.' } });
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    const b = body as Record<string, unknown>;
    if (typeof b.name !== 'string' || !b.name.trim()) throw invalid();

    const token = this.extractToken(request);
    const data = await this.service.saveSupplier(
      token,
      request.header('X-CSRF-Token') ?? '',
      {
        supplierId: (b.supplierId as string) ?? null,
        expectedVersion: b.expectedVersion !== undefined && b.expectedVersion !== null ? Number(b.expectedVersion) : null,
        name: b.name as string,
        active: b.active !== false,
      },
      String(response.getHeader('X-Request-Id')),
      request.ip
    );
    return { data };
  }

  /** I07: Lists recipe versions for a variant. */
  @Get('recipes/:variantId')
  async listRecipeVersions(@Param('variantId') variantId: string, @Req() request: Request): Promise<object> {
    const token = this.extractToken(request);
    const data = await this.service.listRecipeVersions(token, variantId);
    return { data };
  }
}
