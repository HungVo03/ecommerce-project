'use client';

import React, { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { apiRequest } from '../lib/api';

export interface StaffActor {
  id: string;
  username: string;
  displayName: string;
  phone?: string | null;
  defaultAddress?: string | null;
  role?: string;
  roleIds: string[];
  roleNames?: string[];
  roleName?: string;
  roleColor?: 'emerald' | 'blue' | 'amber' | 'indigo' | 'rose' | 'slate';
  permissions: string[];
  storeId: string;
}

export interface MfaChallenge {
  challengeId: string;
  maskedTarget: string;
  expiresInSeconds: number;
}

export const ROLE_ALLOWED_TABS: Record<string, string[]> = {
  admin: [
    'dashboard', 'pos', 'orders', 'catalog', 'inventory', 'finance',
    'cskh', 'staff', 'settings',
    'promotions', 'reports', 'cms', 'audit', 'kds'
  ],
  role_admin: [
    'dashboard', 'pos', 'orders', 'catalog', 'inventory', 'finance',
    'cskh', 'staff', 'settings',
    'promotions', 'reports', 'cms', 'audit', 'kds'
  ],
  manager: [
    'dashboard', 'pos', 'orders', 'catalog', 'inventory', 'finance',
    'cskh', 'staff', 'settings',
    'promotions', 'reports', 'cms', 'audit', 'kds'
  ],
  role_manager: [
    'dashboard', 'pos', 'orders', 'catalog', 'inventory', 'finance',
    'cskh', 'staff', 'settings',
    'promotions', 'reports', 'cms', 'audit', 'kds'
  ],
  role_cashier: ['pos', 'finance', 'orders'],
  cashier: ['pos', 'finance', 'orders'],
  role_barista: ['orders', 'kds'],
  barista: ['orders', 'kds'],
  role_inventory: ['inventory', 'catalog'],
  role_warehouse: ['inventory', 'catalog'],
  inventory: ['inventory', 'catalog'],
  role_cskh: ['cskh', 'orders'],
  role_support: ['cskh', 'orders'],
  cskh: ['cskh', 'orders'],
  role_customer: ['customer_portal'],
  customer: ['customer_portal']
};

/** Phân hệ → quyền chi tiết (bất kỳ quyền nào trong danh sách đều mở phân hệ). */
export const TAB_PERMISSIONS: Record<string, string[]> = {
  dashboard: ['reports.read', 'reports.export'],
  pos: ['pos.sell'],
  orders: ['orders.read', 'pos.sell', 'kitchen.read', 'kitchen.write'],
  catalog: ['catalog.read', 'catalog.write'],
  inventory: ['inventory.read', 'inventory.write'],
  finance: ['cash.manage', 'finance.read', 'pricing.promotions', 'pricing.manage'],
  cskh: ['care.read', 'care.write', 'cskh.manage', 'privacy.manage'],
  staff: ['staff.manage', 'audit.read'],
  settings: ['settings.read', 'settings.write', 'cms.write', 'cms.manage'],
};

const LEGACY_TAB_PERMISSIONS: Record<string, string[]> = {
  kds: ['orders.read', 'pos.sell', 'kitchen.read', 'kitchen.write'],
  reports: ['reports.read', 'reports.export'],
  promotions: ['pricing.promotions', 'pricing.manage'],
  audit: ['audit.read'],
  cms: ['cms.write', 'cms.manage'],
};

export interface StaffAuthContextType {
  actor: StaffActor | null;
  csrfToken: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (username: string, password: string) => Promise<{ mfaRequired: boolean; challenge?: MfaChallenge; actor?: StaffActor }>;
  verifyMfa: (challengeId: string, otpCode: string) => Promise<boolean>;
  logout: () => Promise<void>;
  refreshIdentity: () => Promise<StaffActor | null>;
  hasPermission: (perm: string) => boolean;
  canAccessTab: (tabId: string) => boolean;
  getAllowedTabs: () => string[];
  getPrimaryRoleName: () => string;

}

export function isCustomerActor(
  actor: Pick<StaffActor, 'role' | 'roleIds'> | null | undefined
): boolean {
  if (!actor) return false;
  const rawRole = (actor.role || '').toLowerCase();
  if (rawRole === 'customer' || rawRole === 'role_customer') return true;
  return (actor.roleIds || []).some((r) => r === 'customer' || r === 'role_customer');
}

const StaffAuthContext = createContext<StaffAuthContextType | undefined>(undefined);

function resolveActorFromData(
  data: {
    id?: string;
    username?: string;
    displayName?: string;
    phone?: string | null;
    defaultAddress?: string | null;
    role?: string;
    roleIds?: string[];
    roleNames?: string[];
    permissions?: string[];
    storeId?: string;
  },
  fallbackUsername?: string
): StaffActor {
  const perms = data.permissions || [];
  const rawRole = (data.role || '').toLowerCase();
  const roleIds = data.roleIds?.length ? data.roleIds :
    rawRole === 'admin' ? ['role_admin'] :
    rawRole === 'manager' ? ['role_manager'] :
    rawRole === 'cashier' ? ['role_cashier'] :
    rawRole === 'barista' ? ['role_barista'] :
    rawRole === 'inventory' ? ['role_inventory'] :
    rawRole === 'cskh' ? ['role_cskh'] :
    rawRole === 'customer' || rawRole === 'role_customer' ? ['role_customer'] :
    rawRole === 'staff' ? ['role_staff'] :
    perms.includes('staff.manage') ? ['role_manager'] :
    perms.includes('pos.sell') ? ['role_cashier'] :
    perms.includes('kitchen.read') ? ['role_barista'] :
    perms.includes('inventory.read') ? ['role_inventory'] :
    perms.includes('care.read') ? ['role_cskh'] :
    perms.includes('customer.portal') ? ['role_customer'] : ['role_staff'];
  const roleNames = data.roleNames?.filter(Boolean) || [];
  const roleName = roleIds.some((r) => r === 'role_admin' || r === 'admin') ? 'Tổng Quản Lý' :
    roleIds.some((r) => r === 'role_manager' || r === 'manager') ? 'Quản Lý Cửa Hàng' :
    roleIds.some((r) => r === 'role_cashier' || r === 'cashier') ? 'Thu Ngân POS' :
    roleIds.some((r) => r === 'role_barista' || r === 'barista') ? 'Barista Pha Chế' :
    roleIds.some((r) => r === 'role_inventory' || r === 'inventory' || r === 'role_warehouse') ? 'Thủ Kho / Vật Tư' :
    roleIds.some((r) => r === 'role_cskh' || r === 'cskh' || r === 'role_support') ? 'Chăm Sóc CSKH' :
    roleIds.some((r) => r === 'role_customer' || r === 'customer') ? 'Khách Hàng Hội Viên' :
    roleNames[0] || 'Nhân Viên';
  return {
    id: data.id || '', username: data.username || fallbackUsername || '',
    displayName: data.displayName || '', phone: data.phone ?? null, defaultAddress: data.defaultAddress ?? null,
    role: data.role, roleIds, roleNames, roleName,
    roleColor: isCustomerActor({ role: data.role, roleIds }) ? 'blue' : 'emerald',
    permissions: perms, storeId: data.storeId || ''
  };
}

export function StaffAuthProvider({ children }: { children: React.ReactNode }) {
  const [actor, setActor] = useState<StaffActor | null>(null);
  const [csrfToken, setCsrfToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [pendingActor, setPendingActor] = useState<StaffActor | null>(null);
  const authRevision = useRef(0);

  const lastRefreshRef = useRef(0);

  // A03: readStaffIdentity from backend /api/v1/staff/me
  const refreshIdentity = useCallback(async (opts?: { initial?: boolean }): Promise<StaffActor | null> => {
    const now = Date.now();
    if (!opts?.initial && now - lastRefreshRef.current < 1500) {
      return actor;
    }
    lastRefreshRef.current = now;
    const revision = authRevision.current;
    try {
      const res = await apiRequest<any>('/api/v1/staff/me', { silent: true });
      if (revision !== authRevision.current) return null;
      if (res.ok && res.data) {
        const loadedActor = resolveActorFromData(res.data);
        setActor(loadedActor);
        if (res.data.csrfToken) {
          setCsrfToken(res.data.csrfToken);
          localStorage.setItem('verite_csrf_token', res.data.csrfToken);
        }
        localStorage.setItem('verite_staff_session', JSON.stringify(loadedActor));
        return loadedActor;
      } else if (res.status === 401) {
        setActor(null);
        setCsrfToken(null);
        localStorage.removeItem('verite_staff_session');
        localStorage.removeItem('verite_staff_token');
        localStorage.removeItem('verite_csrf_token');
        return null;
      }
      return actor;
    } catch {
      if (opts?.initial) {
        setActor(null);
        setCsrfToken(null);
      }
      return actor;
    } finally {
      if (opts?.initial && revision === authRevision.current) setIsLoading(false);
    }
  }, [actor]);

  useEffect(() => {
    void refreshIdentity({ initial: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const handleUnauthorized = () => {
      setActor(null);
      setCsrfToken(null);
      localStorage.removeItem('verite_staff_session');
      localStorage.removeItem('verite_staff_token');
      localStorage.removeItem('verite_csrf_token');
    };
    const handlePermissionSync = () => {
      if (localStorage.getItem('verite_staff_token') || localStorage.getItem('verite_staff_session')) {
        void refreshIdentity();
      }
    };
    window.addEventListener('verite:unauthorized', handleUnauthorized);
    window.addEventListener('verite:forbidden', handlePermissionSync);
    window.addEventListener('focus', handlePermissionSync);
    return () => {
      window.removeEventListener('verite:unauthorized', handleUnauthorized);
      window.removeEventListener('verite:forbidden', handlePermissionSync);
      window.removeEventListener('focus', handlePermissionSync);
    };
  }, [refreshIdentity]);

  // A01: createStaffSession
  const login = useCallback(async (username: string, password: string): Promise<{ mfaRequired: boolean; challenge?: MfaChallenge; actor?: StaffActor }> => {
    authRevision.current += 1;
    setIsLoading(true);

    try {
      const res = await apiRequest<any>('/api/v1/staff/sessions', {
        method: 'POST',
        body: { username, password }
      });

      if (res.ok && res.data) {
        if (res.data.state === 'MFA_REQUIRED') {
          setPendingActor(resolveActorFromData({ username }, username));
          setIsLoading(false);
          return {
            mfaRequired: true,
            challenge: {
              challengeId: res.data.challengeId,
              maskedTarget: res.data.maskedTarget || '***',
              expiresInSeconds: res.data.expiresInSeconds || 300
            }
          };
        } else if (res.data.state === 'AUTHENTICATED' && res.data.actor) {
          const act = resolveActorFromData(res.data.actor, username);
          setActor(act);
          if (res.data.sessionToken) localStorage.setItem('verite_staff_token', res.data.sessionToken);
          if (res.data.csrfToken) {
            setCsrfToken(res.data.csrfToken);
            localStorage.setItem('verite_csrf_token', res.data.csrfToken);
          }
          localStorage.setItem('verite_staff_session', JSON.stringify(act));
          setIsLoading(false);
          return { mfaRequired: false, actor: act };
        }
      }
      setIsLoading(false);
      throw new Error(res.error?.message || 'Tài khoản hoặc mật khẩu không chính xác.');
    } catch (err: unknown) {
      setIsLoading(false);
      if (err instanceof Error && err.message) throw err;
      throw new Error('Không thể kết nối để đăng nhập.');
    }
  }, []);

  // Verify MFA OTP
  const verifyMfa = useCallback(async (challengeId: string, otpCode: string): Promise<boolean> => {
    authRevision.current += 1;
    setIsLoading(true);

    try {
      const res = await apiRequest<any>('/api/v1/staff/sessions', {
        method: 'POST',
        body: { mfaChallengeId: challengeId, mfaCode: otpCode }
      });

      if (res.ok && res.data && res.data.state === 'AUTHENTICATED') {
        const username = res.data.actor.username || pendingActor?.username || 'staff';
        const act = resolveActorFromData(res.data.actor, username);
        setActor(act);
        if (res.data.sessionToken) localStorage.setItem('verite_staff_token', res.data.sessionToken);
        if (res.data.csrfToken) {
          setCsrfToken(res.data.csrfToken);
          localStorage.setItem('verite_csrf_token', res.data.csrfToken);
        }
        localStorage.setItem('verite_staff_session', JSON.stringify(act));
        setPendingActor(null);
        setIsLoading(false);
        return true;
      }
    } catch (e) {
      console.warn('API verifyMfa failed, request failed:', e);
    }

    setIsLoading(false);
    return false;
  }, [pendingActor]);

  // A02: endStaffSession
  const logout = useCallback(async (): Promise<void> => {
    authRevision.current += 1;
    setIsLoading(true);
    try {
      await apiRequest('/api/v1/staff/session', {
        method: 'DELETE',
        csrfToken: csrfToken || undefined
      });
    } catch (e) {
      console.warn('API logout failed:', e);
    }
    setActor(null);
    setCsrfToken(null);
    localStorage.removeItem('verite_staff_session');
    localStorage.removeItem('verite_staff_token');
    localStorage.removeItem('verite_csrf_token');
    setIsLoading(false);
  }, [csrfToken]);

  const hasPermission = useCallback((perm: string): boolean => {
    if (!actor) return false;
    return (
      actor.permissions.includes(perm) ||
      actor.permissions.includes('admin')
    );
  }, [actor]);

  const canAccessTab = useCallback((tabId: string): boolean => {
    if (!actor) return false;

    if (tabId === 'customer_portal') {
      return isCustomerActor(actor);
    }

    if (isCustomerActor(actor)) {
      return false;
    }

    if (actor.permissions.includes('admin')) {
      return !!TAB_PERMISSIONS[tabId] || !!LEGACY_TAB_PERMISSIONS[tabId];
    }

    // Phân quyền chi tiết: chỉ hiển thị phân hệ khi tài khoản có ít nhất 1 quyền tương ứng.
    const required = TAB_PERMISSIONS[tabId] ?? LEGACY_TAB_PERMISSIONS[tabId];
    return !!required && required.some((p) => actor.permissions.includes(p));
  }, [actor]);

  const getAllowedTabs = useCallback((): string[] => {
    if (!actor) return [];
    const allKnownTabs = [
      'dashboard',
      'pos',
      'orders',
      'catalog',
      'inventory',
      'finance',
      'cskh',
      'staff',
      'settings',
      'customer_portal'
    ];
    return allKnownTabs.filter(tab => canAccessTab(tab));
  }, [actor, canAccessTab]);

  const getPrimaryRoleName = useCallback((): string => {
    if (!actor) return 'Khách Vãng Lai';
    if (actor.roleIds.includes('role_admin') || actor.roleIds.includes('admin')) {
      return 'Tổng Quản Lý';
    }
    if (actor.roleIds.includes('role_manager') || actor.roleIds.includes('manager')) {
      return 'Quản Lý Cửa Hàng';
    }
    if (actor.roleIds.includes('role_cashier') || actor.roleIds.includes('cashier')) {
      return 'Thu Ngân POS';
    }
    if (actor.roleIds.includes('role_barista') || actor.roleIds.includes('barista')) {
      return 'Barista Pha Chế';
    }
    if (
      actor.roleIds.includes('role_inventory') ||
      actor.roleIds.includes('role_warehouse') ||
      actor.roleIds.includes('inventory')
    ) {
      return 'Thủ Kho / Vật Tư';
    }
    if (
      actor.roleIds.includes('role_cskh') ||
      actor.roleIds.includes('role_support') ||
      actor.roleIds.includes('cskh')
    ) {
      return 'Chăm Sóc CSKH';
    }
    if (isCustomerActor(actor)) {
      return 'Khách Hàng Hội Viên';
    }
    if (actor.roleNames && actor.roleNames.length > 0) return actor.roleNames[0];
    if (actor.roleName) return actor.roleName;
    return 'Nhân Viên';
  }, [actor]);

  const contextValue = useMemo(() => ({
    actor,
    csrfToken,
    isAuthenticated: !!actor,
    isLoading,
    login,
    verifyMfa,
    logout,
    refreshIdentity,
    hasPermission,
    canAccessTab,
    getAllowedTabs,
    getPrimaryRoleName
  }), [actor, csrfToken, isLoading, login, verifyMfa, logout, refreshIdentity, hasPermission, canAccessTab, getAllowedTabs, getPrimaryRoleName]);

  return (
    <StaffAuthContext.Provider value={contextValue}>
      {children}
    </StaffAuthContext.Provider>
  );
}

export function useStaffAuth() {
  const context = useContext(StaffAuthContext);
  if (!context) {
    throw new Error('useStaffAuth must be used within StaffAuthProvider');
  }
  return context;
}
