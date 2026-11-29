'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Clock, AlertCircle } from 'lucide-react';
import { apiRequest } from '../../../lib/api';

interface KdsItem {
  unitId: string;
  orderId: string;
  orderCode: string;
  orderVersion: number;
  productName: string;
  size: string;
  options: string;
  elapsedMinutes: number;
  status: string;
}

interface KdsManagerProps {
  csrfToken?: string;
}

export default function KdsManager({ csrfToken }: KdsManagerProps) {
  const [kdsQueue, setKdsQueue] = useState<KdsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [kdsError, setKdsError] = useState<string | null>(null);
  const [sseConnected, setSseConnected] = useState(false);

  const refreshKds = useCallback(async () => {
    try {
      const res = await apiRequest<any>('/api/v1/fulfillment/preparation-queue');
      if (res.ok && res.data && Array.isArray(res.data.items)) {
        const fallbackVer = Number(res.data.snapshotVersion || 1);
        setKdsError(null);
        setKdsQueue(
          res.data.items.map((it: any) => ({
            unitId: it.unitId || it.id,
            orderId: it.orderId,
            orderCode: it.orderCode || 'T-ORDER',
            orderVersion: Number(it.orderVersion ?? fallbackVer),
            productName: it.productName || 'Đồ Uống',
            size: it.variantName || it.size || 'Tiêu chuẩn',
            options: Array.isArray(it.optionNames) && it.optionNames.length > 0
              ? `${it.optionNames.join(', ')}${it.note ? ' · ' + it.note : ''}`
              : (it.note || it.options || 'Công thức chuẩn'),
            elapsedMinutes: it.elapsedMinutes || 1,
            status: it.status || 'QUEUED',
          }))
        );
      } else if (!res.ok) {
        setKdsError(res.error?.message || 'Không tải được hàng đợi pha chế.');
      }
    } catch {
      setKdsError('Mất kết nối với máy chủ KDS.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshKds();

    let evtSource: EventSource | null = null;
    let pollTimer: ReturnType<typeof setInterval> | null = null;

    const startPolling = () => {
      if (!pollTimer) {
        pollTimer = setInterval(() => void refreshKds(), 10000);
      }
    };

    const stopPolling = () => {
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
    };

    try {
      evtSource = new EventSource('/api/v1/streams/updates?scope=KITCHEN');
      evtSource.onopen = () => {
        setSseConnected(true);
        stopPolling();
      };
      evtSource.onmessage = event => {
        try {
          const parsed = JSON.parse(event.data);
          if (parsed?.eventType === 'SNAPSHOT_CHANGED' || parsed?.scope === 'KITCHEN' || parsed?.type) {
            void refreshKds();
          }
        } catch {
          void refreshKds();
        }
      };
      evtSource.onerror = () => {
        setSseConnected(false);
        startPolling();
      };
    } catch {
      setSseConnected(false);
      startPolling();
    }

    return () => {
      stopPolling();
      if (evtSource) evtSource.close();
    };
  }, [refreshKds]);

  const handleStartPrep = async (item: KdsItem) => {
    setKdsError(null);
    const res = await apiRequest<any>(`/api/v1/fulfillment/order-units/${item.unitId}/start`, {
      method: 'POST',
      csrfToken,
      idempotencyKey: true,
      body: { expectedVersion: item.orderVersion || 1 },
    });
    if (!res.ok) {
      setKdsError(res.error?.message || 'Không thể bắt đầu pha ly này.');
      void refreshKds();
      return;
    }
    const nextOrderVersion = Number(res.data?.orderVersion ?? item.orderVersion + 1);
    setKdsQueue(prev =>
      prev.map(q => {
        if (q.unitId === item.unitId) return { ...q, status: 'STARTED', orderVersion: nextOrderVersion };
        if (q.orderId === item.orderId) return { ...q, orderVersion: nextOrderVersion };
        return q;
      })
    );
  };

  const handleFinishPrep = async (item: KdsItem) => {
    setKdsError(null);
    const res = await apiRequest<any>(`/api/v1/fulfillment/order-units/${item.unitId}/ready`, {
      method: 'POST',
      csrfToken,
      idempotencyKey: true,
      body: { expectedVersion: item.orderVersion || 1, command: 'READY', reason: null },
    });
    if (!res.ok) {
      setKdsError(res.error?.message || 'Không thể hoàn tất ly này.');
      void refreshKds();
      return;
    }
    const nextOrderVersion = Number(res.data?.orderVersion ?? item.orderVersion + 1);
    setKdsQueue(prev =>
      prev
        .filter(q => q.unitId !== item.unitId)
        .map(q => (q.orderId === item.orderId ? { ...q, orderVersion: nextOrderVersion } : q))
    );
  };

  const handleRemake = async (item: KdsItem) => {
    const reason = window.prompt('Nhập lý do pha lại đồ uống:');
    if (!reason || !reason.trim()) return;
    setKdsError(null);
    const res = await apiRequest<any>(`/api/v1/fulfillment/order-units/${item.unitId}/remakes`, {
      method: 'POST',
      csrfToken,
      idempotencyKey: true,
      body: { expectedVersion: item.orderVersion || 1, reason: reason.trim() },
    });
    if (!res.ok) {
      setKdsError(res.error?.message || 'Không thể yêu cầu pha lại.');
      void refreshKds();
      return;
    }
    const nextOrderVersion = Number(res.data?.orderVersion ?? item.orderVersion + 1);
    setKdsQueue(prev =>
      prev.map(q => {
        if (q.unitId === item.unitId) {
          return {
            ...q,
            status: 'STARTED',
            orderVersion: nextOrderVersion,
            elapsedMinutes: 1,
            options: `${q.options} (PHA LẠI: ${reason.trim()})`,
          };
        }
        if (q.orderId === item.orderId) return { ...q, orderVersion: nextOrderVersion };
        return q;
      })
    );
  };

  const isPreparingStatus = (status: string) => status === 'STARTED' || status === 'PREPARING' || status === 'ISSUE';

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex items-center justify-between pb-4 border-b border-swiss-border">
        <div>
          <span className="text-[10px] uppercase tracking-widest text-swiss-secondary font-medium">
            Kitchen Display System
          </span>
          <h1 className="font-brand text-3xl text-swiss-dark font-normal">
            Hàng Đợi Pha Chế Quầy Bar ({kdsQueue.length} Ly)
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
              sseConnected
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-amber-50 text-amber-700 border border-amber-200'
            }`}
          >
            {sseConnected ? 'SSE Live' : 'Polling 10s'}
          </span>
          <button
            type="button"
            onClick={() => void refreshKds()}
            className="badge badge-pine cursor-pointer hover:opacity-90 transition-opacity"
          >
            Làm Mới Hàng Đợi
          </button>
        </div>
      </div>

      {kdsError && (
        <div role="alert" className="p-3.5 rounded-2xl border border-rose-200 bg-rose-50 text-rose-800 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{kdsError}</span>
        </div>
      )}

      {loading ? (
        <div className="p-8 text-center text-xs text-swiss-secondary">Đang đồng bộ hàng đợi bếp KDS...</div>
      ) : kdsQueue.length === 0 ? (
        <div className="p-12 text-center bg-white rounded-3xl border border-swiss-border text-xs text-swiss-secondary">
          Hiện chưa có ly đồ uống nào trong hàng đợi pha chế.
        </div>
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {kdsQueue.map((item, idx) => (
          <div
            key={item.unitId || `unit_${idx}`}
            className={`p-5 rounded-3xl border shadow-sm flex flex-col justify-between space-y-4 transition-all ${
              isPreparingStatus(item.status)
                ? 'bg-amber-50/50 border-amber-300'
                : 'bg-white border-swiss-border'
            }`}
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-xs text-swiss-pine tracking-wider">
                  ĐƠN #{item.orderCode}
                </span>
                <span className="text-[11px] font-mono font-medium text-swiss-secondary flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  <span>{item.elapsedMinutes} phút</span>
                </span>
              </div>
              <h3 className="font-brand text-xl text-swiss-dark font-normal">
                {item.productName} ({item.size})
              </h3>
              <p className="text-xs text-swiss-secondary leading-relaxed bg-white/80 p-3 rounded-xl border border-swiss-border/60">
                {item.options}
              </p>
            </div>
            <div className="pt-2 border-t border-swiss-border/80 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => void handleRemake(item)}
                className="px-3 py-2 rounded-xl text-[11px] font-medium text-rose-700 hover:bg-rose-50 border border-transparent hover:border-rose-200"
              >
                Pha Lại (F04)
              </button>
              {item.status === 'QUEUED' ? (
                <button
                  type="button"
                  onClick={() => void handleStartPrep(item)}
                  className="px-4 py-2 rounded-xl bg-swiss-dark hover:bg-swiss-pine text-white text-xs font-medium uppercase tracking-wider transition-colors"
                >
                  Bắt Đầu Pha (F02)
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleFinishPrep(item)}
                  className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium uppercase tracking-wider transition-colors"
                >
                  Hoàn Tất Ly (F03)
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
      )}
    </div>
  );
}
