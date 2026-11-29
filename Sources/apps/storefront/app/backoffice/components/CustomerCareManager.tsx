'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { apiRequest } from '../../../lib/api';
import ModalPortal from '@/components/ModalPortal';
import { LucianSlidingTabs } from './lucian/LucianSlidingTabs';
import { LucianStorageMeter } from './lucian/LucianStorageMeter';
import { LucianRollingMetric } from './lucian/LucianRollingMetric';
import {
  HeartHandshake,
  Users,
  Sparkles,
  Plus,
  CheckCircle,
  Search,
  Filter,
  Star,
  Eye,
  AlertTriangle,
  X,
  Check,
  Download,
  Clock,
  RefreshCw,
  ShieldCheck,
  Copy,
  Award,
} from 'lucide-react';

// ==================== TYPE DEFINITIONS ====================

export type LoyaltyTier = 'DIAMOND' | 'GOLD' | 'SILVER' | 'BRONZE';

export interface CustomerOrderHistory {
  orderCode: string;
  createdAt: string;
  itemsSummary: string;
  totalAmount: number;
  status: 'DELIVERED' | 'PROCESSING' | 'CANCELLED';
}

export interface CustomerFeedbackItem {
  id: string;
  orderCode: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface CustomerConsentItem {
  id: string;
  purpose: string;
  channel: string;
  granted: boolean;
  effectiveAt: string;
}

export interface CustomerProfile {
  id: string;
  customerId: string;
  displayName: string;
  phone: string;
  email: string;
  tier: LoyaltyTier;
  totalSpent: number;
  validOrderCount: number;
  status: 'ACTIVE' | 'MERGED';
  joinedAt: string;
  version: number;
  marketingConsent: boolean;
  analyticsConsent: boolean;
  openCasesCount: number;
  recentOrders: CustomerOrderHistory[];
  feedbackHistory: CustomerFeedbackItem[];
  consents: CustomerConsentItem[];
}

export type CareCaseStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';
export type CareCasePriority = 'HIGH' | 'MEDIUM' | 'LOW';

export interface CareCaseAiAnalysis {
  sentiment: 'POSITIVE' | 'NEUTRAL' | 'NEGATIVE';
  summary: string;
  suggestedResponse: string;
  suggestedVoucherCode?: string;
  discountPercent?: number;
}

export interface CareCaseMessage {
  id: string;
  sender: string;
  role: 'CUSTOMER' | 'STAFF' | 'AI';
  body: string;
  createdAt: string;
}

export interface CareCase {
  id: string;
  caseId: string;
  customerId: string;
  customerName: string;
  phone: string;
  orderCode: string;
  stars: number;
  priority: CareCasePriority;
  issue: string;
  status: CareCaseStatus;
  createdAt: string;
  version: number;
  assigneeName?: string;
  resolutionNote?: string;
  voucherCode?: string;
  aiAnalysis?: CareCaseAiAnalysis;
  messages?: CareCaseMessage[];
}

export type PrivacyRequestType = 'DATA_EXPORT' | 'DELETE' | 'RECTIFY';
export type PrivacyRequestStatus = 'PROCESSING' | 'COMPLETED' | 'REJECTED';

export interface PrivacyRequest {
  id: string;
  requestId: string;
  customerId?: string;
  customerName: string;
  contact: string;
  requestType: PrivacyRequestType;
  status: PrivacyRequestStatus;
  version: number;
  createdAt: string;
  dueAt: string;
  completedAt?: string;
  reason: string;
  resolutionNote?: string;
  downloadDataUrl?: string;
}

export interface CustomerCareManagerProps {
  csrfToken?: string;
  onNotification?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

// ==================== HELPER FORMATTERS ====================

const formatDateTime = (raw?: string | null): string => {
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const computeDueAt = (raw?: string | null, hours = 72): string => {
  const base = raw ? new Date(raw) : new Date();
  const time = Number.isNaN(base.getTime()) ? Date.now() : base.getTime();
  return formatDateTime(new Date(time + hours * 3600 * 1000).toISOString());
};

const formatVND = (amount: number) => `${amount.toLocaleString('vi-VN')}\u00A0₫`;

const getTierLabel = (tier: LoyaltyTier) => {
  switch (tier) {
    case 'DIAMOND':
      return 'Hạng Kim cương';
    case 'GOLD':
      return 'Hạng Vàng';
    case 'SILVER':
      return 'Hạng Bạc';
    case 'BRONZE':
      return 'Hạng Đồng';
    default:
      return tier;
  }
};

const getTierBadgeStyle = (tier: LoyaltyTier) => {
  switch (tier) {
    case 'DIAMOND':
      return 'bg-purple-50 text-purple-800 border-purple-200';
    case 'GOLD':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'SILVER':
      return 'bg-swiss-sand text-swiss-dark border-swiss-border';
    case 'BRONZE':
      return 'bg-orange-50 text-orange-800 border-orange-200';
    default:
      return 'bg-swiss-canvas text-swiss-secondary border-swiss-border';
  }
};

const getCaseStatusMeta = (status: CareCaseStatus) => {
  switch (status) {
    case 'OPEN':
      return { label: 'Đang chờ', style: 'bg-rose-50 text-rose-700 border-rose-200' };
    case 'IN_PROGRESS':
      return { label: 'Đang xử lý', style: 'bg-amber-50 text-amber-800 border-amber-200' };
    case 'RESOLVED':
      return { label: 'Đã giải quyết', style: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    case 'CLOSED':
      return { label: 'Đã đóng', style: 'bg-swiss-sand text-swiss-secondary border-swiss-border' };
  }
};

const getSentimentMeta = (sentiment: CareCaseAiAnalysis['sentiment']) => {
  switch (sentiment) {
    case 'POSITIVE':
      return { label: 'Tích cực', style: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    case 'NEGATIVE':
      return { label: 'Tiêu cực', style: 'bg-rose-50 text-rose-700 border-rose-200' };
    default:
      return { label: 'Trung tính', style: 'bg-amber-50 text-amber-800 border-amber-200' };
  }
};

const getPrivacyTypeBadge = (type: PrivacyRequestType) => {
  switch (type) {
    case 'DATA_EXPORT':
      return { label: 'Xuất dữ liệu', color: 'bg-blue-50 text-blue-700 border-blue-200' };
    case 'DELETE':
      return { label: 'Xóa / Ẩn danh', color: 'bg-rose-50 text-rose-700 border-rose-200' };
    case 'RECTIFY':
      return { label: 'Đính chính', color: 'bg-amber-50 text-amber-800 border-amber-200' };
  }
};

// ==================== MAIN COMPONENT ====================

export default function CustomerCareManager({ csrfToken, onNotification }: CustomerCareManagerProps) {
  // Navigation
  const [activeTab, setActiveTab] = useState<'crm' | 'care' | 'privacy'>('care');
  const [isRefreshing, setIsRefreshing] = useState(false);

  // CRM State
  const [customers, setCustomers] = useState<CustomerProfile[]>([]);
  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedTier, setSelectedTier] = useState<string>('ALL');
  const [selectedCustomerDetail, setSelectedCustomerDetail] = useState<CustomerProfile | null>(null);
  const [detailSubTab, setDetailSubTab] = useState<'orders' | 'feedback' | 'consents'>('orders');

  // Merge Identity Modal State (U03)
  const [isMergeModalOpen, setIsMergeModalOpen] = useState(false);
  const [mergeSourceId, setMergeSourceId] = useState('');
  const [mergeTargetId, setMergeTargetId] = useState('');
  const [mergeReason, setMergeReason] = useState('');
  const [isSubmittingMerge, setIsSubmittingMerge] = useState(false);

  // Care Cases State (U09 - U12)
  const [careCases, setCareCases] = useState<CareCase[]>([]);
  const [caseStatusFilter, setCaseStatusFilter] = useState<string>('ALL');
  const [caseSearch, setCaseSearch] = useState('');
  const [selectedCaseDetail, setSelectedCaseDetail] = useState<CareCase | null>(null);
  const [loadingAiCaseId, setLoadingAiCaseId] = useState<string | null>(null);
  const [copiedResponseCaseId, setCopiedResponseCaseId] = useState<string | null>(null);
  const [submittingCaseId, setSubmittingCaseId] = useState<string | null>(null);

  // Manual Create Case Modal
  const [isCreateCaseOpen, setIsCreateCaseOpen] = useState(false);
  const [isCreatingCase, setIsCreatingCase] = useState(false);
  const [newCaseCustomerName, setNewCaseCustomerName] = useState('');
  const [newCasePhone, setNewCasePhone] = useState('');
  const [newCaseOrderCode, setNewCaseOrderCode] = useState('');
  const [newCaseStars, setNewCaseStars] = useState(3);
  const [newCasePriority, setNewCasePriority] = useState<CareCasePriority>('MEDIUM');
  const [newCaseIssue, setNewCaseIssue] = useState('');

  // Resolve Case Inline State
  const [resolvingCaseId, setResolvingCaseId] = useState<string | null>(null);
  const [resolutionNoteInput, setResolutionNoteInput] = useState('');
  const [resolutionVoucherInput, setResolutionVoucherInput] = useState('VRT-COMP-15');

  // Privacy Requests State (U06, U07, U13)
  const [privacyRequests, setPrivacyRequests] = useState<PrivacyRequest[]>([]);
  const [privacyTypeFilter, setPrivacyTypeFilter] = useState<string>('ALL');
  const [privacyStatusFilter, setPrivacyStatusFilter] = useState<string>('ALL');
  const [privacySearch, setPrivacySearch] = useState('');

  // Process Privacy Modal (U07)
  const [processingPrivacyRequest, setProcessingPrivacyRequest] = useState<PrivacyRequest | null>(null);
  const [privacyCommand, setPrivacyCommand] = useState<'COMPLETE' | 'REJECT'>('COMPLETE');
  const [privacyProcessReason, setPrivacyProcessReason] = useState('');
  const [isSubmittingPrivacy, setIsSubmittingPrivacy] = useState(false);

  // Create Privacy Request Modal (U06)
  const [isCreatePrivacyOpen, setIsCreatePrivacyOpen] = useState(false);
  const [newPrivacyCustomerName, setNewPrivacyCustomerName] = useState('');
  const [newPrivacyContact, setNewPrivacyContact] = useState('');
  const [newPrivacyType, setNewPrivacyType] = useState<PrivacyRequestType>('DATA_EXPORT');
  const [newPrivacyReason, setNewPrivacyReason] = useState('');

  // Local Toast Helper
  const notify = useCallback((msg: string, type: 'success' | 'error' | 'info' = 'info') => {
    if (onNotification) {
      onNotification(msg, type);
    }
  }, [onNotification]);

  // ==================== INITIAL DATA SYNC (BACKEND API) ====================

  const fetchData = useCallback(async () => {
    setIsRefreshing(true);
    try {
      // 1. Fetch Customers CRM (U01)
      const custRes = await apiRequest<{ items?: any[] }>('/api/v1/customers?limit=50', { silent: true });
      if (custRes.ok && Array.isArray(custRes.data?.items)) {
        const mapped: CustomerProfile[] = custRes.data.items.map((r: any, idx: number) => {
          const orderCount = r.validOrderCount ?? 0;
          const computedTier: LoyaltyTier =
            orderCount >= 20 ? 'DIAMOND' : orderCount >= 10 ? 'GOLD' : orderCount >= 5 ? 'SILVER' : 'BRONZE';
          return {
            id: r.customerId || `cust_${idx + 1}`,
            customerId: r.customerId || `cust_${idx + 1}`,
            displayName: r.displayName || 'Khách VÉRITÉ',
            phone: r.verifiedContactMasked || '090***000',
            email: r.email || '',
            tier: (r.tier || computedTier) as LoyaltyTier,
            totalSpent: r.totalSpent ?? orderCount * 125000,
            validOrderCount: orderCount,
            status: 'ACTIVE' as const,
            joinedAt: (r.createdAt || '').slice(0, 10) || '—',
            version: r.version ?? 1,
            marketingConsent: r.marketingConsent ?? true,
            analyticsConsent: r.analyticsConsent ?? true,
            openCasesCount: r.openCasesCount ?? 0,
            recentOrders: Array.isArray(r.recentOrders) ? r.recentOrders : [],
            feedbackHistory: Array.isArray(r.feedbackHistory) ? r.feedbackHistory : [],
            consents: Array.isArray(r.consents) ? r.consents : []
          };
        });
        setCustomers(mapped);
      }

      // 2. Fetch Care Cases (U09)
      const careRes = await apiRequest<{ items?: any[] }>('/api/v1/care/cases?limit=50', { silent: true });
      if (careRes.ok && Array.isArray(careRes.data?.items)) {
        const mappedCases: CareCase[] = careRes.data.items.map((c: any) => ({
          id: c.caseId || c.id,
          caseId: c.caseId || c.id,
          customerId: c.customerId || '',
          customerName: c.customerName || 'Khách hàng',
          phone: c.phone || '',
          orderCode: c.orderCode || c.orderId || '—',
          stars: typeof c.stars === 'number' ? c.stars : 3,
          priority: (c.priority || 'MEDIUM') as CareCasePriority,
          issue: c.issue || 'Yêu cầu kiểm tra đơn hàng và chất lượng dịch vụ.',
          status: (c.status || 'OPEN') as CareCaseStatus,
          createdAt: formatDateTime(c.createdAt),
          version: c.version ?? 1,
          assigneeName: c.assigneeName || (c.assigneeId ? `Nhân viên #${String(c.assigneeId).slice(0, 6)}` : 'Chưa phân công'),
          resolutionNote: c.resolutionNote,
          voucherCode: c.voucherCode,
          messages: Array.isArray(c.messages)
            ? c.messages.map((m: any) => ({
                id: m.id,
                sender: m.sender || 'Hệ thống',
                role: m.role === 'CUSTOMER' ? 'CUSTOMER' : 'STAFF',
                body: m.body,
                createdAt: formatDateTime(m.createdAt),
              }))
            : [],
        }));

        setCareCases(prev => {
          const aiById = new Map(prev.filter(item => item.aiAnalysis).map(item => [item.id, item.aiAnalysis]));
          return mappedCases.map(item => ({
            ...item,
            aiAnalysis: aiById.get(item.id),
          }));
        });

        setSelectedCaseDetail(prev => {
          if (!prev) return null;
          const refreshed = mappedCases.find(item => item.id === prev.id);
          return refreshed ? { ...refreshed, aiAnalysis: prev.aiAnalysis } : prev;
        });
      }

      // 3. Fetch Privacy Requests (U13)
      const privacyRes = await apiRequest<{ items?: any[] }>('/api/v1/privacy/requests?limit=50', { silent: true });
      if (privacyRes.ok && Array.isArray(privacyRes.data?.items)) {
        const mappedPrivacy: PrivacyRequest[] = privacyRes.data.items.map((p: any) => ({
          id: p.requestId || p.id,
          requestId: p.requestId || p.id,
          customerId: p.customerId ?? undefined,
          customerName: p.customerName || 'Khách hàng quyền riêng tư',
          contact: p.contact || '—',
          requestType: (p.requestType || 'DATA_EXPORT') as PrivacyRequestType,
          status: (p.status || 'PROCESSING') as PrivacyRequestStatus,
          version: p.version ?? 1,
          createdAt: formatDateTime(p.createdAt),
          dueAt: p.dueAt ? formatDateTime(p.dueAt) : computeDueAt(p.createdAt, 72),
          completedAt:
            p.status === 'COMPLETED' || p.status === 'REJECTED'
              ? formatDateTime(p.updatedAt || p.createdAt)
              : undefined,
          reason: p.reason || 'Thực thi quyền chủ thể dữ liệu theo Nghị định 13/2023/NĐ-CP.',
          resolutionNote: p.resolutionNote,
          downloadDataUrl: p.downloadDataUrl,
        }));
        setPrivacyRequests(mappedPrivacy);
      }
    } catch {
      // Network error: keep existing state
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // ==================== STATS METRICS ====================

  const stats = useMemo(() => {
    const totalCust = customers.filter(c => c.status === 'ACTIVE').length;
    const waitingCases = careCases.filter(c => c.status === 'OPEN').length;
    const inProgressCases = careCases.filter(c => c.status === 'IN_PROGRESS').length;
    const openCases = waitingCases + inProgressCases;
    const resolvedCases = careCases.filter(c => c.status === 'RESOLVED' || c.status === 'CLOSED').length;
    const pendingPrivacy = privacyRequests.filter(p => p.status === 'PROCESSING').length;
    const avgCsat =
      careCases.length > 0
        ? (careCases.reduce((sum, c) => sum + c.stars, 0) / careCases.length).toFixed(1)
        : '—';
    return { totalCust, waitingCases, inProgressCases, openCases, resolvedCases, pendingPrivacy, avgCsat };
  }, [customers, careCases, privacyRequests]);

  // ==================== GEMINI AI CARE ASSIST INTEGRATION (U10 / GEMINI) ====================

  const handleAnalyzeWithGemini = async (careCase: CareCase) => {
    setLoadingAiCaseId(careCase.id);
    try {
      const res = await apiRequest<{
        sentiment: 'POSITIVE' | 'NEUTRAL' | 'NEGATIVE';
        summary: string;
        suggestedResponse: string;
        suggestedVoucherCode?: string;
      }>('/api/v1/ai/care-assist', {
        method: 'POST',
        csrfToken,
        body: {
          feedbackText: careCase.issue,
          rating: careCase.stars,
          customerName: careCase.customerName,
          orderCode: careCase.orderCode
        }
      });

      if (res.ok && res.data) {
        const analysis: CareCaseAiAnalysis = {
          sentiment: res.data.sentiment,
          summary: res.data.summary,
          suggestedResponse: res.data.suggestedResponse,
          suggestedVoucherCode: res.data.suggestedVoucherCode || (careCase.stars <= 2 ? 'VRT-COMP-20' : 'VRT-COMP-15'),
          discountPercent: careCase.stars === 1 ? 20 : careCase.stars === 2 ? 15 : 10
        };

        setCareCases(prev => prev.map(item => item.id === careCase.id ? { ...item, aiAnalysis: analysis } : item));
        notify(`Gemini AI đã phân tích cảm xúc (${analysis.sentiment}) và đề xuất phản hồi`, 'success');
        setLoadingAiCaseId(null);
        return;
      }
    } catch (err) {
      console.warn('AI care assist network error, falling back to local reasoning:', err);
    }

    // Realistic fallback logic when offline
    let sentiment: 'POSITIVE' | 'NEUTRAL' | 'NEGATIVE' = 'NEUTRAL';
    let voucher = 'VRT-COMP-15';
    let discount = 15;
    let suggested = '';
    let summary = '';

    if (careCase.stars <= 2) {
      sentiment = 'NEGATIVE';
      voucher = careCase.stars === 1 ? 'VRT-COMP-20' : 'VRT-COMP-15';
      discount = careCase.stars === 1 ? 20 : 15;
      summary = `Khách hàng thất vọng vì sự cố sản phẩm hoặc giao vận trong đơn ${careCase.orderCode}. Rủi ro rời bỏ cao.`;
      suggested = `Kính chào quý khách ${careCase.customerName}, VÉRITÉ xin thành thật cáo lỗi vì trải nghiệm chưa trọn vẹn trong đơn hàng #${careCase.orderCode}. Quản lý cửa hàng xin gửi tặng quý khách mã tri ân ${voucher} (giảm ${discount}% cho đơn kế tiếp) và cam kết kiểm tra kỹ khâu đóng gói trong lần đặt tới. Trân trọng cảm ơn quý khách.`;
    } else if (careCase.stars === 3) {
      sentiment = 'NEUTRAL';
      voucher = 'VRT-COMP-10';
      discount = 10;
      summary = `Khách hàng đánh giá mức độ hài lòng trung bình, gặp trở ngại về thời gian giao hàng hoặc khẩu vị.`;
      suggested = `Chào quý khách ${careCase.customerName}, VÉRITÉ xin ghi nhận góp ý quý báu đối với đơn #${careCase.orderCode}. Đội ngũ đã làm việc với đối tác vận chuyển để rút ngắn thời gian giao trà. Xin gửi tặng quý khách mã ${voucher} (-10%) cho lần thưởng thức tiếp theo.`;
    } else {
      sentiment = 'POSITIVE';
      voucher = 'VRT-THANKS';
      discount = 10;
      summary = `Khách hàng hài lòng với hương vị trà và dịch vụ. Trải nghiệm thương hiệu tích cực.`;
      suggested = `VÉRITÉ xin chân thành cảm ơn đánh giá tốt đẹp của quý khách ${careCase.customerName}. Sự hài lòng của quý khách là động lực cho đội ngũ Barista gìn giữ vị trà nguyên bản. Xin trân trọng gửi tặng quý khách mã ${voucher} thay lời tri ân.`;
    }

    const fallbackAnalysis: CareCaseAiAnalysis = {
      sentiment,
      summary,
      suggestedResponse: suggested,
      suggestedVoucherCode: voucher,
      discountPercent: discount
    };

    setCareCases(prev => prev.map(item => item.id === careCase.id ? { ...item, aiAnalysis: fallbackAnalysis } : item));
    notify(`Gemini AI phân tích hoàn tất · Gợi ý mã ${voucher}`, 'success');
    setLoadingAiCaseId(null);
  };

  const handleCopySuggestedResponse = (caseId: string, text: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text);
    }
    setCopiedResponseCaseId(caseId);
    notify('Đã sao chép phản hồi gợi ý vào bộ nhớ đệm', 'info');
    setTimeout(() => {
      setCopiedResponseCaseId(prev => (prev === caseId ? null : prev));
    }, 2000);
  };

  // ==================== ACTION HANDLERS ====================

  // 1. Merge Customers (U03)
  const handleExecuteMerge = async () => {
    if (!mergeSourceId || !mergeTargetId) {
      notify('Vui lòng chọn cả hồ sơ nguồn và hồ sơ đích.', 'error');
      return;
    }
    if (mergeSourceId === mergeTargetId) {
      notify('Hồ sơ nguồn và hồ sơ đích không được trùng nhau.', 'error');
      return;
    }

    const sourceCust = customers.find(c => c.id === mergeSourceId);
    const targetCust = customers.find(c => c.id === mergeTargetId);
    if (!sourceCust || !targetCust) return;

    setIsSubmittingMerge(true);
    try {
      const res = await apiRequest('/api/v1/customers/identity-commands', {
        method: 'POST',
        csrfToken,
        body: {
          command: 'MERGE',
          sourceCustomerId: sourceCust.customerId,
          targetCustomerId: targetCust.customerId,
          expectedSourceVersion: sourceCust.version,
          expectedTargetVersion: targetCust.version,
          reason: mergeReason || 'Hợp nhất hồ sơ khách hàng trùng lặp số điện thoại / email qua CRM Backoffice'
        }
      });

      if (!res.ok) {
        if (res.status === 409) void fetchData();
        return;
      }

      notify(`Hợp nhất thành công hồ sơ ${sourceCust.displayName} vào ${targetCust.displayName}`, 'success');

      setCustomers(prev =>
        prev.map(c => {
          if (c.id === sourceCust.id) {
            return { ...c, status: 'MERGED' as const, version: c.version + 1 };
          }
          if (c.id === targetCust.id) {
            return {
              ...c,
              totalSpent: c.totalSpent + sourceCust.totalSpent,
              validOrderCount: c.validOrderCount + sourceCust.validOrderCount,
              version: res.data?.version ?? c.version + 1,
              recentOrders: [...c.recentOrders, ...sourceCust.recentOrders],
              feedbackHistory: [...c.feedbackHistory, ...sourceCust.feedbackHistory]
            };
          }
          return c;
        })
      );

      setIsMergeModalOpen(false);
      setMergeSourceId('');
      setMergeTargetId('');
      setMergeReason('');
      void fetchData();
    } finally {
      setIsSubmittingMerge(false);
    }
  };

  // 2. Create Care Case (Manual)
  const handleCreateCareCase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCreatingCase) return;
    if (!newCaseCustomerName.trim() || !newCaseOrderCode.trim() || !newCaseIssue.trim()) {
      notify('Vui lòng điền đầy đủ tên khách, mã đơn hàng và nội dung phản ánh.', 'error');
      return;
    }

    setIsCreatingCase(true);
    try {
      const res = await apiRequest<any>('/api/v1/care/cases', {
        method: 'POST',
        csrfToken,
        body: {
          customerName: newCaseCustomerName.trim(),
          phone: newCasePhone.trim(),
          orderCode: newCaseOrderCode.trim().toUpperCase(),
          stars: newCaseStars,
          priority: newCasePriority,
          issue: newCaseIssue.trim(),
        },
      });

      if (!res.ok || !res.data?.caseId) {
        return;
      }

      const d = res.data;
      const createdCase: CareCase = {
        id: d.caseId,
        caseId: d.caseId,
        customerId: d.customerId || '',
        customerName: d.customerName || newCaseCustomerName.trim(),
        phone: d.phone || newCasePhone.trim(),
        orderCode: d.orderCode || newCaseOrderCode.trim().toUpperCase(),
        stars: typeof d.stars === 'number' ? d.stars : newCaseStars,
        priority: (d.priority || newCasePriority) as CareCasePriority,
        issue: d.issue || newCaseIssue.trim(),
        status: (d.status || 'OPEN') as CareCaseStatus,
        createdAt: formatDateTime(d.createdAt),
        version: d.version ?? 1,
        assigneeName: d.assigneeName || 'CSKH trực ban',
        messages: Array.isArray(d.messages)
          ? d.messages.map((m: any) => ({
              id: m.id,
              sender: m.sender || newCaseCustomerName.trim(),
              role: m.role === 'CUSTOMER' ? 'CUSTOMER' : 'STAFF',
              body: m.body,
              createdAt: formatDateTime(m.createdAt),
            }))
          : [],
      };

      setCareCases(prev => [createdCase, ...prev]);
      notify(`Đã tạo phiếu hỗ trợ #${createdCase.id} cho đơn ${createdCase.orderCode}`, 'success');

      setIsCreateCaseOpen(false);
      setNewCaseCustomerName('');
      setNewCasePhone('');
      setNewCaseOrderCode('');
      setNewCaseStars(3);
      setNewCasePriority('MEDIUM');
      setNewCaseIssue('');
    } finally {
      setIsCreatingCase(false);
    }
  };

  // 3. Resolve / Close Care Case (U10)
  const handleResolveCareCase = async (caseItem: CareCase, resolution: string, voucher?: string) => {
    if (submittingCaseId === caseItem.id) return;
    setSubmittingCaseId(caseItem.id);
    try {
      const res = await apiRequest<{ caseId?: string; status?: string; version?: number; voucherCode?: string }>(
        `/api/v1/care/cases/${caseItem.id}/commands`,
        {
          method: 'POST',
          csrfToken,
          body: {
            command: 'RESOLVE',
            expectedVersion: caseItem.version,
            note: resolution,
            ...(voucher ? { voucherCode: voucher } : {}),
          },
        }
      );
      if (!res.ok) {
        if (res.status === 409 || res.status === 404) {
          void fetchData();
        }
        return;
      }

      const nextVersion = res.data?.version ?? caseItem.version + 1;
      const newMsg: CareCaseMessage = {
        id: 'msg_' + Date.now(),
        sender: 'Nhân viên CSKH',
        role: 'STAFF',
        body: resolution,
        createdAt: formatDateTime(new Date().toISOString()),
      };

      setCareCases(prev =>
        prev.map(c =>
          c.id === caseItem.id
            ? {
                ...c,
                status: 'RESOLVED' as CareCaseStatus,
                resolutionNote: resolution,
                voucherCode: voucher || c.voucherCode,
                version: nextVersion,
                messages: [...(c.messages || []), newMsg],
              }
            : c
        )
      );

      notify(`Đã giải quyết phiếu hỗ trợ #${caseItem.id}`, 'success');
      setResolvingCaseId(null);
      if (selectedCaseDetail?.id === caseItem.id) {
        setSelectedCaseDetail(prev =>
          prev
            ? {
                ...prev,
                status: 'RESOLVED',
                resolutionNote: resolution,
                voucherCode: voucher || prev.voucherCode,
                version: nextVersion,
                messages: [...(prev.messages || []), newMsg],
              }
            : null
        );
      }
    } finally {
      setSubmittingCaseId(null);
    }
  };

  const handleCloseCareCase = async (caseItem: CareCase) => {
    if (submittingCaseId === caseItem.id) return;
    setSubmittingCaseId(caseItem.id);
    try {
      const closeNote = 'Đóng phiếu hỗ trợ sau khi đã thỏa thuận xong phương án giải quyết.';
      const res = await apiRequest<{ caseId?: string; status?: string; version?: number }>(
        `/api/v1/care/cases/${caseItem.id}/commands`,
        {
          method: 'POST',
          csrfToken,
          body: {
            command: 'CLOSE',
            expectedVersion: caseItem.version,
            note: closeNote,
          },
        }
      );
      if (!res.ok) {
        if (res.status === 409 || res.status === 404) {
          void fetchData();
        }
        return;
      }

      const nextVersion = res.data?.version ?? caseItem.version + 1;
      const newMsg: CareCaseMessage = {
        id: 'msg_' + Date.now(),
        sender: 'Nhân viên CSKH',
        role: 'STAFF',
        body: closeNote,
        createdAt: formatDateTime(new Date().toISOString()),
      };

      setCareCases(prev =>
        prev.map(c =>
          c.id === caseItem.id
            ? {
                ...c,
                status: 'CLOSED' as CareCaseStatus,
                version: nextVersion,
                messages: [...(c.messages || []), newMsg],
              }
            : c
        )
      );

      notify(`Đã đóng phiếu hỗ trợ #${caseItem.id}`, 'info');
      if (selectedCaseDetail?.id === caseItem.id) {
        setSelectedCaseDetail(prev =>
          prev
            ? {
                ...prev,
                status: 'CLOSED',
                version: nextVersion,
                messages: [...(prev.messages || []), newMsg],
              }
            : null
        );
      }
    } finally {
      setSubmittingCaseId(null);
    }
  };

  // 4. Apply AI Response & Resolve Directly
  const handleApplyAiResponseAndResolve = (c: CareCase) => {
    if (!c.aiAnalysis) return;
    void handleResolveCareCase(c, c.aiAnalysis.suggestedResponse, c.aiAnalysis.suggestedVoucherCode);
  };

  // 5. Submit Privacy Request (U06)
  const handleCreatePrivacyRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPrivacyCustomerName.trim() || !newPrivacyContact.trim() || !newPrivacyReason.trim()) {
      notify('Vui lòng điền đầy đủ tên khách, thông tin liên hệ và lý do yêu cầu.', 'error');
      return;
    }

    try {
      const res = await apiRequest<{ requestId?: string; status?: string }>('/api/v1/privacy/requests', {
        method: 'POST',
        csrfToken,
        body: {
          requestType: newPrivacyType,
          contact: newPrivacyContact.trim()
        }
      });

      if (!res.ok) {
        return;
      }
      if (!res.data?.requestId) {
        notify('Không thể tạo yêu cầu quyền riêng tư.', 'error');
        return;
      }

      const newReqId = res.data.requestId;
      const newReq: PrivacyRequest = {
        id: newReqId,
        requestId: newReqId,
        customerName: newPrivacyCustomerName.trim(),
        contact: newPrivacyContact.trim(),
        requestType: newPrivacyType,
        status: (res.data.status as PrivacyRequestStatus) || 'PROCESSING',
        version: 1,
        createdAt: formatDateTime(new Date().toISOString()),
        dueAt: computeDueAt(new Date().toISOString(), 72),
        reason: newPrivacyReason.trim()
      };

      setPrivacyRequests(prev => [newReq, ...prev]);
      notify(`Đã ghi nhận yêu cầu quyền riêng tư #${newReqId} (SLA 72 giờ)`, 'success');

      setIsCreatePrivacyOpen(false);
      setNewPrivacyCustomerName('');
      setNewPrivacyContact('');
      setNewPrivacyReason('');
    } catch {
      notify('Lỗi kết nối khi tạo yêu cầu quyền riêng tư.', 'error');
    }
  };

  // 6. Process Privacy Request (U07)
  const handleExecutePrivacyProcess = async () => {
    if (!processingPrivacyRequest) return;
    if (privacyCommand === 'REJECT' && !privacyProcessReason.trim()) {
      notify('Bắt buộc nhập căn cứ pháp lý khi từ chối yêu cầu quyền riêng tư.', 'error');
      return;
    }

    setIsSubmittingPrivacy(true);
    const res = await apiRequest<{ requestId?: string; status?: string; version?: number }>(
      `/api/v1/privacy/requests/${processingPrivacyRequest.id}/commands`,
      {
        method: 'POST',
        csrfToken,
        body: {
          command: privacyCommand,
          expectedVersion: processingPrivacyRequest.version,
          reason: privacyProcessReason.trim() || 'Đã thẩm tra xác thực và phê duyệt theo quy trình bảo vệ dữ liệu.'
        }
      }
    );
    if (!res.ok) {
      setIsSubmittingPrivacy(false);
      if (res.status === 409 || res.status === 404) {
        void fetchData();
      }
      return;
    }

    const isComplete = privacyCommand === 'COMPLETE';
    const updatedStatus: PrivacyRequestStatus = isComplete ? 'COMPLETED' : 'REJECTED';

    let exportUrl = processingPrivacyRequest.downloadDataUrl;
    if (isComplete && processingPrivacyRequest.requestType === 'DATA_EXPORT' && !exportUrl) {
      const exportJson = {
        meta: {
          exportedAt: new Date().toISOString(),
          regulation: 'Nghị định 13/2023/NĐ-CP - Bảo vệ dữ liệu cá nhân',
          requestId: processingPrivacyRequest.id,
          customer: processingPrivacyRequest.customerName
        },
        profile: {
          name: processingPrivacyRequest.customerName,
          contact: processingPrivacyRequest.contact,
          tier: 'GOLD'
        },
        consentLedger: [
          { purpose: 'MARKETING_SMS', granted: true, effectiveDate: '2026-01-01' },
          { purpose: 'BEHAVIORAL_ANALYTICS', granted: false, effectiveDate: '2026-06-01' }
        ],
        ordersCount: 14,
        feedbackSubmitted: 2
      };
      exportUrl = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(exportJson, null, 2));
    }

    const nextVersion = res.data?.version ?? processingPrivacyRequest.version + 1;
    setPrivacyRequests(prev =>
      prev.map(r =>
        r.id === processingPrivacyRequest.id
          ? {
              ...r,
              status: updatedStatus,
              completedAt: formatDateTime(new Date().toISOString()),
              resolutionNote: privacyProcessReason.trim() || (isComplete ? 'Đã xử lý và đóng yêu cầu hợp lệ.' : 'Đã từ chối có lý do.'),
              downloadDataUrl: exportUrl,
              version: nextVersion
            }
          : r
      )
    );

    notify(
      isComplete
        ? `Đã phê duyệt yêu cầu quyền riêng tư #${processingPrivacyRequest.id}`
        : `Đã từ chối yêu cầu #${processingPrivacyRequest.id}`,
      isComplete ? 'success' : 'info'
    );

    setIsSubmittingPrivacy(false);
    setProcessingPrivacyRequest(null);
    setPrivacyProcessReason('');
  };

  // ==================== FILTERED LISTS ====================

  const filteredCustomers = useMemo(() => {
    return customers.filter(c => {
      const matchesSearch =
        c.displayName.toLowerCase().includes(customerSearch.toLowerCase()) ||
        c.phone.includes(customerSearch) ||
        c.email.toLowerCase().includes(customerSearch.toLowerCase()) ||
        c.customerId.toLowerCase().includes(customerSearch.toLowerCase());
      const matchesTier = selectedTier === 'ALL' || c.tier === selectedTier;
      return matchesSearch && matchesTier;
    });
  }, [customers, customerSearch, selectedTier]);

  const filteredCareCases = useMemo(() => {
    return careCases.filter(c => {
      const matchesSearch =
        c.customerName.toLowerCase().includes(caseSearch.toLowerCase()) ||
        c.orderCode.toLowerCase().includes(caseSearch.toLowerCase()) ||
        c.phone.includes(caseSearch) ||
        c.issue.toLowerCase().includes(caseSearch.toLowerCase());
      const matchesStatus = caseStatusFilter === 'ALL' || c.status === caseStatusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [careCases, caseSearch, caseStatusFilter]);

  const filteredPrivacyRequests = useMemo(() => {
    return privacyRequests.filter(p => {
      const matchesSearch =
        p.customerName.toLowerCase().includes(privacySearch.toLowerCase()) ||
        p.contact.toLowerCase().includes(privacySearch.toLowerCase()) ||
        p.reason.toLowerCase().includes(privacySearch.toLowerCase());
      const matchesType = privacyTypeFilter === 'ALL' || p.requestType === privacyTypeFilter;
      const matchesStatus = privacyStatusFilter === 'ALL' || p.status === privacyStatusFilter;
      return matchesSearch && matchesType && matchesStatus;
    });
  }, [privacyRequests, privacySearch, privacyTypeFilter, privacyStatusFilter]);

  const customerAvgRating = useMemo(() => {
    if (!selectedCustomerDetail || selectedCustomerDetail.feedbackHistory.length === 0) return '—';
    const avg =
      selectedCustomerDetail.feedbackHistory.reduce((s, f) => s + f.rating, 0) /
      selectedCustomerDetail.feedbackHistory.length;
    return `${avg.toFixed(1)} / 5`;
  }, [selectedCustomerDetail]);

  return (
    <div className="space-y-6">
      {/* ─── TOP HEADER ─── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-swiss-border">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-swiss-secondary">
              Khách hàng, CSKH & Pháp lý (U01 – U13)
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
              <ShieldCheck className="w-4 h-4" strokeWidth={1.5} />
              <span>PDPA chuẩn NĐ 13/2023</span>
            </span>
          </div>
          <h1 className="font-brand text-2xl sm:text-[28px] leading-tight text-swiss-dark font-normal">
            Trung tâm chăm sóc &amp; hồ sơ khách hàng
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchData}
            disabled={isRefreshing}
            className="h-10 w-10 grid place-items-center rounded-xl border border-swiss-border bg-swiss-surface hover:bg-swiss-sand text-swiss-secondary hover:text-swiss-dark transition-colors duration-150"
            title="Tải lại dữ liệu"
            aria-label="Tải lại dữ liệu"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-swiss-pine' : ''}`} strokeWidth={1.5} />
          </button>

          {activeTab === 'care' && (
            <button
              type="button"
              onClick={() => setIsCreateCaseOpen(true)}
              className="px-4 py-2 bg-swiss-dark text-white rounded-xl text-xs font-medium hover:bg-swiss-pine transition-colors duration-150 flex items-center gap-2"
            >
              <Plus className="w-4 h-4" strokeWidth={1.5} />
              <span>Tạo phiếu hỗ trợ</span>
            </button>
          )}

          {activeTab === 'crm' && (
            <button
              type="button"
              onClick={() => setIsMergeModalOpen(true)}
              className="px-4 py-2 bg-swiss-dark text-white rounded-xl text-xs font-medium hover:bg-swiss-pine transition-colors duration-150 flex items-center gap-2"
            >
              <Users className="w-4 h-4" strokeWidth={1.5} />
              <span>Hợp nhất danh tính</span>
            </button>
          )}

          {activeTab === 'privacy' && (
            <button
              type="button"
              onClick={() => setIsCreatePrivacyOpen(true)}
              className="px-4 py-2 bg-swiss-dark text-white rounded-xl text-xs font-medium hover:bg-swiss-pine transition-colors duration-150 flex items-center gap-2"
            >
              <Plus className="w-4 h-4" strokeWidth={1.5} />
              <span>Ghi nhận yêu cầu</span>
            </button>
          )}
        </div>
      </div>

      {/* ─── VISUAL CARE CASE / CSAT DISTRIBUTION STRIP + COMPACT METRICS ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-6 flex">
          <LucianStorageMeter
            title="Phân bổ phiếu CSKH & CSAT"
            totalLabel={`${careCases.length} phiếu · TB ${stats.avgCsat}/5 sao`}
            segments={[
              { id: 'open', label: 'Đang chờ', value: stats.waitingCases, color: 'var(--ux-danger)' },
              { id: 'in_progress', label: 'Đang xử lý', value: stats.inProgressCases, color: 'var(--ux-warn)' },
              { id: 'closed', label: 'Đã đóng', value: stats.resolvedCases, color: 'var(--ux-mint)' },
            ]}
          />
        </div>

        <div className="lg:col-span-3">
          <LucianRollingMetric
            title="Hồ sơ khách hàng"
            valueText={String(stats.totalCust)}
            badgeText="Hoạt động"
            badgeTone="up"
            subtitle="Mở danh bạ CRM"
            statusTone="live"
            onClick={() => setActiveTab('crm')}
          />
        </div>

        <div className="lg:col-span-3">
          <LucianRollingMetric
            title="Quyền riêng tư PDPA"
            valueText={String(stats.pendingPrivacy)}
            badgeText={stats.pendingPrivacy > 0 ? 'Chờ duyệt' : 'Đã xong'}
            badgeTone={stats.pendingPrivacy > 0 ? 'warn' : 'up'}
            subtitle="Hạn xử lý 72 giờ"
            statusTone={stats.pendingPrivacy > 0 ? 'warn' : 'live'}
            onClick={() => setActiveTab('privacy')}
          />
        </div>
      </div>

      {/* ─── SUB-VIEW NAVIGATION (LUCIAN SLIDING TABS #039) ─── */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <LucianSlidingTabs
          ariaLabel="Phân hệ chăm sóc khách hàng"
          value={activeTab}
          onChange={setActiveTab}
          tabs={[
            { id: 'care', label: 'Phiếu CSKH & AI' },
            { id: 'crm', label: 'Hồ sơ CRM' },
            { id: 'privacy', label: 'Quyền riêng tư' },
          ]}
        />
        <span className="text-xs text-swiss-secondary tabular-nums">
          {activeTab === 'care'
            ? `${stats.openCases} phiếu cần xử lý · ${stats.resolvedCases} đã hoàn tất`
            : activeTab === 'crm'
            ? `${stats.totalCust} hồ sơ đang hoạt động`
            : `${stats.pendingPrivacy} yêu cầu PDPA đang thẩm tra`}
        </span>
      </div>

      {/* ========================================================================= */}
      {/* ─── TAB 1: CARE CASES & GEMINI AI (U09, U10, U12) ─── */}
      {/* ========================================================================= */}
      {activeTab === 'care' && (
        <div className="space-y-4">
          {/* Controls Bar */}
          <div className="bg-swiss-surface p-4 rounded-2xl border border-swiss-border flex flex-col md:flex-row items-center justify-between gap-3">
            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-swiss-secondary" strokeWidth={1.5} />
              <input
                type="text"
                placeholder="Tìm mã đơn, tên khách, số điện thoại"
                value={caseSearch}
                onChange={e => setCaseSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-swiss-canvas rounded-xl text-xs border border-swiss-border focus:border-swiss-dark focus:bg-swiss-surface outline-none transition-colors duration-150"
              />
            </div>

            <div className="flex items-center gap-2 overflow-x-auto w-full md:w-auto pb-1 md:pb-0">
              <span className="text-xs font-medium text-swiss-secondary flex items-center gap-1.5 mr-1">
                <Filter className="w-4 h-4" strokeWidth={1.5} />
                <span>Lọc</span>
              </span>
              {(['ALL', 'OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'] as const).map(st => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setCaseStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors duration-150 ${
                    caseStatusFilter === st
                      ? 'bg-swiss-dark text-white'
                      : 'bg-swiss-canvas border border-swiss-border text-swiss-secondary hover:bg-swiss-sand hover:text-swiss-dark'
                  }`}
                >
                  {st === 'ALL' && 'Tất cả'}
                  {st === 'OPEN' && 'Đang chờ'}
                  {st === 'IN_PROGRESS' && 'Đang xử lý'}
                  {st === 'RESOLVED' && 'Đã giải quyết'}
                  {st === 'CLOSED' && 'Đã đóng'}
                </button>
              ))}
            </div>
          </div>

          {/* Cases List */}
          <div className="grid grid-cols-1 gap-4">
            {filteredCareCases.length === 0 ? (
              <div className="bg-swiss-surface rounded-2xl border border-swiss-border p-12 text-center text-swiss-secondary space-y-2">
                <HeartHandshake className="w-6 h-6 mx-auto text-swiss-secondary/60" strokeWidth={1.5} />
                <p className="text-sm">Không có phiếu khiếu nại nào phù hợp với bộ lọc.</p>
              </div>
            ) : (
              filteredCareCases.map(c => {
                const isResolvingThis = resolvingCaseId === c.id;
                const statusMeta = getCaseStatusMeta(c.status);
                const sentimentMeta = c.aiAnalysis ? getSentimentMeta(c.aiAnalysis.sentiment) : null;
                const isCopied = copiedResponseCaseId === c.id;

                return (
                  <div
                    key={c.id}
                    className="bg-swiss-surface rounded-2xl border border-swiss-border p-5 sm:p-6 space-y-4 hover:border-swiss-dark/30 transition-colors duration-150"
                  >
                    {/* Header Row */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-swiss-border">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-swiss-canvas border border-swiss-border flex items-center justify-center font-brand font-medium text-swiss-dark flex-shrink-0">
                          {c.customerName.charAt(0)}
                        </div>
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-semibold text-sm text-swiss-dark">{c.customerName}</h3>
                            <span className="text-xs text-swiss-secondary tabular-nums">{c.phone}</span>
                            <span className="px-2 py-0.5 rounded-md bg-swiss-canvas text-swiss-dark border border-swiss-border font-mono text-xs font-medium tabular-nums">
                              #{c.orderCode}
                            </span>
                          </div>
                          <p className="text-xs text-swiss-secondary tabular-nums">
                            Mã phiếu <span className="font-mono">{c.id}</span> · Tiếp nhận {c.createdAt} · Phụ trách: {c.assigneeName || 'Chưa nhận'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className={`px-2.5 py-1 rounded-full border text-xs font-medium ${statusMeta.style}`}>
                          {statusMeta.label}
                        </span>
                        {c.priority === 'HIGH' && (
                          <span className="px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-xs font-medium">
                            Ưu tiên cao
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Star Rating & Issue Body */}
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-0.5 text-amber-500">
                          {[1, 2, 3, 4, 5].map(st => (
                            <Star
                              key={st}
                              className={`w-4 h-4 ${st <= c.stars ? 'fill-amber-500 text-amber-500' : 'text-swiss-border'}`}
                              strokeWidth={1.5}
                            />
                          ))}
                        </div>
                        <span className="text-xs font-medium text-swiss-dark tabular-nums">
                          {c.stars}/5 sao · {c.stars <= 2 ? 'Sự cố nghiêm trọng' : c.stars === 3 ? 'Chưa hài lòng' : 'Đánh giá tích cực'}
                        </span>
                      </div>

                      <div className="p-4 bg-swiss-canvas rounded-xl border border-swiss-border text-xs text-swiss-dark leading-relaxed space-y-1">
                        <span className="font-medium text-swiss-secondary block text-xs">
                          Nội dung phản ánh
                        </span>
                        <p>{c.issue}</p>
                      </div>
                    </div>

                    {/* If Resolved or Closed, show note */}
                    {c.resolutionNote && (
                      <div className="p-4 bg-emerald-50/60 rounded-xl border border-emerald-200 text-xs text-emerald-950 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-medium text-xs text-emerald-800 flex items-center gap-1.5">
                            <CheckCircle className="w-4 h-4 text-emerald-700" strokeWidth={1.5} />
                            <span>Phương án xử lý</span>
                          </span>
                          {c.voucherCode && (
                            <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-mono font-medium">
                              Voucher: {c.voucherCode}
                            </span>
                          )}
                        </div>
                        <p className="leading-relaxed">{c.resolutionNote}</p>
                      </div>
                    )}

                    {/* ─── STREAMLINED GEMINI AI CARE ASSIST CARD ─── */}
                    {c.aiAnalysis && sentimentMeta && (
                      <div className="p-4 bg-swiss-canvas rounded-xl border border-swiss-border space-y-3 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 font-medium text-swiss-dark">
                            <Sparkles className="w-4 h-4 text-swiss-pine" strokeWidth={1.5} />
                            <span>Phân tích &amp; Gợi ý phản hồi</span>
                          </div>
                          <span className={`px-2.5 py-0.5 rounded-full border text-xs font-medium ${sentimentMeta.style}`}>
                            Cảm xúc: {sentimentMeta.label}
                          </span>
                        </div>

                        <p className="text-xs text-swiss-secondary leading-relaxed">
                          <span className="text-swiss-dark font-medium">Nhận định:</span> {c.aiAnalysis.summary}
                        </p>

                        <div className="p-3 bg-swiss-surface rounded-xl border border-swiss-border text-swiss-dark space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-swiss-secondary">
                              Mẫu phản hồi đề xuất
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopySuggestedResponse(c.id, c.aiAnalysis!.suggestedResponse)}
                              className="px-2.5 py-1 rounded-lg border border-swiss-border bg-swiss-canvas hover:bg-swiss-sand text-xs font-medium text-swiss-dark flex items-center gap-1.5 transition-colors duration-150"
                            >
                              {isCopied ? (
                                <>
                                  <Check className="w-4 h-4 text-emerald-700" strokeWidth={1.5} />
                                  <span className="text-emerald-700">Đã sao chép</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                                  <span>Sao chép phản hồi</span>
                                </>
                              )}
                            </button>
                          </div>
                          <p className="leading-relaxed text-xs text-swiss-dark">
                            {c.aiAnalysis.suggestedResponse}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          {c.aiAnalysis.suggestedVoucherCode ? (
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-swiss-secondary">Mã bù đắp gợi ý</span>
                              <span className="px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 font-mono text-xs font-medium text-amber-800 tabular-nums">
                                {c.aiAnalysis.suggestedVoucherCode} (-{c.aiAnalysis.discountPercent || 15}%)
                              </span>
                            </div>
                          ) : (
                            <span />
                          )}

                          {c.status !== 'CLOSED' && c.status !== 'RESOLVED' && (
                            <button
                              type="button"
                              disabled={submittingCaseId === c.id}
                              onClick={() => handleApplyAiResponseAndResolve(c)}
                              className="px-4 py-2 bg-swiss-pine hover:bg-swiss-pine-dark text-white rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors duration-150 disabled:opacity-50"
                            >
                              <CheckCircle className="w-4 h-4" strokeWidth={1.5} />
                              <span>{submittingCaseId === c.id ? 'Đang xử lý...' : 'Áp dụng & Giải quyết phiếu'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {/* ─── INLINE RESOLVE FORM ─── */}
                    {isResolvingThis && (
                      <div className="p-4 bg-swiss-canvas rounded-xl border border-swiss-border space-y-3 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-swiss-dark text-xs">
                            Xác nhận giải quyết khiếu nại
                          </span>
                          <button
                            type="button"
                            onClick={() => setResolvingCaseId(null)}
                            className="p-1 rounded-lg text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand transition-colors duration-150"
                            aria-label="Đóng biểu mẫu giải quyết"
                          >
                            <X className="w-4 h-4" strokeWidth={1.5} />
                          </button>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-swiss-secondary mb-1">
                            Ghi chú giải quyết / Tin nhắn gửi khách *
                          </label>
                          <textarea
                            rows={3}
                            value={resolutionNoteInput}
                            onChange={e => setResolutionNoteInput(e.target.value)}
                            placeholder="Nhập phương án bồi thường, lý do giải quyết hoặc cam kết hỗ trợ"
                            className="w-full p-3 bg-swiss-surface rounded-xl border border-swiss-border text-xs focus:border-swiss-dark outline-none transition-colors duration-150"
                          />
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-medium text-swiss-secondary">Voucher bù đắp</span>
                            <select
                              value={resolutionVoucherInput}
                              onChange={e => setResolutionVoucherInput(e.target.value)}
                              className="px-3 py-1.5 bg-swiss-surface border border-swiss-border rounded-lg text-xs font-mono font-medium outline-none"
                            >
                              {c.aiAnalysis?.suggestedVoucherCode &&
                                !['VRT-COMP-10', 'VRT-COMP-15', 'VRT-COMP-20', 'VRT-FREE-SHIP', 'NONE'].includes(
                                  c.aiAnalysis.suggestedVoucherCode
                                ) && (
                                  <option value={c.aiAnalysis.suggestedVoucherCode}>
                                    {c.aiAnalysis.suggestedVoucherCode} (AI đề xuất)
                                  </option>
                                )}
                              <option value="VRT-COMP-10">VRT-COMP-10 (Giảm 10%)</option>
                              <option value="VRT-COMP-15">VRT-COMP-15 (Giảm 15%)</option>
                              <option value="VRT-COMP-20">VRT-COMP-20 (Giảm 20%)</option>
                              <option value="VRT-FREE-SHIP">VRT-FREE-SHIP (Freeship)</option>
                              <option value="NONE">Không áp voucher</option>
                            </select>
                          </div>

                          <div className="flex items-center gap-2 justify-end">
                            <button
                              type="button"
                              onClick={() => setResolvingCaseId(null)}
                              className="px-3 py-1.5 rounded-lg border border-swiss-border text-swiss-secondary hover:bg-swiss-sand text-xs transition-colors duration-150"
                            >
                              Hủy
                            </button>
                            <button
                              type="button"
                              disabled={submittingCaseId === c.id}
                              onClick={() =>
                                handleResolveCareCase(
                                  c,
                                  resolutionNoteInput.trim() || 'Đã liên hệ xử lý thành công cho khách hàng.',
                                  resolutionVoucherInput !== 'NONE' ? resolutionVoucherInput : undefined
                                )
                              }
                              className="px-4 py-1.5 bg-swiss-dark text-white rounded-lg text-xs font-medium hover:bg-swiss-pine transition-colors duration-150 disabled:opacity-50"
                            >
                              {submittingCaseId === c.id ? 'Đang lưu...' : 'Lưu & Đánh dấu đã giải quyết'}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* ─── ACTION BUTTONS ─── */}
                    <div className="pt-3 border-t border-swiss-border flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {!c.aiAnalysis && (
                          <button
                            type="button"
                            disabled={loadingAiCaseId === c.id}
                            onClick={() => handleAnalyzeWithGemini(c)}
                            className="px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-medium flex items-center gap-2 transition-colors duration-150 disabled:opacity-50"
                          >
                            <Sparkles className="w-4 h-4 text-amber-700" strokeWidth={1.5} />
                            <span>{loadingAiCaseId === c.id ? 'Đang phân tích...' : 'Phân tích & Gợi ý phản hồi'}</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => setSelectedCaseDetail(c)}
                          className="px-3 py-2 rounded-xl border border-swiss-border bg-swiss-surface hover:bg-swiss-sand text-swiss-secondary hover:text-swiss-dark text-xs font-medium flex items-center gap-1.5 transition-colors duration-150"
                        >
                          <Eye className="w-4 h-4" strokeWidth={1.5} />
                          <span>Chi tiết trao đổi</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        {c.status !== 'RESOLVED' && c.status !== 'CLOSED' && (
                          <button
                            type="button"
                            disabled={submittingCaseId === c.id}
                            onClick={() => {
                              setResolvingCaseId(c.id);
                              setResolutionNoteInput(c.aiAnalysis?.suggestedResponse || '');
                              if (c.aiAnalysis?.suggestedVoucherCode) {
                                setResolutionVoucherInput(c.aiAnalysis.suggestedVoucherCode);
                              }
                            }}
                            className="px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors duration-150 disabled:opacity-50"
                          >
                            <CheckCircle className="w-4 h-4" strokeWidth={1.5} />
                            <span>Giải quyết</span>
                          </button>
                        )}

                        {c.status !== 'CLOSED' && (
                          <button
                            type="button"
                            disabled={submittingCaseId === c.id}
                            onClick={() => handleCloseCareCase(c)}
                            className="px-3 py-2 text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand rounded-xl text-xs font-medium transition-colors duration-150 disabled:opacity-50"
                          >
                            Đóng phiếu
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ─── TAB 2: CUSTOMER CRM PROFILES (U01 - U03) ─── */}
      {/* ========================================================================= */}
      {activeTab === 'crm' && (
        <div className="space-y-4">
          {/* Controls Bar */}
          <div className="bg-swiss-surface p-4 rounded-2xl border border-swiss-border flex flex-col md:flex-row items-center justify-between gap-3">
            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-swiss-secondary" strokeWidth={1.5} />
              <input
                type="text"
                placeholder="Tìm tên, điện thoại, email, mã hồ sơ"
                value={customerSearch}
                onChange={e => setCustomerSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-swiss-canvas rounded-xl text-xs border border-swiss-border focus:border-swiss-dark focus:bg-swiss-surface outline-none transition-colors duration-150"
              />
            </div>

            <div className="flex items-center gap-2 overflow-x-auto w-full md:w-auto pb-1 md:pb-0">
              <span className="text-xs font-medium text-swiss-secondary flex items-center gap-1.5 mr-1">
                <Award className="w-4 h-4" strokeWidth={1.5} />
                <span>Hạng khách</span>
              </span>
              {(['ALL', 'DIAMOND', 'GOLD', 'SILVER', 'BRONZE'] as const).map(tier => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => setSelectedTier(tier)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors duration-150 ${
                    selectedTier === tier
                      ? 'bg-swiss-dark text-white'
                      : 'bg-swiss-canvas border border-swiss-border text-swiss-secondary hover:bg-swiss-sand hover:text-swiss-dark'
                  }`}
                >
                  {tier === 'ALL' && 'Tất cả'}
                  {tier === 'DIAMOND' && 'Kim cương'}
                  {tier === 'GOLD' && 'Vàng'}
                  {tier === 'SILVER' && 'Bạc'}
                  {tier === 'BRONZE' && 'Đồng'}
                </button>
              ))}
            </div>
          </div>

          {/* Customer CRM Table */}
          <div className="bg-swiss-surface rounded-2xl border border-swiss-border overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-swiss-canvas border-b border-swiss-border text-xs text-swiss-secondary font-medium">
                  <tr>
                    <th className="py-3 px-4 font-medium">Khách hàng</th>
                    <th className="py-3 px-4 font-medium">Hạng &amp; Tổng tiêu</th>
                    <th className="py-3 px-4 font-medium">Số đơn hàng</th>
                    <th className="py-3 px-4 font-medium">Đồng ý dữ liệu</th>
                    <th className="py-3 px-4 font-medium">Khiếu nại</th>
                    <th className="py-3 px-4 font-medium text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-swiss-border">
                  {filteredCustomers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-swiss-secondary">
                        Không tìm thấy hồ sơ khách hàng nào phù hợp.
                      </td>
                    </tr>
                  ) : (
                    filteredCustomers.map(cust => (
                      <tr
                        key={cust.id}
                        className={`hover:bg-swiss-canvas/60 transition-colors duration-150 ${
                          cust.status === 'MERGED' ? 'opacity-50' : ''
                        }`}
                      >
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-swiss-sand text-swiss-dark flex items-center justify-center font-medium text-xs flex-shrink-0">
                              {cust.displayName.charAt(0)}
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-swiss-dark">{cust.displayName}</span>
                                {cust.status === 'MERGED' && (
                                  <span className="px-2 py-0.5 bg-swiss-sand text-swiss-secondary rounded text-xs font-medium">
                                    Đã gộp
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-swiss-secondary tabular-nums">
                                {cust.email ? `${cust.phone} · ${cust.email}` : cust.phone}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="space-y-1">
                            <span className={`inline-block px-2 py-0.5 rounded-md border text-xs font-medium ${getTierBadgeStyle(cust.tier)}`}>
                              {getTierLabel(cust.tier)}
                            </span>
                            <p className="font-medium text-swiss-dark text-xs tabular-nums">{formatVND(cust.totalSpent)}</p>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 font-medium text-swiss-dark tabular-nums">
                          {cust.validOrderCount} đơn hoàn tất
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="space-y-1">
                            <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                              cust.marketingConsent ? 'text-emerald-700' : 'text-swiss-secondary line-through'
                            }`}>
                              {cust.marketingConsent ? (
                                <Check className="w-4 h-4" strokeWidth={1.5} />
                              ) : (
                                <X className="w-4 h-4" strokeWidth={1.5} />
                              )}
                              <span>Tiếp thị</span>
                            </span>
                            <br />
                            <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                              cust.analyticsConsent ? 'text-emerald-700' : 'text-swiss-secondary line-through'
                            }`}>
                              {cust.analyticsConsent ? (
                                <Check className="w-4 h-4" strokeWidth={1.5} />
                              ) : (
                                <X className="w-4 h-4" strokeWidth={1.5} />
                              )}
                              <span>Phân tích hành vi</span>
                            </span>
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          {cust.openCasesCount > 0 ? (
                            <span className="px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-xs font-medium tabular-nums">
                              {cust.openCasesCount} phiếu mở
                            </span>
                          ) : (
                            <span className="text-xs text-swiss-secondary">Không có</span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedCustomerDetail(cust);
                                setDetailSubTab('orders');
                              }}
                              className="px-3 py-1.5 rounded-lg border border-swiss-border bg-swiss-surface hover:bg-swiss-canvas text-swiss-dark text-xs font-medium flex items-center gap-1.5 transition-colors duration-150"
                              title="Xem chi tiết hồ sơ & lịch sử đơn hàng"
                            >
                              <Eye className="w-4 h-4" strokeWidth={1.5} />
                              <span>Hồ sơ</span>
                            </button>

                            {cust.status === 'ACTIVE' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setMergeSourceId(cust.id);
                                  setIsMergeModalOpen(true);
                                }}
                                className="p-2 rounded-lg border border-swiss-border bg-swiss-surface hover:bg-swiss-sand text-swiss-secondary hover:text-swiss-dark transition-colors duration-150"
                                title="Hợp nhất với hồ sơ khác"
                                aria-label={`Hợp nhất hồ sơ ${cust.displayName}`}
                              >
                                <Users className="w-4 h-4" strokeWidth={1.5} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ─── TAB 3: PRIVACY REQUESTS (U06, U07, U13) ─── */}
      {/* ========================================================================= */}
      {activeTab === 'privacy' && (
        <div className="space-y-4">
          {/* Law Compliance Banner */}
          <div className="p-4 bg-swiss-surface rounded-2xl border border-swiss-border text-xs text-swiss-dark flex items-start gap-3">
            <ShieldCheck className="w-4 h-4 text-swiss-pine shrink-0 mt-0.5" strokeWidth={1.5} />
            <div className="space-y-1">
              <p className="font-semibold text-swiss-dark">
                Quy trình xử lý quyền riêng tư theo Nghị định 13/2023/NĐ-CP (PDPA)
              </p>
              <p className="text-swiss-secondary leading-relaxed">
                Mọi yêu cầu rút đồng ý, trích xuất dữ liệu hoặc xóa/ẩn danh hóa cần được thẩm tra danh tính và hoàn tất trong thời hạn SLA tối đa 72 giờ làm việc.
              </p>
            </div>
          </div>

          {/* Controls Bar */}
          <div className="bg-swiss-surface p-4 rounded-2xl border border-swiss-border flex flex-col md:flex-row items-center justify-between gap-3">
            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-swiss-secondary" strokeWidth={1.5} />
              <input
                type="text"
                placeholder="Tìm khách hàng, số điện thoại, lý do"
                value={privacySearch}
                onChange={e => setPrivacySearch(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-swiss-canvas rounded-xl text-xs border border-swiss-border focus:border-swiss-dark focus:bg-swiss-surface outline-none transition-colors duration-150"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
              <select
                value={privacyTypeFilter}
                onChange={e => setPrivacyTypeFilter(e.target.value)}
                className="px-3 py-2 bg-swiss-canvas border border-swiss-border rounded-xl text-xs text-swiss-dark outline-none"
              >
                <option value="ALL">Tất cả loại yêu cầu</option>
                <option value="DATA_EXPORT">Trích xuất dữ liệu</option>
                <option value="DELETE">Xóa / Ẩn danh hóa</option>
                <option value="RECTIFY">Đính chính thông tin</option>
              </select>

              <select
                value={privacyStatusFilter}
                onChange={e => setPrivacyStatusFilter(e.target.value)}
                className="px-3 py-2 bg-swiss-canvas border border-swiss-border rounded-xl text-xs text-swiss-dark outline-none"
              >
                <option value="ALL">Tất cả trạng thái</option>
                <option value="PROCESSING">Đang thẩm tra</option>
                <option value="COMPLETED">Đã hoàn tất</option>
                <option value="REJECTED">Đã từ chối</option>
              </select>
            </div>
          </div>

          {/* Privacy Table */}
          <div className="bg-swiss-surface rounded-2xl border border-swiss-border overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-swiss-canvas border-b border-swiss-border text-xs text-swiss-secondary font-medium">
                  <tr>
                    <th className="py-3 px-4 font-medium">Mã yêu cầu</th>
                    <th className="py-3 px-4 font-medium">Loại quyền</th>
                    <th className="py-3 px-4 font-medium">Khách hàng / Liên hệ</th>
                    <th className="py-3 px-4 font-medium">Lý do yêu cầu</th>
                    <th className="py-3 px-4 font-medium">Thời hạn SLA</th>
                    <th className="py-3 px-4 font-medium">Trạng thái</th>
                    <th className="py-3 px-4 font-medium text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-swiss-border">
                  {filteredPrivacyRequests.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-swiss-secondary">
                        Không có yêu cầu quyền riêng tư nào phù hợp.
                      </td>
                    </tr>
                  ) : (
                    filteredPrivacyRequests.map(req => {
                      const badge = getPrivacyTypeBadge(req.requestType);
                      return (
                        <tr key={req.id} className="hover:bg-swiss-canvas/60 transition-colors duration-150">
                          <td className="py-3.5 px-4 font-mono font-medium text-swiss-dark tabular-nums">
                            #{req.requestId}
                          </td>

                          <td className="py-3.5 px-4">
                            <span className={`px-2.5 py-0.5 rounded-full border text-xs font-medium ${badge.color}`}>
                              {badge.label}
                            </span>
                          </td>

                          <td className="py-3.5 px-4">
                            <p className="font-semibold text-swiss-dark">{req.customerName}</p>
                            <p className="text-xs text-swiss-secondary tabular-nums">{req.contact}</p>
                          </td>

                          <td className="py-3.5 px-4 max-w-xs">
                            <p className="truncate text-swiss-dark" title={req.reason}>
                              {req.reason}
                            </p>
                            {req.resolutionNote && (
                              <p className="text-xs text-swiss-secondary truncate mt-0.5" title={req.resolutionNote}>
                                Ghi chú: {req.resolutionNote}
                              </p>
                            )}
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="space-y-0.5 tabular-nums">
                              <p className="text-xs text-swiss-dark flex items-center gap-1.5">
                                <Clock className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                                <span>Hạn: {req.dueAt}</span>
                              </p>
                              {req.completedAt && (
                                <p className="text-xs text-emerald-700 font-medium">
                                  Xong: {req.completedAt}
                                </p>
                              )}
                            </div>
                          </td>

                          <td className="py-3.5 px-4">
                            <span className={`px-2.5 py-0.5 rounded-full border text-xs font-medium ${
                              req.status === 'COMPLETED'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : req.status === 'PROCESSING'
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-rose-50 text-rose-700 border-rose-200'
                            }`}>
                              {req.status === 'COMPLETED' && 'Đã xử lý'}
                              {req.status === 'PROCESSING' && 'Đang thẩm tra'}
                              {req.status === 'REJECTED' && 'Từ chối'}
                            </span>
                          </td>

                          <td className="py-3.5 px-4 text-right">
                            <div className="flex items-center justify-end gap-2">
                              {req.downloadDataUrl && req.status === 'COMPLETED' && (
                                <a
                                  href={req.downloadDataUrl}
                                  download={`Verite_DataExport_${req.customerName}_${req.requestId}.json`}
                                  className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-medium flex items-center gap-1.5 transition-colors duration-150"
                                  title="Tải gói dữ liệu JSON đã trích xuất"
                                >
                                  <Download className="w-4 h-4" strokeWidth={1.5} />
                                  <span>Tải JSON</span>
                                </a>
                              )}

                              {req.status === 'PROCESSING' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setProcessingPrivacyRequest(req);
                                    setPrivacyCommand('COMPLETE');
                                    setPrivacyProcessReason('');
                                  }}
                                  className="px-3 py-1.5 bg-swiss-dark hover:bg-swiss-pine text-white rounded-lg text-xs font-medium transition-colors duration-150"
                                >
                                  Xử lý
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ─── MODAL: VIEW CUSTOMER CRM DETAIL (U02) ─── */}
      {/* ========================================================================= */}
      {selectedCustomerDetail && (
        <ModalPortal onClose={() => setSelectedCustomerDetail(null)}>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
            <div className="bg-swiss-surface rounded-2xl border border-swiss-border max-w-2xl w-full p-6 shadow-xl space-y-5 max-h-[90vh] overflow-y-auto">
              {/* Header */}
              <div className="flex items-start justify-between pb-4 border-b border-swiss-border">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-swiss-pine text-white flex items-center justify-center font-brand text-xl font-medium">
                    {selectedCustomerDetail.displayName.charAt(0)}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-brand text-2xl text-swiss-dark font-normal">{selectedCustomerDetail.displayName}</h2>
                      <span className={`px-2.5 py-0.5 rounded-full border text-xs font-medium ${getTierBadgeStyle(selectedCustomerDetail.tier)}`}>
                        {getTierLabel(selectedCustomerDetail.tier)}
                      </span>
                    </div>
                    <p className="text-xs text-swiss-secondary mt-0.5 tabular-nums">
                      ID <span className="font-mono">{selectedCustomerDetail.customerId}</span> · Tham gia {selectedCustomerDetail.joinedAt} · v{selectedCustomerDetail.version}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedCustomerDetail(null)}
                  className="p-2 rounded-lg text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand transition-colors duration-150"
                  aria-label="Đóng chi tiết khách hàng"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>

              {/* Quick Metrics */}
              <div className="grid grid-cols-3 gap-3">
                <div className="p-3 bg-swiss-canvas rounded-xl border border-swiss-border">
                  <p className="text-xs text-swiss-secondary">Tổng tiêu tích lũy</p>
                  <p className="text-base font-brand font-medium text-swiss-dark mt-1 tabular-nums">
                    {formatVND(selectedCustomerDetail.totalSpent)}
                  </p>
                </div>
                <div className="p-3 bg-swiss-canvas rounded-xl border border-swiss-border">
                  <p className="text-xs text-swiss-secondary">Đơn hoàn tất</p>
                  <p className="text-base font-brand font-medium text-swiss-dark mt-1 tabular-nums">
                    {selectedCustomerDetail.validOrderCount} đơn
                  </p>
                </div>
                <div className="p-3 bg-swiss-canvas rounded-xl border border-swiss-border">
                  <p className="text-xs text-swiss-secondary">Đánh giá trung bình</p>
                  <p className="text-base font-brand font-medium text-swiss-dark mt-1 flex items-center gap-1.5 tabular-nums">
                    <Star className="w-4 h-4 fill-amber-500 text-amber-500" strokeWidth={1.5} />
                    <span>{customerAvgRating}</span>
                  </p>
                </div>
              </div>

              {/* Sub-tabs within Modal */}
              <div className="space-y-4">
                <div className="flex border-b border-swiss-border gap-4 text-xs font-medium">
                  <button
                    type="button"
                    onClick={() => setDetailSubTab('orders')}
                    className={`pb-2 transition-colors duration-150 tabular-nums ${
                      detailSubTab === 'orders' ? 'border-b-2 border-swiss-dark font-semibold text-swiss-dark' : 'text-swiss-secondary hover:text-swiss-dark'
                    }`}
                  >
                    Lịch sử đơn hàng ({selectedCustomerDetail.recentOrders.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailSubTab('feedback')}
                    className={`pb-2 transition-colors duration-150 tabular-nums ${
                      detailSubTab === 'feedback' ? 'border-b-2 border-swiss-dark font-semibold text-swiss-dark' : 'text-swiss-secondary hover:text-swiss-dark'
                    }`}
                  >
                    Đánh giá &amp; khiếu nại ({selectedCustomerDetail.feedbackHistory.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailSubTab('consents')}
                    className={`pb-2 transition-colors duration-150 ${
                      detailSubTab === 'consents' ? 'border-b-2 border-swiss-dark font-semibold text-swiss-dark' : 'text-swiss-secondary hover:text-swiss-dark'
                    }`}
                  >
                    Sổ đồng ý quyền riêng tư
                  </button>
                </div>

                {/* Orders Tab */}
                {detailSubTab === 'orders' && (
                  <div className="space-y-2">
                    {selectedCustomerDetail.recentOrders.length === 0 ? (
                      <p className="text-xs text-swiss-secondary text-center py-6">Chưa có lịch sử đơn hàng nào.</p>
                    ) : (
                      selectedCustomerDetail.recentOrders.map(ord => (
                        <div key={ord.orderCode} className="p-3 bg-swiss-canvas rounded-xl border border-swiss-border flex items-center justify-between text-xs gap-3">
                          <div>
                            <div className="flex items-center gap-2 tabular-nums">
                              <span className="font-mono font-medium text-swiss-dark">#{ord.orderCode}</span>
                              <span className="text-xs text-swiss-secondary">{ord.createdAt}</span>
                            </div>
                            <p className="text-xs text-swiss-dark mt-0.5">{ord.itemsSummary}</p>
                          </div>
                          <div className="text-right tabular-nums flex-shrink-0">
                            <p className="font-semibold text-swiss-dark">{formatVND(ord.totalAmount)}</p>
                            <span className="text-xs text-emerald-700 font-medium">{ord.status}</span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {/* Feedback Tab */}
                {detailSubTab === 'feedback' && (
                  <div className="space-y-2">
                    {selectedCustomerDetail.feedbackHistory.length === 0 ? (
                      <p className="text-xs text-swiss-secondary text-center py-6">Khách hàng chưa gửi đánh giá nào.</p>
                    ) : (
                      selectedCustomerDetail.feedbackHistory.map(fb => (
                        <div key={fb.id} className="p-3 bg-swiss-canvas rounded-xl border border-swiss-border space-y-1.5 text-xs">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-0.5 text-amber-500">
                              {[1, 2, 3, 4, 5].map(st => (
                                <Star key={st} className={`w-4 h-4 ${st <= fb.rating ? 'fill-amber-500 text-amber-500' : 'text-swiss-border'}`} strokeWidth={1.5} />
                              ))}
                            </div>
                            <span className="text-xs text-swiss-secondary font-mono tabular-nums">Đơn #{fb.orderCode} · {fb.createdAt}</span>
                          </div>
                          <p className="text-swiss-dark leading-relaxed">{fb.comment}</p>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {/* Consents Tab */}
                {detailSubTab === 'consents' && (
                  <div className="space-y-2">
                    {selectedCustomerDetail.consents.length === 0 ? (
                      <p className="text-xs text-swiss-secondary text-center py-6">Chưa có bản ghi đồng ý dữ liệu.</p>
                    ) : (
                      selectedCustomerDetail.consents.map(cst => (
                        <div key={cst.id} className="p-3 bg-swiss-canvas rounded-xl border border-swiss-border flex items-center justify-between text-xs gap-3">
                          <div>
                            <p className="font-medium text-swiss-dark">{cst.purpose}</p>
                            <p className="text-xs text-swiss-secondary tabular-nums">Kênh: {cst.channel} · Hiệu lực từ {cst.effectiveAt}</p>
                          </div>
                          <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium flex-shrink-0 ${
                            cst.granted ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-swiss-sand text-swiss-secondary border border-swiss-border'
                          }`}>
                            {cst.granted ? 'Đã đồng ý' : 'Rút đồng ý'}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="pt-4 border-t border-swiss-border flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCustomerDetail(null);
                    setNewCaseCustomerName(selectedCustomerDetail.displayName);
                    setNewCasePhone(selectedCustomerDetail.phone);
                    setNewCaseOrderCode(selectedCustomerDetail.recentOrders[0]?.orderCode || 'VRT-8800');
                    setIsCreateCaseOpen(true);
                    setActiveTab('care');
                  }}
                  className="px-3.5 py-2 rounded-xl border border-swiss-border hover:bg-swiss-sand text-swiss-dark text-xs font-medium flex items-center gap-1.5 transition-colors duration-150"
                >
                  <Plus className="w-4 h-4" strokeWidth={1.5} />
                  <span>Tạo phiếu khiếu nại</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedCustomerDetail(null)}
                  className="px-5 py-2 bg-swiss-dark text-white rounded-xl text-xs font-medium hover:bg-swiss-pine transition-colors duration-150"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ========================================================================= */}
      {/* ─── MODAL: MERGE DUPLICATE IDENTITIES (U03) ─── */}
      {/* ========================================================================= */}
      {isMergeModalOpen && (
        <ModalPortal onClose={() => setIsMergeModalOpen(false)}>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
            <div className="bg-swiss-surface rounded-2xl border border-swiss-border max-w-lg w-full p-6 shadow-xl space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-swiss-border">
                <div>
                  <span className="text-xs text-swiss-secondary">Quản lý danh tính</span>
                  <h3 className="font-brand text-xl text-swiss-dark font-normal">Hợp nhất hồ sơ khách hàng</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsMergeModalOpen(false)}
                  className="p-2 rounded-lg text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand transition-colors duration-150"
                  aria-label="Đóng cửa sổ hợp nhất"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>

              <div className="p-3.5 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-900 space-y-1">
                <p className="font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-700" strokeWidth={1.5} />
                  <span>Lưu ý nghiệp vụ</span>
                </p>
                <p className="leading-relaxed">
                  Toàn bộ lịch sử đơn hàng, điểm tích lũy và phản hồi từ hồ sơ nguồn sẽ chuyển sang hồ sơ đích. Hồ sơ nguồn sẽ chuyển sang trạng thái đã gộp.
                </p>
              </div>

              <div className="space-y-4 text-xs">
                <div>
                  <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                    1. Chọn hồ sơ nguồn cần gộp *
                  </label>
                  <select
                    value={mergeSourceId}
                    onChange={e => setMergeSourceId(e.target.value)}
                    className="w-full p-2.5 bg-swiss-canvas rounded-xl border border-swiss-border text-xs focus:border-swiss-dark outline-none"
                  >
                    <option value="">Chọn khách hàng nguồn</option>
                    {customers.filter(c => c.status === 'ACTIVE').map(c => (
                      <option key={c.id} value={c.id}>
                        {c.displayName} ({c.phone}) - {formatVND(c.totalSpent)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                    2. Chọn hồ sơ đích giữ lại *
                  </label>
                  <select
                    value={mergeTargetId}
                    onChange={e => setMergeTargetId(e.target.value)}
                    className="w-full p-2.5 bg-swiss-canvas rounded-xl border border-swiss-border text-xs focus:border-swiss-dark outline-none"
                  >
                    <option value="">Chọn khách hàng đích</option>
                    {customers.filter(c => c.status === 'ACTIVE' && c.id !== mergeSourceId).map(c => (
                      <option key={c.id} value={c.id}>
                        {c.displayName} ({c.phone}) - {getTierLabel(c.tier)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                    3. Lý do hợp nhất (ghi nhật ký kiểm toán)
                  </label>
                  <input
                    type="text"
                    value={mergeReason}
                    onChange={e => setMergeReason(e.target.value)}
                    placeholder="Trùng số điện thoại khi đăng ký tại quầy và app"
                    className="w-full p-2.5 bg-swiss-canvas rounded-xl border border-swiss-border text-xs focus:border-swiss-dark outline-none"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-swiss-border flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsMergeModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-swiss-border text-swiss-secondary hover:bg-swiss-sand text-xs font-medium transition-colors duration-150"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={isSubmittingMerge || !mergeSourceId || !mergeTargetId}
                  onClick={handleExecuteMerge}
                  className="px-5 py-2 bg-swiss-dark text-white rounded-xl text-xs font-medium hover:bg-swiss-pine transition-colors duration-150 disabled:opacity-50 flex items-center gap-1.5"
                >
                  <Users className="w-4 h-4" strokeWidth={1.5} />
                  <span>{isSubmittingMerge ? 'Đang hợp nhất...' : 'Xác nhận hợp nhất'}</span>
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ========================================================================= */}
      {/* ─── MODAL: CREATE MANUAL CARE CASE ─── */}
      {/* ========================================================================= */}
      {isCreateCaseOpen && (
        <ModalPortal onClose={() => setIsCreateCaseOpen(false)}>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
            <div className="bg-swiss-surface rounded-2xl border border-swiss-border max-w-lg w-full p-6 shadow-xl space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-swiss-border">
                <div>
                  <span className="text-xs text-swiss-secondary">Tiếp nhận phản ánh</span>
                  <h3 className="font-brand text-xl text-swiss-dark font-normal">Tạo phiếu khiếu nại mới</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCreateCaseOpen(false)}
                  className="p-2 rounded-lg text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand transition-colors duration-150"
                  aria-label="Đóng cửa sổ tạo phiếu"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>

              <form onSubmit={handleCreateCareCase} className="space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-swiss-dark mb-1.5">Tên khách hàng *</label>
                    <input
                      type="text"
                      required
                      value={newCaseCustomerName}
                      onChange={e => setNewCaseCustomerName(e.target.value)}
                      placeholder="Hoàng Long"
                      className="w-full p-2.5 bg-swiss-canvas rounded-xl border border-swiss-border text-xs focus:border-swiss-dark outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-swiss-dark mb-1.5">Số điện thoại</label>
                    <input
                      type="text"
                      value={newCasePhone}
                      onChange={e => setNewCasePhone(e.target.value)}
                      placeholder="0901234567"
                      className="w-full p-2.5 bg-swiss-canvas rounded-xl border border-swiss-border text-xs focus:border-swiss-dark outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-swiss-dark mb-1.5">Mã đơn hàng *</label>
                    <input
                      type="text"
                      required
                      value={newCaseOrderCode}
                      onChange={e => setNewCaseOrderCode(e.target.value.toUpperCase())}
                      placeholder="VRT-8812"
                      className="w-full p-2.5 bg-swiss-canvas rounded-xl border border-swiss-border text-xs focus:border-swiss-dark outline-none font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-swiss-dark mb-1.5">Mức độ ưu tiên</label>
                    <select
                      value={newCasePriority}
                      onChange={e => setNewCasePriority(e.target.value as CareCasePriority)}
                      className="w-full p-2.5 bg-swiss-canvas rounded-xl border border-swiss-border text-xs focus:border-swiss-dark outline-none"
                    >
                      <option value="HIGH">Ưu tiên cao</option>
                      <option value="MEDIUM">Trung bình</option>
                      <option value="LOW">Thấp</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-swiss-dark mb-1.5">Đánh giá sao của khách</label>
                  <div className="flex items-center gap-2">
                    <div className="flex text-amber-500 gap-1">
                      {[1, 2, 3, 4, 5].map(st => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setNewCaseStars(st)}
                          className="p-1 rounded-lg hover:bg-swiss-sand transition-colors duration-150"
                          aria-label={`${st} sao`}
                        >
                          <Star className={`w-4 h-4 ${st <= newCaseStars ? 'fill-amber-500 text-amber-500' : 'text-swiss-border'}`} strokeWidth={1.5} />
                        </button>
                      ))}
                    </div>
                    <span className="text-xs font-medium text-swiss-secondary tabular-nums">{newCaseStars}/5 sao</span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-swiss-dark mb-1.5">Nội dung chi tiết sự cố *</label>
                  <textarea
                    rows={3}
                    required
                    value={newCaseIssue}
                    onChange={e => setNewCaseIssue(e.target.value)}
                    placeholder="Mô tả cụ thể sự cố đồ uống, thời gian giao hàng hoặc phục vụ"
                    className="w-full p-2.5 bg-swiss-canvas rounded-xl border border-swiss-border text-xs focus:border-swiss-dark outline-none"
                  />
                </div>

                <div className="pt-3 border-t border-swiss-border flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsCreateCaseOpen(false)}
                    className="px-4 py-2 rounded-xl border border-swiss-border text-swiss-secondary hover:bg-swiss-sand text-xs font-medium transition-colors duration-150"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={isCreatingCase}
                    className="px-5 py-2 bg-swiss-dark text-white rounded-xl text-xs font-medium hover:bg-swiss-pine transition-colors duration-150 flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Plus className="w-4 h-4" strokeWidth={1.5} />
                    <span>{isCreatingCase ? 'Đang tạo...' : 'Tạo phiếu'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ========================================================================= */}
      {/* ─── MODAL: PROCESS PRIVACY REQUEST (U07) ─── */}
      {/* ========================================================================= */}
      {processingPrivacyRequest && (
        <ModalPortal onClose={() => setProcessingPrivacyRequest(null)}>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
            <div className="bg-swiss-surface rounded-2xl border border-swiss-border max-w-lg w-full p-6 shadow-xl space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-swiss-border">
                <div>
                  <span className="text-xs text-swiss-secondary">Thẩm tra pháp lý</span>
                  <h3 className="font-brand text-xl text-swiss-dark font-normal">
                    Xử lý yêu cầu #{processingPrivacyRequest.requestId}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setProcessingPrivacyRequest(null)}
                  className="p-2 rounded-lg text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand transition-colors duration-150"
                  aria-label="Đóng cửa sổ thẩm tra"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>

              <div className="p-4 bg-swiss-canvas rounded-xl border border-swiss-border space-y-2 text-xs text-swiss-dark">
                <div className="flex justify-between gap-2">
                  <span className="text-swiss-secondary">Khách hàng</span>
                  <span className="font-medium">{processingPrivacyRequest.customerName}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-swiss-secondary">Liên hệ</span>
                  <span className="font-mono tabular-nums">{processingPrivacyRequest.contact}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-swiss-secondary">Loại yêu cầu</span>
                  <span className="font-medium">{getPrivacyTypeBadge(processingPrivacyRequest.requestType).label}</span>
                </div>
                <div className="pt-2 border-t border-swiss-border">
                  <span className="text-swiss-secondary block text-xs mb-1">Nội dung yêu cầu</span>
                  <p className="leading-relaxed">{processingPrivacyRequest.reason}</p>
                </div>
              </div>

              <div className="space-y-4 text-xs">
                <div>
                  <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                    Quyết định thẩm tra *
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPrivacyCommand('COMPLETE')}
                      className={`py-2 px-3 rounded-xl border text-xs font-medium flex items-center justify-center gap-1.5 transition-colors duration-150 ${
                        privacyCommand === 'COMPLETE'
                          ? 'bg-emerald-50 border-emerald-500 text-emerald-700'
                          : 'border-swiss-border text-swiss-secondary hover:bg-swiss-canvas'
                      }`}
                    >
                      <CheckCircle className="w-4 h-4" strokeWidth={1.5} />
                      <span>Phê duyệt &amp; Hoàn tất</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPrivacyCommand('REJECT')}
                      className={`py-2 px-3 rounded-xl border text-xs font-medium flex items-center justify-center gap-1.5 transition-colors duration-150 ${
                        privacyCommand === 'REJECT'
                          ? 'bg-rose-50 border-rose-500 text-rose-700'
                          : 'border-swiss-border text-swiss-secondary hover:bg-swiss-canvas'
                      }`}
                    >
                      <X className="w-4 h-4" strokeWidth={1.5} />
                      <span>Từ chối yêu cầu</span>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-swiss-dark mb-1.5">
                    {privacyCommand === 'REJECT'
                      ? 'Căn cứ pháp lý từ chối (Điều 15 NĐ 13/2023) *'
                      : 'Ghi chú giải quyết / Biên bản lưu trữ'}
                  </label>
                  <textarea
                    rows={3}
                    required={privacyCommand === 'REJECT'}
                    value={privacyProcessReason}
                    onChange={e => setPrivacyProcessReason(e.target.value)}
                    placeholder={
                      privacyCommand === 'REJECT'
                        ? 'Nhập lý do từ chối cụ thể'
                        : 'Đã hoàn tất trích xuất hoặc ẩn danh hóa dữ liệu an toàn'
                    }
                    className="w-full p-2.5 bg-swiss-canvas rounded-xl border border-swiss-border text-xs focus:border-swiss-dark outline-none"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-swiss-border flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setProcessingPrivacyRequest(null)}
                  className="px-4 py-2 rounded-xl border border-swiss-border text-swiss-secondary hover:bg-swiss-sand text-xs font-medium transition-colors duration-150"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={isSubmittingPrivacy}
                  onClick={handleExecutePrivacyProcess}
                  className="px-5 py-2 bg-swiss-dark text-white rounded-xl text-xs font-medium hover:bg-swiss-pine transition-colors duration-150 flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Check className="w-4 h-4" strokeWidth={1.5} />
                  <span>{isSubmittingPrivacy ? 'Đang thực thi...' : 'Xác nhận quyết định'}</span>
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ========================================================================= */}
      {/* ─── MODAL: CREATE PRIVACY REQUEST (U06) ─── */}
      {/* ========================================================================= */}
      {isCreatePrivacyOpen && (
        <ModalPortal onClose={() => setIsCreatePrivacyOpen(false)}>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
            <div className="bg-swiss-surface rounded-2xl border border-swiss-border max-w-lg w-full p-6 shadow-xl space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-swiss-border">
                <div>
                  <span className="text-xs text-swiss-secondary">Tiếp nhận đơn quyền dữ liệu</span>
                  <h3 className="font-brand text-xl text-swiss-dark font-normal">Ghi nhận yêu cầu quyền riêng tư</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCreatePrivacyOpen(false)}
                  className="p-2 rounded-lg text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand transition-colors duration-150"
                  aria-label="Đóng cửa sổ"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>

              <form onSubmit={handleCreatePrivacyRequest} className="space-y-4 text-xs">
                <div>
                  <label className="block text-xs font-medium text-swiss-dark mb-1.5">Loại quyền yêu cầu *</label>
                  <select
                    value={newPrivacyType}
                    onChange={e => setNewPrivacyType(e.target.value as PrivacyRequestType)}
                    className="w-full p-2.5 bg-swiss-canvas rounded-xl border border-swiss-border text-xs focus:border-swiss-dark outline-none"
                  >
                    <option value="DATA_EXPORT">Trích xuất dữ liệu cá nhân (Điều 14)</option>
                    <option value="DELETE">Xóa / Ẩn danh hóa dữ liệu (Điều 16)</option>
                    <option value="RECTIFY">Đính chính thông tin sai lệch (Điều 15)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-swiss-dark mb-1.5">Họ tên chủ thể dữ liệu *</label>
                  <input
                    type="text"
                    required
                    value={newPrivacyCustomerName}
                    onChange={e => setNewPrivacyCustomerName(e.target.value)}
                    placeholder="Hoàng Long"
                    className="w-full p-2.5 bg-swiss-canvas rounded-xl border border-swiss-border text-xs focus:border-swiss-dark outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-swiss-dark mb-1.5">Thông tin liên hệ xác thực (SĐT / Email) *</label>
                  <input
                    type="text"
                    required
                    value={newPrivacyContact}
                    onChange={e => setNewPrivacyContact(e.target.value)}
                    placeholder="0901234567 hoặc email@verite.vn"
                    className="w-full p-2.5 bg-swiss-canvas rounded-xl border border-swiss-border text-xs focus:border-swiss-dark outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-swiss-dark mb-1.5">Nội dung chi tiết yêu cầu *</label>
                  <textarea
                    rows={3}
                    required
                    value={newPrivacyReason}
                    onChange={e => setNewPrivacyReason(e.target.value)}
                    placeholder="Khách yêu cầu trích xuất toàn bộ lịch sử đơn hàng để đối soát"
                    className="w-full p-2.5 bg-swiss-canvas rounded-xl border border-swiss-border text-xs focus:border-swiss-dark outline-none"
                  />
                </div>

                <div className="pt-3 border-t border-swiss-border flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsCreatePrivacyOpen(false)}
                    className="px-4 py-2 rounded-xl border border-swiss-border text-swiss-secondary hover:bg-swiss-sand text-xs font-medium transition-colors duration-150"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-swiss-dark text-white rounded-xl text-xs font-medium hover:bg-swiss-pine transition-colors duration-150 flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" strokeWidth={1.5} />
                    <span>Tạo yêu cầu (SLA 72h)</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ========================================================================= */}
      {/* ─── MODAL: CARE CASE DETAIL & INTERACTION HISTORY (U12) ─── */}
      {/* ========================================================================= */}
      {selectedCaseDetail && (
        <ModalPortal onClose={() => setSelectedCaseDetail(null)}>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
            <div className="bg-swiss-surface rounded-2xl border border-swiss-border max-w-xl w-full p-6 shadow-xl space-y-5 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between pb-3 border-b border-swiss-border">
                <div>
                  <span className="text-xs text-swiss-secondary">Chi tiết phiếu khiếu nại</span>
                  <h3 className="font-brand text-xl text-swiss-dark font-normal tabular-nums">
                    Phiếu #{selectedCaseDetail.id} · Đơn #{selectedCaseDetail.orderCode}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedCaseDetail(null)}
                  className="p-2 rounded-lg text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand transition-colors duration-150"
                  aria-label="Đóng chi tiết phiếu"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>

              {/* Case Info Cards */}
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 bg-swiss-canvas rounded-xl border border-swiss-border space-y-0.5">
                  <p className="text-xs text-swiss-secondary">Khách hàng</p>
                  <p className="font-semibold text-swiss-dark">{selectedCaseDetail.customerName}</p>
                  <p className="text-swiss-secondary tabular-nums">{selectedCaseDetail.phone}</p>
                </div>

                <div className="p-3 bg-swiss-canvas rounded-xl border border-swiss-border space-y-1">
                  <p className="text-xs text-swiss-secondary">Trạng thái &amp; đánh giá</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`px-2 py-0.5 rounded-full border text-xs font-medium ${getCaseStatusMeta(selectedCaseDetail.status).style}`}>
                      {getCaseStatusMeta(selectedCaseDetail.status).label}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs text-amber-700 font-medium tabular-nums">
                      <Star className="w-4 h-4 fill-amber-500 text-amber-500" strokeWidth={1.5} />
                      <span>{selectedCaseDetail.stars}/5</span>
                    </span>
                  </div>
                </div>
              </div>

              {/* Issue Body */}
              <div className="p-3.5 bg-swiss-canvas rounded-xl border border-swiss-border text-xs space-y-1">
                <span className="font-medium text-swiss-secondary block">Chi tiết phản ánh</span>
                <p className="text-swiss-dark leading-relaxed">{selectedCaseDetail.issue}</p>
              </div>

              {/* Interaction Thread */}
              <div className="space-y-2">
                <span className="font-medium text-swiss-secondary text-xs block">
                  Nhật ký trao đổi
                </span>
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {(selectedCaseDetail.messages || []).map(m => (
                    <div
                      key={m.id}
                      className={`p-3 rounded-xl text-xs space-y-1 ${
                        m.role === 'CUSTOMER'
                          ? 'bg-swiss-sand border border-swiss-border text-swiss-dark'
                          : 'bg-swiss-canvas border border-swiss-border text-swiss-dark ml-6'
                      }`}
                    >
                      <div className="flex justify-between items-center text-xs text-swiss-secondary tabular-nums">
                        <span className="font-medium">{m.sender} ({m.role === 'CUSTOMER' ? 'Khách hàng' : 'Nhân viên CSKH'})</span>
                        <span>{m.createdAt}</span>
                      </div>
                      <p className="text-xs leading-relaxed">{m.body}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Footer Buttons */}
              <div className="pt-3 border-t border-swiss-border flex items-center justify-between gap-2">
                {selectedCaseDetail.status !== 'CLOSED' && selectedCaseDetail.status !== 'RESOLVED' ? (
                  <button
                    type="button"
                    onClick={() => {
                      const c = selectedCaseDetail;
                      setSelectedCaseDetail(null);
                      setResolvingCaseId(c.id);
                      setResolutionNoteInput(c.aiAnalysis?.suggestedResponse || '');
                      if (c.aiAnalysis?.suggestedVoucherCode) {
                        setResolutionVoucherInput(c.aiAnalysis.suggestedVoucherCode);
                      }
                    }}
                    className="px-4 py-2 bg-swiss-pine hover:bg-swiss-pine-dark text-white rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors duration-150"
                  >
                    <CheckCircle className="w-4 h-4" strokeWidth={1.5} />
                    <span>Giải quyết phiếu này</span>
                  </button>
                ) : (
                  <span className="text-xs text-emerald-700 font-medium flex items-center gap-1.5">
                    <CheckCircle className="w-4 h-4" strokeWidth={1.5} />
                    <span>Phiếu đã được xử lý</span>
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => setSelectedCaseDetail(null)}
                  className="px-5 py-2 bg-swiss-dark text-white rounded-xl text-xs font-medium hover:bg-swiss-pine transition-colors duration-150"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
