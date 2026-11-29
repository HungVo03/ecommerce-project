'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  Check,
  Clock,
  Coffee,
  Copy,
  Crown,
  Gift,
  PackageSearch,
  Search,
  ShoppingBag,
  Tag,
  Ticket,
  Truck,
  X,
} from 'lucide-react';
import { apiRequest } from '../../../lib/api';
import { useStaffAuth } from '../../../context/StaffAuthContext';
import { useCart } from '../../../context/CartContext';
import { LucianSlidingTabs, type SlidingTabOption } from './lucian/LucianSlidingTabs';

type MemberTier = 'MEMBER' | 'SILVER' | 'GOLD' | 'DIAMOND';
type CouponFilter = 'ALL' | 'PERCENT' | 'FIXED_AMOUNT' | 'FREE_SHIPPING' | 'EXCLUSIVE';

interface MemberProfileSummary {
  tier: MemberTier;
  orderCount: number;
  nextTier: MemberTier | null;
  nextTierThreshold: number | null;
}

interface MemberCouponConditions {
  minOrderVnd: number | null;
  minQuantity: number | null;
  allowedChannels: string[] | null;
  allowedFulfillment: string[] | null;
  timeSchedule?: {
    daysOfWeek?: number[];
    startTime?: string;
    endTime?: string;
  } | null;
}

interface MemberCoupon {
  id: string;
  code: string;
  title: string;
  description: string | null;
  startsAt?: string | null;
  endsAt: string | null;
  maxUsagePerCustomer?: number | null;
  remainingUsage?: number | null;
  audience?: string;
  conditions?: MemberCouponConditions;
  reward?: {
    rewardType?: string;
    percentBasisPoints?: number;
    amountVnd?: number;
    maxDiscountVnd?: number;
    shippingDiscountMaxVnd?: number;
  };
}

interface MemberCouponsResponse {
  member?: MemberProfileSummary;
  items: MemberCoupon[];
}

const TIER_META: Record<
  MemberTier,
  {
    label: string;
    subtitle: string;
    badgeClass: string;
    barColor: string;
    threshold: number;
    shortName: string;
  }
> = {
  MEMBER: {
    label: 'Hội viên Cưng',
    subtitle: 'Khởi đầu hành trình thưởng trà',
    badgeClass: 'bg-white/10 text-[#FAF8F5] border-white/15',
    barColor: '#D99B52',
    threshold: 0,
    shortName: 'Cưng',
  },
  SILVER: {
    label: 'Hạng Bạc · Silver',
    subtitle: 'Đặc quyền ưu đãi thân thiết',
    badgeClass: 'bg-white/15 text-[#EFE9DE] border-white/25',
    barColor: '#D6D3CD',
    threshold: 3,
    shortName: 'Bạc',
  },
  GOLD: {
    label: 'Hạng Vàng · Gold',
    subtitle: 'Ưu tiên mã giảm giá định kỳ',
    badgeClass: 'bg-[#D99B52]/20 text-[#F3D9B1] border-[#D99B52]/35',
    barColor: '#E3B06B',
    threshold: 10,
    shortName: 'Vàng',
  },
  DIAMOND: {
    label: 'Kim Cương · Diamond',
    subtitle: 'Đặc quyền tối đa từ Cưng Tea',
    badgeClass: 'bg-[#4CC38A]/20 text-[#D1FAE5] border-[#4CC38A]/35',
    barColor: '#4CC38A',
    threshold: 25,
    shortName: 'Kim cương',
  },
};

const TIER_MILESTONES: Array<{ tier: MemberTier; label: string; orders: number }> = [
  { tier: 'MEMBER', label: 'Hội viên', orders: 0 },
  { tier: 'SILVER', label: 'Bạc', orders: 3 },
  { tier: 'GOLD', label: 'Vàng', orders: 10 },
  { tier: 'DIAMOND', label: 'Kim cương', orders: 25 },
];

function formatCompactVnd(amount: number): string {
  if (amount >= 1000 && amount % 1000 === 0) {
    return `${amount / 1000}K`;
  }
  return `${amount.toLocaleString('vi-VN')} ₫`;
}

function getAudienceLabel(audience?: string): { text: string; highlight: boolean } {
  switch (audience) {
    case 'SPECIFIC_CUSTOMERS':
      return { text: 'Tặng riêng bạn', highlight: true };
    case 'MEMBERSHIP_TIER':
      return { text: 'Đặc quyền hạng thẻ', highlight: true };
    case 'NEW_CUSTOMER':
      return { text: 'Quà bạn mới', highlight: false };
    default:
      return { text: 'Hội viên', highlight: false };
  }
}

function getRewardBadge(reward?: MemberCoupon['reward']): {
  primary: string;
  sublabel: string;
  stubClass: string;
} {
  if (reward?.rewardType === 'PERCENT' && reward.percentBasisPoints) {
    const percent = reward.percentBasisPoints / 100;
    return {
      primary: `-${percent}%`,
      sublabel: reward.maxDiscountVnd
        ? `Tối đa ${formatCompactVnd(reward.maxDiscountVnd)}`
        : 'Giảm theo đơn',
      stubClass: 'bg-[#2B231D] text-[#FAF8F5] dark:bg-[#262421] dark:text-[#EFE9DE]',
    };
  }
  if (reward?.rewardType === 'FIXED_AMOUNT' && reward.amountVnd) {
    return {
      primary: `-${formatCompactVnd(reward.amountVnd)}`,
      sublabel: 'Giảm trực tiếp',
      stubClass: 'bg-[#1E3F32] text-[#FAF8F5] dark:bg-[#193329] dark:text-[#EFE9DE]',
    };
  }
  if (reward?.rewardType === 'FREE_SHIPPING') {
    return {
      primary: 'Freeship',
      sublabel: 'Miễn phí giao',
      stubClass: 'bg-[#8A5200] text-[#FAF8F5] dark:bg-[#7A4808] dark:text-[#EFE9DE]',
    };
  }
  return {
    primary: 'Ưu đãi',
    sublabel: 'Đặc quyền',
    stubClass: 'bg-[#2B231D] text-[#FAF8F5] dark:bg-[#262421] dark:text-[#EFE9DE]',
  };
}

/** Standalone Member Lounge synchronized with Storefront Warm Aesthetic & Lucian #039. */
export default function CustomerPortal() {
  const { actor } = useStaffAuth();
  const {
    cartCount,
    totals,
    couponCode: activeCartCoupon,
    applyCoupon,
    removeCoupon,
    setIsCartOpen,
    showToast,
  } = useCart();

  const [coupons, setCoupons] = useState<MemberCoupon[]>([]);
  const [member, setMember] = useState<MemberProfileSummary>({
    tier: 'MEMBER',
    orderCount: 0,
    nextTier: 'SILVER',
    nextTierThreshold: 3,
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [codeInput, setCodeInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<CouponFilter>('ALL');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const vaultSectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    let active = true;
    void apiRequest<MemberCouponsResponse>('/api/v1/pricing/member/coupons').then(result => {
      if (!active) return;
      if (result.ok && result.data) {
        setCoupons(result.data.items || []);
        if (result.data.member) {
          setMember(result.data.member);
        }
      } else {
        setError(result.error?.message || 'Không tải được ưu đãi hội viên');
      }
      setLoading(false);
    });
    return () => {
      active = false;
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const handleUseCoupon = async (rawCode: string) => {
    const clean = rawCode.trim().toUpperCase();
    if (!clean) return;
    if (await applyCoupon(clean)) {
      setCodeInput('');
      setIsCartOpen(true);
    }
  };

  const handleCopyCode = (code: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(code);
    }
    setCopiedCode(code);
    showToast(`Đã sao chép mã ${code}`);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopiedCode(null), 2400);
  };

  const filterCounts = useMemo(() => {
    const counts: Record<CouponFilter, number> = {
      ALL: coupons.length,
      PERCENT: 0,
      FIXED_AMOUNT: 0,
      FREE_SHIPPING: 0,
      EXCLUSIVE: 0,
    };
    for (const c of coupons) {
      if (c.reward?.rewardType === 'PERCENT') counts.PERCENT += 1;
      if (c.reward?.rewardType === 'FIXED_AMOUNT') counts.FIXED_AMOUNT += 1;
      if (c.reward?.rewardType === 'FREE_SHIPPING') counts.FREE_SHIPPING += 1;
      if (c.audience === 'SPECIFIC_CUSTOMERS' || c.audience === 'MEMBERSHIP_TIER') {
        counts.EXCLUSIVE += 1;
      }
    }
    return counts;
  }, [coupons]);

  const filteredCoupons = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return coupons.filter(c => {
      if (activeFilter === 'PERCENT' && c.reward?.rewardType !== 'PERCENT') return false;
      if (activeFilter === 'FIXED_AMOUNT' && c.reward?.rewardType !== 'FIXED_AMOUNT') return false;
      if (activeFilter === 'FREE_SHIPPING' && c.reward?.rewardType !== 'FREE_SHIPPING') return false;
      if (
        activeFilter === 'EXCLUSIVE' &&
        c.audience !== 'SPECIFIC_CUSTOMERS' &&
        c.audience !== 'MEMBERSHIP_TIER'
      ) {
        return false;
      }
      if (!q) return true;
      return (
        c.code.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q) ||
        (c.description || '').toLowerCase().includes(q)
      );
    });
  }, [coupons, activeFilter, searchQuery]);

  const tierMeta = TIER_META[member.tier] || TIER_META.MEMBER;
  const progressPct = member.nextTierThreshold
    ? Math.min(100, Math.round((member.orderCount / member.nextTierThreshold) * 100))
    : 100;
  const ordersRemaining = member.nextTierThreshold
    ? Math.max(0, member.nextTierThreshold - member.orderCount)
    : 0;

  const filterTabs: SlidingTabOption<CouponFilter>[] = [
    { id: 'ALL', label: `Tất cả (${filterCounts.ALL})` },
    { id: 'PERCENT', label: `Giảm % (${filterCounts.PERCENT})` },
    { id: 'FIXED_AMOUNT', label: `Giảm tiền (${filterCounts.FIXED_AMOUNT})` },
    { id: 'FREE_SHIPPING', label: `Freeship (${filterCounts.FREE_SHIPPING})` },
    { id: 'EXCLUSIVE', label: `Đặc quyền (${filterCounts.EXCLUSIVE})` },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12 space-y-10">
      {/* SECTION 1: DIGITAL MEMBERSHIP CARD + QUICK COMMAND & METRICS */}
      <section aria-label="Thẻ hội viên và thao tác nhanh" className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left 7 Cols: Tactile Membership Card (Warm neutral dark card, no blobs/gradients) */}
        <div className="lg:col-span-7 rounded-[16px] bg-[#231E1A] dark:bg-[#1C1A18] border border-[#382F28] dark:border-[rgba(239,233,222,0.10)] text-[#FAF8F5] dark:text-[#EFE9DE] p-6 sm:p-8 flex flex-col justify-between gap-6 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
          {/* Card Top Row */}
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-xs text-[#C7B9A7] dark:text-[#AAA398] font-normal">
                <span className="w-1.5 h-1.5 rounded-full bg-[#D99B52]" />
                <span>Thẻ hội viên Cưng Tea Club</span>
              </div>
              <h1 className="font-brand text-3xl sm:text-4xl font-normal tracking-tight text-[#FAF8F5] dark:text-[#EFE9DE] leading-tight">
                {actor?.displayName || 'Hội viên Cưng Tea'}
              </h1>
              {actor?.username && (
                <p className="text-xs text-[#AAA398] font-mono">@{actor.username}</p>
              )}
            </div>

            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] text-xs font-medium border ${tierMeta.badgeClass}`}
            >
              <Crown className="w-4 h-4 stroke-[1.5] text-[#D99B52]" />
              <span>{tierMeta.label}</span>
            </span>
          </div>

          {/* Tier Progression & Milestones */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-[#C7B9A7] dark:text-[#AAA398]">{tierMeta.subtitle}</span>
              <span className="font-medium text-[#FAF8F5] dark:text-[#EFE9DE] price">
                {member.nextTierThreshold
                  ? `${member.orderCount} / ${member.nextTierThreshold} đơn`
                  : `${member.orderCount} đơn đã hoàn thành`}
              </span>
            </div>

            <div className="h-2 w-full rounded-[4px] bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-[4px] transition-[width] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{
                  width: `${Math.max(progressPct > 0 ? 8 : 0, progressPct)}%`,
                  backgroundColor: tierMeta.barColor,
                }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <p className="text-[#C7B9A7] dark:text-[#8A847A]">
                {member.nextTier && ordersRemaining > 0
                  ? `Còn ${ordersRemaining} đơn để lên ${TIER_META[member.nextTier].label}`
                  : 'Đang ở hạng đặc quyền cao nhất của Trà Sữa Cưng'}
              </p>

              <div className="hidden sm:flex items-center gap-3 text-[11px] font-mono text-[#8A847A]">
                {TIER_MILESTONES.map(m => {
                  const reached = member.orderCount >= m.orders;
                  return (
                    <span
                      key={m.tier}
                      className={reached ? 'text-[#D99B52]' : 'text-[#8A847A]'}
                    >
                      {m.label} ({m.orders})
                    </span>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Card Bottom Actions — 1-Tap Flow */}
          <div className="pt-5 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                href="/menu"
                className="inline-flex items-center gap-2 rounded-[10px] bg-[#FAF8F5] hover:bg-[#EFE9DE] text-[#1A1410] px-4 h-10 text-xs font-medium transition-colors active:scale-[0.98]"
              >
                <Coffee className="w-4 h-4 stroke-[1.5]" />
                <span>Đặt món ngay</span>
                <ArrowUpRight className="w-4 h-4 stroke-[1.5]" />
              </Link>
              <button
                type="button"
                onClick={() => setIsCartOpen(true)}
                className="inline-flex items-center gap-2 rounded-[10px] bg-white/8 hover:bg-white/14 text-[#FAF8F5] border border-white/12 px-4 h-10 text-xs font-medium transition-colors cursor-pointer active:scale-[0.98]"
              >
                <ShoppingBag className="w-4 h-4 stroke-[1.5]" />
                <span>{cartCount > 0 ? `Giỏ hàng (${cartCount} ly)` : 'Mở giỏ hàng'}</span>
              </button>
              <Link
                href="/tracking"
                className="inline-flex items-center gap-1.5 rounded-[10px] text-[#C7B9A7] hover:text-[#FAF8F5] hover:bg-white/8 px-3 h-10 text-xs font-medium transition-colors"
              >
                <PackageSearch className="w-4 h-4 stroke-[1.5]" />
                <span>Tra cứu đơn</span>
              </Link>
            </div>

            <span className="inline-flex items-center gap-1.5 text-xs text-[#4CC38A] font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-[#4CC38A]" />
              <span>Đang kích hoạt</span>
            </span>
          </div>
        </div>

        {/* Right 5 Cols: Quick Redeem + 3 Uniform Interactive KPIs */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          {/* Quick Coupon Redeem */}
          <div className="rounded-[16px] bg-white dark:bg-[#1C1A18] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)] p-5 sm:p-6 flex-1 flex flex-col justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-sm font-medium text-[#2B231D] dark:text-[#EFE9DE]">
                  <Ticket className="w-4 h-4 stroke-[1.5] text-[#7A7067] dark:text-[#AAA398]" />
                  <span>Áp dụng nhanh mã ưu đãi</span>
                </span>
                {activeCartCoupon && (
                  <span className="inline-flex items-center gap-1 text-xs font-mono text-[#16A34A] dark:text-[#4CC38A] bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/40 px-2.5 py-0.5 rounded-[6px]">
                    <Check className="w-3.5 h-3.5 stroke-[1.5]" />
                    <span>{activeCartCoupon}</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-[#5C534B] dark:text-[#AAA398] leading-relaxed">
                Nhập mã được tặng để gắn sẵn vào giỏ hàng, điều kiện áp dụng tự động kiểm tra khi báo giá.
              </p>
            </div>

            <form
              onSubmit={e => {
                e.preventDefault();
                void handleUseCoupon(codeInput);
              }}
              className="flex gap-2"
            >
              <label className="sr-only" htmlFor="member-coupon">
                Mã ưu đãi hội viên
              </label>
              <input
                id="member-coupon"
                value={codeInput}
                onChange={e => setCodeInput(e.target.value.toUpperCase())}
                placeholder="Nhập mã, ví dụ SWISS10"
                className="flex-1 min-w-0 h-10 rounded-[10px] bg-[#FAF8F5] dark:bg-[#262421] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.12)] focus:border-[#2B231D] dark:focus:border-[#D99B52] px-3.5 text-xs font-mono uppercase tracking-wider outline-none transition-colors"
              />
              <button
                type="submit"
                disabled={!codeInput.trim()}
                className="h-10 rounded-[10px] bg-[#2B231D] dark:bg-[#EFE9DE] hover:bg-[#1A1410] dark:hover:bg-[#F7F3EC] disabled:opacity-40 text-[#FAF8F5] dark:text-[#161513] px-4 text-xs font-medium transition-colors cursor-pointer shrink-0 active:scale-[0.98]"
              >
                Áp dụng
              </button>
            </form>

            {activeCartCoupon && (
              <div className="flex items-center justify-between gap-2 rounded-[10px] bg-[#FAF8F5] dark:bg-[#262421] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)] px-3.5 py-2 text-xs">
                <span className="text-[#5C534B] dark:text-[#AAA398] truncate">
                  Đang gắn mã <strong className="font-mono font-medium text-[#2B231D] dark:text-[#EFE9DE]">{activeCartCoupon}</strong>
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsCartOpen(true)}
                    className="font-medium text-[#1E3F32] dark:text-[#D99B52] hover:underline cursor-pointer"
                  >
                    Mở giỏ
                  </button>
                  <button
                    type="button"
                    onClick={removeCoupon}
                    aria-label="Gỡ mã ưu đãi khỏi giỏ hàng"
                    className="p-1 rounded-[6px] text-[#7A7067] hover:text-[#DC2626] dark:hover:text-[#E5484D] transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4 stroke-[1.5]" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* 3 Interactive Compact KPI Cards */}
          <div className="grid grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => vaultSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              className="text-left rounded-[12px] bg-white dark:bg-[#1C1A18] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)] hover:border-[#2B231D] dark:hover:border-[rgba(239,233,222,0.22)] p-4 transition-colors cursor-pointer"
            >
              <p className="text-xs text-[#5C534B] dark:text-[#AAA398]">Ưu đãi có sẵn</p>
              <p className="mt-1.5 text-2xl font-medium text-[#2B231D] dark:text-[#EFE9DE] price leading-none">
                {loading ? '—' : coupons.length}
              </p>
              <p className="text-[11px] text-[#7A7067] dark:text-[#8A847A] mt-1.5">mã khả dụng</p>
            </button>

            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              className="text-left rounded-[12px] bg-white dark:bg-[#1C1A18] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)] hover:border-[#D99B52] dark:hover:border-[#D99B52] p-4 transition-colors cursor-pointer"
            >
              <p className="text-xs text-[#5C534B] dark:text-[#AAA398]">Trong giỏ</p>
              <p className="mt-1.5 text-2xl font-medium text-[#D97706] dark:text-[#D99B52] price leading-none">
                {cartCount}
              </p>
              <p className="text-[11px] text-[#7A7067] dark:text-[#8A847A] mt-1.5 truncate price">
                {totals.subtotal > 0 ? `${totals.subtotal.toLocaleString('vi-VN')} ₫` : 'Chưa chọn món'}
              </p>
            </button>

            <Link
              href="/tracking"
              className="text-left rounded-[12px] bg-white dark:bg-[#1C1A18] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)] hover:border-[#2B231D] dark:hover:border-[rgba(239,233,222,0.22)] p-4 transition-colors"
            >
              <p className="text-xs text-[#5C534B] dark:text-[#AAA398]">Đơn đã đặt</p>
              <p className="mt-1.5 text-2xl font-medium text-[#16A34A] dark:text-[#4CC38A] price leading-none">
                {loading ? '—' : member.orderCount}
              </p>
              <p className="text-[11px] text-[#7A7067] dark:text-[#8A847A] mt-1.5">đơn tích lũy</p>
            </Link>
          </div>
        </div>
      </section>

      {/* SECTION 2: VOUCHER VAULT WITH LUCIAN #039 SLIDING FILTER TABS */}
      <section ref={vaultSectionRef} aria-label="Kho ưu đãi hội viên" className="space-y-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-[#7A7067] dark:text-[#D99B52]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#D99B52]" />
              <span>Kho đặc quyền của bạn</span>
            </div>
            <h2 className="font-brand text-2xl sm:text-3xl font-normal text-[#2B231D] dark:text-[#EFE9DE]">
              Ưu đãi hội viên khả dụng
            </h2>
          </div>

          <div className="relative w-full md:w-64">
            <Search className="w-4 h-4 stroke-[1.5] text-[#7A7067] dark:text-[#8A847A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Tìm mã hoặc tên ưu đãi"
              aria-label="Tìm mã ưu đãi"
              className="w-full h-10 rounded-[10px] bg-white dark:bg-[#1C1A18] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.12)] focus:border-[#2B231D] dark:focus:border-[#D99B52] pl-10 pr-3.5 text-xs outline-none transition-colors"
            />
          </div>
        </div>

        {/* Lucian #039 Sliding Pill Filter Bar */}
        <LucianSlidingTabs
          tabs={filterTabs}
          value={activeFilter}
          onChange={setActiveFilter}
          ariaLabel="Lọc ưu đãi hội viên"
        />

        {/* Loading State */}
        {loading && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[0, 1, 2, 3].map(idx => (
              <div
                key={idx}
                className="h-44 rounded-[16px] bg-white dark:bg-[#1C1A18] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)]"
              />
            ))}
          </div>
        )}

        {/* Error State */}
        {error && (
          <div
            role="alert"
            className="rounded-[12px] border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 px-5 py-4 text-xs text-rose-800 dark:text-[#E5484D]"
          >
            {error}
          </div>
        )}

        {/* Empty State */}
        {!loading && !error && filteredCoupons.length === 0 && (
          <div className="rounded-[16px] bg-white dark:bg-[#1C1A18] border border-dashed border-[#D8CFC2] dark:border-[rgba(239,233,222,0.14)] p-10 text-center space-y-3">
            <div className="w-11 h-11 rounded-[10px] bg-[#F0EBE1] dark:bg-[#262421] text-[#7A7067] dark:text-[#AAA398] flex items-center justify-center mx-auto">
              <Gift className="w-5 h-5 stroke-[1.5]" />
            </div>
            <h3 className="text-base font-medium text-[#2B231D] dark:text-[#EFE9DE]">
              {coupons.length === 0 ? 'Hiện chưa có ưu đãi khả dụng' : 'Không tìm thấy mã phù hợp'}
            </h3>
            <p className="text-xs text-[#5C534B] dark:text-[#AAA398] max-w-sm mx-auto">
              {coupons.length === 0
                ? 'Các mã ưu đãi mới dành riêng cho hội viên sẽ tự động xuất hiện tại đây.'
                : 'Thử đổi bộ lọc hoặc xóa từ khóa tìm kiếm để xem toàn bộ ưu đãi của bạn.'}
            </p>
            {coupons.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setActiveFilter('ALL');
                  setSearchQuery('');
                }}
                className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#2B231D] dark:bg-[#EFE9DE] text-[#FAF8F5] dark:text-[#161513] px-4 h-9 text-xs font-medium cursor-pointer"
              >
                Xem tất cả ({coupons.length})
              </button>
            )}
          </div>
        )}

        {/* Perforated Artisan Ticket-Stub Grid */}
        {!loading && !error && filteredCoupons.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
            {filteredCoupons.map(coupon => {
              const rewardBadge = getRewardBadge(coupon.reward);
              const audience = getAudienceLabel(coupon.audience);
              const isApplied = activeCartCoupon?.toUpperCase() === coupon.code.toUpperCase();
              const isCopied = copiedCode === coupon.code;
              const minOrderVnd = coupon.conditions?.minOrderVnd ?? null;
              const minQuantity = coupon.conditions?.minQuantity ?? null;
              const shortfallVnd =
                cartCount > 0 && minOrderVnd && totals.subtotal < minOrderVnd
                  ? minOrderVnd - totals.subtotal
                  : 0;
              const cartEligible =
                cartCount > 0 &&
                (!minOrderVnd || totals.subtotal >= minOrderVnd) &&
                (!minQuantity || cartCount >= minQuantity);

              return (
                <article
                  key={coupon.id}
                  className={`group relative flex flex-col sm:flex-row rounded-[16px] bg-white dark:bg-[#1C1A18] border transition-colors duration-200 overflow-hidden ${
                    isApplied
                      ? 'border-[#16A34A] dark:border-[#4CC38A]'
                      : 'border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)] hover:border-[#C58F49]/70 dark:hover:border-[rgba(239,233,222,0.20)]'
                  }`}
                >
                  {/* Left Perforated Reward Ticket Stub */}
                  <div
                    className={`relative sm:w-36 shrink-0 p-5 flex sm:flex-col items-center sm:items-start justify-between gap-2 ${rewardBadge.stubClass}`}
                  >
                    <span
                      className={`text-[11px] font-medium px-2.5 py-0.5 rounded-[6px] ${
                        audience.highlight
                          ? 'bg-[#D99B52]/25 text-[#F3D9B1]'
                          : 'bg-white/12 text-white/90'
                      }`}
                    >
                      {audience.text}
                    </span>

                    <div className="sm:my-auto text-right sm:text-left">
                      <p className="text-2xl font-medium tracking-tight leading-none price">
                        {rewardBadge.primary}
                      </p>
                      <p className="text-xs opacity-80 mt-1.5">{rewardBadge.sublabel}</p>
                    </div>

                    {/* Perforation Seam & Semicircular Notches */}
                    <div
                      aria-hidden="true"
                      className="hidden sm:block absolute top-3 bottom-3 right-0 border-r border-dashed border-white/20"
                    />
                    <div
                      aria-hidden="true"
                      className="hidden sm:block absolute -top-2.5 -right-2.5 w-5 h-5 rounded-full bg-[#FAF8F5] dark:bg-[#161513]"
                    />
                    <div
                      aria-hidden="true"
                      className="hidden sm:block absolute -bottom-2.5 -right-2.5 w-5 h-5 rounded-full bg-[#FAF8F5] dark:bg-[#161513]"
                    />
                  </div>

                  {/* Right Ticket Body */}
                  <div className="flex-1 p-5 flex flex-col justify-between gap-4 min-w-0">
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-base font-medium text-[#2B231D] dark:text-[#EFE9DE] leading-snug">
                          {coupon.title}
                        </h3>
                        <span className="shrink-0 font-mono text-xs font-medium px-2.5 py-1 rounded-[6px] bg-[#F0EBE1] dark:bg-[#262421] text-[#2B231D] dark:text-[#EFE9DE] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.12)]">
                          {coupon.code}
                        </span>
                      </div>

                      {coupon.description && (
                        <p className="text-xs text-[#5C534B] dark:text-[#AAA398] leading-relaxed line-clamp-2">
                          {coupon.description}
                        </p>
                      )}

                      {/* Validity & Conditions */}
                      <div className="space-y-2 pt-0.5 text-xs">
                        <div className="flex items-center gap-2 text-[#5C534B] dark:text-[#AAA398]">
                          <Clock className="w-4 h-4 stroke-[1.5] text-[#7A7067] dark:text-[#8A847A] shrink-0" />
                          <span>
                            {coupon.startsAt && coupon.endsAt
                              ? `Hiệu lực: ${new Date(coupon.startsAt).toLocaleDateString('vi-VN')} – ${new Date(coupon.endsAt).toLocaleDateString('vi-VN')}`
                              : coupon.endsAt
                                ? `Hạn sử dụng: ${new Date(coupon.endsAt).toLocaleDateString('vi-VN')}`
                                : 'Không giới hạn thời gian'}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] bg-[#FAF8F5] dark:bg-[#262421] text-[#5C534B] dark:text-[#AAA398] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.10)] price">
                            <Tag className="w-3.5 h-3.5 stroke-[1.5] text-[#7A7067] dark:text-[#8A847A]" />
                            {minOrderVnd ? `Đơn từ ${minOrderVnd.toLocaleString('vi-VN')} ₫` : 'Mọi giá trị đơn'}
                          </span>
                          {minQuantity ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-[6px] bg-[#FAF8F5] dark:bg-[#262421] text-[#5C534B] dark:text-[#AAA398] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.10)]">
                              Từ {minQuantity} ly
                            </span>
                          ) : null}
                          {(coupon.reward?.maxDiscountVnd || coupon.reward?.shippingDiscountMaxVnd) ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-[6px] bg-[#FAF8F5] dark:bg-[#262421] text-[#5C534B] dark:text-[#AAA398] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.10)] price">
                              Giảm tối đa {(coupon.reward.maxDiscountVnd || coupon.reward.shippingDiscountMaxVnd || 0).toLocaleString('vi-VN')} ₫
                            </span>
                          ) : null}
                          {coupon.conditions?.allowedFulfillment?.length === 1 && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] bg-[#FAF8F5] dark:bg-[#262421] text-[#5C534B] dark:text-[#AAA398] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.10)]">
                              <Truck className="w-3.5 h-3.5 stroke-[1.5] text-[#7A7067] dark:text-[#8A847A]" />
                              {coupon.conditions.allowedFulfillment[0] === 'DELIVERY' ? 'Giao hàng' : 'Nhận tại quầy'}
                            </span>
                          )}
                          {coupon.conditions?.allowedChannels?.length === 1 && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-[6px] bg-[#FAF8F5] dark:bg-[#262421] text-[#5C534B] dark:text-[#AAA398] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.10)]">
                              {coupon.conditions.allowedChannels[0] === 'WEB' ? 'Đặt online' : 'Tại quầy POS'}
                            </span>
                          )}
                          {coupon.conditions?.timeSchedule?.startTime && coupon.conditions?.timeSchedule?.endTime && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-[6px] bg-[#FAF8F5] dark:bg-[#262421] text-[#5C534B] dark:text-[#AAA398] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.10)]">
                              Khung giờ {coupon.conditions.timeSchedule.startTime} – {coupon.conditions.timeSchedule.endTime}
                            </span>
                          )}
                          {coupon.maxUsagePerCustomer ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-[6px] bg-[#FAF8F5] dark:bg-[#262421] text-[#5C534B] dark:text-[#AAA398] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.10)]">
                              Tối đa {coupon.maxUsagePerCustomer} lần/khách
                            </span>
                          ) : null}
                        </div>
                      </div>

                      {/* Smart Live Cart Compatibility Hint */}
                      {cartCount > 0 && (
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span
                            className={`font-medium ${
                              cartEligible
                                ? 'text-[#16A34A] dark:text-[#4CC38A]'
                                : 'text-[#D97706] dark:text-[#D99B52]'
                            }`}
                          >
                            {cartEligible
                              ? 'Sẵn sàng áp dụng cho giỏ hiện tại'
                              : shortfallVnd > 0
                                ? `Thêm ${shortfallVnd.toLocaleString('vi-VN')} ₫ để đủ điều kiện`
                                : minQuantity && cartCount < minQuantity
                                  ? `Thêm ${minQuantity - cartCount} ly nữa để đủ điều kiện`
                                  : 'Kiểm tra điều kiện khi báo giá'}
                          </span>
                          {!cartEligible && (
                            <Link
                              href="/menu"
                              className="text-xs font-medium text-[#2B231D] dark:text-[#EFE9DE] underline underline-offset-2 shrink-0"
                            >
                              Thêm món
                            </Link>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Ticket Footer Actions */}
                    <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#F0EBE1] dark:border-[rgba(239,233,222,0.08)]">
                      <button
                        type="button"
                        onClick={() => handleCopyCode(coupon.code)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5C534B] dark:text-[#AAA398] hover:text-[#2B231D] dark:hover:text-[#EFE9DE] px-2.5 h-9 rounded-[8px] hover:bg-[#F0EBE1] dark:hover:bg-[#262421] transition-colors cursor-pointer"
                      >
                        {isCopied ? (
                          <>
                            <Check className="w-4 h-4 stroke-[1.5] text-[#16A34A] dark:text-[#4CC38A]" />
                            <span className="text-[#16A34A] dark:text-[#4CC38A]">Đã chép</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-4 h-4 stroke-[1.5]" />
                            <span>Sao chép mã</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => (isApplied ? setIsCartOpen(true) : void handleUseCoupon(coupon.code))}
                        className={`inline-flex items-center gap-1.5 rounded-[10px] px-4 h-9 text-xs font-medium transition-colors cursor-pointer active:scale-[0.98] ${
                          isApplied
                            ? 'bg-[#16A34A] dark:bg-[#4CC38A] text-white dark:text-[#161513]'
                            : 'bg-[#2B231D] dark:bg-[#EFE9DE] hover:bg-[#1A1410] dark:hover:bg-[#F7F3EC] text-[#FAF8F5] dark:text-[#161513]'
                        }`}
                      >
                        {isApplied ? (
                          <>
                            <Check className="w-4 h-4 stroke-[1.5]" />
                            <span>Đang áp dụng</span>
                          </>
                        ) : (
                          <span>{cartCount > 0 ? 'Áp dụng ngay' : 'Lưu vào giỏ'}</span>
                        )}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* SECTION 3: QUICK DISCOVERY UTILITY STRIP */}
      <section aria-label="Lối tắt khám phá" className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Link
          href="/menu"
          className="group rounded-[16px] bg-white dark:bg-[#1C1A18] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)] hover:border-[#2B231D] dark:hover:border-[rgba(239,233,222,0.22)] p-5 flex items-center justify-between gap-4 transition-colors"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-[10px] bg-[#F0EBE1] dark:bg-[#262421] text-[#5C534B] dark:text-[#AAA398] flex items-center justify-center shrink-0">
              <Coffee className="w-4 h-4 stroke-[1.5]" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-[#2B231D] dark:text-[#EFE9DE] truncate">Thực đơn thủ công</p>
              <p className="text-xs text-[#7A7067] dark:text-[#8A847A] truncate">Trà sữa, trà trái cây &amp; cà phê</p>
            </div>
          </div>
          <ArrowUpRight className="w-4 h-4 stroke-[1.5] text-[#7A7067] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform duration-150 shrink-0" />
        </Link>

        <Link
          href="/tracking"
          className="group rounded-[16px] bg-white dark:bg-[#1C1A18] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)] hover:border-[#2B231D] dark:hover:border-[rgba(239,233,222,0.22)] p-5 flex items-center justify-between gap-4 transition-colors"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-[10px] bg-[#F0EBE1] dark:bg-[#262421] text-[#5C534B] dark:text-[#AAA398] flex items-center justify-center shrink-0">
              <PackageSearch className="w-4 h-4 stroke-[1.5]" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-[#2B231D] dark:text-[#EFE9DE] truncate">Tra cứu đơn hàng</p>
              <p className="text-xs text-[#7A7067] dark:text-[#8A847A] truncate">Theo dõi trạng thái pha chế</p>
            </div>
          </div>
          <ArrowUpRight className="w-4 h-4 stroke-[1.5] text-[#7A7067] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform duration-150 shrink-0" />
        </Link>

        <Link
          href="/uu-dai"
          className="group rounded-[16px] bg-white dark:bg-[#1C1A18] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)] hover:border-[#2B231D] dark:hover:border-[rgba(239,233,222,0.22)] p-5 flex items-center justify-between gap-4 transition-colors"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-[10px] bg-[#F0EBE1] dark:bg-[#262421] text-[#5C534B] dark:text-[#AAA398] flex items-center justify-center shrink-0">
              <Gift className="w-4 h-4 stroke-[1.5]" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-[#2B231D] dark:text-[#EFE9DE] truncate">Combo &amp; ưu đãi quán</p>
              <p className="text-xs text-[#7A7067] dark:text-[#8A847A] truncate">Đặt combo tiết kiệm 1 chạm</p>
            </div>
          </div>
          <ArrowUpRight className="w-4 h-4 stroke-[1.5] text-[#7A7067] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform duration-150 shrink-0" />
        </Link>
      </section>
    </div>
  );
}
