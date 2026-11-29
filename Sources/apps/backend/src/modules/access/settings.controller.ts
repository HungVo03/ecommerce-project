import { BadRequestException, Body, Controller, Get, HttpCode, Put, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { AccessService, StoreSettingsInput } from './access.service';

@Controller('settings')
export class SettingsController {
  constructor(private readonly service: AccessService) {}

  /** Public contact details; excludes administrative and payment configuration. */
  @Get('public')
  async readPublic(@Res({passthrough:true}) response: Response): Promise<object> {
    response.setHeader('Cache-Control', 'no-store');
    return {data: await this.service.readPublicStoreSettings()};
  }

  /** Reads the current store configuration for an authorized staff session. */
  @Get('store')
  async read(@Req() request: Request): Promise<object> {
    const auth = request.header('Authorization');
    const token = (auth && auth.startsWith('Bearer ')) ? auth.slice(7).trim() : (() => {
      const cookies = (request.headers.cookie ?? '').split(';').map(x => x.trim()).filter(x => x.startsWith('staff_session='));
      return cookies.length === 1 ? cookies[0].slice('staff_session='.length) : '';
    })();
    return {data:await this.service.readStoreSettings(token)};
  }

  /** Validates the defined store fields before saving them. */
  @Put('store') @HttpCode(200)
  async save(@Body() body: unknown, @Req() request: Request, @Res({passthrough:true}) response: Response): Promise<object> {
    const invalid = () => new BadRequestException({error:{code:'VALIDATION_ERROR',message:'Dữ liệu không hợp lệ.'}});
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    const b = body as Record<string, unknown>;
    if (Object.keys(b).some(k => !['expectedVersion','displayName','timeZone','pickupEnabled','deliveryEnabled','hours','hotline','deliveryFeeVnd','deliveryRadiusKm','overloadOrderLimit','customConfig'].includes(k)) ||
      !Number.isSafeInteger(b.expectedVersion) || Number(b.expectedVersion) < 1 ||
      typeof b.displayName !== 'string' || !b.displayName.trim() || b.displayName.length > 200 ||
      typeof b.timeZone !== 'string' || b.timeZone.length > 100 ||
      typeof b.pickupEnabled !== 'boolean' || typeof b.deliveryEnabled !== 'boolean' ||
      typeof b.hotline !== 'string' || !b.hotline.trim() || b.hotline.length > 30 ||
      !Number.isInteger(b.deliveryFeeVnd) || Number(b.deliveryFeeVnd) < 0 || Number(b.deliveryFeeVnd) > 2147483647 ||
      typeof b.deliveryRadiusKm !== 'number' || !Number.isFinite(b.deliveryRadiusKm) || b.deliveryRadiusKm < 0 || b.deliveryRadiusKm >= 1000000 || Math.abs(b.deliveryRadiusKm * 100 - Math.round(b.deliveryRadiusKm * 100)) > 0.000001 ||
      !Number.isInteger(b.overloadOrderLimit) || Number(b.overloadOrderLimit) < 1 || Number(b.overloadOrderLimit) > 2147483647 ||
      !Array.isArray(b.hours) || b.hours.length > 7 ||
      (b.customConfig !== undefined && (typeof b.customConfig !== 'object' || Array.isArray(b.customConfig) || b.customConfig === null))) throw invalid();
    try { new Intl.DateTimeFormat('en-US', {timeZone:b.timeZone}); } catch { throw invalid(); }
    const days = new Set<number>();
    for (const item of b.hours) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) throw invalid();
      const h = item as Record<string, unknown>;
      if (Object.keys(h).sort().join(',') !== 'closesAt,dayOfWeek,opensAt' || !Number.isInteger(h.dayOfWeek) ||
        Number(h.dayOfWeek) < 0 || Number(h.dayOfWeek) > 6 || days.has(Number(h.dayOfWeek)) ||
        typeof h.opensAt !== 'string' || typeof h.closesAt !== 'string' ||
        !/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(h.opensAt) || !/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(h.closesAt) ||
        h.opensAt >= h.closesAt) throw invalid();
      days.add(Number(h.dayOfWeek));
    }
    const auth = request.header('Authorization');
    const token = (auth && auth.startsWith('Bearer ')) ? auth.slice(7).trim() : (() => {
      const cookies = (request.headers.cookie ?? '').split(';').map(x => x.trim()).filter(x => x.startsWith('staff_session='));
      return cookies.length === 1 ? cookies[0].slice('staff_session='.length) : '';
    })();
    const data = await this.service.saveStoreSettings(token,request.header('X-CSRF-Token') ?? '',b as unknown as StoreSettingsInput,String(response.getHeader('X-Request-Id')),request.ip);
    return {data};
  }
}
