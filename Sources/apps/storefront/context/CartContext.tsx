'use client';

import React, { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { CartItem, MenuItem, QuoteTotals } from '../types';
import { usePublicStoreSettings } from '../lib/public-store-settings';
import { apiRequest } from '../lib/api';

const CART_STORAGE_KEY = 'cungtea_cart_v1';
const COUPON_STORAGE_KEY = 'cungtea_coupon_v1';

interface QuotePreviewTotals {
  subtotal: number;
  discount: number;
  deliveryDiscount: number;
  deliveryFee: number;
  total: number;
}

interface CartContextType {
  cart: CartItem[];
  cartCount: number;
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
  toggleCart: () => void;
  activeItemForCustomizer: MenuItem | null;
  openCustomizer: (item: MenuItem) => void;
  closeCustomizer: () => void;
  addToCart: (item: CartItem) => void;
  updateQuantity: (lineId: string, delta: number) => void;
  removeLine: (lineId: string) => void;
  clearCart: () => void;
  couponCode: string;
  couponError: string | null;
  isApplyingCoupon: boolean;
  fulfillmentKind: 'DELIVERY' | 'PICKUP';
  setFulfillmentKind: (kind: 'DELIVERY' | 'PICKUP') => void;
  applyCoupon: (code: string) => Promise<boolean>;
  removeCoupon: () => void;
  totals: QuoteTotals;
  toastMessage: string | null;
  showToast: (msg: string) => void;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const settings = usePublicStoreSettings();
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [activeItemForCustomizer, setActiveItemForCustomizer] = useState<MenuItem | null>(null);
  const [couponCode, setCouponCode] = useState('');
  const [couponError, setCouponError] = useState<string | null>(null);
  const [isApplyingCoupon, setIsApplyingCoupon] = useState(false);
  const [fulfillmentKind, setFulfillmentKind] = useState<'DELIVERY' | 'PICKUP'>('DELIVERY');
  const [quotePreview, setQuotePreview] = useState<QuotePreviewTotals | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previewSeqRef = useRef(0);

  useEffect(() => {
    try {
      const savedCart = localStorage.getItem(CART_STORAGE_KEY);
      if (savedCart) {
        const parsed = JSON.parse(savedCart);
        if (Array.isArray(parsed)) setCart(parsed);
      }
      const savedCoupon = localStorage.getItem(COUPON_STORAGE_KEY);
      if (savedCoupon) setCouponCode(savedCoupon);
    } catch {
      // Ignore storage errors
    } finally {
      setHydrated(true);
    }
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
      if (couponCode) localStorage.setItem(COUPON_STORAGE_KEY, couponCode);
      else localStorage.removeItem(COUPON_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }, [cart, couponCode, hydrated]);

  const cartCount = cart.reduce((acc, item) => acc + item.quantity, 0);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 3200);
  }, []);

  const toggleCart = useCallback(() => setIsCartOpen(prev => !prev), []);

  const openCustomizer = useCallback(async (item: MenuItem) => {
    if (!item.slug) { showToast('Không tải được thông tin món.'); return; }
    const result = await apiRequest<{ id: string; variants: MenuItem['variants']; modifierGroups: MenuItem['modifierGroups'] }>('/api/v1/menu/' + encodeURIComponent(item.slug));
    if (!result.ok || !result.data || result.data.id !== item.id || !result.data.variants?.length) { showToast(result.error?.message || 'Không tải được biến thể món.'); return; }
    setActiveItemForCustomizer({ ...item, variants: result.data.variants, modifierGroups: result.data.modifierGroups || [] });
  }, [showToast]);

  const closeCustomizer = useCallback(() => {
    setActiveItemForCustomizer(null);
  }, []);

  const addToCart = useCallback((newItem: CartItem) => {
    setCart(prev => {
      // Find if exact same line exists (same product, variant, customization and note)
      const existingIdx = prev.findIndex(item =>
        item.productId === newItem.productId &&
        item.variantId === newItem.variantId &&
        (item.note || '') === (newItem.note || '') &&
        item.customization.size === newItem.customization.size &&
        item.customization.sugar === newItem.customization.sugar &&
        item.customization.ice === newItem.customization.ice &&
        JSON.stringify(item.customization.toppings) === JSON.stringify(newItem.customization.toppings)
      );

      if (existingIdx > -1) {
        const copy = [...prev];
        copy[existingIdx] = { ...copy[existingIdx], quantity: copy[existingIdx].quantity + newItem.quantity };
        return copy;
      }

      return [...prev, newItem];
    });

    closeCustomizer();
    showToast(`Đã thêm "${newItem.name}" vào giỏ`);
    setIsCartOpen(true);
  }, [closeCustomizer, showToast]);

  const updateQuantity = useCallback((lineId: string, delta: number) => {
    setCart(prev => {
      return prev
        .map(item => {
          if (item.id === lineId) {
            const nextQty = item.quantity + delta;
            return nextQty > 0 ? { ...item, quantity: nextQty } : null;
          }
          return item;
        })
        .filter(Boolean) as CartItem[];
    });
  }, []);

  const removeLine = useCallback((lineId: string) => {
    setCart(prev => prev.filter(item => item.id !== lineId));
    showToast('Đã bỏ ly ra khỏi giỏ');
  }, [showToast]);

  const clearCart = useCallback(() => {
    setCart([]);
    setCouponCode('');
    setCouponError(null);
    setQuotePreview(null);
  }, []);

  const requestQuotePreview = useCallback(async (
    items: CartItem[],
    code: string,
    kind: 'DELIVERY' | 'PICKUP'
  ): Promise<{ ok: true; totals: QuotePreviewTotals } | { ok: false; code?: string; message: string }> => {
    const seq = ++previewSeqRef.current;
    const payloadItems = items.map(item => ({
      productId: item.productId,
      variantId: item.variantId || item.customization.variantId || (item.customization.size === 'L' ? 'var_l' : 'var_m'),
      optionIds: item.optionIds || item.customization.optionIds || [],
      quantity: item.quantity,
    }));

    const res = await apiRequest<{ totals?: QuotePreviewTotals }>('/api/v1/pricing/preview', {
      method: 'POST',
      body: {
        items: payloadItems,
        couponCode: code || null,
        channel: 'WEB',
        fulfillment: { kind },
      },
    });

    if (seq !== previewSeqRef.current) {
      return { ok: false, message: '' };
    }

    if (res.ok && res.data?.totals) {
      setQuotePreview(res.data.totals);
      setCouponError(null);
      return { ok: true, totals: res.data.totals };
    }

    setQuotePreview(null);
    const message = res.error?.message || 'Mã ưu đãi không hợp lệ hoặc chưa đủ điều kiện.';
    setCouponError(message);
    return { ok: false, code: res.error?.code, message };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    if (!couponCode || cart.length === 0) {
      previewSeqRef.current += 1;
      setQuotePreview(null);
      setCouponError(null);
      return;
    }
    void requestQuotePreview(cart, couponCode, fulfillmentKind).then(result => {
      if (!result.ok && result.message && (
        result.code === 'COUPON_NOT_FOUND' ||
        result.code === 'COUPON_MEMBER_REQUIRED' ||
        result.code === 'COUPON_PER_CUSTOMER_LIMIT_REACHED'
      )) {
        setCouponCode('');
        setCouponError(null);
      }
    });
  }, [hydrated, cart, couponCode, fulfillmentKind, requestQuotePreview]);

  const applyCoupon = useCallback(async (code: string): Promise<boolean> => {
    const clean = code.trim().toUpperCase();
    if (!clean || clean.length < 3 || !/^[A-Z0-9_-]+$/.test(clean)) {
      showToast('Mã ưu đãi không hợp lệ.');
      return false;
    }

    if (cart.length === 0) {
      setCouponCode(clean);
      setCouponError(null);
      showToast(`Đã lưu mã "${clean}". Thêm món vào giỏ để áp dụng giảm giá.`);
      return true;
    }

    setIsApplyingCoupon(true);
    try {
      const result = await requestQuotePreview(cart, clean, fulfillmentKind);
      if (result.ok) {
        setCouponCode(clean);
        const totalSaved = (result.totals.discount || 0) + (result.totals.deliveryDiscount || 0);
        showToast(
          totalSaved > 0
            ? `Đã áp dụng mã "${clean}" (-${totalSaved.toLocaleString('vi-VN')} ₫)`
            : `Đã áp dụng mã "${clean}"`
        );
        return true;
      }

      if (result.message) {
        showToast(result.message);
      }
      if (result.code === 'COUPON_NOT_ELIGIBLE') {
        setCouponCode(clean);
      } else {
        setCouponCode('');
        setCouponError(null);
      }
      return false;
    } finally {
      setIsApplyingCoupon(false);
    }
  }, [cart, fulfillmentKind, requestQuotePreview, showToast]);

  const removeCoupon = useCallback(() => {
    previewSeqRef.current += 1;
    setCouponCode('');
    setCouponError(null);
    setQuotePreview(null);
    showToast('Đã gỡ mã ưu đãi');
  }, [showToast]);

  // Calculate quote totals (uses backend preview when coupon is applied; local estimate otherwise)
  const localSubtotal = cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const localDeliveryFee =
    !settings || cart.length === 0 || fulfillmentKind === 'PICKUP' ||
    (settings.freeDeliveryThreshold !== null && localSubtotal >= settings.freeDeliveryThreshold)
      ? 0
      : settings.deliveryFeeVnd;

  const hasValidPreview = Boolean(quotePreview && couponCode && !couponError);
  const subtotal = hasValidPreview ? quotePreview!.subtotal : localSubtotal;
  const discount = hasValidPreview ? quotePreview!.discount : 0;
  const deliveryDiscount = hasValidPreview ? quotePreview!.deliveryDiscount : 0;
  const deliveryFee = hasValidPreview ? quotePreview!.deliveryFee : localDeliveryFee;
  const total = hasValidPreview ? quotePreview!.total : Math.max(0, localSubtotal + localDeliveryFee);

  const totals: QuoteTotals = useMemo(() => ({
    subtotal,
    discount,
    deliveryDiscount,
    deliveryFee,
    total,
    couponCode: couponCode || undefined
  }), [subtotal, discount, deliveryDiscount, deliveryFee, total, couponCode]);

  const contextValue = useMemo(() => ({
    cart,
    cartCount,
    isCartOpen,
    setIsCartOpen,
    toggleCart,
    activeItemForCustomizer,
    openCustomizer,
    closeCustomizer,
    addToCart,
    updateQuantity,
    removeLine,
    clearCart,
    couponCode,
    couponError,
    isApplyingCoupon,
    fulfillmentKind,
    setFulfillmentKind,
    applyCoupon,
    removeCoupon,
    totals,
    toastMessage,
    showToast
  }), [
    cart, cartCount, isCartOpen, toggleCart, activeItemForCustomizer, openCustomizer,
    closeCustomizer, addToCart, updateQuantity, removeLine, clearCart, couponCode,
    couponError, isApplyingCoupon, fulfillmentKind, setFulfillmentKind,
    applyCoupon, removeCoupon, totals, toastMessage, showToast
  ]);

  return (
    <CartContext.Provider value={contextValue}>
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
}
