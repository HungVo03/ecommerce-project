'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Tag,
  Plus,
  Edit,
  Trash2,
  Check,
  AlertCircle,
  Search,
  Percent,
  Filter,
  Copy,
  RefreshCw,
  X,
  ArrowUpDown,
  CheckCircle2,
  Clock,
  DollarSign,
  Calculator,
  Info,
  Users,
  Smartphone,
  Store,
  Truck,
  LayoutGrid,
  List,
  FileText,
  Layers,
  BarChart3,
  ChevronRight,
  ChevronLeft,
  RotateCcw,
  Calendar,
  SlidersHorizontal,
} from 'lucide-react';
import { apiRequest } from '../../../lib/api';
import ModalPortal from '@/components/ModalPortal';
import { LucianSlidingTabs } from './lucian/LucianSlidingTabs';
import { LucianStretchySwitch } from './lucian/LucianStretchySwitch';
import { LucianUsageMeter } from './lucian/LucianUsageMeter';
import { LucianStorageMeter } from './lucian/LucianStorageMeter';

export type CouponRuleType = 'PERCENT' | 'FIXED' | 'FREE_SHIPPING';

export interface CouponRule {
  id: string;
  code: string;
  title?: string;
  description?: string;
  ruleType: CouponRuleType;
  discountPercent?: number;
  discountFixed?: number;
  percentBasisPoints?: number | null;
  amountVnd?: number | null;
  minSubtotal: number;
  maxDiscount?: number;
  usageLimit?: number | null;
  maxUsagePerCustomer?: number | null;
  usageCount: number;
  startsAt?: string | null;
  endsAt?: string | null;
  startsAtRaw?: string | null;
  endsAtRaw?: string | null;
  active: boolean;
  version?: number;
  targetConfig?: {
    audience: 'ALL' | 'NEW_CUSTOMER' | 'MEMBERSHIP_TIER' | 'SPECIFIC_CUSTOMERS';
    tiers?: string[];
    customerIds?: string[];
  };
  conditionRules?: {
    minSubtotalVnd?: number;
    minQuantity?: number;
    channels?: string[];
    fulfillmentKinds?: string[];
    applicableCategories?: string[];
    timeSchedule?: {
      startTime?: string;
      endTime?: string;
      daysOfWeek?: number[];
    };
  };
  rewardRules?: {
    rewardType: 'PERCENT' | 'FIXED_AMOUNT' | 'FREE_SHIPPING';
    percentBasisPoints?: number;
    amountVnd?: number;
    maxDiscountVnd?: number;
    shippingDiscountMaxVnd?: number;
  };
}

export interface PromotionsManagerProps {
  csrfToken?: string;
  onNotification?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const INITIAL_COUPONS: CouponRule[] = [
  {
    id: 'cp_1',
    code: 'TEA10',
    title: 'Ưu đãi trà sen thượng hạng 10%',
    ruleType: 'PERCENT',
    discountPercent: 10,
    percentBasisPoints: 1000,
    minSubtotal: 100000,
    maxDiscount: 50000,
    usageLimit: 500,
    maxUsagePerCustomer: 2,
    usageCount: 48,
    startsAt: '2026-01-01',
    endsAt: '2026-12-31',
    active: true,
    version: 1,
    description: 'Ưu đãi 10% cho toàn bộ thực đơn trà sen và thảo mộc',
    targetConfig: { audience: 'ALL' },
    conditionRules: {
      minSubtotalVnd: 100000,
      channels: ['WEB', 'POS'],
      fulfillmentKinds: ['DELIVERY', 'PICKUP'],
    },
    rewardRules: { rewardType: 'PERCENT', percentBasisPoints: 1000, maxDiscountVnd: 50000 },
  },
  {
    id: 'cp_2',
    code: 'CHAOBANMOI',
    title: 'Chào bạn mới — tặng 20.000 ₫',
    ruleType: 'FIXED',
    discountFixed: 20000,
    amountVnd: 20000,
    minSubtotal: 80000,
    usageLimit: 200,
    maxUsagePerCustomer: 1,
    usageCount: 112,
    startsAt: '2026-01-01',
    endsAt: '2026-12-31',
    active: true,
    version: 1,
    description: 'Tặng 20.000 ₫ cho khách hàng lần đầu trải nghiệm mua sắm',
    targetConfig: { audience: 'NEW_CUSTOMER' },
    conditionRules: { minSubtotalVnd: 80000, channels: ['WEB', 'POS'] },
    rewardRules: { rewardType: 'FIXED_AMOUNT', amountVnd: 20000 },
  },
  {
    id: 'cp_3',
    code: 'FREESHIP',
    title: 'Miễn phí giao hàng bán kính 5 km',
    ruleType: 'FREE_SHIPPING',
    discountFixed: 15000,
    amountVnd: 15000,
    minSubtotal: 120000,
    usageLimit: 300,
    maxUsagePerCustomer: 1,
    usageCount: 75,
    startsAt: '2026-01-01',
    endsAt: '2026-06-30',
    active: true,
    version: 1,
    description: 'Tài trợ 100% phí giao hàng tiêu chuẩn cho đơn từ 120.000 ₫',
    targetConfig: { audience: 'ALL' },
    conditionRules: { minSubtotalVnd: 120000, channels: ['WEB'], fulfillmentKinds: ['DELIVERY'] },
    rewardRules: { rewardType: 'FREE_SHIPPING', shippingDiscountMaxVnd: 15000 },
  },
  {
    id: 'cp_4',
    code: 'VIPGOLD',
    title: 'Đặc quyền hội viên Gold & Diamond',
    ruleType: 'PERCENT',
    discountPercent: 15,
    percentBasisPoints: 1500,
    minSubtotal: 150000,
    maxDiscount: 100000,
    usageLimit: 200,
    maxUsagePerCustomer: 3,
    usageCount: 26,
    startsAt: '2026-01-01',
    endsAt: '2026-12-31',
    active: true,
    version: 1,
    description: 'Chiết khấu 15% tối đa 100.000 ₫ cho khách hàng thân thiết',
    targetConfig: { audience: 'MEMBERSHIP_TIER', tiers: ['GOLD', 'DIAMOND'] },
    conditionRules: { minSubtotalVnd: 150000, channels: ['WEB', 'POS'] },
    rewardRules: { rewardType: 'PERCENT', percentBasisPoints: 1500, maxDiscountVnd: 100000 },
  },
  {
    id: 'cp_5',
    code: 'HAPPYTEA',
    title: 'Giờ vàng trà chiều 14:00–17:00',
    ruleType: 'PERCENT',
    discountPercent: 20,
    percentBasisPoints: 2000,
    minSubtotal: 90000,
    maxDiscount: 40000,
    usageLimit: 150,
    maxUsagePerCustomer: 1,
    usageCount: 128,
    startsAt: '2026-02-01',
    endsAt: '2026-12-31',
    active: true,
    version: 1,
    description: 'Giảm 20% mỗi buổi chiều từ 14:00 đến 17:00',
    targetConfig: { audience: 'ALL' },
    conditionRules: {
      minSubtotalVnd: 90000,
      channels: ['WEB', 'POS'],
      timeSchedule: { startTime: '14:00', endTime: '17:00' },
    },
    rewardRules: { rewardType: 'PERCENT', percentBasisPoints: 2000, maxDiscountVnd: 40000 },
  },
];

type ModalTab = 'GENERAL' | 'TARGET' | 'CONDITIONS' | 'REWARDS';
type QuickFilter = 'ALL' | 'ACTIVE' | 'INACTIVE' | 'HIGH_BURN';

const MODAL_TABS: { id: ModalTab; label: string; shortLabel: string; icon: React.ElementType }[] = [
  { id: 'GENERAL', label: '1. Thông tin chung', shortLabel: '1. Chung', icon: Tag },
  { id: 'TARGET', label: '2. Đối tượng', shortLabel: '2. Đối tượng', icon: Users },
  { id: 'CONDITIONS', label: '3. Điều kiện', shortLabel: '3. Điều kiện', icon: Filter },
  { id: 'REWARDS', label: '4. Ưu đãi & hạn mức', shortLabel: '4. Ưu đãi', icon: Percent },
];

const AUDIENCE_LABELS: Record<string, string> = {
  ALL: 'Mọi khách hàng',
  NEW_CUSTOMER: 'Khách hàng mới',
  SPECIFIC_CUSTOMERS: 'Tặng riêng cá nhân',
};

function getDaysRemaining(endsAt?: string | null): number | null {
  if (!endsAt) return null;
  const end = new Date(`${endsAt}T23:59:59`);
  if (Number.isNaN(end.getTime())) return null;
  const diffMs = end.getTime() - Date.now();
  return Math.ceil(diffMs / 86400000);
}

function getAudienceLabel(audience?: string, tiers?: string[]): string {
  if (audience === 'MEMBERSHIP_TIER') {
    return `Hội viên ${tiers?.join(', ') || 'VIP'}`;
  }
  return AUDIENCE_LABELS[audience || 'ALL'] || 'Mọi khách hàng';
}

function formatChannelsLabel(channels?: string[]): string {
  if (!channels || channels.length === 0) return 'Web · POS';
  return channels.map(ch => (ch === 'WEB' ? 'Web' : ch === 'POS' ? 'POS' : ch)).join(' · ');
}

function getCouponRuleMeta(coupon: CouponRule) {
  if (coupon.ruleType === 'PERCENT') {
    return {
      heroText: `${coupon.discountPercent ?? 0}%`,
      typeLabel: 'Giảm theo phần trăm',
      capNote: coupon.maxDiscount ? `Tối đa ${coupon.maxDiscount.toLocaleString('vi-VN')} ₫` : null,
      barColorClass: 'bg-swiss-amber',
    };
  }
  if (coupon.ruleType === 'FREE_SHIPPING') {
    const cap = coupon.rewardRules?.shippingDiscountMaxVnd || coupon.discountFixed || 15000;
    return {
      heroText: 'Miễn phí giao',
      typeLabel: 'Hỗ trợ vận chuyển',
      capNote: `Tối đa ${cap.toLocaleString('vi-VN')} ₫`,
      barColorClass: 'bg-sky-600',
    };
  }
  return {
    heroText: `${(coupon.discountFixed || 0).toLocaleString('vi-VN')} ₫`,
    typeLabel: 'Giảm tiền mặt',
    capNote: null,
    barColorClass: 'bg-swiss-pine',
  };
}

export default function PromotionsManager({ csrfToken, onNotification }: PromotionsManagerProps) {
  const [coupons, setCoupons] = useState<CouponRule[]>(INITIAL_COUPONS);
  const [loading, setLoading] = useState<boolean>(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' | 'info' } | null>(null);

  const copyTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // View & Analytics toggles
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [showAnalytics, setShowAnalytics] = useState<boolean>(true);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'PERCENT' | 'FIXED' | 'FREE_SHIPPING'>('ALL');
  const [channelFilter, setChannelFilter] = useState<'ALL' | 'WEB' | 'POS'>('ALL');
  const [happyHourOnly, setHappyHourOnly] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<'newest' | 'code' | 'usage' | 'discount'>('usage');

  // Unified Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<CouponRule | null>(null);
  const [deletingCoupon, setDeletingCoupon] = useState<CouponRule | null>(null);
  const [activeModalTab, setActiveModalTab] = useState<ModalTab>('GENERAL');

  const [formData, setFormData] = useState(() => ({
    code: '',
    title: '',
    description: '',
    active: true,
    startsAt: new Date().toISOString().split('T')[0],
    endsAt: new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
    audience: 'ALL' as 'ALL' | 'NEW_CUSTOMER' | 'MEMBERSHIP_TIER' | 'SPECIFIC_CUSTOMERS',
    tiers: ['GOLD', 'DIAMOND'],
    customerIdsText: '',
    minSubtotal: 100000,
    minQuantity: 0,
    channels: ['WEB', 'POS'],
    fulfillmentKinds: ['PICKUP', 'DELIVERY'],
    hasHappyHour: false,
    happyHourStart: '14:00',
    happyHourEnd: '17:00',
    rewardType: 'PERCENT' as 'PERCENT' | 'FIXED' | 'FREE_SHIPPING',
    discountPercent: 15,
    discountFixed: 20000,
    maxDiscount: 50000,
    shippingDiscountMax: 15000,
    usageLimit: 200 as number | null,
    maxUsagePerCustomer: 1,
  }));

  // Simulator / Quote Calculator State (Q01)
  const [simulatorOpen, setSimulatorOpen] = useState(false);
  const [simCartTotal, setSimCartTotal] = useState<number>(180000);
  const [simSelectedCode, setSimSelectedCode] = useState<string>('TEA10');
  const [simFulfillment, setSimFulfillment] = useState<'PICKUP' | 'DELIVERY'>('DELIVERY');
  const [simChannel, setSimChannel] = useState<'WEB' | 'POS'>('WEB');
  const [simAudience, setSimAudience] = useState<'ALL' | 'NEW_CUSTOMER' | 'GOLD'>('ALL');

  const notify = useCallback(
    (msg: string, type: 'success' | 'error' | 'info' = 'info') => {
      setToast({ msg, type });
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => setToast(null), 3000);
      if (onNotification) {
        onNotification(msg, type);
      }
    },
    [onNotification]
  );

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Fetch from backend API on mount, with graceful fallback
  const loadCoupons = useCallback(
    async (showSpinner: boolean) => {
      if (showSpinner) setLoading(true);
      try {
        const res = await apiRequest<{ items: Record<string, unknown>[] }>(
          '/api/v1/pricing/admin/coupons?limit=50',
          {
            method: 'GET',
            csrfToken,
          }
        );

        if (res.ok && res.data?.items && res.data.items.length > 0) {
          const mapped: CouponRule[] = res.data.items.map(raw => {
            const rewardRules = raw.rewardRules as CouponRule['rewardRules'] | undefined;
            const conditionRules = raw.conditionRules as CouponRule['conditionRules'] | undefined;
            const targetConfig = raw.targetConfig as CouponRule['targetConfig'] | undefined;
            const rewardType: CouponRuleType =
              rewardRules?.rewardType === 'FREE_SHIPPING'
                ? 'FREE_SHIPPING'
                : raw.ruleType === 'PERCENT'
                ? 'PERCENT'
                : 'FIXED';

            return {
              id: typeof raw.id === 'string' ? raw.id : `cp_${Math.random()}`,
              code: String(raw.code ?? ''),
              title: typeof raw.title === 'string' ? raw.title : String(raw.code ?? ''),
              description: typeof raw.description === 'string' ? raw.description : undefined,
              ruleType: rewardType,
              discountPercent: rewardRules?.percentBasisPoints
                ? rewardRules.percentBasisPoints / 100
                : typeof raw.discountPercent === 'number'
                ? raw.discountPercent
                : undefined,
              discountFixed:
                rewardRules?.amountVnd ||
                (typeof raw.discountFixed === 'number' ? raw.discountFixed : undefined),
              percentBasisPoints: rewardRules?.percentBasisPoints,
              amountVnd: rewardRules?.amountVnd,
              minSubtotal:
                conditionRules?.minSubtotalVnd ??
                (typeof raw.minSubtotal === 'number' ? raw.minSubtotal : 0),
              maxDiscount:
                rewardRules?.maxDiscountVnd ??
                (typeof raw.maxDiscount === 'number' ? raw.maxDiscount : undefined),
              usageLimit:
                typeof raw.usageLimit === 'number' ? raw.usageLimit : (raw.usageLimit as null | undefined),
              maxUsagePerCustomer:
                typeof raw.maxUsagePerCustomer === 'number' ? raw.maxUsagePerCustomer : 1,
              usageCount:
                typeof raw.usageCount === 'number'
                  ? raw.usageCount
                  : typeof raw.timesUsed === 'number'
                  ? raw.timesUsed
                  : 0,
              startsAt: raw.startsAt ? String(raw.startsAt).split('T')[0] : null,
              endsAt: raw.endsAt ? String(raw.endsAt).split('T')[0] : null,
              startsAtRaw: typeof raw.startsAt === 'string' ? raw.startsAt : null,
              endsAtRaw: typeof raw.endsAt === 'string' ? raw.endsAt : null,
              active: raw.active !== false,
              version: typeof raw.version === 'number' ? raw.version : 1,
              targetConfig,
              conditionRules,
              rewardRules,
            };
          });
          setCoupons(mapped);
          if (showSpinner) {
            notify('Đã cập nhật danh sách coupon từ máy chủ', 'success');
          }
        }
      } catch {
        // Backend offline or unauthenticated: keep initial coupons intact
      } finally {
        if (showSpinner) setLoading(false);
      }
    },
    [csrfToken, notify]
  );

  const fetchCoupons = useCallback(() => {
    void loadCoupons(true);
  }, [loadCoupons]);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        void loadCoupons(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [loadCoupons]);

  const handleCopyCode = async (code: string) => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(code);
      }
      setCopiedCode(code);
      notify(`Đã sao chép mã ${code}`, 'success');
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopiedCode(null), 2200);
    } catch {
      notify(`Không thể truy cập bộ nhớ tạm cho mã ${code}`, 'error');
    }
  };

  const handleDuplicateCoupon = async (c: CouponRule) => {
    const newCode = `${c.code}_COPY`;
    const duplicatedTitle = `${c.title || c.code} (Bản sao)`;
    try {
      const res = await apiRequest<{ id: string; version: number }>('/api/v1/pricing/admin/coupons', {
        method: 'POST',
        csrfToken,
        body: {
          code: newCode,
          title: duplicatedTitle,
          description: c.description,
          targetConfig: c.targetConfig,
          conditionRules: c.conditionRules,
          rewardRules: c.rewardRules,
          startsAt: c.startsAt ? `${c.startsAt}T00:00:00+07:00` : null,
          endsAt: c.endsAt ? `${c.endsAt}T23:59:59+07:00` : null,
          usageLimit: c.usageLimit,
          maxUsagePerCustomer: c.maxUsagePerCustomer,
          active: false,
        },
      });
      if (!res.ok || !res.data?.id) {
        notify(res.error?.message || 'Không thể nhân bản mã khuyến mãi', 'error');
        return;
      }
      const duplicated: CouponRule = {
        ...c,
        id: res.data.id,
        code: newCode,
        title: duplicatedTitle,
        usageCount: 0,
        active: false,
        version: res.data.version || 1,
      };
      setCoupons(prev => [duplicated, ...prev]);
      notify(`Đã nhân bản thành mã ${newCode}`, 'success');
    } catch {
      notify('Lỗi kết nối khi nhân bản mã khuyến mãi', 'error');
    }
  };

  const handleToggleActive = async (targetCoupon: CouponRule) => {
    if (togglingId === targetCoupon.id) return;
    const nextState = !targetCoupon.active;
    setTogglingId(targetCoupon.id);
    try {
      const res = await apiRequest<{ id: string; version: number }>('/api/v1/pricing/admin/coupons', {
        method: 'POST',
        csrfToken,
        body: {
          couponId: targetCoupon.id,
          expectedVersion: targetCoupon.version,
          code: targetCoupon.code,
          title: targetCoupon.title,
          description: targetCoupon.description,
          targetConfig: targetCoupon.targetConfig,
          conditionRules: targetCoupon.conditionRules,
          rewardRules: targetCoupon.rewardRules,
          startsAt: targetCoupon.startsAt ? `${targetCoupon.startsAt}T00:00:00+07:00` : null,
          endsAt: targetCoupon.endsAt ? `${targetCoupon.endsAt}T23:59:59+07:00` : null,
          usageLimit: targetCoupon.usageLimit,
          maxUsagePerCustomer: targetCoupon.maxUsagePerCustomer,
          active: nextState,
        },
      });
      if (!res.ok) {
        notify(res.error?.message || 'Không thể cập nhật trạng thái mã khuyến mãi', 'error');
        return;
      }
      const nextVersion = res.data?.version ?? (targetCoupon.version ?? 1) + 1;
      setCoupons(prev =>
        prev.map(c =>
          c.id === targetCoupon.id ? { ...c, active: nextState, version: nextVersion } : c
        )
      );
      notify(
        `Đã ${nextState ? 'kích hoạt' : 'tạm dừng'} mã ${targetCoupon.code}`,
        nextState ? 'success' : 'info'
      );
    } catch {
      notify('Lỗi kết nối khi cập nhật trạng thái mã', 'error');
    } finally {
      setTogglingId(null);
    }
  };

  const handleDeleteCoupon = async (targetCoupon: CouponRule) => {
    try {
      const res = await apiRequest(
        `/api/v1/pricing/admin/coupons/${encodeURIComponent(targetCoupon.id)}`,
        {
          method: 'DELETE',
          csrfToken,
        }
      );
      if (!res.ok) {
        notify(
          res.error?.message || 'Không thể xóa mã khuyến mãi (mã có thể đã được sử dụng)',
          'error'
        );
        setDeletingCoupon(null);
        return;
      }
      setCoupons(prev => prev.filter(c => c.id !== targetCoupon.id));
      setDeletingCoupon(null);
      notify(`Đã xóa mã ${targetCoupon.code}`, 'info');
    } catch {
      notify('Lỗi kết nối khi xóa mã khuyến mãi', 'error');
    }
  };

  const openCreateModal = () => {
    setEditingCoupon(null);
    setActiveModalTab('GENERAL');
    setFormData({
      code: '',
      title: '',
      description: '',
      active: true,
      startsAt: new Date().toISOString().split('T')[0],
      endsAt: new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
      audience: 'ALL',
      tiers: ['GOLD', 'DIAMOND'],
      customerIdsText: '',
      minSubtotal: 100000,
      minQuantity: 0,
      channels: ['WEB', 'POS'],
      fulfillmentKinds: ['PICKUP', 'DELIVERY'],
      hasHappyHour: false,
      happyHourStart: '14:00',
      happyHourEnd: '17:00',
      rewardType: 'PERCENT',
      discountPercent: 10,
      discountFixed: 20000,
      maxDiscount: 50000,
      shippingDiscountMax: 15000,
      usageLimit: 300,
      maxUsagePerCustomer: 1,
    });
    setIsModalOpen(true);
  };

  const openTemplateModal = (template: 'HAPPY_HOUR' | 'NEW_USER' | 'FREESHIP' | 'VIP') => {
    setEditingCoupon(null);
    setActiveModalTab('GENERAL');
    const today = new Date().toISOString().split('T')[0];
    const in30Days = new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0];
    const suffix = Math.random().toString(36).substring(2, 5).toUpperCase();

    const base = {
      active: true,
      startsAt: today,
      endsAt: in30Days,
      tiers: ['GOLD', 'DIAMOND'],
      customerIdsText: '',
      minQuantity: 0,
      happyHourStart: '14:00',
      happyHourEnd: '17:00',
    };

    const presets = {
      HAPPY_HOUR: {
        ...base,
        code: `HAPPY_${suffix}`,
        title: 'Giờ vàng trà chiều giảm 20%',
        description: 'Ưu đãi 20% khung giờ vàng 14:00–17:00 cho đơn từ 90.000 ₫',
        audience: 'ALL' as const,
        minSubtotal: 90000,
        channels: ['WEB', 'POS'],
        fulfillmentKinds: ['PICKUP', 'DELIVERY'],
        hasHappyHour: true,
        rewardType: 'PERCENT' as const,
        discountPercent: 20,
        discountFixed: 20000,
        maxDiscount: 40000,
        shippingDiscountMax: 15000,
        usageLimit: 200,
        maxUsagePerCustomer: 1,
      },
      NEW_USER: {
        ...base,
        code: `WELCOME_${suffix}`,
        title: 'Chào bạn mới — tặng 25.000 ₫',
        description: 'Giảm ngay 25.000 ₫ cho khách hàng đặt đơn đầu tiên từ 80.000 ₫',
        audience: 'NEW_CUSTOMER' as const,
        minSubtotal: 80000,
        channels: ['WEB', 'POS'],
        fulfillmentKinds: ['PICKUP', 'DELIVERY'],
        hasHappyHour: false,
        rewardType: 'FIXED' as const,
        discountPercent: 10,
        discountFixed: 25000,
        maxDiscount: 50000,
        shippingDiscountMax: 15000,
        usageLimit: 300,
        maxUsagePerCustomer: 1,
      },
      FREESHIP: {
        ...base,
        code: `SHIPFREE_${suffix}`,
        title: 'Miễn phí giao hàng tận nơi',
        description: 'Hỗ trợ phí giao hàng tối đa 15.000 ₫ cho đơn đặt online từ 120.000 ₫',
        audience: 'ALL' as const,
        minSubtotal: 120000,
        channels: ['WEB'],
        fulfillmentKinds: ['DELIVERY'],
        hasHappyHour: false,
        rewardType: 'FREE_SHIPPING' as const,
        discountPercent: 10,
        discountFixed: 15000,
        maxDiscount: 50000,
        shippingDiscountMax: 15000,
        usageLimit: 500,
        maxUsagePerCustomer: 2,
      },
      VIP: {
        ...base,
        code: `VIP_${suffix}`,
        title: 'Đặc quyền hội viên Gold & Diamond',
        description: 'Chiết khấu 15% tối đa 100.000 ₫ dành riêng cho khách hàng thân thiết',
        audience: 'MEMBERSHIP_TIER' as const,
        minSubtotal: 150000,
        channels: ['WEB', 'POS'],
        fulfillmentKinds: ['PICKUP', 'DELIVERY'],
        hasHappyHour: false,
        rewardType: 'PERCENT' as const,
        discountPercent: 15,
        discountFixed: 20000,
        maxDiscount: 100000,
        shippingDiscountMax: 15000,
        usageLimit: 200,
        maxUsagePerCustomer: 3,
      },
    };

    setFormData(presets[template]);
    setIsModalOpen(true);
  };

  const openEditModal = (coupon: CouponRule) => {
    setEditingCoupon(coupon);
    setActiveModalTab('GENERAL');

    const target = coupon.targetConfig;
    const cond = coupon.conditionRules;
    const rewards = coupon.rewardRules;

    const rewardType: 'PERCENT' | 'FIXED' | 'FREE_SHIPPING' =
      coupon.ruleType === 'FREE_SHIPPING' || rewards?.rewardType === 'FREE_SHIPPING'
        ? 'FREE_SHIPPING'
        : coupon.ruleType === 'PERCENT'
        ? 'PERCENT'
        : 'FIXED';

    setFormData({
      code: coupon.code,
      title: coupon.title || '',
      description: coupon.description || '',
      active: coupon.active,
      startsAt: coupon.startsAt || '',
      endsAt: coupon.endsAt || '',
      audience: target?.audience || 'ALL',
      tiers: target?.tiers || ['GOLD', 'DIAMOND'],
      customerIdsText: target?.customerIds?.join(', ') || '',
      minSubtotal: cond?.minSubtotalVnd ?? coupon.minSubtotal ?? 0,
      minQuantity: cond?.minQuantity ?? 0,
      channels: cond?.channels || ['WEB', 'POS'],
      fulfillmentKinds: cond?.fulfillmentKinds || ['PICKUP', 'DELIVERY'],
      hasHappyHour: Boolean(cond?.timeSchedule?.startTime),
      happyHourStart: cond?.timeSchedule?.startTime || '14:00',
      happyHourEnd: cond?.timeSchedule?.endTime || '17:00',
      rewardType,
      discountPercent:
        coupon.discountPercent || (rewards?.percentBasisPoints ? rewards.percentBasisPoints / 100 : 15),
      discountFixed: coupon.discountFixed || rewards?.amountVnd || 20000,
      maxDiscount: coupon.maxDiscount || rewards?.maxDiscountVnd || 50000,
      shippingDiscountMax: rewards?.shippingDiscountMaxVnd || 15000,
      usageLimit: coupon.usageLimit ?? null,
      maxUsagePerCustomer: coupon.maxUsagePerCustomer ?? 1,
    });
    setIsModalOpen(true);
  };

  const handleSaveCouponSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = formData.code.trim().toUpperCase();
    if (!cleanCode) {
      setActiveModalTab('GENERAL');
      notify('Vui lòng nhập mã ưu đãi', 'error');
      return;
    }

    if (!editingCoupon && coupons.some(c => c.code === cleanCode)) {
      setActiveModalTab('GENERAL');
      notify(`Mã coupon ${cleanCode} đã tồn tại, vui lòng chọn mã khác`, 'error');
      return;
    }

    const isPercent = formData.rewardType === 'PERCENT';
    const isFreeShipping = formData.rewardType === 'FREE_SHIPPING';

    const payloadRewardType =
      formData.rewardType === 'FREE_SHIPPING'
        ? 'FREE_SHIPPING'
        : formData.rewardType === 'PERCENT'
        ? 'PERCENT'
        : 'FIXED_AMOUNT';

    const targetConfig = {
      audience: formData.audience,
      tiers: formData.audience === 'MEMBERSHIP_TIER' ? formData.tiers : undefined,
      customerIds:
        formData.audience === 'SPECIFIC_CUSTOMERS'
          ? formData.customerIdsText
              .split(',')
              .map(s => s.trim())
              .filter(Boolean)
          : undefined,
    };

    const conditionRules = {
      minSubtotalVnd: formData.minSubtotal > 0 ? Number(formData.minSubtotal) : undefined,
      minQuantity: formData.minQuantity > 0 ? Number(formData.minQuantity) : undefined,
      channels: formData.channels,
      fulfillmentKinds: formData.fulfillmentKinds,
      timeSchedule: formData.hasHappyHour
        ? {
            startTime: formData.happyHourStart,
            endTime: formData.happyHourEnd,
          }
        : undefined,
    };

    const rewardRules = {
      rewardType: payloadRewardType as 'PERCENT' | 'FIXED_AMOUNT' | 'FREE_SHIPPING',
      percentBasisPoints: isPercent ? formData.discountPercent * 100 : undefined,
      amountVnd: !isPercent && !isFreeShipping ? Number(formData.discountFixed) : undefined,
      maxDiscountVnd:
        isPercent && formData.maxDiscount > 0 ? Number(formData.maxDiscount) : undefined,
      shippingDiscountMaxVnd: isFreeShipping
        ? Number(formData.shippingDiscountMax || 15000)
        : undefined,
    };

    const updatedCouponItem: CouponRule = {
      id: editingCoupon ? editingCoupon.id : `cp_${Date.now()}`,
      code: cleanCode,
      title: formData.title.trim() || cleanCode,
      description: formData.description.trim() || `Ưu đãi ${cleanCode}`,
      ruleType: formData.rewardType,
      discountPercent: isPercent ? formData.discountPercent : undefined,
      discountFixed: !isPercent ? formData.discountFixed : undefined,
      percentBasisPoints: isPercent ? formData.discountPercent * 100 : null,
      amountVnd: !isPercent ? formData.discountFixed : null,
      minSubtotal: Number(formData.minSubtotal) || 0,
      maxDiscount: isPercent ? Number(formData.maxDiscount) || undefined : undefined,
      usageLimit: formData.usageLimit ? Number(formData.usageLimit) : null,
      maxUsagePerCustomer: Number(formData.maxUsagePerCustomer) || 1,
      usageCount: editingCoupon ? editingCoupon.usageCount : 0,
      startsAt: formData.startsAt || null,
      endsAt: formData.endsAt || null,
      active: formData.active,
      version: editingCoupon ? (editingCoupon.version || 1) + 1 : 1,
      targetConfig,
      conditionRules,
      rewardRules,
    };

    try {
      const res = await apiRequest<{ id: string; version: number }>('/api/v1/pricing/admin/coupons', {
        method: 'POST',
        csrfToken,
        body: {
          couponId: editingCoupon?.id || null,
          expectedVersion: editingCoupon?.version || null,
          code: cleanCode,
          title: updatedCouponItem.title,
          description: updatedCouponItem.description,
          targetConfig,
          conditionRules,
          rewardRules,
          startsAt: formData.startsAt ? `${formData.startsAt}T00:00:00+07:00` : null,
          endsAt: formData.endsAt ? `${formData.endsAt}T23:59:59+07:00` : null,
          usageLimit: formData.usageLimit === null ? null : Number(formData.usageLimit),
          maxUsagePerCustomer: Number(formData.maxUsagePerCustomer) || 1,
          active: formData.active,
        },
      });
      if (!res.ok || !res.data?.id) {
        notify(res.error?.message || 'Không thể lưu cấu hình mã ưu đãi', 'error');
        return;
      }

      const syncedItem: CouponRule = {
        ...updatedCouponItem,
        id: res.data.id,
        version: res.data.version ?? updatedCouponItem.version,
      };
      if (editingCoupon) {
        setCoupons(prev => prev.map(c => (c.id === editingCoupon.id ? syncedItem : c)));
        notify(`Đã cập nhật cấu hình mã ${cleanCode}`, 'success');
      } else {
        setCoupons(prev => [syncedItem, ...prev]);
        notify(`Đã tạo mã ưu đãi ${cleanCode}`, 'success');
      }
      setIsModalOpen(false);
    } catch {
      notify('Lỗi kết nối khi lưu cấu hình mã ưu đãi', 'error');
    }
  };

  const generateRandomCode = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = 'VRT_';
    for (let i = 0; i < 5; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setFormData(prev => ({ ...prev, code }));
  };

  const applyDatePreset = (days: number | 'END_OF_MONTH' | 'END_OF_YEAR') => {
    const start = new Date();
    let end = new Date();
    if (days === 'END_OF_MONTH') {
      end = new Date(start.getFullYear(), start.getMonth() + 1, 0);
    } else if (days === 'END_OF_YEAR') {
      end = new Date(start.getFullYear(), 11, 31);
    } else {
      end = new Date(start.getTime() + days * 86400000);
    }
    setFormData(prev => ({
      ...prev,
      startsAt: start.toISOString().split('T')[0],
      endsAt: end.toISOString().split('T')[0],
    }));
  };

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    quickFilter !== 'ALL' ||
    typeFilter !== 'ALL' ||
    channelFilter !== 'ALL' ||
    happyHourOnly;

  const resetAllFilters = () => {
    setSearchQuery('');
    setQuickFilter('ALL');
    setTypeFilter('ALL');
    setChannelFilter('ALL');
    setHappyHourOnly(false);
  };

  // Filtered & Sorted Coupons
  const filteredCoupons = useMemo(() => {
    return coupons
      .filter(coupon => {
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase().trim();
          const matchCode = coupon.code.toLowerCase().includes(q);
          const matchTitle = (coupon.title || '').toLowerCase().includes(q);
          const matchDesc = (coupon.description || '').toLowerCase().includes(q);
          if (!matchCode && !matchTitle && !matchDesc) return false;
        }

        if (quickFilter === 'ACTIVE' && !coupon.active) return false;
        if (quickFilter === 'INACTIVE' && coupon.active) return false;
        if (quickFilter === 'HIGH_BURN') {
          if (!coupon.usageLimit || coupon.usageCount / coupon.usageLimit < 0.8) return false;
        }

        if (typeFilter !== 'ALL' && coupon.ruleType !== typeFilter) return false;

        if (channelFilter !== 'ALL') {
          const channels = coupon.conditionRules?.channels || ['WEB', 'POS'];
          if (!channels.includes(channelFilter)) return false;
        }

        if (happyHourOnly && !coupon.conditionRules?.timeSchedule?.startTime) {
          return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'code') return a.code.localeCompare(b.code);
        if (sortBy === 'usage') return (b.usageCount || 0) - (a.usageCount || 0);
        if (sortBy === 'discount') {
          const valA = a.discountPercent || a.discountFixed || 0;
          const valB = b.discountPercent || b.discountFixed || 0;
          return valB - valA;
        }
        return (b.version || 1) - (a.version || 1);
      });
  }, [coupons, searchQuery, quickFilter, typeFilter, channelFilter, happyHourOnly, sortBy]);

  // Analytics Data
  const analytics = useMemo(() => {
    const total = coupons.length;
    const activeCount = coupons.filter(c => c.active).length;
    const totalUsage = coupons.reduce((sum, c) => sum + (c.usageCount || 0), 0);
    const maxPercent = coupons.reduce(
      (max, c) => (c.ruleType === 'PERCENT' && (c.discountPercent || 0) > max ? c.discountPercent! : max),
      0
    );
    const estimatedDiscountValue = coupons.reduce((sum, c) => {
      const perUse =
        c.discountFixed || (c.discountPercent ? Math.min(c.maxDiscount || 30000, 22000) : 15000);
      return sum + (c.usageCount || 0) * perUse;
    }, 0);

    const limitedCoupons = coupons.filter(c => typeof c.usageLimit === 'number' && c.usageLimit > 0);
    const totalBudgetSlots = limitedCoupons.reduce((sum, c) => sum + (c.usageLimit || 0), 0);
    const usedBudgetSlots = limitedCoupons.reduce((sum, c) => sum + (c.usageCount || 0), 0);
    const overallBurnPercent =
      totalBudgetSlots > 0 ? Math.min(100, Math.round((usedBudgetSlots / totalBudgetSlots) * 100)) : 0;

    const percentCount = coupons.filter(c => c.ruleType === 'PERCENT').length;
    const fixedCount = coupons.filter(c => c.ruleType === 'FIXED').length;
    const freeshipCount = coupons.filter(c => c.ruleType === 'FREE_SHIPPING').length;

    const topCoupons = [...coupons].sort((a, b) => (b.usageCount || 0) - (a.usageCount || 0)).slice(0, 5);
    const maxCouponUsage = Math.max(1, ...topCoupons.map(c => c.usageCount || 0));

    const highBurnCoupons = coupons.filter(c => c.usageLimit && c.usageCount / c.usageLimit >= 0.8);
    const happyHourCount = coupons.filter(c => Boolean(c.conditionRules?.timeSchedule?.startTime)).length;

    return {
      total,
      activeCount,
      totalUsage,
      maxPercent,
      estimatedDiscountValue,
      overallBurnPercent,
      usedBudgetSlots,
      totalBudgetSlots,
      percentCount,
      fixedCount,
      freeshipCount,
      topCoupons,
      maxCouponUsage,
      highBurnCoupons,
      happyHourCount,
    };
  }, [coupons]);

  const quickFilterTabs = useMemo(
    () =>
      [
        { id: 'ALL' as const, label: `Tất cả (${coupons.length})` },
        { id: 'ACTIVE' as const, label: `Đang hoạt động (${analytics.activeCount})` },
        { id: 'INACTIVE' as const, label: `Tạm dừng (${coupons.length - analytics.activeCount})` },
        { id: 'HIGH_BURN' as const, label: `Sắp hết lượt (${analytics.highBurnCoupons.length})` },
      ] as const,
    [coupons.length, analytics.activeCount, analytics.highBurnCoupons.length]
  );

  // Simulator calculation (Q01 Quote Calculator)
  const simulationResult = useMemo(() => {
    const target = coupons.find(c => c.code === simSelectedCode) || coupons[0];
    const deliveryFee = simFulfillment === 'DELIVERY' ? 15000 : 0;
    let discount = 0;
    let deliveryDiscount = 0;
    let eligible = false;
    let errorMsg = '';
    const checks: { label: string; passed: boolean; note?: string }[] = [];

    if (!target) {
      errorMsg = 'Chưa chọn mã ưu đãi';
      checks.push({ label: 'Tồn tại trong kho mã', passed: false });
    } else {
      const isActive = target.active;
      checks.push({
        label: 'Trạng thái kích hoạt',
        passed: isActive,
        note: isActive ? 'Đang hoạt động' : 'Tạm dừng',
      });

      const meetsMin = simCartTotal >= (target.minSubtotal || 0);
      checks.push({
        label: `Đơn tối thiểu ≥ ${target.minSubtotal.toLocaleString('vi-VN')} ₫`,
        passed: meetsMin,
        note: `Hiện tại: ${simCartTotal.toLocaleString('vi-VN')} ₫`,
      });

      const targetChannels = target.conditionRules?.channels || ['WEB', 'POS'];
      const channelPassed = targetChannels.includes(simChannel);
      checks.push({
        label: `Kênh bán hàng (${simChannel})`,
        passed: channelPassed,
        note: `Áp dụng: ${formatChannelsLabel(targetChannels)}`,
      });

      const targetAudience = target.targetConfig?.audience || 'ALL';
      let audiencePassed = true;
      if (targetAudience === 'NEW_CUSTOMER' && simAudience !== 'NEW_CUSTOMER') {
        audiencePassed = false;
      } else if (targetAudience === 'MEMBERSHIP_TIER' && simAudience !== 'GOLD') {
        audiencePassed = false;
      }
      checks.push({
        label: `Đối tượng (${getAudienceLabel(targetAudience, target.targetConfig?.tiers)})`,
        passed: audiencePassed,
        note: audiencePassed ? 'Thỏa mãn' : 'Chưa đạt điều kiện',
      });

      if (!isActive) {
        errorMsg = 'Mã đang tạm dừng hoạt động';
      } else if (!meetsMin) {
        errorMsg = `Chưa đạt đơn tối thiểu ${target.minSubtotal.toLocaleString('vi-VN')} ₫ (thiếu ${(
          target.minSubtotal - simCartTotal
        ).toLocaleString('vi-VN')} ₫)`;
      } else if (!channelPassed) {
        errorMsg = `Mã không áp dụng trên kênh ${simChannel}`;
      } else if (!audiencePassed) {
        errorMsg = 'Không thuộc đối tượng thụ hưởng chiến dịch';
      } else {
        eligible = true;
        if (target.ruleType === 'PERCENT') {
          const raw = (simCartTotal * (target.discountPercent || 0)) / 100;
          discount = target.maxDiscount ? Math.min(raw, target.maxDiscount) : raw;
        } else if (target.ruleType === 'FREE_SHIPPING') {
          deliveryDiscount = Math.min(
            deliveryFee,
            target.rewardRules?.shippingDiscountMaxVnd || 15000
          );
        } else {
          discount = target.discountFixed || 0;
        }
        discount = Math.min(discount, simCartTotal);
      }
    }

    const netDelivery = Math.max(0, deliveryFee - deliveryDiscount);
    const total = Math.max(0, simCartTotal - discount + netDelivery);
    const totalSaved = discount + deliveryDiscount;
    const grossTotal = simCartTotal + deliveryFee;
    const savedPercent = grossTotal > 0 ? Math.round((totalSaved / grossTotal) * 100) : 0;

    return {
      eligible,
      discount,
      deliveryDiscount,
      deliveryFee,
      netDelivery,
      total,
      totalSaved,
      savedPercent,
      errorMsg,
      target,
      checks,
    };
  }, [coupons, simCartTotal, simSelectedCode, simFulfillment, simChannel, simAudience]);

  // Live preview sample calculation
  const previewSample = useMemo(() => {
    const sampleOrder = Math.max(150000, formData.minSubtotal || 0);
    let saved = 0;
    if (formData.rewardType === 'PERCENT') {
      const raw = (sampleOrder * (formData.discountPercent || 0)) / 100;
      saved = formData.maxDiscount > 0 ? Math.min(raw, formData.maxDiscount) : raw;
    } else if (formData.rewardType === 'FREE_SHIPPING') {
      saved = formData.shippingDiscountMax || 15000;
    } else {
      saved = Math.min(sampleOrder, formData.discountFixed || 0);
    }
    return { sampleOrder, saved };
  }, [
    formData.rewardType,
    formData.discountPercent,
    formData.maxDiscount,
    formData.discountFixed,
    formData.shippingDiscountMax,
    formData.minSubtotal,
  ]);

  const openSimulatorWithCode = (code: string) => {
    setSimSelectedCode(code);
    setSimulatorOpen(true);
  };

  const currentTabIndex = MODAL_TABS.findIndex(t => t.id === activeModalTab);

  return (
    <div className="space-y-6 relative">
      {/* ─── FLOATING TOAST FEEDBACK ─────────────────────────────────────── */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl border text-xs font-medium flex items-center gap-2 shadow-lg ${
            toast.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
              : toast.type === 'error'
              ? 'bg-rose-50 text-rose-900 border-rose-200'
              : 'bg-swiss-surface text-swiss-dark border-swiss-border'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" strokeWidth={1.5} />
          ) : toast.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-rose-700 shrink-0" strokeWidth={1.5} />
          ) : (
            <Info className="w-4 h-4 text-swiss-secondary shrink-0" strokeWidth={1.5} />
          )}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* ─── 1. HEADER & PRIMARY CONTROLS ────────────────────────────────── */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between pb-4 border-b border-swiss-border gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="font-brand text-2xl sm:text-3xl text-swiss-dark font-normal">
              Khuyến mãi & mã coupon
            </h1>
            <span className="px-2.5 py-0.5 rounded-full bg-swiss-sand text-swiss-secondary text-xs font-mono border border-swiss-border">
              Rule Engine Q01–Q04
            </span>
          </div>
          <p className="text-sm text-swiss-secondary max-w-2xl">
            Quản lý thẻ ưu đãi, theo dõi hạn mức quy đổi và mô phỏng báo giá đồng bộ Web và POS
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setShowAnalytics(prev => !prev)}
            className={`px-3 py-2 rounded-xl text-xs font-medium border flex items-center gap-2 transition-colors duration-150 ${
              showAnalytics
                ? 'bg-swiss-sand text-swiss-dark border-swiss-border-control'
                : 'bg-swiss-surface text-swiss-secondary border-swiss-border hover:text-swiss-dark'
            }`}
            title="Ẩn hoặc hiện khu vực phân tích"
          >
            <BarChart3 className="w-4 h-4" strokeWidth={1.5} />
            <span className="hidden sm:inline">Phân tích</span>
          </button>

          <div className="flex items-center bg-swiss-sand p-1 rounded-xl border border-swiss-border">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors duration-150 ${
                viewMode === 'grid'
                  ? 'bg-swiss-surface text-swiss-dark border border-swiss-border'
                  : 'text-swiss-secondary hover:text-swiss-dark'
              }`}
              title="Xem dạng thẻ vé coupon"
            >
              <LayoutGrid className="w-4 h-4" strokeWidth={1.5} />
              <span className="hidden sm:inline">Thẻ vé</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors duration-150 ${
                viewMode === 'table'
                  ? 'bg-swiss-surface text-swiss-dark border border-swiss-border'
                  : 'text-swiss-secondary hover:text-swiss-dark'
              }`}
              title="Xem dạng bảng chi tiết"
            >
              <List className="w-4 h-4" strokeWidth={1.5} />
              <span className="hidden sm:inline">Bảng</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setSimulatorOpen(prev => !prev)}
            className={`px-3.5 py-2 rounded-xl text-xs font-medium border flex items-center gap-2 transition-colors duration-150 ${
              simulatorOpen
                ? 'bg-amber-50 text-amber-800 border-amber-300'
                : 'bg-swiss-surface text-swiss-dark border-swiss-border hover:bg-swiss-canvas'
            }`}
          >
            <Calculator className="w-4 h-4" strokeWidth={1.5} />
            <span>Thử giá (Q01)</span>
          </button>

          <button
            type="button"
            onClick={fetchCoupons}
            disabled={loading}
            className="p-2 rounded-xl border border-swiss-border bg-swiss-surface hover:bg-swiss-canvas text-swiss-dark transition-colors duration-150 disabled:opacity-50"
            title="Làm mới dữ liệu"
            aria-label="Làm mới danh sách coupon"
          >
            <RefreshCw
              className={`w-4 h-4 text-swiss-secondary ${loading ? 'animate-spin' : ''}`}
              strokeWidth={1.5}
            />
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="px-4 py-2 rounded-xl bg-swiss-dark hover:bg-swiss-pine text-white text-xs font-medium flex items-center gap-2 transition-colors duration-150"
          >
            <Plus className="w-4 h-4" strokeWidth={1.5} />
            <span>Tạo mã mới</span>
          </button>
        </div>
      </div>

      {/* ─── 2. CLEAN SUMMARY METRIC CARDS ───────────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 bg-swiss-surface rounded-2xl border border-swiss-border space-y-2">
          <span className="text-xs text-swiss-secondary block">Tổng chiến dịch</span>
          <div className="font-brand text-3xl text-swiss-dark font-normal tabular-nums">
            {analytics.total}
          </div>
          <p className="text-xs text-swiss-secondary tabular-nums">
            {analytics.activeCount} hoạt động · {analytics.total - analytics.activeCount} tạm dừng
          </p>
        </div>

        <div className="p-5 bg-swiss-surface rounded-2xl border border-swiss-border space-y-2">
          <span className="text-xs text-swiss-secondary block">Tiêu thụ hạn mức</span>
          <div className="font-brand text-3xl text-swiss-dark font-normal tabular-nums">
            {analytics.overallBurnPercent}%
          </div>
          <p className="text-xs text-swiss-secondary font-mono tabular-nums">
            {analytics.usedBudgetSlots.toLocaleString('vi-VN')} /{' '}
            {analytics.totalBudgetSlots.toLocaleString('vi-VN')} lượt
          </p>
        </div>

        <div className="p-5 bg-swiss-surface rounded-2xl border border-swiss-border space-y-2">
          <span className="text-xs text-swiss-secondary block">Tổng lượt quy đổi</span>
          <div className="font-brand text-3xl text-swiss-dark font-normal tabular-nums">
            {analytics.totalUsage.toLocaleString('vi-VN')}
          </div>
          <p className="text-xs text-swiss-secondary tabular-nums">
            Ước tính giảm {analytics.estimatedDiscountValue.toLocaleString('vi-VN')} ₫
          </p>
        </div>

        <div className="p-5 bg-swiss-surface rounded-2xl border border-swiss-border space-y-2">
          <span className="text-xs text-swiss-secondary block">Ưu đãi cao nhất</span>
          <div className="font-brand text-3xl text-swiss-pine font-normal tabular-nums">
            {analytics.maxPercent}%
          </div>
          <p className="text-xs text-swiss-secondary tabular-nums">
            {analytics.highBurnCoupons.length > 0
              ? `${analytics.highBurnCoupons.length} mã sắp hết lượt`
              : 'Ngân sách đang ổn định'}
          </p>
        </div>
      </div>

      {/* ─── 2B. ANALYTICS & QUICK TEMPLATES STRIP ───────────────────────── */}
      {showAnalytics && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left 7 cols: Top 5 performance */}
          <div className="lg:col-span-7 bg-swiss-surface rounded-2xl border border-swiss-border p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-medium text-swiss-dark">
                Hiệu suất quy đổi theo mã (Top 5)
              </h2>
              <span className="text-xs text-swiss-secondary">Nhấn vào mã để thử giá</span>
            </div>

            <div className="space-y-2.5">
              {analytics.topCoupons.map(c => {
                const widthPct = Math.max(
                  6,
                  Math.round(((c.usageCount || 0) / analytics.maxCouponUsage) * 100)
                );
                const burnPct = c.usageLimit
                  ? Math.min(100, Math.round((c.usageCount / c.usageLimit) * 100))
                  : null;
                const isHighBurn = burnPct !== null && burnPct >= 80;

                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => openSimulatorWithCode(c.code)}
                    className="w-full text-left flex items-center gap-3 p-2 rounded-xl hover:bg-swiss-canvas transition-colors duration-150"
                  >
                    <span className="w-28 shrink-0 font-mono text-xs font-medium text-swiss-dark truncate">
                      {c.code}
                    </span>

                    <div className="flex-1 h-4 bg-swiss-sand rounded-lg overflow-hidden">
                      <div
                        className={`h-full rounded-lg transition-[width] duration-300 ${
                          isHighBurn ? 'bg-amber-600' : 'bg-swiss-pine'
                        }`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>

                    <div className="w-28 shrink-0 text-right font-mono text-xs text-swiss-dark tabular-nums">
                      <span className="font-medium">{c.usageCount}</span>
                      <span className="text-swiss-secondary">
                        {c.usageLimit ? `/${c.usageLimit}` : ' lượt'}
                      </span>
                      {isHighBurn && (
                        <span className="ml-1 text-rose-700 font-medium">({burnPct}%)</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right 5 cols: Rule mix (Lucian #472) + Quick Templates */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            <LucianStorageMeter
              title="Cơ cấu loại ưu đãi"
              totalLabel={`${analytics.total} mã`}
              segments={[
                {
                  id: 'percent',
                  label: 'Theo phần trăm',
                  value: analytics.percentCount,
                  color: 'var(--swiss-amber)',
                },
                {
                  id: 'fixed',
                  label: 'Giảm cố định (₫)',
                  value: analytics.fixedCount,
                  color: 'var(--ux-mint)',
                },
                {
                  id: 'freeship',
                  label: 'Miễn phí giao',
                  value: analytics.freeshipCount,
                  color: 'var(--swiss-info)',
                },
              ]}
              formatValue={v => `${v} mã`}
            />

            <div className="bg-swiss-surface rounded-2xl border border-swiss-border p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-medium text-swiss-dark">
                <SlidersHorizontal className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                <span>Tạo nhanh theo mẫu</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => openTemplateModal('HAPPY_HOUR')}
                  className="px-3 py-2 rounded-xl border border-swiss-border bg-swiss-canvas hover:bg-swiss-sand text-left transition-colors duration-150"
                >
                  <div className="text-xs font-medium text-swiss-dark flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                    <span>Giờ vàng -20%</span>
                  </div>
                  <div className="text-xs text-swiss-secondary">14:00–17:00 hằng ngày</div>
                </button>
                <button
                  type="button"
                  onClick={() => openTemplateModal('NEW_USER')}
                  className="px-3 py-2 rounded-xl border border-swiss-border bg-swiss-canvas hover:bg-swiss-sand text-left transition-colors duration-150"
                >
                  <div className="text-xs font-medium text-swiss-dark flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                    <span>Khách mới -25k</span>
                  </div>
                  <div className="text-xs text-swiss-secondary">Đơn đầu từ 80.000 ₫</div>
                </button>
                <button
                  type="button"
                  onClick={() => openTemplateModal('FREESHIP')}
                  className="px-3 py-2 rounded-xl border border-swiss-border bg-swiss-canvas hover:bg-swiss-sand text-left transition-colors duration-150"
                >
                  <div className="text-xs font-medium text-swiss-dark flex items-center gap-1.5">
                    <Truck className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                    <span>Freeship Web</span>
                  </div>
                  <div className="text-xs text-swiss-secondary">Tài trợ 15k phí giao</div>
                </button>
                <button
                  type="button"
                  onClick={() => openTemplateModal('VIP')}
                  className="px-3 py-2 rounded-xl border border-swiss-border bg-swiss-canvas hover:bg-swiss-sand text-left transition-colors duration-150"
                >
                  <div className="text-xs font-medium text-swiss-dark flex items-center gap-1.5">
                    <Percent className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                    <span>Hội viên VIP -15%</span>
                  </div>
                  <div className="text-xs text-swiss-secondary">Hạng Gold & Diamond</div>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── 3. INTERACTIVE QUOTE SIMULATOR DRAWER (Rule Engine Q01) ─────── */}
      {simulatorOpen && (
        <div className="p-5 sm:p-6 bg-swiss-surface text-swiss-dark rounded-2xl border border-swiss-border space-y-5">
          <div className="flex items-start justify-between border-b border-swiss-border pb-4 gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-swiss-sand border border-swiss-border flex items-center justify-center text-swiss-pine shrink-0">
                <Calculator className="w-4 h-4" strokeWidth={1.5} />
              </div>
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-brand text-xl text-swiss-dark font-normal">
                    Mô phỏng tính giá & kiểm thử coupon
                  </h3>
                  <span className="px-2.5 py-0.5 rounded-full bg-swiss-sand text-swiss-secondary border border-swiss-border text-xs font-mono">
                    Rule Engine Q01
                  </span>
                </div>
                <p className="text-xs text-swiss-secondary">
                  Điều chỉnh giá trị giỏ hàng hoặc chọn kịch bản nhanh để kiểm thử điều kiện và trần giảm giá
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSimulatorOpen(false)}
              className="p-1.5 rounded-lg text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand transition-colors"
              title="Đóng mô phỏng"
              aria-label="Đóng mô phỏng báo giá"
            >
              <X className="w-4 h-4" strokeWidth={1.5} />
            </button>
          </div>

          <div className="flex items-center gap-2 flex-wrap text-xs">
            <span className="text-swiss-secondary font-medium">Kịch bản nhanh:</span>
            {[
              { label: '1 ly trà (45k)', amount: 45000 },
              { label: 'Đơn chuẩn (120k)', amount: 120000 },
              { label: 'Nhóm bạn (250k)', amount: 250000 },
              { label: 'Đơn VIP (500k)', amount: 500000 },
            ].map(preset => (
              <button
                key={preset.amount}
                type="button"
                onClick={() => setSimCartTotal(preset.amount)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-medium tabular-nums transition-colors ${
                  simCartTotal === preset.amount
                    ? 'bg-swiss-dark text-white border-swiss-dark'
                    : 'bg-swiss-canvas text-swiss-dark border-swiss-border hover:bg-swiss-sand'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
            <div className="lg:col-span-7 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-swiss-dark font-medium flex items-center justify-between">
                    <span>Giá trị giỏ hàng (₫)</span>
                    <span className="font-mono text-swiss-pine tabular-nums">
                      {simCartTotal.toLocaleString('vi-VN')} ₫
                    </span>
                  </label>
                  <input
                    type="range"
                    min="0"
                    max="600000"
                    step="5000"
                    value={Math.min(600000, simCartTotal)}
                    onChange={e => setSimCartTotal(Number(e.target.value))}
                    className="w-full accent-swiss-pine cursor-pointer"
                  />
                  <input
                    type="number"
                    step="5000"
                    min="0"
                    value={simCartTotal}
                    onChange={e => setSimCartTotal(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-3.5 py-2 rounded-xl bg-swiss-canvas border border-swiss-border text-swiss-dark font-mono tabular-nums text-sm focus:outline-none focus:border-swiss-dark"
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-swiss-dark font-medium block">Mã coupon thử nghiệm</label>
                  <select
                    value={simSelectedCode}
                    onChange={e => setSimSelectedCode(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-swiss-canvas border border-swiss-border text-swiss-dark font-mono text-sm focus:outline-none focus:border-swiss-dark"
                  >
                    {coupons.map(c => (
                      <option key={c.id} value={c.code}>
                        {c.code} —{' '}
                        {c.ruleType === 'PERCENT'
                          ? `${c.discountPercent}%`
                          : c.ruleType === 'FREE_SHIPPING'
                          ? 'Miễn phí giao'
                          : `${(c.discountFixed || 0).toLocaleString('vi-VN')} ₫`}{' '}
                        ({c.active ? 'Bật' : 'Dừng'})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <label className="text-swiss-secondary text-xs font-medium block">
                    Hình thức nhận
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSimFulfillment('PICKUP')}
                      className={`py-2 px-2 rounded-xl border text-xs text-center transition-colors ${
                        simFulfillment === 'PICKUP'
                          ? 'bg-swiss-dark text-white border-swiss-dark font-medium'
                          : 'bg-swiss-canvas border-swiss-border text-swiss-dark hover:bg-swiss-sand'
                      }`}
                    >
                      Tại quầy
                    </button>
                    <button
                      type="button"
                      onClick={() => setSimFulfillment('DELIVERY')}
                      className={`py-2 px-2 rounded-xl border text-xs text-center transition-colors ${
                        simFulfillment === 'DELIVERY'
                          ? 'bg-swiss-dark text-white border-swiss-dark font-medium'
                          : 'bg-swiss-canvas border-swiss-border text-swiss-dark hover:bg-swiss-sand'
                      }`}
                    >
                      Giao hàng
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-swiss-secondary text-xs font-medium block">
                    Kênh đặt đơn
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSimChannel('WEB')}
                      className={`py-2 px-2 rounded-xl border text-xs text-center transition-colors ${
                        simChannel === 'WEB'
                          ? 'bg-swiss-dark text-white border-swiss-dark font-medium'
                          : 'bg-swiss-canvas border-swiss-border text-swiss-dark hover:bg-swiss-sand'
                      }`}
                    >
                      Website
                    </button>
                    <button
                      type="button"
                      onClick={() => setSimChannel('POS')}
                      className={`py-2 px-2 rounded-xl border text-xs text-center transition-colors ${
                        simChannel === 'POS'
                          ? 'bg-swiss-dark text-white border-swiss-dark font-medium'
                          : 'bg-swiss-canvas border-swiss-border text-swiss-dark hover:bg-swiss-sand'
                      }`}
                    >
                      POS quầy
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-swiss-secondary text-xs font-medium block">
                    Hạng hội viên
                  </label>
                  <select
                    value={simAudience}
                    onChange={e =>
                      setSimAudience(e.target.value as 'ALL' | 'NEW_CUSTOMER' | 'GOLD')
                    }
                    className="w-full px-3 py-2 rounded-xl bg-swiss-canvas border border-swiss-border text-swiss-dark text-xs focus:outline-none focus:border-swiss-dark"
                  >
                    <option value="ALL">Khách vãng lai</option>
                    <option value="NEW_CUSTOMER">Khách mua lần đầu</option>
                    <option value="GOLD">Hội viên Gold & Diamond</option>
                  </select>
                </div>
              </div>

              <div className="p-4 bg-swiss-canvas rounded-xl border border-swiss-border space-y-2.5">
                <div className="text-xs font-medium text-swiss-secondary">
                  Kiểm tra điều kiện Rule Engine
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {simulationResult.checks.map((chk, idx) => (
                    <div
                      key={idx}
                      className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border ${
                        chk.passed
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-rose-50 border-rose-200 text-rose-800'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {chk.passed ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" strokeWidth={1.5} />
                        ) : (
                          <AlertCircle className="w-4 h-4 text-rose-700 shrink-0" strokeWidth={1.5} />
                        )}
                        <span className="truncate">{chk.label}</span>
                      </div>
                      {chk.note && (
                        <span className="text-xs opacity-80 font-mono shrink-0">{chk.note}</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 bg-swiss-canvas p-5 rounded-xl border border-swiss-border flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-center justify-between border-b border-swiss-border pb-2.5">
                  <div className="flex items-center gap-2 text-xs font-medium text-swiss-dark">
                    <FileText className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                    <span>Báo giá chi tiết</span>
                  </div>
                  <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-swiss-sand text-swiss-secondary">
                    AC-02
                  </span>
                </div>

                <div className="space-y-2.5 pt-3 font-mono text-xs tabular-nums">
                  <div className="flex justify-between text-swiss-secondary">
                    <span>Tiền hàng tạm tính</span>
                    <span className="text-swiss-dark">{simCartTotal.toLocaleString('vi-VN')} ₫</span>
                  </div>

                  <div className="flex justify-between text-swiss-secondary">
                    <span>Phí giao ({simFulfillment === 'PICKUP' ? 'tại quầy' : 'giao hàng'})</span>
                    <span className="text-swiss-dark">
                      {simulationResult.deliveryFee > 0
                        ? `+${simulationResult.deliveryFee.toLocaleString('vi-VN')} ₫`
                        : '0 ₫'}
                    </span>
                  </div>

                  {simulationResult.deliveryDiscount > 0 && (
                    <div className="flex justify-between text-sky-700">
                      <span>Tài trợ giao hàng</span>
                      <span>-{simulationResult.deliveryDiscount.toLocaleString('vi-VN')} ₫</span>
                    </div>
                  )}

                  <div className="flex justify-between text-emerald-700">
                    <span>Giảm giá [{simulationResult.target?.code || simSelectedCode}]</span>
                    <span>
                      {simulationResult.discount > 0
                        ? `-${simulationResult.discount.toLocaleString('vi-VN')} ₫`
                        : '0 ₫'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-dashed border-swiss-border space-y-3">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs font-medium text-swiss-secondary">Khách thanh toán</span>
                  <div className="text-2xl font-brand font-normal text-swiss-dark tabular-nums">
                    {simulationResult.total.toLocaleString('vi-VN')} ₫
                  </div>
                </div>

                {simulationResult.eligible ? (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" strokeWidth={1.5} />
                    <span className="tabular-nums">
                      Hợp lệ — tiết kiệm được {simulationResult.totalSaved.toLocaleString('vi-VN')} ₫ (
                      {simulationResult.savedPercent}%)
                    </span>
                  </div>
                ) : (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-700" strokeWidth={1.5} />
                    <span>{simulationResult.errorMsg}</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── 4. SEARCH & QUICK FILTER TOOLBAR ────────────────────────────── */}
      <div className="p-4 bg-swiss-surface rounded-2xl border border-swiss-border space-y-3">
        <div className="flex flex-col xl:flex-row gap-3 items-stretch xl:items-center justify-between">
          <div className="relative flex-1 min-w-0">
            <Search
              className="w-4 h-4 text-swiss-secondary absolute left-3.5 top-1/2 -translate-y-1/2"
              strokeWidth={1.5}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Tìm mã coupon hoặc tên chiến dịch"
              className="w-full pl-10 pr-9 py-2 text-xs rounded-xl border border-swiss-border bg-swiss-canvas focus:outline-none focus:border-swiss-dark text-swiss-dark"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Xóa tìm kiếm"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-lg text-swiss-secondary hover:text-swiss-dark"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            )}
          </div>

          {/* Required quick filter chips via LucianSlidingTabs */}
          <div className="min-w-0">
            <LucianSlidingTabs
              ariaLabel="Lọc nhanh trạng thái coupon"
              tabs={quickFilterTabs}
              value={quickFilter}
              onChange={setQuickFilter}
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs text-swiss-secondary whitespace-nowrap flex items-center gap-1.5">
              <ArrowUpDown className="w-4 h-4" strokeWidth={1.5} />
              <span>Sắp xếp</span>
            </span>
            <select
              value={sortBy}
              onChange={e =>
                setSortBy(e.target.value as 'newest' | 'code' | 'usage' | 'discount')
              }
              aria-label="Sắp xếp danh sách mã"
              className="px-3 py-2 text-xs rounded-xl border border-swiss-border bg-swiss-canvas text-swiss-dark focus:outline-none focus:border-swiss-dark font-medium"
            >
              <option value="usage">Lượt dùng nhiều nhất</option>
              <option value="newest">Mới cập nhật</option>
              <option value="code">Mã A–Z</option>
              <option value="discount">Giá trị giảm cao nhất</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between flex-wrap gap-2.5 pt-3 border-t border-swiss-border">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-xs text-swiss-secondary mr-1 flex items-center gap-1.5">
              <Filter className="w-4 h-4" strokeWidth={1.5} />
              <span>Loại</span>
            </span>
            {(['ALL', 'PERCENT', 'FIXED', 'FREE_SHIPPING'] as const).map(tp => (
              <button
                key={tp}
                type="button"
                onClick={() => setTypeFilter(tp)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors duration-150 ${
                  typeFilter === tp
                    ? 'bg-swiss-pine text-white'
                    : 'bg-swiss-canvas hover:bg-swiss-sand text-swiss-dark border border-swiss-border'
                }`}
              >
                {tp === 'ALL' && 'Tất cả'}
                {tp === 'PERCENT' && 'Theo %'}
                {tp === 'FIXED' && 'Cố định (₫)'}
                {tp === 'FREE_SHIPPING' && 'Freeship'}
              </button>
            ))}

            <span className="text-swiss-border mx-1 hidden sm:inline">|</span>

            <span className="text-xs text-swiss-secondary mr-1 flex items-center gap-1.5">
              <Store className="w-4 h-4" strokeWidth={1.5} />
              <span>Kênh</span>
            </span>
            {(['ALL', 'WEB', 'POS'] as const).map(ch => (
              <button
                key={ch}
                type="button"
                onClick={() => setChannelFilter(ch)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors duration-150 ${
                  channelFilter === ch
                    ? 'bg-swiss-dark text-white'
                    : 'bg-swiss-canvas hover:bg-swiss-sand text-swiss-dark border border-swiss-border'
                }`}
              >
                {ch === 'ALL' && 'Tất cả'}
                {ch === 'WEB' && 'Website'}
                {ch === 'POS' && 'POS quầy'}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {analytics.happyHourCount > 0 && (
              <button
                type="button"
                onClick={() => setHappyHourOnly(prev => !prev)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors duration-150 border ${
                  happyHourOnly
                    ? 'bg-amber-50 text-amber-800 border-amber-300'
                    : 'bg-swiss-canvas text-swiss-secondary border-swiss-border hover:text-swiss-dark'
                }`}
              >
                <Clock className="w-4 h-4" strokeWidth={1.5} />
                <span className="tabular-nums">Giờ vàng ({analytics.happyHourCount})</span>
              </button>
            )}

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="px-2.5 py-1 rounded-lg text-xs font-medium text-swiss-secondary hover:text-swiss-dark bg-swiss-canvas border border-swiss-border hover:bg-swiss-sand flex items-center gap-1.5 transition-colors duration-150"
              >
                <RotateCcw className="w-4 h-4" strokeWidth={1.5} />
                <span>Xóa lọc</span>
              </button>
            )}

            <span className="text-xs font-mono text-swiss-secondary tabular-nums ml-1">
              {filteredCoupons.length}/{coupons.length} mã
            </span>
          </div>
        </div>
      </div>

      {/* ─── 5. COUPONS LISTING: TICKET CARDS OR ANALYTICAL TABLE ─────────── */}
      {filteredCoupons.length === 0 ? (
        <div className="p-12 text-center bg-swiss-surface rounded-2xl border border-dashed border-swiss-border space-y-3">
          <div className="w-12 h-12 mx-auto rounded-full bg-swiss-sand flex items-center justify-center text-swiss-secondary">
            <Tag className="w-5 h-5" strokeWidth={1.5} />
          </div>
          <h3 className="font-brand text-xl text-swiss-dark font-normal">
            Không tìm thấy mã coupon phù hợp
          </h3>
          <p className="text-xs text-swiss-secondary max-w-sm mx-auto">
            Không có mã nào khớp với bộ lọc hiện tại. Hãy xóa bộ lọc hoặc tạo mã ưu đãi mới.
          </p>
          <div className="flex items-center justify-center gap-2 pt-1">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-swiss-border text-swiss-dark text-xs font-medium hover:bg-swiss-canvas transition-colors"
              >
                <RotateCcw className="w-4 h-4" strokeWidth={1.5} />
                <span>Xóa bộ lọc</span>
              </button>
            )}
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-swiss-dark text-white text-xs font-medium hover:bg-swiss-pine transition-colors"
            >
              <Plus className="w-4 h-4" strokeWidth={1.5} />
              <span>Tạo mã ngay</span>
            </button>
          </div>
        </div>
      ) : viewMode === 'grid' ? (
        /* ── VIEW 1: VISUAL TICKET-STYLE COUPON CARDS ── */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredCoupons.map(coupon => {
            const ruleMeta = getCouponRuleMeta(coupon);
            const targetAudience = coupon.targetConfig?.audience || 'ALL';
            const audienceLabel = getAudienceLabel(targetAudience, coupon.targetConfig?.tiers);
            const channelsLabel = formatChannelsLabel(coupon.conditionRules?.channels);
            const happySchedule = coupon.conditionRules?.timeSchedule;
            const usageLimit = coupon.usageLimit || null;
            const daysLeft = getDaysRemaining(coupon.endsAt);
            const isCopied = copiedCode === coupon.code;

            return (
              <article
                key={coupon.id}
                className={`relative rounded-2xl border flex flex-col justify-between overflow-hidden transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  coupon.active
                    ? 'bg-swiss-surface border-swiss-border hover:border-swiss-border-control'
                    : 'bg-swiss-canvas border-swiss-border opacity-85'
                }`}
              >
                <div className="p-5 space-y-4">
                  {/* Top row: 1-click Copy Code pill + 1-tap Active/Pause LucianStretchySwitch */}
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyCode(coupon.code)}
                      title="Nhấn để sao chép mã coupon"
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border font-mono text-xs font-medium transition-colors duration-150 min-w-0 ${
                        isCopied
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-swiss-canvas hover:bg-swiss-sand border-swiss-border text-swiss-dark'
                      }`}
                    >
                      {isCopied ? (
                        <>
                          <Check className="w-4 h-4 text-emerald-700 shrink-0" strokeWidth={1.5} />
                          <span className="truncate">Đã chép</span>
                        </>
                      ) : (
                        <>
                          <Tag className="w-4 h-4 text-swiss-secondary shrink-0" strokeWidth={1.5} />
                          <span className="truncate">{coupon.code}</span>
                          <Copy className="w-4 h-4 text-swiss-secondary shrink-0" strokeWidth={1.5} />
                        </>
                      )}
                    </button>

                    <div className="shrink-0">
                      <LucianStretchySwitch
                        size="sm"
                        checked={coupon.active}
                        disabled={togglingId === coupon.id}
                        onChange={() => handleToggleActive(coupon)}
                        label={coupon.active ? 'Bật' : 'Dừng'}
                        ariaLabel={`Bật hoặc tạm dừng mã ${coupon.code}`}
                      />
                    </div>
                  </div>

                  {/* Discount Hero Block */}
                  <div className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2 flex-wrap">
                      <span className="font-brand text-3xl text-swiss-dark font-normal tabular-nums">
                        {ruleMeta.heroText}
                      </span>
                      <span className="text-xs px-2.5 py-0.5 rounded-lg bg-swiss-canvas border border-swiss-border text-swiss-secondary">
                        {ruleMeta.typeLabel}
                      </span>
                    </div>

                    <h3 className="text-sm font-medium text-swiss-dark line-clamp-1">
                      {coupon.title || coupon.code}
                    </h3>

                    {ruleMeta.capNote && (
                      <p className="text-xs text-amber-800 font-medium tabular-nums">
                        {ruleMeta.capNote}
                      </p>
                    )}

                    {coupon.description && (
                      <p className="text-xs text-swiss-secondary line-clamp-2 leading-relaxed">
                        {coupon.description}
                      </p>
                    )}
                  </div>

                  {/* Audience, Channel & Happy Hour chips in sentence case */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="px-2.5 py-1 rounded-lg text-xs bg-swiss-canvas border border-swiss-border text-swiss-dark inline-flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                      <span>{audienceLabel}</span>
                    </span>

                    <span className="px-2.5 py-1 rounded-lg text-xs bg-swiss-canvas border border-swiss-border text-swiss-secondary">
                      {channelsLabel}
                    </span>

                    {happySchedule?.startTime && (
                      <span className="px-2.5 py-1 rounded-lg text-xs bg-amber-50 border border-amber-200 text-amber-800 inline-flex items-center gap-1.5 tabular-nums">
                        <Clock className="w-4 h-4 text-amber-700" strokeWidth={1.5} />
                        <span>
                          Giờ vàng {happySchedule.startTime}–{happySchedule.endTime}
                        </span>
                      </span>
                    )}
                  </div>

                  {/* Subtle Ticket Dashed Divider Hairline */}
                  <div className="relative py-1">
                    <div className="absolute -left-5 top-1/2 -translate-y-1/2 w-4 h-4 bg-swiss-canvas rounded-r-full border-r border-t border-b border-swiss-border" />
                    <div className="w-full border-t border-dashed border-swiss-border" />
                    <div className="absolute -right-5 top-1/2 -translate-y-1/2 w-4 h-4 bg-swiss-canvas rounded-l-full border-l border-t border-b border-swiss-border" />
                  </div>

                  {/* Visual Quota Meter (#299) + Conditions */}
                  <div className="space-y-3">
                    {usageLimit && usageLimit > 0 ? (
                      <LucianUsageMeter
                        label="Hạn mức lượt dùng"
                        current={coupon.usageCount}
                        max={usageLimit}
                        unit="lượt"
                        warningThresholdPct={80}
                        warningText={
                          coupon.usageCount >= usageLimit
                            ? 'Đã hết lượt sử dụng'
                            : 'Sắp hết lượt (đã dùng ≥ 80%)'
                        }
                      />
                    ) : (
                      <div className="px-3 py-2.5 rounded-xl bg-swiss-canvas border border-swiss-border flex items-center justify-between text-xs tabular-nums">
                        <span className="text-swiss-secondary">Lượt đã sử dụng</span>
                        <span className="font-medium text-swiss-dark">
                          {coupon.usageCount.toLocaleString('vi-VN')} lượt (Không giới hạn)
                        </span>
                      </div>
                    )}

                    <div className="space-y-1.5 text-xs tabular-nums">
                      <div className="flex items-center justify-between">
                        <span className="text-swiss-secondary">Đơn tối thiểu</span>
                        <span className="font-medium text-swiss-dark">
                          {coupon.minSubtotal > 0
                            ? `${coupon.minSubtotal.toLocaleString('vi-VN')} ₫`
                            : 'Không yêu cầu'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-swiss-secondary">Giới hạn / khách</span>
                        <span className="font-medium text-swiss-dark">
                          {coupon.maxUsagePerCustomer ?? 1} lần
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-swiss-secondary">Hiệu lực</span>
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-mono text-swiss-dark truncate">
                            {coupon.startsAt && coupon.endsAt
                              ? `${coupon.startsAt} – ${coupon.endsAt}`
                              : 'Vô thời hạn'}
                          </span>
                          {daysLeft !== null && (
                            <span
                              className={`px-2 py-0.5 rounded-md text-xs font-medium shrink-0 ${
                                daysLeft < 0
                                  ? 'bg-rose-50 text-rose-800 border border-rose-200'
                                  : daysLeft <= 14
                                  ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                  : 'bg-swiss-canvas text-swiss-secondary border border-swiss-border'
                              }`}
                            >
                              {daysLeft < 0 ? 'Hết hạn' : `Còn ${daysLeft} ngày`}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card Footer Actions */}
                <div className="px-4 py-3 bg-swiss-canvas border-t border-swiss-border flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => openSimulatorWithCode(coupon.code)}
                    className="px-3 py-1.5 rounded-xl text-xs font-medium text-swiss-dark bg-swiss-surface hover:bg-swiss-sand border border-swiss-border transition-colors duration-150 flex items-center gap-1.5"
                    title="Mô phỏng tính giá với mã này"
                  >
                    <Calculator className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                    <span>Thử giá</span>
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleDuplicateCoupon(coupon)}
                      className="p-2 rounded-lg hover:bg-swiss-sand text-swiss-secondary hover:text-swiss-dark transition-colors duration-150"
                      title="Nhân bản mã"
                      aria-label={`Nhân bản mã ${coupon.code}`}
                    >
                      <Layers className="w-4 h-4" strokeWidth={1.5} />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(coupon)}
                      className="p-2 rounded-lg hover:bg-swiss-sand text-swiss-secondary hover:text-swiss-dark transition-colors duration-150"
                      title="Chỉnh sửa quy tắc"
                      aria-label={`Chỉnh sửa mã ${coupon.code}`}
                    >
                      <Edit className="w-4 h-4" strokeWidth={1.5} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingCoupon(coupon)}
                      className="p-2 rounded-lg hover:bg-rose-50 text-swiss-secondary hover:text-rose-700 transition-colors duration-150"
                      title="Xóa mã coupon"
                      aria-label={`Xóa mã ${coupon.code}`}
                    >
                      <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        /* ── VIEW 2: ANALYTICAL TABLE ── */
        <div className="bg-swiss-surface rounded-2xl border border-swiss-border overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-swiss-canvas border-b border-swiss-border text-xs text-swiss-secondary font-medium">
                <tr>
                  <th className="py-3 px-4">Mã & chương trình</th>
                  <th className="py-3 px-4">Ưu đãi</th>
                  <th className="py-3 px-4">Đối tượng & kênh</th>
                  <th className="py-3 px-4 text-right">Đơn tối thiểu</th>
                  <th className="py-3 px-4">Lượt dùng / hạn mức</th>
                  <th className="py-3 px-4">Hiệu lực</th>
                  <th className="py-3 px-4 text-center">Trạng thái</th>
                  <th className="py-3 px-4 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-swiss-border">
                {filteredCoupons.map(coupon => {
                  const ruleMeta = getCouponRuleMeta(coupon);
                  const targetAudience = coupon.targetConfig?.audience || 'ALL';
                  const burnRate = coupon.usageLimit
                    ? Math.round((coupon.usageCount / coupon.usageLimit) * 100)
                    : null;
                  const daysLeft = getDaysRemaining(coupon.endsAt);
                  const isCopied = copiedCode === coupon.code;

                  return (
                    <tr
                      key={coupon.id}
                      className="hover:bg-swiss-canvas transition-colors duration-150"
                    >
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => handleCopyCode(coupon.code)}
                          className={`inline-flex items-center gap-1.5 font-mono text-xs px-2.5 py-1 rounded-lg border transition-colors ${
                            isCopied
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : 'bg-swiss-canvas hover:bg-swiss-sand border-swiss-border text-swiss-dark'
                          }`}
                          title="Nhấn để sao chép mã"
                        >
                          {isCopied ? (
                            <>
                              <Check className="w-4 h-4 text-emerald-700" strokeWidth={1.5} />
                              <span>Đã chép</span>
                            </>
                          ) : (
                            <>
                              <span>{coupon.code}</span>
                              <Copy className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                            </>
                          )}
                        </button>
                        <div className="font-medium text-swiss-dark mt-1 line-clamp-1">
                          {coupon.title || coupon.code}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 tabular-nums">
                        <div className="font-brand text-base text-swiss-dark font-normal">
                          {ruleMeta.heroText}
                        </div>
                        {ruleMeta.capNote && (
                          <div className="text-xs text-amber-800">{ruleMeta.capNote}</div>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="text-xs font-medium text-swiss-dark">
                          {getAudienceLabel(targetAudience, coupon.targetConfig?.tiers)}
                        </div>
                        <div className="text-xs text-swiss-secondary mt-0.5">
                          {formatChannelsLabel(coupon.conditionRules?.channels)}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-swiss-dark">
                        {coupon.minSubtotal > 0
                          ? `${coupon.minSubtotal.toLocaleString('vi-VN')} ₫`
                          : '0 ₫'}
                      </td>

                      <td className="py-3.5 px-4 tabular-nums">
                        <div className="font-mono text-xs text-swiss-dark">
                          {coupon.usageCount} / {coupon.usageLimit || '∞'}
                          {burnRate !== null && (
                            <span className="text-swiss-secondary ml-1">({burnRate}%)</span>
                          )}
                        </div>
                        {burnRate !== null && (
                          <div className="w-24 h-1.5 bg-swiss-sand rounded-full mt-1.5 overflow-hidden">
                            <div
                              className={`h-full ${burnRate >= 80 ? 'bg-rose-600' : 'bg-swiss-pine'}`}
                              style={{ width: `${Math.min(100, burnRate)}%` }}
                            />
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 font-mono text-xs text-swiss-secondary tabular-nums">
                        <div>
                          {coupon.startsAt && coupon.endsAt
                            ? `${coupon.startsAt} – ${coupon.endsAt}`
                            : 'Vô thời hạn'}
                        </div>
                        {daysLeft !== null && (
                          <span
                            className={`text-xs font-sans font-medium ${
                              daysLeft < 0
                                ? 'text-rose-700'
                                : daysLeft <= 14
                                ? 'text-amber-800'
                                : 'text-swiss-secondary'
                            }`}
                          >
                            {daysLeft < 0 ? 'Đã hết hạn' : `Còn ${daysLeft} ngày`}
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex justify-center">
                          <LucianStretchySwitch
                            size="sm"
                            checked={coupon.active}
                            disabled={togglingId === coupon.id}
                            onChange={() => handleToggleActive(coupon)}
                            ariaLabel={`Bật hoặc tạm dừng mã ${coupon.code}`}
                          />
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openSimulatorWithCode(coupon.code)}
                            className="p-2 rounded-lg text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand transition-colors"
                            title="Thử giá"
                            aria-label={`Thử giá với mã ${coupon.code}`}
                          >
                            <Calculator className="w-4 h-4" strokeWidth={1.5} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDuplicateCoupon(coupon)}
                            className="p-2 rounded-lg text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand transition-colors"
                            title="Nhân bản"
                            aria-label={`Nhân bản mã ${coupon.code}`}
                          >
                            <Layers className="w-4 h-4" strokeWidth={1.5} />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(coupon)}
                            className="p-2 rounded-lg text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand transition-colors"
                            title="Chỉnh sửa"
                            aria-label={`Chỉnh sửa mã ${coupon.code}`}
                          >
                            <Edit className="w-4 h-4" strokeWidth={1.5} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingCoupon(coupon)}
                            className="p-2 rounded-lg text-swiss-secondary hover:text-rose-700 hover:bg-rose-50 transition-colors"
                            title="Xóa"
                            aria-label={`Xóa mã ${coupon.code}`}
                          >
                            <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ─── 6. UNIFIED HYBRID RULE ENGINE STUDIO MODAL (Q02) ─────────────── */}
      {isModalOpen && (
        <ModalPortal onClose={() => setIsModalOpen(false)}>
          <div className="fixed inset-0 z-50 bg-swiss-dark/50 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
            <form
              onSubmit={handleSaveCouponSubmit}
              className="bg-swiss-surface rounded-2xl border border-swiss-border shadow-2xl max-w-4xl w-full flex flex-col max-h-[94vh] overflow-hidden"
            >
              {/* Modal Header */}
              <div className="p-5 border-b border-swiss-border flex items-center justify-between bg-swiss-canvas">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-swiss-sand border border-swiss-border flex items-center justify-center text-swiss-pine shrink-0">
                    {editingCoupon ? (
                      <Edit className="w-4 h-4" strokeWidth={1.5} />
                    ) : (
                      <Tag className="w-4 h-4" strokeWidth={1.5} />
                    )}
                  </div>
                  <div>
                    <h3 className="font-brand text-xl text-swiss-dark font-normal">
                      {editingCoupon ? (
                        <>
                          Chỉnh sửa chiến dịch{' '}
                          <span className="font-mono text-swiss-pine">{editingCoupon.code}</span>
                        </>
                      ) : (
                        'Tạo chiến dịch khuyến mãi mới'
                      )}
                    </h3>
                    <p className="text-xs text-swiss-secondary">
                      Thiết lập đối tượng khách hàng, điều kiện kích hoạt đa kênh và kiểm soát hạn mức (Q02)
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  aria-label="Đóng hộp thoại"
                  className="p-1.5 text-swiss-secondary hover:text-swiss-dark rounded-lg hover:bg-swiss-sand transition-colors"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>

              {/* Tab Navigation (Stepper) */}
              <div className="flex border-b border-swiss-border bg-swiss-sand p-1.5 text-xs font-medium gap-1">
                {MODAL_TABS.map((tab, idx) => {
                  const Icon = tab.icon;
                  const isCurrent = activeModalTab === tab.id;
                  const isPast = idx < currentTabIndex;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveModalTab(tab.id)}
                      className={`flex-1 py-2 px-3 rounded-xl flex items-center justify-center gap-2 transition-colors ${
                        isCurrent
                          ? 'bg-swiss-surface text-swiss-dark border border-swiss-border'
                          : isPast
                          ? 'text-emerald-700 hover:bg-swiss-surface/60'
                          : 'text-swiss-secondary hover:text-swiss-dark'
                      }`}
                    >
                      {isPast ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-700" strokeWidth={1.5} />
                      ) : (
                        <Icon className="w-4 h-4" strokeWidth={1.5} />
                      )}
                      <span className="hidden sm:inline">{tab.label}</span>
                      <span className="sm:hidden">{tab.shortLabel}</span>
                    </button>
                  );
                })}
              </div>

              {/* Modal Body: Split Form + Live Voucher Preview */}
              <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
                <div className="lg:col-span-7 space-y-4">
                  {/* TAB 1: THÔNG TIN CHUNG */}
                  {activeModalTab === 'GENERAL' && (
                    <div className="space-y-4">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-medium text-swiss-dark">
                            Mã khuyến mãi (Coupon Code) *
                          </label>
                          {!editingCoupon && (
                            <button
                              type="button"
                              onClick={generateRandomCode}
                              className="text-xs text-swiss-pine hover:underline flex items-center gap-1.5 font-medium"
                            >
                              <RefreshCw className="w-4 h-4" strokeWidth={1.5} />
                              <span>Tạo mã ngẫu nhiên</span>
                            </button>
                          )}
                        </div>
                        <input
                          type="text"
                          required
                          disabled={Boolean(editingCoupon)}
                          placeholder="Ví dụ: TEA10, CHAOBANMOI"
                          value={formData.code}
                          onChange={e =>
                            setFormData(prev => ({
                              ...prev,
                              code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''),
                            }))
                          }
                          className="w-full px-3.5 py-2.5 rounded-xl border border-swiss-border bg-swiss-canvas font-mono font-medium text-swiss-dark focus:outline-none focus:border-swiss-dark disabled:opacity-60 text-sm"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-swiss-dark">
                          Tiêu đề chiến dịch *
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="Ví dụ: Ưu đãi trà sen thượng hạng 10%"
                          value={formData.title}
                          onChange={e => setFormData(prev => ({ ...prev, title: e.target.value }))}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-swiss-border bg-swiss-canvas text-swiss-dark focus:outline-none focus:border-swiss-dark"
                        />
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <label className="text-xs font-medium text-swiss-dark flex items-center gap-1.5">
                            <Calendar className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                            <span>Thời gian hiệu lực</span>
                          </label>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {[
                              { label: '7 ngày', val: 7 as const },
                              { label: '30 ngày', val: 30 as const },
                              { label: 'Hết tháng', val: 'END_OF_MONTH' as const },
                              { label: 'Hết năm', val: 'END_OF_YEAR' as const },
                            ].map(p => (
                              <button
                                key={p.label}
                                type="button"
                                onClick={() => applyDatePreset(p.val)}
                                className="px-2.5 py-1 rounded-lg bg-swiss-canvas hover:bg-swiss-sand border border-swiss-border text-xs font-medium text-swiss-dark transition-colors"
                              >
                                {p.label}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <span className="text-xs text-swiss-secondary block">Ngày bắt đầu</span>
                            <input
                              type="date"
                              value={formData.startsAt}
                              onChange={e =>
                                setFormData(prev => ({ ...prev, startsAt: e.target.value }))
                              }
                              className="w-full px-3 py-2 rounded-xl border border-swiss-border bg-swiss-canvas text-swiss-dark focus:outline-none focus:border-swiss-dark font-mono"
                            />
                          </div>
                          <div className="space-y-1">
                            <span className="text-xs text-swiss-secondary block">Ngày kết thúc</span>
                            <input
                              type="date"
                              value={formData.endsAt}
                              onChange={e =>
                                setFormData(prev => ({ ...prev, endsAt: e.target.value }))
                              }
                              className="w-full px-3 py-2 rounded-xl border border-swiss-border bg-swiss-canvas text-swiss-dark focus:outline-none focus:border-swiss-dark font-mono"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-swiss-dark">
                          Mô tả và thể lệ áp dụng
                        </label>
                        <textarea
                          rows={3}
                          value={formData.description}
                          onChange={e =>
                            setFormData(prev => ({ ...prev, description: e.target.value }))
                          }
                          placeholder="Nội dung điều khoản hiển thị cho khách hàng và thu ngân tại quầy"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-swiss-border bg-swiss-canvas text-swiss-dark focus:outline-none focus:border-swiss-dark resize-none"
                        />
                      </div>

                      <div className="pt-1 flex items-center justify-between p-3 rounded-xl bg-swiss-canvas border border-swiss-border">
                        <span className="text-xs text-swiss-dark font-medium">
                          Kích hoạt chiến dịch ngay khi lưu
                        </span>
                        <LucianStretchySwitch
                          size="sm"
                          checked={formData.active}
                          onChange={checked => setFormData(prev => ({ ...prev, active: checked }))}
                          ariaLabel="Kích hoạt chiến dịch ngay khi lưu"
                        />
                      </div>
                    </div>
                  )}

                  {/* TAB 2: ĐỐI TƯỢNG ÁP DỤNG */}
                  {activeModalTab === 'TARGET' && (
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <label className="text-xs font-medium text-swiss-dark block">
                          Phân khúc mục tiêu (Target Config) *
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {[
                            {
                              id: 'ALL',
                              label: 'Tất cả khách hàng',
                              desc: 'Áp dụng cho mọi đơn hàng hợp lệ',
                            },
                            {
                              id: 'NEW_CUSTOMER',
                              label: 'Khách hàng mới',
                              desc: 'Chỉ áp dụng cho đơn đầu tiên',
                            },
                            {
                              id: 'MEMBERSHIP_TIER',
                              label: 'Hạng hội viên',
                              desc: 'Theo thẻ Silver, Gold, Diamond',
                            },
                            {
                              id: 'SPECIFIC_CUSTOMERS',
                              label: 'Tặng khách cụ thể',
                              desc: 'Theo mã khách hàng hoặc SĐT',
                            },
                          ].map(target => (
                            <button
                              key={target.id}
                              type="button"
                              onClick={() =>
                                setFormData(prev => ({
                                  ...prev,
                                  audience: target.id as typeof formData.audience,
                                }))
                              }
                              className={`p-3.5 rounded-xl border text-left transition-colors ${
                                formData.audience === target.id
                                  ? 'bg-swiss-sand border-swiss-pine text-swiss-dark'
                                  : 'border-swiss-border hover:bg-swiss-canvas bg-swiss-surface text-swiss-dark'
                              }`}
                            >
                              <div className="flex items-center gap-2 font-medium">
                                <span
                                  className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                                    formData.audience === target.id
                                      ? 'border-swiss-pine'
                                      : 'border-swiss-border-control'
                                  }`}
                                >
                                  {formData.audience === target.id && (
                                    <span className="w-2 h-2 rounded-full bg-swiss-pine" />
                                  )}
                                </span>
                                <span>{target.label}</span>
                              </div>
                              <p className="text-xs text-swiss-secondary mt-1 ml-5">{target.desc}</p>
                            </button>
                          ))}
                        </div>
                      </div>

                      {formData.audience === 'MEMBERSHIP_TIER' && (
                        <div className="p-4 bg-swiss-canvas rounded-xl border border-swiss-border space-y-2.5">
                          <label className="text-xs font-medium text-swiss-dark block">
                            Chọn các hạng thẻ được phép áp dụng
                          </label>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {(['MEMBER', 'SILVER', 'GOLD', 'DIAMOND'] as const).map(tier => (
                              <label
                                key={tier}
                                className="flex items-center gap-2 text-xs text-swiss-dark font-medium cursor-pointer"
                              >
                                <input
                                  type="checkbox"
                                  checked={formData.tiers.includes(tier)}
                                  onChange={e => {
                                    const next = e.target.checked
                                      ? [...formData.tiers, tier]
                                      : formData.tiers.filter(t => t !== tier);
                                    setFormData(prev => ({ ...prev, tiers: next }));
                                  }}
                                  className="rounded cursor-pointer"
                                />
                                <span>{tier}</span>
                              </label>
                            ))}
                          </div>
                        </div>
                      )}

                      {formData.audience === 'SPECIFIC_CUSTOMERS' && (
                        <div className="p-4 bg-swiss-canvas rounded-xl border border-swiss-border space-y-2">
                          <label className="text-xs font-medium text-swiss-dark block">
                            Danh sách mã khách hàng hoặc số điện thoại (cách nhau dấu phẩy)
                          </label>
                          <textarea
                            rows={2}
                            placeholder="Ví dụ: 0912345678, 0987654321, cus_vip1"
                            value={formData.customerIdsText}
                            onChange={e =>
                              setFormData(prev => ({ ...prev, customerIdsText: e.target.value }))
                            }
                            className="w-full px-3.5 py-2.5 rounded-xl border border-swiss-border bg-swiss-surface text-swiss-dark focus:outline-none focus:border-swiss-dark"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {/* TAB 3: ĐIỀU KIỆN KÍCH HOẠT */}
                  {activeModalTab === 'CONDITIONS' && (
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <label className="text-xs font-medium text-swiss-dark">
                            Đơn tối thiểu (₫) & số ly tối thiểu
                          </label>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {[0, 50000, 80000, 100000, 150000, 200000].map(val => (
                              <button
                                key={val}
                                type="button"
                                onClick={() => setFormData(prev => ({ ...prev, minSubtotal: val }))}
                                className={`px-2.5 py-1 rounded-lg text-xs font-mono tabular-nums transition-colors ${
                                  formData.minSubtotal === val
                                    ? 'bg-swiss-pine text-white font-medium'
                                    : 'bg-swiss-canvas hover:bg-swiss-sand text-swiss-dark border border-swiss-border'
                                }`}
                              >
                                {val === 0 ? '0 ₫' : `${val / 1000}k`}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <input
                            type="number"
                            step="5000"
                            value={formData.minSubtotal}
                            onChange={e =>
                              setFormData(prev => ({
                                ...prev,
                                minSubtotal: Math.max(0, Number(e.target.value) || 0),
                              }))
                            }
                            className="w-full px-3.5 py-2.5 rounded-xl border border-swiss-border bg-swiss-canvas text-swiss-dark font-mono tabular-nums focus:outline-none focus:border-swiss-dark"
                          />

                          <input
                            type="number"
                            min="0"
                            placeholder="Số ly tối thiểu (0 = không giới hạn)"
                            value={formData.minQuantity}
                            onChange={e =>
                              setFormData(prev => ({
                                ...prev,
                                minQuantity: Math.max(0, Number(e.target.value) || 0),
                              }))
                            }
                            className="w-full px-3.5 py-2.5 rounded-xl border border-swiss-border bg-swiss-canvas text-swiss-dark font-mono tabular-nums focus:outline-none focus:border-swiss-dark"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-swiss-dark block">
                          Kênh bán hàng áp dụng
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          <label className="flex items-center gap-2 p-3 rounded-xl border border-swiss-border bg-swiss-canvas cursor-pointer">
                            <input
                              type="checkbox"
                              checked={formData.channels.includes('WEB')}
                              onChange={e => {
                                const next = e.target.checked
                                  ? [...formData.channels, 'WEB']
                                  : formData.channels.filter(c => c !== 'WEB');
                                setFormData(prev => ({ ...prev, channels: next }));
                              }}
                              className="rounded cursor-pointer"
                            />
                            <Smartphone className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                            <span className="font-medium text-swiss-dark">Website & Mobile</span>
                          </label>

                          <label className="flex items-center gap-2 p-3 rounded-xl border border-swiss-border bg-swiss-canvas cursor-pointer">
                            <input
                              type="checkbox"
                              checked={formData.channels.includes('POS')}
                              onChange={e => {
                                const next = e.target.checked
                                  ? [...formData.channels, 'POS']
                                  : formData.channels.filter(c => c !== 'POS');
                                setFormData(prev => ({ ...prev, channels: next }));
                              }}
                              className="rounded cursor-pointer"
                            />
                            <Store className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                            <span className="font-medium text-swiss-dark">POS thu ngân tại quầy</span>
                          </label>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-swiss-dark block">
                          Hình thức nhận hàng
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          <label className="flex items-center gap-2 p-3 rounded-xl border border-swiss-border bg-swiss-canvas cursor-pointer">
                            <input
                              type="checkbox"
                              checked={formData.fulfillmentKinds.includes('DELIVERY')}
                              onChange={e => {
                                const next = e.target.checked
                                  ? [...formData.fulfillmentKinds, 'DELIVERY']
                                  : formData.fulfillmentKinds.filter(c => c !== 'DELIVERY');
                                setFormData(prev => ({ ...prev, fulfillmentKinds: next }));
                              }}
                              className="rounded cursor-pointer"
                            />
                            <Truck className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                            <span className="font-medium text-swiss-dark">Giao hàng tận nơi</span>
                          </label>

                          <label className="flex items-center gap-2 p-3 rounded-xl border border-swiss-border bg-swiss-canvas cursor-pointer">
                            <input
                              type="checkbox"
                              checked={formData.fulfillmentKinds.includes('PICKUP')}
                              onChange={e => {
                                const next = e.target.checked
                                  ? [...formData.fulfillmentKinds, 'PICKUP']
                                  : formData.fulfillmentKinds.filter(c => c !== 'PICKUP');
                                setFormData(prev => ({ ...prev, fulfillmentKinds: next }));
                              }}
                              className="rounded cursor-pointer"
                            />
                            <Store className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                            <span className="font-medium text-swiss-dark">Nhận tại quầy</span>
                          </label>
                        </div>
                      </div>

                      <div className="p-4 bg-swiss-canvas rounded-xl border border-swiss-border space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-swiss-dark flex items-center gap-2">
                            <Clock className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                            <span>Khung giờ vàng (Happy Hour)</span>
                          </span>
                          <LucianStretchySwitch
                            size="sm"
                            checked={formData.hasHappyHour}
                            onChange={checked =>
                              setFormData(prev => ({ ...prev, hasHappyHour: checked }))
                            }
                            ariaLabel="Bật hoặc tắt khung giờ vàng Happy Hour"
                          />
                        </div>

                        {formData.hasHappyHour && (
                          <div className="grid grid-cols-2 gap-3 pt-1">
                            <div className="space-y-1">
                              <label className="text-xs text-swiss-secondary block">Giờ bắt đầu</label>
                              <input
                                type="time"
                                value={formData.happyHourStart}
                                onChange={e =>
                                  setFormData(prev => ({ ...prev, happyHourStart: e.target.value }))
                                }
                                className="w-full px-3 py-2 rounded-xl border border-swiss-border bg-swiss-surface text-swiss-dark font-mono"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-xs text-swiss-secondary block">Giờ kết thúc</label>
                              <input
                                type="time"
                                value={formData.happyHourEnd}
                                onChange={e =>
                                  setFormData(prev => ({ ...prev, happyHourEnd: e.target.value }))
                                }
                                className="w-full px-3 py-2 rounded-xl border border-swiss-border bg-swiss-surface text-swiss-dark font-mono"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* TAB 4: MỨC ƯU ĐÃI & HẠN MỨC */}
                  {activeModalTab === 'REWARDS' && (
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <label className="text-xs font-medium text-swiss-dark block">
                          Loại hình ưu đãi *
                        </label>
                        <div className="grid grid-cols-3 gap-2">
                          {[
                            { id: 'PERCENT', label: 'Theo phần trăm (%)', icon: Percent },
                            { id: 'FIXED', label: 'Cố định (₫)', icon: DollarSign },
                            { id: 'FREE_SHIPPING', label: 'Miễn phí giao', icon: Truck },
                          ].map(type => {
                            const Icon = type.icon;
                            return (
                              <button
                                key={type.id}
                                type="button"
                                onClick={() =>
                                  setFormData(prev => ({
                                    ...prev,
                                    rewardType: type.id as typeof formData.rewardType,
                                  }))
                                }
                                className={`p-3 rounded-xl border text-center transition-colors flex flex-col items-center gap-1.5 ${
                                  formData.rewardType === type.id
                                    ? 'bg-swiss-pine text-white border-swiss-pine font-medium'
                                    : 'border-swiss-border hover:bg-swiss-canvas bg-swiss-surface text-swiss-dark'
                                }`}
                              >
                                <Icon className="w-4 h-4" strokeWidth={1.5} />
                                <span className="text-xs">{type.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {formData.rewardType === 'PERCENT' && (
                        <div className="p-4 bg-swiss-canvas rounded-xl border border-swiss-border space-y-3">
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <span className="text-xs font-medium text-swiss-dark">Chọn nhanh tỷ lệ</span>
                            <div className="flex gap-1.5">
                              {[10, 15, 20, 25, 30].map(pct => (
                                <button
                                  key={pct}
                                  type="button"
                                  onClick={() =>
                                    setFormData(prev => ({ ...prev, discountPercent: pct }))
                                  }
                                  className={`px-2.5 py-1 rounded-lg text-xs font-mono tabular-nums ${
                                    formData.discountPercent === pct
                                      ? 'bg-swiss-dark text-white font-medium'
                                      : 'bg-swiss-surface border border-swiss-border text-swiss-dark'
                                  }`}
                                >
                                  {pct}%
                                </button>
                              ))}
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1">
                              <label className="text-xs font-medium text-swiss-dark block">
                                Tỷ lệ giảm (%) *
                              </label>
                              <input
                                type="number"
                                min="1"
                                max="100"
                                value={formData.discountPercent}
                                onChange={e =>
                                  setFormData(prev => ({
                                    ...prev,
                                    discountPercent: Number(e.target.value) || 0,
                                  }))
                                }
                                className="w-full px-3 py-2 rounded-xl border border-swiss-border bg-swiss-surface font-mono tabular-nums text-swiss-dark focus:outline-none focus:border-swiss-dark"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-xs font-medium text-swiss-dark block">
                                Mức giảm tối đa (₫)
                              </label>
                              <input
                                type="number"
                                step="5000"
                                value={formData.maxDiscount}
                                onChange={e =>
                                  setFormData(prev => ({
                                    ...prev,
                                    maxDiscount: Number(e.target.value) || 0,
                                  }))
                                }
                                className="w-full px-3 py-2 rounded-xl border border-swiss-border bg-swiss-surface font-mono tabular-nums text-swiss-dark focus:outline-none focus:border-swiss-dark"
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      {formData.rewardType === 'FIXED' && (
                        <div className="p-4 bg-swiss-canvas rounded-xl border border-swiss-border space-y-2.5">
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <label className="text-xs font-medium text-swiss-dark">
                              Số tiền giảm cố định (₫) *
                            </label>
                            <div className="flex gap-1.5">
                              {[15000, 20000, 30000, 50000].map(amt => (
                                <button
                                  key={amt}
                                  type="button"
                                  onClick={() =>
                                    setFormData(prev => ({ ...prev, discountFixed: amt }))
                                  }
                                  className={`px-2.5 py-1 rounded-lg text-xs font-mono tabular-nums ${
                                    formData.discountFixed === amt
                                      ? 'bg-swiss-pine text-white font-medium'
                                      : 'bg-swiss-surface border border-swiss-border text-swiss-dark'
                                  }`}
                                >
                                  {amt / 1000}k
                                </button>
                              ))}
                            </div>
                          </div>
                          <input
                            type="number"
                            step="5000"
                            value={formData.discountFixed}
                            onChange={e =>
                              setFormData(prev => ({
                                ...prev,
                                discountFixed: Number(e.target.value) || 0,
                              }))
                            }
                            className="w-full px-3.5 py-2.5 rounded-xl border border-swiss-border bg-swiss-surface font-mono tabular-nums text-swiss-dark focus:outline-none focus:border-swiss-dark"
                          />
                        </div>
                      )}

                      {formData.rewardType === 'FREE_SHIPPING' && (
                        <div className="p-4 bg-swiss-canvas rounded-xl border border-swiss-border space-y-1.5">
                          <label className="text-xs font-medium text-swiss-dark block">
                            Hỗ trợ phí giao hàng tối đa (₫)
                          </label>
                          <input
                            type="number"
                            step="1000"
                            value={formData.shippingDiscountMax}
                            onChange={e =>
                              setFormData(prev => ({
                                ...prev,
                                shippingDiscountMax: Number(e.target.value) || 0,
                              }))
                            }
                            className="w-full px-3.5 py-2.5 rounded-xl border border-swiss-border bg-swiss-surface font-mono tabular-nums text-swiss-dark focus:outline-none focus:border-swiss-dark"
                          />
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-3 pt-1">
                        <div className="space-y-1">
                          <label className="text-xs font-medium text-swiss-dark block">
                            Tổng lượt dùng toàn hệ thống
                          </label>
                          <input
                            type="number"
                            min="0"
                            placeholder="Không giới hạn"
                            value={formData.usageLimit === null ? '' : formData.usageLimit}
                            onChange={e =>
                              setFormData(prev => ({
                                ...prev,
                                usageLimit: e.target.value ? Number(e.target.value) : null,
                              }))
                            }
                            className="w-full px-3.5 py-2 rounded-xl border border-swiss-border bg-swiss-canvas font-mono tabular-nums text-swiss-dark focus:outline-none focus:border-swiss-dark"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-xs font-medium text-swiss-dark block">
                            Giới hạn / khách hàng (lần)
                          </label>
                          <input
                            type="number"
                            min="1"
                            value={formData.maxUsagePerCustomer}
                            onChange={e =>
                              setFormData(prev => ({
                                ...prev,
                                maxUsagePerCustomer: Math.max(1, Number(e.target.value) || 1),
                              }))
                            }
                            className="w-full px-3.5 py-2 rounded-xl border border-swiss-border bg-swiss-canvas font-mono tabular-nums text-swiss-dark focus:outline-none focus:border-swiss-dark"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Live Voucher Preview (Right Side) */}
                <div className="lg:col-span-5 bg-swiss-canvas p-5 rounded-2xl border border-swiss-border flex flex-col justify-between space-y-4">
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 text-xs font-medium text-swiss-secondary border-b border-swiss-border pb-2.5">
                      <Tag className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                      <span>Xem trước thẻ coupon</span>
                    </div>

                    <div className="bg-swiss-surface rounded-2xl border border-swiss-border p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-medium text-xs bg-swiss-canvas text-swiss-dark px-2.5 py-1 rounded-lg border border-swiss-border">
                          {formData.code || 'MA_UU_DAI'}
                        </span>
                        <span
                          className={`text-xs px-2.5 py-0.5 rounded-full font-medium border ${
                            formData.active
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-swiss-sand text-swiss-secondary border-swiss-border'
                          }`}
                        >
                          {formData.active ? 'Đang bật' : 'Tạm dừng'}
                        </span>
                      </div>

                      <div className="space-y-1">
                        <h4 className="text-sm font-medium text-swiss-dark line-clamp-1">
                          {formData.title || 'Tiêu đề chương trình khuyến mãi'}
                        </h4>
                        <div className="text-2xl font-brand font-normal text-swiss-dark tabular-nums">
                          {formData.rewardType === 'PERCENT'
                            ? `${formData.discountPercent}%`
                            : formData.rewardType === 'FREE_SHIPPING'
                            ? 'Miễn phí giao'
                            : `${formData.discountFixed.toLocaleString('vi-VN')} ₫`}
                        </div>
                        {formData.rewardType === 'PERCENT' && formData.maxDiscount > 0 && (
                          <div className="text-xs text-amber-800 font-medium tabular-nums">
                            Tối đa {formData.maxDiscount.toLocaleString('vi-VN')} ₫
                          </div>
                        )}
                      </div>

                      <div className="pt-2.5 border-t border-dashed border-swiss-border text-xs space-y-1.5 text-swiss-secondary tabular-nums">
                        <div className="flex justify-between">
                          <span>Đơn tối thiểu</span>
                          <span className="font-medium text-swiss-dark">
                            {formData.minSubtotal > 0
                              ? `${formData.minSubtotal.toLocaleString('vi-VN')} ₫`
                              : '0 ₫'}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>Kênh bán</span>
                          <span className="text-swiss-dark">
                            {formData.channels.length > 0
                              ? formatChannelsLabel(formData.channels)
                              : 'Chưa chọn'}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>Đối tượng</span>
                          <span className="text-swiss-dark font-medium">
                            {getAudienceLabel(formData.audience, formData.tiers)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="p-3.5 bg-swiss-surface rounded-xl border border-swiss-border text-xs space-y-1 tabular-nums">
                      <div className="text-xs text-swiss-secondary">
                        Ước tính trên đơn {previewSample.sampleOrder.toLocaleString('vi-VN')} ₫
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-swiss-secondary">Khách được giảm</span>
                        <span className="font-mono font-medium text-emerald-700">
                          -{previewSample.saved.toLocaleString('vi-VN')} ₫
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="p-3 bg-swiss-surface rounded-xl border border-swiss-border text-xs text-swiss-secondary flex items-start gap-2">
                    <Info className="w-4 h-4 shrink-0 text-swiss-secondary mt-0.5" strokeWidth={1.5} />
                    <span>
                      Quy tắc này áp dụng đồng bộ trên Website và POS tại quầy ngay sau khi lưu
                    </span>
                  </div>
                </div>
              </div>

              {/* Modal Footer Controls with Stepper */}
              <div className="p-4 border-t border-swiss-border bg-swiss-canvas flex items-center justify-between gap-2">
                <div className="text-xs text-swiss-secondary font-medium hidden sm:block tabular-nums">
                  Bước {currentTabIndex + 1}/{MODAL_TABS.length}
                </div>

                <div className="flex items-center gap-2 ml-auto">
                  {currentTabIndex > 0 && (
                    <button
                      type="button"
                      onClick={() => setActiveModalTab(MODAL_TABS[currentTabIndex - 1].id)}
                      className="px-3.5 py-2 rounded-xl border border-swiss-border bg-swiss-surface hover:bg-swiss-sand text-swiss-dark text-xs font-medium flex items-center gap-1.5 transition-colors"
                    >
                      <ChevronLeft className="w-4 h-4" strokeWidth={1.5} />
                      <span>Quay lại</span>
                    </button>
                  )}

                  {currentTabIndex < MODAL_TABS.length - 1 && (
                    <button
                      type="button"
                      onClick={() => setActiveModalTab(MODAL_TABS[currentTabIndex + 1].id)}
                      className="px-4 py-2 rounded-xl bg-swiss-sand border border-swiss-border hover:bg-swiss-surface text-swiss-dark text-xs font-medium flex items-center gap-1.5 transition-colors"
                    >
                      <span>Tiếp theo</span>
                      <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-3.5 py-2 rounded-xl border border-swiss-border text-swiss-secondary hover:text-swiss-dark text-xs font-medium transition-colors"
                  >
                    Hủy
                  </button>

                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-swiss-dark hover:bg-swiss-pine text-white text-xs font-medium transition-colors"
                  >
                    {editingCoupon ? 'Cập nhật' : 'Lưu chiến dịch'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </ModalPortal>
      )}

      {/* ─── 7. DELETE CONFIRMATION MODAL ────────────────────────────────── */}
      {deletingCoupon && (
        <ModalPortal onClose={() => setDeletingCoupon(null)}>
          <div className="fixed inset-0 z-50 bg-swiss-dark/50 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-swiss-surface p-6 rounded-2xl border border-swiss-border shadow-xl max-w-sm w-full space-y-4">
              <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center">
                <Trash2 className="w-4 h-4" strokeWidth={1.5} />
              </div>
              <div className="space-y-1">
                <h3 className="font-brand text-xl text-swiss-dark font-normal">
                  Xóa mã ưu đãi
                </h3>
                <p className="text-xs text-swiss-secondary leading-relaxed">
                  Bạn có chắc chắn muốn xóa mã{' '}
                  <span className="font-mono font-medium text-swiss-dark">
                    {deletingCoupon.code}
                  </span>{' '}
                  khỏi kho khuyến mãi? Khách hàng và thu ngân sẽ không thể áp dụng mã này nữa.
                </p>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDeletingCoupon(null)}
                  className="px-4 py-2 rounded-xl border border-swiss-border hover:bg-swiss-canvas text-swiss-dark text-xs font-medium transition-colors"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteCoupon(deletingCoupon)}
                  className="px-4 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-medium transition-colors"
                >
                  Xác nhận xóa
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
