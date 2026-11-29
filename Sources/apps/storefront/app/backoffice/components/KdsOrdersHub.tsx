'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Search,
  RefreshCw,
  X,
  Play,
  Check,
  Truck,
  RotateCcw,
  Clock,
  MapPin,
  Coffee,
  AlertCircle,
  Banknote,
  CreditCard,
  QrCode,
  Wallet,
  ChevronDown
} from 'lucide-react';
import { apiRequest, generateUUID } from '../../../lib/api';
import ModalPortal from '@/components/ModalPortal';
import { LucianSlidingTabs } from './lucian/LucianSlidingTabs';

type UnitStatus = 'QUEUED' | 'PREPARING' | 'READY' | 'COMPLETED' | 'CANCELLED';
type Stage = 'QUEUED' | 'PREPARING' | 'READY' | 'TRANSIT' | 'DONE' | 'CANCELLED';
type HubMode = 'split' | 'kds' | 'orders';
type KdsQueueFilter = 'ACTIVE' | 'PREPPING' | 'READY';
type OrderStatusFilter = 'ALL' | 'QUEUED' | 'PREPARING' | 'READY' | 'COMPLETED';
type PaymentFilter = 'ALL' | 'UNPAID';
type ChannelFilter = 'ALL' | 'WEB' | 'POS';
type CollectMethod = 'CASH' | 'BANK_TRANSFER' | 'QR' | 'COD';

interface Unit {
  unitId: string;
  name: string;
  size: string;
  options: string;
  price: number;
  status: UnitStatus;
}

interface Order {
  id: string;
  code: string;
  customer: string;
  phone: string;
  channel: 'WEB' | 'POS';
  total: number;
  subtotal: number;
  discount: number;
  deliveryFee: number;
  couponCode: string | null;
  paid: boolean;
  paymentMethod: string;
  prepStatus: string;
  fulfillmentStatus: string;
  address: string;
  notes: string;
  createdAt: string;
  version: number;
  units: Unit[];
}

export interface KdsOrdersHubProps {
  csrfToken?: string;
  onNotification?: (msg: string, type?: 'success' | 'error' | 'info') => void;
  defaultView?: string;
  onQueueCountChange?: (count: number) => void;
}

const SLA_TARGET_MINUTES = 10;
const REMAKE_REASONS = ['Đổ hoặc tràn ly', 'Sai đường hoặc đá', 'Thiếu hoặc sai topping', 'Khách yêu cầu chỉnh vị'];
const CANCEL_REASONS = ['Khách đổi ý', 'Đặt nhầm món hoặc size', 'Hết nguyên liệu', 'Khách không phản hồi'];

const HUB_MODES = [
  { id: 'split', label: 'Chia đôi' },
  { id: 'kds', label: 'Bếp KDS' },
  { id: 'orders', label: 'Đơn hàng' }
] as const;

const PAYMENT_METHODS: { id: CollectMethod; label: string; icon: typeof Banknote }[] = [
  { id: 'CASH', label: 'Tiền mặt', icon: Banknote },
  { id: 'BANK_TRANSFER', label: 'Chuyển khoản', icon: CreditCard },
  { id: 'QR', label: 'VietQR', icon: QrCode },
  { id: 'COD', label: 'Thu hộ COD', icon: Wallet }
];

const PAYMENT_METHOD_LABEL: Record<string, string> = {
  CASH: 'Tiền mặt',
  COUNTER_CASH: 'Tiền mặt',
  BANK_TRANSFER: 'Chuyển khoản',
  QR: 'VietQR',
  ONLINE_VIETQR: 'VietQR',
  COD: 'Thu hộ COD'
};

const vnd = (n: number) => `${Math.round(n).toLocaleString('vi-VN')} ₫`;

const shortCode = (code: string) => (code.length > 10 ? code.slice(-6).toUpperCase() : code.toUpperCase());

function unitStatus(raw?: string): UnitStatus {
  const s = (raw || '').toUpperCase();
  if (s === 'STARTED' || s === 'PREPARING' || s === 'ISSUE') return 'PREPARING';
  if (s === 'READY') return 'READY';
  if (s === 'COMPLETED' || s === 'DELIVERED') return 'COMPLETED';
  if (s === 'CANCELLED') return 'CANCELLED';
  return 'QUEUED';
}

function stageOf(o: Order): Stage {
  if (o.prepStatus === 'CANCELLED' || o.fulfillmentStatus === 'CANCELLED') return 'CANCELLED';
  if (o.fulfillmentStatus === 'HANDED_TO_COURIER') return 'TRANSIT';
  if (o.prepStatus === 'COMPLETED' || o.fulfillmentStatus === 'COMPLETED' || o.fulfillmentStatus === 'DELIVERED') return 'DONE';
  if (o.prepStatus === 'READY' || o.fulfillmentStatus === 'READY' || o.fulfillmentStatus === 'READY_FOR_HANDOFF') return 'READY';
  if (o.units.some(u => u.status === 'PREPARING') || o.prepStatus === 'PREPARING') return 'PREPARING';
  return 'QUEUED';
}

function minutesSince(iso: string, nowMs: number): number {
  const d = Math.floor((nowMs - new Date(iso).getTime()) / 60000);
  return Number.isFinite(d) && d > 0 ? d : 0;
}

function formatAge(min: number): string {
  if (min < 60) return `${min}p`;
  const h = Math.floor(min / 60);
  return h >= 24 ? `${Math.floor(h / 24)}n` : `${h}g${min % 60 ? ` ${min % 60}p` : ''}`;
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function addressText(a: unknown): string {
  if (!a) return '';
  if (typeof a === 'string') return a;
  const obj = a as Record<string, unknown>;
  return String(
    obj.fullAddress || [obj.street || obj.line1, obj.ward, obj.district, obj.city].filter(Boolean).join(', ')
  );
}

const STAGE_META: Record<Stage, { label: string; dot: string; text: string; pill: string }> = {
  QUEUED: {
    label: 'Chờ xử lý',
    dot: 'bg-swiss-secondary',
    text: 'text-swiss-secondary',
    pill: 'bg-swiss-canvas border-swiss-border text-swiss-secondary'
  },
  PREPARING: {
    label: 'Đang pha',
    dot: 'bg-emerald-700 dark:bg-emerald-400',
    text: 'text-swiss-pine',
    pill: 'bg-emerald-50 border-emerald-200 text-emerald-800'
  },
  READY: {
    label: 'Sẵn sàng',
    dot: 'bg-amber-600 dark:bg-amber-400',
    text: 'text-amber-700',
    pill: 'bg-amber-50 border-amber-200 text-amber-800'
  },
  TRANSIT: {
    label: 'Đang giao',
    dot: 'bg-sky-600 dark:bg-sky-400',
    text: 'text-sky-700',
    pill: 'bg-sky-50 border-sky-200 text-sky-800'
  },
  DONE: {
    label: 'Hoàn tất',
    dot: 'bg-swiss-secondary',
    text: 'text-swiss-secondary',
    pill: 'bg-swiss-canvas border-swiss-border text-swiss-secondary'
  },
  CANCELLED: {
    label: 'Đã hủy',
    dot: 'bg-rose-600',
    text: 'text-rose-700',
    pill: 'bg-rose-50 border-rose-200 text-rose-800'
  }
};

function getSlaAppearance(stage: Stage, elapsedMinutes: number) {
  if (stage === 'CANCELLED') {
    return {
      pct: 100,
      barClass: 'bg-rose-600/40',
      timerClass: 'text-rose-700'
    };
  }
  if (stage === 'DONE') {
    return {
      pct: 100,
      barClass: 'bg-swiss-border',
      timerClass: 'text-swiss-secondary'
    };
  }
  if (stage === 'READY' || stage === 'TRANSIT') {
    return {
      pct: 100,
      barClass: 'bg-emerald-600 dark:bg-emerald-500',
      timerClass: 'text-emerald-700'
    };
  }

  const pct = Math.min(100, Math.max(8, Math.round((elapsedMinutes / SLA_TARGET_MINUTES) * 100)));
  if (elapsedMinutes >= SLA_TARGET_MINUTES) {
    return {
      pct,
      barClass: 'bg-rose-600 dark:bg-rose-500',
      timerClass: 'text-rose-700'
    };
  }
  if (elapsedMinutes >= 5) {
    return {
      pct,
      barClass: 'bg-amber-600 dark:bg-amber-500',
      timerClass: 'text-amber-700'
    };
  }
  return {
    pct,
    barClass: 'bg-emerald-700 dark:bg-emerald-500',
    timerClass: 'text-swiss-pine'
  };
}

function quickCashOptions(total: number): number[] {
  const candidates = [total];
  const step50 = Math.ceil(total / 50000) * 50000;
  const step100 = Math.ceil(total / 100000) * 100000;
  for (const v of [step50, step100, 200000, 500000]) {
    if (v > total && !candidates.includes(v) && candidates.length < 4) candidates.push(v);
  }
  return candidates;
}

function ChannelBadge({ channel }: { channel: 'POS' | 'WEB' }) {
  return (
    <span
      className={`px-2 py-0.5 rounded-md border text-xs font-medium flex-shrink-0 ${
        channel === 'POS'
          ? 'bg-swiss-sand border-swiss-border text-swiss-dark'
          : 'bg-emerald-50 border-emerald-200 text-emerald-800'
      }`}
    >
      {channel}
    </span>
  );
}

export default function KdsOrdersHub({
  csrfToken,
  onNotification,
  defaultView,
  onQueueCountChange
}: KdsOrdersHubProps) {
  const initialMode: HubMode =
    defaultView === 'kds' ? 'kds' : defaultView === 'orders' ? 'orders' : 'split';

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [live, setLive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<HubMode>(initialMode);
  const [kdsFilter, setKdsFilter] = useState<KdsQueueFilter>('ACTIVE');
  const [orderStatusFilter, setOrderStatusFilter] = useState<OrderStatusFilter>('ALL');
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>('ALL');
  const [channelFilter, setChannelFilter] = useState<ChannelFilter>('ALL');
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [expandedOrderIds, setExpandedOrderIds] = useState<Record<string, boolean>>({});
  const [openShiftId, setOpenShiftId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Payment collection form state (inside Order Detail modal)
  const [payMethod, setPayMethod] = useState<CollectMethod>('CASH');
  const [tenderedInput, setTenderedInput] = useState('');
  const [collecting, setCollecting] = useState(false);
  const [scrollToPayment, setScrollToPayment] = useState(false);
  const paymentSectionRef = useRef<HTMLDivElement | null>(null);

  const [reasonModal, setReasonModal] = useState<{
    kind: 'remake' | 'cancel';
    order: Order;
    unit: Unit | null;
    reason: string;
    submitting: boolean;
  } | null>(null);

  const notify = useCallback(
    (msg: string, type: 'success' | 'error' | 'info' = 'info') => onNotification?.(msg, type),
    [onNotification]
  );

  // Refresh elapsed SLA timers every 30s
  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<any>('/api/v1/orders?limit=100');
      if (res.ok && res.data && Array.isArray(res.data.items)) {
        const kds = await apiRequest<any>('/api/v1/fulfillment/preparation-queue');
        const liveMap = new Map<string, any>();
        if (kds.ok && kds.data && Array.isArray(kds.data.items)) {
          for (const it of kds.data.items) liveMap.set(it.unitId || it.id, it);
        }
        const mapped: Order[] = res.data.items.map((o: any, idx: number) => {
          const id = o.orderId || o.id || `ord_${idx}`;
          const code = o.orderCode || `T${String(id).slice(-6).toUpperCase()}`;
          const contact = o.contact || {};
          const isPos = o.channel === 'POS';
          const rawPrep = o.prepStatus || o.preparationStatus || o.orderStatus;
          const prepStatus =
            o.orderStatus === 'CANCELLED'
              ? 'CANCELLED'
              : rawPrep === 'STARTED'
                ? 'PREPARING'
                : rawPrep || 'QUEUED';
          const units: Unit[] = Array.isArray(o.units)
            ? o.units.map((u: any, i: number) => {
                const unitId = u.unitId || u.id || `unit_${id}_${i}`;
                const lv = liveMap.get(unitId);
                return {
                  unitId,
                  name: u.productName || u.product_name || lv?.productName || 'Đồ uống',
                  size: u.variantName || u.size || lv?.variantName || 'M',
                  options:
                    u.optionsSummary ||
                    u.optionSummary ||
                    (Array.isArray(lv?.optionNames) ? lv.optionNames.join(' · ') : '') ||
                    u.note ||
                    '',
                  price: Number(u.priceSnapshot ?? u.price ?? 0),
                  status: unitStatus(lv ? lv.status : u.status)
                };
              })
            : [];
          const total = Number(o.total ?? o.totalVnd ?? 0);
          return {
            id,
            code,
            customer: contact.name || o.customer || (isPos ? 'Khách tại quầy' : 'Khách website'),
            phone: contact.phone || o.customerPhone || '',
            channel: isPos ? 'POS' : 'WEB',
            total,
            subtotal: Number(o.subtotalVnd ?? total),
            discount: Number(o.discountVnd ?? 0),
            deliveryFee: Number(o.deliveryFeeVnd ?? 0),
            couponCode: o.couponCode || null,
            paid: String(o.paymentStatus || '').toUpperCase() === 'PAID',
            paymentMethod: String(o.paymentMethod || ''),
            prepStatus,
            fulfillmentStatus: o.fulfillmentStatus || (o.orderStatus === 'COMPLETED' ? 'COMPLETED' : 'PENDING'),
            address: addressText(o.deliveryAddress),
            notes: o.notes || '',
            createdAt: o.createdAt || new Date().toISOString(),
            version: Number(o.version || 1),
            units
          };
        });
        setOrders(mapped);
        setNowMs(Date.now());
        setError(null);
        onQueueCountChange?.(
          mapped.reduce((s, o) => s + o.units.filter(u => u.status === 'QUEUED' || u.status === 'PREPARING').length, 0)
        );
      } else if (!res.ok) {
        setError(res.error?.message || 'Không tải được danh sách đơn');
      }
    } catch {
      setError('Mất kết nối máy chủ');
    } finally {
      setLoading(false);
    }
  }, [onQueueCountChange]);

  // Silently fetch open cash shift (if staff has permission) so cash collections link to active shift
  useEffect(() => {
    let active = true;
    apiRequest<{ items?: Array<{ shiftId?: string; id?: string }> }>('/api/v1/cash-shifts?status=OPEN&limit=1')
      .then(res => {
        if (!active || !res.ok || !res.data?.items?.length) return;
        const first = res.data.items[0];
        setOpenShiftId(first.shiftId || first.id || null);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    void load();
    let es: EventSource | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;
    const poll = () => {
      if (!timer) timer = setInterval(() => void load(), 10000);
    };
    const unpoll = () => {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    };
    try {
      es = new EventSource('/api/v1/streams/updates?scope=KITCHEN');
      es.onopen = () => {
        setLive(true);
        unpoll();
      };
      es.onmessage = () => void load();
      es.onerror = () => {
        setLive(false);
        poll();
      };
    } catch {
      poll();
    }
    return () => {
      unpoll();
      es?.close();
    };
  }, [load]);

  useEffect(() => {
    if (!detailId || !scrollToPayment) return;
    const t = setTimeout(() => {
      paymentSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      setScrollToPayment(false);
    }, 60);
    return () => clearTimeout(t);
  }, [detailId, scrollToPayment]);

  const openDetail = (order: Order, focusPayment = false) => {
    setDetailId(order.id);
    const defaultMethod: CollectMethod =
      order.channel === 'POS'
        ? 'CASH'
        : order.paymentMethod === 'ONLINE_VIETQR'
          ? 'QR'
          : order.address
            ? 'COD'
            : 'BANK_TRANSFER';
    setPayMethod(defaultMethod);
    setTenderedInput(String(Math.round(order.total)));
    setScrollToPayment(focusPayment);
  };

  const openRemakeModal = (order: Order, specificUnit?: Unit) => {
    const activeUnits = order.units.filter(u => u.status !== 'CANCELLED');
    const targetUnit =
      specificUnit ||
      activeUnits.find(u => u.status === 'PREPARING') ||
      activeUnits.find(u => u.status === 'READY') ||
      activeUnits[0] ||
      null;
    if (!targetUnit) return;
    setReasonModal({
      kind: 'remake',
      order,
      unit: targetUnit,
      reason: REMAKE_REASONS[0],
      submitting: false
    });
  };

  // ── API actions ──
  const post = async (url: string, body: unknown, key: string | true = true) => {
    const res = await apiRequest<any>(url, { method: 'POST', csrfToken, idempotencyKey: key, body });
    if (!res.ok) {
      setError(res.error?.message || 'Thao tác không thành công');
      return null;
    }
    return res.data || {};
  };

  const runUnits = async (order: Order, units: Unit[], action: 'start' | 'ready') => {
    let version = order.version;
    for (const u of units) {
      const data = await post(
        `/api/v1/fulfillment/order-units/${u.unitId}/${action}`,
        action === 'start' ? { expectedVersion: version } : { expectedVersion: version, command: 'READY', reason: null }
      );
      if (!data) return false;
      version = Number(data.orderVersion ?? version + 1);
    }
    return true;
  };

  const primaryAction = async (order: Order) => {
    setBusyId(order.id);
    setError(null);
    try {
      const stage = stageOf(order);
      const active = order.units.filter(u => u.status !== 'CANCELLED');
      if (stage === 'QUEUED') {
        await runUnits(order, active.filter(u => u.status === 'QUEUED'), 'start');
      } else if (stage === 'PREPARING') {
        const queued = active.filter(u => u.status === 'QUEUED');
        if (queued.length) await runUnits(order, queued, 'start');
        else await runUnits(order, active.filter(u => u.status === 'PREPARING'), 'ready');
      } else if (stage === 'READY') {
        const d = await post(
          `/api/v1/fulfillment/orders/${order.id}/handoff`,
          {
            expectedVersion: order.version,
            recipientType: order.channel === 'POS' ? 'CUSTOMER' : 'COURIER',
            recipientRef: order.channel === 'POS' ? `Khách tại quầy (${order.customer})` : 'Shipper đối tác'
          },
          generateUUID()
        );
        if (d) notify(`Đã bàn giao #${shortCode(order.code)}`, 'success');
      } else if (stage === 'TRANSIT') {
        const d = await post(
          `/api/v1/fulfillment/orders/${order.id}/delivery-outcomes`,
          { expectedVersion: order.version, outcome: 'DELIVERED', reference: 'Xác nhận từ Backoffice' },
          generateUUID()
        );
        if (d) notify(`Đã giao #${shortCode(order.code)}`, 'success');
      }
    } finally {
      setBusyId(null);
      await load();
    }
  };

  const cupAction = async (order: Order, unit: Unit, action: 'start' | 'ready') => {
    setBusyId(unit.unitId);
    setError(null);
    try {
      await runUnits(order, [unit], action);
    } finally {
      setBusyId(null);
      await load();
    }
  };

  const collectPayment = async (order: Order) => {
    const parsed = parseInt(tenderedInput.replace(/[^\d]/g, ''), 10);
    const tenderedAmount = payMethod === 'CASH' ? (Number.isFinite(parsed) ? parsed : 0) : Math.round(order.total);
    if (tenderedAmount < Math.round(order.total)) {
      setError('Số tiền khách đưa nhỏ hơn tổng cần thu');
      return;
    }
    setCollecting(true);
    setError(null);
    try {
      const data = await post(
        `/api/v1/orders/${order.id}/cash-collections`,
        {
          method: payMethod,
          expectedOrderVersion: order.version,
          shiftId: payMethod === 'CASH' ? openShiftId : null,
          tenderedAmount
        },
        generateUUID()
      );
      if (data) {
        const methodText = PAYMENT_METHOD_LABEL[payMethod] || payMethod;
        notify(`Đã thu ${vnd(order.total)} (${methodText}) cho #${shortCode(order.code)}`, 'success');
        await load();
      }
    } finally {
      setCollecting(false);
    }
  };

  const confirmReason = async () => {
    if (!reasonModal || !reasonModal.reason.trim()) return;
    const { kind, order, unit, reason } = reasonModal;
    setReasonModal({ ...reasonModal, submitting: true });
    try {
      let ok = false;
      if (kind === 'remake' && unit) {
        ok = !!(await post(`/api/v1/fulfillment/order-units/${unit.unitId}/remakes`, {
          expectedVersion: order.version,
          reason: reason.trim()
        }));
      } else {
        ok = !!(await post(
          `/api/v1/orders/${order.id}/cancel-commands`,
          unit
            ? { expectedVersion: order.version, scope: 'UNITS', unitIds: [unit.unitId], orderUnitId: unit.unitId, reason: reason.trim() }
            : { expectedVersion: order.version, scope: 'ALL', reason: reason.trim() },
          generateUUID()
        ));
      }
      if (ok) {
        notify(kind === 'remake' ? 'Đã ghi nhận pha lại' : 'Đã hủy thành công', 'success');
        setReasonModal(null);
        await load();
      } else {
        setReasonModal(prev => (prev ? { ...prev, submitting: false } : prev));
      }
    } catch {
      setReasonModal(prev => (prev ? { ...prev, submitting: false } : prev));
    }
  };

  // ── Derived metrics & filtered lists ──
  const stats = useMemo(() => {
    let queued = 0;
    let preparing = 0;
    let ready = 0;
    let completed = 0;
    let unpaidCount = 0;
    let unpaidTotal = 0;
    for (const o of orders) {
      const s = stageOf(o);
      if (s === 'QUEUED') queued++;
      else if (s === 'PREPARING') preparing++;
      else if (s === 'READY' || s === 'TRANSIT') ready++;
      else if (s === 'DONE') completed++;
      if (!o.paid && s !== 'CANCELLED') {
        unpaidCount++;
        unpaidTotal += o.total;
      }
    }
    return {
      queued,
      preparing,
      prepping: queued + preparing,
      ready,
      activeKitchen: queued + preparing + ready,
      completed,
      unpaidCount,
      unpaidTotal
    };
  }, [orders]);

  const matchesCommonFilters = useCallback(
    (o: Order) => {
      const s = stageOf(o);
      if (paymentFilter === 'UNPAID' && (o.paid || s === 'CANCELLED')) return false;
      if (channelFilter !== 'ALL' && o.channel !== channelFilter) return false;
      const q = query.trim().toLowerCase();
      if (!q) return true;
      return (
        o.code.toLowerCase().includes(q) ||
        o.customer.toLowerCase().includes(q) ||
        o.phone.includes(q) ||
        o.units.some(u => u.name.toLowerCase().includes(q))
      );
    },
    [paymentFilter, channelFilter, query]
  );

  const kdsVisible = useMemo(() => {
    return orders
      .filter(o => {
        const s = stageOf(o);
        const inStage =
          kdsFilter === 'ACTIVE'
            ? s === 'QUEUED' || s === 'PREPARING' || s === 'READY'
            : kdsFilter === 'PREPPING'
              ? s === 'QUEUED' || s === 'PREPARING'
              : s === 'READY' || s === 'TRANSIT';
        return inStage && matchesCommonFilters(o);
      })
      .sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt));
  }, [orders, kdsFilter, matchesCommonFilters]);

  const ordersVisible = useMemo(() => {
    return orders
      .filter(o => {
        const s = stageOf(o);
        const inStatus =
          orderStatusFilter === 'ALL'
            ? true
            : orderStatusFilter === 'QUEUED'
              ? s === 'QUEUED'
              : orderStatusFilter === 'PREPARING'
                ? s === 'PREPARING'
                : orderStatusFilter === 'READY'
                  ? s === 'READY' || s === 'TRANSIT'
                  : s === 'DONE';
        return inStatus && matchesCommonFilters(o);
      })
      .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
  }, [orders, orderStatusFilter, matchesCommonFilters]);

  const detail = detailId ? orders.find(o => o.id === detailId) || null : null;

  const ctaFor = (o: Order) => {
    const s = stageOf(o);
    const queued = o.units.filter(u => u.status === 'QUEUED').length;
    if (s === 'QUEUED' || (s === 'PREPARING' && queued > 0)) {
      return {
        label: queued > 1 ? `Bắt đầu pha (${queued})` : 'Bắt đầu pha',
        icon: Play,
        tone: 'dark' as const
      };
    }
    if (s === 'PREPARING') return { label: 'Hoàn thành món', icon: Check, tone: 'pine' as const };
    if (s === 'READY') return { label: 'Bàn giao', icon: Check, tone: 'dark' as const };
    if (s === 'TRANSIT') return { label: 'Xác nhận đã giao', icon: Truck, tone: 'pine' as const };
    return null;
  };

  const kdsTabs: { id: KdsQueueFilter; label: string; count: number }[] = [
    { id: 'ACTIVE', label: 'Hàng đợi bếp', count: stats.activeKitchen },
    { id: 'PREPPING', label: 'Đang pha', count: stats.prepping },
    { id: 'READY', label: 'Sẵn sàng', count: stats.ready }
  ];

  const orderStatusChips: { id: OrderStatusFilter; label: string; count: number }[] = [
    { id: 'ALL', label: 'Tất cả', count: orders.length },
    { id: 'QUEUED', label: 'Chờ xử lý', count: stats.queued },
    { id: 'PREPARING', label: 'Đang pha', count: stats.preparing },
    { id: 'READY', label: 'Sẵn sàng', count: stats.ready },
    { id: 'COMPLETED', label: 'Hoàn tất', count: stats.completed }
  ];

  const parsedTendered = parseInt(tenderedInput.replace(/[^\d]/g, ''), 10) || 0;
  const changeAmount = detail ? Math.max(0, parsedTendered - Math.round(detail.total)) : 0;

  const toggleExpand = (orderId: string) => {
    setExpandedOrderIds(prev => ({ ...prev, [orderId]: !prev[orderId] }));
  };

  const renderKdsSection = (isSplit: boolean) => (
    <section aria-label="Bảng pha chế KDS" className="space-y-3 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-swiss-sand border border-swiss-border overflow-x-auto max-w-full">
          {kdsTabs.map(t => (
            <button
              key={t.id}
              type="button"
              onClick={() => setKdsFilter(t.id)}
              className={`!min-h-0 h-8 px-3 rounded-lg text-xs font-medium whitespace-nowrap inline-flex items-center gap-1.5 transition-colors duration-150 ${
                kdsFilter === t.id
                  ? 'bg-swiss-surface text-swiss-dark shadow-[0_1px_2px_rgba(43,35,29,0.06)]'
                  : 'text-swiss-secondary hover:text-swiss-dark'
              }`}
            >
              <span>{t.label}</span>
              <span className="font-mono text-xs text-swiss-secondary tabular-nums">{t.count}</span>
            </button>
          ))}
        </div>

        <span className="text-xs text-swiss-secondary tabular-nums">
          SLA mục tiêu {SLA_TARGET_MINUTES} phút
        </span>
      </div>

      {loading && orders.length === 0 ? (
        <div className="py-12 text-center bg-swiss-surface rounded-2xl border border-swiss-border text-sm text-swiss-secondary">
          Đang tải hàng đợi bếp
        </div>
      ) : kdsVisible.length === 0 ? (
        <div className="py-12 text-center bg-swiss-surface rounded-2xl border border-swiss-border space-y-2">
          <Coffee className="w-6 h-6 mx-auto text-swiss-secondary" strokeWidth={1.5} />
          <p className="text-sm font-medium text-swiss-dark">Hàng đợi bếp đang trống</p>
          <p className="text-xs text-swiss-secondary">Đơn mới sẽ xuất hiện tại đây theo thời gian thực</p>
        </div>
      ) : (
        <div
          className={`grid gap-3 ${
            isSplit ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3'
          }`}
        >
          {kdsVisible.map(o => {
            const s = stageOf(o);
            const meta = STAGE_META[s];
            const cta = ctaFor(o);
            const active = o.units.filter(u => u.status !== 'CANCELLED');
            const elapsed = minutesSince(o.createdAt, nowMs);
            const sla = getSlaAppearance(s, elapsed);
            const canCollect = !o.paid && s !== 'CANCELLED';
            const canRemake = active.length > 0 && s !== 'DONE' && s !== 'CANCELLED';

            return (
              <article
                key={o.id}
                className="min-w-0 bg-swiss-surface rounded-2xl border border-swiss-border hover:border-swiss-border-control flex flex-col overflow-hidden transition-colors duration-150"
              >
                {/* Visual SLA Progress Indicator Bar */}
                <div className="h-1.5 w-full bg-swiss-sand overflow-hidden" aria-hidden="true">
                  <div
                    className={`h-full transition-[width,background-color] duration-300 ${sla.barClass}`}
                    style={{ width: `${sla.pct}%` }}
                  />
                </div>

                <button
                  type="button"
                  onClick={() => openDetail(o)}
                  className="text-left p-4 pb-3 space-y-3 flex-1 min-w-0 w-full focus:outline-none"
                >
                  {/* Ticket Header */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-sm font-medium text-swiss-dark tabular-nums truncate">
                        #{shortCode(o.code)}
                      </span>
                      <ChannelBadge channel={o.channel} />
                      <span className="text-xs text-swiss-secondary tabular-nums flex-shrink-0">
                        {formatTime(o.createdAt)}
                      </span>
                    </div>

                    {s === 'QUEUED' || s === 'PREPARING' ? (
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-mono font-medium tabular-nums flex-shrink-0 ${sla.timerClass}`}
                      >
                        <Clock className="w-4 h-4" strokeWidth={1.5} />
                        <span>{formatAge(elapsed)}</span>
                      </span>
                    ) : (
                      <span className={`inline-flex items-center gap-1.5 text-xs font-medium flex-shrink-0 ${meta.text}`}>
                        <span className={`w-2 h-2 rounded-full ${meta.dot}`} />
                        <span>{meta.label}</span>
                      </span>
                    )}
                  </div>

                  {/* Cup Breakdown */}
                  <ul className="space-y-2 border-y border-swiss-border py-3">
                    {active.slice(0, 4).map(u => (
                      <li key={u.unitId} className="min-w-0">
                        <div className="flex items-baseline justify-between gap-2 min-w-0">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-2 h-2 rounded-full flex-shrink-0 ${
                                u.status === 'PREPARING'
                                  ? 'bg-emerald-700 dark:bg-emerald-400'
                                  : u.status === 'READY' || u.status === 'COMPLETED'
                                    ? 'bg-swiss-border'
                                    : 'bg-swiss-secondary'
                              }`}
                            />
                            <span
                              className={`text-sm font-medium truncate ${
                                u.status === 'READY' || u.status === 'COMPLETED'
                                  ? 'text-swiss-secondary line-through'
                                  : 'text-swiss-dark'
                              }`}
                            >
                              {u.name}
                            </span>
                          </div>
                          <span className="text-xs text-swiss-secondary flex-shrink-0">{u.size}</span>
                        </div>
                        {u.options && (
                          <p className="text-xs text-swiss-secondary truncate pl-4 mt-0.5">{u.options}</p>
                        )}
                      </li>
                    ))}
                    {active.length > 4 && (
                      <li className="text-xs text-swiss-secondary pl-4">+{active.length - 4} ly khác</li>
                    )}
                    {active.length === 0 && <li className="text-xs text-swiss-secondary">Không còn ly nào</li>}
                  </ul>

                  {/* Customer & Payment Line */}
                  <div className="flex items-center justify-between gap-2 text-xs min-w-0">
                    <span className="text-swiss-secondary truncate">{o.customer}</span>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      {canCollect ? (
                        <span className="text-amber-700 font-medium">Chưa thu</span>
                      ) : s !== 'CANCELLED' ? (
                        <span className="text-emerald-700 font-medium">Đã thu</span>
                      ) : null}
                      <span className="font-mono text-sm font-medium text-swiss-dark tabular-nums">
                        {vnd(o.total)}
                      </span>
                    </div>
                  </div>
                </button>

                {/* Card 1-Tap Action Footer */}
                {(cta || canRemake || canCollect) && (
                  <div className="px-4 pb-4 flex items-center gap-2">
                    {cta && (
                      <button
                        type="button"
                        disabled={busyId === o.id}
                        onClick={() => void primaryAction(o)}
                        className={`flex-1 h-10 px-3 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-2 transition-[background-color,transform] duration-150 active:scale-[0.98] disabled:opacity-45 ${
                          cta.tone === 'dark'
                            ? 'bg-swiss-dark hover:bg-swiss-pine text-white dark:bg-[#EFE9DE] dark:text-[#161513] dark:hover:bg-[#D99B52]'
                            : 'bg-swiss-pine hover:bg-swiss-pine-dark text-white dark:bg-[#D99B52] dark:text-[#161513] dark:hover:opacity-90'
                        }`}
                      >
                        <cta.icon className="w-4 h-4" strokeWidth={1.5} />
                        <span>{busyId === o.id ? 'Đang xử lý' : cta.label}</span>
                      </button>
                    )}

                    {canRemake && (
                      <button
                        type="button"
                        onClick={() => openRemakeModal(o)}
                        title="Pha lại ly"
                        className="h-10 px-3 rounded-xl border border-swiss-border bg-swiss-canvas hover:bg-swiss-sand text-xs font-medium text-swiss-secondary hover:text-swiss-dark inline-flex items-center justify-center gap-1.5 flex-shrink-0 transition-colors duration-150"
                      >
                        <RotateCcw className="w-4 h-4" strokeWidth={1.5} />
                        <span>Pha lại</span>
                      </button>
                    )}

                    {canCollect && (
                      <button
                        type="button"
                        onClick={() => openDetail(o, true)}
                        title="Thu tiền đơn"
                        className="h-10 px-3 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-xs font-medium text-amber-800 inline-flex items-center justify-center gap-1.5 flex-shrink-0 transition-colors duration-150"
                      >
                        <Banknote className="w-4 h-4" strokeWidth={1.5} />
                        <span>Thu</span>
                      </button>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );

  const renderOrdersSection = (isSplit: boolean) => (
    <section aria-label="Danh sách đơn hàng" className="space-y-3 min-w-0">
      {/* Status Filter Chips */}
      <div className="flex flex-wrap items-center gap-2">
        {orderStatusChips.map(chip => {
          const active = orderStatusFilter === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => setOrderStatusFilter(chip.id)}
              className={`!min-h-0 h-8 px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors duration-150 ${
                active
                  ? 'bg-swiss-dark text-white border-swiss-dark dark:bg-[#EFE9DE] dark:text-[#161513] dark:border-[#EFE9DE]'
                  : 'bg-swiss-surface border-swiss-border text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-canvas'
              }`}
            >
              <span>{chip.label}</span>
              <span className="font-mono text-xs tabular-nums opacity-80">{chip.count}</span>
            </button>
          );
        })}
      </div>

      {loading && orders.length === 0 ? (
        <div className="py-12 text-center bg-swiss-surface rounded-2xl border border-swiss-border text-sm text-swiss-secondary">
          Đang tải danh sách đơn hàng
        </div>
      ) : ordersVisible.length === 0 ? (
        <div className="py-12 text-center bg-swiss-surface rounded-2xl border border-swiss-border space-y-2">
          <Coffee className="w-6 h-6 mx-auto text-swiss-secondary" strokeWidth={1.5} />
          <p className="text-sm font-medium text-swiss-dark">Không có đơn hàng phù hợp</p>
          <p className="text-xs text-swiss-secondary">Thử thay đổi bộ lọc trạng thái, kênh hoặc từ khóa</p>
        </div>
      ) : (
        <>
          {/* Compact Card List (always shown in split mode, and on mobile < md in orders mode) */}
          <div className={isSplit ? 'space-y-2.5' : 'space-y-2.5 md:hidden'}>
            {ordersVisible.map(o => {
              const s = stageOf(o);
              const meta = STAGE_META[s];
              const cta = ctaFor(o);
              const active = o.units.filter(u => u.status !== 'CANCELLED');
              const canCollect = !o.paid && s !== 'CANCELLED';
              const isExpanded = Boolean(expandedOrderIds[o.id]);

              return (
                <div
                  key={o.id}
                  className="bg-swiss-surface rounded-2xl border border-swiss-border overflow-hidden transition-colors duration-150"
                >
                  <div className="p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => openDetail(o)}
                        className="!min-h-0 text-left min-w-0 flex-1 space-y-1"
                      >
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-sm font-medium text-swiss-dark tabular-nums">
                            #{shortCode(o.code)}
                          </span>
                          <ChannelBadge channel={o.channel} />
                          <span className={`px-2 py-0.5 rounded-md border text-xs font-medium inline-flex items-center gap-1.5 ${meta.pill}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${meta.dot}`} />
                            <span>{meta.label}</span>
                          </span>
                        </div>
                        <p className="text-xs text-swiss-secondary truncate">
                          {o.customer}
                          {o.phone ? ` · ${o.phone}` : ''} · {formatTime(o.createdAt)} · {active.length} ly
                        </p>
                      </button>

                      <div className="text-right flex-shrink-0 space-y-0.5">
                        <p className="font-mono text-sm font-semibold text-swiss-dark tabular-nums">
                          {vnd(o.total)}
                        </p>
                        <p className={`text-xs font-medium ${canCollect ? 'text-amber-700' : s === 'CANCELLED' ? 'text-rose-700' : 'text-emerald-700'}`}>
                          {canCollect ? 'Chưa thu' : s === 'CANCELLED' ? 'Đã hủy' : 'Đã thu'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-swiss-border">
                      <button
                        type="button"
                        onClick={() => toggleExpand(o.id)}
                        className="!min-h-0 h-8 px-2.5 rounded-lg bg-swiss-canvas hover:bg-swiss-sand border border-swiss-border text-xs font-medium text-swiss-secondary hover:text-swiss-dark inline-flex items-center gap-1.5 transition-colors duration-150"
                      >
                        <span>{isExpanded ? 'Ẩn món' : `${o.units.length} món`}</span>
                        <ChevronDown
                          className={`w-4 h-4 transition-transform duration-150 ${isExpanded ? 'rotate-180' : ''}`}
                          strokeWidth={1.5}
                        />
                      </button>

                      <div className="flex items-center gap-1.5">
                        {canCollect && (
                          <button
                            type="button"
                            onClick={() => openDetail(o, true)}
                            className="!min-h-0 h-8 px-2.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-xs font-medium text-amber-800 inline-flex items-center gap-1 transition-colors duration-150"
                          >
                            <Banknote className="w-4 h-4" strokeWidth={1.5} />
                            <span>Thu tiền</span>
                          </button>
                        )}
                        {cta && (
                          <button
                            type="button"
                            disabled={busyId === o.id}
                            onClick={() => void primaryAction(o)}
                            className={`!min-h-0 h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors duration-150 disabled:opacity-45 ${
                              cta.tone === 'dark'
                                ? 'bg-swiss-dark hover:bg-swiss-pine text-white dark:bg-[#EFE9DE] dark:text-[#161513] dark:hover:bg-[#D99B52]'
                                : 'bg-swiss-pine hover:bg-swiss-pine-dark text-white dark:bg-[#D99B52] dark:text-[#161513]'
                            }`}
                          >
                            <span>{busyId === o.id ? 'Đang xử lý' : cta.label}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openDetail(o)}
                          className="!min-h-0 h-8 px-2.5 rounded-lg border border-swiss-border bg-swiss-surface hover:bg-swiss-canvas text-xs font-medium text-swiss-dark transition-colors duration-150"
                        >
                          Chi tiết
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Expandable inline units */}
                  {isExpanded && (
                    <div className="px-3.5 py-2.5 bg-swiss-canvas border-t border-swiss-border divide-y divide-swiss-border">
                      {o.units.map(u => {
                        const canAct = u.status !== 'CANCELLED' && s !== 'DONE' && s !== 'CANCELLED';
                        const unitBusy = busyId === u.unitId;
                        return (
                          <div key={u.unitId} className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className={`text-xs font-medium ${u.status === 'CANCELLED' ? 'line-through text-swiss-secondary' : 'text-swiss-dark'}`}>
                                {u.name} · <span className="text-swiss-secondary">{u.size}</span>
                              </p>
                              <p className="text-xs text-swiss-secondary truncate">
                                {u.options || 'Tiêu chuẩn'} · <span className="font-mono tabular-nums">{vnd(u.price)}</span>
                              </p>
                            </div>
                            {canAct && (
                              <div className="flex items-center gap-1 flex-shrink-0">
                                {u.status === 'QUEUED' && (
                                  <button
                                    type="button"
                                    disabled={unitBusy}
                                    onClick={() => void cupAction(o, u, 'start')}
                                    className="!min-h-0 h-7 px-2 rounded-md bg-swiss-dark text-white dark:bg-[#EFE9DE] dark:text-[#161513] text-xs font-medium"
                                  >
                                    Pha
                                  </button>
                                )}
                                {u.status === 'PREPARING' && (
                                  <button
                                    type="button"
                                    disabled={unitBusy}
                                    onClick={() => void cupAction(o, u, 'ready')}
                                    className="!min-h-0 h-7 px-2 rounded-md bg-swiss-pine text-white dark:bg-[#D99B52] dark:text-[#161513] text-xs font-medium"
                                  >
                                    Xong
                                  </button>
                                )}
                                {(u.status === 'PREPARING' || u.status === 'READY') && (
                                  <button
                                    type="button"
                                    title="Pha lại ly"
                                    onClick={() => openRemakeModal(o, u)}
                                    className="!min-h-0 w-7 h-7 rounded-md hover:bg-swiss-sand text-swiss-secondary flex items-center justify-center"
                                  >
                                    <RotateCcw className="w-4 h-4" strokeWidth={1.5} />
                                  </button>
                                )}
                                {u.status !== 'READY' && u.status !== 'COMPLETED' && (
                                  <button
                                    type="button"
                                    title="Hủy ly"
                                    onClick={() =>
                                      setReasonModal({
                                        kind: 'cancel',
                                        order: o,
                                        unit: u,
                                        reason: CANCEL_REASONS[0],
                                        submitting: false
                                      })
                                    }
                                    className="!min-h-0 w-7 h-7 rounded-md hover:bg-rose-50 text-rose-600 flex items-center justify-center"
                                  >
                                    <X className="w-4 h-4" strokeWidth={1.5} />
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Full Table View (Desktop md+ when mode === 'orders') */}
          {!isSplit && (
            <div className="hidden md:block bg-swiss-surface rounded-2xl border border-swiss-border overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-swiss-border bg-swiss-canvas text-xs font-medium text-swiss-secondary">
                      <th className="py-3 px-4">Mã đơn</th>
                      <th className="py-3 px-4">Kênh</th>
                      <th className="py-3 px-4">Khách hàng</th>
                      <th className="py-3 px-4">Món</th>
                      <th className="py-3 px-4">Trạng thái</th>
                      <th className="py-3 px-4">Thanh toán</th>
                      <th className="py-3 px-4 text-right">Tổng tiền</th>
                      <th className="py-3 px-4 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-swiss-border text-sm">
                    {ordersVisible.map(o => {
                      const s = stageOf(o);
                      const meta = STAGE_META[s];
                      const cta = ctaFor(o);
                      const active = o.units.filter(u => u.status !== 'CANCELLED');
                      const canCollect = !o.paid && s !== 'CANCELLED';
                      const methodLabel = PAYMENT_METHOD_LABEL[o.paymentMethod] || o.paymentMethod;
                      const isExpanded = Boolean(expandedOrderIds[o.id]);

                      return (
                        <React.Fragment key={o.id}>
                          <tr
                            onClick={() => openDetail(o)}
                            className="hover:bg-swiss-canvas transition-colors duration-150 cursor-pointer"
                          >
                            <td className="py-3 px-4 whitespace-nowrap">
                              <div className="font-mono font-medium text-swiss-dark tabular-nums">
                                #{shortCode(o.code)}
                              </div>
                              <div className="text-xs text-swiss-secondary tabular-nums">
                                {formatTime(o.createdAt)}
                              </div>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <ChannelBadge channel={o.channel} />
                            </td>
                            <td className="py-3 px-4 max-w-[180px]">
                              <div className="font-medium text-swiss-dark truncate">{o.customer}</div>
                              {o.phone && (
                                <div className="text-xs font-mono text-swiss-secondary tabular-nums">{o.phone}</div>
                              )}
                            </td>
                            <td className="py-3 px-4 max-w-[220px]" onClick={e => e.stopPropagation()}>
                              <button
                                type="button"
                                onClick={() => toggleExpand(o.id)}
                                className="!min-h-0 text-left inline-flex items-center gap-1.5 text-swiss-dark hover:text-swiss-pine"
                              >
                                <span className="truncate max-w-[160px]">
                                  {active[0]?.name || 'Không còn ly'}
                                  {active.length > 1 ? ` +${active.length - 1}` : ''}
                                </span>
                                <ChevronDown
                                  className={`w-4 h-4 text-swiss-secondary transition-transform duration-150 ${
                                    isExpanded ? 'rotate-180' : ''
                                  }`}
                                  strokeWidth={1.5}
                                />
                              </button>
                              <div className="text-xs text-swiss-secondary tabular-nums">{active.length} ly</div>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${meta.text}`}>
                                <span className={`w-1.5 h-1.5 rounded-full ${meta.dot}`} />
                                <span>{meta.label}</span>
                              </span>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap" onClick={e => e.stopPropagation()}>
                              {canCollect ? (
                                <button
                                  type="button"
                                  onClick={() => openDetail(o, true)}
                                  className="!min-h-0 h-8 px-2.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-xs font-medium text-amber-800 inline-flex items-center gap-1.5 transition-colors duration-150"
                                >
                                  <Banknote className="w-4 h-4" strokeWidth={1.5} />
                                  <span>Thu tiền</span>
                                </button>
                              ) : s === 'CANCELLED' ? (
                                <span className="text-xs text-swiss-secondary">Đã hủy</span>
                              ) : (
                                <span className="text-xs text-emerald-700">
                                  Đã thu{methodLabel ? ` · ${methodLabel}` : ''}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-medium text-swiss-dark tabular-nums whitespace-nowrap">
                              {vnd(o.total)}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap" onClick={e => e.stopPropagation()}>
                              <div className="inline-flex items-center gap-2">
                                {cta && (
                                  <button
                                    type="button"
                                    disabled={busyId === o.id}
                                    onClick={() => void primaryAction(o)}
                                    className={`!min-h-0 h-8 px-3 rounded-lg text-xs font-medium transition-colors duration-150 disabled:opacity-45 ${
                                      cta.tone === 'dark'
                                        ? 'bg-swiss-dark hover:bg-swiss-pine text-white dark:bg-[#EFE9DE] dark:text-[#161513] dark:hover:bg-[#D99B52]'
                                        : 'bg-swiss-pine hover:bg-swiss-pine-dark text-white dark:bg-[#D99B52] dark:text-[#161513]'
                                    }`}
                                  >
                                    {busyId === o.id ? 'Đang xử lý' : cta.label}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => openDetail(o)}
                                  className="!min-h-0 h-8 px-2.5 rounded-lg border border-swiss-border hover:bg-swiss-sand text-xs font-medium text-swiss-secondary hover:text-swiss-dark transition-colors duration-150"
                                >
                                  Chi tiết
                                </button>
                              </div>
                            </td>
                          </tr>

                          {isExpanded && (
                            <tr className="bg-swiss-canvas">
                              <td colSpan={8} className="px-6 py-3">
                                <div className="divide-y divide-swiss-border">
                                  {o.units.map(u => {
                                    const canAct = u.status !== 'CANCELLED' && s !== 'DONE' && s !== 'CANCELLED';
                                    const unitBusy = busyId === u.unitId;
                                    return (
                                      <div key={u.unitId} className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-4">
                                        <div className="min-w-0">
                                          <span
                                            className={`text-xs font-medium ${
                                              u.status === 'CANCELLED' ? 'line-through text-swiss-secondary' : 'text-swiss-dark'
                                            }`}
                                          >
                                            {u.name} · {u.size}
                                          </span>
                                          <span className="text-xs text-swiss-secondary ml-2">
                                            {u.options || 'Tiêu chuẩn'} · <span className="font-mono tabular-nums">{vnd(u.price)}</span>
                                          </span>
                                        </div>
                                        {canAct && (
                                          <div className="flex items-center gap-1.5 flex-shrink-0">
                                            {u.status === 'QUEUED' && (
                                              <button
                                                type="button"
                                                disabled={unitBusy}
                                                onClick={() => void cupAction(o, u, 'start')}
                                                className="!min-h-0 h-7 px-2.5 rounded-lg bg-swiss-dark text-white dark:bg-[#EFE9DE] dark:text-[#161513] text-xs font-medium"
                                              >
                                                Pha
                                              </button>
                                            )}
                                            {u.status === 'PREPARING' && (
                                              <button
                                                type="button"
                                                disabled={unitBusy}
                                                onClick={() => void cupAction(o, u, 'ready')}
                                                className="!min-h-0 h-7 px-2.5 rounded-lg bg-swiss-pine text-white dark:bg-[#D99B52] dark:text-[#161513] text-xs font-medium"
                                              >
                                                Xong
                                              </button>
                                            )}
                                            {(u.status === 'PREPARING' || u.status === 'READY') && (
                                              <button
                                                type="button"
                                                onClick={() => openRemakeModal(o, u)}
                                                className="!min-h-0 h-7 px-2.5 rounded-lg border border-swiss-border bg-swiss-surface hover:bg-swiss-sand text-xs text-swiss-dark inline-flex items-center gap-1"
                                              >
                                                <RotateCcw className="w-4 h-4" strokeWidth={1.5} />
                                                <span>Pha lại</span>
                                              </button>
                                            )}
                                            {u.status !== 'READY' && u.status !== 'COMPLETED' && (
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  setReasonModal({
                                                    kind: 'cancel',
                                                    order: o,
                                                    unit: u,
                                                    reason: CANCEL_REASONS[0],
                                                    submitting: false
                                                  })
                                                }
                                                className="!min-h-0 h-7 px-2.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs text-rose-700 inline-flex items-center gap-1"
                                              >
                                                <X className="w-4 h-4" strokeWidth={1.5} />
                                                <span>Hủy ly</span>
                                              </button>
                                            )}
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );

  return (
    <div className="space-y-5 min-w-0 text-swiss-dark">
      {/* Page Header */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-brand text-2xl sm:text-[28px] leading-[1.15] font-normal text-swiss-dark">
              Bếp KDS & Đơn hàng
            </h1>
            <span className="inline-flex items-center gap-2 text-xs text-swiss-secondary px-2.5 py-1 rounded-lg bg-swiss-surface border border-swiss-border">
              <span
                className={`w-2 h-2 rounded-full ${
                  live ? 'bg-emerald-600 dark:bg-emerald-400 animate-pulse' : 'bg-amber-600 dark:bg-amber-400'
                }`}
              />
              <span>{live ? 'Trực tiếp' : 'Tự làm mới 10s'}</span>
            </span>
          </div>
          <p className="text-sm text-swiss-secondary">
            Điều phối hàng đợi pha chế, bàn giao món và thu tiền theo thời gian thực
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 max-w-full">
          <LucianSlidingTabs
            ariaLabel="Chế độ hiển thị Bếp và Đơn hàng"
            value={mode}
            onChange={setMode}
            tabs={HUB_MODES}
          />

          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void load();
            }}
            aria-label="Làm mới danh sách"
            title="Làm mới"
            className="h-10 w-10 rounded-xl border border-swiss-border bg-swiss-surface hover:bg-swiss-sand flex items-center justify-center text-swiss-secondary hover:text-swiss-dark transition-colors duration-150 flex-shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} strokeWidth={1.5} />
          </button>
        </div>
      </header>

      {/* Operational KPI Strip */}
      <section aria-label="Tổng quan hàng đợi" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-swiss-surface rounded-2xl border border-swiss-border p-4 space-y-1">
          <p className="text-xs text-swiss-secondary">Chờ xử lý</p>
          <p className="text-[28px] leading-none font-medium text-swiss-dark tabular-nums">{stats.queued}</p>
        </div>
        <div className="bg-swiss-surface rounded-2xl border border-swiss-border p-4 space-y-1">
          <p className="text-xs text-swiss-secondary">Đang pha</p>
          <p className="text-[28px] leading-none font-medium text-swiss-pine tabular-nums">{stats.preparing}</p>
        </div>
        <div className="bg-swiss-surface rounded-2xl border border-swiss-border p-4 space-y-1">
          <p className="text-xs text-swiss-secondary">Chờ bàn giao</p>
          <p className="text-[28px] leading-none font-medium text-swiss-dark tabular-nums">{stats.ready}</p>
        </div>
        <button
          type="button"
          onClick={() => setPaymentFilter(prev => (prev === 'UNPAID' ? 'ALL' : 'UNPAID'))}
          className={`text-left rounded-2xl border p-4 space-y-1 transition-colors duration-150 ${
            paymentFilter === 'UNPAID'
              ? 'bg-amber-50 border-amber-300'
              : 'bg-swiss-surface border-swiss-border hover:border-swiss-border-control'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-swiss-secondary">Chưa thu tiền</p>
            {paymentFilter === 'UNPAID' && <span className="text-xs font-medium text-amber-800">Đang lọc</span>}
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <p className={`text-[28px] leading-none font-medium tabular-nums ${stats.unpaidCount > 0 ? 'text-amber-700' : 'text-swiss-dark'}`}>
              {stats.unpaidCount}
            </p>
            <span className="text-xs font-mono text-swiss-secondary tabular-nums">{vnd(stats.unpaidTotal)}</span>
          </div>
        </button>
      </section>

      {/* Shared Search + Channel + Payment Toolbar */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-swiss-surface border border-swiss-border">
          {(['ALL', 'POS', 'WEB'] as ChannelFilter[]).map(ch => (
            <button
              key={ch}
              type="button"
              onClick={() => setChannelFilter(ch)}
              className={`!min-h-0 h-8 px-3 rounded-lg text-xs font-medium transition-colors duration-150 ${
                channelFilter === ch
                  ? 'bg-swiss-sand text-swiss-dark'
                  : 'text-swiss-secondary hover:text-swiss-dark'
              }`}
            >
              {ch === 'ALL' ? 'Mọi kênh' : ch}
            </button>
          ))}
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-swiss-surface border border-swiss-border">
          {(['ALL', 'UNPAID'] as PaymentFilter[]).map(pf => (
            <button
              key={pf}
              type="button"
              onClick={() => setPaymentFilter(pf)}
              className={`!min-h-0 h-8 px-3 rounded-lg text-xs font-medium transition-colors duration-150 ${
                paymentFilter === pf
                  ? 'bg-swiss-sand text-swiss-dark'
                  : 'text-swiss-secondary hover:text-swiss-dark'
              }`}
            >
              {pf === 'ALL' ? 'Mọi thanh toán' : 'Chưa thu'}
            </button>
          ))}
        </div>

        <div className="relative flex-1 min-w-[200px]">
          <Search
            className="w-4 h-4 text-swiss-secondary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            strokeWidth={1.5}
          />
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Tìm mã đơn, khách, món"
            className="w-full h-10 pl-9 pr-9 rounded-xl border border-swiss-border bg-swiss-surface text-sm text-swiss-dark placeholder:text-swiss-secondary focus:outline-none focus:border-swiss-pine transition-colors duration-150"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Xóa tìm kiếm"
              className="!min-h-0 w-7 h-7 rounded-lg absolute right-2 top-1/2 -translate-y-1/2 flex items-center justify-center text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand"
            >
              <X className="w-4 h-4" strokeWidth={1.5} />
            </button>
          )}
        </div>
      </div>

      {/* Inline error alert */}
      {error && (
        <div
          role="alert"
          className="px-4 py-3 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-xs flex items-center justify-between gap-3"
        >
          <span className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 flex-shrink-0" strokeWidth={1.5} />
            <span className="truncate font-medium">{error}</span>
          </span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="!min-h-0 text-xs font-medium hover:underline flex-shrink-0"
          >
            Đóng
          </button>
        </div>
      )}

      {/* Main Content by Mode */}
      {mode === 'split' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          <div className="xl:col-span-7 min-w-0">{renderKdsSection(true)}</div>
          <div className="xl:col-span-5 min-w-0">{renderOrdersSection(true)}</div>
        </div>
      ) : mode === 'kds' ? (
        renderKdsSection(false)
      ) : (
        renderOrdersSection(false)
      )}

      {/* ── ORDER DETAIL & PAYMENT SETTLEMENT MODAL ── */}
      {detail && (
        <ModalPortal onClose={() => setDetailId(null)}>
          <div
            className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setDetailId(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`Chi tiết đơn ${shortCode(detail.code)}`}
              onClick={e => e.stopPropagation()}
              className="bg-swiss-surface w-full sm:max-w-[540px] max-h-[90vh] rounded-t-2xl sm:rounded-2xl border border-swiss-border shadow-[0_16px_40px_rgba(26,20,16,0.16)] flex flex-col overflow-hidden text-swiss-dark animate-scale-up"
            >
              {/* Modal Header */}
              <div className="px-5 sm:px-6 py-4 flex items-start justify-between gap-4 border-b border-swiss-border bg-swiss-canvas">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="font-mono text-lg font-medium text-swiss-dark tabular-nums truncate">
                      #{shortCode(detail.code)}
                    </h2>
                    <ChannelBadge channel={detail.channel} />
                    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${STAGE_META[stageOf(detail)].text}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${STAGE_META[stageOf(detail)].dot}`} />
                      <span>{STAGE_META[stageOf(detail)].label}</span>
                    </span>
                  </div>
                  <p className="text-xs text-swiss-secondary truncate">
                    {detail.customer}
                    {detail.phone ? ` · ${detail.phone}` : ''} · {formatTime(detail.createdAt)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailId(null)}
                  aria-label="Đóng"
                  className="!min-h-0 h-8 w-8 rounded-lg hover:bg-swiss-sand text-swiss-secondary hover:text-swiss-dark flex items-center justify-center flex-shrink-0 transition-colors duration-150"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>

              {/* Modal Body */}
              <div className="px-5 sm:px-6 py-5 space-y-5 overflow-y-auto">
                {(detail.notes || detail.address) && (
                  <div className="flex items-start gap-2.5 text-xs bg-swiss-canvas border border-swiss-border rounded-xl px-3.5 py-2.5 text-swiss-dark">
                    <MapPin className="w-4 h-4 text-swiss-secondary flex-shrink-0 mt-0.5" strokeWidth={1.5} />
                    <span>{[detail.notes, detail.address].filter(Boolean).join(' · ')}</span>
                  </div>
                )}

                {/* Per-cup actions */}
                <div>
                  <p className="text-xs font-medium text-swiss-secondary mb-2">Danh sách ly ({detail.units.length})</p>
                  <ul className="divide-y divide-swiss-border border-y border-swiss-border">
                    {detail.units.map(u => {
                      const canAct =
                        u.status !== 'CANCELLED' && stageOf(detail) !== 'DONE' && stageOf(detail) !== 'CANCELLED';
                      const busy = busyId === u.unitId;
                      return (
                        <li key={u.unitId} className="py-3 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p
                              className={`text-sm font-medium ${
                                u.status === 'CANCELLED' ? 'line-through text-swiss-secondary' : 'text-swiss-dark'
                              }`}
                            >
                              {u.name} <span className="font-normal text-swiss-secondary">· {u.size}</span>
                            </p>
                            <p className="text-xs text-swiss-secondary mt-0.5">
                              {u.options || 'Công thức chuẩn'} ·{' '}
                              <span className="font-mono tabular-nums">{vnd(u.price)}</span>
                            </p>
                          </div>
                          {canAct && (
                            <div className="flex items-center gap-1.5 flex-shrink-0">
                              {u.status === 'QUEUED' && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void cupAction(detail, u, 'start')}
                                  className="!min-h-0 h-8 px-3 rounded-lg bg-swiss-dark hover:bg-swiss-pine text-white dark:bg-[#EFE9DE] dark:text-[#161513] dark:hover:bg-[#D99B52] text-xs font-medium disabled:opacity-45 transition-colors duration-150"
                                >
                                  Pha
                                </button>
                              )}
                              {u.status === 'PREPARING' && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void cupAction(detail, u, 'ready')}
                                  className="!min-h-0 h-8 px-3 rounded-lg bg-swiss-pine hover:bg-swiss-pine-dark text-white dark:bg-[#D99B52] dark:text-[#161513] text-xs font-medium disabled:opacity-45 transition-colors duration-150"
                                >
                                  Xong
                                </button>
                              )}
                              {(u.status === 'PREPARING' || u.status === 'READY') && (
                                <button
                                  type="button"
                                  title="Pha lại"
                                  onClick={() => openRemakeModal(detail, u)}
                                  className="!min-h-0 h-8 w-8 rounded-lg hover:bg-swiss-sand text-swiss-secondary flex items-center justify-center transition-colors duration-150"
                                >
                                  <RotateCcw className="w-4 h-4" strokeWidth={1.5} />
                                </button>
                              )}
                              {u.status !== 'READY' && u.status !== 'COMPLETED' && (
                                <button
                                  type="button"
                                  title="Hủy ly"
                                  onClick={() =>
                                    setReasonModal({
                                      kind: 'cancel',
                                      order: detail,
                                      unit: u,
                                      reason: CANCEL_REASONS[0],
                                      submitting: false
                                    })
                                  }
                                  className="!min-h-0 h-8 w-8 rounded-lg hover:bg-rose-50 text-swiss-secondary hover:text-rose-700 flex items-center justify-center transition-colors duration-150"
                                >
                                  <X className="w-4 h-4" strokeWidth={1.5} />
                                </button>
                              )}
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>

                {/* Pricing Breakdown */}
                <div className="space-y-1.5 text-sm">
                  {detail.discount > 0 && (
                    <div className="flex items-center justify-between text-xs text-swiss-secondary">
                      <span>Giảm giá{detail.couponCode ? ` (${detail.couponCode})` : ''}</span>
                      <span className="font-mono tabular-nums">-{vnd(detail.discount)}</span>
                    </div>
                  )}
                  {detail.deliveryFee > 0 && (
                    <div className="flex items-center justify-between text-xs text-swiss-secondary">
                      <span>Phí giao hàng</span>
                      <span className="font-mono tabular-nums">{vnd(detail.deliveryFee)}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-sm text-swiss-secondary">
                      Tổng cộng ·{' '}
                      <span className={detail.paid ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
                        {detail.paid ? 'Đã thu' : 'Chưa thu'}
                      </span>
                    </span>
                    <span className="font-mono text-lg font-medium text-swiss-dark tabular-nums">
                      {vnd(detail.total)}
                    </span>
                  </div>
                </div>

                {/* Payment Settlement Section */}
                <div ref={paymentSectionRef}>
                  {detail.paid ? (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-sm text-emerald-800 font-medium">
                        <Check className="w-4 h-4 flex-shrink-0" strokeWidth={1.5} />
                        <span>Đã thu đủ tiền</span>
                      </div>
                      <span className="text-xs text-emerald-800">
                        {PAYMENT_METHOD_LABEL[detail.paymentMethod] || detail.paymentMethod || 'Đã xác nhận'}
                      </span>
                    </div>
                  ) : stageOf(detail) !== 'CANCELLED' ? (
                    <div className="rounded-xl border border-swiss-border bg-swiss-canvas p-4 space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-medium text-swiss-dark">Cập nhật thu tiền</p>
                        <span className="text-xs text-swiss-secondary">Chọn phương thức đã nhận</span>
                      </div>

                      {/* Method Picker */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {PAYMENT_METHODS.map(m => {
                          const Icon = m.icon;
                          const active = payMethod === m.id;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => {
                                setPayMethod(m.id);
                                if (m.id !== 'CASH') setTenderedInput(String(Math.round(detail.total)));
                              }}
                              className={`h-9 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors duration-150 ${
                                active
                                  ? 'bg-swiss-dark text-white border-swiss-dark dark:bg-[#EFE9DE] dark:text-[#161513] dark:border-[#EFE9DE]'
                                  : 'bg-swiss-surface text-swiss-secondary border-swiss-border hover:text-swiss-dark'
                              }`}
                            >
                              <Icon className="w-4 h-4 flex-shrink-0" strokeWidth={1.5} />
                              <span className="truncate">{m.label}</span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Cash tendered & change */}
                      {payMethod === 'CASH' && (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-3">
                            <label htmlFor="kds-tendered" className="text-xs text-swiss-secondary">
                              Tiền khách đưa
                            </label>
                            <div className="flex items-center gap-1.5 flex-wrap justify-end">
                              {quickCashOptions(Math.round(detail.total)).map(amt => (
                                <button
                                  key={amt}
                                  type="button"
                                  onClick={() => setTenderedInput(String(amt))}
                                  className={`!min-h-0 h-7 px-2 rounded-md text-xs font-mono tabular-nums border transition-colors duration-150 ${
                                    parsedTendered === amt
                                      ? 'bg-swiss-sand border-swiss-border-control text-swiss-dark'
                                      : 'bg-swiss-surface border-swiss-border text-swiss-secondary hover:text-swiss-dark'
                                  }`}
                                >
                                  {amt === Math.round(detail.total) ? 'Vừa đủ' : amt.toLocaleString('vi-VN')}
                                </button>
                              ))}
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <input
                              id="kds-tendered"
                              type="text"
                              inputMode="numeric"
                              value={tenderedInput}
                              onChange={e => setTenderedInput(e.target.value.replace(/[^\d]/g, ''))}
                              className="flex-1 h-10 px-3 rounded-lg border border-swiss-border bg-swiss-surface font-mono text-sm text-swiss-dark tabular-nums focus:outline-none focus:border-swiss-pine"
                            />
                            <div className="text-right min-w-[110px]">
                              <p className="text-xs text-swiss-secondary">Tiền thối</p>
                              <p className="font-mono text-sm font-medium text-swiss-dark tabular-nums">
                                {vnd(changeAmount)}
                              </p>
                            </div>
                          </div>
                        </div>
                      )}

                      <button
                        type="button"
                        disabled={collecting || (payMethod === 'CASH' && parsedTendered < Math.round(detail.total))}
                        onClick={() => void collectPayment(detail)}
                        className="w-full h-10 rounded-xl bg-swiss-pine hover:bg-swiss-pine-dark text-white dark:bg-[#D99B52] dark:text-[#161513] text-sm font-medium inline-flex items-center justify-center gap-2 transition-[background-color,transform] duration-150 active:scale-[0.98] disabled:opacity-45"
                      >
                        <Check className="w-4 h-4" strokeWidth={1.5} />
                        <span>{collecting ? 'Đang cập nhật' : `Xác nhận đã thu · ${vnd(detail.total)}`}</span>
                      </button>
                    </div>
                  ) : null}
                </div>
              </div>

              {/* Modal Footer */}
              <div className="px-5 sm:px-6 py-3.5 border-t border-swiss-border bg-swiss-canvas flex items-center justify-between gap-3">
                {stageOf(detail) !== 'DONE' && stageOf(detail) !== 'CANCELLED' ? (
                  <button
                    type="button"
                    onClick={() =>
                      setReasonModal({
                        kind: 'cancel',
                        order: detail,
                        unit: null,
                        reason: CANCEL_REASONS[0],
                        submitting: false
                      })
                    }
                    className="!min-h-0 text-xs font-medium text-rose-700 hover:underline"
                  >
                    Hủy cả đơn
                  </button>
                ) : (
                  <span />
                )}

                <div className="flex items-center gap-2">
                  {(() => {
                    const cta = ctaFor(detail);
                    if (!cta) return null;
                    return (
                      <button
                        type="button"
                        disabled={busyId === detail.id}
                        onClick={() => void primaryAction(detail)}
                        className="h-9 px-4 rounded-xl bg-swiss-dark hover:bg-swiss-pine text-white dark:bg-[#EFE9DE] dark:text-[#161513] dark:hover:bg-[#D99B52] text-xs font-medium inline-flex items-center gap-2 disabled:opacity-45 transition-colors duration-150"
                      >
                        <cta.icon className="w-4 h-4" strokeWidth={1.5} />
                        <span>{busyId === detail.id ? 'Đang xử lý' : cta.label}</span>
                      </button>
                    );
                  })()}
                  <button
                    type="button"
                    onClick={() => setDetailId(null)}
                    className="h-9 px-4 rounded-xl border border-swiss-border bg-swiss-surface hover:bg-swiss-sand text-xs font-medium text-swiss-secondary hover:text-swiss-dark transition-colors duration-150"
                  >
                    Đóng
                  </button>
                </div>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ── REASON MODAL (REMAKE / CANCEL) ── */}
      {reasonModal && (
        <ModalPortal onClose={() => setReasonModal(null)}>
          <div
            className="fixed inset-0 z-[60] bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4"
            onClick={() => setReasonModal(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              onClick={e => e.stopPropagation()}
              className="bg-swiss-surface rounded-2xl border border-swiss-border shadow-[0_16px_40px_rgba(26,20,16,0.16)] w-full max-w-sm p-6 space-y-4 text-swiss-dark animate-scale-up"
            >
              <div className="space-y-1">
                <h3 className="text-base font-medium text-swiss-dark">
                  {reasonModal.kind === 'remake'
                    ? 'Pha lại ly'
                    : reasonModal.unit
                      ? 'Hủy ly'
                      : 'Hủy cả đơn'}
                </h3>
                <p className="text-xs text-swiss-secondary truncate">
                  {reasonModal.unit ? reasonModal.unit.name : `Đơn #${shortCode(reasonModal.order.code)}`}
                </p>
              </div>

              {/* Allow switching cup inside remake modal if order has multiple active cups */}
              {reasonModal.kind === 'remake' &&
                reasonModal.order.units.filter(u => u.status !== 'CANCELLED').length > 1 && (
                  <div className="space-y-1.5">
                    <span className="text-xs text-swiss-secondary block">Chọn ly cần pha lại</span>
                    <div className="flex flex-wrap gap-1.5">
                      {reasonModal.order.units
                        .filter(u => u.status !== 'CANCELLED')
                        .map(u => (
                          <button
                            key={u.unitId}
                            type="button"
                            onClick={() => setReasonModal({ ...reasonModal, unit: u })}
                            className={`!min-h-0 px-2.5 py-1.5 rounded-lg text-xs border transition-colors duration-150 ${
                              reasonModal.unit?.unitId === u.unitId
                                ? 'bg-swiss-pine text-white border-swiss-pine dark:bg-[#D99B52] dark:text-[#161513] dark:border-[#D99B52]'
                                : 'bg-swiss-canvas border-swiss-border text-swiss-dark hover:bg-swiss-sand'
                            }`}
                          >
                            {u.name} ({u.size})
                          </button>
                        ))}
                    </div>
                  </div>
                )}

              <div className="flex flex-wrap gap-2">
                {(reasonModal.kind === 'remake' ? REMAKE_REASONS : CANCEL_REASONS).map(r => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setReasonModal({ ...reasonModal, reason: r })}
                    className={`!min-h-0 px-3 py-1.5 rounded-lg text-xs border transition-colors duration-150 ${
                      reasonModal.reason === r
                        ? 'bg-swiss-dark text-white border-swiss-dark font-medium dark:bg-[#EFE9DE] dark:text-[#161513] dark:border-[#EFE9DE]'
                        : 'bg-swiss-canvas border-swiss-border text-swiss-secondary hover:text-swiss-dark'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
              <textarea
                rows={2}
                value={reasonModal.reason}
                onChange={e => setReasonModal({ ...reasonModal, reason: e.target.value })}
                placeholder="Nhập lý do"
                className="w-full px-3 py-2 rounded-xl border border-swiss-border bg-swiss-canvas text-sm text-swiss-dark focus:outline-none focus:border-swiss-pine"
              />
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setReasonModal(null)}
                  className="flex-1 h-10 rounded-xl border border-swiss-border text-sm font-medium text-swiss-secondary hover:bg-swiss-canvas transition-colors duration-150"
                >
                  Quay lại
                </button>
                <button
                  type="button"
                  disabled={reasonModal.submitting || !reasonModal.reason.trim()}
                  onClick={() => void confirmReason()}
                  className="flex-1 h-10 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-sm font-medium disabled:opacity-45 transition-colors duration-150"
                >
                  {reasonModal.submitting ? 'Đang xử lý' : 'Xác nhận'}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
