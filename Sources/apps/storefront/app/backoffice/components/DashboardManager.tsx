'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Store,
  AlertTriangle,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  X,
  RefreshCw,
  ShoppingBag
} from 'lucide-react';
import { apiRequest } from '../../../lib/api';
import { useStaffAuth } from '../../../context/StaffAuthContext';
import { useTheme } from '../../../context/ThemeContext';
import './lucian/lucian-dashboard.css';
import { LucianPeriodControl } from './lucian/LucianPeriodControl';
import { LucianSlidingTabs } from './lucian/LucianSlidingTabs';
import { LucianRollingMetric } from './lucian/LucianRollingMetric';
import { LucianScrubChart } from './lucian/LucianScrubChart';
import { LucianDonutChart } from './lucian/LucianDonutChart';
import { LucianBulletTarget } from './lucian/LucianBulletTarget';
import { LucianConversionFunnel } from './lucian/LucianConversionFunnel';
import { LucianProgressDownload } from './lucian/LucianProgressDownload';

export type TimeRangeFilter = 'today' | '7days' | '30days';
export type ChannelFilter = 'ALL' | 'POS' | 'WEB';
type DashboardFocus = 'overview' | 'commerce' | 'operations';

export interface AttentionItem {
  id: string;
  level: 'CRITICAL' | 'WARNING' | 'INFO';
  title: string;
  time: string;
  actionText: string;
  tab: string;
}

export interface DashboardManagerProps {
  onNavigateTab: (tab: string) => void;
  storeDisplayName?: string;
  csrfToken?: string;
  onExportReport?: () => Promise<void>;
  canExportReport?: boolean;
  onAttentionCountChange?: (count: number) => void;
}

interface SeriesPoint {
  label: string;
  rev: number;
  cups: number;
  isPeak: boolean;
}

function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')}\u00A0₫`;
}

function formatCompactVnd(amount: number): string {
  if (amount >= 1_000_000_000) {
    return `${(amount / 1_000_000_000).toFixed(2).replace('.', ',')} Tỷ`;
  }
  if (amount >= 1_000_000) {
    const val = amount / 1_000_000;
    return `${val >= 100 ? Math.round(val) : val.toFixed(1).replace('.', ',')} Tr`;
  }
  if (amount >= 1_000) {
    return `${Math.round(amount / 1_000)}K`;
  }
  return `${Math.round(amount)}`;
}

export default function DashboardManager({
  onNavigateTab,
  storeDisplayName = 'VÉRITÉ Haute Théologie - Pasteur Flagship',
  csrfToken,
  onExportReport,
  canExportReport,
  onAttentionCountChange,
}: DashboardManagerProps) {
  const { hasPermission } = useStaffAuth();
  const { isDark } = useTheme();
  const chartPrimary = isDark ? '#34D399' : '#1E3F32';
  const allowExport = canExportReport ?? hasPermission('reports.export');
  const onAttentionCountChangeRef = useRef(onAttentionCountChange);
  useEffect(() => {
    onAttentionCountChangeRef.current = onAttentionCountChange;
  }, [onAttentionCountChange]);

  const [timeRange, setTimeRange] = useState<TimeRangeFilter>('today');
  const [channelFilter, setChannelFilter] = useState<ChannelFilter>('ALL');
  const [focusView, setFocusView] = useState<DashboardFocus>('overview');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [isAttentionExpanded, setIsAttentionExpanded] = useState(false);
  const [isAttentionDismissed, setIsAttentionDismissed] = useState(false);

  // Real report state from /api/v1/reports/*
  const [realFinance, setRealFinance] = useState<{
    revenue: number;
    orderValue: number;
    grossRevenue: number;
    discounts: number;
    ordersCount: number;
    paidOrderCount: number;
    unpaidOrderCount: number;
    unpaidAmountVnd: number;
    cupsCount: number;
    avgOrderValue: number;
    channelBreakdown: {
      POS: { orders: number; cups: number; revenue: number };
      WEB: { orders: number; cups: number; revenue: number };
    };
    categoryBreakdown: Array<{ categoryId: string; name: string; cups: number; revenue: number }>;
    timeSeries: Array<{ label: string; rev: number; cups: number; orders: number }>;
  } | null>(null);
  const [realService, setRealService] = useState<{
    slaRate: number;
    remakeCups: number;
    delayedOrders: number;
    onTimeOrders: number;
    kdsQueue: number;
    feedbackCount: number;
    avgRating: number;
  } | null>(null);
  const [realTopProducts, setRealTopProducts] = useState<
    Array<{ productId: string; name: string; categoryName: string; validUnits: number; revenueVnd: number }>
  >([]);
  const [realInventory, setRealInventory] = useState<
    Array<{ ingredientId: string; name: string; unit: string; used: number; onHand: number; lowStockThreshold: number }>
  >([]);
  const [realFunnel, setRealFunnel] = useState<Array<{ eventType: string; count: number }>>([]);

  // Dynamic Attention Items (A07)
  const [attentionItems, setAttentionItems] = useState<AttentionItem[]>([]);

  const stampCurrentTime = useCallback(() => {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    setLastUpdated(`${hh}:${mm}`);
  }, []);

  // Fetch real attention alerts & /reports/* from backend
  const fetchAttentionData = useCallback(async () => {
    const now = new Date();
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    const daysBack = timeRange === 'today' ? 0 : timeRange === '7days' ? 6 : 29;
    const startOfRange = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysBack, 0, 0, 0, 0);
    const dateTo = endOfToday.toISOString();
    const fromDate = startOfRange.toISOString();
    const channelParam = channelFilter !== 'ALL' ? `&channel=${channelFilter}` : '';
    const rangeQs = `dateFrom=${encodeURIComponent(fromDate)}&dateTo=${encodeURIComponent(dateTo)}`;

    try {
      const [tasksRes, financeRes, serviceRes, commerceRes, inventoryRes, funnelRes] = await Promise.all([
        apiRequest<{ items?: Array<{ kind: string; count: number; target: string }> }>('/api/v1/dashboard/tasks', { silent: true }),
        apiRequest<any>(`/api/v1/reports/finance?${rangeQs}${channelParam}`, { silent: true }),
        apiRequest<any>(`/api/v1/reports/service?${rangeQs}`, { silent: true }),
        apiRequest<any>(`/api/v1/reports/commerce-performance?${rangeQs}${channelParam}`, { silent: true }),
        apiRequest<any>(`/api/v1/reports/inventory?${rangeQs}`, { silent: true }),
        apiRequest<any>(`/api/v1/reports/funnel?${rangeQs}${channelParam}`, { silent: true }),
      ]);

      if (tasksRes.ok && Array.isArray(tasksRes.data?.items)) {
        const mapped: AttentionItem[] = tasksRes.data.items.map((it, idx) => {
          let level: AttentionItem['level'] = 'INFO';
          let title = `Hệ thống ghi nhận ${it.count} tác vụ cần rà soát`;
          let actionText = 'Xem chi tiết';
          let tab = 'dashboard';

          if (it.kind === 'ORDER_DELAYED') {
            level = 'CRITICAL';
            title = `${it.count} đơn hàng đang chậm quá hạn pha chế`;
            actionText = 'Mở bếp KDS';
            tab = 'orders';
          } else if (it.kind === 'LOW_STOCK') {
            level = 'WARNING';
            title = `${it.count} nguyên liệu kho chạm ngưỡng tồn tối thiểu`;
            actionText = 'Kiểm tra kho';
            tab = 'inventory';
          } else if (it.kind === 'PAYMENT_UNKNOWN') {
            level = 'WARNING';
            title = `${it.count} giao dịch thanh toán chưa đối soát xong`;
            actionText = 'Xem ca tiền';
            tab = 'finance';
          } else if (it.kind === 'CARE_OVERDUE') {
            level = 'INFO';
            title = `${it.count} yêu cầu khiếu nại khách hàng cần phản hồi`;
            actionText = 'Xem CSKH';
            tab = 'cskh';
          }

          return {
            id: `att-real-${idx}`,
            level,
            title,
            time: 'Vừa cập nhật',
            actionText,
            tab
          };
        });
        setAttentionItems(mapped);
        onAttentionCountChangeRef.current?.(mapped.length);
      }

      if (financeRes.ok && financeRes.data) {
        const fd = financeRes.data;
        const net = Number(fd.netSalesVnd ?? fd.capturedAmount ?? 0);
        const orderVal = Number(fd.orderValue ?? net);
        const gross = Number(fd.grossSalesVnd ?? orderVal);
        const disc = Number(fd.discountVnd ?? Math.max(0, gross - orderVal));
        const orders = Number(fd.orderCount ?? 0);
        const paidOrders = Number(fd.paidOrderCount ?? orders);
        const unpaidOrders = Number(fd.unpaidOrderCount ?? 0);
        const unpaidAmt = Number(fd.unpaidAmountVnd ?? 0);
        const cups = Number(fd.cupCount ?? 0);
        const chPos = fd.channelBreakdown?.POS ?? { orders: 0, cups: 0, revenue: 0 };
        const chWeb = fd.channelBreakdown?.WEB ?? { orders: 0, cups: 0, revenue: 0 };
        setRealFinance({
          revenue: net,
          orderValue: orderVal,
          grossRevenue: gross,
          discounts: disc,
          ordersCount: orders,
          paidOrderCount: paidOrders,
          unpaidOrderCount: unpaidOrders,
          unpaidAmountVnd: unpaidAmt,
          cupsCount: cups,
          avgOrderValue: paidOrders > 0 ? Math.round(net / paidOrders) : (orders > 0 ? Math.round(orderVal / orders) : 0),
          channelBreakdown: {
            POS: { orders: Number(chPos.orders ?? 0), cups: Number(chPos.cups ?? 0), revenue: Number(chPos.revenue ?? 0) },
            WEB: { orders: Number(chWeb.orders ?? 0), cups: Number(chWeb.cups ?? 0), revenue: Number(chWeb.revenue ?? 0) },
          },
          categoryBreakdown: Array.isArray(fd.categoryBreakdown) ? fd.categoryBreakdown : [],
          timeSeries: Array.isArray(fd.timeSeries) ? fd.timeSeries : [],
        });
      }

      if (serviceRes.ok && serviceRes.data) {
        const sd = serviceRes.data;
        const rawSla = sd.onTimeRate !== undefined ? Number(sd.onTimeRate) : 1;
        const sla = Number((rawSla <= 1 ? rawSla * 100 : rawSla).toFixed(1));
        setRealService({
          slaRate: sla,
          remakeCups: Number(sd.remakeCount ?? 0),
          delayedOrders: Number(sd.delayedOrderCount ?? 0),
          onTimeOrders: Number(sd.onTimeOrderCount ?? 0),
          kdsQueue: Number(sd.kdsQueueCount ?? 0),
          feedbackCount: Number(sd.feedbackCount ?? 0),
          avgRating: Number(sd.avgRating ?? 0),
        });
      }

      if (commerceRes.ok && Array.isArray(commerceRes.data?.topProducts)) {
        setRealTopProducts(commerceRes.data.topProducts);
      }

      if (inventoryRes.ok && Array.isArray(inventoryRes.data?.items)) {
        setRealInventory(
          inventoryRes.data.items.map((it: any) => ({
            ingredientId: String(it.ingredientId ?? ''),
            name: String(it.name ?? ''),
            unit: String(it.unit ?? ''),
            used: Number(it.used ?? 0),
            onHand: Number(it.onHand ?? 0),
            lowStockThreshold: Number(it.lowStockThreshold ?? 0),
          }))
        );
      }

      if (funnelRes.ok && Array.isArray(funnelRes.data?.steps)) {
        setRealFunnel(funnelRes.data.steps);
      }
    } catch {
      // Keep last known real state on transient network failure
    } finally {
      stampCurrentTime();
    }
  }, [stampCurrentTime, timeRange, channelFilter]);

  useEffect(() => {
    fetchAttentionData();
  }, [fetchAttentionData]);

  // Auto-refresh dashboard via SSE + fallback polling + window focus
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let es: EventSource | null = null;
    let pollTimer: ReturnType<typeof setInterval> | null = null;

    const startFallbackPoll = () => {
      if (!pollTimer) {
        pollTimer = setInterval(() => {
          void fetchAttentionData();
        }, 5000);
      }
    };
    const stopFallbackPoll = () => {
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
    };

    if (typeof EventSource !== 'undefined') {
      try {
        es = new EventSource('/api/v1/streams/updates?scope=DASHBOARD');
        es.onopen = () => {
          stopFallbackPoll();
        };
        es.onmessage = (event) => {
          try {
            const payload = JSON.parse(event.data);
            if (payload?.changes || (typeof payload?.version === 'number' && payload.version > 26)) {
              void fetchAttentionData();
            }
          } catch {
            void fetchAttentionData();
          }
        };
        es.onerror = () => {
          startFallbackPoll();
        };
      } catch {
        startFallbackPoll();
      }
    } else {
      startFallbackPoll();
    }

    const handleVisible = () => {
      if (document.visibilityState === 'visible') {
        void fetchAttentionData();
      }
    };
    const handleFocus = () => {
      void fetchAttentionData();
    };
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisible);

    return () => {
      stopFallbackPoll();
      es?.close();
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisible);
    };
  }, [fetchAttentionData]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await fetchAttentionData();
    setTimeout(() => {
      setIsRefreshing(false);
    }, 350);
  };

  // Period labels
  const filterScale = useMemo(() => {
    if (timeRange === '7days') {
      return { periodTitle: '7 ngày qua', periodSubtitle: '7 ngày qua' };
    }
    if (timeRange === '30days') {
      return { periodTitle: '30 ngày qua', periodSubtitle: '30 ngày qua' };
    }
    return { periodTitle: 'Hôm nay', periodSubtitle: 'hôm nay' };
  }, [timeRange]);

  // Core Executive Metrics (100% real data from backend reports)
  const metrics = useMemo(() => {
    const revenue = realFinance?.revenue ?? 0;
    const orderValue = realFinance?.orderValue ?? 0;
    const grossRevenue = realFinance?.grossRevenue ?? 0;
    const discounts = realFinance?.discounts ?? 0;
    const cupsCount = realFinance?.cupsCount ?? 0;
    const ordersCount = realFinance?.ordersCount ?? 0;
    const paidOrderCount = realFinance?.paidOrderCount ?? 0;
    const unpaidOrderCount = realFinance?.unpaidOrderCount ?? 0;
    const unpaidAmountVnd = realFinance?.unpaidAmountVnd ?? 0;
    const avgOrderValue = realFinance?.avgOrderValue ?? 0;

    const slaRate = realService?.slaRate ?? 100;
    const delayedOrders = realService?.delayedOrders ?? 0;
    const onTimeOrders = realService?.onTimeOrders ?? Math.max(0, ordersCount - delayedOrders);
    const remakeCups = realService?.remakeCups ?? 0;
    const kdsQueue = realService?.kdsQueue ?? 0;
    const csatReviews = realService?.feedbackCount ?? 0;
    const csatScore = csatReviews > 0 && realService?.avgRating ? `${realService.avgRating.toFixed(1)}/5` : '—';

    return {
      revenue,
      orderValue,
      grossRevenue,
      discounts,
      cupsCount,
      ordersCount,
      paidOrderCount,
      unpaidOrderCount,
      unpaidAmountVnd,
      avgOrderValue,
      kdsQueue,
      slaRate,
      onTimeOrders,
      delayedOrders,
      remakeCups,
      csatScore,
      csatReviews,
    };
  }, [realFinance, realService]);

  // Time Series Data (100% real data from /api/v1/reports/finance)
  const seriesData: SeriesPoint[] = useMemo(() => {
    const raw = realFinance?.timeSeries ?? [];
    if (raw.length >= 2) {
      const maxRev = Math.max(...raw.map(p => p.rev), 0);
      return raw.map(p => ({
        label: p.label,
        rev: p.rev,
        cups: p.cups,
        isPeak: maxRev > 0 && p.rev === maxRev,
      }));
    }
    // Empty placeholder buckets with 0 values while loading or when no range buckets
    return [
      { label: '08:00', rev: 0, cups: 0, isPeak: false },
      { label: '12:00', rev: 0, cups: 0, isPeak: false },
      { label: '16:00', rev: 0, cups: 0, isPeak: false },
      { label: '20:00', rev: 0, cups: 0, isPeak: false },
    ];
  }, [realFinance]);

  // Chart summary insights
  const chartInsights = useMemo(() => {
    const peakPoint = seriesData.reduce(
      (best, cur) => (cur.rev > best.rev ? cur : best),
      seriesData[0]
    );
    return {
      peakPoint: peakPoint && peakPoint.rev > 0 ? peakPoint : null,
    };
  }, [seriesData]);

  // Category Mix (100% real data from /api/v1/reports/finance)
  const categoryMix = useMemo(() => {
    const palette = [
      chartPrimary,
      '#D97706',
      isDark ? '#A89E93' : '#78716C',
      '#0284C7',
      '#7C3AED',
    ];
    const raw = realFinance?.categoryBreakdown ?? [];
    if (raw.length === 0) {
      return [
        {
          name: 'Chưa có đơn hàng',
          short: 'Chưa có dữ liệu',
          rev: 0,
          cups: 0,
          stroke: isDark ? '#3A3631' : '#D6CFC4',
        },
      ];
    }
    return raw.map((c, idx) => ({
      name: c.name,
      short: c.name,
      rev: c.revenue,
      cups: c.cups,
      stroke: palette[idx % palette.length],
    }));
  }, [realFinance, chartPrimary, isDark]);

  // Channel split numbers (100% real data from /api/v1/reports/finance)
  const channelSplit = useMemo(() => {
    const posRev = realFinance?.channelBreakdown.POS.revenue ?? 0;
    const webRev = realFinance?.channelBreakdown.WEB.revenue ?? 0;
    const posOrders = realFinance?.channelBreakdown.POS.orders ?? 0;
    const webOrders = realFinance?.channelBreakdown.WEB.orders ?? 0;
    const posCups = realFinance?.channelBreakdown.POS.cups ?? 0;
    const webCups = realFinance?.channelBreakdown.WEB.cups ?? 0;
    const totalRev = posRev + webRev;
    const totalOrders = posOrders + webOrders;

    let posPct = 0;
    let webPct = 0;
    if (totalRev > 0) {
      posPct = Math.round((posRev / totalRev) * 100);
      webPct = 100 - posPct;
    } else if (totalOrders > 0) {
      posPct = Math.round((posOrders / totalOrders) * 100);
      webPct = 100 - posPct;
    }

    return { posPct, webPct, posRev, webRev, posCups, webCups, posOrders, webOrders };
  }, [realFinance]);

  // Best-Sellers Leaderboard (R09 - real data)
  const topProducts = useMemo(() => {
    return realTopProducts.slice(0, 5).map((p, idx) => ({
      rank: idx + 1,
      name: p.name,
      category: p.categoryName || 'Thực đơn',
      count: p.validUnits,
      rev: p.revenueVnd,
    }));
  }, [realTopProducts]);

  // Stock Velocity / Inventory Alert items (R04 - real data)
  const stockVelocity = useMemo(() => {
    const mapped = realInventory.map(ing => {
      const threshold = Math.max(ing.lowStockThreshold, 0);
      const ratio = threshold > 0 ? ing.onHand / threshold : 2;
      const status: 'CRITICAL' | 'WARNING' | 'GOOD' =
        threshold > 0 && ing.onHand <= threshold
          ? 'CRITICAL'
          : threshold > 0 && ing.onHand <= threshold * 1.5
          ? 'WARNING'
          : 'GOOD';
      const statusText =
        status === 'CRITICAL' ? 'Cận ngưỡng' : status === 'WARNING' ? 'Cần nhập thêm' : 'Ổn định';
      const percent = threshold > 0 ? Math.min(100, Math.round((ratio / 2) * 100)) : 100;
      return {
        name: ing.name,
        current: `${ing.onHand.toLocaleString('vi-VN')} ${ing.unit}`,
        minThreshold: `${threshold.toLocaleString('vi-VN')} ${ing.unit}`,
        usedText: `Đã dùng ${ing.used.toLocaleString('vi-VN')} ${ing.unit}`,
        percent,
        status,
        statusText,
      };
    });
    const order = { CRITICAL: 0, WARNING: 1, GOOD: 2 };
    return mapped.sort((a, b) => order[a.status] - order[b.status]).slice(0, 4);
  }, [realInventory]);

  const lowStockCount = useMemo(
    () =>
      realInventory.filter(
        ing => ing.lowStockThreshold > 0 && ing.onHand <= ing.lowStockThreshold
      ).length,
    [realInventory]
  );

  // Conversion Funnel Data (R02 - real data, synced with real orders/paid orders)
  const funnelSteps = useMemo(() => {
    const map = new Map(realFunnel.map(s => [s.eventType, s.count]));
    const paidOrders = metrics.paidOrderCount;
    const totalOrders = metrics.ordersCount;
    const views = Math.max(map.get('VIEW_ITEM') ?? 0, totalOrders);
    const carts = Math.max(map.get('ADD_TO_CART') ?? 0, totalOrders);
    const checkouts = Math.max(map.get('BEGIN_CHECKOUT') ?? 0, totalOrders);
    const purchases = Math.max(map.get('PURCHASE') ?? 0, paidOrders);

    const base = Math.max(views, 1);
    const pct = (n: number) => (views > 0 ? `${((n / base) * 100).toFixed(1)}%` : '0%');
    const drop = (prev: number, cur: number) =>
      prev > 0 ? `-${Math.max(0, ((prev - cur) / prev) * 100).toFixed(1)}%` : null;

    return [
      { name: 'Xem món trên trang', count: views, rate: pct(views), drop: null as string | null },
      { name: 'Thêm vào giỏ hàng', count: carts, rate: pct(carts), drop: drop(views, carts) },
      { name: 'Mở thanh toán', count: checkouts, rate: pct(checkouts), drop: drop(carts, checkouts) },
      { name: 'Xác nhận đặt hàng', count: totalOrders, rate: pct(totalOrders), drop: drop(checkouts, totalOrders) },
      { name: 'Hoàn tất & thu tiền', count: purchases, rate: pct(purchases), drop: drop(totalOrders, purchases) },
    ];
  }, [realFunnel, metrics.ordersCount, metrics.paidOrderCount]);

  const handleExportFinanceReport = useCallback(async () => {
    if (onExportReport) {
      await onExportReport();
      return;
    }

    const now = new Date();
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    const daysBack = timeRange === 'today' ? 0 : timeRange === '7days' ? 6 : 29;
    const startOfRange = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysBack, 0, 0, 0, 0);

    const res = await apiRequest<{ exportId?: string; status?: string }>('/api/v1/reports/exports', {
      method: 'POST',
      csrfToken,
      body: {
        reportType: 'FINANCE',
        format: 'CSV',
        dateFrom: startOfRange.toISOString(),
        dateTo: endOfToday.toISOString(),
      },
    });

    if (!res.ok) {
      throw new Error(res.error?.message || 'Không thể xuất báo cáo.');
    }

    const esc = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;
    const rows: string[] = [
      ['Mục báo cáo', 'Chi tiết', 'Số lượng', 'Giá trị (VND)'].map(esc).join(','),
      ['Thông tin chung', `Cửa hàng: ${storeDisplayName}`, '', ''].map(esc).join(','),
      ['Thông tin chung', `Kỳ báo cáo: ${filterScale.periodTitle} · Kênh: ${channelFilter}`, '', res.data?.exportId || ''].map(esc).join(','),
      ['Tổng quan tài chính', 'Doanh thu thực thu', metrics.paidOrderCount, metrics.revenue].map(esc).join(','),
      ['Tổng quan tài chính', 'Tổng giá trị đơn hàng', metrics.ordersCount, metrics.orderValue].map(esc).join(','),
      ['Tổng quan tài chính', 'Giảm giá áp dụng', '', metrics.discounts].map(esc).join(','),
      ['Tổng quan tài chính', 'Đơn chờ thanh toán', metrics.unpaidOrderCount, metrics.unpaidAmountVnd].map(esc).join(','),
      ['Tổng quan tài chính', 'Giá trị đơn trung bình (AOV)', metrics.cupsCount, metrics.avgOrderValue].map(esc).join(','),
      ['Kênh bán hàng', 'POS tại quầy', channelSplit.posOrders, channelSplit.posRev].map(esc).join(','),
      ['Kênh bán hàng', 'Đặt hàng Web', channelSplit.webOrders, channelSplit.webRev].map(esc).join(','),
      ['Chất lượng pha chế SLA', `Đúng hẹn ${metrics.slaRate}% · CSAT ${metrics.csatScore}`, metrics.onTimeOrders, metrics.remakeCups].map(esc).join(','),
      ...categoryMix.map((c) => ['Cơ cấu danh mục', c.name, c.cups, c.rev].map(esc).join(',')),
      ...topProducts.map((p) => ['Món bán chạy', `${p.rank}. ${p.name} (${p.category})`, p.count, p.rev].map(esc).join(',')),
    ];

    const blob = new Blob([`\uFEFF${rows.join('\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `verite-bao-cao-${timeRange}-${now.toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, [
    onExportReport,
    timeRange,
    csrfToken,
    storeDisplayName,
    filterScale.periodTitle,
    channelFilter,
    metrics,
    channelSplit,
    categoryMix,
    topProducts,
  ]);

  const funnelCrText = useMemo(() => {
    const first = funnelSteps[0]?.count ?? 0;
    const last = funnelSteps[funnelSteps.length - 1]?.count ?? 0;
    if (first <= 0) return '0%';
    return `${((last / first) * 100).toFixed(1).replace('.', ',')}%`;
  }, [funnelSteps]);

  const criticalCount = attentionItems.filter(i => i.level === 'CRITICAL').length;
  const showCommerce = focusView === 'overview' || focusView === 'commerce';
  const showOperations = focusView === 'overview' || focusView === 'operations';

  const chartTitle =
    timeRange === 'today'
      ? 'Diễn biến doanh thu theo giờ'
      : timeRange === '7days'
      ? 'Xu hướng doanh thu 7 ngày'
      : 'Tổng hợp doanh thu 30 ngày';

  return (
    <div className="space-y-6">
      {/* ─── 1. HEADER & FILTERS ───────────────────────────────────────────── */}
      <div className="ux ux-card space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="font-brand text-2xl sm:text-[28px] leading-tight text-swiss-dark font-normal">
                Tổng quan &amp; Báo cáo — {filterScale.periodTitle}
              </h1>
              <span className="inline-flex items-center gap-2 text-xs text-swiss-secondary tabular-nums">
                <span className="w-2 h-2 rounded-full bg-swiss-pine" />
                {lastUpdated ? `Cập nhật ${lastUpdated}` : 'Đang đồng bộ'}
              </span>
            </div>
            <p className="text-sm text-swiss-secondary">{storeDisplayName}</p>
          </div>

          {/* Global Filters */}
          <div className="flex flex-wrap items-center gap-2">
            <LucianPeriodControl
              ariaLabel="Chọn khoảng thời gian"
              value={timeRange}
              onChange={setTimeRange}
              options={[
                { id: 'today', label: 'Hôm nay' },
                { id: '7days', label: '7 ngày' },
                { id: '30days', label: '30 ngày' },
              ]}
            />

            <LucianPeriodControl
              ariaLabel="Lọc theo kênh bán"
              value={channelFilter}
              onChange={setChannelFilter}
              options={[
                { id: 'ALL', label: 'Tất cả' },
                { id: 'POS', label: 'POS' },
                { id: 'WEB', label: 'Web' },
              ]}
            />

            {/* Refresh */}
            <button
              type="button"
              onClick={handleRefresh}
              disabled={isRefreshing}
              aria-label="Làm mới số liệu"
              title="Làm mới số liệu"
              className="h-10 w-10 grid place-items-center bg-swiss-canvas hover:bg-swiss-sand border border-swiss-border rounded-xl text-swiss-secondary hover:text-swiss-dark transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] disabled:opacity-50"
            >
              <RefreshCw
                className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-swiss-pine' : ''}`}
                strokeWidth={1.5}
              />
            </button>

            {allowExport && (
              <LucianProgressDownload
                label="Xuất báo cáo CSV"
                doneLabel="Đã tải CSV"
                onDownload={handleExportFinanceReport}
              />
            )}
          </div>
        </div>

        {/* Sub-bar: View Switcher + Attention Trigger */}
        <div className="pt-4 border-t border-swiss-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <LucianSlidingTabs
              ariaLabel="Chế độ xem báo cáo"
              value={focusView}
              onChange={setFocusView}
              tabs={[
                { id: 'overview', label: 'Tổng quan' },
                { id: 'commerce', label: 'Doanh thu & sản phẩm' },
                { id: 'operations', label: 'Bếp & kho' },
              ]}
            />
          </div>

          {attentionItems.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setIsAttentionDismissed(false);
                setIsAttentionExpanded(prev => !prev);
              }}
              className={`self-start sm:self-auto px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] flex items-center gap-2 ${
                criticalCount > 0
                  ? 'bg-white border-rose-300 text-rose-800 hover:bg-rose-50/50'
                  : 'bg-white border-swiss-border text-swiss-dark hover:bg-swiss-canvas'
              }`}
            >
              <AlertTriangle
                className={`w-4 h-4 flex-shrink-0 ${
                  criticalCount > 0 ? 'text-rose-600' : 'text-amber-700'
                }`}
                strokeWidth={1.5}
              />
              <span className="tabular-nums">
                {attentionItems.length} cảnh báo cần xử lý
                {criticalCount > 0 ? ` (${criticalCount} khẩn)` : ''}
              </span>
              {isAttentionExpanded && !isAttentionDismissed ? (
                <ChevronUp className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
              ) : (
                <ChevronDown className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
              )}
            </button>
          )}
        </div>
      </div>

      {/* ─── 2. ATTENTION DRAWER ───────────────────────────────────────────── */}
      {!isAttentionDismissed && attentionItems.length > 0 && (isAttentionExpanded || criticalCount > 0) && (
        <div className="bg-white rounded-2xl border border-swiss-border overflow-hidden">
          <div className="px-5 py-3 bg-swiss-canvas border-b border-swiss-border flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-2 h-2 rounded-full flex-shrink-0 ${
                  criticalCount > 0 ? 'bg-rose-600' : 'bg-amber-600'
                }`}
              />
              <span className="text-xs font-medium text-swiss-dark">
                Cảnh báo vận hành ưu tiên
              </span>
              {!isAttentionExpanded && (
                <span className="hidden md:inline text-xs text-swiss-secondary truncate">
                  — {attentionItems[0]?.title}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
              <button
                type="button"
                onClick={() => setIsAttentionExpanded(prev => !prev)}
                className="px-2.5 py-1 rounded-lg bg-white border border-swiss-border text-xs font-medium text-swiss-dark hover:bg-swiss-sand transition-colors duration-150"
              >
                {isAttentionExpanded ? 'Thu gọn' : `Xem cả ${attentionItems.length}`}
              </button>
              <button
                type="button"
                onClick={() => setIsAttentionDismissed(true)}
                aria-label="Ẩn thanh cảnh báo"
                className="p-1 rounded-lg text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand transition-colors duration-150"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>
          </div>

          {isAttentionExpanded && (
            <div className="p-4 grid grid-cols-1 md:grid-cols-3 gap-3">
              {attentionItems.map(item => (
                <div
                  key={item.id}
                  className="p-4 rounded-xl bg-swiss-canvas border border-swiss-border flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-xs font-medium text-swiss-dark">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            item.level === 'CRITICAL'
                              ? 'bg-rose-600'
                              : item.level === 'WARNING'
                              ? 'bg-amber-600'
                              : 'bg-swiss-secondary'
                          }`}
                        />
                        {item.level === 'CRITICAL'
                          ? 'Khẩn cấp'
                          : item.level === 'WARNING'
                          ? 'Cảnh báo'
                          : 'Thông tin'}
                      </span>
                      <span className="text-xs text-swiss-secondary">{item.time}</span>
                    </div>
                    <p className="text-xs text-swiss-dark leading-relaxed">
                      {item.title}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateTab(item.tab)}
                    className="self-start px-3 py-1.5 rounded-lg bg-swiss-dark hover:bg-swiss-pine text-white text-xs font-medium transition-colors duration-150 flex items-center gap-1"
                  >
                    <span>{item.actionText}</span>
                    <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ─── 3. KPI STRIP (4 LUCIAN #098 ROLLING METRIC CARDS) ──────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <LucianRollingMetric
          title="Doanh thu thực thu"
          valueText={metrics.revenue >= 1_000_000 ? formatCompactVnd(metrics.revenue) : formatVnd(metrics.revenue)}
          badgeText={
            metrics.unpaidOrderCount > 0
              ? `Chờ thu ${formatCompactVnd(metrics.unpaidAmountVnd)}`
              : `${metrics.paidOrderCount}/${metrics.ordersCount} đã thu`
          }
          badgeTone={metrics.unpaidOrderCount > 0 ? 'warn' : 'up'}
          subtitle={
            metrics.orderValue > metrics.revenue
              ? `Tổng đơn ${formatVnd(metrics.orderValue)} · AOV ${formatVnd(metrics.avgOrderValue)}`
              : `AOV ${formatVnd(metrics.avgOrderValue)}`
          }
          statusTone="live"
        />

        <LucianRollingMetric
          title="Sản lượng & đơn hàng"
          valueText={`${metrics.cupsCount.toLocaleString('vi-VN')} ly`}
          badgeText={`${metrics.ordersCount.toLocaleString('vi-VN')} đơn`}
          badgeTone="up"
          subtitle={`Đỉnh ${chartInsights.peakPoint?.label ?? '—'} · POS ${channelSplit.posPct}%`}
          statusTone="live"
        />

        <LucianRollingMetric
          title="Đúng hẹn bếp KDS"
          valueText={`${metrics.slaRate}%`}
          badgeText={`${metrics.kdsQueue} ly chờ`}
          badgeTone={metrics.slaRate >= 90 ? 'up' : 'warn'}
          subtitle={`Pha lại ${metrics.remakeCups} ly · Mở KDS`}
          statusTone={metrics.slaRate >= 90 ? 'live' : 'warn'}
          onClick={() => onNavigateTab('orders')}
        />

        <LucianRollingMetric
          title="Hài lòng & tồn kho"
          valueText={metrics.csatScore}
          badgeText={`${lowStockCount} cận ngưỡng`}
          badgeTone={lowStockCount > 0 ? 'warn' : 'up'}
          subtitle={`${metrics.csatReviews.toLocaleString('vi-VN')} đánh giá · Xem kho`}
          statusTone={lowStockCount > 0 ? 'warn' : 'live'}
          onClick={() => onNavigateTab('inventory')}
        />
      </div>

      {/* ─── 4. PRIMARY SCRUB CHART (8 COLS) + RE-SPLITTING DONUT (4 COLS) ──── */}
      {showCommerce && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left 8 Cols: Lucian #096 Scrub Line Chart */}
          <div className="lg:col-span-8">
            <LucianScrubChart
              title={chartTitle}
              periodLabel={filterScale.periodTitle}
              series={seriesData}
              totalRev={metrics.revenue}
              growthRate={0}
              formatVnd={formatVnd}
              footerSlot={
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-swiss-dark flex items-center gap-2 tabular-nums">
                      <Store className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                      POS ({channelSplit.posPct}%) · {formatVnd(channelSplit.posRev)} ({channelSplit.posOrders} đơn)
                    </span>
                    <span className="font-medium text-swiss-secondary flex items-center gap-2 tabular-nums">
                      <ShoppingBag className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                      Web ({channelSplit.webPct}%) · {formatVnd(channelSplit.webRev)} ({channelSplit.webOrders} đơn)
                    </span>
                  </div>
                  <div className="w-full h-2 bg-swiss-canvas rounded-full overflow-hidden flex">
                    {channelSplit.posPct > 0 && (
                      <div
                        className="h-full bg-swiss-pine"
                        style={{ width: `${channelSplit.posPct}%` }}
                      />
                    )}
                    {channelSplit.webPct > 0 && (
                      <div
                        className="h-full bg-amber-600"
                        style={{ width: `${channelSplit.webPct}%` }}
                      />
                    )}
                  </div>
                </div>
              }
            />
          </div>

          {/* Right 4 Cols: Lucian #097 Donut That Re-Splits */}
          <div className="lg:col-span-4">
            <LucianDonutChart
              title="Cơ cấu danh mục"
              subtitle={`Tỷ trọng doanh thu · ${filterScale.periodTitle}`}
              items={categoryMix.map((c) => ({
                name: c.short,
                rev: c.rev,
                cups: c.cups,
                color: c.stroke,
              }))}
              formatCompactVnd={formatCompactVnd}
              formatVnd={formatVnd}
            />
          </div>
        </div>
      )}

      {/* ─── 5. COMMERCIAL & OPERATIONAL DEEP-DIVE ─────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Top Best-Sellers */}
        {showCommerce && (
          <div className="ux ux-card lg:col-span-6 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-medium text-swiss-dark">
                  Món bán chạy
                </h2>
                <p className="text-xs text-swiss-secondary mt-0.5">
                  Xếp hạng doanh số {filterScale.periodSubtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('catalog')}
                className="text-xs text-swiss-pine font-medium hover:underline flex items-center gap-1"
              >
                <span>Thực đơn</span>
                <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            {topProducts.length === 0 ? (
              <p className="text-xs text-swiss-secondary py-6 text-center">
                Chưa có đơn hàng nào trong {filterScale.periodSubtitle}.
              </p>
            ) : (
              <div className="divide-y divide-swiss-border">
                {topProducts.map(prod => (
                  <div
                    key={`${prod.rank}-${prod.name}`}
                    className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-6 text-xs font-mono text-swiss-secondary tabular-nums flex-shrink-0">
                        {prod.rank}
                      </span>
                      <div className="min-w-0 space-y-0.5">
                        <h3 className="text-sm font-medium text-swiss-dark truncate">
                          {prod.name}
                        </h3>
                        <div className="flex items-center gap-2 text-xs text-swiss-secondary tabular-nums">
                          <span>{prod.count.toLocaleString('vi-VN')} ly</span>
                          <span>·</span>
                          <span>{prod.category}</span>
                        </div>
                      </div>
                    </div>

                    <div className="text-right flex-shrink-0 space-y-0.5">
                      <span className="text-sm font-medium text-swiss-dark tabular-nums block whitespace-nowrap">
                        {formatVnd(prod.rev)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Stock Depletion & BOM Radar */}
        {showOperations && (
          <div className="ux ux-card lg:col-span-6 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-medium text-swiss-dark">
                  Nguyên liệu &amp; định mức BOM
                </h2>
                <p className="text-xs text-swiss-secondary mt-0.5">
                  Ưu tiên theo mức độ cận ngưỡng nhập hàng
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('inventory')}
                className="text-xs text-swiss-pine font-medium hover:underline flex items-center gap-1"
              >
                <span>Kho BOM</span>
                <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            {stockVelocity.length === 0 ? (
              <p className="text-xs text-swiss-secondary py-6 text-center">
                Chưa có dữ liệu tồn kho nguyên liệu.
              </p>
            ) : (
              <div className="space-y-3">
                {stockVelocity.map(ing => (
                  <div
                    key={ing.name}
                    className="p-3 rounded-xl bg-swiss-canvas border border-swiss-border space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-swiss-dark truncate">{ing.name}</span>
                      <span
                        className={`text-xs font-medium flex-shrink-0 ${
                          ing.status === 'CRITICAL'
                            ? 'text-rose-700'
                            : ing.status === 'WARNING'
                            ? 'text-amber-800'
                            : 'text-swiss-secondary'
                        }`}
                      >
                        {ing.statusText}
                      </span>
                    </div>

                    <div className="w-full h-2 bg-white rounded-full overflow-hidden border border-swiss-border">
                      <div
                        className={`h-full rounded-full ${
                          ing.status === 'CRITICAL'
                            ? 'bg-rose-600'
                            : ing.status === 'WARNING'
                            ? 'bg-amber-600'
                            : 'bg-swiss-pine'
                        }`}
                        style={{ width: `${Math.min(100, Math.max(10, ing.percent))}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-xs text-swiss-secondary tabular-nums">
                      <span>
                        Tồn <strong className="font-medium text-swiss-dark">{ing.current}</strong> / tối thiểu {ing.minThreshold}
                      </span>
                      <span className="font-medium text-swiss-dark">{ing.usedText}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-3 border-t border-swiss-border flex items-center justify-between text-xs">
              <span className="text-swiss-secondary">
                Định mức BOM <strong className="font-medium text-swiss-dark">đang áp dụng</strong>
              </span>
              <button
                type="button"
                onClick={() => onNavigateTab('inventory')}
                className="px-3 py-1.5 rounded-lg bg-swiss-dark hover:bg-swiss-pine text-white text-xs font-medium transition-colors duration-150"
              >
                Kiểm kê &amp; nhập kho
              </button>
            </div>
          </div>
        )}

        {/* Kitchen Quality & SLA Gauge */}
        {showOperations && (
          <div className="ux ux-card lg:col-span-6 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-medium text-swiss-dark">
                  Chất lượng pha chế &amp; SLA
                </h2>
                <p className="text-xs text-swiss-secondary mt-0.5">
                  Theo dõi tiến độ pha chế thực tế tại quầy bar
                </p>
              </div>
              <span className="text-xs font-mono font-medium text-swiss-pine tabular-nums">
                Đạt {metrics.slaRate}%
              </span>
            </div>

            <div className="py-1">
              <LucianBulletTarget actualPct={metrics.slaRate} initialTargetPct={90} />
            </div>

            {/* Compact 2x2 SLA Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 w-full">
              <div className="p-3 rounded-xl bg-swiss-canvas border border-swiss-border">
                <span className="text-xs text-swiss-secondary block">Đang chờ/pha</span>
                <span className="text-sm font-medium text-swiss-dark font-mono tabular-nums">
                  {metrics.kdsQueue} ly
                </span>
              </div>
              <div className="p-3 rounded-xl bg-swiss-canvas border border-swiss-border">
                <span className="text-xs text-swiss-secondary block">Đúng hẹn</span>
                <span className="text-sm font-medium text-emerald-700 font-mono tabular-nums">
                  {metrics.onTimeOrders.toLocaleString('vi-VN')} đơn
                </span>
              </div>
              <div className="p-3 rounded-xl bg-swiss-canvas border border-swiss-border">
                <span className="text-xs text-swiss-secondary block">Chậm (&gt;15p)</span>
                <span className="text-sm font-medium text-amber-800 font-mono tabular-nums">
                  {metrics.delayedOrders} đơn
                </span>
              </div>
              <div className="p-3 rounded-xl bg-swiss-canvas border border-swiss-border">
                <span className="text-xs text-swiss-secondary block">Pha lại</span>
                <span className="text-sm font-medium text-rose-700 font-mono tabular-nums">
                  {metrics.remakeCups} ly
                </span>
              </div>
            </div>

            <div className="pt-3 border-t border-swiss-border flex items-center justify-between text-xs tabular-nums">
              <span className="text-swiss-secondary">
                Hàng đợi: {metrics.kdsQueue} ly · CSAT {metrics.csatScore} ({metrics.csatReviews} đánh giá)
              </span>
              <button
                type="button"
                onClick={() => onNavigateTab('orders')}
                className="px-3 py-1.5 rounded-lg bg-swiss-canvas hover:bg-swiss-sand border border-swiss-border text-swiss-dark font-medium transition-colors duration-150 flex items-center gap-1"
              >
                <span>Xem bếp KDS</span>
                <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>
          </div>
        )}

        {/* Storefront Conversion Funnel */}
        {showCommerce && (
          <div className="ux ux-card lg:col-span-6 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-medium text-swiss-dark">
                  Phễu chuyển đổi cửa hàng
                </h2>
                <p className="text-xs text-swiss-secondary mt-0.5">
                  Từ lượt xem thực đơn đến hoàn tất thanh toán
                </p>
              </div>
              <span className="text-xs font-medium font-mono text-swiss-dark tabular-nums">
                CR {funnelCrText}
              </span>
            </div>

            <LucianConversionFunnel steps={funnelSteps} />

            <div className="pt-3 border-t border-swiss-border flex items-center justify-between text-xs text-swiss-secondary tabular-nums">
              <span>
                Hoàn tất phễu <strong className="font-medium text-swiss-dark">{funnelCrText}</strong>
              </span>
              <span className="text-emerald-700 font-medium">
                {metrics.paidOrderCount}/{metrics.ordersCount} đơn đã thu tiền
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
