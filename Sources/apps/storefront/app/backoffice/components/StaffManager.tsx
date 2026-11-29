'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import dynamic from 'next/dynamic';
import {
  Users,
  Plus,
  Edit,
  Trash2,
  Lock,
  Key,
  KeyRound,
  ShieldCheck,
  Search,
  Filter,
  AlertTriangle,
  AlertCircle,
  X,
  RefreshCw,
  Eye,
  EyeOff,
  Mail,
  Phone,
  UserCheck,
  UserPlus,
  User,
  Copy,
  Check,
  Sparkles,
  ChevronRight,
  ShieldAlert,
  SlidersHorizontal,
  Coffee,
  CreditCard,
  Package,
  Headphones,
} from 'lucide-react';
import { apiRequest } from '../../../lib/api';
import { useStaffAuth } from '../../../context/StaffAuthContext';
import ModalPortal from '@/components/ModalPortal';
import RolePermissionManager from './RolePermissionManager';
import { LucianSlidingTabs } from './lucian/LucianSlidingTabs';
import { LucianStretchySwitch } from './lucian/LucianStretchySwitch';
import { LucianStorageMeter } from './lucian/LucianStorageMeter';
import { LucianRollingMetric } from './lucian/LucianRollingMetric';

const AuditManager = dynamic(() => import('./AuditManager'), {
  ssr: false,
  loading: () => (
    <div className="bg-swiss-surface rounded-2xl border border-swiss-border p-8 text-center text-xs text-swiss-secondary">
      Đang tải nhật ký kiểm toán...
    </div>
  ),
});

// ============================================================================
// TYPES & DATA STRUCTURES
// ============================================================================

export interface StaffRole {
  id: string;
  name: string;
  description: string;
  badgeClass: string;
  dotColor: string;
  permissions: string[];
}

export interface StaffMember {
  id: string;
  username: string;
  displayName: string;
  email?: string | null;
  phone?: string | null;
  roleIds: string[];
  active: boolean;
  version: number;
  createdAt?: string;
  lastLoginAt?: string;
}

export interface CustomerAccount {
  id: string;
  username: string;
  displayName: string;
  email?: string | null;
  phone?: string | null;
  active: boolean;
  version: number;
  customerId?: string | null;
  customerStatus?: string;
}

interface StaffApiItem {
  id: string;
  username: string;
  displayName?: string;
  display_name?: string;
  email?: string | null;
  phone?: string | null;
  roleIds?: string[];
  active?: boolean;
  version?: number;
  createdAt?: string;
  lastLoginAt?: string;
}

export interface StaffManagerProps {
  csrfToken?: string;
  onNotification?: (msg: string, type?: 'success' | 'error' | 'info') => void;
  initialTab?: 'members' | 'roles' | 'audit';
}

// System Roles Definition conforming to Swiss Modern Luxury specs (A04 & A08)
export const SYSTEM_ROLES: StaffRole[] = [
  {
    id: 'role_admin',
    name: 'Tổng Quản Lý',
    description: 'Toàn quyền cấu hình, nhân sự, doanh thu tài chính và kiểm soát vận hành toàn bộ hệ thống.',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    dotColor: 'bg-amber-600',
    permissions: [
      'staff.manage',
      'audit.read',
      'catalog.write',
      'orders.manage',
      'orders.cancel',
      'payments.cash',
      'shifts.manage',
      'inventory.adjust',
      'pricing.promotions',
      'cskh.manage',
      'settings.write',
      'cms.manage',
    ],
  },
  {
    id: 'role_manager',
    name: 'Quản Lý Cửa Hàng',
    description: 'Quản lý nhân sự ca trực, doanh thu tài chính và kiểm soát vận hành cửa hàng.',
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-200',
    dotColor: 'bg-orange-600',
    permissions: [
      'staff.manage',
      'audit.read',
      'catalog.write',
      'orders.manage',
      'orders.cancel',
      'payments.cash',
      'shifts.manage',
      'inventory.adjust',
      'pricing.promotions',
      'cskh.manage',
    ],
  },
  {
    id: 'role_cashier',
    name: 'Thu Ngân POS',
    description: 'Phụ trách order tại POS, nhận thanh toán VietQR / tiền mặt, mở và đóng ca trực tiền mặt.',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotColor: 'bg-emerald-600',
    permissions: [
      'pos.order',
      'payments.cash',
      'shifts.manage',
      'catalog.read',
      'orders.read',
      'customers.read',
    ],
  },
  {
    id: 'role_barista',
    name: 'Barista Pha Chế',
    description: 'Theo dõi KDS hàng đợi pha chế, xác nhận nhận món, bấm hoàn tất ly nước và in tem.',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
    dotColor: 'bg-sky-600',
    permissions: [
      'fulfillment.prepare',
      'fulfillment.handoff',
      'inventory.view',
      'catalog.read',
    ],
  },
  {
    id: 'role_warehouse',
    name: 'Thủ Kho / Vật Tư',
    description: 'Kiểm kê kho định kỳ, cân chỉnh định mức BOM nguyên vật liệu, quản lý nhà cung cấp.',
    badgeClass: 'bg-purple-50 text-purple-800 border-purple-200',
    dotColor: 'bg-purple-600',
    permissions: [
      'inventory.view',
      'inventory.adjust',
      'bom.recipes',
      'suppliers.manage',
    ],
  },
  {
    id: 'role_support',
    name: 'Chăm Sóc CSKH',
    description: 'Tiếp nhận khiếu nại khách hàng, kích hoạt hỗ trợ đổi trả / hoàn tiền và hỗ trợ AI Care.',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    dotColor: 'bg-rose-600',
    permissions: [
      'cskh.manage',
      'customers.care',
      'refunds.request',
      'orders.read',
    ],
  },
  {
    id: 'role_customer',
    name: 'Khách Hàng Hội Viên',
    description: 'Hội viên thân thiết, tra cứu thông tin cá nhân, theo dõi chương trình ưu đãi và kích hoạt coupon giảm giá.',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    dotColor: 'bg-blue-600',
    permissions: [
      'customer.portal',
      'customer.profile',
      'customer.coupons',
      'customer.orders',
      'customer.promotions',
    ],
  },
];

// Interactive visual role card presets
export const ROLE_CARD_CONFIG: Record<
  string,
  {
    icon: React.ComponentType<{ className?: string }>;
    accentColor: string;
    badgeLabel: string;
    selectedBorder: string;
    selectedBg: string;
  }
> = {
  role_admin: {
    icon: ShieldCheck,
    accentColor: 'text-amber-800 bg-amber-50 border-amber-200',
    badgeLabel: 'Tổng Quản Lý',
    selectedBorder: 'border-swiss-dark ring-1 ring-swiss-dark/20',
    selectedBg: 'bg-amber-50/40',
  },
  role_manager: {
    icon: ShieldCheck,
    accentColor: 'text-orange-800 bg-orange-50 border-orange-200',
    badgeLabel: 'Quản Lý',
    selectedBorder: 'border-swiss-dark ring-1 ring-swiss-dark/20',
    selectedBg: 'bg-orange-50/40',
  },
  role_cashier: {
    icon: CreditCard,
    accentColor: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    badgeLabel: 'Quầy POS',
    selectedBorder: 'border-swiss-dark ring-1 ring-swiss-dark/20',
    selectedBg: 'bg-emerald-50/40',
  },
  role_barista: {
    icon: Coffee,
    accentColor: 'text-sky-800 bg-sky-50 border-sky-200',
    badgeLabel: 'Pha Chế KDS',
    selectedBorder: 'border-swiss-dark ring-1 ring-swiss-dark/20',
    selectedBg: 'bg-sky-50/40',
  },
  role_warehouse: {
    icon: Package,
    accentColor: 'text-purple-800 bg-purple-50 border-purple-200',
    badgeLabel: 'Kho & BOM',
    selectedBorder: 'border-swiss-dark ring-1 ring-swiss-dark/20',
    selectedBg: 'bg-purple-50/40',
  },
  role_support: {
    icon: Headphones,
    accentColor: 'text-rose-700 bg-rose-50 border-rose-200',
    badgeLabel: 'CSKH & Khiếu nại',
    selectedBorder: 'border-swiss-dark ring-1 ring-swiss-dark/20',
    selectedBg: 'bg-rose-50/40',
  },
  role_customer: {
    icon: UserCheck,
    accentColor: 'text-blue-700 bg-blue-50 border-blue-200',
    badgeLabel: 'Hội Viên VIP',
    selectedBorder: 'border-swiss-dark ring-1 ring-swiss-dark/20',
    selectedBg: 'bg-blue-50/40',
  },
};

// Helper to normalize any incoming backend/seed role ID to client role enum
export function normalizeRoleId(roleId?: string | null): string {
  if (!roleId) return 'role_cashier';
  const clean = roleId.toLowerCase().trim();
  if (clean === 'admin' || clean === 'role_admin' || clean === 'dev_admin') {
    return 'role_admin';
  }
  if (
    clean === 'manager' ||
    clean === 'role_manager' ||
    clean === 'usr_manage' ||
    clean === 'usr_mgr_001'
  ) {
    return 'role_manager';
  }
  if (clean === 'cashier' || clean === 'role_cashier' || clean === 'pos') {
    return 'role_cashier';
  }
  if (clean === 'barista' || clean === 'role_barista' || clean === 'kitchen') {
    return 'role_barista';
  }
  if (
    clean === 'inventory' ||
    clean === 'warehouse' ||
    clean === 'role_warehouse' ||
    clean === 'role_inventory'
  ) {
    return 'role_warehouse';
  }
  if (
    clean === 'cskh' ||
    clean === 'care' ||
    clean === 'support' ||
    clean === 'role_support' ||
    clean === 'role_cskh'
  ) {
    return 'role_support';
  }
  if (clean === 'customer' || clean === 'role_customer') {
    return 'role_customer';
  }
  return clean;
}

// Map client role to the exact primary key expected by backend staff_roles table
export function toBackendRoleId(clientRoleId: string): string {
  const norm = normalizeRoleId(clientRoleId);
  switch (norm) {
    case 'role_admin':
      return 'role_admin';
    case 'role_manager':
      return 'role_manager';
    case 'role_cashier':
      return 'role_cashier';
    case 'role_barista':
      return 'role_barista';
    case 'role_warehouse':
      return 'role_inventory';
    case 'role_support':
      return 'role_cskh';
    case 'role_customer':
      return 'role_customer';
    default:
      return norm;
  }
}

// Find system role object with comprehensive fallback
export function findSystemRole(roleId?: string | null): StaffRole {
  const norm = normalizeRoleId(roleId);
  const found = SYSTEM_ROLES.find((r) => r.id === norm || r.id === roleId);
  if (found) return found;
  return SYSTEM_ROLES[0];
}

// Offline Fallback Seed Data
const INITIAL_STAFF_MEMBERS: StaffMember[] = [
  {
    id: 'usr_mgr_001',
    username: 'minh.nguyen',
    displayName: 'Nguyễn Văn Minh',
    email: 'minh.nguyen@verite.luxury',
    phone: '0908123456',
    roleIds: ['role_manager'],
    active: true,
    version: 1,
    createdAt: '2026-01-15T08:00:00Z',
    lastLoginAt: '2026-11-21T07:45:00Z',
  },
  {
    id: 'usr_csh_002',
    username: 'huong.le',
    displayName: 'Lê Thu Hương',
    email: 'huong.le@verite.luxury',
    phone: '0912345678',
    roleIds: ['role_cashier'],
    active: true,
    version: 1,
    createdAt: '2026-02-01T09:30:00Z',
    lastLoginAt: '2026-11-21T06:30:00Z',
  },
  {
    id: 'usr_bar_003',
    username: 'tuan.tran',
    displayName: 'Trần Anh Tuấn',
    email: 'tuan.tran@verite.luxury',
    phone: '0933557799',
    roleIds: ['role_barista'],
    active: true,
    version: 1,
    createdAt: '2026-02-10T10:00:00Z',
    lastLoginAt: '2026-11-20T21:15:00Z',
  },
  {
    id: 'usr_wh_004',
    username: 'hoang.pham',
    displayName: 'Phạm Huy Hoàng',
    email: 'hoang.pham@verite.luxury',
    phone: '0944882211',
    roleIds: ['role_warehouse'],
    active: true,
    version: 1,
    createdAt: '2026-03-01T08:15:00Z',
    lastLoginAt: '2026-11-21T05:00:00Z',
  },
  {
    id: 'usr_cs_005',
    username: 'ngoc.do',
    displayName: 'Đỗ Bảo Ngọc',
    email: 'ngoc.do@verite.luxury',
    phone: '0977112233',
    roleIds: ['role_support'],
    active: true,
    version: 1,
    createdAt: '2026-03-15T14:20:00Z',
    lastLoginAt: '2026-11-20T18:40:00Z',
  },
  {
    id: 'usr_lock_006',
    username: 'khanh.vu',
    displayName: 'Vũ Quốc Khánh',
    email: 'khanh.vu@verite.luxury',
    phone: '0966334455',
    roleIds: ['role_cashier'],
    active: false,
    version: 2,
    createdAt: '2026-01-20T11:00:00Z',
    lastLoginAt: '2026-10-12T16:00:00Z',
  },
];

// ============================================================================
// HELPER UTILITIES
// ============================================================================

function generateSecurePassword(length = 14): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const symbols = '@#$%&*-_=+';
  const all = upper + lower + digits + symbols;

  let pass = '';
  pass += upper[Math.floor(Math.random() * upper.length)];
  pass += lower[Math.floor(Math.random() * lower.length)];
  pass += digits[Math.floor(Math.random() * digits.length)];
  pass += symbols[Math.floor(Math.random() * symbols.length)];

  for (let i = 4; i < length; i++) {
    pass += all[Math.floor(Math.random() * all.length)];
  }

  return pass
    .split('')
    .sort(() => Math.random() - 0.5)
    .join('');
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0 || !parts[0]) return 'ST';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function formatDate(isoString?: string): string {
  if (!isoString) return 'Chưa ghi nhận';
  try {
    const d = new Date(isoString);
    return new Intl.DateTimeFormat('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  } catch {
    return isoString;
  }
}

// ============================================================================
// MAIN COMPONENT
// ============================================================================

export default function StaffManager({
  csrfToken,
  onNotification,
  initialTab,
}: StaffManagerProps) {
  const { hasPermission } = useStaffAuth();
  const canReadAudit = hasPermission('audit.read');

  // --- STATE ---
  const [members, setMembers] = useState<StaffMember[]>(INITIAL_STAFF_MEMBERS);
  const [loading, setLoading] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'members' | 'roles' | 'audit'>(() => {
    if (initialTab === 'audit' && !canReadAudit) return 'members';
    return initialTab ?? 'members';
  });
  const [accountView, setAccountView] = useState<'staff' | 'customers'>('staff');
  const [togglingMemberId, setTogglingMemberId] = useState<string | null>(null);
  const [togglingCustomerId, setTogglingCustomerId] = useState<string | null>(null);

  useEffect(() => {
    if (!initialTab) return;
    if (initialTab === 'audit' && !canReadAudit) {
      setActiveTab('members');
      return;
    }
    setActiveTab(initialTab);
  }, [initialTab, canReadAudit]);

  // Customer Accounts State
  const [customerAccounts, setCustomerAccounts] = useState<CustomerAccount[]>([]);
  const [customerLoading, setCustomerLoading] = useState<boolean>(false);
  const [customerSearchTerm, setCustomerSearchTerm] = useState<string>('');
  const [customerStatusFilter, setCustomerStatusFilter] = useState<string>('all');
  const [isCreateCustomerOpen, setIsCreateCustomerOpen] = useState<boolean>(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerAccount | null>(null);
  const [customerResetTarget, setCustomerResetTarget] = useState<CustomerAccount | null>(null);
  const [customerCreateForm, setCustomerCreateForm] = useState({
    displayName: '',
    username: '',
    phone: '',
    email: '',
    password: '',
  });
  const [customerEditForm, setCustomerEditForm] = useState({
    displayName: '',
    phone: '',
    email: '',
  });
  const [customerSubmitting, setCustomerSubmitting] = useState<boolean>(false);

  // Search & Filter
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedRoleFilter, setSelectedRoleFilter] = useState<string>('all');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>('all');

  // Modals state
  const [isCreateOpen, setIsCreateOpen] = useState<boolean>(false);
  const [editingMember, setEditingMember] = useState<StaffMember | null>(null);
  const [resetPasswordTarget, setResetPasswordTarget] = useState<StaffMember | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StaffMember | null>(null);
  const [deleteStep, setDeleteStep] = useState<1 | 2>(1);
  const [deleteConfirmationText, setDeleteConfirmationText] = useState<string>('');

  // Form state: Create
  const [createForm, setCreateForm] = useState({
    displayName: '',
    username: '',
    roleId: 'role_cashier',
    password: '',
    email: '',
    phone: '',
  });
  const [showCreatePassword, setShowCreatePassword] = useState<boolean>(false);
  const [createSubmitting, setCreateSubmitting] = useState<boolean>(false);

  // Form state: Edit
  const [editForm, setEditForm] = useState({
    displayName: '',
    roleId: 'role_cashier',
    email: '',
    phone: '',
  });
  const [editSubmitting, setEditSubmitting] = useState<boolean>(false);

  // Form state: Reset Password
  const [resetForm, setResetForm] = useState({
    newPassword: '',
    confirmPassword: '',
  });
  const [showResetPassword, setShowResetPassword] = useState<boolean>(false);
  const [resetSubmitting, setResetSubmitting] = useState<boolean>(false);

  // Quick copied indicator
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Notification helper
  const notify = useCallback(
    (msg: string, type: 'success' | 'error' | 'info' = 'info') => {
      if (onNotification) {
        onNotification(msg, type);
      }
    },
    [onNotification]
  );

  const copyToClipboard = (text: string, key: string) => {
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
      notify(`Đã sao chép: ${text}`, 'info');
    }
  };

  // --- FETCH MEMBERS FROM API ---
  const fetchMembers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ items?: StaffApiItem[] }>('/api/v1/staff/members', {
        method: 'GET',
        csrfToken: csrfToken || undefined,
      });

      if (res.ok && res.data && Array.isArray(res.data.items) && res.data.items.length > 0) {
        const mapped: StaffMember[] = res.data.items.map((item: StaffApiItem) => ({
          id: item.id,
          username: item.username,
          displayName: item.displayName || item.display_name || item.username,
          email: item.email || null,
          phone: item.phone || null,
          roleIds:
            Array.isArray(item.roleIds) && item.roleIds.length > 0
              ? item.roleIds.map(normalizeRoleId)
              : ['role_cashier'],
          active: Boolean(item.active),
          version: Number(item.version) || 1,
          createdAt: item.createdAt || new Date().toISOString(),
          lastLoginAt: item.lastLoginAt,
        }));
        setMembers(mapped);
      } else {
        setMembers((prev) => (prev.length > 0 ? prev : INITIAL_STAFF_MEMBERS));
      }
    } catch {
      setMembers((prev) => (prev.length > 0 ? prev : INITIAL_STAFF_MEMBERS));
    } finally {
      setLoading(false);
    }
  }, [csrfToken]);

  useEffect(() => {
    let active = true;
    apiRequest<{ items?: StaffApiItem[] }>('/api/v1/staff/members', {
      method: 'GET',
      csrfToken: csrfToken || undefined,
    })
      .then((res) => {
        if (!active) return;
        if (res.ok && res.data && Array.isArray(res.data.items) && res.data.items.length > 0) {
          const mapped: StaffMember[] = res.data.items.map((item: StaffApiItem) => ({
            id: item.id,
            username: item.username,
            displayName: item.displayName || item.display_name || item.username,
            email: item.email || null,
            phone: item.phone || null,
            roleIds:
              Array.isArray(item.roleIds) && item.roleIds.length > 0
                ? item.roleIds.map(normalizeRoleId)
                : ['role_cashier'],
            active: Boolean(item.active),
            version: Number(item.version) || 1,
            createdAt: item.createdAt || new Date().toISOString(),
            lastLoginAt: item.lastLoginAt,
          }));
          setMembers(mapped);
        }
      })
      .catch(() => {
        // Offline fallback already present in state
      });
    return () => {
      active = false;
    };
  }, [csrfToken]);

  // --- FETCH CUSTOMER ACCOUNTS FROM API ---
  const fetchCustomerAccounts = useCallback(async () => {
    setCustomerLoading(true);
    try {
      const res = await apiRequest<{ items?: CustomerAccount[] }>(
        '/api/v1/staff/customer-accounts?limit=100',
        {
          method: 'GET',
          csrfToken: csrfToken || undefined,
        }
      );
      if (res.ok && res.data && Array.isArray(res.data.items)) {
        setCustomerAccounts(res.data.items);
      }
    } catch {
      // Keep current list on error
    } finally {
      setCustomerLoading(false);
    }
  }, [csrfToken]);

  useEffect(() => {
    fetchCustomerAccounts();
  }, [fetchCustomerAccounts]);

  // --- FILTERED CUSTOMER ACCOUNTS ---
  const filteredCustomerAccounts = useMemo(() => {
    return customerAccounts.filter((acc) => {
      const search = customerSearchTerm.trim().toLowerCase();
      if (search) {
        const matchName = acc.displayName.toLowerCase().includes(search);
        const matchUser = acc.username.toLowerCase().includes(search);
        const matchEmail = acc.email ? acc.email.toLowerCase().includes(search) : false;
        const matchPhone = acc.phone ? acc.phone.toLowerCase().includes(search) : false;
        const matchCusId = acc.customerId
          ? acc.customerId.toLowerCase().includes(search)
          : false;
        if (!matchName && !matchUser && !matchEmail && !matchPhone && !matchCusId) return false;
      }
      if (customerStatusFilter === 'active' && !acc.active) return false;
      if (customerStatusFilter === 'locked' && acc.active) return false;
      return true;
    });
  }, [customerAccounts, customerSearchTerm, customerStatusFilter]);

  // --- CUSTOMER ACCOUNT HANDLERS ---
  const handleOpenCreateCustomerModal = () => {
    setCustomerCreateForm({
      displayName: '',
      username: '',
      phone: '',
      email: '',
      password: generateSecurePassword(12),
    });
    setShowCreatePassword(true);
    setIsCreateCustomerOpen(true);
  };

  const handleCreateCustomerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const usernameClean = customerCreateForm.username.trim().replace(/^@/, '');
    if (!/^[A-Za-z0-9_.-]{3,64}$/.test(usernameClean)) {
      notify('Tên đăng nhập khách hàng phải từ 3–64 ký tự (chữ, số, _, ., -).', 'error');
      return;
    }
    if (!customerCreateForm.displayName.trim()) {
      notify('Vui lòng nhập tên hiển thị khách hàng.', 'error');
      return;
    }
    if (!/^0[0-9]{9}$/.test(customerCreateForm.phone.trim())) {
      notify('Số điện thoại phải gồm 10 chữ số bắt đầu bằng 0.', 'error');
      return;
    }
    if (customerCreateForm.password.length < 8) {
      notify('Mật khẩu khách hàng phải có ít nhất 8 ký tự.', 'error');
      return;
    }

    setCustomerSubmitting(true);
    try {
      const res = await apiRequest('/api/v1/staff/customer-accounts', {
        method: 'POST',
        csrfToken: csrfToken || undefined,
        body: {
          memberId: null,
          username: usernameClean,
          displayName: customerCreateForm.displayName.trim(),
          active: true,
          expectedVersion: null,
          password: customerCreateForm.password,
          phone: customerCreateForm.phone.trim(),
          email: customerCreateForm.email.trim() || null,
        },
      });
      if (!res.ok) {
        throw new Error(res.error?.message || 'Không thể tạo tài khoản khách hàng.');
      }
      await fetchCustomerAccounts();
      notify(`Đã tạo tài khoản khách hàng @${usernameClean}`, 'success');
      setIsCreateCustomerOpen(false);
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Không thể tạo tài khoản khách hàng.',
        'error'
      );
    } finally {
      setCustomerSubmitting(false);
    }
  };

  const handleOpenEditCustomerModal = (acc: CustomerAccount) => {
    setEditingCustomer(acc);
    setCustomerEditForm({
      displayName: acc.displayName,
      phone: acc.phone || '',
      email: acc.email || '',
    });
  };

  const handleEditCustomerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCustomer) return;
    if (!customerEditForm.displayName.trim()) {
      notify('Tên hiển thị không được để trống.', 'error');
      return;
    }
    if (
      customerEditForm.phone.trim() &&
      !/^0[0-9]{9}$/.test(customerEditForm.phone.trim())
    ) {
      notify('Số điện thoại phải gồm 10 chữ số bắt đầu bằng 0.', 'error');
      return;
    }

    setCustomerSubmitting(true);
    try {
      const res = await apiRequest('/api/v1/staff/customer-accounts', {
        method: 'POST',
        csrfToken: csrfToken || undefined,
        body: {
          memberId: editingCustomer.id,
          username: editingCustomer.username,
          displayName: customerEditForm.displayName.trim(),
          active: editingCustomer.active,
          expectedVersion: editingCustomer.version,
          phone: customerEditForm.phone.trim() || null,
          email: customerEditForm.email.trim() || null,
        },
      });
      if (!res.ok) {
        throw new Error(res.error?.message || 'Không thể cập nhật tài khoản khách hàng.');
      }
      await fetchCustomerAccounts();
      notify(`Đã cập nhật thông tin tài khoản @${editingCustomer.username}`, 'success');
      setEditingCustomer(null);
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Không thể cập nhật tài khoản khách hàng.',
        'error'
      );
    } finally {
      setCustomerSubmitting(false);
    }
  };

  const handleQuickToggleCustomerActive = async (
    target: CustomerAccount,
    newActive: boolean
  ) => {
    const actionLabel = newActive ? 'mở khóa' : 'khóa';
    setTogglingCustomerId(target.id);
    try {
      const res = await apiRequest('/api/v1/staff/customer-accounts', {
        method: 'POST',
        csrfToken: csrfToken || undefined,
        body: {
          memberId: target.id,
          username: target.username,
          displayName: target.displayName,
          active: newActive,
          expectedVersion: target.version,
          phone: target.phone || null,
          email: target.email || null,
        },
      });
      if (!res.ok) {
        notify(
          res.error?.message || `Không thể ${actionLabel} tài khoản khách hàng.`,
          'error'
        );
        return;
      }
      await fetchCustomerAccounts();
      notify(`Đã ${actionLabel} tài khoản khách hàng @${target.username}`, 'success');
    } catch (err) {
      notify(
        err instanceof Error
          ? err.message
          : `Không thể ${actionLabel} tài khoản khách hàng.`,
        'error'
      );
    } finally {
      setTogglingCustomerId(null);
    }
  };

  const handleOpenCustomerResetPasswordModal = (acc: CustomerAccount) => {
    setCustomerResetTarget(acc);
    const autoPass = generateSecurePassword(12);
    setResetForm({ newPassword: autoPass, confirmPassword: autoPass });
    setShowResetPassword(true);
  };

  const handleCustomerResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerResetTarget) return;
    if (resetForm.newPassword.length < 8) {
      notify('Mật khẩu mới phải có ít nhất 8 ký tự.', 'error');
      return;
    }
    if (resetForm.newPassword !== resetForm.confirmPassword) {
      notify('Mật khẩu xác nhận không khớp.', 'error');
      return;
    }

    setResetSubmitting(true);
    try {
      const target = customerResetTarget;
      const res = await apiRequest('/api/v1/staff/customer-accounts', {
        method: 'POST',
        csrfToken: csrfToken || undefined,
        body: {
          memberId: target.id,
          username: target.username,
          displayName: target.displayName,
          active: target.active,
          expectedVersion: target.version,
          password: resetForm.newPassword,
          phone: target.phone || null,
          email: target.email || null,
        },
      });
      if (!res.ok) {
        throw new Error(res.error?.message || 'Không thể cấp lại mật khẩu.');
      }
      await fetchCustomerAccounts();
      notify(`Đã cấp lại mật khẩu mới cho khách hàng @${target.username}`, 'success');
      setCustomerResetTarget(null);
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Không thể cấp lại mật khẩu.',
        'error'
      );
    } finally {
      setResetSubmitting(false);
    }
  };

  // --- FILTERED MEMBERS ---
  const filteredMembers = useMemo(() => {
    return members.filter((member) => {
      const search = searchTerm.trim().toLowerCase();
      if (search) {
        const matchName = member.displayName.toLowerCase().includes(search);
        const matchUser = member.username.toLowerCase().includes(search);
        const matchEmail = member.email ? member.email.toLowerCase().includes(search) : false;
        const matchPhone = member.phone ? member.phone.toLowerCase().includes(search) : false;
        if (!matchName && !matchUser && !matchEmail && !matchPhone) return false;
      }

      if (selectedRoleFilter !== 'all') {
        if (!member.roleIds.some((r) => normalizeRoleId(r) === selectedRoleFilter)) return false;
      }

      if (selectedStatusFilter === 'active' && !member.active) return false;
      if (selectedStatusFilter === 'locked' && member.active) return false;

      return true;
    });
  }, [members, searchTerm, selectedRoleFilter, selectedStatusFilter]);

  // Summary Metrics
  const metrics = useMemo(() => {
    const total = members.length;
    const activeCount = members.filter((m) => m.active).length;
    const lockedCount = members.filter((m) => !m.active).length;
    const managers = members.filter((m) =>
      m.roleIds.some((r) => {
        const norm = normalizeRoleId(r);
        return norm === 'role_admin' || norm === 'role_manager';
      })
    ).length;
    const cashiers = members.filter((m) =>
      m.roleIds.some((r) => normalizeRoleId(r) === 'role_cashier')
    ).length;
    const baristas = members.filter((m) =>
      m.roleIds.some((r) => normalizeRoleId(r) === 'role_barista')
    ).length;
    return { total, activeCount, lockedCount, managers, cashiers, baristas };
  }, [members]);

  // --- ACTIONS: CREATE ACCOUNT (A04) ---
  const handleOpenCreateModal = () => {
    setCreateForm({
      displayName: '',
      username: '',
      roleId: 'role_cashier',
      password: generateSecurePassword(14),
      email: '',
      phone: '',
    });
    setShowCreatePassword(true);
    setIsCreateOpen(true);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const usernameClean = createForm.username.trim().toLowerCase();
    if (!/^[a-zA-Z0-9_.-]{3,50}$/.test(usernameClean)) {
      notify(
        'Tên đăng nhập chỉ được gồm chữ cái, số, dấu gạch dưới, gạch ngang (3–50 ký tự).',
        'error'
      );
      return;
    }
    if (!createForm.displayName.trim()) {
      notify('Vui lòng nhập tên hiển thị đầy đủ của nhân sự.', 'error');
      return;
    }
    if (createForm.password.length < 12) {
      notify('Mật khẩu tạm thời phải có tối thiểu 12 ký tự theo chuẩn bảo mật.', 'error');
      return;
    }
    if (members.some((m) => m.username.toLowerCase() === usernameClean)) {
      notify(`Tên đăng nhập "@${usernameClean}" đã được sử dụng.`, 'error');
      return;
    }

    setCreateSubmitting(true);
    const backendRoleId = toBackendRoleId(createForm.roleId);
    const newMemberPayload = {
      memberId: null,
      username: usernameClean,
      displayName: createForm.displayName.trim(),
      roleIds: [backendRoleId],
      active: true,
      expectedVersion: null,
      password: createForm.password,
      email: createForm.email.trim() || null,
      phone: createForm.phone.trim() || null,
    };

    try {
      const res = await apiRequest('/api/v1/staff/members', {
        method: 'POST',
        csrfToken: csrfToken || undefined,
        body: newMemberPayload,
      });

      if (!res.ok) {
        if (res.status === 0) {
          throw new Error('NETWORK_OFFLINE');
        }
        notify(res.error?.message || 'Không thể tạo nhân viên trên máy chủ.', 'error');
        return;
      }

      await fetchMembers();
      notify(`Đã tạo tài khoản cho @${usernameClean}`, 'success');
      setIsCreateOpen(false);
    } catch {
      const generatedId = 'usr_' + Math.random().toString(36).substring(2, 10);
      const newMember: StaffMember = {
        id: generatedId,
        username: usernameClean,
        displayName: createForm.displayName.trim(),
        roleIds: [normalizeRoleId(createForm.roleId)],
        active: true,
        version: 1,
        email: createForm.email.trim() || null,
        phone: createForm.phone.trim() || null,
        createdAt: new Date().toISOString(),
      };
      setMembers((prev) => [newMember, ...prev]);
      notify(`Đã tạo tài khoản @${usernameClean} (chế độ ngoại tuyến)`, 'success');
      setIsCreateOpen(false);
    } finally {
      setCreateSubmitting(false);
    }
  };

  // --- ACTIONS: EDIT PROFILE ---
  const handleOpenEditModal = (member: StaffMember) => {
    setEditingMember(member);
    const activeRoleId = normalizeRoleId(member.roleIds?.[0]) || 'role_cashier';
    setEditForm({
      displayName: member.displayName,
      roleId: activeRoleId,
      email: member.email || '',
      phone: member.phone || '',
    });
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember) return;

    if (!editForm.displayName.trim()) {
      notify('Tên hiển thị không được bỏ trống.', 'error');
      return;
    }

    setEditSubmitting(true);
    const backendRoleId = toBackendRoleId(editForm.roleId);
    const updatePayload = {
      memberId: editingMember.id,
      username: editingMember.username,
      displayName: editForm.displayName.trim(),
      roleIds: [backendRoleId],
      active: editingMember.active,
      expectedVersion: editingMember.version,
      email: editForm.email.trim() || null,
      phone: editForm.phone.trim() || null,
    };

    try {
      const res = await apiRequest('/api/v1/staff/members', {
        method: 'POST',
        csrfToken: csrfToken || undefined,
        body: updatePayload,
      });

      if (!res.ok) {
        if (res.status === 0) {
          throw new Error('NETWORK_OFFLINE');
        }
        notify(res.error?.message || 'Không thể cập nhật hồ sơ nhân viên.', 'error');
        return;
      }

      await fetchMembers();
      notify(`Đã cập nhật thông tin nhân viên @${editingMember.username}`, 'success');
      setEditingMember(null);
    } catch {
      setMembers((prev) =>
        prev.map((m) =>
          m.id === editingMember.id
            ? {
                ...m,
                displayName: editForm.displayName.trim(),
                roleIds: [normalizeRoleId(editForm.roleId)],
                email: editForm.email.trim() || null,
                phone: editForm.phone.trim() || null,
                version: m.version + 1,
              }
            : m
        )
      );
      notify(`Đã cập nhật nhân viên @${editingMember.username}`, 'success');
      setEditingMember(null);
    } finally {
      setEditSubmitting(false);
    }
  };

  // --- ACTIONS: 1-CLICK LOCK / UNLOCK VIA STRETCHY SWITCH ---
  const handleQuickToggleStaffActive = async (
    target: StaffMember,
    newActiveState: boolean
  ) => {
    const actionLabel = newActiveState ? 'mở khóa' : 'khóa';
    setTogglingMemberId(target.id);

    try {
      const payload = {
        memberId: target.id,
        username: target.username,
        displayName: target.displayName,
        roleIds: target.roleIds.map(toBackendRoleId),
        active: newActiveState,
        expectedVersion: target.version,
        email: target.email || null,
        phone: target.phone || null,
      };

      const res = await apiRequest('/api/v1/staff/members', {
        method: 'POST',
        csrfToken: csrfToken || undefined,
        body: payload,
      });

      if (!res.ok) {
        if (res.status === 0) {
          throw new Error('NETWORK_OFFLINE');
        }
        notify(res.error?.message || `Không thể ${actionLabel} tài khoản.`, 'error');
        return;
      }

      await fetchMembers();
      notify(
        `Đã ${actionLabel} tài khoản @${target.username}${
          !newActiveState ? ' và thu hồi phiên đăng nhập' : ''
        }`,
        'success'
      );
    } catch {
      setMembers((prev) =>
        prev.map((m) =>
          m.id === target.id
            ? {
                ...m,
                active: newActiveState,
                version: m.version + 1,
              }
            : m
        )
      );
      notify(`Đã ${actionLabel} tài khoản @${target.username}`, 'success');
    } finally {
      setTogglingMemberId(null);
    }
  };

  // --- ACTIONS: RESET PASSWORD ---
  const handleOpenResetPasswordModal = (member: StaffMember) => {
    setResetPasswordTarget(member);
    const autoPass = generateSecurePassword(14);
    setResetForm({
      newPassword: autoPass,
      confirmPassword: autoPass,
    });
    setShowResetPassword(true);
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetPasswordTarget) return;

    if (resetForm.newPassword.length < 12) {
      notify('Mật khẩu mới phải có ít nhất 12 ký tự.', 'error');
      return;
    }
    if (resetForm.newPassword !== resetForm.confirmPassword) {
      notify('Mật khẩu xác nhận không khớp.', 'error');
      return;
    }

    setResetSubmitting(true);
    const target = resetPasswordTarget;

    try {
      const payload = {
        memberId: target.id,
        username: target.username,
        displayName: target.displayName,
        roleIds: target.roleIds.map(toBackendRoleId),
        active: target.active,
        expectedVersion: target.version,
        password: resetForm.newPassword,
        email: target.email || null,
        phone: target.phone || null,
      };

      const res = await apiRequest('/api/v1/staff/members', {
        method: 'POST',
        csrfToken: csrfToken || undefined,
        body: payload,
      });

      if (!res.ok) {
        if (res.status === 0) {
          throw new Error('NETWORK_OFFLINE');
        }
        notify(res.error?.message || 'Không thể cấp lại mật khẩu.', 'error');
        return;
      }

      await fetchMembers();
      notify(`Đã đổi mật khẩu cho @${target.username}`, 'success');
      setResetPasswordTarget(null);
    } catch {
      setMembers((prev) =>
        prev.map((m) => (m.id === target.id ? { ...m, version: m.version + 1 } : m))
      );
      notify(`Đã cấp mật khẩu mới cho @${target.username}`, 'success');
      setResetPasswordTarget(null);
    } finally {
      setResetSubmitting(false);
    }
  };

  // --- ACTIONS: DELETE ACCOUNT WITH DOUBLE-CONFIRMATION ---
  const handleOpenDeleteDialog = (member: StaffMember) => {
    setDeleteTarget(member);
    setDeleteStep(1);
    setDeleteConfirmationText('');
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;

    const res = await apiRequest(`/api/v1/staff/members/${target.id}`, {
      method: 'DELETE',
      csrfToken: csrfToken || undefined,
    });
    if (!res.ok) {
      notify(res.error?.message || 'Không thể xóa tài khoản nhân sự.', 'error');
      return;
    }

    setMembers((prev) => prev.filter((m) => m.id !== target.id));
    notify(`Đã xóa tài khoản @${target.username} khỏi hệ thống`, 'info');
    setDeleteTarget(null);
  };

  // Helper to render role badge with universal alias support
  const renderRoleBadge = (roleId: string) => {
    const role = findSystemRole(roleId);
    return (
      <span
        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${role.badgeClass}`}
      >
        <span className={`w-1.5 h-1.5 rounded-full ${role.dotColor}`} />
        <span>{role.name}</span>
      </span>
    );
  };

  const mainTabs = useMemo(() => {
    const tabs: Array<{ id: 'members' | 'roles' | 'audit'; label: string }> = [
      { id: 'members', label: 'Tài khoản nhân sự' },
      { id: 'roles', label: 'Vai trò & Quyền hạn' },
    ];
    if (canReadAudit) {
      tabs.push({ id: 'audit', label: 'Nhật ký Audit' });
    }
    return tabs;
  }, [canReadAudit]);

  return (
    <div className="space-y-6">
      {/* ─── HEADER SECTION ─── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b border-swiss-border gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-swiss-secondary">
            <span>Quản trị hệ thống &amp; phân quyền (A04 / A08)</span>
            <span>·</span>
            <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
              <span>Kiểm soát truy cập RBAC</span>
            </span>
          </div>
          <h1 className="font-brand text-2xl sm:text-[28px] leading-tight text-swiss-dark font-normal">
            Nhân sự, phân quyền &amp; nhật ký Audit
          </h1>
          <p className="text-xs text-swiss-secondary max-w-2xl">
            Quản lý tài khoản nhân viên, điều chỉnh trạng thái khóa tức thì, thiết lập vai trò quyền hạn và truy vết lịch sử thao tác.
          </p>
        </div>

        {activeTab === 'members' && (
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => {
                fetchMembers();
                fetchCustomerAccounts();
              }}
              disabled={loading || customerLoading}
              className="h-10 w-10 grid place-items-center rounded-xl border border-swiss-border bg-swiss-surface text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand transition-colors duration-150 disabled:opacity-50"
              title="Làm mới danh sách"
              aria-label="Làm mới danh sách"
            >
              <RefreshCw
                className={`w-4 h-4 ${loading || customerLoading ? 'animate-spin' : ''}`}
                strokeWidth={1.5}
              />
            </button>

            {accountView === 'customers' ? (
              <button
                type="button"
                onClick={handleOpenCreateCustomerModal}
                className="px-4 py-2 bg-swiss-dark hover:bg-swiss-pine text-white rounded-xl text-xs font-medium flex items-center gap-2 transition-colors duration-150"
              >
                <UserPlus className="w-4 h-4" strokeWidth={1.5} />
                <span>Tạo tài khoản khách hàng</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleOpenCreateModal}
                className="px-4 py-2 bg-swiss-dark hover:bg-swiss-pine text-white rounded-xl text-xs font-medium flex items-center gap-2 transition-colors duration-150"
              >
                <Plus className="w-4 h-4" strokeWidth={1.5} />
                <span>Tạo tài khoản nhân sự</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* ─── TOP MODULE NAVIGATION (LUCIAN SLIDING TABS #039) ─── */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <LucianSlidingTabs
          ariaLabel="Phân hệ nhân sự và bảo mật"
          value={activeTab}
          onChange={setActiveTab}
          tabs={mainTabs}
        />

        {activeTab === 'members' && (
          <div className="inline-flex items-center p-1 rounded-xl border border-swiss-border bg-swiss-surface text-xs">
            <button
              type="button"
              onClick={() => setAccountView('staff')}
              className={`px-3 py-1.5 rounded-lg font-medium transition-colors duration-150 tabular-nums ${
                accountView === 'staff'
                  ? 'bg-swiss-dark text-white'
                  : 'text-swiss-secondary hover:text-swiss-dark'
              }`}
            >
              Nhân sự nội bộ ({members.length})
            </button>
            <button
              type="button"
              onClick={() => setAccountView('customers')}
              className={`px-3 py-1.5 rounded-lg font-medium transition-colors duration-150 tabular-nums ${
                accountView === 'customers'
                  ? 'bg-swiss-dark text-white'
                  : 'text-swiss-secondary hover:text-swiss-dark'
              }`}
            >
              Tài khoản khách hàng ({customerAccounts.length})
            </button>
          </div>
        )}
      </div>

      {/* ─── TAB 1: MEMBERS LIST (A04) ─── */}
      {activeTab === 'members' && accountView === 'staff' && (
        <div className="space-y-4">
          {/* Visual Summary Strip */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <div className="lg:col-span-6 flex">
              <LucianStorageMeter
                title="Cơ cấu trạng thái & vai trò nhân sự"
                totalLabel={`${metrics.total} tài khoản`}
                segments={[
                  {
                    id: 'managers',
                    label: 'Quản lý',
                    value: metrics.managers,
                    color: 'var(--ux-accent-2)',
                  },
                  {
                    id: 'cashiers',
                    label: 'Thu ngân POS',
                    value: metrics.cashiers,
                    color: 'var(--ux-mint)',
                  },
                  {
                    id: 'baristas',
                    label: 'Barista',
                    value: metrics.baristas,
                    color: '#0284C7',
                  },
                  {
                    id: 'locked',
                    label: 'Đã khóa',
                    value: metrics.lockedCount,
                    color: 'var(--ux-danger)',
                  },
                ]}
              />
            </div>

            <div className="lg:col-span-3">
              <LucianRollingMetric
                title="Đang hoạt động"
                valueText={String(metrics.activeCount)}
                badgeText={`${metrics.total} tổng`}
                badgeTone="up"
                subtitle="Tài khoản đang mở"
                statusTone="live"
              />
            </div>

            <div className="lg:col-span-3">
              <LucianRollingMetric
                title="Đã khóa truy cập"
                valueText={String(metrics.lockedCount)}
                badgeText={metrics.lockedCount > 0 ? 'Thu hồi phiên' : 'Không có'}
                badgeTone={metrics.lockedCount > 0 ? 'warn' : 'up'}
                subtitle="Bật/tắt 1 chạm bên dưới"
                statusTone={metrics.lockedCount > 0 ? 'warn' : 'live'}
              />
            </div>
          </div>

          {/* Controls: Search & Filters */}
          <div className="bg-swiss-surface rounded-2xl p-4 border border-swiss-border flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-swiss-secondary absolute left-3 top-1/2 -translate-y-1/2"
                strokeWidth={1.5}
              />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Tìm tên hiển thị, @username, email hoặc số điện thoại"
                className="w-full pl-9 pr-8 py-2 bg-swiss-canvas border border-swiss-border rounded-xl text-xs text-swiss-dark focus:outline-none focus:border-swiss-dark transition-colors duration-150"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-swiss-secondary hover:text-swiss-dark"
                  aria-label="Xóa từ khóa tìm kiếm"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 px-3 py-1.5 bg-swiss-canvas border border-swiss-border rounded-xl text-xs">
                <Filter className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                <span className="text-xs text-swiss-secondary font-medium">Vai trò</span>
                <select
                  value={selectedRoleFilter}
                  onChange={(e) => setSelectedRoleFilter(e.target.value)}
                  className="bg-transparent text-xs text-swiss-dark font-medium focus:outline-none"
                >
                  <option value="all">Tất cả ({members.length})</option>
                  {SYSTEM_ROLES.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5 px-3 py-1.5 bg-swiss-canvas border border-swiss-border rounded-xl text-xs">
                <SlidersHorizontal
                  className="w-4 h-4 text-swiss-secondary"
                  strokeWidth={1.5}
                />
                <span className="text-xs text-swiss-secondary font-medium">Trạng thái</span>
                <select
                  value={selectedStatusFilter}
                  onChange={(e) => setSelectedStatusFilter(e.target.value)}
                  className="bg-transparent text-xs text-swiss-dark font-medium focus:outline-none"
                >
                  <option value="all">Tất cả</option>
                  <option value="active">Đang hoạt động ({metrics.activeCount})</option>
                  <option value="locked">Đã khóa ({metrics.lockedCount})</option>
                </select>
              </div>
            </div>
          </div>

          {/* Members Table */}
          <div className="bg-swiss-surface rounded-2xl border border-swiss-border overflow-hidden">
            {filteredMembers.length === 0 ? (
              <div className="py-16 text-center space-y-3">
                <Users className="w-8 h-8 text-swiss-secondary/50 mx-auto" strokeWidth={1.5} />
                <h3 className="font-brand text-lg text-swiss-dark font-normal">
                  Không tìm thấy tài khoản nhân viên
                </h3>
                <p className="text-xs text-swiss-secondary max-w-sm mx-auto">
                  Không có kết quả nào phù hợp với bộ lọc hiện tại.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchTerm('');
                    setSelectedRoleFilter('all');
                    setSelectedStatusFilter('all');
                  }}
                  className="px-4 py-2 border border-swiss-border text-xs rounded-xl hover:bg-swiss-canvas transition-colors duration-150"
                >
                  Xóa bộ lọc
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-swiss-canvas border-b border-swiss-border text-xs text-swiss-secondary">
                    <tr>
                      <th className="p-4 font-medium">Nhân sự</th>
                      <th className="p-4 font-medium">Tài khoản</th>
                      <th className="p-4 font-medium">Vai trò</th>
                      <th className="p-4 font-medium">Liên hệ</th>
                      <th className="p-4 font-medium">Trạng thái (1 chạm)</th>
                      <th className="p-4 font-medium text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-swiss-border">
                    {filteredMembers.map((member) => (
                      <tr
                        key={member.id}
                        className="hover:bg-swiss-canvas/50 transition-colors duration-150"
                      >
                        {/* Member Name & Avatar */}
                        <td className="p-4">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-xl bg-swiss-dark text-white flex items-center justify-center font-brand text-xs font-medium flex-shrink-0">
                              {getInitials(member.displayName)}
                            </div>
                            <div>
                              <div className="font-semibold text-swiss-dark text-xs flex items-center gap-1.5">
                                <span>{member.displayName}</span>
                                {member.roleIds.some((r) =>
                                  ['role_admin', 'role_manager', 'admin'].includes(
                                    normalizeRoleId(r)
                                  )
                                ) && (
                                  <span title="Quản trị viên">
                                    <ShieldCheck
                                      className="w-4 h-4 text-amber-600"
                                      strokeWidth={1.5}
                                    />
                                  </span>
                                )}
                              </div>
                              <span className="text-xs text-swiss-secondary tabular-nums">
                                #{member.id.substring(0, 10)} · {formatDate(member.lastLoginAt)}
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* Username */}
                        <td className="p-4">
                          <div className="flex items-center gap-1.5 font-mono text-xs text-swiss-dark">
                            <span className="text-swiss-secondary font-sans">@</span>
                            <span className="font-medium">{member.username}</span>
                            <button
                              type="button"
                              onClick={() =>
                                copyToClipboard(member.username, `user_${member.id}`)
                              }
                              className="text-swiss-secondary hover:text-swiss-dark transition-colors duration-150 p-1 rounded-lg"
                              title="Sao chép tên đăng nhập"
                              aria-label={`Sao chép tên đăng nhập ${member.username}`}
                            >
                              {copiedKey === `user_${member.id}` ? (
                                <Check
                                  className="w-4 h-4 text-emerald-600"
                                  strokeWidth={1.5}
                                />
                              ) : (
                                <Copy className="w-4 h-4" strokeWidth={1.5} />
                              )}
                            </button>
                          </div>
                        </td>

                        {/* Roles */}
                        <td className="p-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {member.roleIds.map((rId) => (
                              <React.Fragment key={rId}>
                                {renderRoleBadge(rId)}
                              </React.Fragment>
                            ))}
                          </div>
                        </td>

                        {/* Contact Info */}
                        <td className="p-4">
                          <div className="space-y-1 text-xs text-swiss-secondary tabular-nums">
                            {member.email ? (
                              <div className="flex items-center gap-1.5">
                                <Mail
                                  className="w-4 h-4 text-swiss-secondary/70 flex-shrink-0"
                                  strokeWidth={1.5}
                                />
                                <span className="truncate max-w-[160px]">{member.email}</span>
                              </div>
                            ) : null}
                            {member.phone ? (
                              <div className="flex items-center gap-1.5">
                                <Phone
                                  className="w-4 h-4 text-swiss-secondary/70 flex-shrink-0"
                                  strokeWidth={1.5}
                                />
                                <span>{member.phone}</span>
                              </div>
                            ) : null}
                            {!member.email && !member.phone && (
                              <span className="text-swiss-secondary/70">Chưa bổ sung</span>
                            )}
                          </div>
                        </td>

                        {/* 1-Click Stretchy Switch Status Toggle */}
                        <td className="p-4">
                          <LucianStretchySwitch
                            size="sm"
                            checked={member.active}
                            disabled={togglingMemberId === member.id}
                            onChange={(nextActive) =>
                              void handleQuickToggleStaffActive(member, nextActive)
                            }
                            label={member.active ? 'Hoạt động' : 'Đã khóa'}
                            ariaLabel={`Bật hoặc khóa tài khoản ${member.displayName}`}
                          />
                        </td>

                        {/* Actions */}
                        <td className="p-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenResetPasswordModal(member)}
                              className="p-2 rounded-lg border border-swiss-border bg-swiss-surface hover:bg-swiss-sand text-swiss-secondary hover:text-swiss-dark transition-colors duration-150"
                              title="Cấp mật khẩu mới"
                              aria-label={`Đổi mật khẩu ${member.displayName}`}
                            >
                              <Key className="w-4 h-4" strokeWidth={1.5} />
                            </button>

                            <button
                              type="button"
                              onClick={() => handleOpenEditModal(member)}
                              className="px-3 py-1.5 rounded-lg border border-swiss-border bg-swiss-surface hover:bg-swiss-sand text-xs text-swiss-dark font-medium transition-colors duration-150 flex items-center gap-1.5"
                            >
                              <Edit className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                              <span>Sửa</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleOpenDeleteDialog(member)}
                              className="p-2 rounded-lg border border-swiss-border bg-swiss-surface hover:bg-rose-50 text-swiss-secondary hover:text-rose-700 hover:border-rose-200 transition-colors duration-150"
                              title="Xóa tài khoản nhân sự"
                              aria-label={`Xóa tài khoản ${member.displayName}`}
                            >
                              <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─── CUSTOMER ACCOUNTS SUB-VIEW ─── */}
      {activeTab === 'members' && accountView === 'customers' && (
        <div className="space-y-4">
          {/* Controls: Search & Filters */}
          <div className="bg-swiss-surface rounded-2xl p-4 border border-swiss-border flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-swiss-secondary absolute left-3 top-1/2 -translate-y-1/2"
                strokeWidth={1.5}
              />
              <input
                type="text"
                value={customerSearchTerm}
                onChange={(e) => setCustomerSearchTerm(e.target.value)}
                placeholder="Tìm tên khách hàng, @username, số điện thoại, email hoặc mã KH"
                className="w-full pl-9 pr-8 py-2 bg-swiss-canvas border border-swiss-border rounded-xl text-xs text-swiss-dark focus:outline-none focus:border-swiss-dark transition-colors duration-150"
              />
              {customerSearchTerm && (
                <button
                  type="button"
                  onClick={() => setCustomerSearchTerm('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-swiss-secondary hover:text-swiss-dark"
                  aria-label="Xóa từ khóa tìm kiếm"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 px-3 py-1.5 bg-swiss-canvas border border-swiss-border rounded-xl text-xs">
                <SlidersHorizontal
                  className="w-4 h-4 text-swiss-secondary"
                  strokeWidth={1.5}
                />
                <span className="text-xs text-swiss-secondary font-medium">Trạng thái</span>
                <select
                  value={customerStatusFilter}
                  onChange={(e) => setCustomerStatusFilter(e.target.value)}
                  className="bg-transparent text-xs text-swiss-dark font-medium focus:outline-none"
                >
                  <option value="all">Tất cả ({customerAccounts.length})</option>
                  <option value="active">
                    Đang hoạt động ({customerAccounts.filter((c) => c.active).length})
                  </option>
                  <option value="locked">
                    Đã khóa ({customerAccounts.filter((c) => !c.active).length})
                  </option>
                </select>
              </div>
            </div>
          </div>

          {/* Customer Accounts Table */}
          <div className="bg-swiss-surface rounded-2xl border border-swiss-border overflow-hidden">
            {filteredCustomerAccounts.length === 0 ? (
              <div className="py-16 text-center space-y-3">
                <Users className="w-8 h-8 text-swiss-secondary/50 mx-auto" strokeWidth={1.5} />
                <h3 className="font-brand text-lg text-swiss-dark font-normal">
                  Chưa có tài khoản khách hàng phù hợp
                </h3>
                <p className="text-xs text-swiss-secondary max-w-sm mx-auto">
                  {customerAccounts.length === 0
                    ? 'Chưa có khách hàng nào đăng ký tài khoản hội viên hoặc được tạo mới.'
                    : 'Không có kết quả nào phù hợp với bộ lọc hiện tại.'}
                </p>
                {customerAccounts.length === 0 ? (
                  <button
                    type="button"
                    onClick={handleOpenCreateCustomerModal}
                    className="px-4 py-2 bg-swiss-dark text-white text-xs rounded-xl hover:bg-swiss-pine transition-colors duration-150"
                  >
                    Tạo tài khoản khách hàng
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setCustomerSearchTerm('');
                      setCustomerStatusFilter('all');
                    }}
                    className="px-4 py-2 border border-swiss-border text-xs rounded-xl hover:bg-swiss-canvas transition-colors duration-150"
                  >
                    Xóa bộ lọc
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-swiss-canvas border-b border-swiss-border text-xs text-swiss-secondary">
                    <tr>
                      <th className="p-4 font-medium">Khách hàng</th>
                      <th className="p-4 font-medium">Tài khoản</th>
                      <th className="p-4 font-medium">Phân loại</th>
                      <th className="p-4 font-medium">Liên hệ</th>
                      <th className="p-4 font-medium">Trạng thái (1 chạm)</th>
                      <th className="p-4 font-medium text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-swiss-border">
                    {filteredCustomerAccounts.map((acc) => (
                      <tr
                        key={acc.id}
                        className="hover:bg-swiss-canvas/50 transition-colors duration-150"
                      >
                        <td className="p-4">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-xl bg-swiss-dark text-white flex items-center justify-center font-brand text-xs font-medium flex-shrink-0">
                              {getInitials(acc.displayName)}
                            </div>
                            <div>
                              <div className="font-semibold text-swiss-dark text-xs">
                                {acc.displayName}
                              </div>
                              <span className="text-xs text-swiss-secondary tabular-nums">
                                #{acc.id.substring(0, 10)} · Mã KH:{' '}
                                {acc.customerId ? acc.customerId.substring(0, 12) : 'N/A'}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="p-4">
                          <div className="flex items-center gap-1.5 font-mono text-xs text-swiss-dark">
                            <span className="text-swiss-secondary font-sans">@</span>
                            <span className="font-medium">{acc.username}</span>
                            <button
                              type="button"
                              onClick={() => copyToClipboard(acc.username, `cust_${acc.id}`)}
                              className="text-swiss-secondary hover:text-swiss-dark transition-colors duration-150 p-1 rounded-lg"
                              title="Sao chép tên đăng nhập"
                              aria-label={`Sao chép tên đăng nhập ${acc.username}`}
                            >
                              {copiedKey === `cust_${acc.id}` ? (
                                <Check
                                  className="w-4 h-4 text-emerald-600"
                                  strokeWidth={1.5}
                                />
                              ) : (
                                <Copy className="w-4 h-4" strokeWidth={1.5} />
                              )}
                            </button>
                          </div>
                        </td>
                        <td className="p-4">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border bg-swiss-sand text-swiss-dark border-swiss-border">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-600" />
                            <span>Hội viên khách hàng</span>
                          </span>
                        </td>
                        <td className="p-4">
                          <div className="space-y-1 text-xs text-swiss-secondary tabular-nums">
                            {acc.phone ? (
                              <div className="flex items-center gap-1.5 text-swiss-dark font-medium">
                                <Phone
                                  className="w-4 h-4 text-swiss-secondary/70 flex-shrink-0"
                                  strokeWidth={1.5}
                                />
                                <span>{acc.phone}</span>
                              </div>
                            ) : null}
                            {acc.email ? (
                              <div className="flex items-center gap-1.5">
                                <Mail
                                  className="w-4 h-4 text-swiss-secondary/70 flex-shrink-0"
                                  strokeWidth={1.5}
                                />
                                <span className="truncate max-w-[160px]">{acc.email}</span>
                              </div>
                            ) : null}
                            {!acc.phone && !acc.email && (
                              <span className="text-swiss-secondary/70">Chưa bổ sung</span>
                            )}
                          </div>
                        </td>
                        <td className="p-4">
                          <LucianStretchySwitch
                            size="sm"
                            checked={acc.active}
                            disabled={togglingCustomerId === acc.id}
                            onChange={(nextActive) =>
                              void handleQuickToggleCustomerActive(acc, nextActive)
                            }
                            label={acc.active ? 'Hoạt động' : 'Đã khóa'}
                            ariaLabel={`Bật hoặc khóa tài khoản khách hàng ${acc.displayName}`}
                          />
                        </td>
                        <td className="p-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenCustomerResetPasswordModal(acc)}
                              className="p-2 rounded-lg border border-swiss-border bg-swiss-surface hover:bg-swiss-sand text-swiss-secondary hover:text-swiss-dark transition-colors duration-150"
                              title="Cấp mật khẩu mới"
                              aria-label={`Đổi mật khẩu ${acc.displayName}`}
                            >
                              <Key className="w-4 h-4" strokeWidth={1.5} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenEditCustomerModal(acc)}
                              className="px-3 py-1.5 rounded-lg border border-swiss-border bg-swiss-surface hover:bg-swiss-sand text-xs text-swiss-dark font-medium transition-colors duration-150 flex items-center gap-1.5"
                            >
                              <Edit className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                              <span>Sửa</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─── TAB 2: ROLES & PERMISSIONS (RBAC) ─── */}
      {activeTab === 'roles' && (
        <RolePermissionManager csrfToken={csrfToken} onNotification={onNotification} />
      )}

      {/* ─── TAB 3: AUDIT LOG TIMELINE (A06) ─── */}
      {activeTab === 'audit' && canReadAudit && <AuditManager />}

      {/* ==================================================================== */}
      {/* MODAL 1: CREATE STAFF ACCOUNT (A04) */}
      {/* ==================================================================== */}
      {isCreateOpen && (
        <ModalPortal onClose={() => setIsCreateOpen(false)}>
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 sm:p-4">
            <form
              onSubmit={handleCreateSubmit}
              className="bg-swiss-surface rounded-2xl max-w-2xl w-full p-6 space-y-5 shadow-xl border border-swiss-border max-h-[92vh] overflow-y-auto"
            >
              {/* Header */}
              <div className="flex items-start justify-between pb-4 border-b border-swiss-border">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-swiss-dark text-white flex items-center justify-center flex-shrink-0">
                    <UserPlus className="w-4 h-4" strokeWidth={1.5} />
                  </div>
                  <div>
                    <span className="text-xs text-swiss-secondary">Cấp quyền mới (A04)</span>
                    <h3 className="font-brand text-2xl text-swiss-dark font-normal">
                      Tạo tài khoản nhân viên mới
                    </h3>
                    <p className="text-xs text-swiss-secondary mt-0.5">
                      Khởi tạo định danh, vai trò vận hành và thông tin liên hệ cho nhân sự.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="p-2 rounded-lg text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand transition-colors duration-150"
                  title="Đóng cửa sổ"
                  aria-label="Đóng cửa sổ"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>

              {/* Inputs Container */}
              <div className="space-y-5">
                {/* SECTION 1: IDENTITY */}
                <div className="bg-swiss-canvas rounded-xl p-4 border border-swiss-border space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-swiss-dark flex items-center gap-1.5">
                      <User className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                      <span>Thông tin định danh</span>
                    </span>
                    <span className="text-xs text-swiss-secondary">Trường bắt buộc (*)</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                        Tên hiển thị nhân viên *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="Nguyễn Văn Minh"
                        value={createForm.displayName}
                        onChange={(e) =>
                          setCreateForm({ ...createForm, displayName: e.target.value })
                        }
                        className="w-full px-3.5 py-2.5 bg-swiss-surface rounded-xl border border-swiss-border text-swiss-dark text-xs focus:outline-none focus:border-swiss-dark"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                        Tên đăng nhập (Username) *
                      </label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-swiss-secondary font-mono text-xs select-none">
                          @
                        </span>
                        <input
                          type="text"
                          required
                          pattern="^[a-zA-Z0-9_.-]{3,50}$"
                          placeholder="minh.nguyen"
                          value={createForm.username}
                          onChange={(e) =>
                            setCreateForm({ ...createForm, username: e.target.value })
                          }
                          className="w-full pl-8 pr-3.5 py-2.5 bg-swiss-surface rounded-xl border border-swiss-border text-swiss-dark text-xs font-mono focus:outline-none focus:border-swiss-dark"
                        />
                      </div>
                      <span className="text-xs text-swiss-secondary mt-1 block">
                        3–50 ký tự latin, số, dấu chấm hoặc gạch dưới
                      </span>
                    </div>
                  </div>
                </div>

                {/* SECTION 2: ROLE SELECTION */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-swiss-dark flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                      <span>Vai trò vận hành *</span>
                    </label>
                    <span className="text-xs text-swiss-secondary">Chọn một vai trò mặc định</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {SYSTEM_ROLES.map((role) => {
                      const isSelected = createForm.roleId === role.id;
                      const config = ROLE_CARD_CONFIG[role.id] || {
                        icon: ShieldCheck,
                        accentColor: 'text-swiss-dark bg-swiss-sand border-swiss-border',
                        badgeLabel: 'Phân hệ',
                        selectedBorder: 'border-swiss-dark ring-1 ring-swiss-dark/20',
                        selectedBg: 'bg-swiss-canvas',
                      };
                      const RoleIcon = config.icon;

                      return (
                        <button
                          key={role.id}
                          type="button"
                          onClick={() => setCreateForm({ ...createForm, roleId: role.id })}
                          className={`text-left p-3 rounded-xl border transition-colors duration-150 relative flex items-start gap-3 ${
                            isSelected
                              ? `${config.selectedBg} ${config.selectedBorder}`
                              : 'bg-swiss-surface border-swiss-border hover:bg-swiss-canvas'
                          }`}
                        >
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5 ${
                              isSelected
                                ? 'bg-swiss-dark text-white'
                                : 'bg-swiss-canvas text-swiss-secondary border border-swiss-border'
                            }`}
                          >
                            <RoleIcon className="w-4 h-4" />
                          </div>
                          <div className="flex-1 min-w-0 pr-5">
                            <div className="flex flex-wrap items-center gap-1.5 mb-1">
                              <span className="text-xs font-semibold text-swiss-dark">
                                {role.name}
                              </span>
                              <span
                                className={`text-xs font-medium px-1.5 py-0.5 rounded border ${config.accentColor}`}
                              >
                                {config.badgeLabel}
                              </span>
                            </div>
                            <p className="text-xs text-swiss-secondary leading-snug line-clamp-2">
                              {role.description}
                            </p>
                          </div>
                          <div
                            className={`absolute top-3 right-3 w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                              isSelected
                                ? 'border-swiss-dark bg-swiss-dark'
                                : 'border-swiss-border bg-swiss-surface'
                            }`}
                          >
                            {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {(() => {
                    const activeRole = findSystemRole(createForm.roleId);
                    const isSuperAdmin = activeRole.id === 'role_admin';

                    return (
                      <div className="bg-swiss-canvas rounded-xl p-4 border border-swiss-border space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <ShieldCheck className="w-4 h-4 text-emerald-700" strokeWidth={1.5} />
                            <span className="text-xs font-semibold text-swiss-dark tabular-nums">
                              Quyền hạn theo vai trò ({activeRole.permissions.length} quyền)
                            </span>
                          </div>
                          <span className="text-xs font-medium px-2 py-0.5 rounded bg-swiss-sand border border-swiss-border text-swiss-dark">
                            {isSuperAdmin ? 'Toàn quyền hệ thống' : activeRole.name}
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {activeRole.permissions.map((perm) => (
                            <span
                              key={perm}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-mono bg-swiss-surface text-swiss-dark border border-swiss-border"
                            >
                              <Check className="w-3.5 h-3.5 text-emerald-700" strokeWidth={1.5} />
                              <span>{perm}</span>
                            </span>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* SECTION 3: TEMPORARY PASSWORD */}
                <div className="bg-swiss-canvas rounded-xl p-4 border border-swiss-border space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-swiss-dark flex items-center gap-1.5">
                      <KeyRound className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                      <span>Mật khẩu tạm thời *</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const p = generateSecurePassword(14);
                        setCreateForm({ ...createForm, password: p });
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-xs font-medium transition-colors duration-150"
                    >
                      <Sparkles className="w-4 h-4 text-amber-700" strokeWidth={1.5} />
                      <span>Tạo mật khẩu an toàn</span>
                    </button>
                  </div>

                  <div className="relative">
                    <div className="absolute left-3 top-1/2 -translate-y-1/2 text-swiss-secondary pointer-events-none">
                      <Lock className="w-4 h-4" strokeWidth={1.5} />
                    </div>
                    <input
                      type={showCreatePassword ? 'text' : 'password'}
                      required
                      minLength={12}
                      autoComplete="new-password"
                      spellCheck={false}
                      value={createForm.password}
                      onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                      placeholder="Tối thiểu 12 ký tự"
                      className="w-full pl-9 pr-20 py-2.5 bg-swiss-surface rounded-xl border border-swiss-border text-swiss-dark text-xs font-mono focus:outline-none focus:border-swiss-dark"
                    />
                    <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setShowCreatePassword(!showCreatePassword)}
                        className="p-1.5 text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand rounded-lg transition-colors duration-150"
                        title={showCreatePassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                        aria-label={showCreatePassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                      >
                        {showCreatePassword ? (
                          <EyeOff className="w-4 h-4" strokeWidth={1.5} />
                        ) : (
                          <Eye className="w-4 h-4" strokeWidth={1.5} />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(createForm.password, 'create_pass')}
                        className="p-1.5 text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand rounded-lg transition-colors duration-150"
                        title="Sao chép mật khẩu"
                        aria-label="Sao chép mật khẩu"
                      >
                        {copiedKey === 'create_pass' ? (
                          <Check className="w-4 h-4 text-emerald-700" strokeWidth={1.5} />
                        ) : (
                          <Copy className="w-4 h-4" strokeWidth={1.5} />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="text-swiss-secondary">
                      Độ dài hiện tại: <span className="font-mono text-swiss-dark font-medium">{createForm.password.length}</span> ký tự
                    </span>
                    {createForm.password.length >= 12 ? (
                      <span className="text-emerald-700 font-medium">Đạt chuẩn bảo mật (≥ 12 ký tự)</span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-rose-700 font-medium">
                        <AlertCircle className="w-4 h-4" strokeWidth={1.5} />
                        <span>Cần thêm {12 - createForm.password.length} ký tự</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* SECTION 4: CONTACT INFO */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                      Email công việc (tùy chọn)
                    </label>
                    <input
                      type="email"
                      placeholder="nv@verite.vn"
                      value={createForm.email}
                      onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-swiss-canvas rounded-xl border border-swiss-border text-swiss-dark text-xs focus:outline-none focus:border-swiss-dark"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                      Số điện thoại (tùy chọn)
                    </label>
                    <input
                      type="tel"
                      placeholder="0901234567"
                      value={createForm.phone}
                      onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-swiss-canvas rounded-xl border border-swiss-border text-swiss-dark text-xs focus:outline-none focus:border-swiss-dark"
                    />
                  </div>
                </div>
              </div>

              {/* Footer Buttons */}
              <div className="pt-4 border-t border-swiss-border flex items-center justify-between gap-3">
                <div className="hidden sm:flex items-center gap-1.5 text-xs text-swiss-secondary">
                  <ShieldCheck className="w-4 h-4 text-emerald-700" strokeWidth={1.5} />
                  <span>Ghi vết kiểm toán khi khởi tạo</span>
                </div>
                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => setIsCreateOpen(false)}
                    className="px-4 py-2 text-xs font-medium text-swiss-dark bg-swiss-canvas hover:bg-swiss-sand border border-swiss-border rounded-xl transition-colors duration-150"
                  >
                    Hủy bỏ
                  </button>
                  <button
                    type="submit"
                    disabled={createSubmitting}
                    className="px-5 py-2 bg-swiss-dark hover:bg-swiss-pine text-white rounded-xl text-xs font-medium transition-colors duration-150 disabled:opacity-60 flex items-center gap-2"
                  >
                    <Check className="w-4 h-4" strokeWidth={1.5} />
                    <span>{createSubmitting ? 'Đang tạo...' : 'Lưu & Cấp quyền'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </ModalPortal>
      )}

      {/* ==================================================================== */}
      {/* MODAL 2: EDIT PROFILE */}
      {/* ==================================================================== */}
      {editingMember && (
        <ModalPortal onClose={() => setEditingMember(null)}>
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 sm:p-4">
            <form
              onSubmit={handleEditSubmit}
              className="bg-swiss-surface rounded-2xl max-w-2xl w-full p-6 space-y-5 shadow-xl border border-swiss-border max-h-[92vh] overflow-y-auto"
            >
              {/* Header */}
              <div className="flex items-start justify-between pb-4 border-b border-swiss-border">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-swiss-dark text-white flex items-center justify-center flex-shrink-0">
                    <Edit className="w-4 h-4" strokeWidth={1.5} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="text-xs text-swiss-secondary">Hồ sơ nhân sự</span>
                      <span
                        className={`text-xs font-medium px-2 py-0.5 rounded-full border ${
                          editingMember.active
                            ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                            : 'text-rose-700 bg-rose-50 border-rose-200'
                        }`}
                      >
                        {editingMember.active ? 'Đang hoạt động' : 'Đã khóa'}
                      </span>
                    </div>
                    <h3 className="font-brand text-2xl text-swiss-dark font-normal">
                      Cập nhật thông tin nhân viên
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingMember(null)}
                  className="p-2 rounded-lg text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand transition-colors duration-150"
                  title="Đóng cửa sổ"
                  aria-label="Đóng cửa sổ"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>

              <div className="space-y-5">
                {/* SECTION 1: IDENTITY */}
                <div className="bg-swiss-canvas rounded-xl p-4 border border-swiss-border space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-swiss-secondary mb-1.5">
                        Tên đăng nhập (cố định)
                      </label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-swiss-secondary font-mono text-xs select-none">
                          @
                        </span>
                        <input
                          type="text"
                          disabled
                          value={editingMember.username}
                          className="w-full pl-8 pr-3.5 py-2.5 bg-swiss-sand rounded-xl border border-swiss-border text-swiss-secondary text-xs font-mono cursor-not-allowed"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                        Tên hiển thị nhân viên *
                      </label>
                      <input
                        type="text"
                        required
                        value={editForm.displayName}
                        onChange={(e) =>
                          setEditForm({ ...editForm, displayName: e.target.value })
                        }
                        className="w-full px-3.5 py-2.5 bg-swiss-surface rounded-xl border border-swiss-border text-swiss-dark text-xs focus:outline-none focus:border-swiss-dark"
                      />
                    </div>
                  </div>
                </div>

                {/* SECTION 2: ROLE SELECTION */}
                <div className="space-y-3">
                  <label className="text-xs font-semibold text-swiss-dark flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                    <span>Vai trò vận hành *</span>
                  </label>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {SYSTEM_ROLES.map((role) => {
                      const isSelected = editForm.roleId === role.id;
                      const config = ROLE_CARD_CONFIG[role.id] || {
                        icon: ShieldCheck,
                        accentColor: 'text-swiss-dark bg-swiss-sand border-swiss-border',
                        badgeLabel: 'Phân hệ',
                        selectedBorder: 'border-swiss-dark ring-1 ring-swiss-dark/20',
                        selectedBg: 'bg-swiss-canvas',
                      };
                      const RoleIcon = config.icon;

                      return (
                        <button
                          key={role.id}
                          type="button"
                          onClick={() => setEditForm({ ...editForm, roleId: role.id })}
                          className={`text-left p-3 rounded-xl border transition-colors duration-150 relative flex items-start gap-3 ${
                            isSelected
                              ? `${config.selectedBg} ${config.selectedBorder}`
                              : 'bg-swiss-surface border-swiss-border hover:bg-swiss-canvas'
                          }`}
                        >
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5 ${
                              isSelected
                                ? 'bg-swiss-dark text-white'
                                : 'bg-swiss-canvas text-swiss-secondary border border-swiss-border'
                            }`}
                          >
                            <RoleIcon className="w-4 h-4" />
                          </div>
                          <div className="flex-1 min-w-0 pr-5">
                            <div className="flex flex-wrap items-center gap-1.5 mb-1">
                              <span className="text-xs font-semibold text-swiss-dark">
                                {role.name}
                              </span>
                              <span
                                className={`text-xs font-medium px-1.5 py-0.5 rounded border ${config.accentColor}`}
                              >
                                {config.badgeLabel}
                              </span>
                            </div>
                            <p className="text-xs text-swiss-secondary leading-snug line-clamp-2">
                              {role.description}
                            </p>
                          </div>
                          <div
                            className={`absolute top-3 right-3 w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                              isSelected
                                ? 'border-swiss-dark bg-swiss-dark'
                                : 'border-swiss-border bg-swiss-surface'
                            }`}
                          >
                            {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* SECTION 3: CONTACT INFO */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                      Email công việc (tùy chọn)
                    </label>
                    <input
                      type="email"
                      placeholder="nv@verite.vn"
                      value={editForm.email}
                      onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-swiss-canvas rounded-xl border border-swiss-border text-swiss-dark text-xs focus:outline-none focus:border-swiss-dark"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                      Số điện thoại (tùy chọn)
                    </label>
                    <input
                      type="tel"
                      placeholder="0901234567"
                      value={editForm.phone}
                      onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-swiss-canvas rounded-xl border border-swiss-border text-swiss-dark text-xs focus:outline-none focus:border-swiss-dark"
                    />
                  </div>
                </div>
              </div>

              {/* Footer Buttons */}
              <div className="pt-4 border-t border-swiss-border flex items-center justify-between gap-3">
                <div className="hidden sm:flex items-center gap-1.5 text-xs text-swiss-secondary">
                  <ShieldCheck className="w-4 h-4 text-emerald-700" strokeWidth={1.5} />
                  <span>Ghi nhận thay đổi vào nhật ký kiểm toán</span>
                </div>
                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => setEditingMember(null)}
                    className="px-4 py-2 text-xs font-medium text-swiss-dark bg-swiss-canvas hover:bg-swiss-sand border border-swiss-border rounded-xl transition-colors duration-150"
                  >
                    Hủy bỏ
                  </button>
                  <button
                    type="submit"
                    disabled={editSubmitting}
                    className="px-5 py-2 bg-swiss-dark hover:bg-swiss-pine text-white rounded-xl text-xs font-medium transition-colors duration-150 disabled:opacity-60 flex items-center gap-2"
                  >
                    <Check className="w-4 h-4" strokeWidth={1.5} />
                    <span>{editSubmitting ? 'Đang lưu...' : 'Lưu thay đổi'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </ModalPortal>
      )}

      {/* ==================================================================== */}
      {/* MODAL 3: RESET PASSWORD */}
      {/* ==================================================================== */}
      {resetPasswordTarget && (
        <ModalPortal onClose={() => setResetPasswordTarget(null)}>
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 sm:p-4">
            <form
              onSubmit={handleResetPasswordSubmit}
              className="bg-swiss-surface rounded-2xl max-w-md w-full p-6 space-y-5 shadow-xl border border-swiss-border max-h-[92vh] overflow-y-auto"
            >
              <div className="flex items-start justify-between pb-4 border-b border-swiss-border">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-swiss-dark text-white flex items-center justify-center flex-shrink-0">
                    <KeyRound className="w-4 h-4" strokeWidth={1.5} />
                  </div>
                  <div>
                    <span className="text-xs text-swiss-secondary">Cấp lại mật khẩu</span>
                    <h3 className="font-brand text-xl text-swiss-dark font-normal">
                      Đổi mật khẩu cho @{resetPasswordTarget.username}
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setResetPasswordTarget(null)}
                  className="p-2 rounded-lg text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand transition-colors duration-150"
                  title="Đóng cửa sổ"
                  aria-label="Đóng cửa sổ"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-medium text-swiss-dark">
                      Mật khẩu mới (≥ 12 ký tự) *
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const p = generateSecurePassword(14);
                        setResetForm({ newPassword: p, confirmPassword: p });
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-xs font-medium transition-colors duration-150"
                    >
                      <Sparkles className="w-4 h-4 text-amber-700" strokeWidth={1.5} />
                      <span>Tạo ngẫu nhiên</span>
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showResetPassword ? 'text' : 'password'}
                      required
                      minLength={12}
                      autoComplete="new-password"
                      spellCheck={false}
                      value={resetForm.newPassword}
                      onChange={(e) =>
                        setResetForm({ ...resetForm, newPassword: e.target.value })
                      }
                      className="w-full pl-3.5 pr-20 py-2.5 bg-swiss-canvas rounded-xl border border-swiss-border text-swiss-dark text-xs font-mono focus:outline-none focus:border-swiss-dark"
                    />
                    <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setShowResetPassword(!showResetPassword)}
                        className="p-1.5 text-swiss-secondary hover:text-swiss-dark rounded-lg transition-colors duration-150"
                        aria-label={showResetPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                      >
                        {showResetPassword ? (
                          <EyeOff className="w-4 h-4" strokeWidth={1.5} />
                        ) : (
                          <Eye className="w-4 h-4" strokeWidth={1.5} />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(resetForm.newPassword, 'reset_pass')}
                        className="p-1.5 text-swiss-secondary hover:text-swiss-dark rounded-lg transition-colors duration-150"
                        title="Sao chép mật khẩu mới"
                        aria-label="Sao chép mật khẩu mới"
                      >
                        {copiedKey === 'reset_pass' ? (
                          <Check className="w-4 h-4 text-emerald-700" strokeWidth={1.5} />
                        ) : (
                          <Copy className="w-4 h-4" strokeWidth={1.5} />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                    Xác nhận mật khẩu mới *
                  </label>
                  <input
                    type={showResetPassword ? 'text' : 'password'}
                    required
                    minLength={12}
                    autoComplete="new-password"
                    spellCheck={false}
                    value={resetForm.confirmPassword}
                    onChange={(e) =>
                      setResetForm({ ...resetForm, confirmPassword: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 bg-swiss-canvas rounded-xl border border-swiss-border text-swiss-dark text-xs font-mono focus:outline-none focus:border-swiss-dark"
                  />
                </div>

                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-start gap-2">
                  <AlertTriangle
                    className="w-4 h-4 text-amber-700 flex-shrink-0 mt-0.5"
                    strokeWidth={1.5}
                  />
                  <span>
                    Sau khi cập nhật, toàn bộ phiên đăng nhập hiện có của người dùng này sẽ tự động đăng xuất.
                  </span>
                </div>
              </div>

              <div className="pt-4 border-t border-swiss-border flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResetPasswordTarget(null)}
                  className="px-4 py-2 text-xs font-medium text-swiss-dark bg-swiss-canvas hover:bg-swiss-sand border border-swiss-border rounded-xl transition-colors duration-150"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={resetSubmitting}
                  className="px-5 py-2 bg-swiss-dark hover:bg-swiss-pine text-white rounded-xl text-xs font-medium transition-colors duration-150 disabled:opacity-60 flex items-center gap-1.5"
                >
                  <Key className="w-4 h-4" strokeWidth={1.5} />
                  <span>{resetSubmitting ? 'Đang cập nhật...' : 'Xác nhận đổi mật khẩu'}</span>
                </button>
              </div>
            </form>
          </div>
        </ModalPortal>
      )}

      {/* ==================================================================== */}
      {/* MODAL 4: DOUBLE-CONFIRMATION DELETE DIALOG */}
      {/* ==================================================================== */}
      {deleteTarget && (
        <ModalPortal onClose={() => setDeleteTarget(null)}>
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 sm:p-4">
            <div className="bg-swiss-surface rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl border border-swiss-border">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 flex items-center justify-center flex-shrink-0">
                  <AlertTriangle className="w-4 h-4" strokeWidth={1.5} />
                </div>
                <div>
                  <h3 className="font-brand text-lg text-swiss-dark font-normal">
                    {deleteStep === 1
                      ? 'Xác nhận xóa nhân viên?'
                      : 'Xác nhận xóa vĩnh viễn tài khoản'}
                  </h3>
                  <span className="font-mono text-xs text-swiss-secondary">
                    @{deleteTarget.username} ({deleteTarget.displayName})
                  </span>
                </div>
              </div>

              {deleteStep === 1 ? (
                <>
                  <p className="text-xs text-swiss-secondary leading-relaxed">
                    Bạn sắp xóa tài khoản của nhân viên{' '}
                    <span className="font-semibold text-swiss-dark">{deleteTarget.displayName}</span>.
                    Hành động này không thể hoàn tác.
                  </p>
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-900 flex items-start gap-2">
                    <ShieldAlert
                      className="w-4 h-4 text-rose-700 flex-shrink-0 mt-0.5"
                      strokeWidth={1.5}
                    />
                    <span>
                      Nếu chỉ muốn tạm dừng quyền truy cập, bạn nên dùng công tắc khóa tài khoản trực tiếp ở danh sách.
                    </span>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-xs text-swiss-secondary leading-relaxed">
                    Nhập chính xác tên đăng nhập{' '}
                    <code className="px-1.5 py-0.5 bg-swiss-canvas rounded font-mono text-swiss-dark border border-swiss-border">
                      {deleteTarget.username}
                    </code>{' '}
                    để xác nhận xóa:
                  </p>
                  <input
                    type="text"
                    placeholder={deleteTarget.username}
                    value={deleteConfirmationText}
                    onChange={(e) => setDeleteConfirmationText(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-swiss-canvas rounded-xl border border-swiss-border text-swiss-dark text-xs font-mono focus:outline-none focus:border-rose-600"
                  />
                </>
              )}

              <div className="pt-3 border-t border-swiss-border flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="px-4 py-2 text-xs font-medium text-swiss-dark bg-swiss-canvas hover:bg-swiss-sand border border-swiss-border rounded-xl transition-colors duration-150"
                >
                  Hủy bỏ
                </button>

                {deleteStep === 1 ? (
                  <button
                    type="button"
                    onClick={() => setDeleteStep(2)}
                    className="px-5 py-2 bg-rose-700 hover:bg-rose-800 text-white rounded-xl text-xs font-medium transition-colors duration-150 flex items-center gap-1.5"
                  >
                    <span>Tiếp tục xóa</span>
                    <ChevronRight className="w-4 h-4" strokeWidth={1.5} />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={deleteConfirmationText.trim() !== deleteTarget.username}
                    onClick={handleConfirmDelete}
                    className="px-5 py-2 bg-rose-700 hover:bg-rose-800 text-white rounded-xl text-xs font-medium transition-colors duration-150 disabled:opacity-40 flex items-center gap-1.5"
                  >
                    <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                    <span>Xác nhận xóa vĩnh viễn</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ─── MODAL: CREATE CUSTOMER ACCOUNT ─── */}
      {isCreateCustomerOpen && (
        <ModalPortal onClose={() => setIsCreateCustomerOpen(false)}>
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/50"
            onClick={() => setIsCreateCustomerOpen(false)}
          >
            <form
              onSubmit={handleCreateCustomerSubmit}
              onClick={(e) => e.stopPropagation()}
              className="bg-swiss-surface rounded-2xl w-full max-w-xl border border-swiss-border shadow-xl p-6 space-y-5 max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-start justify-between gap-4 pb-4 border-b border-swiss-border">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-swiss-dark text-white flex items-center justify-center flex-shrink-0">
                    <UserPlus className="w-4 h-4" strokeWidth={1.5} />
                  </div>
                  <div>
                    <h3 className="font-brand text-xl text-swiss-dark font-normal">
                      Tạo tài khoản khách hàng mới
                    </h3>
                    <p className="text-xs text-swiss-secondary mt-0.5">
                      Cấp tài khoản hội viên liên kết trực tiếp với hồ sơ CRM khách hàng.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCreateCustomerOpen(false)}
                  className="p-2 rounded-lg text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand transition-colors duration-150"
                  aria-label="Đóng cửa sổ"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                    Tên hiển thị *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Trần Minh Anh"
                    value={customerCreateForm.displayName}
                    onChange={(e) =>
                      setCustomerCreateForm({
                        ...customerCreateForm,
                        displayName: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2.5 bg-swiss-canvas rounded-xl border border-swiss-border text-swiss-dark text-xs focus:outline-none focus:border-swiss-dark"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                    Tên đăng nhập (Username) *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="minhanh.tran"
                    value={customerCreateForm.username}
                    onChange={(e) =>
                      setCustomerCreateForm({
                        ...customerCreateForm,
                        username: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2.5 bg-swiss-canvas rounded-xl border border-swiss-border text-swiss-dark text-xs font-mono focus:outline-none focus:border-swiss-dark"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                    Số điện thoại (10 số) *
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="0901234567"
                    value={customerCreateForm.phone}
                    onChange={(e) =>
                      setCustomerCreateForm({ ...customerCreateForm, phone: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 bg-swiss-canvas rounded-xl border border-swiss-border text-swiss-dark text-xs focus:outline-none focus:border-swiss-dark"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                    Email (tùy chọn)
                  </label>
                  <input
                    type="email"
                    placeholder="khachhang@email.com"
                    value={customerCreateForm.email}
                    onChange={(e) =>
                      setCustomerCreateForm({ ...customerCreateForm, email: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 bg-swiss-canvas rounded-xl border border-swiss-border text-swiss-dark text-xs focus:outline-none focus:border-swiss-dark"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                  Mật khẩu tạm thời (tối thiểu 8 ký tự) *
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type={showCreatePassword ? 'text' : 'password'}
                    required
                    value={customerCreateForm.password}
                    onChange={(e) =>
                      setCustomerCreateForm({
                        ...customerCreateForm,
                        password: e.target.value,
                      })
                    }
                    className="flex-1 px-3.5 py-2.5 bg-swiss-canvas rounded-xl border border-swiss-border text-swiss-dark text-xs font-mono focus:outline-none focus:border-swiss-dark"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCreatePassword((v) => !v)}
                    className="p-2.5 rounded-xl border border-swiss-border text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand transition-colors duration-150"
                    aria-label={showCreatePassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  >
                    {showCreatePassword ? (
                      <EyeOff className="w-4 h-4" strokeWidth={1.5} />
                    ) : (
                      <Eye className="w-4 h-4" strokeWidth={1.5} />
                    )}
                  </button>
                </div>
              </div>

              <div className="pt-3 border-t border-swiss-border flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsCreateCustomerOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-swiss-dark bg-swiss-canvas hover:bg-swiss-sand border border-swiss-border rounded-xl transition-colors duration-150"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={customerSubmitting}
                  className="px-5 py-2 bg-swiss-dark hover:bg-swiss-pine text-white rounded-xl text-xs font-medium disabled:opacity-50 transition-colors duration-150"
                >
                  {customerSubmitting ? 'Đang tạo...' : 'Tạo tài khoản'}
                </button>
              </div>
            </form>
          </div>
        </ModalPortal>
      )}

      {/* ─── MODAL: EDIT CUSTOMER ACCOUNT ─── */}
      {editingCustomer && (
        <ModalPortal onClose={() => setEditingCustomer(null)}>
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/50"
            onClick={() => setEditingCustomer(null)}
          >
            <form
              onSubmit={handleEditCustomerSubmit}
              onClick={(e) => e.stopPropagation()}
              className="bg-swiss-surface rounded-2xl w-full max-w-lg border border-swiss-border shadow-xl p-6 space-y-5"
            >
              <div className="flex items-start justify-between gap-4 pb-4 border-b border-swiss-border">
                <div>
                  <h3 className="font-brand text-xl text-swiss-dark font-normal">
                    Cập nhật tài khoản khách hàng
                  </h3>
                  <p className="text-xs text-swiss-secondary mt-0.5">
                    Tài khoản: <span className="font-mono text-swiss-dark">@{editingCustomer.username}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingCustomer(null)}
                  className="p-2 rounded-lg text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand transition-colors duration-150"
                  aria-label="Đóng cửa sổ"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>

              <div className="space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                    Tên hiển thị *
                  </label>
                  <input
                    type="text"
                    required
                    value={customerEditForm.displayName}
                    onChange={(e) =>
                      setCustomerEditForm({
                        ...customerEditForm,
                        displayName: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2.5 bg-swiss-canvas rounded-xl border border-swiss-border text-swiss-dark text-xs focus:outline-none focus:border-swiss-dark"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                    Số điện thoại
                  </label>
                  <input
                    type="tel"
                    placeholder="0901234567"
                    value={customerEditForm.phone}
                    onChange={(e) =>
                      setCustomerEditForm({ ...customerEditForm, phone: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 bg-swiss-canvas rounded-xl border border-swiss-border text-swiss-dark text-xs focus:outline-none focus:border-swiss-dark"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                    Email
                  </label>
                  <input
                    type="email"
                    placeholder="khachhang@email.com"
                    value={customerEditForm.email}
                    onChange={(e) =>
                      setCustomerEditForm({ ...customerEditForm, email: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 bg-swiss-canvas rounded-xl border border-swiss-border text-swiss-dark text-xs focus:outline-none focus:border-swiss-dark"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-swiss-border flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingCustomer(null)}
                  className="px-4 py-2 text-xs font-medium text-swiss-dark bg-swiss-canvas hover:bg-swiss-sand border border-swiss-border rounded-xl transition-colors duration-150"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={customerSubmitting}
                  className="px-5 py-2 bg-swiss-dark hover:bg-swiss-pine text-white rounded-xl text-xs font-medium disabled:opacity-50 transition-colors duration-150"
                >
                  {customerSubmitting ? 'Đang lưu...' : 'Lưu thay đổi'}
                </button>
              </div>
            </form>
          </div>
        </ModalPortal>
      )}

      {/* ─── MODAL: RESET CUSTOMER PASSWORD ─── */}
      {customerResetTarget && (
        <ModalPortal onClose={() => setCustomerResetTarget(null)}>
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/50"
            onClick={() => setCustomerResetTarget(null)}
          >
            <form
              onSubmit={handleCustomerResetPasswordSubmit}
              onClick={(e) => e.stopPropagation()}
              className="bg-swiss-surface rounded-2xl w-full max-w-md border border-swiss-border shadow-xl p-6 space-y-4"
            >
              <div>
                <h3 className="font-brand text-xl text-swiss-dark font-normal">
                  Cấp lại mật khẩu khách hàng
                </h3>
                <p className="text-xs text-swiss-secondary mt-0.5">
                  Tài khoản: <span className="font-mono text-swiss-dark">@{customerResetTarget.username}</span>
                </p>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                    Mật khẩu mới (tối thiểu 8 ký tự)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type={showResetPassword ? 'text' : 'password'}
                      required
                      value={resetForm.newPassword}
                      onChange={(e) =>
                        setResetForm({ ...resetForm, newPassword: e.target.value })
                      }
                      className="flex-1 px-3.5 py-2.5 bg-swiss-canvas rounded-xl border border-swiss-border text-swiss-dark text-xs font-mono focus:outline-none focus:border-swiss-dark"
                    />
                    <button
                      type="button"
                      onClick={() => setShowResetPassword((v) => !v)}
                      className="p-2.5 rounded-xl border border-swiss-border text-swiss-secondary hover:text-swiss-dark transition-colors duration-150"
                      aria-label={showResetPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    >
                      {showResetPassword ? (
                        <EyeOff className="w-4 h-4" strokeWidth={1.5} />
                      ) : (
                        <Eye className="w-4 h-4" strokeWidth={1.5} />
                      )}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                    Xác nhận mật khẩu mới
                  </label>
                  <input
                    type={showResetPassword ? 'text' : 'password'}
                    required
                    value={resetForm.confirmPassword}
                    onChange={(e) =>
                      setResetForm({ ...resetForm, confirmPassword: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 bg-swiss-canvas rounded-xl border border-swiss-border text-swiss-dark text-xs font-mono focus:outline-none focus:border-swiss-dark"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-swiss-border flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCustomerResetTarget(null)}
                  className="px-4 py-2 text-xs font-medium text-swiss-dark bg-swiss-canvas hover:bg-swiss-sand border border-swiss-border rounded-xl transition-colors duration-150"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={resetSubmitting}
                  className="px-4 py-2 bg-swiss-dark hover:bg-swiss-pine text-white rounded-xl text-xs font-medium disabled:opacity-50 transition-colors duration-150"
                >
                  {resetSubmitting ? 'Đang cập nhật...' : 'Lưu mật khẩu mới'}
                </button>
              </div>
            </form>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
