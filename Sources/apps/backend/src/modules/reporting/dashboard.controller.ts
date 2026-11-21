import { Controller, Get, Req } from '@nestjs/common';
import type { Request } from 'express';
import { ReportingService } from './reporting.service';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly reportingService: ReportingService) {}

  @Get('tasks')
  async getTasks(@Req() request: Request): Promise<object> {
    const cookies = (request.headers.cookie ?? '')
      .split(';')
      .map(x => x.trim())
      .filter(x => x.startsWith('staff_session='));
    const token = cookies.length === 1 ? cookies[0].slice('staff_session='.length) : '';

    const data = await this.reportingService.readAttentionDashboard(token);
    return { data };
  }
}
