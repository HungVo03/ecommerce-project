import { BadRequestException, Body, Controller, Get, HttpCode, Param, Post, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ReportingService } from './reporting.service';

@Controller()
export class ReportsController {
  constructor(private readonly service: ReportingService) {}

  private extractToken(request: Request): string {
    const cookies = (request.headers.cookie ?? '')
      .split(';')
      .map(x => x.trim())
      .filter(x => x.startsWith('staff_session='));
    return cookies.length === 1 ? cookies[0].slice('staff_session='.length) : '';
  }

  /** R01: Collect client interaction event. */
  @Post('analytics/events')
  @HttpCode(202)
  async collectClientEvent(@Body() body: unknown): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ.' } });
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    const b = body as Record<string, unknown>;
    if (!b.eventId || !b.eventType) throw invalid();

    const data = await this.service.collectClientEvent({
      eventId: String(b.eventId),
      schemaVersion: Number(b.schemaVersion ?? 1),
      eventType: String(b.eventType),
      occurredAt: String(b.occurredAt ?? new Date().toISOString()),
      properties: (b.properties && typeof b.properties === 'object' && !Array.isArray(b.properties)) ? b.properties as Record<string, unknown> : {},
    });
    return { data };
  }

  /** R02: Conversion funnel report. */
  @Get('reports/funnel')
  async getFunnel(
    @Req() request: Request,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('channel') channel?: string
  ): Promise<object> {
    const token = this.extractToken(request);
    const data = await this.service.readFunnel(token, { dateFrom, dateTo, channel });
    return { data };
  }

  /** R03: Financial report. */
  @Get('reports/finance')
  async getFinance(
    @Req() request: Request,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('channel') channel?: string
  ): Promise<object> {
    const token = this.extractToken(request);
    const data = await this.service.readFinanceReport(token, { dateFrom, dateTo, channel });
    return { data };
  }

  /** R04: Inventory report. */
  @Get('reports/inventory')
  async getInventory(
    @Req() request: Request,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string
  ): Promise<object> {
    const token = this.extractToken(request);
    const data = await this.service.readInventoryReport(token, { dateFrom, dateTo });
    return { data };
  }

  /** R05: Customer retention and RFM report. */
  @Get('reports/customers')
  async getCustomersReport(
    @Req() request: Request,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('cohortUnit') cohortUnit?: string
  ): Promise<object> {
    const token = this.extractToken(request);
    const data = await this.service.readRetentionAndRfm(token, { dateFrom, dateTo, cohortUnit });
    return { data };
  }

  /** R06: Service quality & CSAT metrics report. */
  @Get('reports/service')
  async getServiceMetrics(
    @Req() request: Request,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string
  ): Promise<object> {
    const token = this.extractToken(request);
    const data = await this.service.readServiceMetrics(token, { dateFrom, dateTo });
    return { data };
  }

  /** R07: Request report export. */
  @Post('reports/exports')
  @HttpCode(202)
  async requestReportExport(
    @Body() body: unknown,
    @Req() request: Request
  ): Promise<object> {
    const invalid = () => new BadRequestException({ error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ.' } });
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
    const b = body as Record<string, unknown>;
    if (!b.reportType) throw invalid();

    const token = this.extractToken(request);
    const data = await this.service.requestReportExport(token, {
      reportType: String(b.reportType),
      format: String(b.format ?? 'CSV'),
      dateFrom: b.dateFrom ? String(b.dateFrom) : undefined,
      dateTo: b.dateTo ? String(b.dateTo) : undefined,
    });
    return { data };
  }

  /** R08: Check report export status. */
  @Get('reports/exports/:exportId')
  async getReportExport(
    @Param('exportId') exportId: string,
    @Req() request: Request
  ): Promise<object> {
    const token = this.extractToken(request);
    const data = await this.service.readReportExport(token, exportId);
    return { data };
  }

  /** R09: Commerce performance & top products. */
  @Get('reports/commerce-performance')
  async getCommercePerformance(
    @Req() request: Request,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('channel') channel?: string
  ): Promise<object> {
    const token = this.extractToken(request);
    const data = await this.service.readCommercePerformance(token, { dateFrom, dateTo, channel });
    return { data };
  }

  /** S01: Server-Sent Events stream. */
  @Get('streams/updates')
  subscribeUpdates(
    @Query('scope') scope: string,
    @Query('resourceId') resourceId: string,
    @Req() _request: Request,
    @Res() response: Response
  ): void {
    response.setHeader('Content-Type', 'text/event-stream');
    response.setHeader('Cache-Control', 'no-cache');
    response.setHeader('Connection', 'keep-alive');

    const eventPayload = {
      eventId: 'ev_26',
      eventType: 'SNAPSHOT_CHANGED',
      scope: scope || 'KITCHEN',
      resourceId: resourceId || 'store_1',
      version: 26,
      occurredAt: new Date().toISOString(),
    };

    response.write(`id: ev_26\nevent: message\ndata: ${JSON.stringify(eventPayload)}\n\n`);
    response.end();
  }
}
