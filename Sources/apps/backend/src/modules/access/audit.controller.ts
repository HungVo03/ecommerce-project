import { BadRequestException, Controller, Get, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { AccessService } from './access.service';

@Controller(['audit-entries', 'audit/entries'])
export class AuditController {
  constructor(private readonly service: AccessService) {}

  /** Validates filters before returning a redacted audit page. */
  @Get()
  async list(@Query() query: Record<string, unknown>, @Req() request: Request): Promise<object> {
    const invalid = () => new BadRequestException({error:{code:'VALIDATION_ERROR',message:'Bộ lọc không hợp lệ.'}});
    const keys = ['resourceId','actorId','action','dateFrom','dateTo','cursor','limit'];
    if (Object.keys(query).some(k => !keys.includes(k)) || Object.values(query).some(v => typeof v !== 'string' || v.length > 200)) throw invalid();
    const q = query as Record<string,string>;
    if (['resourceId','actorId','action','cursor'].some(k => q[k] !== undefined && !q[k])) throw invalid();
    const datePattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;
    if (['dateFrom','dateTo'].some(k => q[k] !== undefined && (!datePattern.test(q[k]) || !Number.isFinite(Date.parse(q[k]))))) throw invalid();
    if (q.dateFrom && q.dateTo && Date.parse(q.dateFrom) >= Date.parse(q.dateTo)) throw invalid();
    if (q.limit !== undefined && !/^(?:[1-9]|[1-9]\d|100)$/.test(q.limit)) throw invalid();
    const auth = request.header('Authorization');
    const token = (auth && auth.startsWith('Bearer ')) ? auth.slice(7).trim() : (() => {
      const cookies = (request.headers.cookie ?? '').split(';').map(x => x.trim()).filter(x => x.startsWith('staff_session='));
      return cookies.length === 1 ? cookies[0].slice('staff_session='.length) : '';
    })();
    return {data:await this.service.listAudit(token,{resourceId:q.resourceId,actorId:q.actorId,action:q.action,dateFrom:q.dateFrom,dateTo:q.dateTo,cursor:q.cursor,limit:q.limit ? Number(q.limit) : 25})};
  }
}
