import { HttpException, Injectable } from '@nestjs/common';
import { AccessService, hasPermission } from '../access/access.service';
import { ReportingRepository } from './reporting.repository';

export interface AttentionItem {
  kind: string;
  count: number;
  target: string;
}

export interface AttentionDashboardResponse {
  measuredAt: string;
  items: AttentionItem[];
}

const PII_KEYS = new Set([
  'phone',
  'sdt',
  'address',
  'diachi',
  'note',
  'ghichu',
  'email',
  'customername',
  'token',
  'password',
  'secret',
]);

function stripPiiRecursive(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(stripPiiRecursive);
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (PII_KEYS.has(k.toLowerCase())) continue;
      out[k] = stripPiiRecursive(v);
    }
    return out;
  }
  return value;
}

@Injectable()
export class ReportingService {
  constructor(
    private readonly access: AccessService,
    private readonly repository: ReportingRepository
  ) {}

  /** Reads operational attention items according to the authenticated staff member's permissions. */
  async readAttentionDashboard(token: string): Promise<AttentionDashboardResponse> {
    const staff = await this.access.getSessionStaff(token);
    const perms = staff.permissions;

    const canViewAny = perms.some(p =>
      [
        'payments.read',
        'finance.read',
        'cash.manage',
        'care.read',
        'care.write',
        'cskh.manage',
        'inventory.read',
        'inventory.write',
        'pos.sell',
        'staff.manage',
        'settings.write',
        'settings.read',
        'audit.read',
        'catalog.read',
        'catalog.write',
      ].includes(p)
    );
    if (!canViewAny) {
      throw new HttpException({ error: { code: 'FORBIDDEN', message: 'Không có quyền truy cập.' } }, 403);
    }

    const items: AttentionItem[] = [];

    if (hasPermission(perms, 'payments.read')) {
      const count = await this.repository.getPendingPaymentExceptionsCount();
      if (count > 0) {
        items.push({ kind: 'PAYMENT_UNKNOWN', count, target: '/payments/exceptions' });
      }
    }

    if (perms.includes('care.read') || perms.includes('care.write')) {
      const count = await this.repository.getOverdueCareCasesCount();
      if (count > 0) {
        items.push({ kind: 'CARE_OVERDUE', count, target: '/cskh' });
      }
    }

    if (perms.includes('inventory.read') || perms.includes('inventory.write')) {
      const count = await this.repository.getLowStockIngredientsCount();
      if (count > 0) {
        items.push({ kind: 'LOW_STOCK', count, target: '/inventory' });
      }
    }

    if (perms.includes('pos.sell')) {
      const count = await this.repository.getOverdueOrdersCount();
      if (count > 0) {
        items.push({ kind: 'ORDER_DELAYED', count, target: '/orders' });
      }
    }

    return {
      measuredAt: new Date().toISOString(),
      items,
    };
  }

  /** R01: Collect client interaction event with recursive PII stripping and consent enforcement. */
  async collectClientEvent(event: {
    eventId: string;
    schemaVersion: number;
    eventType: string;
    occurredAt: string;
    customerId?: string;
    subjectKeyHash?: string;
    properties: Record<string, unknown>;
  }): Promise<object> {
    const customerId =
      event.customerId ??
      (typeof event.properties.customerId === 'string' ? event.properties.customerId : undefined);
    const subjectKeyHash =
      event.subjectKeyHash ??
      (typeof event.properties.subjectKeyHash === 'string' ? event.properties.subjectKeyHash : undefined);

    const consentWithdrawn = await this.repository.isAnalyticsConsentWithdrawn(customerId, subjectKeyHash);
    if (consentWithdrawn) {
      return { accepted: false, skipped: true, reason: 'CONSENT_WITHDRAWN' };
    }

    const sanitizedProps = stripPiiRecursive(event.properties) as Record<string, unknown>;

    await this.repository.recordClientEvent({
      eventId: event.eventId,
      schemaVersion: event.schemaVersion,
      eventType: event.eventType,
      subjectKeyHash,
      occurredAt: event.occurredAt,
      properties: sanitizedProps,
    });

    return { accepted: true };
  }

  /** S01: Polls real-time DB changes for SSE subscribers. */
  async pollRealtimeUpdates(sinceIso: string): Promise<{
    hasChanges: boolean;
    latestAt: string;
    orderIds: string[];
    unitIds: string[];
    outboxIds: string[];
  }> {
    return this.repository.pollStreamChanges(sinceIso);
  }

  /** R02: Conversion funnel report. */
  async readFunnel(token: string, params: { dateFrom?: string; dateTo?: string; channel?: string }): Promise<object> {
    await this.access.requirePermission(token, 'reports.analytics');
    return this.repository.getFunnelReport(params);
  }

  /** R03: Financial report. */
  async readFinanceReport(token: string, params: { dateFrom?: string; dateTo?: string; channel?: string }): Promise<object> {
    await this.access.requirePermission(token, 'reports.finance');
    return this.repository.getFinanceReport(params);
  }

  /** R04: Inventory valuation & COGS report. */
  async readInventoryReport(token: string, params: { dateFrom?: string; dateTo?: string }): Promise<object> {
    await this.access.requirePermission(token, 'reports.inventory');
    return this.repository.getInventoryReport(params);
  }

  /** R05: Customer retention, cohort and RFM. */
  async readRetentionAndRfm(token: string, params: { dateFrom?: string; dateTo?: string; cohortUnit?: string }): Promise<object> {
    await this.access.requirePermission(token, 'reports.customers');
    return this.repository.getRetentionReport(params);
  }

  /** R06: Service quality metrics and CSAT. */
  async readServiceMetrics(token: string, params: { dateFrom?: string; dateTo?: string }): Promise<object> {
    await this.access.requirePermission(token, 'reports.care');
    return this.repository.getServiceMetricsReport(params);
  }

  /** R07: Request report export. */
  async requestReportExport(
    token: string,
    params: { reportType: string; format: string; dateFrom?: string; dateTo?: string }
  ): Promise<object> {
    const staff = await this.access.getSessionStaff(token);
    if (!staff.permissions.includes('reports.export') && !staff.permissions.includes('reports.read')) {
      throw new HttpException({ error: { code: 'FORBIDDEN', message: 'Không có quyền xuất báo cáo.' } }, 403);
    }
    const exportId = await this.repository.createReportExport(staff.id, params);
    return {
      exportId,
      status: 'PENDING',
    };
  }

  /** R08: Check report export status. */
  async readReportExport(token: string, exportId: string): Promise<object> {
    const staff = await this.access.getSessionStaff(token);
    if (!staff.permissions.includes('reports.export') && !staff.permissions.includes('reports.read')) {
      throw new HttpException({ error: { code: 'FORBIDDEN', message: 'Không có quyền xuất báo cáo.' } }, 403);
    }
    const exportData = await this.repository.getReportExport(exportId);
    if (!exportData) {
      throw new HttpException({ error: { code: 'NOT_FOUND', message: 'Không tìm thấy yêu cầu xuất tệp.' } }, 404);
    }
    return exportData;
  }

  /** R09: Commerce performance & top products. */
  async readCommercePerformance(token: string, params: { dateFrom?: string; dateTo?: string; channel?: string }): Promise<object> {
    await this.access.requirePermission(token, 'reports.analytics');
    return this.repository.getCommercePerformanceReport(params);
  }
}
