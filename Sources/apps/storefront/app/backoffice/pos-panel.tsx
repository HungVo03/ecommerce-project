'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiRequest, generateUUID } from '../../lib/api';
import {
  Printer,
  X,
  Search,
  Edit3,
  Trash2,
  Coffee,
  DollarSign,
  Check,
  Receipt,
  QrCode,
  AlertCircle,
  RotateCcw,
  ArrowLeft,
  ChevronUp,
  Tag,
  ChevronDown,
  SlidersHorizontal,
  Plus,
  Minus
} from 'lucide-react';
import ModalPortal from '@/components/ModalPortal';
import PosCustomizerModal, {
  MenuItem,
  Line,
  Variant,
  ModifierGroup
} from './components/PosCustomizerModal';
import { LucianSlidingTabs } from './components/lucian/LucianSlidingTabs';
import { LucianRollingMetric } from './components/lucian/LucianRollingMetric';

export interface PosPanelProps {
  csrfToken: string | null;
}

type Category = { id: string; name: string };
type Shift = {
  shiftId: string;
  openingAmount: number;
  collectedAmount: number;
  expectedAmount: number;
  version: number;
};
type Pending = {
  key: string;
  quoteId: string;
  quoteVersion: number;
  amount: number;
  discount?: number;
  lines: Line[];
  shiftId: string;
  orderId?: string;
  orderCode?: string;
  orderVersion?: number;
};
type ReceiptModalData = {
  orderCode: string;
  createdAt: string;
  cashier: string;
  items: Line[];
  amount: number;
  tendered: number;
  change: number;
  paymentMethod?: string;
};

const money = (n: number) => `${n.toLocaleString('vi-VN')} ₫`;

function getDrinkMonogram(name: string): string {
  const words = name
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'VT';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
}

/** Compute 1-tap VND quick-tender suggestions including exact amount and standard notes. */
function getSmartCashSuggestions(target: number): number[] {
  if (target <= 0) return [100000, 200000, 500000];
  const candidates = new Set<number>([target]);
  const standardBills = [100000, 200000, 500000, 1000000];
  for (const bill of standardBills) {
    if (bill > target && candidates.size < 4) {
      candidates.add(bill);
    }
  }
  if (candidates.size < 4) {
    const nextFiftyK = Math.ceil((target + 1) / 50000) * 50000;
    if (nextFiftyK > target) candidates.add(nextFiftyK);
    const nextHundredK = Math.ceil((target + 1) / 100000) * 100000;
    if (nextHundredK > target && candidates.size < 4) candidates.add(nextHundredK);
  }
  return Array.from(candidates).sort((a, b) => a - b).slice(0, 4);
}

/** Counter checkout uses backend menu, quotes, orders and cash shifts. */
export default function PosPanel({ csrfToken }: PosPanelProps) {
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const [couponCode, setCouponCode] = useState('');
  const [memberPhone, setMemberPhone] = useState('');
  const [showPromoFields, setShowPromoFields] = useState(false);
  const [shift, setShift] = useState<Shift | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  // Shift Management State
  const [shiftModalOpen, setShiftModalOpen] = useState<'open' | 'close' | null>(null);
  const [opening, setOpening] = useState(0);
  const [counted, setCounted] = useState(0);
  const [reason, setReason] = useState('');

  // Payment & Tendered State
  const [tendered, setTendered] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'QR'>('CASH');
  const [busy, setBusy] = useState(false);
  const [quickAddingId, setQuickAddingId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [receipt, setReceipt] = useState('');
  const [receiptModal, setReceiptModal] = useState<ReceiptModalData | null>(null);

  // Customizer Modal State
  const [customizingItem, setCustomizingItem] = useState<MenuItem | null>(null);
  const [editingLineIndex, setEditingLineIndex] = useState<number | null>(null);
  const [editingInitialLine, setEditingInitialLine] = useState<Line | null>(null);

  // Mobile Responsive Tab State ('menu' vs 'cart')
  const [mobileTab, setMobileTab] = useState<'menu' | 'cart'>('menu');

  const searchInputRef = useRef<HTMLInputElement>(null);
  const detailCacheRef = useRef<Record<string, { variants: Variant[]; modifierGroups: ModifierGroup[] }>>({});

  const activeLines = pending?.lines || lines;
  const total = lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
  const totalQuantity = activeLines.reduce((sum, line) => sum + line.quantity, 0);
  const activeTotal = pending?.amount ?? total;
  const smartCashButtons = useMemo(() => getSmartCashSuggestions(activeTotal), [activeTotal]);

  /** Load the server-side shift balance, menu and categories. */
  const refresh = useCallback(async () => {
    const [m, s] = await Promise.all([
      apiRequest<{ items: MenuItem[]; categories: Category[] }>('/api/v1/menu?limit=100'),
      apiRequest<{ items: Shift[] }>('/api/v1/cash-shifts?status=OPEN&limit=100')
    ]);

    if (m.ok && m.data) {
      setMenu(m.data.items || []);
      if (Array.isArray(m.data.categories)) {
        setCategories(m.data.categories);
      }
    } else {
      setMessage(m.error?.message || 'Không tải được thực đơn');
    }

    if (s.ok && s.data) {
      setShift(s.data.items[0] || null);
    } else {
      setMessage(s.error?.message || 'Không tải được ca tiền mặt');
    }
  }, []);

  useEffect(() => {
    void refresh();
    const saved = sessionStorage.getItem('pos_pending');
    if (saved) {
      try {
        setPending(JSON.parse(saved) as Pending);
      } catch {
        sessionStorage.removeItem('pos_pending');
      }
    }
  }, [refresh]);

  /** Keyboard shortcut: '/' to focus search, 'Escape' to clear search. */
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');
      if (e.key === '/' && !isTyping) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape' && document.activeElement === searchInputRef.current) {
        setSearchQuery('');
        searchInputRef.current?.blur();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  /** Persist a prepared order so retrying a lost response uses the same idempotency key. */
  const savePending = (value: Pending | null) => {
    setPending(value);
    if (value) sessionStorage.setItem('pos_pending', JSON.stringify(value));
    else sessionStorage.removeItem('pos_pending');
  };

  const request = async <T,>(url: string, options: Parameters<typeof apiRequest>[1] = {}) => {
    const result = await apiRequest<T>(url, options);
    if (!result.ok || !result.data) throw new Error(result.error?.message || 'Yêu cầu không thành công');
    return result.data;
  };

  /** Filter menu items based on selected category and search keyword */
  const filteredMenu = useMemo(() => {
    return menu.filter(item => {
      const matchCat =
        selectedCategory === 'all'
          ? true
          : selectedCategory === 'available'
            ? item.available
            : (item as { categoryId?: string }).categoryId === selectedCategory;

      const q = searchQuery.toLowerCase().trim();
      const matchSearch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        (item.tasteDescription && item.tasteDescription.toLowerCase().includes(q)) ||
        item.slug.toLowerCase().includes(q);

      return matchCat && matchSearch;
    });
  }, [menu, selectedCategory, searchQuery]);

  /** Append or stack a line item into the current cart. */
  const addOrStackLine = (line: Line) => {
    setLines(curr => {
      const existingIdx = curr.findIndex(
        l =>
          l.variantId === line.variantId &&
          (l.optionSummary || '') === (line.optionSummary || '') &&
          (l.note || '') === (line.note || '')
      );
      if (existingIdx >= 0) {
        return curr.map((l, idx) =>
          idx === existingIdx ? { ...l, quantity: l.quantity + line.quantity } : l
        );
      }
      return [...curr, line];
    });
  };

  /** Open drink customizer modal */
  const handleOpenCustomizer = (item: MenuItem) => {
    if (!item.available || !!pending) return;
    setCustomizingItem(item);
    setEditingLineIndex(null);
    setEditingInitialLine(null);
  };

  /** 1-tap quick add on card click with default variant & backend defaults */
  const handleQuickAdd = async (item: MenuItem) => {
    if (!item.available || !!pending || quickAddingId === item.id) return;

    setQuickAddingId(item.id);
    try {
      let detail = detailCacheRef.current[item.slug];
      if (!detail) {
        const res = await apiRequest<{ variants: Variant[]; modifierGroups: ModifierGroup[] }>(
          `/api/v1/menu/${item.slug}`
        );
        if (res.ok && res.data?.variants?.length) {
          detail = {
            variants: res.data.variants,
            modifierGroups: res.data.modifierGroups || []
          };
          detailCacheRef.current[item.slug] = detail;
        }
      }

      if (!detail || !detail.variants.length) {
        handleOpenCustomizer(item);
        return;
      }

      const defaultVar = detail.variants.find(v => v.available) || detail.variants[0];
      if (!defaultVar) {
        handleOpenCustomizer(item);
        return;
      }

      const defaultOptionIds: string[] = [];
      const optionNames: string[] = [];
      let surcharge = 0;

      for (const grp of detail.modifierGroups) {
        if (grp.minSelections > 0 && grp.options?.length) {
          const chosen =
            grp.options.find(o => o.isDefault && o.available !== false && !o.suspended) ||
            grp.options.find(o => o.available !== false && !o.suspended) ||
            grp.options[0];
          if (chosen) {
            defaultOptionIds.push(chosen.id);
            optionNames.push(chosen.name);
            surcharge += chosen.surcharge || 0;
          }
        }
      }

      addOrStackLine({
        productId: item.id,
        variantId: defaultVar.id,
        name: item.name,
        variant: defaultVar.name,
        price: defaultVar.price + surcharge,
        quantity: 1,
        optionIds: defaultOptionIds,
        optionSummary: optionNames.join(', ') || 'Tiêu chuẩn',
        imageUrl: item.imageUrl
      });
    } finally {
      setQuickAddingId(null);
    }
  };

  /** Open customizer to edit an existing line in current order */
  const handleEditLine = (index: number) => {
    if (!!pending) return;
    const target = lines[index];
    if (!target) return;

    const matchedMenuItem =
      menu.find(m => m.id === target.productId) || {
        id: target.productId,
        slug: target.productId,
        name: target.name,
        fromPrice: target.price,
        available: true,
        imageUrl: target.imageUrl
      };

    setCustomizingItem(matchedMenuItem);
    setEditingLineIndex(index);
    setEditingInitialLine(target);
  };

  /** Callback when Customizer confirms drink selection */
  const handleConfirmCustomizer = (line: Line, editIndex: number | null) => {
    if (editIndex !== null) {
      setLines(curr => curr.map((l, idx) => (idx === editIndex ? line : l)));
    } else {
      addOrStackLine(line);
    }
  };

  /** Update line item quantity */
  const updateQty = (index: number, delta: number) => {
    setLines(current =>
      current
        .map((l, idx) => {
          if (idx === index) {
            const next = l.quantity + delta;
            return next > 0 ? { ...l, quantity: next } : null;
          }
          return l;
        })
        .filter((x): x is Line => x !== null)
    );
  };

  /** Open a shift */
  const openShift = async () => {
    setBusy(true);
    setMessage('');
    try {
      await request('/api/v1/cash-shifts', {
        method: 'POST',
        csrfToken: csrfToken || undefined,
        body: { openingAmount: opening }
      });
      setShiftModalOpen(null);
      await refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Không mở được ca');
    } finally {
      setBusy(false);
    }
  };

  /** Close the current shift */
  const closeShift = async () => {
    if (!shift || pending) return;
    setBusy(true);
    setMessage('');
    try {
      const result = await request<{ varianceAmount: number }>(`/api/v1/cash-shifts/${shift.shiftId}/close`, {
        method: 'POST',
        csrfToken: csrfToken || undefined,
        body: { expectedVersion: shift.version, countedAmount: counted, varianceReason: reason }
      });
      setReceipt(`Đã đóng ca · Chênh lệch ${money(result.varianceAmount)}`);
      setShiftModalOpen(null);
      await refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Không đóng được ca');
    } finally {
      setBusy(false);
    }
  };

  /** Create dedicated cart and quote, then place and collect order */
  const checkout = async (overrideMethod?: 'CASH' | 'QR') => {
    if (!shift || busy) return;
    const activeMethod = overrideMethod ?? paymentMethod;
    if (overrideMethod && overrideMethod !== paymentMethod) {
      setPaymentMethod(overrideMethod);
    }
    setBusy(true);
    setMessage('');

    const currentTotal = pending?.amount ?? total;
    let finalTendered = activeMethod === 'QR' ? currentTotal : tendered || currentTotal;

    try {
      let p = pending;
      if (!p) {
        if (!lines.length) {
          throw new Error('Chọn ít nhất 1 món trước khi thanh toán');
        }

        const cart = await request<{ id: string; version: number }>('/api/v1/cart', {
          headers: { 'X-Cart-Id': generateUUID() }
        });
        let version = cart.version;
        for (const line of lines) {
          const result = await request<{ version: number }>('/api/v1/cart/lines', {
            method: 'POST',
            headers: { 'X-Cart-Id': cart.id },
            body: {
              expectedVersion: version,
              productId: line.productId,
              variantId: line.variantId,
              optionIds: line.optionIds || [],
              quantity: line.quantity,
              note: line.note || null
            }
          });
          version = result.version;
        }

        if (couponCode.trim()) {
          if (!/^0[0-9]{9}$/.test(memberPhone.trim())) {
            setShowPromoFields(true);
            throw new Error('Nhập SĐT hội viên 10 số để áp dụng mã ưu đãi');
          }
          const member = await request<{ version: number }>('/api/v1/cart/member', {
            method: 'POST',
            csrfToken: csrfToken || undefined,
            headers: { 'X-Cart-Id': cart.id },
            body: { expectedVersion: version, phone: memberPhone.trim() }
          });
          version = member.version;
        }

        const quote = await request<{
          id: string;
          version: number;
          totals: { total: number; subtotal: number; discount: number };
        }>('/api/v1/quotes', {
          method: 'POST',
          body: {
            cartId: cart.id,
            cartVersion: version,
            couponCode: couponCode.trim().toUpperCase() || null,
            channel: 'POS',
            fulfillment: { kind: 'PICKUP' }
          }
        });

        if (quote.totals.subtotal !== total) {
          throw new Error('Giá sản phẩm đã cập nhật trên hệ thống, vui lòng làm mới thực đơn');
        }

        p = {
          key: generateUUID(),
          quoteId: quote.id,
          quoteVersion: quote.version,
          amount: quote.totals.total,
          discount: quote.totals.discount,
          lines,
          shiftId: shift.shiftId
        };
        savePending(p);

        if (couponCode.trim() && quote.totals.discount > 0) {
          setReceipt(`Đã áp dụng mã ưu đãi (-${money(quote.totals.discount)}) · Nhấn xác nhận thu tiền để hoàn tất`);
          if (activeMethod === 'CASH' && tendered > 0 && tendered < quote.totals.total) {
            setTendered(quote.totals.total);
          }
          return;
        }
      }

      if (activeMethod === 'QR') finalTendered = p.amount;
      else if (tendered === 0) finalTendered = p.amount;

      if (p.shiftId !== shift.shiftId) {
        throw new Error('Đơn đang chờ thuộc ca khác, cần kiểm tra ca trước khi tiếp tục');
      }

      if (activeMethod === 'CASH' && (finalTendered < p.amount || !Number.isSafeInteger(finalTendered))) {
        throw new Error('Tiền khách đưa chưa đủ');
      }

      if (!p.orderId) {
        const order = await request<{ orderId: string; orderCode: string; version: number }>('/api/v1/orders', {
          method: 'POST',
          csrfToken: csrfToken || undefined,
          idempotencyKey: p.key,
          body: {
            quoteId: p.quoteId,
            quoteVersion: p.quoteVersion,
            channel: 'POS',
            paymentMethod: activeMethod === 'QR' ? 'BANK_TRANSFER' : 'CASH',
            contact: memberPhone.trim()
              ? { name: 'Khách Hội Viên (POS)', phone: memberPhone.trim() }
              : { name: 'Khách Lẻ Quầy (POS)' }
          }
        });
        p = { ...p, orderId: order.orderId, orderCode: order.orderCode, orderVersion: order.version };
        savePending(p);
      }

      const current = await request<{ paymentStatus: string }>(`/api/v1/orders/${p.orderId}`);
      if (current.paymentStatus === 'PAID') {
        setReceipt(`Đơn ${p.orderCode} đã ghi nhận thanh toán`);
        setReceiptModal({
          orderCode: p.orderCode || 'VRT-POS',
          createdAt: new Date().toISOString(),
          cashier: `Ca #${shift.shiftId}`,
          items: p.lines,
          amount: p.amount,
          tendered: finalTendered,
          change: Math.max(0, finalTendered - p.amount),
          paymentMethod: activeMethod === 'QR' ? 'Chuyển khoản QR' : 'Tiền mặt'
        });
        savePending(null);
        setLines([]);
        setCouponCode('');
        setMemberPhone('');
        setShowPromoFields(false);
        setTendered(0);
        await refresh();
        return;
      }

      const payment = await request<{ changeAmount: number }>(`/api/v1/orders/${p.orderId}/cash-collections`, {
        method: 'POST',
        csrfToken: csrfToken || undefined,
        body: {
          method: activeMethod === 'QR' ? 'BANK_TRANSFER' : 'CASH',
          shiftId: p.shiftId,
          expectedOrderVersion: p.orderVersion,
          tenderedAmount: finalTendered
        }
      });

      setReceipt(`Đơn ${p.orderCode} · Thu ${money(p.amount)} · Thối ${money(payment.changeAmount)}`);
      setReceiptModal({
        orderCode: p.orderCode || 'VRT-POS',
        createdAt: new Date().toISOString(),
        cashier: `Ca #${shift.shiftId}`,
        items: p.lines,
        amount: p.amount,
        tendered: finalTendered,
        change: payment.changeAmount,
        paymentMethod: activeMethod === 'QR' ? 'Chuyển khoản QR' : 'Tiền mặt'
      });
      savePending(null);
      setLines([]);
      setCouponCode('');
      setMemberPhone('');
      setShowPromoFields(false);
      setTendered(0);
      await refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Không thể hoàn tất đơn');
    } finally {
      setBusy(false);
    }
  };

  const shiftLabel = shift ? `Ca #${shift.shiftId.replace(/^shift_/, '')}` : 'Chưa mở ca';

  return (
    <div
      className={`w-full max-w-full min-w-0 overflow-x-hidden space-y-4 text-swiss-dark ${
        totalQuantity > 0 && mobileTab === 'menu' ? 'pb-24 lg:pb-0' : ''
      }`}
    >
      {/* 1. Compact Shift Bar */}
      <div className="bg-swiss-surface rounded-2xl px-4 py-3 border border-swiss-border flex flex-wrap items-center justify-between gap-3 w-full min-w-0">
        <div className="flex items-center gap-3 min-w-0">
          <span
            aria-hidden="true"
            className={`w-2 h-2 rounded-full flex-shrink-0 ${
              shift ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
            }`}
          />
          <div className="flex items-center gap-2.5 flex-wrap min-w-0 text-xs">
            <span className="px-2.5 py-1 rounded-lg bg-swiss-canvas border border-swiss-border font-medium text-swiss-dark truncate">
              {shiftLabel}
            </span>
            {shift ? (
              <span className="text-swiss-secondary tabular-nums">
                Đầu ca <span className="font-medium text-swiss-dark">{money(shift.openingAmount)}</span> · Két dự kiến{' '}
                <span className="font-semibold text-swiss-pine">{money(shift.expectedAmount)}</span>
              </span>
            ) : (
              <span className="text-amber-700 font-medium">Mở ca để bắt đầu thu tiền</span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          {shift ? (
            <button
              type="button"
              disabled={busy || !!pending}
              onClick={() => {
                setCounted(shift.expectedAmount);
                setReason('');
                setShiftModalOpen('close');
              }}
              className="px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-medium transition-colors duration-150 disabled:opacity-40"
            >
              Đóng ca
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setOpening(0);
                setShiftModalOpen('open');
              }}
              className="px-4 py-2 rounded-xl bg-swiss-dark hover:bg-swiss-pine text-white dark:bg-[#EFE9DE] dark:text-[#161513] dark:hover:bg-[#D99B52] text-xs font-medium transition-colors duration-150"
            >
              Mở ca
            </button>
          )}
          <button
            type="button"
            onClick={() => void refresh()}
            aria-label="Tải lại thực đơn và ca"
            title="Làm mới"
            className="w-10 h-10 rounded-xl border border-swiss-border bg-swiss-surface text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-canvas flex items-center justify-center transition-colors duration-150"
          >
            <RotateCcw className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>
      </div>

      {/* Inline Feedback Banners */}
      {message && (
        <div
          role="alert"
          className="px-4 py-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 flex-shrink-0" strokeWidth={1.5} />
            <span className="truncate font-medium">{message}</span>
          </div>
          <button
            type="button"
            onClick={() => setMessage('')}
            aria-label="Đóng thông báo lỗi"
            className="!min-h-0 w-7 h-7 hover:bg-rose-100 rounded-lg flex items-center justify-center flex-shrink-0 transition-colors duration-150"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>
      )}
      {receipt && (
        <div
          role="status"
          className="px-4 py-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Check className="w-4 h-4 flex-shrink-0" strokeWidth={1.5} />
            <span className="truncate font-medium">{receipt}</span>
          </div>
          <button
            type="button"
            onClick={() => setReceipt('')}
            aria-label="Đóng thông báo"
            className="!min-h-0 w-7 h-7 hover:bg-emerald-100 rounded-lg flex items-center justify-center flex-shrink-0 transition-colors duration-150"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>
      )}

      {/* Mobile Tab Switcher */}
      <div className="lg:hidden sticky top-2 z-20">
        <LucianSlidingTabs
          ariaLabel="Chuyển giữa thực đơn và đơn hàng"
          value={mobileTab}
          onChange={setMobileTab}
          tabs={[
            { id: 'menu', label: `Thực đơn (${menu.length})` },
            { id: 'cart', label: totalQuantity > 0 ? `Đơn hàng (${totalQuantity})` : 'Đơn hàng' }
          ]}
        />
      </div>

      {/* Main Workspace: 2-Column Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start w-full min-w-0">
        {/* Left Column: Search + Categories + 1-Tap Product Grid */}
        <div className={`lg:col-span-7 xl:col-span-8 space-y-4 min-w-0 ${mobileTab === 'cart' ? 'hidden lg:block' : 'block'}`}>
          <div className="bg-swiss-surface rounded-2xl p-4 border border-swiss-border space-y-3">
            <div className="relative w-full">
              <Search
                className="w-4 h-4 text-swiss-secondary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                strokeWidth={1.5}
              />
              <input
                ref={searchInputRef}
                type="text"
                placeholder="Tìm tên món hoặc hương vị"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full h-10 bg-swiss-canvas border border-swiss-border rounded-xl pl-9 pr-16 text-sm text-swiss-dark placeholder:text-swiss-secondary focus:outline-none focus:border-swiss-pine transition-colors duration-150"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Xóa tìm kiếm"
                  className="!min-h-0 w-7 h-7 rounded-lg absolute right-2 top-1/2 -translate-y-1/2 flex items-center justify-center text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand transition-colors duration-150"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              ) : (
                <kbd className="hidden sm:inline-flex items-center justify-center h-6 px-2 rounded-md bg-swiss-surface border border-swiss-border text-xs font-mono text-swiss-secondary absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
                  /
                </kbd>
              )}
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-0.5 scrollbar-none">
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className={`px-3.5 py-2 rounded-xl text-xs font-medium whitespace-nowrap transition-colors duration-150 flex-shrink-0 ${
                  selectedCategory === 'all'
                    ? 'bg-swiss-dark text-white dark:bg-[#EFE9DE] dark:text-[#161513]'
                    : 'bg-swiss-canvas text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand'
                }`}
              >
                Tất cả ({menu.length})
              </button>
              {categories.map(cat => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-medium whitespace-nowrap transition-colors duration-150 flex-shrink-0 ${
                    selectedCategory === cat.id
                      ? 'bg-swiss-dark text-white dark:bg-[#EFE9DE] dark:text-[#161513]'
                      : 'bg-swiss-canvas text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>

          {/* Visual-First 1-Tap Quick-Add Catalog Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {filteredMenu.map(item => {
              const canInteract = item.available && !pending;
              const isAdding = quickAddingId === item.id;
              const hasPhoto = Boolean(item.imageUrl) && !brokenImages[item.id];

              return (
                <div
                  key={item.id}
                  className={`rounded-2xl border bg-swiss-surface flex flex-col justify-between relative overflow-hidden transition-colors duration-150 ${
                    canInteract
                      ? 'border-swiss-border hover:border-swiss-pine'
                      : 'border-swiss-border opacity-55 bg-swiss-canvas'
                  }`}
                >
                  {/* Top-Right Corner Customizer Button (opens PosCustomizerModal) */}
                  {canInteract && (
                    <button
                      type="button"
                      onClick={() => handleOpenCustomizer(item)}
                      aria-label={`Tùy chỉnh ${item.name}`}
                      title="Tùy chỉnh size, đường, đá, topping"
                      className="!min-h-0 h-8 px-2.5 rounded-lg bg-white/95 dark:bg-[#1C1A18]/95 border border-swiss-border hover:bg-swiss-sand text-xs font-medium text-swiss-dark inline-flex items-center gap-1.5 absolute top-4 right-4 z-10 transition-colors duration-150"
                    >
                      <SlidersHorizontal className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                      <span>+ Tùy chỉnh</span>
                    </button>
                  )}

                  {/* 1-Tap Quick-Add Card Area */}
                  <button
                    type="button"
                    disabled={!canInteract || isAdding}
                    onClick={() => void handleQuickAdd(item)}
                    aria-label={`Thêm nhanh ${item.name}`}
                    className="text-left flex-1 flex flex-col justify-between p-3 gap-3 w-full min-w-0 transition-[background-color,transform] duration-150 active:scale-[0.98] disabled:cursor-not-allowed"
                  >
                    <div className="w-full space-y-2.5">
                      <div className="aspect-[16/10] w-full rounded-xl bg-swiss-sand overflow-hidden relative flex items-center justify-center border border-swiss-border">
                        {hasPhoto ? (
                          <img
                            src={item.imageUrl!}
                            alt={item.name}
                            onError={() => setBrokenImages(prev => ({ ...prev, [item.id]: true }))}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="font-brand text-xl font-medium text-swiss-secondary select-none">
                            {getDrinkMonogram(item.name)}
                          </span>
                        )}

                        {isAdding && (
                          <span className="inset-0 absolute bg-white/70 dark:bg-[#161513]/70 flex items-center justify-center">
                            <span className="w-4 h-4 border-2 border-swiss-pine border-t-transparent rounded-full animate-spin" />
                          </span>
                        )}
                      </div>

                      <div className="space-y-1 min-w-0">
                        <h3 className="text-sm font-medium text-swiss-dark line-clamp-2 leading-snug">
                          {item.name}
                        </h3>
                        {item.tasteDescription && (
                          <p className="text-xs text-swiss-secondary line-clamp-1">
                            {item.tasteDescription}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="w-full pt-2 border-t border-swiss-border flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-swiss-pine tabular-nums">
                        {money(item.fromPrice)}
                      </span>
                      {!item.available ? (
                        <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 text-xs font-medium">
                          Hết món
                        </span>
                      ) : (
                        <span className="text-xs text-swiss-secondary inline-flex items-center gap-1">
                          <Plus className="w-4 h-4" strokeWidth={1.5} />
                          <span className="hidden sm:inline">Thêm nhanh</span>
                        </span>
                      )}
                    </div>
                  </button>
                </div>
              );
            })}

            {filteredMenu.length === 0 && (
              <div className="col-span-full py-12 text-center bg-swiss-surface rounded-2xl border border-swiss-border space-y-2">
                <Coffee className="w-6 h-6 text-swiss-secondary mx-auto" strokeWidth={1.5} />
                <p className="text-sm font-medium text-swiss-dark">Không tìm thấy món phù hợp</p>
                <p className="text-xs text-swiss-secondary">Thử từ khóa khác hoặc chọn Tất cả</p>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Sticky Order Ticket & Checkout */}
        <div
          className={`lg:col-span-5 xl:col-span-4 p-4 sm:p-5 border border-swiss-border rounded-2xl bg-swiss-surface space-y-4 sticky top-4 min-w-0 ${
            mobileTab === 'menu' ? 'hidden lg:block' : 'block'
          }`}
        >
          {/* Ticket Header */}
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-swiss-border">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setMobileTab('menu')}
                className="lg:hidden !min-h-0 w-9 h-9 rounded-xl border border-swiss-border text-swiss-dark hover:bg-swiss-canvas flex items-center justify-center flex-shrink-0"
                aria-label="Quay lại thực đơn"
              >
                <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />
              </button>
              <div className="min-w-0">
                <h2 className="font-brand text-lg font-medium text-swiss-dark flex items-center gap-2">
                  <span>Đơn tại quầy</span>
                  {totalQuantity > 0 && (
                    <span className="text-xs font-mono text-swiss-secondary tabular-nums">
                      ({totalQuantity} ly)
                    </span>
                  )}
                </h2>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (!shift) {
                    setOpening(0);
                    setShiftModalOpen('open');
                  } else if (!busy && !pending) {
                    setCounted(shift.expectedAmount);
                    setReason('');
                    setShiftModalOpen('close');
                  }
                }}
                className="!min-h-0 h-8 px-2.5 rounded-lg bg-swiss-canvas border border-swiss-border text-xs text-swiss-dark inline-flex items-center gap-1.5 hover:bg-swiss-sand transition-colors duration-150"
              >
                <span
                  aria-hidden="true"
                  className={`w-2 h-2 rounded-full ${
                    shift ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                  }`}
                />
                <span>{shift ? 'Ca mở' : 'Mở ca'}</span>
              </button>

              {pending && !pending.orderId ? (
                <button
                  type="button"
                  onClick={() => {
                    savePending(null);
                    setReceipt('');
                  }}
                  className="!min-h-0 h-8 px-2 rounded-lg text-xs text-rose-700 hover:bg-rose-50 font-medium inline-flex items-center gap-1 transition-colors duration-150"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                  <span>Hủy giá</span>
                </button>
              ) : (
                lines.length > 0 &&
                !pending && (
                  <button
                    type="button"
                    onClick={() => setLines([])}
                    aria-label="Xóa toàn bộ đơn"
                    className="!min-h-0 h-8 px-2 rounded-lg text-xs text-rose-700 hover:bg-rose-50 font-medium inline-flex items-center gap-1 transition-colors duration-150"
                  >
                    <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                    <span>Xóa</span>
                  </button>
                )
              )}
            </div>
          </div>

          {/* Line items list */}
          <div className="space-y-3 max-h-[260px] overflow-y-auto pr-1 divide-y divide-swiss-border">
            {(pending?.lines || lines).map((l, idx) => (
              <div key={`${l.variantId}-${idx}`} className="pt-3 first:pt-0 flex justify-between items-start gap-2.5">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-sm font-medium text-swiss-dark truncate">{l.name}</span>
                    <span className="px-1.5 py-0.5 rounded-md bg-swiss-canvas text-xs text-swiss-secondary border border-swiss-border flex-shrink-0">
                      {l.variant}
                    </span>
                  </div>
                  {l.optionSummary && (
                    <p className="text-xs text-swiss-secondary line-clamp-1">{l.optionSummary}</p>
                  )}
                  {l.note && (
                    <p className="text-xs text-amber-800 bg-amber-50 rounded-md px-2 py-0.5 inline-block">
                      {l.note}
                    </p>
                  )}
                  <p className="text-xs font-semibold text-swiss-pine tabular-nums">
                    {money(l.price * l.quantity)}
                  </p>
                </div>

                {!pending ? (
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <button
                      type="button"
                      aria-label={`Tùy chỉnh ${l.name}`}
                      onClick={() => handleEditLine(idx)}
                      className="!min-h-0 w-8 h-8 rounded-lg bg-swiss-canvas hover:bg-swiss-sand text-swiss-secondary hover:text-swiss-dark flex items-center justify-center transition-colors duration-150"
                    >
                      <Edit3 className="w-4 h-4" strokeWidth={1.5} />
                    </button>
                    <div className="flex items-center border border-swiss-border rounded-lg bg-swiss-canvas">
                      <button
                        type="button"
                        aria-label="Giảm số lượng"
                        onClick={() => updateQty(idx, -1)}
                        className="!min-h-0 w-7 h-8 hover:bg-swiss-surface rounded-l-lg flex items-center justify-center text-swiss-dark transition-colors duration-150"
                      >
                        <Minus className="w-4 h-4" strokeWidth={1.5} />
                      </button>
                      <span className="w-6 text-center text-xs font-medium tabular-nums">{l.quantity}</span>
                      <button
                        type="button"
                        aria-label="Tăng số lượng"
                        onClick={() => updateQty(idx, 1)}
                        className="!min-h-0 w-7 h-8 hover:bg-swiss-surface rounded-r-lg flex items-center justify-center text-swiss-dark transition-colors duration-150"
                      >
                        <Plus className="w-4 h-4" strokeWidth={1.5} />
                      </button>
                    </div>
                    <button
                      type="button"
                      aria-label={`Bỏ ${l.name}`}
                      onClick={() => setLines(curr => curr.filter((_, i) => i !== idx))}
                      className="!min-h-0 w-8 h-8 rounded-lg text-rose-600 hover:bg-rose-50 flex items-center justify-center transition-colors duration-150"
                    >
                      <X className="w-4 h-4" strokeWidth={1.5} />
                    </button>
                  </div>
                ) : (
                  <span className="text-xs font-medium bg-swiss-canvas px-2.5 py-1 rounded-lg tabular-nums">
                    x{l.quantity}
                  </span>
                )}
              </div>
            ))}

            {(pending?.lines || lines).length === 0 && (
              <div className="py-8 text-center text-swiss-secondary space-y-1.5">
                <Coffee className="w-5 h-5 mx-auto text-swiss-secondary" strokeWidth={1.5} />
                <p className="text-sm font-medium text-swiss-dark">Chưa có món trong đơn</p>
                <p className="text-xs text-swiss-secondary">Chạm vào món để thêm nhanh hoặc mở Tùy chỉnh</p>
              </div>
            )}
          </div>

          {/* Collapsible Member & Coupon */}
          <div className="pt-3 border-t border-swiss-border">
            <button
              type="button"
              onClick={() => setShowPromoFields(v => !v)}
              className="!min-h-0 w-full flex items-center justify-between text-xs font-medium text-swiss-secondary hover:text-swiss-dark py-1.5 transition-colors duration-150"
            >
              <span className="flex items-center gap-2">
                <Tag className="w-4 h-4" strokeWidth={1.5} />
                <span>
                  Hội viên và mã ưu đãi
                  {(memberPhone || couponCode) && (
                    <span className="ml-1.5 text-swiss-pine font-semibold">
                      ({couponCode || memberPhone})
                    </span>
                  )}
                </span>
              </span>
              <ChevronDown
                className={`w-4 h-4 transition-transform duration-150 ${showPromoFields ? 'rotate-180' : ''}`}
                strokeWidth={1.5}
              />
            </button>

            {showPromoFields && (
              <div className="grid grid-cols-2 gap-2 pt-2">
                <input
                  type="tel"
                  value={memberPhone}
                  disabled={!!pending || busy}
                  onChange={e => setMemberPhone(e.target.value)}
                  placeholder="SĐT hội viên"
                  className="w-full h-10 rounded-xl border border-swiss-border px-3 text-xs bg-swiss-canvas focus:outline-none focus:border-swiss-pine"
                />
                <input
                  type="text"
                  value={couponCode}
                  disabled={!!pending || busy}
                  onChange={e => setCouponCode(e.target.value.toUpperCase())}
                  placeholder="Mã ưu đãi"
                  className="w-full h-10 rounded-xl border border-swiss-border px-3 text-xs font-mono bg-swiss-canvas focus:outline-none focus:border-swiss-pine"
                />
              </div>
            )}
          </div>

          {/* Rolling Total Display */}
          <LucianRollingMetric
            title={pending?.discount ? `Tổng thanh toán · Giảm ${money(pending.discount)}` : 'Tổng thanh toán'}
            valueText={money(activeTotal)}
            badgeText={totalQuantity > 0 ? `${totalQuantity} ly` : undefined}
            badgeTone="up"
            subtitle={
              paymentMethod === 'CASH' && tendered > activeTotal
                ? `Khách đưa ${money(tendered)} · Thối ${money(tendered - activeTotal)}`
                : shift
                  ? `${shiftLabel} · ${paymentMethod === 'QR' ? 'Chuyển khoản QR' : 'Tiền mặt'}`
                  : 'Mở ca để bắt đầu thu tiền'
            }
            statusTone={shift ? 'live' : 'paused'}
          />

          {/* Payment Method & 1-Tap Quick-Tender Chips */}
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPaymentMethod('CASH')}
                className={`h-10 px-3 rounded-xl border text-xs font-medium flex items-center justify-center gap-2 transition-colors duration-150 ${
                  paymentMethod === 'CASH'
                    ? 'bg-swiss-dark text-white border-swiss-dark dark:bg-[#EFE9DE] dark:text-[#161513] dark:border-[#EFE9DE]'
                    : 'bg-swiss-surface border-swiss-border text-swiss-dark hover:bg-swiss-canvas'
                }`}
              >
                <DollarSign className="w-4 h-4" strokeWidth={1.5} />
                <span>Tiền mặt</span>
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod('QR')}
                className={`h-10 px-3 rounded-xl border text-xs font-medium flex items-center justify-center gap-2 transition-colors duration-150 ${
                  paymentMethod === 'QR'
                    ? 'bg-swiss-dark text-white border-swiss-dark dark:bg-[#EFE9DE] dark:text-[#161513] dark:border-[#EFE9DE]'
                    : 'bg-swiss-surface border-swiss-border text-swiss-dark hover:bg-swiss-canvas'
                }`}
              >
                <QrCode className="w-4 h-4" strokeWidth={1.5} />
                <span>Chuyển khoản QR</span>
              </button>
            </div>

            {paymentMethod === 'CASH' && activeTotal > 0 && (
              <div className="space-y-2">
                <div className="grid grid-cols-4 gap-1.5">
                  {smartCashButtons.map(amt => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setTendered(amt)}
                      className={`!min-h-0 h-9 px-1.5 rounded-lg border text-xs font-medium tabular-nums transition-colors duration-150 ${
                        tendered === amt
                          ? 'bg-swiss-pine text-white border-swiss-pine dark:bg-[#D99B52] dark:text-[#161513] dark:border-[#D99B52]'
                          : 'border-swiss-border bg-swiss-canvas hover:bg-swiss-sand text-swiss-dark'
                      }`}
                    >
                      {amt === activeTotal ? 'Vừa đủ' : amt >= 1000000 ? `${amt / 1000000}M` : `${amt / 1000}K`}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="0"
                    placeholder={`Khách đưa (${money(activeTotal)})`}
                    value={tendered || ''}
                    onChange={e => setTendered(Number(e.target.value))}
                    className="flex-1 h-10 border border-swiss-border px-3 rounded-xl text-xs font-medium text-swiss-dark tabular-nums focus:outline-none focus:border-swiss-pine bg-swiss-surface"
                  />
                  {tendered > activeTotal && (
                    <span className="h-10 px-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium tabular-nums inline-flex items-center whitespace-nowrap">
                      Thối {money(tendered - activeTotal)}
                    </span>
                  )}
                </div>

                {tendered > 0 && tendered < activeTotal && (
                  <p className="text-xs text-rose-700 font-medium tabular-nums">
                    Còn thiếu {money(activeTotal - tendered)}
                  </p>
                )}
              </div>
            )}

            {paymentMethod === 'QR' && activeTotal > 0 && (
              <div className="px-3.5 py-2.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-2.5 text-xs text-emerald-900">
                <QrCode className="w-4 h-4 text-emerald-700 flex-shrink-0" strokeWidth={1.5} />
                <span className="font-medium">
                  VietQR đúng số tiền <span className="font-semibold tabular-nums">{money(activeTotal)}</span>
                </span>
              </div>
            )}
          </div>

          {/* Checkout CTA */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              disabled={busy || !shift || (!pending && !lines.length)}
              onClick={() => void checkout('CASH')}
              className={`h-11 px-4 rounded-xl text-sm font-medium disabled:opacity-40 transition-[background-color,transform] duration-150 active:scale-[0.98] flex items-center justify-center gap-2 ${
                paymentMethod === 'CASH'
                  ? 'bg-swiss-dark hover:bg-swiss-pine text-white dark:bg-[#EFE9DE] dark:text-[#161513] dark:hover:bg-[#D99B52]'
                  : 'border border-swiss-border bg-swiss-surface hover:bg-swiss-canvas text-swiss-dark'
              }`}
            >
              <DollarSign className="w-4 h-4" strokeWidth={1.5} />
              <span>
                {busy && paymentMethod === 'CASH'
                  ? 'Đang xử lý'
                  : pending
                    ? `Thu tiền mặt`
                    : 'Thu tiền mặt'}
              </span>
            </button>
            <button
              type="button"
              disabled={busy || !shift || (!pending && !lines.length)}
              onClick={() => void checkout('QR')}
              className={`h-11 px-4 rounded-xl text-sm font-medium disabled:opacity-40 transition-[background-color,transform] duration-150 active:scale-[0.98] flex items-center justify-center gap-2 ${
                paymentMethod === 'QR'
                  ? 'bg-swiss-pine hover:bg-swiss-pine-dark text-white dark:bg-[#D99B52] dark:text-[#161513] dark:hover:opacity-90'
                  : 'border border-swiss-border bg-swiss-surface hover:bg-swiss-canvas text-swiss-dark'
              }`}
            >
              <QrCode className="w-4 h-4" strokeWidth={1.5} />
              <span>{busy && paymentMethod === 'QR' ? 'Đang xử lý' : 'Thu QR Bank'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* POS Thermal Receipt Modal */}
      {receiptModal && (
        <ModalPortal onClose={() => setReceiptModal(null)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Hóa đơn ${receiptModal.orderCode}`}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-[2px]"
          >
            <div className="bg-swiss-surface rounded-2xl p-6 max-w-sm w-full border border-swiss-border shadow-[0_16px_40px_rgba(26,20,16,0.16)] space-y-4 text-xs text-swiss-dark animate-scale-up">
              <div className="text-center space-y-1 pb-4 border-b border-dashed border-swiss-border">
                <h3 className="font-brand text-2xl font-medium text-swiss-dark">VÉRITÉ</h3>
                <p className="text-xs text-swiss-secondary">Haute Théologie · Pasteur Q1</p>
                <div className="pt-2 space-y-1">
                  <span className="px-2.5 py-0.5 rounded-md bg-swiss-sand text-swiss-dark border border-swiss-border font-medium text-xs inline-block">
                    Hóa đơn bán hàng
                  </span>
                  <p className="font-mono font-medium text-sm text-swiss-dark tabular-nums">
                    #{receiptModal.orderCode}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5 text-xs text-swiss-secondary pb-3 border-b border-dashed border-swiss-border">
                <div className="flex justify-between">
                  <span>Thời gian</span>
                  <span className="font-mono text-swiss-dark tabular-nums">
                    {new Date(receiptModal.createdAt).toLocaleTimeString('vi-VN')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Thu ngân</span>
                  <span className="font-medium text-swiss-dark">{receiptModal.cashier}</span>
                </div>
                <div className="flex justify-between">
                  <span>Hình thức</span>
                  <span className="font-medium text-swiss-dark">{receiptModal.paymentMethod || 'Tiền mặt'}</span>
                </div>
              </div>

              <div className="space-y-2.5 py-1 border-b border-dashed border-swiss-border">
                {receiptModal.items.map((it, idx) => (
                  <div key={idx} className="flex justify-between items-start gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium text-swiss-dark">
                        {it.quantity}x {it.name}
                      </p>
                      <p className="text-xs text-swiss-secondary">
                        {it.variant}
                        {it.optionSummary ? ` · ${it.optionSummary}` : ''}
                      </p>
                      {it.note && <p className="text-xs text-amber-800">{it.note}</p>}
                    </div>
                    <span className="font-medium text-swiss-dark tabular-nums flex-shrink-0">
                      {money(it.price * it.quantity)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="space-y-1.5 pt-1 text-xs">
                <div className="flex justify-between font-semibold text-sm text-swiss-dark">
                  <span>Tổng tiền</span>
                  <span className="text-base text-swiss-pine tabular-nums">{money(receiptModal.amount)}</span>
                </div>
                <div className="flex justify-between text-swiss-secondary">
                  <span>Khách đưa</span>
                  <span className="tabular-nums">{money(receiptModal.tendered)}</span>
                </div>
                <div className="flex justify-between text-emerald-700 font-medium">
                  <span>Tiền thối lại</span>
                  <span className="tabular-nums">{money(receiptModal.change)}</span>
                </div>
              </div>

              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex-1 h-10 bg-swiss-dark hover:bg-swiss-pine text-white dark:bg-[#EFE9DE] dark:text-[#161513] dark:hover:bg-[#D99B52] rounded-xl text-xs font-medium inline-flex items-center justify-center gap-2 transition-colors duration-150"
                >
                  <Printer className="w-4 h-4" strokeWidth={1.5} />
                  <span>In hóa đơn 80mm</span>
                </button>
                <button
                  type="button"
                  onClick={() => setReceiptModal(null)}
                  className="h-10 px-4 border border-swiss-border rounded-xl text-xs font-medium hover:bg-swiss-canvas transition-colors duration-150"
                >
                  Đơn mới
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Drink Customizer Modal */}
      <PosCustomizerModal
        isOpen={!!customizingItem}
        item={customizingItem}
        editingLineIndex={editingLineIndex}
        initialLine={editingInitialLine}
        onClose={() => {
          setCustomizingItem(null);
          setEditingLineIndex(null);
          setEditingInitialLine(null);
        }}
        onConfirm={handleConfirmCustomizer}
      />

      {/* Open/Close Shift Modal */}
      {shiftModalOpen && (
        <ModalPortal onClose={() => setShiftModalOpen(null)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={shiftModalOpen === 'open' ? 'Mở ca bán hàng mới' : 'Đóng ca thu ngân'}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-[2px]"
          >
            <div className="bg-swiss-surface rounded-2xl p-6 max-w-md w-full border border-swiss-border shadow-[0_16px_40px_rgba(26,20,16,0.16)] space-y-5 text-swiss-dark animate-scale-up">
              <div className="flex items-center justify-between pb-3 border-b border-swiss-border">
                <h3 className="font-brand text-xl font-medium text-swiss-dark">
                  {shiftModalOpen === 'open' ? 'Mở ca bán hàng mới' : `Đóng ca thu ngân #${shift?.shiftId}`}
                </h3>
                <button
                  type="button"
                  onClick={() => setShiftModalOpen(null)}
                  aria-label="Đóng cửa sổ"
                  className="!min-h-0 w-8 h-8 rounded-lg text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand flex items-center justify-center transition-colors duration-150"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>

              {shiftModalOpen === 'open' ? (
                <div className="space-y-4">
                  <p className="text-xs text-swiss-secondary leading-relaxed">
                    Nhập số tiền mặt có sẵn trong két đầu ngày trước khi bắt đầu nhận đơn.
                  </p>
                  <div className="space-y-1.5">
                    <label htmlFor="pos-shift-opening" className="text-xs font-medium text-swiss-dark block">
                      Tiền đầu ca (VNĐ)
                    </label>
                    <input
                      id="pos-shift-opening"
                      type="number"
                      min="0"
                      value={opening}
                      onChange={e => setOpening(Number(e.target.value))}
                      className="w-full h-11 border border-swiss-border px-3.5 rounded-xl font-medium text-sm text-swiss-dark tabular-nums focus:outline-none focus:border-swiss-pine bg-swiss-canvas"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void openShift()}
                    className="w-full h-11 rounded-xl bg-swiss-dark hover:bg-swiss-pine text-white dark:bg-[#EFE9DE] dark:text-[#161513] dark:hover:bg-[#D99B52] text-sm font-medium transition-colors duration-150 disabled:opacity-40"
                  >
                    {busy ? 'Đang mở ca' : 'Xác nhận mở ca'}
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="p-3.5 bg-swiss-canvas rounded-xl border border-swiss-border space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-swiss-secondary">Số dư két dự kiến</span>
                      <span className="font-medium text-swiss-dark tabular-nums">
                        {shift ? money(shift.expectedAmount) : '0 ₫'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-swiss-secondary">Đã thu trong ca</span>
                      <span className="font-medium text-emerald-700 tabular-nums">
                        {shift ? money(shift.collectedAmount) : '0 ₫'}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="pos-shift-counted" className="text-xs font-medium text-swiss-dark block">
                      Tiền thực tế kiểm đếm (VNĐ)
                    </label>
                    <input
                      id="pos-shift-counted"
                      type="number"
                      min="0"
                      value={counted}
                      onChange={e => setCounted(Number(e.target.value))}
                      className="w-full h-11 border border-swiss-border px-3.5 rounded-xl font-medium text-sm text-swiss-dark tabular-nums focus:outline-none focus:border-swiss-pine bg-swiss-canvas"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="pos-shift-reason" className="text-xs font-medium text-swiss-dark block">
                      Lý do chênh lệch (nếu có)
                    </label>
                    <input
                      id="pos-shift-reason"
                      type="text"
                      placeholder="Trả tiền thối, bù lẻ"
                      value={reason}
                      onChange={e => setReason(e.target.value)}
                      className="w-full h-11 border border-swiss-border px-3.5 rounded-xl text-xs text-swiss-dark focus:outline-none focus:border-swiss-pine bg-swiss-canvas"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={busy || !!pending}
                    onClick={() => void closeShift()}
                    className="w-full h-11 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-sm font-medium transition-colors duration-150 disabled:opacity-40"
                  >
                    {busy ? 'Đang đóng ca' : 'Xác nhận đóng ca và chốt két'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Mobile Floating Bottom Cart Bar */}
      {totalQuantity > 0 && mobileTab === 'menu' && (
        <div className="lg:hidden fixed bottom-4 left-4 right-4 z-40">
          <button
            type="button"
            onClick={() => setMobileTab('cart')}
            className="w-full bg-swiss-dark hover:bg-swiss-pine text-white dark:bg-[#EFE9DE] dark:text-[#161513] p-3.5 rounded-2xl shadow-[0_12px_28px_rgba(26,20,16,0.22)] flex items-center justify-between border border-swiss-border active:scale-[0.98] transition-[background-color,transform] duration-150"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-white/15 dark:bg-black/10 flex items-center justify-center relative">
                <Receipt className="w-4 h-4" strokeWidth={1.5} />
                <span className="absolute -top-1.5 -right-1.5 bg-emerald-600 text-white text-xs w-5 h-5 rounded-full flex items-center justify-center font-medium tabular-nums">
                  {totalQuantity}
                </span>
              </div>
              <div className="text-left">
                <p className="text-xs opacity-80">Đơn tại quầy ({totalQuantity} ly)</p>
                <p className="text-sm font-semibold tabular-nums">{money(activeTotal)}</p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 bg-white/15 dark:bg-black/10 px-3 py-1.5 rounded-xl text-xs font-medium">
              <span>Thu tiền</span>
              <ChevronUp className="w-4 h-4" strokeWidth={1.5} />
            </div>
          </button>
        </div>
      )}
    </div>
  );
}
