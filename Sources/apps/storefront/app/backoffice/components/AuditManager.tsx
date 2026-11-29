'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  RefreshCw,
  Search,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  ShieldAlert,
  Clock,
  Globe,
  User,
} from 'lucide-react';
import { apiRequest } from '../../../lib/api';
import { LucianLogFilter } from './lucian/LucianLogFilter';

interface AuditLogEntry {
  id: string;
  occurredAt: string;
  actor: string;
  action: string;
  resourceType?: string;
  resourceId: string;
  ipAddress: string;
  before: unknown;
  after: unknown;
  note: string;
}

const SENSITIVE_KEYWORDS = [
  'delete',
  'suspend',
  'remake',
  'refund',
  'role',
  'permission',
  'fail',
  'error',
];

function isSensitiveAuditEntry(entry: AuditLogEntry): boolean {
  const haystack = `${entry.action} ${entry.resourceType ?? ''} ${entry.note}`.toLowerCase();
  return SENSITIVE_KEYWORDS.some((kw) => haystack.includes(kw));
}

function getActionBadgeStyle(action: string, sensitive: boolean): string {
  const lower = action.toLowerCase();
  if (lower.includes('delete') || lower.includes('fail') || lower.includes('error')) {
    return 'bg-rose-50 text-rose-700 border-rose-200';
  }
  if (sensitive) {
    return 'bg-amber-50 text-amber-800 border-amber-200';
  }
  return 'bg-swiss-sand text-swiss-dark border-swiss-border';
}

export default function AuditManager() {
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionFilter, setActionFilter] = useState('');
  const [actorFilter, setActorFilter] = useState('');
  const [sensitiveOnly, setSensitiveOnly] = useState(false);
  const [cursor, setCursor] = useState<string | null>(null);
  const [cursorStack, setCursorStack] = useState<Array<string | null>>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const fetchAudit = useCallback(
    async (targetCursor: string | null = null) => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        params.set('limit', '20');
        if (targetCursor) params.set('cursor', targetCursor);
        if (actionFilter.trim()) params.set('action', actionFilter.trim());
        if (actorFilter.trim()) params.set('actorId', actorFilter.trim());

        const res = await apiRequest<any>(`/api/v1/audit/entries?${params.toString()}`);
        if (res.ok && res.data && Array.isArray(res.data.items)) {
          setAuditLogs(
            res.data.items.map((it: any) => {
              const afterVal = it.after !== undefined ? it.after : it.afterData;
              const beforeVal = it.before !== undefined ? it.before : it.beforeData;
              return {
                id: it.id,
                occurredAt: it.occurredAt || it.createdAt || new Date().toISOString(),
                actor: it.actorId || it.actor || 'he-thong',
                action: it.action || 'unknown',
                resourceType: it.resourceType,
                resourceId: it.resourceId || '—',
                ipAddress: it.ipAddress || it.ip || '—',
                before: beforeVal ?? null,
                after: afterVal ?? null,
                note: it.note || (afterVal ? JSON.stringify(afterVal) : 'Thao tác hệ thống'),
              };
            })
          );
          setNextCursor(res.data.nextCursor || null);
        }
      } catch {
        // Keep current list on transient failure
      } finally {
        setLoading(false);
      }
    },
    [actionFilter, actorFilter]
  );

  useEffect(() => {
    setCursor(null);
    setCursorStack([]);
    void fetchAudit(null);
  }, [fetchAudit]);

  const handleNextPage = () => {
    if (!nextCursor) return;
    setCursorStack((prev) => [...prev, cursor]);
    setCursor(nextCursor);
    void fetchAudit(nextCursor);
  };

  const handlePrevPage = () => {
    if (cursorStack.length === 0) return;
    const prevCursor = cursorStack[cursorStack.length - 1];
    setCursorStack((prev) => prev.slice(0, -1));
    setCursor(prevCursor);
    void fetchAudit(prevCursor);
  };

  const toggleExpandDiff = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const formatJson = (val: unknown) => {
    if (val === null || val === undefined) return '— (Không có dữ liệu)';
    try {
      return typeof val === 'string' ? val : JSON.stringify(val, null, 2);
    } catch {
      return String(val);
    }
  };

  const sensitiveCount = useMemo(
    () => auditLogs.filter((entry) => isSensitiveAuditEntry(entry)).length,
    [auditLogs]
  );

  const visibleLogs = useMemo(
    () => (sensitiveOnly ? auditLogs.filter((entry) => isSensitiveAuditEntry(entry)) : auditLogs),
    [auditLogs, sensitiveOnly]
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-swiss-border">
        <div className="space-y-1">
          <span className="text-xs font-medium text-swiss-secondary">
            Truy vết hành vi &amp; đối soát thay đổi (A06)
          </span>
          <h2 className="font-brand text-2xl sm:text-[28px] leading-tight text-swiss-dark font-normal">
            Nhật ký kiểm toán hệ thống
          </h2>
        </div>
        <button
          type="button"
          onClick={() => void fetchAudit(cursor)}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-swiss-border bg-swiss-surface hover:bg-swiss-sand text-xs font-medium text-swiss-dark transition-colors duration-150 disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} strokeWidth={1.5} />
          <span>Làm mới</span>
        </button>
      </div>

      {/* Filters & Lucian Log Filter (#166) */}
      <div className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-swiss-surface p-4 rounded-2xl border border-swiss-border">
          <div className="relative">
            <Search className="w-4 h-4 text-swiss-secondary absolute left-3 top-1/2 -translate-y-1/2" strokeWidth={1.5} />
            <input
              type="text"
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              placeholder="Lọc theo mã hành động (vd: cash.shift_open, catalog.suspend)"
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-swiss-border bg-swiss-canvas text-xs text-swiss-dark focus:outline-none focus:border-swiss-dark transition-colors duration-150"
            />
          </div>
          <div className="relative">
            <Search className="w-4 h-4 text-swiss-secondary absolute left-3 top-1/2 -translate-y-1/2" strokeWidth={1.5} />
            <input
              type="text"
              value={actorFilter}
              onChange={(e) => setActorFilter(e.target.value)}
              placeholder="Lọc theo người thực hiện (actorId)"
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-swiss-border bg-swiss-canvas text-xs text-swiss-dark focus:outline-none focus:border-swiss-dark transition-colors duration-150"
            />
          </div>
        </div>

        <LucianLogFilter
          checked={sensitiveOnly}
          onChange={setSensitiveOnly}
          label="Chỉ mục cần chú ý / nhạy cảm"
          errorCount={sensitiveCount}
          totalCount={auditLogs.length}
        />
      </div>

      {/* Vertical Timeline */}
      <div className="bg-swiss-surface rounded-2xl border border-swiss-border p-4 sm:p-6">
        {loading && auditLogs.length === 0 ? (
          <div className="py-12 text-center text-xs text-swiss-secondary">
            Đang tải nhật ký kiểm toán...
          </div>
        ) : visibleLogs.length === 0 ? (
          <div className="py-12 text-center text-xs text-swiss-secondary space-y-2">
            <ShieldAlert className="w-6 h-6 mx-auto text-swiss-secondary/60" strokeWidth={1.5} />
            <p>Không có bản ghi kiểm toán nào phù hợp với bộ lọc.</p>
          </div>
        ) : (
          <div className="relative pl-6 space-y-4">
            <div
              className="absolute left-[9px] top-2 bottom-2 w-px bg-swiss-border"
              aria-hidden="true"
            />

            {visibleLogs.map((log) => {
              const sensitive = isSensitiveAuditEntry(log);
              const hasDiff = log.before !== null || log.after !== null;
              const isExpanded = Boolean(expandedIds[log.id]);
              const badgeStyle = getActionBadgeStyle(log.action, sensitive);

              return (
                <div key={log.id} className="relative">
                  {/* Timeline Node Dot */}
                  <span
                    aria-hidden="true"
                    className={`absolute -left-[20px] top-4 w-2.5 h-2.5 rounded-full ring-4 ring-swiss-surface ${
                      sensitive ? 'bg-amber-600' : 'bg-swiss-pine'
                    }`}
                  />

                  <div className="rounded-xl border border-swiss-border bg-swiss-canvas/60 p-4 space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className={`px-2 py-0.5 rounded-md border font-mono font-medium ${badgeStyle}`}>
                          {log.action}
                        </span>
                        <span className="inline-flex items-center gap-1 font-medium text-swiss-dark">
                          <User className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                          <span>@{log.actor}</span>
                        </span>
                        <span className="text-swiss-secondary font-mono tabular-nums">
                          {log.resourceType ? `${log.resourceType}:` : ''}
                          {log.resourceId}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-xs text-swiss-secondary tabular-nums">
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Globe className="w-4 h-4" strokeWidth={1.5} />
                          <span>{log.ipAddress}</span>
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Clock className="w-4 h-4" strokeWidth={1.5} />
                          <span>{new Date(log.occurredAt).toLocaleString('vi-VN')}</span>
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <p className="text-xs text-swiss-dark leading-relaxed break-words">
                        {log.note}
                      </p>

                      {hasDiff && (
                        <button
                          type="button"
                          onClick={() => toggleExpandDiff(log.id)}
                          aria-expanded={isExpanded}
                          className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-swiss-border bg-swiss-surface hover:bg-swiss-sand text-xs font-medium text-swiss-dark flex-shrink-0 transition-colors duration-150"
                        >
                          <span>{isExpanded ? 'Thu gọn diff' : 'Xem diff'}</span>
                          {isExpanded ? (
                            <ChevronUp className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                          )}
                        </button>
                      )}
                    </div>

                    {/* Expandable Inline Before / After JSON Diff Drawer */}
                    {hasDiff && isExpanded && (
                      <div className="pt-3 border-t border-swiss-border grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <span className="inline-block text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-md">
                            Before (Trước thay đổi)
                          </span>
                          <pre className="p-3 rounded-xl bg-swiss-surface border border-swiss-border text-xs font-mono text-swiss-dark overflow-x-auto whitespace-pre-wrap break-all tabular-nums leading-relaxed">
                            {formatJson(log.before)}
                          </pre>
                        </div>
                        <div className="space-y-1.5">
                          <span className="inline-block text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                            After (Sau thay đổi)
                          </span>
                          <pre className="p-3 rounded-xl bg-swiss-surface border border-swiss-border text-xs font-mono text-swiss-dark overflow-x-auto whitespace-pre-wrap break-all tabular-nums leading-relaxed">
                            {formatJson(log.after)}
                          </pre>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Cursor Pagination */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-swiss-secondary tabular-nums">
        <span>
          Trang {cursorStack.length + 1} · Hiển thị {visibleLogs.length}/{auditLogs.length} bản ghi
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={cursorStack.length === 0 || loading}
            onClick={handlePrevPage}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-swiss-border bg-swiss-surface hover:bg-swiss-sand disabled:opacity-40 text-swiss-dark font-medium transition-colors duration-150"
          >
            <ChevronLeft className="w-4 h-4" strokeWidth={1.5} />
            <span>Trang trước</span>
          </button>
          <button
            type="button"
            disabled={!nextCursor || loading}
            onClick={handleNextPage}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-swiss-border bg-swiss-surface hover:bg-swiss-sand disabled:opacity-40 text-swiss-dark font-medium transition-colors duration-150"
          >
            <span>Trang sau</span>
            <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>
      </div>
    </div>
  );
}
