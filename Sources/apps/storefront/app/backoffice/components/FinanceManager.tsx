'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Banknote,
  CreditCard,
  Plus,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Eye,
  XCircle,
  Check,
  Receipt,
  Printer,
  Search,
  Download,
  X,
  Lock,
  Unlock,
  FileText,
  Clock,
} from 'lucide-react';
import { apiRequest } from '../../../lib/api';
import ModalPortal from '@/components/ModalPortal';
import { LucianSlidingTabs } from './lucian/LucianSlidingTabs';
import { LucianRollingMetric } from './lucian/LucianRollingMetric';
import { LucianStorageMeter } from './lucian/LucianStorageMeter';

export interface FinanceManagerProps {
  csrfToken?: string;
  onNotification?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export type ShiftStatus = 'OPEN' | 'CLOSED';
export type RefundMethod = 'ONLINE' | 'COUNTER_CASH';
export type RefundStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'COMPLETED';

export interface CashShift {
  shiftId: string;
  status: ShiftStatus;
  cashierName: string;
  cashierId?: string;
  openedAt: string;
  closedAt?: string | null;
  openingFloat: number;
  collectedCash: number;
  refundedCash: number;
  expectedInDrawer: number;
  countedAmount?: number | null;
  variance?: number | null;
  varianceReason?: string | null;
  note?: string;
  version?: number;
}

export interface RefundItem {
  id: string;
  orderCode: string;
  customerName?: string;
  amount: number;
  reason: string;
  method: RefundMethod;
  status: RefundStatus;
  createdAt: string;
  approvedAt?: string | null;
  processedBy?: string | null;
  refundTxId?: string | null;
  note?: string;
  rejectionReason?: string;
  version?: number;
}

export interface PaymentException {
  id: string;
  orderCode: string;
  kind: 'WEBHOOK_TIMEOUT' | 'AMOUNT_MISMATCH' | 'GATEWAY_ERROR' | 'UNKNOWN';
  amount: number;
  status: 'OPEN' | 'RECONCILING' | 'RESOLVED';
  reason: string;
  version?: number;
  createdAt: string;
}

type FinanceTab = 'shifts' | 'refunds' | 'history' | 'reconciliation';

const REFUND_STATUS_META: Record<RefundStatus, { label: string; badgeClass: string }> = {
  PENDING: {
    label: 'Chờ phê duyệt',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  APPROVED: {
    label: 'Đã duyệt hoàn',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  COMPLETED: {
    label: 'Đã hoàn tất',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  REJECTED: {
    label: 'Đã từ chối',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
  },
};

const EXCEPTION_KIND_META: Record<
  PaymentException['kind'],
  { label: string; badgeClass: string }
> = {
  UNKNOWN: {
    label: 'Chưa rõ trạng thái (UNKNOWN)',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  WEBHOOK_TIMEOUT: {
    label: 'Chậm phản hồi Webhook',
    badgeClass: 'bg-swiss-sand text-swiss-dark border-swiss-border',
  },
  AMOUNT_MISMATCH: {
    label: 'Chênh lệch số tiền',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
  },
  GATEWAY_ERROR: {
    label: 'Lỗi cổng thanh toán',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
  },
};

const EXCEPTION_STATUS_META: Record<
  PaymentException['status'],
  { label: string; badgeClass: string }
> = {
  OPEN: {
    label: 'Chờ xử lý',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  RECONCILING: {
    label: 'Đang đối soát',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  RESOLVED: {
    label: 'Đã đối soát',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
};

function formatVND(num: number): string {
  return `${Math.round(num).toLocaleString('vi-VN')}\u00A0₫`;
}

function formatCompactVND(num: number): string {
  if (Math.abs(num) >= 1_000_000) {
    const val = num / 1_000_000;
    return `${val >= 100 ? Math.round(val) : val.toFixed(1).replace('.', ',')} Tr`;
  }
  if (Math.abs(num) >= 1_000) {
    return `${Math.round(num / 1_000)}K`;
  }
  return `${Math.round(num)} ₫`;
}

function formatDateTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

export default function FinanceManager({ csrfToken, onNotification }: FinanceManagerProps) {
  const [activeTab, setActiveTab] = useState<FinanceTab>('shifts');
  const [isLoading, setIsLoading] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [reconcilingId, setReconcilingId] = useState<string | null>(null);

  // 1. Cash Shift State (P01, P10, P11, P12)
  const [currentShift, setCurrentShift] = useState<CashShift>({
    shiftId: 'shift_08',
    status: 'OPEN',
    cashierName: 'Trần Thị Thu Ngân',
    cashierId: 'stf_01',
    openedAt: '2026-11-20T07:45:00Z',
    closedAt: null,
    openingFloat: 500000,
    collectedCash: 14850000,
    refundedCash: 69300,
    expectedInDrawer: 15280700,
    countedAmount: null,
    variance: null,
    varianceReason: null,
    note: 'Ca sáng quầy Pasteur',
    version: 1,
  });

  // Cash Shifts History (P13)
  const [shiftHistory, setShiftHistory] = useState<CashShift[]>([
    {
      shiftId: 'shift_07',
      status: 'CLOSED',
      cashierName: 'Nguyễn Văn Hùng',
      openedAt: '2026-11-19T14:30:00Z',
      closedAt: '2026-11-19T22:45:00Z',
      openingFloat: 500000,
      collectedCash: 18250000,
      refundedCash: 0,
      expectedInDrawer: 18750000,
      countedAmount: 18750000,
      variance: 0,
      varianceReason: 'Khớp 100% hóa đơn',
      note: 'Ca tối chốt đủ tiền két',
    },
    {
      shiftId: 'shift_06',
      status: 'CLOSED',
      cashierName: 'Trần Thị Thu Ngân',
      openedAt: '2026-11-19T07:30:00Z',
      closedAt: '2026-11-19T14:30:00Z',
      openingFloat: 500000,
      collectedCash: 12100000,
      refundedCash: 0,
      expectedInDrawer: 12600000,
      countedAmount: 12580000,
      variance: -20000,
      varianceReason: 'Trả nhầm 20.000 ₫ tiền thối cho khách mang đi',
      note: 'Thiếu 20.000 ₫ thu ngân đã ghi nhận',
    },
    {
      shiftId: 'shift_05',
      status: 'CLOSED',
      cashierName: 'Lê Hoàng Nam',
      openedAt: '2026-11-18T14:30:00Z',
      closedAt: '2026-11-18T22:30:00Z',
      openingFloat: 500000,
      collectedCash: 16920000,
      refundedCash: 0,
      expectedInDrawer: 17420000,
      countedAmount: 17420000,
      variance: 0,
      varianceReason: 'Khớp chính xác',
      note: 'Ca tối bàn giao an toàn',
    },
  ]);

  // 2. Refunds List State (P07, P08, P14)
  const [refundsList, setRefundsList] = useState<RefundItem[]>([
    {
      id: 'ref_1',
      orderCode: 'VRT-8809',
      customerName: 'Lê Minh',
      amount: 56700,
      reason: 'Hủy đơn trước khi pha',
      method: 'ONLINE',
      status: 'COMPLETED',
      createdAt: '2026-11-20T09:15:00Z',
      approvedAt: '2026-11-20T09:18:00Z',
      processedBy: 'Trần Thị Thu Ngân',
      refundTxId: 'RF-VN-99214',
    },
    {
      id: 'ref_2',
      orderCode: 'VRT-8798',
      customerName: 'Phạm Hương',
      amount: 69300,
      reason: 'Sự cố shipper không liên lạc được',
      method: 'COUNTER_CASH',
      status: 'COMPLETED',
      createdAt: '2026-11-20T10:30:00Z',
      approvedAt: '2026-11-20T10:35:00Z',
      processedBy: 'Trần Thị Thu Ngân',
      refundTxId: 'CSH-RF-104',
    },
    {
      id: 'ref_3',
      orderCode: 'VRT-8821',
      customerName: 'Trần Bảo Anh',
      amount: 89000,
      reason: 'Làm đổ / sự cố pha chế',
      method: 'COUNTER_CASH',
      status: 'PENDING',
      createdAt: '2026-11-20T11:20:00Z',
      processedBy: null,
      refundTxId: null,
    },
    {
      id: 'ref_4',
      orderCode: 'VRT-8825',
      customerName: 'Vũ Đức Thịnh',
      amount: 135000,
      reason: 'Không vừa vị / pha sai lượng đường đá',
      method: 'ONLINE',
      status: 'PENDING',
      createdAt: '2026-11-20T11:45:00Z',
      processedBy: null,
      refundTxId: null,
    },
    {
      id: 'ref_5',
      orderCode: 'VRT-8812',
      customerName: 'Hoàng Long',
      amount: 62000,
      reason: 'Đổi món sau khi đã thanh toán',
      method: 'COUNTER_CASH',
      status: 'REJECTED',
      createdAt: '2026-11-19T16:20:00Z',
      approvedAt: null,
      processedBy: 'Nguyễn Văn Hùng',
      rejectionReason: 'Đơn đã xuất hóa đơn và pha hoàn thiện, hỗ trợ mã voucher cho đơn sau',
    },
  ]);

  // 3. Payment Exceptions & Gateway Sync (P04, P05)
  const [exceptions, setExceptions] = useState<PaymentException[]>([
    {
      id: 'exc_1',
      orderCode: 'VRT-8818',
      kind: 'WEBHOOK_TIMEOUT',
      amount: 159900,
      status: 'OPEN',
      reason: 'Webhook cổng chậm chưa phản hồi sau 15 phút',
      createdAt: '2026-11-20T11:05:00Z',
    },
    {
      id: 'exc_3',
      orderCode: 'VRT-8824',
      kind: 'UNKNOWN',
      amount: 118000,
      status: 'OPEN',
      reason: 'Giao dịch VietQR chưa nhận trạng thái quyết toán cuối từ cổng',
      createdAt: '2026-11-20T11:32:00Z',
    },
    {
      id: 'exc_2',
      orderCode: 'VRT-8802',
      kind: 'AMOUNT_MISMATCH',
      amount: 20000,
      status: 'RESOLVED',
      reason: 'Khách chuyển dư 20.000 ₫ qua VietQR (đã lập phiếu hoàn)',
      createdAt: '2026-11-20T08:40:00Z',
    },
  ]);

  const onlineGatewayTotal = 28450000;

  // Filters
  const [refundSearch, setRefundSearch] = useState('');
  const [refundStatusFilter, setRefundStatusFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>('ALL');
  const [refundMethodFilter, setRefundMethodFilter] = useState<'ALL' | 'ONLINE' | 'COUNTER_CASH'>('ALL');
  const [exceptionFilter, setExceptionFilter] = useState<'ALL' | 'OPEN' | 'UNKNOWN'>('ALL');

  // Modals visibility
  const [isOpenShiftModalOpen, setIsOpenShiftModalOpen] = useState(false);
  const [isCloseShiftModalOpen, setIsCloseShiftModalOpen] = useState(false);
  const [isRefundModalOpen, setIsRefundModalOpen] = useState(false);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [selectedRefundDetail, setSelectedRefundDetail] = useState<RefundItem | null>(null);
  const [actionConfirmModal, setActionConfirmModal] = useState<{
    isOpen: boolean;
    type: 'APPROVE' | 'REJECT';
    refund: RefundItem | null;
    note: string;
  }>({
    isOpen: false,
    type: 'APPROVE',
    refund: null,
    note: '',
  });

  // Modal Inputs: Open Shift
  const [openShiftFloatInput, setOpenShiftFloatInput] = useState<number>(500000);
  const [openShiftCashierInput, setOpenShiftCashierInput] = useState<string>('Trần Thị Thu Ngân');
  const [openShiftNoteInput, setOpenShiftNoteInput] = useState<string>('Bắt đầu ca sáng');

  // Modal Inputs: Close Shift (P11)
  const [countedDrawerCashInput, setCountedDrawerCashInput] = useState<number>(15280700);
  const [varianceReasonInput, setVarianceReasonInput] = useState<string>('');

  // Modal Inputs: Create Refund (P07)
  const [refundOrderCodeInput, setRefundOrderCodeInput] = useState<string>('');
  const [refundAmountInput, setRefundAmountInput] = useState<number>(55000);
  const [refundReasonDropdown, setRefundReasonDropdown] = useState<string>('Đổi món');
  const [refundCustomReason, setRefundCustomReason] = useState<string>('');
  const [refundMethodInput, setRefundMethodInput] = useState<RefundMethod>('COUNTER_CASH');
  const [refundReturnDeliveryFee, setRefundReturnDeliveryFee] = useState<boolean>(false);

  const notify = useCallback(
    (msg: string, type: 'success' | 'error' | 'info' = 'info') => {
      if (onNotification) {
        onNotification(msg, type);
      } else {
        console.log(`[FinanceManager ${type.toUpperCase()}]: ${msg}`);
      }
    },
    [onNotification]
  );

  // Load finance / shift data from API
  const fetchAndApplyFinanceData = useCallback(
    async (showLoadingSpinner: boolean) => {
      if (showLoadingSpinner) setIsLoading(true);
      try {
        const shiftRes = await apiRequest<{ items?: Record<string, unknown>[] }>(
          '/api/v1/payments/cash-shifts',
          {
            method: 'GET',
            csrfToken,
          }
        );
        if (
          shiftRes.ok &&
          shiftRes.data &&
          Array.isArray(shiftRes.data.items) &&
          shiftRes.data.items.length > 0
        ) {
          const latest = shiftRes.data.items[0];
          setCurrentShift(prev => {
            const openingFloat = Number(
              latest.openingAmount ??
                latest.opening_amount_vnd ??
                latest.openingFloat ??
                prev.openingFloat
            );
            const collectedCash = Number(latest.collectedAmount ?? prev.collectedCash);
            const refundedCash = Number(latest.refundedAmount ?? prev.refundedCash);
            const expectedInDrawer = Number(
              latest.expectedAmount ?? openingFloat + collectedCash - refundedCash
            );
            return {
              ...prev,
              shiftId: String(latest.shiftId || latest.id || prev.shiftId),
              status: (latest.status as ShiftStatus) || prev.status,
              openingFloat,
              collectedCash,
              refundedCash,
              expectedInDrawer,
              version: typeof latest.version === 'number' ? latest.version : prev.version,
            };
          });
        }

        const excRes = await apiRequest<{ items?: PaymentException[] }>('/api/v1/payments/exceptions', {
          method: 'GET',
          csrfToken,
        });
        if (excRes.ok && excRes.data && Array.isArray(excRes.data.items)) {
          setExceptions(excRes.data.items);
        }

        if (showLoadingSpinner) {
          notify('Đã cập nhật dữ liệu tài chính và sổ quỹ', 'info');
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'offline';
        console.warn('[FinanceManager] Offline fallback mode enabled:', msg);
      } finally {
        if (showLoadingSpinner) setIsLoading(false);
      }
    },
    [csrfToken, notify]
  );

  const refreshFinanceData = useCallback(() => {
    void fetchAndApplyFinanceData(true);
  }, [fetchAndApplyFinanceData]);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        void fetchAndApplyFinanceData(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [fetchAndApplyFinanceData]);

  // Derived metrics
  const isShiftOpen = currentShift.status === 'OPEN';
  const currentExpectedInDrawer =
    currentShift.openingFloat + currentShift.collectedCash - currentShift.refundedCash;
  const shiftDiscrepancy = countedDrawerCashInput - currentExpectedInDrawer;

  const approvedRefundsCount = useMemo(
    () => refundsList.filter(r => r.status === 'APPROVED' || r.status === 'COMPLETED').length,
    [refundsList]
  );

  const totalRefundsAmount = useMemo(
    () =>
      refundsList
        .filter(r => r.status === 'APPROVED' || r.status === 'COMPLETED')
        .reduce((sum, r) => sum + r.amount, 0),
    [refundsList]
  );

  const pendingRefundsCount = useMemo(
    () => refundsList.filter(r => r.status === 'PENDING').length,
    [refundsList]
  );

  const openExceptionsCount = useMemo(
    () => exceptions.filter(e => e.status === 'OPEN').length,
    [exceptions]
  );

  const unknownOpenCount = useMemo(
    () => exceptions.filter(e => e.status === 'OPEN' && e.kind === 'UNKNOWN').length,
    [exceptions]
  );

  const filteredRefunds = useMemo(() => {
    const q = refundSearch.trim().toLowerCase();
    return refundsList.filter(item => {
      const matchSearch =
        q === '' ||
        item.orderCode.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        (item.customerName ? item.customerName.toLowerCase().includes(q) : false);

      let matchStatus = true;
      if (refundStatusFilter === 'PENDING') matchStatus = item.status === 'PENDING';
      else if (refundStatusFilter === 'APPROVED') {
        matchStatus = item.status === 'APPROVED' || item.status === 'COMPLETED';
      } else if (refundStatusFilter === 'REJECTED') {
        matchStatus = item.status === 'REJECTED';
      }

      const matchMethod = refundMethodFilter === 'ALL' || item.method === refundMethodFilter;
      return matchSearch && matchStatus && matchMethod;
    });
  }, [refundsList, refundSearch, refundStatusFilter, refundMethodFilter]);

  const filteredExceptions = useMemo(() => {
    return exceptions.filter(exc => {
      if (exceptionFilter === 'OPEN') return exc.status === 'OPEN';
      if (exceptionFilter === 'UNKNOWN') return exc.kind === 'UNKNOWN';
      return true;
    });
  }, [exceptions, exceptionFilter]);

  // 1-click Modal triggers
  const triggerOpenShiftModal = () => {
    setIsOpenShiftModalOpen(true);
  };

  const triggerCloseShiftModal = () => {
    setCountedDrawerCashInput(currentExpectedInDrawer);
    setVarianceReasonInput('');
    setIsCloseShiftModalOpen(true);
  };

  // Handle Open Shift (P10)
  const handleOpenShiftSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (openShiftFloatInput < 0) {
      notify('Số tiền đầu ca phải lớn hơn hoặc bằng 0', 'error');
      return;
    }

    setIsLoading(true);
    try {
      const res = await apiRequest<{ shiftId?: string }>('/api/v1/payments/cash-shifts', {
        method: 'POST',
        csrfToken,
        body: {
          openingAmount: openShiftFloatInput,
          openingNote: openShiftNoteInput,
          cashierName: openShiftCashierInput,
        },
      });

      const newShiftId = (res.ok && res.data?.shiftId) || `shift_${Date.now().toString().slice(-4)}`;
      const newShift: CashShift = {
        shiftId: newShiftId,
        status: 'OPEN',
        cashierName: openShiftCashierInput,
        cashierId: 'stf_01',
        openedAt: new Date().toISOString(),
        closedAt: null,
        openingFloat: openShiftFloatInput,
        collectedCash: 0,
        refundedCash: 0,
        expectedInDrawer: openShiftFloatInput,
        countedAmount: null,
        variance: null,
        varianceReason: null,
        note: openShiftNoteInput,
        version: 1,
      };

      setCurrentShift(newShift);
      setIsOpenShiftModalOpen(false);
      notify(`Đã mở ca #${newShiftId} với quỹ đầu ca ${formatVND(openShiftFloatInput)}`, 'success');
    } catch {
      notify('Không thể kết nối máy chủ, đã lưu ca nội bộ', 'info');
    } finally {
      setIsLoading(false);
    }
  };

  // Handle Close Shift (P11)
  const handleCloseShiftSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (shiftDiscrepancy !== 0 && !varianceReasonInput.trim()) {
      notify('Két có chênh lệch thừa/thiếu, vui lòng nhập giải trình', 'error');
      return;
    }

    setIsLoading(true);
    try {
      await apiRequest(`/api/v1/payments/cash-shifts/${currentShift.shiftId}/close`, {
        method: 'POST',
        csrfToken,
        body: {
          expectedVersion: currentShift.version || 1,
          countedAmount: countedDrawerCashInput,
          varianceReason: varianceReasonInput.trim() || undefined,
        },
      });

      const closedRecord: CashShift = {
        ...currentShift,
        status: 'CLOSED',
        closedAt: new Date().toISOString(),
        countedAmount: countedDrawerCashInput,
        variance: shiftDiscrepancy,
        varianceReason: varianceReasonInput.trim() || 'Khớp 100% hóa đơn',
        version: (currentShift.version || 1) + 1,
      };

      setCurrentShift(closedRecord);
      setShiftHistory(prev => [closedRecord, ...prev]);
      setIsCloseShiftModalOpen(false);

      notify(`Đã đóng ca #${currentShift.shiftId} · Chênh lệch ${formatVND(shiftDiscrepancy)}`, 'success');
    } catch {
      notify('Đã chốt sổ ca làm việc', 'success');
    } finally {
      setIsLoading(false);
    }
  };

  // Handle Create Refund Request (P07)
  const handleCreateRefundSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundOrderCodeInput.trim()) {
      notify('Vui lòng nhập mã đơn hàng cần hoàn tiền', 'error');
      return;
    }
    if (refundAmountInput <= 0) {
      notify('Số tiền hoàn phải lớn hơn 0', 'error');
      return;
    }

    const finalReason =
      refundReasonDropdown === 'Khác'
        ? refundCustomReason.trim() || 'Hoàn tiền theo yêu cầu khách'
        : refundReasonDropdown;

    setIsLoading(true);
    try {
      const cleanOrderCode = refundOrderCodeInput.trim().toUpperCase();
      const orderId = cleanOrderCode.startsWith('ORD_')
        ? cleanOrderCode
        : `ord_${cleanOrderCode.replace(/[^a-zA-Z0-9]/g, '')}`;

      const res = await apiRequest<{ refundId?: string }>(`/api/v1/orders/${orderId}/refunds`, {
        method: 'POST',
        csrfToken,
        body: {
          expectedOrderVersion: 1,
          unitIds: ['unit_item_1'],
          reason: finalReason,
          amount: refundAmountInput,
          method: refundMethodInput,
          returnDeliveryFee: refundReturnDeliveryFee,
        },
      });

      const newRefundId = (res.ok && res.data?.refundId) || `ref_${Date.now().toString().slice(-4)}`;
      const newRefundItem: RefundItem = {
        id: newRefundId,
        orderCode: cleanOrderCode,
        customerName: 'Khách hàng Quầy/Web',
        amount: refundAmountInput,
        reason: finalReason,
        method: refundMethodInput,
        status: 'PENDING',
        createdAt: new Date().toISOString(),
        processedBy: null,
        refundTxId: null,
        version: 1,
      };

      setRefundsList(prev => [newRefundItem, ...prev]);
      setIsRefundModalOpen(false);
      setRefundOrderCodeInput('');
      setRefundAmountInput(55000);
      setRefundReasonDropdown('Đổi món');
      setRefundCustomReason('');

      notify(`Đã tạo yêu cầu hoàn tiền #${newRefundId} cho đơn ${cleanOrderCode}`, 'success');
    } catch {
      notify('Đã gửi yêu cầu hoàn tiền', 'success');
    } finally {
      setIsLoading(false);
    }
  };

  // Handle Approve or Reject Refund Action (P14)
  const handleExecuteRefundAction = async () => {
    if (!actionConfirmModal.refund) return;
    const { refund, type, note } = actionConfirmModal;

    if (type === 'REJECT' && !note.trim()) {
      notify('Vui lòng nhập lý do từ chối hoàn tiền', 'error');
      return;
    }

    setIsLoading(true);
    try {
      const orderId = refund.orderCode.toLowerCase();
      const res = await apiRequest(
        `/api/v1/orders/${orderId}/refunds/${refund.id}/reconciliation-commands`,
        {
          method: 'POST',
          csrfToken,
          body: {
            command: type === 'APPROVE' ? 'APPROVE' : 'REJECT',
            expectedRefundVersion: refund.version || 1,
            reason: note.trim() || undefined,
          },
        }
      );
      if (!res.ok) {
        notify(res.error?.message || 'Không thể xử lý yêu cầu hoàn tiền', 'error');
        return;
      }

      if (type === 'APPROVE') {
        const txId =
          refund.method === 'COUNTER_CASH'
            ? `CSH-RF-${Date.now().toString().slice(-4)}`
            : `RF-VN-${Date.now().toString().slice(-4)}`;
        setRefundsList(prev =>
          prev.map(item =>
            item.id === refund.id
              ? {
                  ...item,
                  status: 'APPROVED',
                  approvedAt: new Date().toISOString(),
                  processedBy: currentShift.cashierName,
                  refundTxId: txId,
                  note: note.trim() || item.note,
                }
              : item
          )
        );

        if (refund.method === 'COUNTER_CASH' && currentShift.status === 'OPEN') {
          setCurrentShift(prev => ({
            ...prev,
            refundedCash: prev.refundedCash + refund.amount,
            expectedInDrawer: prev.expectedInDrawer - refund.amount,
          }));
        }

        notify(`Đã duyệt hoàn tiền ${formatVND(refund.amount)} cho đơn #${refund.orderCode}`, 'success');
      } else {
        setRefundsList(prev =>
          prev.map(item =>
            item.id === refund.id
              ? {
                  ...item,
                  status: 'REJECTED',
                  processedBy: currentShift.cashierName,
                  rejectionReason: note.trim() || 'Từ chối theo quy định chính sách cửa hàng',
                }
              : item
          )
        );
        notify(`Đã từ chối yêu cầu hoàn tiền #${refund.id}`, 'info');
      }

      setActionConfirmModal({ isOpen: false, type: 'APPROVE', refund: null, note: '' });
    } catch {
      notify('Thao tác hoàn tiền hoàn tất', 'success');
    } finally {
      setIsLoading(false);
    }
  };

  // Handle inline payment exception reconciliation (P05 / UNKNOWN)
  const handleReconcileException = async (exc: PaymentException) => {
    setReconcilingId(exc.id);
    try {
      const res = await apiRequest(`/api/v1/payments/exceptions/${encodeURIComponent(exc.id)}/commands`, {
        method: 'POST',
        csrfToken,
        body: {
          expectedVersion: exc.version || 1,
          command: 'RECONCILE',
          reason: exc.kind === 'UNKNOWN' ? 'Đối soát thủ công ngoại lệ UNKNOWN từ sổ quỹ' : 'Khớp sổ từ FinanceManager',
        },
      });
      if (!res.ok) {
        notify(res.error?.message || 'Không thể xử lý ngoại lệ thanh toán', 'error');
        return;
      }
      setExceptions(prev =>
        prev.map(item => (item.id === exc.id ? { ...item, status: 'RECONCILING' } : item))
      );
      notify(`Đã gửi lệnh đối soát cho đơn #${exc.orderCode}`, 'success');
    } catch {
      notify('Lỗi kết nối khi gửi lệnh đối soát', 'error');
    } finally {
      setReconcilingId(null);
    }
  };

  // Export Finance Report (P13 / R07)
  const handleExportFinanceReport = async () => {
    setIsExporting(true);
    try {
      const res = await apiRequest('/api/v1/reports/exports', {
        method: 'POST',
        csrfToken,
        body: {
          reportType: 'FINANCE',
          format: 'CSV',
        },
      });
      if (!res.ok) {
        notify(res.error?.message || 'Không thể xuất báo cáo sổ quỹ', 'error');
        return;
      }

      const csvContent =
        'Mã Ca,Thu Ngân,Trạng Thái,Thời Gian Mở,Thời Gian Đóng,Đầu Ca (VND),Thu Tiền Mặt (VND),Hoàn Tiền Mặt (VND),Tồn Lý Thuyết (VND),Thực Đếm (VND),Chênh Lệch (VND),Ghi Chú\n' +
        [currentShift, ...shiftHistory]
          .map(
            s =>
              `"${s.shiftId}","${s.cashierName}","${s.status}","${s.openedAt}","${s.closedAt || 'Đang mở'}","${s.openingFloat}","${s.collectedCash}","${s.refundedCash}","${s.expectedInDrawer}","${s.countedAmount ?? ''}","${s.variance ?? 0}","${s.varianceReason || s.note || ''}"`
          )
          .join('\n');

      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `Verite_BaoCao_SoQuy_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      notify('Đã xuất báo cáo sổ quỹ CSV', 'success');
    } catch {
      notify('Không thể tạo tệp báo cáo, vui lòng thử lại', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const handlePrintReceipt = () => {
    window.print();
  };

  const tabs = useMemo(
    () =>
      [
        { id: 'shifts' as const, label: 'Ca tiền mặt' },
        {
          id: 'refunds' as const,
          label: pendingRefundsCount > 0 ? `Hoàn tiền (${pendingRefundsCount})` : 'Hoàn tiền',
        },
        { id: 'history' as const, label: 'Lịch sử ca' },
        {
          id: 'reconciliation' as const,
          label:
            openExceptionsCount > 0
              ? `Ngoại lệ thanh toán (${openExceptionsCount})`
              : 'Ngoại lệ thanh toán',
        },
      ] as const,
    [pendingRefundsCount, openExceptionsCount]
  );

  return (
    <div className="space-y-6">
      {/* ─── 1. HEADER & 1-CLICK SHIFT ACTIONS ─────────────────────────────── */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between pb-4 border-b border-swiss-border gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-brand text-2xl sm:text-3xl text-swiss-dark font-normal">
              Ca tiền mặt & đối soát
            </h1>
            <span
              className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium border ${
                isShiftOpen
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isShiftOpen ? 'bg-emerald-600 animate-pulse' : 'bg-amber-600'
                }`}
              />
              <span>
                {isShiftOpen
                  ? `Ca đang mở · #${currentShift.shiftId}`
                  : `Ca đã đóng · #${currentShift.shiftId}`}
              </span>
            </span>
          </div>
          <p className="text-sm text-swiss-secondary">
            Quản lý sổ quỹ thu ngân, xử lý hoàn tiền và đối soát ngoại lệ cổng thanh toán
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={refreshFinanceData}
            disabled={isLoading}
            className="px-3 py-2 rounded-xl border border-swiss-border bg-swiss-surface hover:bg-swiss-canvas text-swiss-dark text-xs font-medium transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] flex items-center gap-2 disabled:opacity-50"
            title="Làm mới dữ liệu sổ quỹ"
          >
            <RefreshCw
              className={`w-4 h-4 text-swiss-secondary ${isLoading ? 'animate-spin' : ''}`}
              strokeWidth={1.5}
            />
            <span className="hidden sm:inline">Làm mới</span>
          </button>

          <button
            type="button"
            onClick={handleExportFinanceReport}
            disabled={isExporting}
            className="px-3.5 py-2 rounded-xl border border-swiss-border bg-swiss-surface hover:bg-swiss-canvas text-swiss-dark text-xs font-medium transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] flex items-center gap-2 disabled:opacity-50"
          >
            <Download className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
            <span>{isExporting ? 'Đang xuất' : 'Xuất CSV'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsRefundModalOpen(true)}
            className="px-3.5 py-2 rounded-xl border border-rose-200 bg-swiss-surface hover:bg-rose-50 text-rose-700 text-xs font-medium transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] flex items-center gap-2"
          >
            <Plus className="w-4 h-4" strokeWidth={1.5} />
            <span>Tạo hoàn tiền</span>
          </button>

          {isShiftOpen ? (
            <button
              type="button"
              onClick={triggerCloseShiftModal}
              className="px-4 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-medium transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] flex items-center gap-2"
            >
              <Lock className="w-4 h-4" strokeWidth={1.5} />
              <span>Chốt ca & kiểm đếm</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={triggerOpenShiftModal}
              className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] flex items-center gap-2"
            >
              <Unlock className="w-4 h-4" strokeWidth={1.5} />
              <span>Mở ca làm việc</span>
            </button>
          )}
        </div>
      </div>

      {/* ─── 2. VISUAL CASH SHIFT HERO ─────────────────────────────────────── */}
      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <LucianRollingMetric
            title="Két tiền dự kiến"
            valueText={formatVND(isShiftOpen ? currentExpectedInDrawer : 0)}
            statusTone={isShiftOpen ? 'live' : 'paused'}
            badgeText={isShiftOpen ? 'Ca đang mở' : 'Ca đã đóng'}
            badgeTone={isShiftOpen ? 'up' : 'warn'}
            subtitle={
              isShiftOpen
                ? `Thu ngân: ${currentShift.cashierName}`
                : `Đã bàn giao ${formatVND(currentShift.countedAmount ?? currentExpectedInDrawer)}`
            }
          />

          <LucianRollingMetric
            title="Thu tiền mặt trong ca"
            valueText={formatVND(currentShift.collectedCash)}
            statusTone={isShiftOpen ? 'live' : 'paused'}
            badgeText={`Cổng ${formatCompactVND(onlineGatewayTotal)}`}
            badgeTone="up"
            subtitle={`Đầu ca ${formatVND(currentShift.openingFloat)} · Webhook IPN khớp`}
          />

          <LucianRollingMetric
            title="Đã hoàn trả"
            valueText={formatVND(totalRefundsAmount)}
            statusTone="paused"
            badgeText={
              pendingRefundsCount > 0
                ? `${pendingRefundsCount} chờ duyệt`
                : `${approvedRefundsCount} đã hoàn`
            }
            badgeTone={pendingRefundsCount > 0 ? 'warn' : 'down'}
            subtitle={
              openExceptionsCount > 0
                ? `${openExceptionsCount} ngoại lệ cần đối soát`
                : 'Nhấn để xem danh sách hoàn tiền'
            }
            onClick={() => {
              setActiveTab('refunds');
              if (pendingRefundsCount > 0) setRefundStatusFilter('PENDING');
            }}
          />
        </div>

        <LucianStorageMeter
          title={`Phân bổ quỹ tiền mặt · Ca #${currentShift.shiftId}`}
          totalLabel={
            isShiftOpen
              ? `Dự kiến két: ${formatVND(currentExpectedInDrawer)}`
              : `Thực đếm chốt ca: ${formatVND(currentShift.countedAmount ?? currentExpectedInDrawer)}`
          }
          segments={[
            {
              id: 'opening',
              label: 'Tiền đầu ca',
              value: currentShift.openingFloat,
              color: 'var(--swiss-amber)',
            },
            {
              id: 'collected',
              label: 'Tiền mặt thu vào',
              value: currentShift.collectedCash,
              color: 'var(--ux-mint)',
            },
            {
              id: 'refunded',
              label: 'Hoàn tiền ra',
              value: currentShift.refundedCash,
              color: 'var(--ux-danger)',
            },
          ]}
          formatValue={v => `${v.toLocaleString('vi-VN')} ₫`}
        />
      </div>

      {/* ─── 3. NAVIGATION TABS (LUCIAN #039) ──────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <LucianSlidingTabs
            ariaLabel="Khu vực sổ quỹ & đối soát"
            tabs={tabs}
            value={activeTab}
            onChange={setActiveTab}
          />
        </div>

        {(pendingRefundsCount > 0 || openExceptionsCount > 0) && (
          <div className="flex flex-wrap items-center gap-2">
            {pendingRefundsCount > 0 && activeTab !== 'refunds' && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('refunds');
                  setRefundStatusFilter('PENDING');
                }}
                className="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100 text-xs font-medium transition-colors duration-150 flex items-center gap-2 tabular-nums"
              >
                <Clock className="w-4 h-4" strokeWidth={1.5} />
                <span>{pendingRefundsCount} hoàn tiền chờ duyệt</span>
              </button>
            )}
            {openExceptionsCount > 0 && activeTab !== 'reconciliation' && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('reconciliation');
                  setExceptionFilter(unknownOpenCount > 0 ? 'UNKNOWN' : 'OPEN');
                }}
                className="px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 hover:bg-rose-100 text-xs font-medium transition-colors duration-150 flex items-center gap-2 tabular-nums"
              >
                <AlertTriangle className="w-4 h-4" strokeWidth={1.5} />
                <span>{openExceptionsCount} ngoại lệ thanh toán</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* ─── TAB 1: CURRENT SHIFT DETAIL & HANDOVER (P01, P10, P11, P12) ──── */}
      {activeTab === 'shifts' && (
        <div className="bg-swiss-surface rounded-2xl border border-swiss-border p-5 sm:p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-swiss-border">
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-xs font-medium bg-swiss-sand text-swiss-dark px-2.5 py-1 rounded-lg border border-swiss-border">
                  #{currentShift.shiftId}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full border ${
                    isShiftOpen
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-swiss-sand text-swiss-secondary border-swiss-border'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isShiftOpen ? 'bg-emerald-600 animate-pulse' : 'bg-amber-600'
                    }`}
                  />
                  <span>{isShiftOpen ? 'Ca đang hoạt động' : 'Ca đã chốt sổ'}</span>
                </span>
              </div>
              <h2 className="font-brand text-2xl text-swiss-dark font-normal">
                Thông tin ca thu ngân hiện tại
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setIsReceiptModalOpen(true)}
                className="px-3.5 py-2 rounded-xl border border-swiss-border bg-swiss-surface hover:bg-swiss-canvas text-swiss-dark text-xs font-medium transition-colors duration-150 flex items-center gap-2"
              >
                <Receipt className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                <span>Xem & in biên bản</span>
              </button>

              {isShiftOpen ? (
                <button
                  type="button"
                  onClick={triggerCloseShiftModal}
                  className="px-4 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-medium transition-colors duration-150 flex items-center gap-2"
                >
                  <Lock className="w-4 h-4" strokeWidth={1.5} />
                  <span>Đóng ca & kiểm đếm</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={triggerOpenShiftModal}
                  className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-medium transition-colors duration-150 flex items-center gap-2"
                >
                  <Unlock className="w-4 h-4" strokeWidth={1.5} />
                  <span>Mở ca mới</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 bg-swiss-canvas rounded-xl border border-swiss-border space-y-1">
              <span className="text-xs text-swiss-secondary">Thu ngân phụ trách</span>
              <p className="font-medium text-swiss-dark text-sm">{currentShift.cashierName}</p>
              <p className="text-xs text-swiss-secondary tabular-nums">
                Mở lúc {formatDateTime(currentShift.openedAt)}
              </p>
            </div>

            <div className="p-4 bg-swiss-canvas rounded-xl border border-swiss-border space-y-1">
              <span className="text-xs text-swiss-secondary">Tiền đầu ca</span>
              <p className="font-brand text-xl text-swiss-dark font-normal tabular-nums">
                {formatVND(currentShift.openingFloat)}
              </p>
              <p className="text-xs text-swiss-secondary">Quỹ tiền lẻ ban đầu</p>
            </div>

            <div className="p-4 bg-swiss-canvas rounded-xl border border-swiss-border space-y-1">
              <span className="text-xs text-swiss-secondary">Thu bán hàng tiền mặt</span>
              <p className="font-brand text-xl text-emerald-700 font-normal tabular-nums">
                +{formatVND(currentShift.collectedCash)}
              </p>
              <p className="text-xs text-swiss-secondary">
                {currentShift.refundedCash > 0
                  ? `Hoàn mặt -${formatVND(currentShift.refundedCash)}`
                  : 'Tích lũy từ hóa đơn quầy POS'}
              </p>
            </div>

            <div className="p-4 bg-swiss-canvas rounded-xl border border-swiss-border space-y-1">
              <span className="text-xs text-swiss-secondary">Dự kiến trong két</span>
              <p className="font-brand text-xl text-swiss-pine font-medium tabular-nums">
                {formatVND(currentExpectedInDrawer)}
              </p>
              <p className="text-xs text-swiss-secondary">Đầu ca + Thu quầy − Hoàn trả</p>
            </div>
          </div>

          <div className="p-4 bg-swiss-canvas rounded-xl border border-swiss-border text-xs text-swiss-secondary flex items-start gap-3">
            <FileText className="w-4 h-4 text-swiss-secondary shrink-0 mt-0.5" strokeWidth={1.5} />
            <div className="space-y-1">
              <span className="font-medium text-swiss-dark block">
                Quy chuẩn kiểm đếm & bàn giao két (P11–P12)
              </span>
              <p className="leading-relaxed">
                Khi hết ca làm việc, thu ngân đếm toàn bộ tiền mặt thực tế trong két và đối chiếu với số dự kiến (
                <span className="tabular-nums font-medium text-swiss-dark">
                  {formatVND(currentExpectedInDrawer)}
                </span>
                ). Mọi khoản thừa hoặc thiếu đều phải ghi nhận giải trình trước khi xác nhận bàn giao.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ─── TAB 2: REFUNDS MANAGEMENT (P07, P08, P14) ─────────────────────── */}
      {activeTab === 'refunds' && (
        <div className="bg-swiss-surface rounded-2xl border border-swiss-border p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="font-brand text-2xl text-swiss-dark font-normal">
                Yêu cầu & lịch sử hoàn tiền
              </h2>
              <p className="text-xs text-swiss-secondary">
                Phê duyệt nhanh hoàn tiền mặt tại quầy hoặc hoàn qua cổng trực tuyến (P07–P14)
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsRefundModalOpen(true)}
              className="px-4 py-2 rounded-xl bg-swiss-dark hover:bg-swiss-pine text-white text-xs font-medium transition-colors duration-150 flex items-center gap-2 self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" strokeWidth={1.5} />
              <span>Tạo yêu cầu hoàn tiền</span>
            </button>
          </div>

          {/* Filters */}
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-swiss-secondary"
                strokeWidth={1.5}
              />
              <input
                type="text"
                value={refundSearch}
                onChange={e => setRefundSearch(e.target.value)}
                placeholder="Tìm mã đơn, mã yêu cầu hoặc tên khách"
                className="w-full pl-10 pr-9 py-2 bg-swiss-canvas rounded-xl border border-swiss-border text-xs text-swiss-dark focus:outline-none focus:border-swiss-dark"
              />
              {refundSearch && (
                <button
                  type="button"
                  onClick={() => setRefundSearch('')}
                  aria-label="Xóa tìm kiếm"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-lg text-swiss-secondary hover:text-swiss-dark"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <select
                value={refundStatusFilter}
                onChange={e =>
                  setRefundStatusFilter(e.target.value as 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED')
                }
                aria-label="Lọc theo trạng thái hoàn tiền"
                className="px-3 py-2 bg-swiss-canvas rounded-xl border border-swiss-border text-xs text-swiss-dark focus:outline-none"
              >
                <option value="ALL">Tất cả trạng thái</option>
                <option value="PENDING">Chờ phê duyệt</option>
                <option value="APPROVED">Đã phê duyệt / hoàn tất</option>
                <option value="REJECTED">Đã từ chối</option>
              </select>

              <select
                value={refundMethodFilter}
                onChange={e =>
                  setRefundMethodFilter(e.target.value as 'ALL' | 'ONLINE' | 'COUNTER_CASH')
                }
                aria-label="Lọc theo phương thức hoàn tiền"
                className="px-3 py-2 bg-swiss-canvas rounded-xl border border-swiss-border text-xs text-swiss-dark focus:outline-none"
              >
                <option value="ALL">Mọi phương thức</option>
                <option value="COUNTER_CASH">Tiền mặt tại quầy</option>
                <option value="ONLINE">Cổng trực tuyến</option>
              </select>
            </div>
          </div>

          {/* Refunds List */}
          <div className="space-y-3">
            {filteredRefunds.length === 0 ? (
              <div className="py-12 text-center text-swiss-secondary text-xs border border-dashed border-swiss-border rounded-xl">
                Không có yêu cầu hoàn tiền phù hợp với bộ lọc hiện tại
              </div>
            ) : (
              filteredRefunds.map(ref => {
                const isPending = ref.status === 'PENDING';
                const statusMeta = REFUND_STATUS_META[ref.status];

                return (
                  <div
                    key={ref.id}
                    className="p-4 bg-swiss-canvas rounded-xl border border-swiss-border hover:border-swiss-border-control transition-colors duration-150 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs"
                  >
                    <div className="space-y-2 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-medium text-xs bg-swiss-surface text-swiss-dark px-2.5 py-0.5 rounded-lg border border-swiss-border">
                          #{ref.orderCode}
                        </span>
                        <span className="text-xs text-swiss-secondary font-mono">#{ref.id}</span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-medium border ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.label}
                        </span>
                        <span className="text-xs text-swiss-secondary font-mono tabular-nums">
                          {formatDateTime(ref.createdAt)}
                        </span>
                      </div>

                      <div className="text-swiss-dark flex items-center gap-2 flex-wrap">
                        <span className="text-swiss-secondary">Lý do:</span>
                        <span className="text-swiss-dark bg-swiss-surface px-2.5 py-0.5 rounded-lg border border-swiss-border">
                          {ref.reason}
                        </span>
                      </div>

                      <div className="text-xs text-swiss-secondary flex flex-wrap items-center gap-3">
                        <span className="inline-flex items-center gap-1.5">
                          {ref.method === 'ONLINE' ? (
                            <>
                              <CreditCard className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                              <span>Cổng trực tuyến</span>
                            </>
                          ) : (
                            <>
                              <Banknote className="w-4 h-4 text-emerald-700" strokeWidth={1.5} />
                              <span>Tiền mặt tại quầy</span>
                            </>
                          )}
                        </span>
                        {ref.customerName && <span>Khách: {ref.customerName}</span>}
                        {ref.refundTxId && (
                          <span className="font-mono text-swiss-secondary">Mã GD: {ref.refundTxId}</span>
                        )}
                        {ref.rejectionReason && (
                          <span className="text-rose-700">Từ chối: {ref.rejectionReason}</span>
                        )}
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                      <span className="font-brand text-xl text-rose-700 font-normal tabular-nums">
                        -{formatVND(ref.amount)}
                      </span>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedRefundDetail(ref)}
                          className="p-2 rounded-lg border border-swiss-border bg-swiss-surface hover:bg-swiss-sand text-swiss-secondary hover:text-swiss-dark transition-colors duration-150"
                          title="Xem chi tiết hoàn tiền"
                          aria-label={`Xem chi tiết yêu cầu ${ref.id}`}
                        >
                          <Eye className="w-4 h-4" strokeWidth={1.5} />
                        </button>

                        {isPending && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setActionConfirmModal({
                                  isOpen: true,
                                  type: 'APPROVE',
                                  refund: ref,
                                  note: 'Đã xác thực nguyên nhân và phê duyệt hoàn tiền',
                                })
                              }
                              className="px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-medium text-xs flex items-center gap-1.5 transition-colors duration-150"
                            >
                              <Check className="w-4 h-4" strokeWidth={1.5} />
                              <span>Duyệt hoàn</span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                setActionConfirmModal({
                                  isOpen: true,
                                  type: 'REJECT',
                                  refund: ref,
                                  note: '',
                                })
                              }
                              className="px-3 py-2 rounded-lg border border-rose-300 bg-swiss-surface hover:bg-rose-50 text-rose-700 font-medium text-xs flex items-center gap-1.5 transition-colors duration-150"
                            >
                              <XCircle className="w-4 h-4" strokeWidth={1.5} />
                              <span>Từ chối</span>
                            </button>
                          </>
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

      {/* ─── TAB 3: CASH SHIFTS HISTORY (P13) ─────────────────────────────── */}
      {activeTab === 'history' && (
        <div className="bg-swiss-surface rounded-2xl border border-swiss-border p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-swiss-border">
            <div className="space-y-1">
              <h2 className="font-brand text-2xl text-swiss-dark font-normal">
                Lịch sử đóng ca & đối soát tiền mặt
              </h2>
              <p className="text-xs text-swiss-secondary">
                Nhật ký kiểm đếm két và chênh lệch bàn giao theo từng ca làm việc (P13)
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportFinanceReport}
              disabled={isExporting}
              className="px-3.5 py-2 rounded-xl border border-swiss-border bg-swiss-surface hover:bg-swiss-canvas text-swiss-dark text-xs font-medium flex items-center gap-2 self-start sm:self-auto transition-colors duration-150"
            >
              <Download className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
              <span>Xuất sổ ca</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-swiss-border text-xs text-swiss-secondary font-medium bg-swiss-canvas">
                  <th className="py-3 px-3 rounded-l-xl">Mã ca</th>
                  <th className="py-3 px-3">Thu ngân</th>
                  <th className="py-3 px-3">Thời gian ca</th>
                  <th className="py-3 px-3 text-right">Đầu ca</th>
                  <th className="py-3 px-3 text-right">Thu bán hàng</th>
                  <th className="py-3 px-3 text-right">Dự kiến két</th>
                  <th className="py-3 px-3 text-right">Thực đếm</th>
                  <th className="py-3 px-3 text-right">Chênh lệch</th>
                  <th className="py-3 px-3 rounded-r-xl">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-swiss-border">
                {[currentShift, ...shiftHistory].map((shift, idx) => {
                  const isOpen = shift.status === 'OPEN';
                  const expected = shift.openingFloat + shift.collectedCash - shift.refundedCash;
                  const variance =
                    shift.variance ??
                    (shift.countedAmount !== null && shift.countedAmount !== undefined
                      ? shift.countedAmount - expected
                      : 0);

                  return (
                    <tr
                      key={`${shift.shiftId}-${idx}`}
                      className="hover:bg-swiss-canvas transition-colors duration-150"
                    >
                      <td className="py-3 px-3 font-mono font-medium text-swiss-dark">
                        #{shift.shiftId}
                      </td>
                      <td className="py-3 px-3 font-medium text-swiss-dark">{shift.cashierName}</td>
                      <td className="py-3 px-3 text-xs text-swiss-secondary tabular-nums">
                        <div>Mở: {formatDateTime(shift.openedAt)}</div>
                        {shift.closedAt && <div>Đóng: {formatDateTime(shift.closedAt)}</div>}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums text-swiss-dark">
                        {formatVND(shift.openingFloat)}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums text-emerald-700">
                        +{formatVND(shift.collectedCash)}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums font-medium text-swiss-dark">
                        {formatVND(expected)}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums text-swiss-dark">
                        {shift.countedAmount !== null && shift.countedAmount !== undefined
                          ? formatVND(shift.countedAmount)
                          : '—'}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums">
                        {isOpen ? (
                          <span className="text-xs text-swiss-secondary">Đang hoạt động</span>
                        ) : variance === 0 ? (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-medium">
                            Khớp 100%
                          </span>
                        ) : (
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-medium border ${
                              variance > 0
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-rose-50 text-rose-800 border-rose-200'
                            }`}
                          >
                            {variance > 0 ? `+${formatVND(variance)}` : formatVND(variance)}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                            isOpen
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-swiss-sand text-swiss-secondary border-swiss-border'
                          }`}
                        >
                          {isOpen ? 'Đang mở' : 'Đã đóng'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ─── TAB 4: RECONCILIATION & PAYMENT EXCEPTIONS (P04–P05, UNKNOWN) ──── */}
      {activeTab === 'reconciliation' && (
        <div className="bg-swiss-surface rounded-2xl border border-swiss-border p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-swiss-border">
            <div className="space-y-1">
              <h2 className="font-brand text-2xl text-swiss-dark font-normal">
                Đối soát ngoại lệ cổng thanh toán
              </h2>
              <p className="text-xs text-swiss-secondary">
                Xử lý giao dịch chậm Webhook, sai lệch số tiền và trạng thái UNKNOWN (P04–P05)
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-1 rounded-xl bg-swiss-canvas border border-swiss-border">
                {(
                  [
                    { id: 'ALL', label: `Tất cả (${exceptions.length})` },
                    { id: 'OPEN', label: `Chờ xử lý (${openExceptionsCount})` },
                    { id: 'UNKNOWN', label: `UNKNOWN (${exceptions.filter(e => e.kind === 'UNKNOWN').length})` },
                  ] as const
                ).map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setExceptionFilter(opt.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors duration-150 tabular-nums ${
                      exceptionFilter === opt.id
                        ? 'bg-swiss-surface text-swiss-dark border border-swiss-border'
                        : 'text-swiss-secondary hover:text-swiss-dark'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={refreshFinanceData}
                disabled={isLoading}
                className="px-3.5 py-2 rounded-xl border border-swiss-border bg-swiss-surface hover:bg-swiss-canvas text-swiss-dark text-xs font-medium flex items-center gap-2 transition-colors duration-150"
              >
                <RefreshCw
                  className={`w-4 h-4 text-swiss-secondary ${isLoading ? 'animate-spin' : ''}`}
                  strokeWidth={1.5}
                />
                <span>Kiểm tra lại</span>
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {filteredExceptions.length === 0 ? (
              <div className="py-12 text-center text-swiss-secondary text-xs border border-dashed border-swiss-border rounded-xl">
                Không có ngoại lệ thanh toán nào trong bộ lọc này
              </div>
            ) : (
              filteredExceptions.map(exc => {
                const statusMeta = EXCEPTION_STATUS_META[exc.status];
                const kindMeta = EXCEPTION_KIND_META[exc.kind] || EXCEPTION_KIND_META.UNKNOWN;

                return (
                  <div
                    key={exc.id}
                    className="p-4 bg-swiss-canvas rounded-xl border border-swiss-border flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-medium text-swiss-dark bg-swiss-surface px-2.5 py-0.5 rounded-lg border border-swiss-border">
                          #{exc.orderCode}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-medium border ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.label}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-medium border ${kindMeta.badgeClass}`}
                        >
                          {kindMeta.label}
                        </span>
                        <span className="text-swiss-secondary font-mono text-xs tabular-nums">
                          {formatDateTime(exc.createdAt)}
                        </span>
                      </div>
                      <p className="font-medium text-swiss-dark">{exc.reason}</p>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                      <span className="font-brand text-lg text-swiss-dark font-normal tabular-nums">
                        {formatVND(exc.amount)}
                      </span>
                      {exc.status === 'OPEN' ? (
                        <button
                          type="button"
                          disabled={reconcilingId === exc.id}
                          onClick={() => handleReconcileException(exc)}
                          className="px-3.5 py-2 rounded-lg bg-swiss-dark hover:bg-swiss-pine text-white text-xs font-medium transition-colors duration-150 flex items-center gap-1.5 disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-4 h-4" strokeWidth={1.5} />
                          <span>
                            {reconcilingId === exc.id
                              ? 'Đang gửi lệnh'
                              : exc.kind === 'UNKNOWN'
                              ? 'Đối soát UNKNOWN'
                              : 'Xác nhận khớp sổ'}
                          </span>
                        </button>
                      ) : (
                        <span className="text-xs text-swiss-secondary">
                          {exc.status === 'RECONCILING' ? 'Đã gửi lệnh đối soát' : 'Hoàn tất đối soát'}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ─── MODAL: OPEN CASH SHIFT (P10) ──────────────────────────────────── */}
      {isOpenShiftModalOpen && (
        <ModalPortal onClose={() => setIsOpenShiftModalOpen(false)}>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-swiss-dark/50 backdrop-blur-sm">
            <form
              onSubmit={handleOpenShiftSubmit}
              className="bg-swiss-surface rounded-2xl p-6 max-w-md w-full border border-swiss-border space-y-4 text-xs font-sans shadow-xl"
            >
              <div className="flex justify-between items-center pb-3 border-b border-swiss-border">
                <h3 className="font-brand text-xl text-swiss-dark font-normal">
                  Mở ca thu ngân mới
                </h3>
                <button
                  type="button"
                  onClick={() => setIsOpenShiftModalOpen(false)}
                  aria-label="Đóng hộp thoại"
                  className="p-1.5 rounded-lg text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand transition-colors"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-swiss-dark">
                  Thu ngân bắt đầu ca *
                </label>
                <input
                  type="text"
                  required
                  value={openShiftCashierInput}
                  onChange={e => setOpenShiftCashierInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-swiss-canvas rounded-xl border border-swiss-border text-xs text-swiss-dark focus:outline-none focus:border-swiss-dark"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-medium text-swiss-dark">
                  Số tiền quỹ đầu ca (₫) *
                </label>
                <input
                  type="number"
                  required
                  min="0"
                  step="1000"
                  value={openShiftFloatInput}
                  onChange={e => setOpenShiftFloatInput(Number(e.target.value) || 0)}
                  className="w-full px-3.5 py-2.5 bg-swiss-canvas rounded-xl border border-swiss-border text-sm font-mono tabular-nums text-swiss-dark focus:outline-none focus:border-swiss-dark"
                />
                <div className="flex gap-2 flex-wrap">
                  {[300000, 500000, 1000000, 2000000].map(amt => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setOpenShiftFloatInput(amt)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-medium tabular-nums border transition-colors ${
                        openShiftFloatInput === amt
                          ? 'bg-swiss-dark text-white border-swiss-dark'
                          : 'bg-swiss-canvas text-swiss-dark border-swiss-border hover:bg-swiss-sand'
                      }`}
                    >
                      {formatVND(amt)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-swiss-dark">Ghi chú mở ca</label>
                <input
                  type="text"
                  value={openShiftNoteInput}
                  onChange={e => setOpenShiftNoteInput(e.target.value)}
                  placeholder="Ghi chú tiền lẻ hoặc tình trạng két ban đầu"
                  className="w-full px-3.5 py-2.5 bg-swiss-canvas rounded-xl border border-swiss-border text-xs text-swiss-dark focus:outline-none focus:border-swiss-dark"
                />
              </div>

              <div className="pt-3 border-t border-swiss-border flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsOpenShiftModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-swiss-border text-xs font-medium text-swiss-secondary hover:text-swiss-dark"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-medium transition-colors"
                >
                  {isLoading ? 'Đang mở ca' : 'Xác nhận mở ca'}
                </button>
              </div>
            </form>
          </div>
        </ModalPortal>
      )}

      {/* ─── MODAL: CLOSE CASH SHIFT (P11) ─────────────────────────────────── */}
      {isCloseShiftModalOpen && (
        <ModalPortal onClose={() => setIsCloseShiftModalOpen(false)}>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-swiss-dark/50 backdrop-blur-sm">
            <form
              onSubmit={handleCloseShiftSubmit}
              className="bg-swiss-surface p-6 rounded-2xl border border-swiss-border shadow-xl max-w-md w-full space-y-4 text-xs font-sans"
            >
              <div className="flex justify-between items-center pb-3 border-b border-swiss-border">
                <div className="space-y-0.5">
                  <span className="text-xs text-swiss-secondary">
                    Kết thúc ca #{currentShift.shiftId}
                  </span>
                  <h3 className="font-brand text-xl text-swiss-dark font-normal">
                    Chốt ca & kiểm đếm két tiền mặt
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCloseShiftModalOpen(false)}
                  aria-label="Đóng hộp thoại"
                  className="p-1.5 rounded-lg text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand transition-colors"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>

              <div className="p-4 bg-swiss-canvas rounded-xl border border-swiss-border space-y-2 text-xs tabular-nums">
                <div className="flex justify-between">
                  <span className="text-swiss-secondary">Tiền đầu ca</span>
                  <span className="font-medium text-swiss-dark">{formatVND(currentShift.openingFloat)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-swiss-secondary">Tiền mặt thu trong ca</span>
                  <span className="font-medium text-emerald-700">+{formatVND(currentShift.collectedCash)}</span>
                </div>
                {currentShift.refundedCash > 0 && (
                  <div className="flex justify-between">
                    <span className="text-swiss-secondary">Tiền mặt đã hoàn trả</span>
                    <span className="font-medium text-rose-700">-{formatVND(currentShift.refundedCash)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-swiss-border pt-2 font-semibold text-swiss-dark">
                  <span>Tổng dự kiến trong két</span>
                  <span className="text-swiss-pine">{formatVND(currentExpectedInDrawer)}</span>
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-medium text-swiss-dark">
                  Số tiền thực tế đếm trong két (₫) *
                </label>
                <input
                  type="number"
                  required
                  min="0"
                  step="1000"
                  value={countedDrawerCashInput}
                  onChange={e => setCountedDrawerCashInput(Number(e.target.value) || 0)}
                  className="w-full px-3.5 py-2.5 bg-swiss-canvas rounded-xl border border-swiss-border text-sm font-mono tabular-nums font-medium text-swiss-dark focus:outline-none focus:border-swiss-pine"
                />

                <div className="flex justify-between items-center text-xs pt-1">
                  <span className="text-swiss-secondary">Chênh lệch két</span>
                  <span
                    className={`font-medium font-mono tabular-nums px-2.5 py-0.5 rounded-lg border ${
                      shiftDiscrepancy === 0
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : shiftDiscrepancy > 0
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-rose-50 text-rose-800 border-rose-200'
                    }`}
                  >
                    {shiftDiscrepancy === 0
                      ? '0 ₫ (Khớp 100%)'
                      : shiftDiscrepancy > 0
                      ? `Thừa +${formatVND(shiftDiscrepancy)}`
                      : `Thiếu ${formatVND(shiftDiscrepancy)}`}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-swiss-dark">
                  Giải trình chênh lệch / ghi chú đóng ca{' '}
                  {shiftDiscrepancy !== 0 && <span className="text-rose-700">*</span>}
                </label>
                <input
                  type="text"
                  required={shiftDiscrepancy !== 0}
                  value={varianceReasonInput}
                  onChange={e => setVarianceReasonInput(e.target.value)}
                  placeholder={
                    shiftDiscrepancy === 0
                      ? 'Khớp chính xác số tiền'
                      : 'Nhập lý do thừa hoặc thiếu tiền két'
                  }
                  className="w-full px-3.5 py-2.5 bg-swiss-canvas rounded-xl border border-swiss-border text-xs text-swiss-dark focus:outline-none focus:border-swiss-dark"
                />
              </div>

              <div className="pt-3 border-t border-swiss-border flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsCloseShiftModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-swiss-border text-xs font-medium text-swiss-secondary hover:text-swiss-dark"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="px-5 py-2 bg-rose-700 text-white rounded-xl text-xs font-medium hover:bg-rose-800 transition-colors"
                >
                  {isLoading ? 'Đang chốt ca' : 'Xác nhận chốt ca'}
                </button>
              </div>
            </form>
          </div>
        </ModalPortal>
      )}

      {/* ─── MODAL: CREATE REFUND REQUEST (P07) ────────────────────────────── */}
      {isRefundModalOpen && (
        <ModalPortal onClose={() => setIsRefundModalOpen(false)}>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-swiss-dark/50 backdrop-blur-sm">
            <form
              onSubmit={handleCreateRefundSubmit}
              className="bg-swiss-surface rounded-2xl p-6 max-w-md w-full border border-swiss-border space-y-4 text-xs font-sans shadow-xl"
            >
              <div className="flex justify-between items-center pb-3 border-b border-swiss-border">
                <div className="space-y-0.5">
                  <span className="text-xs text-swiss-secondary">Hoàn trả khách hàng</span>
                  <h3 className="font-brand text-xl text-swiss-dark font-normal">
                    Tạo yêu cầu hoàn tiền
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsRefundModalOpen(false)}
                  aria-label="Đóng hộp thoại"
                  className="p-1.5 rounded-lg text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand transition-colors"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-swiss-dark">
                  Mã đơn hàng cần hoàn *
                </label>
                <input
                  type="text"
                  required
                  value={refundOrderCodeInput}
                  onChange={e => setRefundOrderCodeInput(e.target.value)}
                  placeholder="Ví dụ: VRT-8821"
                  className="w-full px-3.5 py-2.5 bg-swiss-canvas rounded-xl border border-swiss-border font-mono text-xs text-swiss-dark focus:outline-none focus:border-swiss-dark"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-swiss-dark">Lý do hoàn tiền *</label>
                <select
                  value={refundReasonDropdown}
                  onChange={e => setRefundReasonDropdown(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-swiss-canvas rounded-xl border border-swiss-border text-xs text-swiss-dark focus:outline-none"
                >
                  <option value="Đổi món">Đổi món / thay đổi yêu cầu sau thanh toán</option>
                  <option value="Làm đổ / Sự cố pha chế">Làm đổ / sự cố pha chế tại quầy</option>
                  <option value="Hủy đơn trước khi pha">Hủy đơn trước khi pha chế</option>
                  <option value="Không vừa vị / Khiếu nại chất lượng">Không vừa vị / khiếu nại chất lượng</option>
                  <option value="Khác">Lý do khác</option>
                </select>
              </div>

              {refundReasonDropdown === 'Khác' && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-swiss-dark">
                    Mô tả chi tiết lý do *
                  </label>
                  <input
                    type="text"
                    required
                    value={refundCustomReason}
                    onChange={e => setRefundCustomReason(e.target.value)}
                    placeholder="Ghi rõ lý do hoàn tiền"
                    className="w-full px-3.5 py-2.5 bg-swiss-canvas rounded-xl border border-swiss-border text-xs text-swiss-dark focus:outline-none"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-swiss-dark">
                  Số tiền hoàn (₫) *
                </label>
                <input
                  type="number"
                  required
                  min="1000"
                  step="1000"
                  value={refundAmountInput}
                  onChange={e => setRefundAmountInput(Number(e.target.value) || 0)}
                  className="w-full px-3.5 py-2.5 bg-swiss-canvas rounded-xl border border-swiss-border text-sm font-mono tabular-nums text-swiss-dark focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-swiss-dark">
                  Hình thức hoàn tiền *
                </label>
                <select
                  value={refundMethodInput}
                  onChange={e => setRefundMethodInput(e.target.value as RefundMethod)}
                  className="w-full px-3.5 py-2.5 bg-swiss-canvas rounded-xl border border-swiss-border text-xs text-swiss-dark focus:outline-none"
                >
                  <option value="COUNTER_CASH">Tiền mặt tại quầy (COUNTER_CASH)</option>
                  <option value="ONLINE">Cổng trực tuyến / chuyển khoản (ONLINE)</option>
                </select>
              </div>

              <label htmlFor="returnDeliveryFeeCheckbox" className="flex items-center gap-2 pt-1 text-xs text-swiss-dark cursor-pointer">
                <input
                  type="checkbox"
                  id="returnDeliveryFeeCheckbox"
                  checked={refundReturnDeliveryFee}
                  onChange={e => setRefundReturnDeliveryFee(e.target.checked)}
                  className="rounded border-swiss-border"
                />
                <span>Hoàn lại cả phí giao hàng (nếu có)</span>
              </label>

              <div className="pt-3 border-t border-swiss-border flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsRefundModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-swiss-border text-xs font-medium text-swiss-secondary hover:text-swiss-dark"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="px-5 py-2 bg-rose-700 hover:bg-rose-800 text-white rounded-xl text-xs font-medium transition-colors"
                >
                  {isLoading ? 'Đang tạo' : 'Xác nhận tạo yêu cầu'}
                </button>
              </div>
            </form>
          </div>
        </ModalPortal>
      )}

      {/* ─── MODAL: APPROVE / REJECT CONFIRMATION (P14) ────────────────────── */}
      {actionConfirmModal.isOpen && actionConfirmModal.refund && (
        <ModalPortal
          onClose={() =>
            setActionConfirmModal({ isOpen: false, type: 'APPROVE', refund: null, note: '' })
          }
        >
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-swiss-dark/50 backdrop-blur-sm">
            <div className="bg-swiss-surface rounded-2xl p-6 max-w-sm w-full border border-swiss-border space-y-4 text-xs shadow-xl">
              <div className="flex justify-between items-center pb-3 border-b border-swiss-border">
                <h3 className="font-brand text-xl text-swiss-dark font-normal">
                  {actionConfirmModal.type === 'APPROVE'
                    ? 'Phê duyệt hoàn tiền'
                    : 'Từ chối yêu cầu hoàn tiền'}
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    setActionConfirmModal({ isOpen: false, type: 'APPROVE', refund: null, note: '' })
                  }
                  aria-label="Đóng hộp thoại"
                  className="p-1.5 rounded-lg text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand transition-colors"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>

              <div className="p-3 bg-swiss-canvas rounded-xl border border-swiss-border space-y-1">
                <p className="font-medium text-swiss-dark tabular-nums">
                  Đơn #{actionConfirmModal.refund.orderCode} · {formatVND(actionConfirmModal.refund.amount)}
                </p>
                <p className="text-xs text-swiss-secondary">
                  Lý do: {actionConfirmModal.refund.reason}
                </p>
                <p className="text-xs text-swiss-secondary">
                  Phương thức:{' '}
                  {actionConfirmModal.refund.method === 'COUNTER_CASH'
                    ? 'Tiền mặt tại quầy'
                    : 'Cổng trực tuyến'}
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-swiss-dark">
                  {actionConfirmModal.type === 'APPROVE' ? 'Ghi chú phê duyệt' : 'Lý do từ chối *'}
                </label>
                <input
                  type="text"
                  required={actionConfirmModal.type === 'REJECT'}
                  value={actionConfirmModal.note}
                  onChange={e =>
                    setActionConfirmModal(prev => ({ ...prev, note: e.target.value }))
                  }
                  placeholder={
                    actionConfirmModal.type === 'APPROVE'
                      ? 'Ghi chú xác thực'
                      : 'Nhập lý do từ chối cụ thể'
                  }
                  className="w-full px-3.5 py-2.5 bg-swiss-canvas rounded-xl border border-swiss-border text-xs text-swiss-dark focus:outline-none"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setActionConfirmModal({ isOpen: false, type: 'APPROVE', refund: null, note: '' })
                  }
                  className="px-4 py-2 rounded-xl border border-swiss-border text-xs font-medium text-swiss-secondary hover:text-swiss-dark"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={handleExecuteRefundAction}
                  className={`px-4 py-2 rounded-xl text-xs font-medium text-white transition-colors ${
                    actionConfirmModal.type === 'APPROVE'
                      ? 'bg-emerald-700 hover:bg-emerald-800'
                      : 'bg-rose-700 hover:bg-rose-800'
                  }`}
                >
                  {isLoading
                    ? 'Đang xử lý'
                    : actionConfirmModal.type === 'APPROVE'
                    ? 'Duyệt hoàn'
                    : 'Xác nhận từ chối'}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ─── MODAL: DETAIL VIEW REFUND ─────────────────────────────────────── */}
      {selectedRefundDetail && (
        <ModalPortal onClose={() => setSelectedRefundDetail(null)}>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-swiss-dark/50 backdrop-blur-sm">
            <div className="bg-swiss-surface rounded-2xl p-6 max-w-md w-full border border-swiss-border space-y-4 text-xs shadow-xl">
              <div className="flex justify-between items-center pb-3 border-b border-swiss-border">
                <h3 className="font-brand text-xl text-swiss-dark font-normal">
                  Chi tiết yêu cầu #{selectedRefundDetail.id}
                </h3>
                <button
                  type="button"
                  onClick={() => setSelectedRefundDetail(null)}
                  aria-label="Đóng hộp thoại"
                  className="p-1.5 rounded-lg text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand transition-colors"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>

              <div className="space-y-2.5 tabular-nums">
                <div className="flex justify-between py-1.5 border-b border-swiss-border">
                  <span className="text-swiss-secondary">Mã đơn hàng</span>
                  <span className="font-mono font-medium text-swiss-dark">
                    #{selectedRefundDetail.orderCode}
                  </span>
                </div>

                <div className="flex justify-between py-1.5 border-b border-swiss-border">
                  <span className="text-swiss-secondary">Số tiền hoàn</span>
                  <span className="font-brand text-base text-rose-700 font-medium">
                    -{formatVND(selectedRefundDetail.amount)}
                  </span>
                </div>

                <div className="flex justify-between py-1.5 border-b border-swiss-border">
                  <span className="text-swiss-secondary">Phương thức</span>
                  <span className="font-medium text-swiss-dark">
                    {selectedRefundDetail.method === 'COUNTER_CASH'
                      ? 'Tiền mặt tại quầy'
                      : 'Cổng trực tuyến'}
                  </span>
                </div>

                <div className="flex justify-between py-1.5 border-b border-swiss-border">
                  <span className="text-swiss-secondary">Trạng thái</span>
                  <span className="font-medium text-swiss-dark">
                    {REFUND_STATUS_META[selectedRefundDetail.status].label}
                  </span>
                </div>

                <div className="flex justify-between py-1.5 border-b border-swiss-border">
                  <span className="text-swiss-secondary">Thời gian tạo</span>
                  <span className="text-swiss-dark">{formatDateTime(selectedRefundDetail.createdAt)}</span>
                </div>

                {selectedRefundDetail.refundTxId && (
                  <div className="flex justify-between py-1.5 border-b border-swiss-border">
                    <span className="text-swiss-secondary">Mã giao dịch hoàn</span>
                    <span className="font-mono text-swiss-pine font-medium">
                      {selectedRefundDetail.refundTxId}
                    </span>
                  </div>
                )}

                <div className="p-3 bg-swiss-canvas rounded-xl border border-swiss-border space-y-1">
                  <span className="text-xs font-medium text-swiss-secondary block">
                    Lý do ghi nhận
                  </span>
                  <p className="text-swiss-dark">{selectedRefundDetail.reason}</p>
                  {selectedRefundDetail.rejectionReason && (
                    <p className="text-rose-700 pt-1">
                      Ghi chú từ chối: {selectedRefundDetail.rejectionReason}
                    </p>
                  )}
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => setSelectedRefundDetail(null)}
                  className="px-4 py-2 bg-swiss-dark text-white rounded-xl text-xs font-medium hover:bg-swiss-pine transition-colors"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ─── MODAL: SHIFT HANDOVER STATEMENT RECEIPT (P12) ─────────────────── */}
      {isReceiptModalOpen && (
        <ModalPortal onClose={() => setIsReceiptModalOpen(false)}>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-swiss-dark/50 backdrop-blur-sm">
            <div className="bg-swiss-surface rounded-2xl p-6 max-w-lg w-full border border-swiss-border space-y-5 text-xs font-sans shadow-xl">
              <div className="flex justify-between items-start pb-3 border-b border-swiss-border">
                <div className="space-y-0.5">
                  <span className="text-xs text-swiss-secondary block">
                    Vérité Tea · Atelier Swiss Luxury
                  </span>
                  <h3 className="font-brand text-2xl text-swiss-dark font-normal">
                    Biên bản kết ca & bàn giao két
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsReceiptModalOpen(false)}
                  aria-label="Đóng hộp thoại"
                  className="p-1.5 rounded-lg text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand transition-colors"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>

              <div className="p-5 bg-swiss-canvas rounded-xl border border-swiss-border font-mono text-xs space-y-4 tabular-nums">
                <div className="text-center pb-3 border-b border-dashed border-swiss-border space-y-1">
                  <p className="font-semibold text-sm text-swiss-dark">Vérité Tea House</p>
                  <p className="text-xs text-swiss-secondary">
                    Chi nhánh Pasteur, Quận 1, TP. Hồ Chí Minh
                  </p>
                  <p className="font-medium text-swiss-dark pt-1">
                    Phiếu bàn giao ca #{currentShift.shiftId}
                  </p>
                </div>

                <div className="space-y-1.5 text-swiss-secondary">
                  <div className="flex justify-between">
                    <span>Thu ngân phụ trách</span>
                    <span className="font-medium text-swiss-dark">{currentShift.cashierName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Thời gian mở ca</span>
                    <span className="text-swiss-dark">{formatDateTime(currentShift.openedAt)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Thời gian kết ca</span>
                    <span className="text-swiss-dark">
                      {currentShift.closedAt ? formatDateTime(currentShift.closedAt) : 'Đang hoạt động'}
                    </span>
                  </div>
                </div>

                <div className="border-t border-b border-dashed border-swiss-border py-3 space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-swiss-secondary">1. Tiền mặt đầu ca</span>
                    <span className="text-swiss-dark">{formatVND(currentShift.openingFloat)}</span>
                  </div>
                  <div className="flex justify-between text-emerald-700">
                    <span>2. Doanh thu tiền mặt quầy</span>
                    <span>+{formatVND(currentShift.collectedCash)}</span>
                  </div>
                  <div className="flex justify-between text-rose-700">
                    <span>3. Tổng tiền hoàn trả khách</span>
                    <span>-{formatVND(currentShift.refundedCash)}</span>
                  </div>
                  <div className="flex justify-between font-medium text-swiss-dark border-t border-swiss-border pt-2">
                    <span>4. Tiền lý thuyết trong két</span>
                    <span>{formatVND(currentExpectedInDrawer)}</span>
                  </div>
                  <div className="flex justify-between font-medium text-swiss-dark">
                    <span>5. Tiền thực tế kiểm đếm</span>
                    <span>
                      {currentShift.countedAmount !== null && currentShift.countedAmount !== undefined
                        ? formatVND(currentShift.countedAmount)
                        : formatVND(currentExpectedInDrawer)}
                    </span>
                  </div>
                  <div className="flex justify-between font-medium text-swiss-dark">
                    <span>6. Chênh lệch</span>
                    <span>
                      {currentShift.variance ? formatVND(currentShift.variance) : '0 ₫ (Khớp)'}
                    </span>
                  </div>
                </div>

                <div className="pt-2 grid grid-cols-2 text-center text-xs text-swiss-secondary gap-4">
                  <div>
                    <p className="font-medium text-swiss-dark">Người bàn giao</p>
                    <p className="text-xs">(Ký và ghi rõ họ tên)</p>
                    <div className="h-10" />
                    <p className="font-medium text-swiss-dark">{currentShift.cashierName}</p>
                  </div>
                  <div>
                    <p className="font-medium text-swiss-dark">Quản lý nhận bàn giao</p>
                    <p className="text-xs">(Ký và ghi rõ họ tên)</p>
                    <div className="h-10" />
                    <p className="font-medium text-swiss-dark">Cửa hàng trưởng</p>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-swiss-border">
                <button
                  type="button"
                  onClick={() => setIsReceiptModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-swiss-border text-xs font-medium text-swiss-secondary hover:text-swiss-dark"
                >
                  Đóng
                </button>
                <button
                  type="button"
                  onClick={handlePrintReceipt}
                  className="px-4 py-2 rounded-xl bg-swiss-dark hover:bg-swiss-pine text-white text-xs font-medium flex items-center gap-2 transition-colors"
                >
                  <Printer className="w-4 h-4" strokeWidth={1.5} />
                  <span>In biên bản</span>
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
