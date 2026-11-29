'use client';

import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import {
  LayoutDashboard,
  Store,
  Coffee,
  Layers,
  Package,
  DollarSign,
  HeartHandshake,
  Users,
  Settings,
  Tag,
  FileText,
  Globe,
  Search,
  AlertTriangle,
  CheckCircle,
  Info,
  LogOut,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  ShieldAlert,
  ArrowLeft,
  ArrowRight,
  Menu,
  X,
  ShoppingBag,
  Sun,
  Moon,
  UserCheck,
} from 'lucide-react';
import { useStaffAuth, isCustomerActor } from '../../context/StaffAuthContext';
import { useTheme } from '../../context/ThemeContext';
import { apiRequest } from '../../lib/api';
import PosPanel from './pos-panel';
import ThemeToggle from '../../components/ThemeToggle';
import './components/lucian/lucian-dashboard.css';
import './components/lucian/lucian-backoffice.css';
import { LucianCommandPalette, CommandPaletteItem } from './components/lucian/LucianCommandPalette';
import { LucianSlidingTabs } from './components/lucian/LucianSlidingTabs';

const ManagerSkeleton = () => (
  <div className="space-y-6 p-6">
    <div className="flex items-center justify-between pb-4 border-b border-swiss-border">
      <div className="space-y-2">
        <div className="h-3 w-28 bg-swiss-sand/70 rounded" />
        <div className="h-7 w-64 bg-swiss-sand rounded" />
      </div>
      <div className="h-9 w-32 bg-swiss-sand/70 rounded-lg" />
    </div>
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <div className="h-28 bg-white border border-swiss-border rounded-2xl" />
      <div className="h-28 bg-white border border-swiss-border rounded-2xl" />
      <div className="h-28 bg-white border border-swiss-border rounded-2xl" />
    </div>
    <div className="h-96 bg-white border border-swiss-border rounded-2xl w-full" />
  </div>
);

const CatalogManager = dynamic(() => import('./components/CatalogManager'), {
  ssr: false,
  loading: () => <ManagerSkeleton />,
});
const InventoryManager = dynamic(() => import('./components/InventoryManager'), {
  ssr: false,
  loading: () => <ManagerSkeleton />,
});
const PromotionsManager = dynamic(() => import('./components/PromotionsManager'), {
  ssr: false,
  loading: () => <ManagerSkeleton />,
});
const StaffManager = dynamic(() => import('./components/StaffManager'), {
  ssr: false,
  loading: () => <ManagerSkeleton />,
});
const CustomerCareManager = dynamic(() => import('./components/CustomerCareManager'), {
  ssr: false,
  loading: () => <ManagerSkeleton />,
});
const CmsMediaManager = dynamic(() => import('./components/CmsMediaManager'), {
  ssr: false,
  loading: () => <ManagerSkeleton />,
});
const KdsOrdersHub = dynamic(() => import('./components/KdsOrdersHub'), {
  ssr: false,
  loading: () => <ManagerSkeleton />,
});
const FinanceManager = dynamic(() => import('./components/FinanceManager'), {
  ssr: false,
  loading: () => <ManagerSkeleton />,
});
const CustomerPortal = dynamic(() => import('./components/CustomerPortal'), {
  ssr: false,
  loading: () => <ManagerSkeleton />,
});
const DashboardManager = dynamic(() => import('./components/DashboardManager'), {
  ssr: false,
  loading: () => <ManagerSkeleton />,
});
const SettingsStudio = dynamic(() => import('./components/SettingsStudio'), {
  ssr: false,
  loading: () => <ManagerSkeleton />,
});

export const VALID_BACKOFFICE_TABS = [
  'dashboard',
  'pos',
  'orders',
  'catalog',
  'inventory',
  'finance',
  'cskh',
  'staff',
  'settings',
  'customer_portal',
] as const;

export type BackofficeTab = (typeof VALID_BACKOFFICE_TABS)[number];
export type FinanceSubTab = 'cash' | 'promotions';
export type StaffSubTab = 'members' | 'roles' | 'audit';
export type SettingsSubTab = 'store' | 'cms';

const WORKSPACE_TITLES: Record<BackofficeTab, string> = {
  dashboard: 'Tổng quan & Báo cáo',
  pos: 'POS tại quầy',
  orders: 'Bếp KDS & Đơn hàng',
  catalog: 'Thực đơn & Món',
  inventory: 'Kho & Công thức BOM',
  finance: 'Tài chính & Ưu đãi',
  cskh: 'Khách hàng & CSKH',
  staff: 'Nhân sự, Quyền & Audit',
  settings: 'Cửa hàng & CMS',
  customer_portal: 'Cổng khách hàng & Ưu đãi',
};

const LEGACY_TAB_MAP: Record<string, BackofficeTab> = {
  kds: 'orders',
  reports: 'dashboard',
  promotions: 'finance',
  audit: 'staff',
  cms: 'settings',
};

function normalizeLegacyTab(raw: string | null): BackofficeTab | null {
  if (!raw) return null;
  const mapped = LEGACY_TAB_MAP[raw] ?? raw;
  return VALID_BACKOFFICE_TABS.includes(mapped as BackofficeTab)
    ? (mapped as BackofficeTab)
    : null;
}

function readRawTabFromLocation(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const queryTab = params.get('tab');
    if (queryTab && normalizeLegacyTab(queryTab)) return queryTab;

    const segments = window.location.pathname.replace(/\/+$/, '').split('/');
    const lastSegment = segments[segments.length - 1] || null;
    if (lastSegment && normalizeLegacyTab(lastSegment)) return lastSegment;

    const saved = localStorage.getItem('verite_backoffice_tab');
    if (saved && normalizeLegacyTab(saved)) return saved;
  } catch {}
  return null;
}

export default function BackofficePage() {
  const router = useRouter();
  const { isDark, toggleTheme } = useTheme();
  const [navigationOpen, setNavigationOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const {
    actor,
    csrfToken,
    isAuthenticated,
    isLoading,
    logout,
    hasPermission,
    canAccessTab,
    getAllowedTabs,
    getPrimaryRoleName,
  } = useStaffAuth();

  const [activeTab, setActiveTab] = useState<BackofficeTab>(
    () => normalizeLegacyTab(readRawTabFromLocation()) ?? 'dashboard'
  );
  const [financeSubTab, setFinanceSubTab] = useState<FinanceSubTab>(
    () => (readRawTabFromLocation() === 'promotions' ? 'promotions' : 'cash')
  );
  const [staffSubTab, setStaffSubTab] = useState<StaffSubTab>(
    () => (readRawTabFromLocation() === 'audit' ? 'audit' : 'members')
  );
  const [settingsSubTab, setSettingsSubTab] = useState<SettingsSubTab>(
    () => (readRawTabFromLocation() === 'cms' ? 'cms' : 'store')
  );
  const [staffNavKey, setStaffNavKey] = useState(0);

  // Global Backoffice Toast Stack (shows specific 403 / API / network errors immediately)
  const [globalToasts, setGlobalToasts] = useState<
    Array<{
      id: string;
      type: 'error' | 'warning' | 'info' | 'success';
      title: string;
      message: string;
      createdAt: number;
    }>
  >([]);

  const pushGlobalToast = useCallback(
    (type: 'error' | 'warning' | 'info' | 'success', title: string, message: string) => {
      const now = Date.now();
      const key = `${type}:${title}:${message}`;
      const id = `${now}_${Math.random().toString(36).slice(2, 7)}`;
      setGlobalToasts((prev) => {
        const filtered = prev.filter((t) => `${t.type}:${t.title}:${t.message}` !== key);
        return [...filtered.slice(-3), { id, type, title, message, createdAt: now }];
      });
      setTimeout(() => {
        setGlobalToasts((prev) => (prev.some((t) => t.id === id) ? prev.filter((t) => t.id !== id) : prev));
      }, 6500);
    },
    []
  );

  useEffect(() => {
    const handleApiError = (event: Event) => {
      const detail = (event as CustomEvent<{ status?: number; code?: string; message?: string }>).detail;
      if (!detail?.message) return;
      const title =
        detail.status === 403
          ? 'Không đủ quyền truy cập (403)'
          : detail.status === 409
          ? 'Xung đột dữ liệu (409)'
          : detail.status === 0
          ? 'Lỗi kết nối máy chủ'
          : detail.status && detail.status >= 500
          ? `Lỗi máy chủ (${detail.status})`
          : 'Thao tác không thành công';
      pushGlobalToast('error', title, detail.message);
    };
    window.addEventListener('verite:api-error', handleApiError);
    return () => window.removeEventListener('verite:api-error', handleApiError);
  }, [pushGlobalToast]);

  // Global Ctrl+K / Cmd+K shortcut for LucianCommandPalette
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const applyLegacySubTab = useCallback((raw: string | null) => {
    if (raw === 'promotions') {
      setFinanceSubTab('promotions');
    } else if (raw === 'audit') {
      setStaffSubTab('audit');
      setStaffNavKey((k) => k + 1);
    } else if (raw === 'cms') {
      setSettingsSubTab('cms');
    }
  }, []);

  // Synchronize URL search params and localStorage with active tab
  const syncUrlWithTab = useCallback((tab: BackofficeTab, replace: boolean = false) => {
    if (typeof window === 'undefined') return;
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.get('tab') !== tab) {
        url.searchParams.set('tab', tab);
        const targetUrl = url.pathname + url.search + url.hash;
        if (replace) {
          window.history.replaceState(null, '', targetUrl);
        } else {
          window.history.pushState(null, '', targetUrl);
        }
      }
      localStorage.setItem('verite_backoffice_tab', tab);
    } catch {}
  }, []);

  const handleTabChange = useCallback(
    (rawTab: BackofficeTab | string) => {
      const tab = normalizeLegacyTab(rawTab);
      if (!tab) return;
      if (!canAccessTab(tab)) {
        pushGlobalToast(
          'error',
          'Không đủ quyền truy cập',
          `Tài khoản của bạn không có quyền mở phân hệ "${WORKSPACE_TITLES[tab] || tab}".`
        );
        return;
      }
      applyLegacySubTab(rawTab);
      setActiveTab(tab);
      syncUrlWithTab(tab, false);
    },
    [applyLegacySubTab, canAccessTab, pushGlobalToast, syncUrlWithTab]
  );

  // Handle browser Back / Forward buttons (popstate)
  useEffect(() => {
    const handlePopState = () => {
      if (typeof window === 'undefined') return;
      const params = new URLSearchParams(window.location.search);
      const rawQuery = params.get('tab');
      const queryTab = normalizeLegacyTab(rawQuery);
      if (queryTab) {
        if (canAccessTab(queryTab)) {
          applyLegacySubTab(rawQuery);
          setActiveTab(queryTab);
        }
      } else {
        const segments = window.location.pathname.replace(/\/+$/, '').split('/');
        const rawSegment = segments[segments.length - 1] || null;
        const lastSegment = normalizeLegacyTab(rawSegment);
        if (lastSegment && canAccessTab(lastSegment)) {
          applyLegacySubTab(rawSegment);
          setActiveTab(lastSegment);
        }
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [applyLegacySubTab, canAccessTab]);

  // Select the role's main workspace once for each authenticated identity or restore from URL/storage
  const initializedIdentity = useRef<string | null>(null);
  useEffect(() => {
    if (!actor) {
      initializedIdentity.current = null;
      return;
    }

    const identity = actor.id + ':' + actor.roleIds.join(',') + ':' + actor.permissions.join(',');
    const allowed = getAllowedTabs();
    if (initializedIdentity.current !== identity) {
      initializedIdentity.current = identity;

      let destination: BackofficeTab | null = null;
      let rawSource: string | null = null;

      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const rawQuery = params.get('tab');
        const normalizedQuery = normalizeLegacyTab(rawQuery);
        if (normalizedQuery && allowed.includes(normalizedQuery)) {
          destination = normalizedQuery;
          rawSource = rawQuery;
        }

        if (!destination) {
          const segments = window.location.pathname.replace(/\/+$/, '').split('/');
          const rawSegment = segments[segments.length - 1] || null;
          const normalizedSegment = normalizeLegacyTab(rawSegment);
          if (normalizedSegment && allowed.includes(normalizedSegment)) {
            destination = normalizedSegment;
            rawSource = rawSegment;
          }
        }

        if (!destination) {
          try {
            const rawSaved = localStorage.getItem('verite_backoffice_tab');
            const normalizedSaved = normalizeLegacyTab(rawSaved);
            if (normalizedSaved && allowed.includes(normalizedSaved)) {
              destination = normalizedSaved;
              rawSource = rawSaved;
            }
          } catch {}
        }
      }

      if (!destination) {
        const roleTabs: Record<string, string> = {
          role_manager: 'dashboard',
          role_cashier: 'pos',
          role_barista: 'orders',
          role_inventory: 'inventory',
          role_warehouse: 'inventory',
          role_cskh: 'cskh',
          role_support: 'cskh',
          role_customer: 'customer_portal',
        };
        const isManager =
          actor.roleIds.includes('role_admin') ||
          actor.roleIds.includes('role_manager') ||
          actor.roleIds.includes('admin') ||
          actor.permissions.includes('staff.manage') ||
          actor.username === 'quan-ly' ||
          actor.displayName?.toLowerCase().includes('quản lý') ||
          actor.roleName?.toLowerCase().includes('quản lý');
        const preferred = isManager
          ? 'dashboard'
          : actor.roleIds.map((role) => roleTabs[role]).find((tab) => tab && allowed.includes(tab));
        const permissionTabs: Array<[string, string]> = [
          ['staff.manage', 'dashboard'],
          ['pos.sell', 'pos'],
          ['kitchen.read', 'orders'],
          ['inventory.read', 'inventory'],
          ['care.read', 'cskh'],
          ['customer.portal', 'customer_portal'],
        ];
        const permissionTab = permissionTabs.find(
          ([permission, tab]) => actor.permissions.includes(permission) && allowed.includes(tab)
        )?.[1];
        destination = (preferred || permissionTab || allowed[0] || 'dashboard') as BackofficeTab;
      }

      if (destination) {
        applyLegacySubTab(rawSource);
        setActiveTab(destination);
        syncUrlWithTab(destination, true);
      }
    } else if (allowed.length > 0 && !allowed.includes(activeTab)) {
      const fallback = allowed[0] as BackofficeTab;
      setActiveTab(fallback);
      syncUrlWithTab(fallback, true);
      pushGlobalToast(
        'warning',
        'Quyền hạn đã thay đổi',
        'Bạn không còn quyền truy cập phân hệ trước đó. Hệ thống đã chuyển sang phân hệ được phép.'
      );
    }
  }, [actor, activeTab, applyLegacySubTab, getAllowedTabs, pushGlobalToast, syncUrlWithTab]);

  // Sub-tab permission gating and automatic fallback
  const canViewCash = hasPermission('cash.manage') || hasPermission('finance.read');
  const canViewPromotions = hasPermission('pricing.promotions') || hasPermission('pricing.manage');
  const canViewStaffManage = hasPermission('staff.manage');
  const canViewAudit = hasPermission('audit.read');
  const canViewStoreSettings = hasPermission('settings.read') || hasPermission('settings.write');
  const canViewCms = hasPermission('cms.write') || hasPermission('cms.manage');

  const effectiveFinanceSubTab: FinanceSubTab =
    financeSubTab === 'promotions'
      ? canViewPromotions
        ? 'promotions'
        : 'cash'
      : canViewCash
      ? 'cash'
      : canViewPromotions
      ? 'promotions'
      : 'cash';

  const effectiveStaffSubTab: StaffSubTab =
    staffSubTab === 'audit'
      ? canViewAudit
        ? 'audit'
        : 'members'
      : canViewStaffManage
      ? staffSubTab
      : canViewAudit
      ? 'audit'
      : staffSubTab;

  const effectiveSettingsSubTab: SettingsSubTab =
    settingsSubTab === 'cms'
      ? canViewCms
        ? 'cms'
        : 'store'
      : canViewStoreSettings
      ? 'store'
      : canViewCms
      ? 'cms'
      : 'store';

  const financeSubTabs = useMemo(() => {
    const list: Array<{ id: FinanceSubTab; label: string }> = [];
    if (canViewCash) list.push({ id: 'cash', label: 'Ca tiền mặt & Hoàn tiền' });
    if (canViewPromotions) list.push({ id: 'promotions', label: 'Khuyến mãi & Coupon' });
    return list;
  }, [canViewCash, canViewPromotions]);

  const settingsSubTabs = useMemo(() => {
    const list: Array<{ id: SettingsSubTab; label: string }> = [];
    if (canViewStoreSettings) list.push({ id: 'store', label: 'Cài đặt cửa hàng' });
    if (canViewCms) list.push({ id: 'cms', label: 'CMS Trang chủ & Media' });
    return list;
  }, [canViewStoreSettings, canViewCms]);

  // Live shell indicators (store name, active cash shift, KDS queue count, dashboard attention count)
  const [storeDisplayName, setStoreDisplayName] = useState('VÉRITÉ Haute Théologie · Pasteur Flagship');
  const [cashShift, setCashShift] = useState({ shiftId: '', status: 'CLOSED' });
  const [kdsQueueCount, setKdsQueueCount] = useState(0);
  const [attentionCount, setAttentionCount] = useState(0);

  const refreshStoreName = useCallback(async () => {
    try {
      const res = await apiRequest<{ displayName?: string }>('/api/v1/settings/store', { silent: true });
      if (res.ok && res.data?.displayName) {
        setStoreDisplayName(res.data.displayName);
      }
    } catch {}
  }, []);

  const refreshKdsCount = useCallback(async () => {
    try {
      const res = await apiRequest<{ items?: unknown[] }>('/api/v1/fulfillment/preparation-queue', {
        silent: true,
      });
      if (res.ok && Array.isArray(res.data?.items)) {
        setKdsQueueCount(res.data.items.length);
      }
    } catch {}
  }, []);

  const refreshAttentionCount = useCallback(async () => {
    try {
      const res = await apiRequest<{ items?: unknown[] }>('/api/v1/dashboard/tasks', { silent: true });
      if (res.ok && Array.isArray(res.data?.items)) {
        setAttentionCount(res.data.items.length);
      }
    } catch {}
  }, []);

  const refreshCashShift = useCallback(async () => {
    try {
      const res = await apiRequest<{ items?: Array<{ shiftId?: string; id?: string; status?: string }> }>(
        '/api/v1/payments/cash-shifts',
        { silent: true }
      );
      if (res.ok && Array.isArray(res.data?.items)) {
        const openShift = res.data.items.find((s) => s.status === 'OPEN');
        if (openShift) {
          setCashShift({
            shiftId: openShift.shiftId || openShift.id || '',
            status: 'OPEN',
          });
        } else {
          setCashShift({ shiftId: '', status: 'CLOSED' });
        }
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (!actor || isCustomerActor(actor)) return;
    if (hasPermission('cash.manage') || hasPermission('finance.read') || hasPermission('pos.sell')) {
      void refreshCashShift();
    }
    if (canAccessTab('orders')) {
      void refreshKdsCount();
    }
    if (canAccessTab('dashboard')) {
      void refreshAttentionCount();
    }
    if (hasPermission('settings.read') || canAccessTab('dashboard')) {
      void refreshStoreName();
    }
  }, [
    actor,
    canAccessTab,
    hasPermission,
    refreshAttentionCount,
    refreshCashShift,
    refreshKdsCount,
    refreshStoreName,
  ]);

  useEffect(() => {
    if (!actor || isCustomerActor(actor) || !canAccessTab(activeTab)) return;
    if (activeTab === 'orders') {
      void refreshKdsCount();
    } else if (activeTab === 'dashboard') {
      void refreshAttentionCount();
    } else if (activeTab === 'settings') {
      void refreshStoreName();
    } else if (
      (activeTab === 'finance' || activeTab === 'pos') &&
      (hasPermission('cash.manage') || hasPermission('finance.read') || hasPermission('pos.sell'))
    ) {
      void refreshCashShift();
    }
  }, [
    actor,
    activeTab,
    canAccessTab,
    hasPermission,
    refreshAttentionCount,
    refreshCashShift,
    refreshKdsCount,
    refreshStoreName,
  ]);

  // Real-time SSE listener for KDS badge count (staff with orders access only)
  useEffect(() => {
    if (!actor || isCustomerActor(actor) || !canAccessTab('orders')) return;
    let evtSource: EventSource | null = null;
    try {
      evtSource = new EventSource('/api/v1/streams/updates?scope=KITCHEN');
      evtSource.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data);
          if (parsed.eventType === 'SNAPSHOT_CHANGED') {
            void refreshKdsCount();
          }
        } catch {}
      };
    } catch {}
    return () => {
      if (evtSource) evtSource.close();
    };
  }, [actor, canAccessTab, refreshKdsCount]);

  // Dynamic Command Palette items (Lucian #046)
  const paletteItems = useMemo<CommandPaletteItem[]>(() => {
    const items: CommandPaletteItem[] = [];

    if (canAccessTab('dashboard')) {
      items.push({
        id: 'ws-dashboard',
        label: 'Tổng quan & Báo cáo',
        group: 'Vận hành trực tiếp',
        icon: <LayoutDashboard strokeWidth={1.5} />,
        onSelect: () => handleTabChange('dashboard'),
      });
    }
    if (canAccessTab('pos')) {
      items.push({
        id: 'ws-pos',
        label: 'POS tại quầy',
        group: 'Vận hành trực tiếp',
        icon: <Store strokeWidth={1.5} />,
        onSelect: () => handleTabChange('pos'),
      });
    }
    if (canAccessTab('orders')) {
      items.push({
        id: 'ws-orders',
        label: 'Bếp KDS & Đơn hàng',
        group: 'Vận hành trực tiếp',
        icon: <Coffee strokeWidth={1.5} />,
        onSelect: () => handleTabChange('orders'),
      });
    }

    if (canAccessTab('catalog')) {
      items.push({
        id: 'ws-catalog',
        label: 'Thực đơn & Món',
        group: 'Hàng hóa & Tài chính',
        icon: <Layers strokeWidth={1.5} />,
        onSelect: () => handleTabChange('catalog'),
      });
    }
    if (canAccessTab('inventory')) {
      items.push({
        id: 'ws-inventory',
        label: 'Kho & Công thức BOM',
        group: 'Hàng hóa & Tài chính',
        icon: <Package strokeWidth={1.5} />,
        onSelect: () => handleTabChange('inventory'),
      });
    }
    if (canAccessTab('finance') && canViewCash) {
      items.push({
        id: 'ws-finance',
        label: 'Tài chính & Ca tiền mặt',
        group: 'Hàng hóa & Tài chính',
        icon: <DollarSign strokeWidth={1.5} />,
        onSelect: () => {
          setFinanceSubTab('cash');
          handleTabChange('finance');
        },
      });
    }
    if (canAccessTab('finance') && canViewPromotions) {
      items.push({
        id: 'deep-promotions',
        label: 'Khuyến mãi & Coupon',
        group: 'Hàng hóa & Tài chính',
        icon: <Tag strokeWidth={1.5} />,
        onSelect: () => {
          setFinanceSubTab('promotions');
          handleTabChange('finance');
        },
      });
    }

    if (canAccessTab('cskh')) {
      items.push({
        id: 'ws-cskh',
        label: 'Khách hàng & CSKH',
        group: 'Khách hàng & Hệ thống',
        icon: <HeartHandshake strokeWidth={1.5} />,
        onSelect: () => handleTabChange('cskh'),
      });
    }
    if (canAccessTab('staff') && canViewStaffManage) {
      items.push({
        id: 'ws-staff',
        label: 'Nhân sự & Phân quyền',
        group: 'Khách hàng & Hệ thống',
        icon: <Users strokeWidth={1.5} />,
        onSelect: () => {
          setStaffSubTab('members');
          setStaffNavKey((k) => k + 1);
          handleTabChange('staff');
        },
      });
    }
    if (canAccessTab('staff') && canViewAudit) {
      items.push({
        id: 'deep-audit',
        label: 'Nhật ký Audit',
        group: 'Khách hàng & Hệ thống',
        icon: <FileText strokeWidth={1.5} />,
        onSelect: () => {
          setStaffSubTab('audit');
          setStaffNavKey((k) => k + 1);
          handleTabChange('staff');
        },
      });
    }
    if (canAccessTab('settings') && canViewStoreSettings) {
      items.push({
        id: 'ws-settings',
        label: 'Cài đặt cửa hàng',
        group: 'Khách hàng & Hệ thống',
        icon: <Settings strokeWidth={1.5} />,
        onSelect: () => {
          setSettingsSubTab('store');
          handleTabChange('settings');
        },
      });
    }
    if (canAccessTab('settings') && canViewCms) {
      items.push({
        id: 'deep-cms',
        label: 'CMS Trang chủ',
        group: 'Khách hàng & Hệ thống',
        icon: <Globe strokeWidth={1.5} />,
        onSelect: () => {
          setSettingsSubTab('cms');
          handleTabChange('settings');
        },
      });
    }

    items.push({
      id: 'act-theme',
      label: 'Chuyển giao diện Sáng/Tối',
      group: 'Tiện ích',
      icon: isDark ? <Sun strokeWidth={1.5} /> : <Moon strokeWidth={1.5} />,
      onSelect: () => toggleTheme(),
    });

    return items;
  }, [
    canAccessTab,
    canViewAudit,
    canViewCash,
    canViewCms,
    canViewPromotions,
    canViewStaffManage,
    canViewStoreSettings,
    handleTabChange,
    isDark,
    toggleTheme,
  ]);

  const handleLogout = async () => {
    await logout();
    router.push('/login');
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-swiss-canvas flex items-center justify-center p-6 text-swiss-dark font-sans">
        <div className="text-center space-y-3">
          <div className="w-12 h-12 rounded-xl bg-swiss-dark text-white flex items-center justify-center font-brand text-2xl mx-auto">
            V
          </div>
          <p className="text-xs text-swiss-secondary font-medium">
            Đang xác thực quyền truy cập VÉRITÉ
          </p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated || !actor) {
    return (
      <div className="relative min-h-screen bg-swiss-canvas flex items-center justify-center p-6 text-swiss-dark font-sans">
        <div className="fixed top-4 right-4 z-40">
          <ThemeToggle variant="pill" />
        </div>
        <div className="w-full max-w-lg bg-white rounded-2xl border border-swiss-border p-8 sm:p-10 text-center space-y-6 animate-fade-up">
          <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-7 h-7" strokeWidth={1.5} />
          </div>

          <div className="space-y-2">
            <span className="text-xs font-medium px-3 py-1 bg-rose-50 text-rose-800 border border-rose-200 rounded-md inline-block">
              Khu vực giới hạn · Phân quyền vận hành
            </span>
            <h2 className="font-brand text-2xl sm:text-3xl text-swiss-dark font-normal">
              Yêu cầu đăng nhập vận hành
            </h2>
            <p className="text-xs text-swiss-secondary max-w-md mx-auto leading-relaxed">
              Phân hệ Backoffice, POS và Quản trị dành riêng cho nhân sự được phân quyền (Quản lý, Thu ngân, Barista, Thủ kho, CSKH).
            </p>
          </div>

          <div className="p-4 bg-emerald-50/80 rounded-xl border border-emerald-200/80 text-left text-xs text-emerald-950 flex items-start gap-3">
            <ShoppingBag className="w-4 h-4 text-emerald-700 flex-shrink-0 mt-0.5" strokeWidth={1.5} />
            <p className="text-xs leading-relaxed">
              <strong className="font-medium">Dành cho khách hàng:</strong> Quý khách không cần đăng nhập vẫn có thể xem thực đơn trà cổ thụ, tùy chỉnh ly và đặt hàng trực tiếp tại trang chủ.
            </p>
          </div>

          <div className="space-y-2.5 pt-2">
            <Link
              href="/login?redirect=/backoffice"
              className="w-full py-3 bg-swiss-dark hover:bg-swiss-pine text-white rounded-xl text-xs font-medium transition-colors duration-150 flex items-center justify-center gap-2"
            >
              <span>Đăng nhập cổng vận hành (MFA)</span>
              <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
            </Link>
            <Link
              href="/"
              className="w-full py-3 border border-swiss-border hover:border-swiss-dark text-swiss-dark rounded-xl text-xs font-medium transition-colors duration-150 flex items-center justify-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />
              <span>Về trang chủ đặt hàng</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Members use a standalone Member Lounge layout without Backoffice admin chrome
  if (isCustomerActor(actor)) {
    return <CustomerPortal />;
  }

  const allowedBackofficeTabs = getAllowedTabs();
  if (allowedBackofficeTabs.length === 0) {
    return (
      <div className="relative min-h-screen bg-swiss-canvas flex items-center justify-center p-6 text-swiss-dark font-sans">
        <div className="fixed top-4 right-4 z-40">
          <ThemeToggle variant="pill" />
        </div>
        <div className="w-full max-w-lg bg-white rounded-2xl border border-rose-200 p-8 sm:p-10 text-center space-y-6 animate-fade-up">
          <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-7 h-7" strokeWidth={1.5} />
          </div>
          <div className="space-y-2">
            <span className="text-xs font-medium px-3 py-1 bg-rose-50 text-rose-800 border border-rose-200 rounded-md inline-block">
              Chưa có quyền vận hành
            </span>
            <h2 className="font-brand text-2xl sm:text-3xl text-swiss-dark font-normal">
              Tài khoản chưa được cấp quyền truy cập
            </h2>
            <p className="text-xs text-swiss-secondary max-w-md mx-auto leading-relaxed">
              Tài khoản <strong className="font-medium text-swiss-dark">{actor.displayName}</strong> hiện chưa được phân quyền cho bất kỳ phân hệ quản trị nào. Vui lòng liên hệ Tổng Quản Lý để được cấp quyền.
            </p>
          </div>
          <div className="space-y-2.5 pt-2">
            <Link
              href="/"
              className="w-full py-3 bg-swiss-dark hover:bg-swiss-pine text-white rounded-xl text-xs font-medium transition-colors duration-150 flex items-center justify-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" strokeWidth={1.5} />
              <span>Về trang chủ</span>
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="w-full py-3 border border-swiss-border hover:border-rose-300 hover:text-rose-700 text-swiss-dark rounded-xl text-xs font-medium transition-colors duration-150"
            >
              Đăng xuất
            </button>
          </div>
        </div>
      </div>
    );
  }

  const navGroups = [
    {
      title: 'Vận hành trực tiếp',
      items: [
        {
          id: 'dashboard',
          label: 'Tổng quan & Báo cáo',
          icon: LayoutDashboard,
          badge: attentionCount > 0 ? `${attentionCount}` : null,
        },
        { id: 'pos', label: 'POS tại quầy', icon: Store, badge: null },
        {
          id: 'orders',
          label: 'Bếp KDS & Đơn hàng',
          icon: Coffee,
          badge: kdsQueueCount > 0 ? `${kdsQueueCount}` : null,
        },
      ],
    },
    {
      title: 'Hàng hóa & Tài chính',
      items: [
        { id: 'catalog', label: 'Thực đơn & Món', icon: Layers, badge: null },
        { id: 'inventory', label: 'Kho & Công thức BOM', icon: Package, badge: null },
        { id: 'finance', label: 'Tài chính & Ưu đãi', icon: DollarSign, badge: null },
      ],
    },
    {
      title: 'Khách hàng & Hệ thống',
      items: [
        { id: 'cskh', label: 'Khách hàng & CSKH', icon: HeartHandshake, badge: null },
        { id: 'staff', label: 'Nhân sự, Quyền & Audit', icon: Users, badge: null },
        { id: 'settings', label: 'Cửa hàng & CMS', icon: Settings, badge: null },
      ],
    },
    {
      title: 'Đặc quyền thành viên',
      items: [
        { id: 'customer_portal', label: 'Cổng khách hàng & Ưu đãi', icon: UserCheck, badge: null },
      ],
    },
  ];

  const isShiftOpen = cashShift.status === 'OPEN' && !!cashShift.shiftId;

  return (
    <div className="admin-shell min-h-screen md:h-screen md:overflow-hidden bg-swiss-canvas flex flex-col md:flex-row text-swiss-dark font-sans">
      {/* Sidebar Navigation */}
      <aside
        className={`admin-sidebar sticky top-0 z-30 w-full ${
          sidebarCollapsed ? 'md:w-16 p-2' : 'md:w-64 p-4'
        } bg-white border-b md:border-b-0 border-r-0 md:border-r border-swiss-border flex flex-col justify-between md:h-screen md:overflow-y-auto max-h-screen overflow-y-auto flex-shrink-0`}
      >
        <div className="space-y-4">
          {/* Brand & Live Shift Status */}
          <div className={`pb-3 border-b border-swiss-border ${sidebarCollapsed ? 'space-y-2' : 'space-y-3'}`}>
            <div className={`flex items-center ${sidebarCollapsed ? 'flex-col gap-2' : 'justify-between gap-2'}`}>
              <div className={`flex items-center min-w-0 ${sidebarCollapsed ? 'justify-center' : 'gap-2.5'}`}>
                <div className="w-8 h-8 rounded-lg bg-swiss-dark text-white flex items-center justify-center font-brand text-lg font-medium flex-shrink-0">
                  V
                </div>
                {!sidebarCollapsed && (
                  <div className="min-w-0">
                    <span className="font-brand text-lg text-swiss-dark block select-none leading-tight whitespace-nowrap font-medium">
                      VÉRITÉ
                    </span>
                    <span className="text-xs text-swiss-secondary block whitespace-nowrap">
                      Haute Théologie · Hub
                    </span>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
                title={sidebarCollapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
                aria-label={sidebarCollapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
                className="hidden md:flex items-center justify-center w-8 h-8 rounded-lg text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand/60 transition-colors duration-150 flex-shrink-0"
              >
                {sidebarCollapsed ? (
                  <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
                ) : (
                  <ChevronLeft className="w-4 h-4" strokeWidth={1.5} />
                )}
              </button>

              <button
                type="button"
                className="admin-menu-toggle md:hidden"
                aria-label={navigationOpen ? 'Đóng danh mục quản trị' : 'Mở danh mục quản trị'}
                aria-expanded={navigationOpen}
                aria-controls="admin-navigation"
                onClick={() => setNavigationOpen((open) => !open)}
              >
                {navigationOpen ? <X className="w-4 h-4" strokeWidth={1.5} /> : <Menu className="w-4 h-4" strokeWidth={1.5} />}
              </button>
            </div>

            {!sidebarCollapsed ? (
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-swiss-canvas border border-swiss-border text-xs text-swiss-secondary tabular-nums">
                <span
                  className={`w-2 h-2 rounded-full flex-shrink-0 ${
                    isShiftOpen ? 'bg-emerald-500 animate-pulse' : 'bg-amber-600'
                  }`}
                />
                <span className="whitespace-nowrap truncate">
                  {isShiftOpen ? `Pasteur · Ca #${cashShift.shiftId}` : 'Pasteur · Chưa mở ca'}
                </span>
              </div>
            ) : (
              <div
                className="hidden md:flex justify-center py-1"
                title={isShiftOpen ? `Pasteur · Ca #${cashShift.shiftId}` : 'Pasteur · Chưa mở ca'}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    isShiftOpen ? 'bg-emerald-500 animate-pulse' : 'bg-amber-600'
                  }`}
                />
              </div>
            )}
          </div>

          {/* 9 Unified Workspaces across 3 Groups */}
          <nav
            id="admin-navigation"
            aria-label="Danh mục quản trị"
            className={`admin-navigation ${navigationOpen ? 'admin-navigation-open' : ''}`}
            onClick={(event) => {
              if ((event.target as HTMLElement).closest('button')) setNavigationOpen(false);
            }}
          >
            {navGroups.map((group, gIdx) => {
              const accessibleItems = group.items.filter((item) => canAccessTab(item.id));
              if (accessibleItems.length === 0) return null;

              return (
                <div
                  key={group.title}
                  className={gIdx > 0 && !sidebarCollapsed ? 'mt-5 space-y-1' : 'space-y-1'}
                >
                  {!sidebarCollapsed ? (
                    <span className="text-xs font-medium text-swiss-secondary px-3 pb-1 block whitespace-nowrap">
                      {group.title}
                    </span>
                  ) : (
                    gIdx > 0 && <div className="h-px bg-swiss-border my-2" />
                  )}

                  {accessibleItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleTabChange(item.id)}
                        title={item.label}
                        className={`w-full flex items-center text-sm rounded-lg relative border transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                          sidebarCollapsed
                            ? 'justify-center p-2'
                            : 'justify-between px-3 py-2'
                        } ${
                          isActive
                            ? 'bg-swiss-sand text-swiss-dark font-medium border-swiss-dark/15 dark:bg-[#262421] dark:text-[#EFE9DE] dark:border-[rgba(239,233,222,0.14)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                            : 'text-swiss-secondary border-transparent hover:text-swiss-dark hover:bg-swiss-sand/50'
                        }`}
                      >
                        <div className={`flex items-center min-w-0 ${sidebarCollapsed ? 'justify-center' : 'gap-2'}`}>
                          <Icon
                            className={`w-4 h-4 flex-shrink-0 ${
                              isActive ? 'text-swiss-pine dark:text-[#D99B52]' : 'text-swiss-secondary'
                            }`}
                            strokeWidth={1.5}
                          />
                          {!sidebarCollapsed && (
                            <span className="whitespace-nowrap text-sm leading-tight truncate">
                              {item.label}
                            </span>
                          )}
                        </div>
                        {item.badge && (
                          sidebarCollapsed ? (
                            <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-swiss-pine dark:bg-[#D99B52]" />
                          ) : (
                            <span className="text-xs font-mono tabular-nums text-swiss-secondary ml-2 flex-shrink-0">
                              {item.badge}
                            </span>
                          )
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </nav>
        </div>

        {/* User profile & Logout */}
        <div className={`admin-profile pt-3 border-t border-swiss-border space-y-2 ${navigationOpen ? 'admin-navigation-open' : ''}`}>
          {actor && (
            <div className={`bg-swiss-canvas border border-swiss-border ${sidebarCollapsed ? 'p-2 rounded-xl' : 'p-3 rounded-xl'}`}>
              {sidebarCollapsed ? (
                <div className="flex flex-col items-center gap-2">
                  <div
                    className="w-8 h-8 rounded-full bg-swiss-pine text-white dark:text-[#161513] flex items-center justify-center font-medium text-sm flex-shrink-0"
                    title={`${actor.displayName} (${getPrimaryRoleName()})`}
                  >
                    {actor.displayName.charAt(0)}
                  </div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    title="Đăng xuất khỏi hệ thống"
                    aria-label="Đăng xuất khỏi hệ thống"
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-swiss-secondary hover:text-rose-700 hover:bg-rose-50 transition-colors duration-150"
                  >
                    <LogOut className="w-4 h-4" strokeWidth={1.5} />
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-swiss-pine text-white dark:text-[#161513] flex items-center justify-center font-medium text-sm flex-shrink-0">
                      {actor.displayName.charAt(0)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-swiss-dark whitespace-nowrap truncate leading-tight">
                        {actor.displayName}
                      </p>
                      <span className="text-xs text-swiss-secondary whitespace-nowrap truncate block mt-0.5">
                        {getPrimaryRoleName()}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    title="Đăng xuất khỏi hệ thống"
                    aria-label="Đăng xuất khỏi hệ thống"
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-swiss-secondary hover:text-rose-700 hover:bg-rose-50 transition-colors duration-150 flex-shrink-0"
                  >
                    <LogOut className="w-4 h-4" strokeWidth={1.5} />
                  </button>
                </div>
              )}
            </div>
          )}

          {isCustomerActor(actor) && !sidebarCollapsed && (
            <Link
              href="/"
              className="flex items-center justify-center gap-2 py-2 px-3 rounded-lg border border-swiss-border text-xs font-medium text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand/40 transition-colors duration-150"
            >
              <span>Về website khách hàng</span>
              <ExternalLink className="w-4 h-4" strokeWidth={1.5} />
            </Link>
          )}
        </div>
      </aside>

      {/* Main Container */}
      <main className="admin-main flex-1 min-w-0 md:h-screen md:overflow-y-auto max-w-full">
        {/* Sticky 52px Command Bar */}
        <header className="md:sticky md:top-0 z-20 h-[52px] px-3 md:px-6 rounded-xl md:rounded-none border md:border-0 md:border-b border-swiss-border bg-swiss-canvas/95 dark:bg-[#161513]/95 backdrop-blur-md flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <h2 className="text-sm sm:text-base font-medium text-swiss-dark truncate">
              {WORKSPACE_TITLES[activeTab]}
            </h2>
            <span className="hidden xl:inline-block text-xs text-swiss-secondary tabular-nums whitespace-nowrap">
              {allowedBackofficeTabs.length}/9 phân hệ
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white border border-swiss-border text-xs text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand/50 transition-colors duration-150"
              aria-label="Mở bảng tìm nhanh (Ctrl+K)"
            >
              <Search className="w-4 h-4 flex-shrink-0" strokeWidth={1.5} />
              <span>Tìm nhanh</span>
              <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded bg-swiss-canvas border border-swiss-border text-[11px] font-mono text-swiss-secondary">
                Ctrl+K
              </kbd>
            </button>

            <div className="hidden md:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-white border border-swiss-border text-xs">
              <span className="text-swiss-dark font-medium truncate max-w-[140px]">
                {actor.displayName}
              </span>
              <span className="text-swiss-secondary">·</span>
              <span className="text-swiss-secondary whitespace-nowrap">
                {getPrimaryRoleName()}
              </span>
            </div>

            <ThemeToggle variant="pill" />
          </div>
        </header>

        {/* Global Command Palette (#046) */}
        <LucianCommandPalette
          open={paletteOpen}
          onClose={() => setPaletteOpen(false)}
          items={paletteItems}
          placeholder="Tìm phân hệ, lệnh nhanh"
        />

        <div className="pt-4 md:p-6 max-w-[1600px] mx-auto">
          {!canAccessTab(activeTab) ? (
            <div className="py-16 text-center text-xs text-swiss-secondary">
              Đang chuyển sang phân hệ được phép
            </div>
          ) : (
            <>
              {activeTab !== 'pos' && activeTab !== 'customer_portal' && (
                <p
                  role="status"
                  className="mb-4 rounded-lg border border-swiss-border bg-white px-4 py-2 text-xs text-swiss-secondary"
                >
                  Một số phân hệ hiển thị dữ liệu mẫu cho môi trường thử nghiệm
                </p>
              )}

              {/* 1. Dashboard & Reports */}
              {activeTab === 'dashboard' && (
                <DashboardManager
                  onNavigateTab={(tab) => handleTabChange(tab)}
                  storeDisplayName={storeDisplayName}
                  csrfToken={csrfToken || undefined}
                  onAttentionCountChange={setAttentionCount}
                />
              )}

              {/* 2. POS Counter */}
              {activeTab === 'pos' && <PosPanel csrfToken={csrfToken} />}

              {/* 3. KDS & Orders */}
              {activeTab === 'orders' && (
                <KdsOrdersHub
                  csrfToken={csrfToken || undefined}
                  defaultView={
                    hasPermission('kitchen.read') && !hasPermission('orders.read') && !hasPermission('pos.sell')
                      ? 'kds'
                      : 'split'
                  }
                />
              )}

              {/* 4. Catalog */}
              {activeTab === 'catalog' && <CatalogManager csrfToken={csrfToken || undefined} />}

              {/* 5. Inventory & BOM */}
              {activeTab === 'inventory' && <InventoryManager csrfToken={csrfToken || undefined} />}

              {/* 6. Finance & Promotions */}
              {activeTab === 'finance' && (
                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-swiss-border">
                    <div>
                      <h1 className="font-brand text-2xl sm:text-[28px] leading-tight text-swiss-dark font-normal">
                        Tài chính &amp; Ưu đãi
                      </h1>
                      <p className="text-xs text-swiss-secondary mt-1">
                        Quản lý ca tiền mặt, hoàn tiền và chương trình khuyến mãi
                      </p>
                    </div>
                    {financeSubTabs.length > 1 && (
                      <div className="min-w-0">
                        <LucianSlidingTabs
                          ariaLabel="Phân hệ tài chính và ưu đãi"
                          tabs={financeSubTabs}
                          value={effectiveFinanceSubTab}
                          onChange={setFinanceSubTab}
                        />
                      </div>
                    )}
                  </div>
                  {effectiveFinanceSubTab === 'cash' ? (
                    <FinanceManager csrfToken={csrfToken || undefined} />
                  ) : (
                    <PromotionsManager csrfToken={csrfToken || undefined} />
                  )}
                </div>
              )}

              {/* 7. Customer Care & Privacy */}
              {activeTab === 'cskh' && (
                <CustomerCareManager
                  csrfToken={csrfToken || undefined}
                  onNotification={(msg, type = 'info') =>
                    pushGlobalToast(
                      type,
                      type === 'success' ? 'Thành công' : type === 'error' ? 'Thông báo lỗi' : 'Thông báo',
                      msg
                    )
                  }
                />
              )}

              {/* 8. Staff, Roles & Audit */}
              {activeTab === 'staff' && (
                <StaffManager
                  key={staffNavKey}
                  csrfToken={csrfToken || undefined}
                  initialTab={effectiveStaffSubTab}
                />
              )}

              {/* 9. Settings & CMS */}
              {activeTab === 'settings' && (
                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-swiss-border">
                    <div>
                      <h1 className="font-brand text-2xl sm:text-[28px] leading-tight text-swiss-dark font-normal">
                        Cửa hàng &amp; CMS
                      </h1>
                      <p className="text-xs text-swiss-secondary mt-1">
                        Cấu hình vận hành cửa hàng, thanh toán và nội dung trang chủ
                      </p>
                    </div>
                    {settingsSubTabs.length > 1 && (
                      <div className="min-w-0">
                        <LucianSlidingTabs
                          ariaLabel="Phân hệ cài đặt cửa hàng và CMS"
                          tabs={settingsSubTabs}
                          value={effectiveSettingsSubTab}
                          onChange={setSettingsSubTab}
                        />
                      </div>
                    )}
                  </div>
                  {effectiveSettingsSubTab === 'store' ? (
                    <SettingsStudio csrfToken={csrfToken || undefined} />
                  ) : (
                    <CmsMediaManager csrfToken={csrfToken || undefined} />
                  )}
                </div>
              )}

              {/* Customer Portal */}
              {activeTab === 'customer_portal' && <CustomerPortal />}
            </>
          )}
        </div>
      </main>

      {/* Global Toast Stack (sibling of <main> so .admin-main > div { max-width: 100% } does not stretch toasts) */}
      {globalToasts.length > 0 && (
        <div
          className="fixed top-16 right-4 z-[9999] flex flex-col gap-2 max-w-md w-[calc(100vw-2rem)] pointer-events-none"
          role="alert"
          aria-live="assertive"
        >
          {globalToasts.map((t) => (
            <div
              key={t.id}
              className={`pointer-events-auto rounded-xl border px-4 py-3 shadow-lg backdrop-blur-md flex items-start gap-3 animate-fade-up ${
                t.type === 'error'
                  ? 'bg-rose-50/95 border-rose-300 text-rose-950 dark:bg-[#2A1819]/95 dark:border-rose-500/35 dark:text-rose-100'
                  : t.type === 'warning'
                  ? 'bg-amber-50/95 border-amber-300 text-amber-950 dark:bg-[#2A2215]/95 dark:border-amber-500/35 dark:text-amber-100'
                  : t.type === 'success'
                  ? 'bg-emerald-50/95 border-emerald-300 text-emerald-950 dark:bg-[#14261E]/95 dark:border-emerald-500/35 dark:text-emerald-100'
                  : 'bg-white/95 border-swiss-border text-swiss-dark dark:bg-[#1C1A18]/95 dark:border-white/15 dark:text-[#EFE9DE]'
              }`}
            >
              {t.type === 'success' ? (
                <CheckCircle
                  className="w-4 h-4 mt-0.5 flex-shrink-0 text-emerald-600 dark:text-emerald-400"
                  strokeWidth={1.5}
                />
              ) : t.type === 'info' ? (
                <Info
                  className="w-4 h-4 mt-0.5 flex-shrink-0 text-swiss-pine dark:text-[#D99B52]"
                  strokeWidth={1.5}
                />
              ) : (
                <AlertTriangle
                  className={`w-4 h-4 mt-0.5 flex-shrink-0 ${
                    t.type === 'error'
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                  strokeWidth={1.5}
                />
              )}
              <div className="min-w-0 flex-1 text-xs">
                <p className="font-medium leading-snug">{t.title}</p>
                <p className="mt-0.5 leading-relaxed opacity-90 break-words">{t.message}</p>
              </div>
              <button
                type="button"
                onClick={() => setGlobalToasts((prev) => prev.filter((item) => item.id !== t.id))}
                className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 opacity-70 hover:opacity-100 flex-shrink-0 transition-colors duration-150"
                aria-label="Đóng thông báo"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
