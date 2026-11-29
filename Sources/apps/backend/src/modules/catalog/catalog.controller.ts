import { BadRequestException, Body, Controller, Get, HttpCode, Param, Post, Put, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { randomBytes } from 'node:crypto';
import { CatalogService } from './catalog.service';
import { ProductInput, SaveProductWorkflow } from '../../workflows/save-product.workflow';
import { ModifierInput, SaveModifiersWorkflow } from '../../workflows/save-modifiers.workflow';
import { AvailabilityInput, ChangeAvailabilityWorkflow } from '../../workflows/change-availability.workflow';
import { CategoryInput, SaveCategoryWorkflow } from '../../workflows/save-category.workflow';

@Controller('catalog/admin')
export class CatalogController {
  constructor(
    private readonly service: CatalogService,
    private readonly saveProduct: SaveProductWorkflow,
    private readonly saveModifiers: SaveModifiersWorkflow,
    private readonly availability: ChangeAvailabilityWorkflow,
    private readonly saveCategoryWorkflow: SaveCategoryWorkflow
  ) {}

  private extractToken(request: Request): string {
    const auth = request.header('Authorization');
    if (auth && auth.startsWith('Bearer ')) return auth.slice(7).trim();
    const cookies = (request.headers.cookie ?? '').split(';').map(x => x.trim()).filter(x => x.startsWith('staff_session='));
    return cookies.length === 1 ? cookies[0].slice('staff_session='.length) : '';
  }

  /** C04: Validates an idempotent availability command. */
  @Post(['availability-commands', 'admin/availability']) @HttpCode(200)
  async changeAvailability(@Body() body: unknown, @Req() request: Request, @Res({ passthrough: true }) response: Response): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Lệnh không hợp lệ.' } });
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    const b = body as Record<string, unknown>;
    const key = request.header('Idempotency-Key') || ('avail_' + randomBytes(8).toString('hex'));
    if (Object.keys(b).sort().join(',') !== 'command,expectedVersion,reason,resumeAt,targetId,targetType' ||
      !(b.command === 'SUSPEND' || b.command === 'RESUME') ||
      !(b.targetType === 'PRODUCT' || b.targetType === 'VARIANT' || b.targetType === 'OPTION') ||
      typeof b.targetId !== 'string' || !b.targetId || b.targetId.length > 100 ||
      !Number.isSafeInteger(b.expectedVersion) || Number(b.expectedVersion) < 1 ||
      typeof b.reason !== 'string' || !b.reason.trim() || b.reason.length > 500 ||
      !(b.resumeAt === null || typeof b.resumeAt === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(b.resumeAt) && Number.isFinite(Date.parse(b.resumeAt))) ||
      (b.command === 'RESUME' && b.resumeAt !== null)) throw invalid();
    const token = this.extractToken(request);
    const data = await this.availability.execute(token, request.header('X-CSRF-Token') ?? '', key, b as unknown as AvailabilityInput, String(response.getHeader('X-Request-Id')), request.ip);
    this.service.invalidateMenuCache();
    return { data };
  }

  /** C03: Validates groups, selection bounds, defaults and option surcharges. */
  @Put('products/:productId/modifier-groups') @HttpCode(200)
  async modifiers(@Param('productId') productId: string, @Body() body: unknown, @Req() request: Request, @Res({ passthrough: true }) response: Response): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Nhóm tùy chọn không hợp lệ.' } });
    if (!productId || productId.length > 100 || !body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    const b = body as Record<string, unknown>;
    if (Object.keys(b).sort().join(',') !== 'expectedVersion,groups' || !Number.isSafeInteger(b.expectedVersion) || Number(b.expectedVersion) < 1 ||
      !Array.isArray(b.groups) || b.groups.length > 100) throw invalid();
    const groupIds = new Set<string>(); const optionIds = new Set<string>();
    for (const group of b.groups) {
      if (!group || typeof group !== 'object' || Array.isArray(group)) throw invalid();
      const g = group as Record<string, unknown>;
      if (Object.keys(g).sort().join(',') !== 'id,maxSelections,minSelections,name,options' ||
        typeof g.id !== 'string' || !g.id || g.id.length > 100 || groupIds.has(g.id) ||
        typeof g.name !== 'string' || !g.name.trim() || g.name.length > 200 ||
        !Number.isSafeInteger(g.minSelections) || !Number.isSafeInteger(g.maxSelections) ||
        Number(g.minSelections) < 0 || Number(g.maxSelections) < Number(g.minSelections) ||
        !Array.isArray(g.options) || g.options.length > 100 || Number(g.maxSelections) > g.options.length) throw invalid();
      groupIds.add(g.id); let defaults = 0; let active = 0;
      for (const option of g.options) {
        if (!option || typeof option !== 'object' || Array.isArray(option)) throw invalid();
        const o = option as Record<string, unknown>;
        if (Object.keys(o).sort().join(',') !== 'active,id,isDefault,name,surcharge' ||
          typeof o.id !== 'string' || !o.id || o.id.length > 100 || optionIds.has(o.id) ||
          typeof o.name !== 'string' || !o.name.trim() || o.name.length > 200 ||
          !Number.isSafeInteger(o.surcharge) || Number(o.surcharge) < 0 ||
          typeof o.isDefault !== 'boolean' || typeof o.active !== 'boolean' ||
          (o.isDefault && (!o.active || Number(o.surcharge) > 0))) throw invalid();
        optionIds.add(o.id); if (o.active) active++; if (o.isDefault) defaults++;
      }
      if (active < Number(g.minSelections) || defaults > Number(g.maxSelections)) throw invalid();
    }
    const token = this.extractToken(request);
    const data = await this.saveModifiers.execute(token, request.header('X-CSRF-Token') ?? '', productId, b as unknown as ModifierInput, String(response.getHeader('X-Request-Id')), request.ip);
    this.service.invalidateMenuCache();
    return { data };
  }

  /** C02: Validates product data before running the catalog and pricing workflow. */
  @Post('products') @HttpCode(200)
  async save(@Body() body: unknown, @Req() request: Request, @Res({ passthrough: true }) response: Response): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ.' } });
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    const b = body as Record<string, unknown>;
    const keysStr = Object.keys(b).sort().join(',');
    if ((keysStr !== 'active,categoryId,expectedVersion,imageId,name,productId,slug,variants' &&
         keysStr !== 'active,categoryId,expectedVersion,imageId,imageUrl,name,productId,slug,variants') ||
      !(b.productId === null || typeof b.productId === 'string' && b.productId.length > 0 && b.productId.length <= 100) ||
      !(b.productId === null ? b.expectedVersion === null : Number.isSafeInteger(b.expectedVersion) && Number(b.expectedVersion) > 0) ||
      typeof b.name !== 'string' || !b.name.trim() || b.name.length > 200 ||
      typeof b.slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(b.slug) || b.slug.length > 200 ||
      typeof b.categoryId !== 'string' || !b.categoryId || b.categoryId.length > 100 ||
      typeof b.active !== 'boolean' || !(b.imageId === null || typeof b.imageId === 'string' && !!b.imageId && b.imageId.length <= 100) ||
      (b.imageUrl !== undefined && b.imageUrl !== null && (typeof b.imageUrl !== 'string' || b.imageUrl.length > 2000)) ||
      !Array.isArray(b.variants) || b.variants.length < 1 || b.variants.length > 100) throw invalid();
    const ids = new Set<string>();
    for (const variant of b.variants) {
      if (!variant || typeof variant !== 'object' || Array.isArray(variant)) throw invalid();
      const v = variant as Record<string, unknown>;
      if (Object.keys(v).sort().join(',') !== 'id,name,price' || typeof v.id !== 'string' || !v.id || v.id.length > 100 || ids.has(v.id) ||
        typeof v.name !== 'string' || !v.name.trim() || v.name.length > 100 ||
        !Number.isSafeInteger(v.price) || Number(v.price) < 0) throw invalid();
      ids.add(v.id);
    }
    const token = this.extractToken(request);
    const data = await this.saveProduct.execute(token, request.header('X-CSRF-Token') ?? '', b as unknown as ProductInput, String(response.getHeader('X-Request-Id')), request.ip);
    this.service.invalidateMenuCache();
    return { data };
  }

  /** C01: Lists catalog products after validating filters and staff permission. */
  @Get('products')
  async list(@Query() query: Record<string, unknown>, @Req() request: Request): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Bộ lọc không hợp lệ.' } });
    if (Object.keys(query).some(k => !['q', 'categoryId', 'active', 'cursor', 'limit'].includes(k)) ||
      Object.values(query).some(v => typeof v !== 'string' || v.length > 200)) throw invalid();
    const q = query as Record<string, string>;
    if ((q.categoryId !== undefined && !q.categoryId) || (q.cursor !== undefined && !q.cursor) ||
      (q.active !== undefined && q.active !== 'true' && q.active !== 'false') ||
      (q.limit !== undefined && !/^(?:[1-9]|[1-9]\d|100)$/.test(q.limit))) throw invalid();
    const token = this.extractToken(request);
    return { data: await this.service.listProducts(token, { q: q.q, categoryId: q.categoryId, active: q.active === undefined ? undefined : q.active === 'true', cursor: q.cursor, limit: q.limit ? Number(q.limit) : 25 }) };
  }

  /** C08: Reads full product configuration for administration. */
  @Get('products/:productId')
  async getProduct(@Param('productId') productId: string, @Req() request: Request): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Mã món không hợp lệ.' } });
    if (!productId || productId.length > 100) throw invalid();
    const token = this.extractToken(request);
    return { data: await this.service.readAdminProduct(token, productId) };
  }

  /** C07: Creates or updates a category. */
  @Post('categories') @HttpCode(200)
  async saveCategory(@Body() body: unknown, @Req() request: Request, @Res({ passthrough: true }) response: Response): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu danh mục không hợp lệ.' } });
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    const b = body as Record<string, unknown>;
    if (Object.keys(b).sort().join(',') !== 'active,categoryId,expectedVersion,name,slug,sortOrder' ||
      !(b.categoryId === null || typeof b.categoryId === 'string' && b.categoryId.length > 0 && b.categoryId.length <= 100) ||
      !(b.categoryId === null ? b.expectedVersion === null : Number.isSafeInteger(b.expectedVersion) && Number(b.expectedVersion) > 0) ||
      typeof b.name !== 'string' || !b.name.trim() || b.name.length > 200 ||
      typeof b.slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(b.slug) || b.slug.length > 200 ||
      typeof b.active !== 'boolean' || !Number.isSafeInteger(b.sortOrder)) throw invalid();
    const token = this.extractToken(request);
    const data = await this.saveCategoryWorkflow.execute(
      token,
      request.header('X-CSRF-Token') ?? '',
      b as unknown as CategoryInput,
      String(response.getHeader('X-Request-Id')),
      request.ip
    );
    this.service.invalidateMenuCache();
    return { data };
  }
}
