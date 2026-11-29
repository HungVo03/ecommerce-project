'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useCart } from '../context/CartContext';
import { X, Plus, Minus, Trash2, ArrowRight, ShieldCheck, CheckCircle2, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { apiRequest, generateUUID } from '../lib/api';
import { usePublicStoreSettings } from '../lib/public-store-settings';
import { useStaffAuth } from '../context/StaffAuthContext';

export default function CartDrawer() {
  const settings = usePublicStoreSettings();
  const { actor, csrfToken } = useStaffAuth();
  const {
    cart,
    isCartOpen,
    toggleCart,
    updateQuantity,
    removeLine,
    couponCode,
    couponError,
    isApplyingCoupon,
    fulfillmentKind: deliveryKind,
    setFulfillmentKind: setDeliveryKind,
    applyCoupon,
    removeCoupon,
    totals,
    clearCart,
    showToast
  } = useCart();

  const [inputCoupon, setInputCoupon] = useState('');
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'ONLINE' | 'PAY_AT_COUNTER' | 'COD'>('ONLINE');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [placedOrder, setPlacedOrder] = useState<any | null>(null);
  const [pendingQuote, setPendingQuote] = useState<{
    quoteId: string;
    quoteVersion: number;
    totals: { subtotal: number; discount: number; deliveryDiscount?: number; deliveryFee: number; total: number };
  } | null>(null);
  const checkoutKeyRef = useRef<string | null>(null);
  const lastAutofilledActorIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!actor) {
      lastAutofilledActorIdRef.current = null;
      return;
    }
    const isNewActor = lastAutofilledActorIdRef.current !== actor.id;
    lastAutofilledActorIdRef.current = actor.id;
    const savedAddress = typeof window !== 'undefined' ? localStorage.getItem(`cungtea_last_address_${actor.id}`) : '';
    const nextAddress = actor.defaultAddress || savedAddress || '';
    setRecipientName((prev) => (isNewActor || !prev ? (actor.displayName || actor.username || '') : prev));
    setRecipientPhone((prev) => (isNewActor || !prev ? (actor.phone || '') : prev));
    setDeliveryAddress((prev) => (isNewActor || !prev ? nextAddress : prev));
  }, [actor]);

  useEffect(() => {
    checkoutKeyRef.current = null;
    setPendingQuote(null);
  }, [cart, couponCode, deliveryKind, paymentMethod]);

  const handleCloseDrawer = () => {
    if (placedOrder) {
      setPlacedOrder(null);
      setIsCheckingOut(false);
    }
    setPendingQuote(null);
    toggleCart();
  };

  useEffect(() => {
    if (settings && deliveryKind === 'DELIVERY' && !settings.deliveryEnabled && settings.pickupEnabled) setDeliveryKind('PICKUP');
    if (settings && deliveryKind === 'PICKUP' && !settings.pickupEnabled && settings.deliveryEnabled) setDeliveryKind('DELIVERY');
  }, [settings, deliveryKind]);

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputCoupon.trim() || isApplyingCoupon) return;
    const ok = await applyCoupon(inputCoupon);
    if (ok) setInputCoupon('');
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings || (deliveryKind === 'DELIVERY' ? !settings.deliveryEnabled : !settings.pickupEnabled)) {
      showToast('Phương thức nhận hàng hiện không khả dụng.');
      return;
    }
    if (!recipientName.trim()) {
      showToast('Vui lòng điền họ tên người nhận');
      return;
    }
    const cleanPhone = recipientPhone.trim().replace(/\s+/g, '');
    const phoneRegex = /^(0|\+84)(3|5|7|8|9)[0-9]{8}$/;
    if (!phoneRegex.test(cleanPhone)) {
      showToast('Vui lòng nhập số điện thoại hợp lệ (10 chữ số)');
      return;
    }
    if (deliveryKind === 'DELIVERY' && (!deliveryAddress.trim() || deliveryAddress.trim().length < 5)) {
      showToast('Vui lòng nhập địa chỉ nhận đồ uống cụ thể');
      return;
    }

    setIsSubmitting(true);

    try {
      // 1. Initialize cart on Backend
      const cartInitRes = await apiRequest<any>('/api/v1/orders/cart', { headers: { 'X-Cart-Id': generateUUID() } });
      if (!cartInitRes.ok) throw new Error(cartInitRes.error?.message || 'Không thể tải giỏ hàng.');
      const cartId = cartInitRes.data?.id;
      let cartVersion = cartInitRes.data?.version || 1;

      if (cartId) {
        // Add each line to backend cart
        for (const item of cart) {
          const addLineRes = await apiRequest<any>('/api/v1/orders/cart/lines', {
            method: 'POST',
            headers: { 'X-Cart-Id': cartId },
            body: {
              expectedVersion: cartVersion,
              productId: item.productId,
              variantId: item.variantId || item.customization.variantId || (item.customization.size === 'L' ? 'var_l' : 'var_m'),
              quantity: item.quantity,
              optionIds: item.optionIds || item.customization.optionIds || [],
              note: `${item.customization.sugar} · ${item.customization.ice}`
            }
          });
          if (!addLineRes.ok) throw new Error(addLineRes.error?.message || 'Không thể cập nhật giỏ hàng.');
          if (addLineRes.ok && addLineRes.data?.version) {
            cartVersion = addLineRes.data.version;
          }
        }

        if (couponCode) {
          if (!actor?.roleIds.includes('role_customer')) throw new Error('Vui lòng đăng nhập tài khoản hội viên để sử dụng coupon.');
          const member = await apiRequest<{ version: number }>('/api/v1/cart/member', { method: 'POST', csrfToken: csrfToken || undefined, headers: { 'X-Cart-Id': cartId }, body: { expectedVersion: cartVersion } });
          if (!member.ok || !member.data) throw new Error(member.error?.message || 'Không thể xác nhận hội viên.');
          cartVersion = member.data.version;
        }
        // 2. Request backend Quote
        const quoteRes = await apiRequest<any>('/api/v1/quotes', {
          method: 'POST',
          body: {
            cartId,
            cartVersion,
            couponCode: couponCode || null,
            fulfillment: {
              kind: deliveryKind
            }
          }
        });
        if (!quoteRes.ok || !quoteRes.data?.totals) throw new Error(quoteRes.error?.message || 'Không thể lấy báo giá.');
        const quoteTotals = quoteRes.data.totals;
        const quoteId = quoteRes.data?.id || quoteRes.data?.quoteId;
        const quoteVersion = quoteRes.data?.version || 1;

        if (!quoteId) throw new Error('Không tạo được mã báo giá.');
        setPendingQuote({
          quoteId,
          quoteVersion,
          totals: quoteTotals
        });
        setIsSubmitting(false);
        return;
      }
      throw new Error('Không thể tạo báo giá.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể xác nhận đơn hàng. Vui lòng kiểm tra lại trước khi thử lại.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmPendingQuote = async () => {
    if (!pendingQuote || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const { quoteId, quoteVersion, totals: quoteTotals } = pendingQuote;
      if (!checkoutKeyRef.current) {
        checkoutKeyRef.current = generateUUID();
      }
      const placeRes = await apiRequest<any>('/api/v1/orders', {
        method: 'POST',
        idempotencyKey: checkoutKeyRef.current,
        body: {
          quoteId,
          quoteVersion,
          paymentMethod,
          contact: {
            name: recipientName,
            phone: recipientPhone
          },
          deliveryAddress: deliveryKind === 'DELIVERY' ? { street: deliveryAddress } : null
        }
      });
      if (!placeRes.ok) throw new Error(placeRes.error?.message || 'Không thể xác nhận đơn hàng.');

      if (placeRes.ok && placeRes.data) {
        const backendOrder = placeRes.data;
        let paymentAction: { type?: string; url?: string; attemptId?: string } | null = null;
        if (paymentMethod === 'ONLINE' && backendOrder.orderId) {
          const payAttempt = await apiRequest<any>(`/api/v1/orders/${encodeURIComponent(backendOrder.orderId)}/payment-attempts`, {
            method: 'POST',
            body: { paymentMethod: 'GATEWAY' }
          });
          if (payAttempt.ok && payAttempt.data) {
            paymentAction = {
              attemptId: payAttempt.data.attemptId,
              type: payAttempt.data.action?.type,
              url: payAttempt.data.action?.url,
            };
          }
        }
        const orderData = {
          orderCode: backendOrder.orderCode || `T${Math.floor(1000 + Math.random() * 9000)}`,
          orderId: backendOrder.orderId || `ord_${Date.now()}`,
          placedAt: new Date().toISOString(),
          recipientName,
          recipientPhone,
          deliveryKind,
          deliveryAddress: deliveryKind === 'DELIVERY' ? deliveryAddress : 'Nhận tại quầy',
          paymentMethod,
          paymentAction,
          items: [...cart],
          totals: {
            ...totals,
            subtotal: quoteTotals.subtotal,
            discount: quoteTotals.discount,
            deliveryFee: quoteTotals.deliveryFee,
            total: backendOrder.amountDue ?? quoteTotals.total
          }
        };

        if (actor && deliveryKind === 'DELIVERY' && deliveryAddress.trim() && typeof window !== 'undefined') {
          localStorage.setItem(`cungtea_last_address_${actor.id}`, deliveryAddress.trim());
        }
        checkoutKeyRef.current = null;
        setPendingQuote(null);
        setPlacedOrder(orderData);
        clearCart();
        showToast('Đặt đơn thành công! Đơn hàng đã ghi nhận vào hệ thống');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể xác nhận đơn hàng. Vui lòng kiểm tra lại trước khi thử lại.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      {/* Backdrop */}
      {isCartOpen && (
        <div
          aria-hidden="true"
          onClick={handleCloseDrawer}
          className="fixed inset-0 z-50 bg-swiss-dark/40 backdrop-blur-sm transition-opacity duration-300"
        />
      )}

      {/* Drawer */}
      <aside
        role="dialog"
        aria-label="Túi đồ uống của bạn"
        aria-modal="true"
        aria-hidden={!isCartOpen}
        inert={!isCartOpen ? true : undefined}
        className={`fixed top-0 right-0 h-full w-full max-w-md bg-swiss-surface border-l border-swiss-border z-50 shadow-2xl flex flex-col text-xs transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          isCartOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {/* Header */}
        <div className="p-6 sm:p-8 border-b border-[#E8E2D8] flex items-center justify-between">
          <div>
            <span className="text-[10px] uppercase tracking-[0.2em] text-[#6E5E50] font-bold">
              Đơn Hàng Hiện Tại · Cưng Tea
            </span>
            <h3 className="text-xl sm:text-2xl font-extrabold text-[#2B231D]">
              {placedOrder ? 'Đơn Hàng Đã Ghi Nhận' : 'Giỏ Hàng Của Bạn'}
            </h3>
          </div>
          <button
            type="button"
            onClick={handleCloseDrawer}
            aria-label="Đóng giỏ hàng"
            className="p-2 rounded-full hover:bg-[#FAF8F5] text-[#5C534B] hover:text-[#2B231D] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Mode: Success Screen */}
        {placedOrder ? (
          <div className="flex-1 overflow-y-auto p-8 space-y-6 flex flex-col items-center justify-center text-center">
            <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center mb-2">
              <CheckCircle2 className="w-10 h-10" />
            </div>
            <div className="space-y-1">
              <span className="badge badge-pine">Đã Tiếp Nhận Thành Công</span>
              <h4 className="font-brand text-3xl text-swiss-dark pt-2">
                Mã Đơn: {placedOrder.orderCode}
              </h4>
              <p className="text-xs text-swiss-secondary font-light max-w-xs mx-auto pt-1">
                Barista đã nhận yêu cầu và đang chuẩn bị nguyên liệu theo định mức tiêu chuẩn.
              </p>
            </div>

            <div className="w-full bg-swiss-canvas p-5 rounded-2xl border border-swiss-border text-left space-y-2 text-xs">
              <div className="flex justify-between text-swiss-secondary">
                <span>Người nhận:</span>
                <span className="font-medium text-swiss-dark">{placedOrder.recipientName} ({placedOrder.recipientPhone})</span>
              </div>
              <div className="flex justify-between text-swiss-secondary">
                <span>Phương thức:</span>
                <span className="font-medium text-swiss-dark">{placedOrder.deliveryKind === 'DELIVERY' ? 'Giao hàng tận nơi' : 'Nhận tại quầy'}</span>
              </div>
              <div className="flex justify-between text-swiss-secondary">
                <span>Thanh toán:</span>
                <span className="font-medium text-swiss-dark">
                  {placedOrder.paymentMethod === 'ONLINE' ? 'Chuyển khoản QR' : placedOrder.paymentMethod === 'COD' ? 'Tiền mặt khi nhận' : 'Tại quầy'}
                </span>
              </div>
              <div className="flex justify-between border-t border-swiss-border pt-2 text-swiss-dark font-medium">
                <span>Tổng tiền:</span>
                <span className="font-brand text-base text-swiss-pine">
                  {placedOrder.totals.total.toLocaleString('vi-VN')} ₫
                </span>
              </div>
            </div>

            <div className="space-y-2 w-full pt-4">
              {placedOrder.paymentAction?.url && (
                <a
                  href={placedOrder.paymentAction.url}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full py-3.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-full text-xs font-semibold uppercase tracking-wider transition-all block"
                >
                  Mở Cổng Thanh Toán Trực Tuyến
                </a>
              )}
              <Link
                href={`/tracking?code=${placedOrder.orderId || placedOrder.orderCode}&phone=${placedOrder.recipientPhone}`}
                onClick={handleCloseDrawer}
                className="w-full py-3.5 bg-swiss-dark hover:bg-swiss-pine text-white rounded-full text-xs font-semibold uppercase tracking-wider transition-all block"
              >
                Theo Dõi Tiến Độ Pha Chế
              </Link>
              <button
                type="button"
                onClick={() => {
                  setPlacedOrder(null);
                  setIsCheckingOut(false);
                  toggleCart();
                }}
                className="w-full py-3 border border-swiss-border hover:border-swiss-dark text-swiss-dark rounded-full text-xs font-medium uppercase tracking-wider transition-colors"
              >
                Tiếp Tục Đặt Món
              </button>
            </div>
          </div>
        ) : isCheckingOut ? (
          /* Checkout Form */
          <form onSubmit={handlePlaceOrder} className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] uppercase tracking-wider font-semibold text-swiss-dark">
                Thông Tin Nhận Hàng
              </span>
              <button
                type="button"
                onClick={() => setIsCheckingOut(false)}
                className="text-xs text-swiss-pine hover:underline font-medium"
              >
                Quay lại giỏ
              </button>
            </div>

            {/* Delivery mode */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!settings?.deliveryEnabled}
                onClick={() => setDeliveryKind('DELIVERY')}
                className={`disabled:opacity-40 py-2.5 px-3 rounded-xl border text-xs font-medium transition-all ${
                  deliveryKind === 'DELIVERY'
                    ? 'border-swiss-dark bg-swiss-dark text-white'
                    : 'border-swiss-border bg-swiss-canvas text-swiss-dark'
                }`}
              >
                Giao Tận Nơi
              </button>
              <button
                type="button"
                disabled={!settings?.pickupEnabled}
                onClick={() => setDeliveryKind('PICKUP')}
                className={`disabled:opacity-40 py-2.5 px-3 rounded-xl border text-xs font-medium transition-all ${
                  deliveryKind === 'PICKUP'
                    ? 'border-swiss-dark bg-swiss-dark text-white'
                    : 'border-swiss-border bg-swiss-canvas text-swiss-dark'
                }`}
              >
                Đến Lấy Tại Quầy
              </button>
            </div>

            {/* Name & Phone */}
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] uppercase text-swiss-secondary font-medium mb-1">
                  Họ và Tên *
                </label>
                <input
                  type="text"
                  required
                  value={recipientName}
                  onChange={e => setRecipientName(e.target.value)}
                  placeholder="Ví dụ: Hoàng Long"
                  className="w-full px-4 py-2.5 bg-swiss-canvas rounded-xl border border-swiss-border text-xs text-swiss-dark focus:outline-none focus:border-swiss-pine"
                />
              </div>

              <div>
                <label className="block text-[11px] uppercase text-swiss-secondary font-medium mb-1">
                  Số Điện Thoại (Nhận mã đơn) *
                </label>
                <input
                  type="tel"
                  required
                  value={recipientPhone}
                  onChange={e => setRecipientPhone(e.target.value)}
                  placeholder="0901234567"
                  className="w-full px-4 py-2.5 bg-swiss-canvas rounded-xl border border-swiss-border text-xs text-swiss-dark focus:outline-none focus:border-swiss-pine"
                />
              </div>

              {deliveryKind === 'DELIVERY' && (
                <div>
                  <label className="block text-[11px] uppercase text-swiss-secondary font-medium mb-1">
                    Địa Chỉ Giao Hàng *
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={deliveryAddress}
                    onChange={e => setDeliveryAddress(e.target.value)}
                    placeholder="Số nhà, tên đường, phường/xã, quận..."
                    className="w-full px-4 py-2 bg-swiss-canvas rounded-xl border border-swiss-border text-xs text-swiss-dark focus:outline-none focus:border-swiss-pine"
                  />
                </div>
              )}
            </div>

            {/* Payment Methods */}
            <div className="space-y-2 pt-2 border-t border-swiss-border">
              <label className="block text-[11px] uppercase text-swiss-secondary font-medium">
                Phương Thức Thanh Toán
              </label>
              <div className="space-y-2">
                <label
                  className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer transition-all ${
                    paymentMethod === 'ONLINE'
                      ? 'border-swiss-dark bg-swiss-dark/5'
                      : 'border-swiss-border bg-swiss-canvas'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={paymentMethod === 'ONLINE'}
                      onChange={() => setPaymentMethod('ONLINE')}
                      className="text-swiss-pine focus:ring-swiss-pine"
                    />
                    <div>
                      <p className="font-medium text-swiss-dark">Chuyển Khoản Trực Tuyến (QR MoMo/VNPay)</p>
                      <p className="text-[10px] text-swiss-secondary">Xác nhận đơn tức thì, vào hàng đợi pha chế nhanh</p>
                    </div>
                  </div>
                </label>

                <label
                  className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer transition-all ${
                    paymentMethod === 'COD'
                      ? 'border-swiss-dark bg-swiss-dark/5'
                      : 'border-swiss-border bg-swiss-canvas'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={paymentMethod === 'COD'}
                      onChange={() => setPaymentMethod('COD')}
                      className="text-swiss-pine focus:ring-swiss-pine"
                    />
                    <div>
                      <p className="font-medium text-swiss-dark">Tiền Mặt Khi Nhận Hàng (COD)</p>
                      <p className="text-[10px] text-swiss-secondary">Thanh toán cho tài xế giao trà</p>
                    </div>
                  </div>
                </label>
              </div>
            </div>

            {/* Summary info */}
            <div className="bg-swiss-canvas p-4 rounded-xl border border-swiss-border space-y-1 text-xs">
              <div className="flex justify-between text-swiss-secondary">
                <span>Số lượng món:</span>
                <span className="font-medium text-swiss-dark">{cart.length} món</span>
              </div>
              {((totals.discount || 0) + (totals.deliveryDiscount || 0)) > 0 && (
                <div className="flex justify-between text-swiss-pine font-medium">
                  <span>Giảm giá ưu đãi ({couponCode}):</span>
                  <span className="price">
                    -{((totals.discount || 0) + (totals.deliveryDiscount || 0)).toLocaleString('vi-VN')} ₫
                  </span>
                </div>
              )}
              <div className="flex justify-between text-base font-semibold text-swiss-dark pt-1 border-t border-swiss-border/60">
                <span>Cần thanh toán:</span>
                <span className="font-brand text-lg text-swiss-pine">
                  {totals.total.toLocaleString('vi-VN')} ₫
                </span>
              </div>
            </div>

            {pendingQuote ? (
              <div className="p-4 rounded-2xl border-2 border-swiss-pine/30 bg-emerald-50/70 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-swiss-pine">
                    Xác Nhận Báo Giá Chính Thức
                  </span>
                  <button
                    type="button"
                    onClick={() => setPendingQuote(null)}
                    className="text-[11px] underline text-swiss-secondary hover:text-swiss-dark"
                  >
                    Chỉnh sửa
                  </button>
                </div>
                <div className="space-y-1 text-xs text-swiss-secondary">
                  <div className="flex justify-between">
                    <span>Giảm giá áp dụng:</span>
                    <span className="font-semibold text-swiss-pine price">
                      -{Number((pendingQuote.totals.discount || 0) + (pendingQuote.totals.deliveryDiscount || 0)).toLocaleString('vi-VN')} ₫
                    </span>
                  </div>
                  <div className="flex justify-between text-sm font-bold text-swiss-dark pt-1 border-t border-emerald-200/70">
                    <span>Tổng thanh toán:</span>
                    <span className="price">{Number(pendingQuote.totals.total).toLocaleString('vi-VN')} ₫</span>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleConfirmPendingQuote}
                  className="w-full py-3.5 bg-swiss-pine hover:bg-swiss-dark text-white rounded-full text-xs font-semibold uppercase tracking-widest transition-all shadow-md flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <span>{isSubmitting ? 'Đang Xác Nhận Đơn...' : 'Xác Nhận Đặt Đơn'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-4 bg-swiss-dark hover:bg-swiss-pine text-white rounded-full text-xs font-semibold uppercase tracking-widest transition-all shadow-md flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <span>{isSubmitting ? 'Đang Tính Báo Giá...' : 'Hoàn Tất Đặt Hàng'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </form>
        ) : (
          /* Cart items list & financial breakdown */
          <>
            {/* List */}
            <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-4">
              {cart.length === 0 ? (
                <div className="py-20 text-center space-y-3">
                  <p className="text-3xl">🧋</p>
                  <p className="text-lg font-bold text-[#2B231D]">Giỏ hàng của bạn đang trống</p>
                  <p className="text-xs text-[#7A7067] font-light max-w-xs mx-auto">
                    Khám phá thực đơn Trà Sữa Cưng để chọn ly nước yêu thích.
                  </p>
                  <Link
                    href="/menu"
                    onClick={toggleCart}
                    className="inline-block mt-3 px-6 py-2.5 bg-[#2B231D] text-white rounded-full text-xs uppercase tracking-wider font-bold hover:bg-[#8C7A6B] transition-colors"
                  >
                    Xem Thực Đơn
                  </Link>
                </div>
              ) : (
                cart.map(line => (
                  <div
                    key={line.id}
                    className="flex gap-4 p-4 rounded-2xl border border-swiss-border/80 bg-white shadow-sm hover:border-swiss-dark/20 transition-all"
                  >
                    <img
                      src={!line.imageUrl || line.imageUrl.includes('photo-1558857563-b37cf5a2a225') ? '/tea-placeholder.svg' : line.imageUrl}
                      alt={line.name}
                      onError={e => { e.currentTarget.src = '/tea-placeholder.svg'; }}
                      className="w-16 h-16 rounded-xl object-cover flex-shrink-0"
                    />

                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="font-brand text-base text-swiss-dark font-normal truncate">
                          {line.name}
                        </h4>
                        <button
                          type="button"
                          onClick={() => removeLine(line.id)}
                          aria-label={`Xóa ${line.name}`}
                          className="text-swiss-secondary hover:text-swiss-error p-1 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <p className="text-[11px] text-swiss-secondary leading-tight">
                        {line.customization.size} · {line.customization.sugar} đường · {line.customization.ice}
                      </p>

                      {line.customization.toppings.length > 0 && (
                        <p className="text-[10px] text-swiss-pine truncate">
                          + {line.customization.toppings.map(t => t.name).join(', ')}
                        </p>
                      )}

                      <div className="pt-2 flex items-center justify-between">
                        <div className="flex items-center gap-2 border border-swiss-border rounded-lg px-2 py-0.5 bg-swiss-canvas">
                          <button
                            type="button"
                            onClick={() => updateQuantity(line.id, -1)}
                            aria-label={`Giảm số lượng ${line.name}`}
                            className="text-swiss-secondary hover:text-swiss-dark p-0.5"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="font-brand text-xs font-semibold px-1">
                            {line.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateQuantity(line.id, 1)}
                            aria-label={`Tăng số lượng ${line.name}`}
                            className="text-swiss-secondary hover:text-swiss-dark p-0.5"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>

                        <span className="font-brand text-sm text-swiss-dark font-normal price">
                          {(line.unitPrice * line.quantity).toLocaleString('vi-VN')} ₫
                        </span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Financial Footer */}
            {cart.length > 0 && (
              <div className="p-6 sm:p-8 border-t border-swiss-border bg-swiss-canvas space-y-4">
                <p className="text-xs text-swiss-secondary">Mã ưu đãi chỉ dành cho hội viên.</p>
                {/* Coupon input */}
                <form onSubmit={handleApplyCoupon} className="flex gap-2">
                  <input
                    type="text"
                    value={inputCoupon}
                    onChange={e => setInputCoupon(e.target.value)}
                    placeholder="Mã ưu đãi (thử: CUNGTEA10)"
                    className="flex-1 px-4 py-2 bg-white rounded-xl border border-swiss-border uppercase text-xs text-swiss-dark focus:outline-none focus:border-swiss-dark"
                  />
                  <button
                    type="submit"
                    disabled={isApplyingCoupon || !inputCoupon.trim()}
                    className="interactive-elem px-4 py-2 bg-swiss-dark hover:bg-swiss-pine disabled:opacity-50 text-white text-xs font-semibold rounded-xl uppercase tracking-wider transition-colors flex items-center gap-1.5"
                  >
                    {isApplyingCoupon && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Dùng</span>
                  </button>
                </form>

                {couponCode && (
                  <div
                    className={`flex items-start justify-between gap-2 text-xs font-medium px-3 py-2 rounded-lg border ${
                      couponError
                        ? 'text-amber-800 bg-amber-50 border-amber-200'
                        : 'text-swiss-pine bg-emerald-50 border-emerald-100'
                    }`}
                  >
                    <span className="leading-snug">
                      {couponError ? (
                        <>Mã <strong>{couponCode}</strong>: {couponError}</>
                      ) : ((totals.discount || 0) + (totals.deliveryDiscount || 0)) > 0 ? (
                        <>Đã áp dụng mã: <strong>{couponCode}</strong> (-{((totals.discount || 0) + (totals.deliveryDiscount || 0)).toLocaleString('vi-VN')} ₫)</>
                      ) : (
                        <>Đã gắn mã: <strong>{couponCode}</strong></>
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={removeCoupon}
                      className="text-[11px] underline text-swiss-secondary hover:text-swiss-error shrink-0"
                    >
                      Gỡ
                    </button>
                  </div>
                )}

                {/* Calculation breakdown */}
                <div className="space-y-2 text-swiss-secondary text-xs pt-1 border-t border-swiss-border/60">
                  <div className="flex justify-between">
                    <span>Tiền món:</span>
                    <span className="font-brand text-swiss-dark text-sm price">
                      {totals.subtotal.toLocaleString('vi-VN')} ₫
                    </span>
                  </div>

                  {totals.discount > 0 && (
                    <div className="flex justify-between text-swiss-pine font-medium">
                      <span>Chiết khấu ưu đãi:</span>
                      <span className="font-brand price">
                        -{totals.discount.toLocaleString('vi-VN')} ₫
                      </span>
                    </div>
                  )}

                  {(totals.deliveryDiscount || 0) > 0 && (
                    <div className="flex justify-between text-swiss-pine font-medium">
                      <span>Giảm phí giao hàng:</span>
                      <span className="font-brand price">
                        -{(totals.deliveryDiscount || 0).toLocaleString('vi-VN')} ₫
                      </span>
                    </div>
                  )}

                  <div className="flex justify-between">
                    <span>Phí giao tận quầy / vận chuyển:</span>
                    <span className="font-brand text-swiss-dark text-sm price">
                      {!settings ? 'Chờ báo giá' : totals.deliveryFee === 0 ? (
                        <span className="text-emerald-700 font-semibold">Miễn phí</span>
                      ) : (
                        `${totals.deliveryFee.toLocaleString('vi-VN')} ₫`
                      )}
                    </span>
                  </div>

                  {settings?.freeDeliveryThreshold != null && totals.subtotal < settings.freeDeliveryThreshold && (
                    <p className="text-[10px] text-swiss-secondary/80 font-light italic">
                      💡 Mua thêm {(settings.freeDeliveryThreshold - totals.subtotal).toLocaleString('vi-VN')} ₫ để được miễn phí vận chuyển.
                    </p>
                  )}

                  <div className="flex justify-between text-base text-swiss-dark border-t border-swiss-border pt-3 font-medium">
                    <span>Tổng dự kiến:</span>
                    <span className="font-brand text-2xl text-swiss-dark font-normal price">
                      {settings ? `${totals.total.toLocaleString('vi-VN')} ₫` : 'Chờ báo giá'}
                    </span>
                  </div>
                </div>

                {/* Confirm order CTA */}
                <button
                  type="button"
                  onClick={() => setIsCheckingOut(true)}
                  className="interactive-elem w-full py-4 bg-swiss-dark hover:bg-swiss-pine text-white rounded-full text-xs font-semibold uppercase tracking-widest transition-all shadow-md flex items-center justify-center gap-2"
                >
                  <span>Tiến Hành Đặt Hàng</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </>
        )}
      </aside>
    </>
  );
}
