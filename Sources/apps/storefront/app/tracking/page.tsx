'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Search,
  Clock,
  Coffee,
  ShieldAlert,
  Star,
  MessageSquarePlus,
  XCircle,
  X,
  Check,
  ArrowUpRight,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';

const RECENT_ORDERS_STORAGE_KEY = 'cungtea_recent_orders_v1';

interface RecentOrderChip {
  code: string;
  orderId: string;
  savedAt: string;
}

function saveRecentOrder(code: string, orderId: string) {
  if (typeof window === 'undefined') return;
  try {
    const raw = localStorage.getItem(RECENT_ORDERS_STORAGE_KEY);
    const existing: RecentOrderChip[] = raw ? JSON.parse(raw) : [];
    const next: RecentOrderChip[] = [
      { code, orderId, savedAt: new Date().toISOString() },
      ...existing.filter(item => item.code !== code && item.orderId !== orderId),
    ].slice(0, 5);
    localStorage.setItem(RECENT_ORDERS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
}

function readRecentOrders(): RecentOrderChip[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(RECENT_ORDERS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function OrderTrackingContent() {
  const searchParams = useSearchParams();
  const initialCode = searchParams?.get('code') || '';
  const initialPhone = searchParams?.get('phone') || '';

  const [orderCode, setOrderCode] = useState(initialCode);
  const [phoneNumber, setPhoneNumber] = useState(initialPhone);
  const [hasSearched, setHasSearched] = useState(false);
  const [orderData, setOrderData] = useState<any | null>(null);
  const [recentOrders, setRecentOrders] = useState<RecentOrderChip[]>([]);

  const [isLoadingOrder, setIsLoadingOrder] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const [isFeedbackModalOpen, setIsFeedbackModalOpen] = useState(false);
  const [feedbackRating, setFeedbackRating] = useState(5);
  const [feedbackComment, setFeedbackComment] = useState('');
  const [isFeedbackSubmitted, setIsFeedbackSubmitted] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('Khách đổi ý muốn hủy đơn');
  const [isOrderCancelled, setIsOrderCancelled] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  useEffect(() => {
    setRecentOrders(readRecentOrders());
  }, []);

  const lookupOrderByCode = useCallback(
    async (rawCode: string) => {
      const cleanId = rawCode.trim();
      if (!cleanId) return;

      setHasSearched(true);
      setIsLoadingOrder(true);
      setLookupError(null);

      try {
        const candidates = [cleanId];
        if (/^T[0-9a-fA-F]+$/i.test(cleanId)) {
          candidates.push('ord_' + cleanId.slice(1).toLowerCase());
        }
        if (cleanId !== cleanId.toUpperCase()) {
          candidates.push(cleanId.toUpperCase());
        }

        let res: any = null;
        for (const candidate of candidates) {
          const attempt = await apiRequest<any>(`/api/v1/orders/${encodeURIComponent(candidate)}`);
          if (attempt.ok && attempt.data) {
            res = attempt;
            break;
          }
          res = attempt;
        }

        if (res?.ok && res.data) {
          const o = res.data;
          const deliveryAddr = o.deliveryAddress?.street || o.deliveryAddress?.line1;
          const displayCode = o.orderCode || o.orderId || cleanId.toUpperCase();
          const orderId = o.orderId || cleanId;

          setOrderData({
            orderId,
            version: o.version || 1,
            code: displayCode,
            placedAt: o.createdAt || new Date().toISOString(),
            recipientName: o.contact?.name || 'Quý khách',
            recipientPhone: o.contact?.phone || phoneNumber || '—',
            deliveryMethod: deliveryAddr ? `Giao tận nơi: ${deliveryAddr}` : 'Nhận tại quầy',
            orderStatus: o.orderStatus || 'ACCEPTED',
            paymentStatus: o.paymentStatus || 'DUE',
            fulfillmentStatus: o.fulfillmentStatus || 'PENDING',
            preparationStatus:
              o.preparationStatus ||
              (o.fulfillmentStatus === 'PREPARING'
                ? 'STARTED'
                : o.fulfillmentStatus === 'READY_FOR_HANDOFF'
                  ? 'READY'
                  : 'QUEUED'),
            etaMinutes: ['COMPLETED', 'DELIVERED', 'READY_FOR_HANDOFF'].includes(o.fulfillmentStatus)
              ? 0
              : 12,
            units: Array.isArray(o.units)
              ? o.units.map((u: any, idx: number) => ({
                  id: u.unitId || u.id || `u${idx}`,
                  name: u.productName || 'Đồ uống thủ công',
                  size: u.variantName || 'Tiêu chuẩn',
                  customization: u.optionsSummary || u.note || 'Công thức chuẩn',
                  unitPrice: u.priceSnapshot ?? u.refundableAmount ?? 0,
                  status: u.status || 'QUEUED',
                }))
              : [],
            totals: {
              subtotal: o.subtotalVnd ?? o.totalVnd ?? o.amountDue ?? 0,
              discount: o.discountVnd ?? 0,
              deliveryFee: o.deliveryFeeVnd ?? 0,
              total: o.totalVnd ?? o.amountDue ?? 0,
            },
          });

          saveRecentOrder(displayCode, orderId);
          setRecentOrders(readRecentOrders());
          return;
        }

        setOrderData(null);
        setLookupError(
          res?.error?.message ||
            'Không tìm thấy đơn hàng với mã bạn đã nhập. Vui lòng kiểm tra lại mã đơn.'
        );
      } catch {
        setOrderData(null);
        setLookupError('Không thể tra cứu đơn hàng lúc này. Vui lòng thử lại sau.');
      } finally {
        setIsLoadingOrder(false);
      }
    },
    [phoneNumber]
  );

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    await lookupOrderByCode(orderCode);
  };

  useEffect(() => {
    if (initialCode) {
      void lookupOrderByCode(initialCode);
    }
  }, [initialCode, lookupOrderByCode]);

  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedbackError(null);
    if (!orderData?.orderId) {
      setFeedbackError('Không xác định được mã đơn hàng để gửi đánh giá.');
      return;
    }
    const res = await apiRequest('/api/v1/feedback', {
      method: 'POST',
      body: {
        orderId: orderData.orderId,
        rating: feedbackRating,
        comment: feedbackComment,
      },
    });
    if (!res.ok) {
      setFeedbackError(res.error?.message || 'Không thể gửi đánh giá lúc này.');
      return;
    }
    setIsFeedbackSubmitted(true);
    setTimeout(() => {
      setIsFeedbackModalOpen(false);
      setIsFeedbackSubmitted(false);
    }, 1800);
  };

  const handleCancelOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setCancelError(null);
    if (!orderData?.orderId) {
      setCancelError('Không xác định được mã đơn hàng.');
      return;
    }
    const res = await apiRequest(`/api/v1/orders/${encodeURIComponent(orderData.orderId)}/cancel-commands`, {
      method: 'POST',
      idempotencyKey: true,
      body: {
        expectedVersion: orderData.version || 1,
        scope: 'ALL',
        reason: cancelReason,
      },
    });
    if (!res.ok) {
      setCancelError(
        res.error?.message || 'Bạn cần quyền nhân viên tại quầy hoặc đơn hàng không thể hủy lúc này.'
      );
      return;
    }
    setIsOrderCancelled(true);
    setTimeout(() => {
      setIsCancelModalOpen(false);
      setIsOrderCancelled(false);
      if (orderData) {
        setOrderData({
          ...orderData,
          orderStatus: 'CANCELLED',
          preparationStatus: 'CANCELLED',
          version: res.data?.version ?? orderData.version + 1,
        });
      }
    }, 1400);
  };

  const isCancelled =
    orderData?.orderStatus === 'CANCELLED' || orderData?.preparationStatus === 'CANCELLED';
  const isPaid = orderData?.paymentStatus === 'PAID';
  const isDonePrep =
    orderData &&
    (['READY', 'COMPLETED'].includes(orderData.preparationStatus) ||
      ['READY_FOR_HANDOFF', 'HANDED_TO_COURIER', 'DELIVERED', 'COMPLETED'].includes(
        orderData.fulfillmentStatus
      ));
  const isPrepping =
    orderData &&
    !isDonePrep &&
    (orderData.preparationStatus === 'STARTED' || orderData.fulfillmentStatus === 'PREPARING');
  const isDelivered =
    orderData &&
    ['DELIVERED', 'COMPLETED', 'HANDED_TO_COURIER'].includes(orderData.fulfillmentStatus);

  const steps = orderData
    ? [
        {
          label: 'Đã tiếp nhận',
          desc: 'Hệ thống đã nhận lệnh',
          done: !isCancelled,
          current: !isCancelled && !isPaid && !isPrepping && !isDonePrep,
        },
        {
          label: 'Thanh toán',
          desc: isPaid ? 'Đã thanh toán' : 'Chờ đối soát',
          done: isPaid,
          current: !isCancelled && !isPaid,
        },
        {
          label: 'Pha chế',
          desc: isDonePrep ? 'Barista đã pha xong' : 'Đang thực hiện',
          done: isDonePrep,
          current: !isCancelled && isPrepping,
        },
        {
          label: 'Bàn giao',
          desc: isDelivered ? 'Đã giao cho khách' : 'Chờ bàn giao',
          done: isDelivered,
          current: !isCancelled && isDonePrep && !isDelivered,
        },
      ]
    : [];

  const doneCount = steps.filter(s => s.done).length;
  const progressWidthPct = orderData ? Math.max(8, Math.round((doneCount / 4) * 100)) : 0;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12 space-y-8">
      {/* Header */}
      <div className="space-y-2 max-w-xl">
        <div className="inline-flex items-center gap-2 text-xs font-medium text-[#7A7067] dark:text-[#D99B52]">
          <span className="w-1.5 h-1.5 rounded-full bg-[#D99B52]" />
          <span>Dịch vụ khách hàng · Trà Sữa Cưng</span>
        </div>
        <h1 className="font-brand text-3xl sm:text-5xl text-[#2B231D] dark:text-[#EFE9DE] font-normal tracking-[-0.02em] leading-[1.08]">
          Tra cứu{' '}
          <span className="text-[#8C7A6B] dark:text-[#D99B52]">tiến độ đơn hàng</span>
        </h1>
        <p className="text-sm text-[#5C534B] dark:text-[#AAA398] font-normal">
          Xem thời gian chờ dự kiến, trạng thái pha chế từng ly và hành trình giao nhận.
        </p>
      </div>

      {/* Search Form Card */}
      <div className="bg-white dark:bg-[#1C1A18] p-5 sm:p-6 rounded-[16px] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)] space-y-4">
        <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1">
            <label
              htmlFor="track-order-code"
              className="block text-xs font-medium text-[#5C534B] dark:text-[#AAA398] mb-1.5"
            >
              Mã đơn hàng
            </label>
            <input
              id="track-order-code"
              type="text"
              required
              value={orderCode}
              onChange={e => setOrderCode(e.target.value)}
              placeholder="Ví dụ T8821"
              className="w-full h-10 px-3.5 bg-[#FAF8F5] dark:bg-[#262421] rounded-[10px] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.12)] text-xs font-mono uppercase font-medium text-[#2B231D] dark:text-[#EFE9DE] focus:outline-none focus:border-[#2B231D] dark:focus:border-[#D99B52]"
            />
          </div>

          <div className="flex-1">
            <label
              htmlFor="track-phone"
              className="block text-xs font-medium text-[#5C534B] dark:text-[#AAA398] mb-1.5"
            >
              Số điện thoại (tùy chọn)
            </label>
            <input
              id="track-phone"
              type="tel"
              value={phoneNumber}
              onChange={e => setPhoneNumber(e.target.value)}
              placeholder="Số điện thoại đặt đơn"
              className="w-full h-10 px-3.5 bg-[#FAF8F5] dark:bg-[#262421] rounded-[10px] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.12)] text-xs text-[#2B231D] dark:text-[#EFE9DE] focus:outline-none focus:border-[#2B231D] dark:focus:border-[#D99B52]"
            />
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={isLoadingOrder}
              className="w-full sm:w-auto px-5 h-10 bg-[#2B231D] dark:bg-[#EFE9DE] hover:bg-[#1A1410] dark:hover:bg-[#F7F3EC] disabled:opacity-50 text-[#FAF8F5] dark:text-[#161513] text-xs font-medium rounded-[10px] transition-colors flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
            >
              <Search className="w-4 h-4 stroke-[1.5]" />
              <span>{isLoadingOrder ? 'Đang tìm' : 'Tra cứu'}</span>
            </button>
          </div>
        </form>

        {/* Zero-Typing Recent Orders Quick Chips */}
        {recentOrders.length > 0 && (
          <div className="pt-3 border-t border-[#F0EBE1] dark:border-[rgba(239,233,222,0.08)] flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[#7A7067] dark:text-[#8A847A]">Đơn gần đây:</span>
            {recentOrders.map(item => (
              <button
                key={item.code}
                type="button"
                onClick={() => {
                  setOrderCode(item.code);
                  void lookupOrderByCode(item.code);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] bg-[#FAF8F5] dark:bg-[#262421] hover:bg-[#F0EBE1] dark:hover:bg-[#2E2B27] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.10)] font-mono text-xs text-[#2B231D] dark:text-[#EFE9DE] transition-colors cursor-pointer"
              >
                <span>#{item.code}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Error Display */}
      {hasSearched && !isLoadingOrder && lookupError && !orderData && (
        <div
          role="alert"
          className="p-5 rounded-[12px] border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-[#E5484D] text-xs flex items-center gap-3"
        >
          <ShieldAlert className="w-4 h-4 stroke-[1.5] shrink-0" />
          <span>{lookupError}</span>
        </div>
      )}

      {/* Result Display */}
      {orderData && (
        <div className="bg-white dark:bg-[#1C1A18] rounded-[16px] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)] p-6 sm:p-8 space-y-8 animate-fade-up">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#F0EBE1] dark:border-[rgba(239,233,222,0.08)]">
            <div className="space-y-1.5">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] text-xs font-medium ${
                  isCancelled
                    ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-[#E5484D] border border-rose-200 dark:border-rose-900/50'
                    : 'bg-emerald-50 dark:bg-emerald-950/40 text-[#16A34A] dark:text-[#4CC38A] border border-emerald-200 dark:border-emerald-900/50'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${isCancelled ? 'bg-[#DC2626] dark:bg-[#E5484D]' : 'bg-[#16A34A] dark:bg-[#4CC38A]'}`}
                />
                <span>
                  {isCancelled
                    ? 'Đơn hàng đã hủy'
                    : isDelivered
                      ? 'Đã bàn giao hoàn tất'
                      : isDonePrep
                        ? 'Đã pha xong · Chờ giao'
                        : isPrepping
                          ? 'Đang pha chế tại quầy bar'
                          : 'Đã tiếp nhận · Chờ pha chế'}
                </span>
              </span>

              <h2 className="font-brand text-2xl sm:text-3xl text-[#2B231D] dark:text-[#EFE9DE] font-normal">
                Đơn hàng #{orderData.code}
              </h2>
              <p className="text-xs text-[#5C534B] dark:text-[#AAA398] font-normal">
                Đặt lúc {new Date(orderData.placedAt).toLocaleString('vi-VN')} · {orderData.deliveryMethod}
              </p>
            </div>

            <div className="bg-[#FAF8F5] dark:bg-[#262421] p-4 rounded-[12px] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.10)] flex items-center gap-3 shrink-0">
              <Clock className="w-4 h-4 stroke-[1.5] text-[#D97706] dark:text-[#D99B52] shrink-0" />
              <div>
                <span className="text-xs text-[#7A7067] dark:text-[#8A847A] block">
                  Thời gian chờ dự kiến
                </span>
                <span className="text-lg font-medium text-[#2B231D] dark:text-[#EFE9DE] price">
                  {orderData.etaMinutes === 0 ? 'Hoàn tất' : `~ ${orderData.etaMinutes} phút`}
                </span>
              </div>
            </div>
          </div>

          {/* Stepper Timeline + Smooth Bar */}
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-medium text-[#2B231D] dark:text-[#EFE9DE]">
                Tiến trình đơn hàng
              </h3>
              <span className="text-xs text-[#7A7067] dark:text-[#8A847A] price">
                {doneCount}/4 bước hoàn thành
              </span>
            </div>

            <div className="h-1.5 w-full rounded-[4px] bg-[#F0EBE1] dark:bg-[#262421] overflow-hidden">
              <div
                className="h-full rounded-[4px] bg-[#16A34A] dark:bg-[#4CC38A] transition-[width] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{ width: `${progressWidthPct}%` }}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
              {steps.map((step, idx) => (
                <div
                  key={step.label}
                  className={`p-4 rounded-[12px] border transition-colors ${
                    step.current
                      ? 'border-[#16A34A] dark:border-[#4CC38A] bg-emerald-50/60 dark:bg-emerald-950/25'
                      : step.done
                        ? 'border-[#E8E2D8] dark:border-[rgba(239,233,222,0.12)] bg-[#FAF8F5] dark:bg-[#262421]'
                        : 'border-[#E8E2D8]/60 dark:border-[rgba(239,233,222,0.06)] bg-[#FAF8F5]/50 dark:bg-[#161513] opacity-65'
                  }`}
                >
                  <div className="flex items-center gap-2.5 mb-1.5">
                    <span
                      className={`w-6 h-6 rounded-[6px] flex items-center justify-center text-xs font-medium price shrink-0 ${
                        step.current
                          ? 'bg-[#16A34A] dark:bg-[#4CC38A] text-white dark:text-[#161513]'
                          : step.done
                            ? 'bg-[#2B231D] dark:bg-[#EFE9DE] text-[#FAF8F5] dark:text-[#161513]'
                            : 'bg-[#F0EBE1] dark:bg-[#262421] text-[#7A7067] dark:text-[#8A847A]'
                      }`}
                    >
                      {step.done ? <Check className="w-3.5 h-3.5 stroke-[2]" /> : idx + 1}
                    </span>
                    <span className="font-medium text-xs text-[#2B231D] dark:text-[#EFE9DE]">
                      {step.label}
                    </span>
                  </div>
                  <p className="text-xs text-[#5C534B] dark:text-[#AAA398] pl-8">{step.desc}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Units List */}
          <div className="space-y-4 pt-4 border-t border-[#F0EBE1] dark:border-[rgba(239,233,222,0.08)]">
            <h3 className="text-sm font-medium text-[#2B231D] dark:text-[#EFE9DE]">
              Chi tiết từng ly trong đơn
            </h3>
            <div className="space-y-2.5">
              {orderData.units.map((unit: any) => (
                <div
                  key={unit.id}
                  className="flex items-center justify-between gap-3 p-4 rounded-[12px] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)] bg-[#FAF8F5] dark:bg-[#262421]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-[8px] bg-white dark:bg-[#1C1A18] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)] flex items-center justify-center shrink-0 text-[#5C534B] dark:text-[#AAA398]">
                      <Coffee className="w-4 h-4 stroke-[1.5]" />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-sm font-medium text-[#2B231D] dark:text-[#EFE9DE] truncate">
                        {unit.name} ({unit.size})
                      </h4>
                      <p className="text-xs text-[#5C534B] dark:text-[#AAA398] truncate">
                        {unit.customization}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="text-sm font-medium text-[#2B231D] dark:text-[#EFE9DE] price block">
                      {unit.unitPrice.toLocaleString('vi-VN')} ₫
                    </span>
                    <span className="text-xs text-[#16A34A] dark:text-[#4CC38A]">
                      {unit.status === 'PREPARING' ? 'Đang pha' : 'Chờ đến lượt'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Total Summary */}
          <div className="flex justify-between items-baseline pt-4 border-t border-[#F0EBE1] dark:border-[rgba(239,233,222,0.08)] text-xs text-[#5C534B] dark:text-[#AAA398]">
            <span>Tổng thanh toán đã ghi nhận</span>
            <span className="font-brand text-2xl text-[#2B231D] dark:text-[#EFE9DE] font-normal price">
              {orderData.totals.total.toLocaleString('vi-VN')} ₫
            </span>
          </div>

          {/* Action Buttons */}
          <div className="pt-4 border-t border-[#F0EBE1] dark:border-[rgba(239,233,222,0.08)] flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/menu"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5C534B] dark:text-[#AAA398] hover:text-[#2B231D] dark:hover:text-[#EFE9DE] transition-colors"
            >
              <span>Đặt thêm đơn mới</span>
              <ArrowUpRight className="w-4 h-4 stroke-[1.5]" />
            </Link>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setIsFeedbackModalOpen(true)}
                className="px-4 h-9 bg-[#FAF8F5] dark:bg-[#262421] hover:bg-[#F0EBE1] dark:hover:bg-[#2E2B27] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.12)] rounded-[10px] text-xs font-medium text-[#2B231D] dark:text-[#EFE9DE] flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <MessageSquarePlus className="w-4 h-4 stroke-[1.5] text-[#5C534B] dark:text-[#AAA398]" />
                <span>Gửi đánh giá đồ uống</span>
              </button>

              {orderData.preparationStatus !== 'COMPLETED' && orderData.preparationStatus !== 'CANCELLED' && (
                <button
                  type="button"
                  onClick={() => setIsCancelModalOpen(true)}
                  className="px-4 h-9 bg-rose-50 dark:bg-rose-950/35 hover:bg-rose-100 dark:hover:bg-rose-950/60 text-rose-700 dark:text-[#E5484D] border border-rose-200 dark:border-rose-900/50 rounded-[10px] text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <XCircle className="w-4 h-4 stroke-[1.5]" />
                  <span>Yêu cầu hủy đơn</span>
                </button>
              )}
            </div>
          </div>

          {/* Feedback Modal */}
          {isFeedbackModalOpen && (
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="feedback-modal-title"
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
            >
              <form
                onSubmit={handleFeedbackSubmit}
                className="bg-white dark:bg-[#1C1A18] p-6 rounded-[16px] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.12)] max-w-md w-full space-y-4 animate-scale-up"
              >
                <div className="flex justify-between items-center pb-3 border-b border-[#F0EBE1] dark:border-[rgba(239,233,222,0.08)]">
                  <h3 id="feedback-modal-title" className="font-brand text-xl font-normal text-[#2B231D] dark:text-[#EFE9DE]">
                    Đánh giá đơn hàng
                  </h3>
                  <button
                    type="button"
                    aria-label="Đóng đánh giá"
                    onClick={() => setIsFeedbackModalOpen(false)}
                    className="p-1.5 rounded-[8px] text-[#7A7067] hover:text-[#2B231D] dark:hover:text-[#EFE9DE] hover:bg-[#F0EBE1] dark:hover:bg-[#262421] transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4 stroke-[1.5]" />
                  </button>
                </div>

                {feedbackError && (
                  <div className="p-3 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-[#E5484D] text-xs rounded-[10px] border border-rose-200 dark:border-rose-900/50">
                    {feedbackError}
                  </div>
                )}

                {isFeedbackSubmitted ? (
                  <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 text-[#16A34A] dark:text-[#4CC38A] text-xs rounded-[12px] text-center">
                    Cảm ơn bạn! Đánh giá đã được ghi nhận vào hệ thống CSKH.
                  </div>
                ) : (
                  <>
                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-[#5C534B] dark:text-[#AAA398]">
                        Mức độ hài lòng
                      </label>
                      <div className="flex items-center gap-2">
                        {[1, 2, 3, 4, 5].map(star => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setFeedbackRating(star)}
                            aria-label={`${star} sao`}
                            className="p-1 rounded-[6px] focus:outline-none cursor-pointer"
                          >
                            <Star
                              className={`w-6 h-6 stroke-[1.5] ${
                                star <= feedbackRating
                                  ? 'text-[#D99B52] fill-[#D99B52]'
                                  : 'text-[#D8CFC2] dark:text-[#3A3631]'
                              }`}
                            />
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="feedback-comment"
                        className="block text-xs font-medium text-[#5C534B] dark:text-[#AAA398]"
                      >
                        Góp ý của bạn
                      </label>
                      <textarea
                        id="feedback-comment"
                        rows={3}
                        value={feedbackComment}
                        onChange={e => setFeedbackComment(e.target.value)}
                        placeholder="Chia sẻ cảm nhận về hương vị, độ ngọt đá hoặc dịch vụ"
                        className="w-full p-3 bg-[#FAF8F5] dark:bg-[#262421] rounded-[10px] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.12)] text-xs text-[#2B231D] dark:text-[#EFE9DE] focus:outline-none focus:border-[#2B231D] dark:focus:border-[#D99B52]"
                      />
                    </div>
                    <div className="pt-2 flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setIsFeedbackModalOpen(false)}
                        className="px-4 h-9 rounded-[10px] text-xs font-medium text-[#5C534B] dark:text-[#AAA398] hover:bg-[#F0EBE1] dark:hover:bg-[#262421] cursor-pointer"
                      >
                        Đóng
                      </button>
                      <button
                        type="submit"
                        className="px-4 h-9 bg-[#2B231D] dark:bg-[#EFE9DE] text-[#FAF8F5] dark:text-[#161513] rounded-[10px] text-xs font-medium hover:bg-[#1A1410] dark:hover:bg-[#F7F3EC] cursor-pointer"
                      >
                        Gửi đánh giá
                      </button>
                    </div>
                  </>
                )}
              </form>
            </div>
          )}

          {/* Cancel Order Modal */}
          {isCancelModalOpen && (
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="cancel-modal-title"
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
            >
              <form
                onSubmit={handleCancelOrder}
                className="bg-white dark:bg-[#1C1A18] p-6 rounded-[16px] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.12)] max-w-md w-full space-y-4 animate-scale-up"
              >
                <div className="flex justify-between items-center pb-3 border-b border-[#F0EBE1] dark:border-[rgba(239,233,222,0.08)]">
                  <h3 id="cancel-modal-title" className="font-brand text-xl font-normal text-rose-700 dark:text-[#E5484D]">
                    Hủy đơn hàng
                  </h3>
                  <button
                    type="button"
                    aria-label="Đóng cửa sổ hủy đơn"
                    onClick={() => setIsCancelModalOpen(false)}
                    className="p-1.5 rounded-[8px] text-[#7A7067] hover:text-[#2B231D] dark:hover:text-[#EFE9DE] hover:bg-[#F0EBE1] dark:hover:bg-[#262421] transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4 stroke-[1.5]" />
                  </button>
                </div>

                {cancelError && (
                  <div className="p-3 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-[#E5484D] text-xs rounded-[10px] border border-rose-200 dark:border-rose-900/50">
                    {cancelError}
                  </div>
                )}

                {isOrderCancelled ? (
                  <div className="p-4 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-[#E5484D] text-xs rounded-[12px] text-center">
                    Đã hủy đơn hàng thành công và giải phóng giữ kho.
                  </div>
                ) : (
                  <>
                    <p className="text-xs text-[#5C534B] dark:text-[#AAA398] leading-relaxed">
                      Bạn có chắc chắn muốn hủy đơn hàng <strong className="font-mono font-medium text-[#2B231D] dark:text-[#EFE9DE]">{orderData.code}</strong> không? Các phần nguyên liệu đang giữ kho sẽ được tự động giải phóng.
                    </p>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="cancel-reason-select"
                        className="block text-xs font-medium text-[#5C534B] dark:text-[#AAA398]"
                      >
                        Lý do hủy đơn
                      </label>
                      <select
                        id="cancel-reason-select"
                        value={cancelReason}
                        onChange={e => setCancelReason(e.target.value)}
                        className="w-full h-10 px-3 bg-[#FAF8F5] dark:bg-[#262421] rounded-[10px] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.12)] text-xs text-[#2B231D] dark:text-[#EFE9DE]"
                      >
                        <option value="Khách đổi ý muốn hủy đơn">Khách đổi ý muốn hủy đơn</option>
                        <option value="Đặt nhầm món hoặc địa chỉ">Đặt nhầm món hoặc địa chỉ</option>
                        <option value="Thời gian chờ quá lâu">Thời gian chờ quá lâu</option>
                        <option value="Khác">Lý do khác</option>
                      </select>
                    </div>
                    <div className="pt-2 flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setIsCancelModalOpen(false)}
                        className="px-4 h-9 rounded-[10px] text-xs font-medium text-[#5C534B] dark:text-[#AAA398] hover:bg-[#F0EBE1] dark:hover:bg-[#262421] cursor-pointer"
                      >
                        Không hủy
                      </button>
                      <button
                        type="submit"
                        className="px-4 h-9 bg-[#DC2626] dark:bg-[#E5484D] text-white rounded-[10px] text-xs font-medium hover:opacity-90 cursor-pointer"
                      >
                        Xác nhận hủy
                      </button>
                    </div>
                  </>
                )}
              </form>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function OrderTrackingPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-16 text-center text-xs text-[#7A7067]">
          Đang tải thông tin đơn hàng
        </div>
      }
    >
      <OrderTrackingContent />
    </Suspense>
  );
}
