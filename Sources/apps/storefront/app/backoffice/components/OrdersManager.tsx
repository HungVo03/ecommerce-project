'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  ShoppingBag,
  Search,
  Filter,
  Eye,
  CheckCircle,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Printer,
  Trash2,
  X,
  RefreshCw,
  Truck,
  Phone,
  User,
  MapPin,
  Ban,
  Coffee,
  DollarSign,
  Sparkles,
  CreditCard
} from 'lucide-react';
import { apiRequest, generateUUID } from '../../../lib/api';
import ModalPortal from '@/components/ModalPortal';

export type OrderStatusTab = 'ALL' | 'QUEUED' | 'PREPARING' | 'READY' | 'COMPLETED' | 'CANCELLED';
export type OrderChannelFilter = 'ALL' | 'WEB' | 'POS';

export interface OrderUnit {
  unitId: string;
  productName: string;
  variantName?: string;
  size?: string;
  sugar?: string;
  ice?: string;
  toppings?: string[];
  optionsSummary?: string;
  price: number;
  status: 'QUEUED' | 'PREPARING' | 'READY' | 'COMPLETED' | 'CANCELLED';
  refundableAmount?: number;
  note?: string;
}

export interface OrderItem {
  id: string;
  code: string;
  customer: string;
  customerPhone?: string;
  customerEmail?: string;
  channel: 'WEB' | 'POS';
  itemsCount: number;
  total: number;
  subtotalVnd?: number;
  discountVnd?: number;
  deliveryFeeVnd?: number;
  couponCode?: string | null;
  paymentStatus: 'PAID' | 'UNPAID' | 'DUE' | 'REFUNDED' | 'PARTIALLY_REFUNDED';
  paymentMethod?: string;
  prepStatus: 'QUEUED' | 'PENDING' | 'PREPARING' | 'READY' | 'COMPLETED' | 'CANCELLED';
  fulfillmentStatus: 'PENDING' | 'PREPARING' | 'READY' | 'HANDED_TO_COURIER' | 'DELIVERED' | 'CANCELLED' | 'COMPLETED';
  deliveryAddress?: {
    recipientName?: string;
    phone?: string;
    street?: string;
    line1?: string;
    ward?: string;
    district?: string;
    city?: string;
    fullAddress?: string;
  } | string | null;
  notes?: string;
  createdAt: string;
  version: number;
  units?: OrderUnit[];
}

export interface OrdersManagerProps {
  csrfToken?: string;
  onNotification?: (msg: string, type?: 'success' | 'error' | 'info') => void;
  embedded?: boolean;
  compactSplit?: boolean;
  refreshSignal?: number;
  externalStatusTab?: OrderStatusTab;
  onStatusTabChange?: (tab: OrderStatusTab) => void;
  openOrderCodeSignal?: { code: string; seq: number } | null;
  onOrdersLoaded?: (orders: OrderItem[]) => void;
  onOrderMutated?: () => void;
  activeKdsFilterOrderId?: string | null;
  onToggleKdsOrderFilter?: (orderId: string | null, orderCode?: string) => void;
}

const INITIAL_ORDERS: OrderItem[] = [
  {
    id: 'ord_1',
    code: 'VRT-8821',
    customer: 'Hoàng Long',
    customerPhone: '0901234567',
    customerEmail: 'hoanglong@gmail.com',
    itemsCount: 2,
    total: 146000,
    paymentStatus: 'PAID',
    paymentMethod: 'ONLINE_VIETQR',
    prepStatus: 'PREPARING',
    fulfillmentStatus: 'PENDING',
    channel: 'WEB',
    createdAt: '2026-11-21T10:15:00Z',
    version: 2,
    deliveryAddress: {
      recipientName: 'Hoàng Long',
      phone: '0901234567',
      fullAddress: 'Tòa Landmark 81, P.22, Q.Bình Thạnh, TP.HCM'
    },
    notes: 'Giao lên sảnh lễ tân tầng trệt, vui lòng gọi trước 5 phút.',
    units: [
      {
        unitId: 'unit_8821_1',
        productName: 'Trà Ô Long Sen Vàng Tuyết Sơn',
        variantName: 'Size L (500ml)',
        size: 'L',
        sugar: '50% đường đá phèn',
        ice: '70% đá sạch tuyết',
        toppings: ['Thạch Hạt Sen Tây Hồ', 'Kem Tuyết Macchiato'],
        optionsSummary: '50% đường · 70% đá · Thạch Sen, Kem Tuyết',
        price: 78000,
        status: 'PREPARING',
        refundableAmount: 78000
      },
      {
        unitId: 'unit_8821_2',
        productName: 'Trà Sữa Thiết Quan Âm Nướng Khói',
        variantName: 'Size M (380ml)',
        size: 'M',
        sugar: '70% đường mía nâu',
        ice: '50% đá',
        toppings: ['Trân Châu Trắng Ô Long'],
        optionsSummary: '70% đường · 50% đá · Trân Châu Trắng',
        price: 68000,
        status: 'PREPARING',
        refundableAmount: 68000
      }
    ]
  },
  {
    id: 'ord_2',
    code: 'VRT-8825',
    customer: 'Khách Lẻ Quầy (POS)',
    customerPhone: '0988776655',
    itemsCount: 1,
    total: 68000,
    paymentStatus: 'PAID',
    paymentMethod: 'COUNTER_CASH',
    prepStatus: 'QUEUED',
    fulfillmentStatus: 'PENDING',
    channel: 'POS',
    createdAt: '2026-11-21T10:28:00Z',
    version: 1,
    notes: 'Dùng tại chỗ - Bàn 04 khu vườn Zen',
    units: [
      {
        unitId: 'unit_8825_1',
        productName: 'Bạch Trà Shan Tuyết Cổ Thụ Nóng',
        variantName: 'Size Standard (Ấm Thủy Tinh)',
        size: 'Standard',
        sugar: 'Không đường (Nguyên vị)',
        ice: 'Nóng 85°C',
        toppings: [],
        optionsSummary: 'Nóng · Không đường · Trà ấm',
        price: 68000,
        status: 'QUEUED',
        refundableAmount: 68000
      }
    ]
  },
  {
    id: 'ord_3',
    code: 'VRT-8819',
    customer: 'Lê Minh',
    customerPhone: '0918765432',
    itemsCount: 3,
    total: 189000,
    paymentStatus: 'PAID',
    paymentMethod: 'ONLINE_VNPAY',
    prepStatus: 'READY',
    fulfillmentStatus: 'READY',
    channel: 'WEB',
    createdAt: '2026-11-21T09:40:00Z',
    version: 3,
    deliveryAddress: {
      recipientName: 'Lê Minh',
      phone: '0918765432',
      fullAddress: '128 Điện Biên Phủ, P.Đa Kao, Quận 1, TP.HCM'
    },
    notes: 'Shipper Be/Ahamove sắp nhận hàng.',
    units: [
      {
        unitId: 'unit_8819_1',
        productName: 'Hồng Trà Đỉnh Bách Thảo Nắp Mây',
        variantName: 'Size L',
        size: 'L',
        sugar: '30% đường',
        ice: '100% đá riêng',
        toppings: ['Kem Sữa Phô Mai Vân Nam'],
        optionsSummary: '30% đường · Đá riêng · Kem Phô Mai',
        price: 65000,
        status: 'READY',
        refundableAmount: 65000
      },
      {
        unitId: 'unit_8819_2',
        productName: 'Trà Ô Long Sen Vàng Tuyết Sơn',
        variantName: 'Size M',
        size: 'M',
        sugar: '50% đường',
        ice: '70% đá',
        toppings: ['Thạch Hạt Sen'],
        optionsSummary: '50% đường · 70% đá · Thạch Sen',
        price: 62000,
        status: 'READY',
        refundableAmount: 62000
      },
      {
        unitId: 'unit_8819_3',
        productName: 'Trà Xanh Búp Non Hà Giang',
        variantName: 'Size L',
        size: 'L',
        sugar: '100% đường thanh mát',
        ice: '50% đá',
        toppings: ['Nha Đam Đường Phèn'],
        optionsSummary: '100% đường · 50% đá · Nha Đam',
        price: 62000,
        status: 'READY',
        refundableAmount: 62000
      }
    ]
  },
  {
    id: 'ord_4',
    code: 'VRT-8815',
    customer: 'Đặng Thu Hằng',
    customerPhone: '0933445566',
    itemsCount: 1,
    total: 58000,
    paymentStatus: 'PAID',
    paymentMethod: 'ONLINE_MOMO',
    prepStatus: 'COMPLETED',
    fulfillmentStatus: 'DELIVERED',
    channel: 'WEB',
    createdAt: '2026-11-21T08:50:00Z',
    version: 4,
    deliveryAddress: {
      recipientName: 'Thu Hằng',
      phone: '0933445566',
      fullAddress: '24 Nguyễn Huệ, P.Bến Nghé, Quận 1, TP.HCM'
    },
    notes: 'Đã giao thành công cho khách hàng.',
    units: [
      {
        unitId: 'unit_8815_1',
        productName: 'Trà Ô Long Hương Bưởi Đoan Hùng',
        variantName: 'Size M (380ml)',
        size: 'M',
        sugar: '50% mật ong hoa vải',
        ice: '70% đá tuyết',
        toppings: ['Tép Bưởi Hồng Tươi'],
        optionsSummary: '50% mật ong · 70% đá · Tép bưởi tươi',
        price: 58000,
        status: 'COMPLETED',
        refundableAmount: 0
      }
    ]
  },
  {
    id: 'ord_5',
    code: 'VRT-8810',
    customer: 'Trần Quốc Tuấn',
    customerPhone: '0945112233',
    itemsCount: 2,
    total: 130000,
    paymentStatus: 'REFUNDED',
    paymentMethod: 'COUNTER_CASH',
    prepStatus: 'CANCELLED',
    fulfillmentStatus: 'CANCELLED',
    channel: 'POS',
    createdAt: '2026-11-21T08:20:00Z',
    version: 2,
    notes: 'Khách bận việc đột xuất cần rời đi, đã hoàn tiền mặt tại quầy.',
    units: [
      {
        unitId: 'unit_8810_1',
        productName: 'Trà Sữa Thiết Quan Âm Nướng Khói',
        variantName: 'Size L',
        size: 'L',
        sugar: '50% đường',
        ice: '50% đá',
        toppings: ['Trân Châu Trắng'],
        optionsSummary: '50% đường · 50% đá',
        price: 65000,
        status: 'CANCELLED',
        refundableAmount: 65000
      },
      {
        unitId: 'unit_8810_2',
        productName: 'Trà Sữa Thiết Quan Âm Nướng Khói',
        variantName: 'Size L',
        size: 'L',
        sugar: '70% đường',
        ice: '100% đá',
        toppings: ['Trân Châu Trắng'],
        optionsSummary: '70% đường · 100% đá',
        price: 65000,
        status: 'CANCELLED',
        refundableAmount: 65000
      }
    ]
  }
];

export default function OrdersManager({
  csrfToken,
  onNotification,
  embedded = false,
  compactSplit = false,
  refreshSignal = 0,
  externalStatusTab,
  onStatusTabChange,
  openOrderCodeSignal,
  onOrdersLoaded,
  onOrderMutated,
  activeKdsFilterOrderId,
  onToggleKdsOrderFilter
}: OrdersManagerProps) {
  // State
  const [orders, setOrders] = useState<OrderItem[]>(INITIAL_ORDERS);
  const [loading, setLoading] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [internalStatusTab, setInternalStatusTab] = useState<OrderStatusTab>('ALL');
  const statusTab = externalStatusTab ?? internalStatusTab;
  const setStatusTab = useCallback(
    (tab: OrderStatusTab) => {
      setInternalStatusTab(tab);
      onStatusTabChange?.(tab);
    },
    [onStatusTabChange]
  );
  const [channelFilter, setChannelFilter] = useState<OrderChannelFilter>('ALL');

  // Detail Modal
  const [selectedOrder, setSelectedOrder] = useState<OrderItem | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState<boolean>(false);

  // Cancellation Modal for Order or Unit
  const [cancelModalState, setCancelModalState] = useState<{
    isOpen: boolean;
    orderId: string;
    unitId?: string;
    productName?: string;
    refundableAmount?: number;
    reason: string;
    isSubmitting: boolean;
  }>({
    isOpen: false,
    orderId: '',
    reason: 'Khách yêu cầu hủy ly trước khi pha',
    isSubmitting: false
  });

  // Receipt Modal (Simulation)
  const [receiptOrder, setReceiptOrder] = useState<OrderItem | null>(null);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState<boolean>(false);

  // Action Loading tracking
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  const notify = useCallback(
    (msg: string, type: 'success' | 'error' | 'info' = 'info') => {
      if (onNotification) {
        onNotification(msg, type);
      } else {
        alert(msg);
      }
    },
    [onNotification]
  );

  // 1. Fetch orders from API
  const fetchOrders = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ items: any[]; nextCursor?: string }>('/api/v1/orders');
      if (res.ok && res.data && Array.isArray(res.data.items)) {
        const mapped: OrderItem[] = res.data.items.map((o: any, idx: number) => {
          const contact = o.contact || {};
          const isPos = o.channel === 'POS';
          const defaultCustomer = isPos ? 'Khách Lẻ Quầy (POS)' : 'Khách Vãng Lai (Web)';
          const customerName = contact.name || o.customer || defaultCustomer;
          const customerPhone = contact.phone || o.customerPhone || '';
          const rawPrep = o.prepStatus || o.preparationStatus;
          const normalizedPrep =
            o.orderStatus === 'CANCELLED'
              ? 'CANCELLED'
              : rawPrep === 'STARTED'
                ? 'PREPARING'
                : (rawPrep || 'QUEUED');

          return {
            id: o.orderId || o.id || `ord_${idx}`,
            code: o.orderCode || (o.id ? `VRT-${o.id.slice(0, 6).toUpperCase()}` : `VRT-${8800 + idx}`),
            customer: customerName,
            customerPhone,
            customerEmail: contact.email || '',
            itemsCount: o.unitsCount || o.itemsCount || (o.units ? o.units.length : 1),
            total: o.total ?? o.totalVnd ?? (o.total_vnd ? parseInt(o.total_vnd, 10) : 0),
            subtotalVnd: o.subtotalVnd,
            discountVnd: o.discountVnd,
            deliveryFeeVnd: o.deliveryFeeVnd,
            couponCode: o.couponCode ?? null,
            paymentStatus: o.paymentStatus || 'DUE',
            paymentMethod: o.paymentMethod || (isPos ? 'COUNTER_CASH' : 'ONLINE_VIETQR'),
            prepStatus: normalizedPrep,
            fulfillmentStatus: o.fulfillmentStatus || (o.orderStatus === 'COMPLETED' ? 'COMPLETED' : 'PENDING'),
            channel: (o.channel as 'WEB' | 'POS') || 'WEB',
            createdAt: o.createdAt || new Date().toISOString(),
            version: o.version || 1,
            deliveryAddress: o.deliveryAddress ?? null,
            notes: o.notes || '',
            units: Array.isArray(o.units)
              ? o.units.map((u: any, uIdx: number) => ({
                  unitId: u.unitId || u.id || `unit_${idx}_${uIdx}`,
                  productName: u.productName || u.product_name || 'Đồ Uống VÉRITÉ',
                  variantName: u.variantName || u.size || 'Size Tiêu Chuẩn',
                  size: u.size || 'M',
                  sugar: u.sugar,
                  ice: u.ice,
                  toppings: Array.isArray(u.toppings) ? u.toppings : [],
                  optionsSummary: u.optionsSummary || u.optionSummary || u.note || 'Tiêu chuẩn',
                  price: Number(u.priceSnapshot ?? u.price ?? 0),
                  status: u.status || 'QUEUED',
                  refundableAmount: Number(u.refundableAmount ?? u.priceSnapshot ?? u.price ?? 0),
                  note: u.note || ''
                }))
              : undefined
          };
        });
        setOrders(mapped);
      }
    } catch (err) {
      console.warn('[OrdersManager] Offline or API error, keeping state:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders, refreshSignal]);

  useEffect(() => {
    onOrdersLoaded?.(orders);
  }, [orders, onOrdersLoaded]);

  useEffect(() => {
    if (!openOrderCodeSignal?.code) return;
    const target = orders.find(
      o => o.code.toLowerCase() === openOrderCodeSignal.code.toLowerCase() || o.id === openOrderCodeSignal.code
    );
    if (target) {
      void handleOpenDetail(target);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openOrderCodeSignal]);

  // 2. Open Order Details (Fetch deep details if needed)
  const handleOpenDetail = async (order: OrderItem) => {
    setSelectedOrder(order);
    setIsDetailModalOpen(true);

    // Call API /api/v1/orders/:orderId to fetch fresh details
    try {
      const res = await apiRequest<any>(`/api/v1/orders/${order.id}`);
      if (res.ok && res.data) {
        const d = res.data;
        const contact = d.contact || {};
        const isPos = (d.channel || order.channel) === 'POS';
        const defaultCustomer = isPos ? 'Khách Lẻ Quầy (POS)' : 'Khách Vãng Lai (Web)';
        const mappedUnits: OrderUnit[] = Array.isArray(d.units) && d.units.length > 0
          ? d.units.map((u: any, idx: number) => ({
              unitId: u.unitId || u.id || `unit_${idx}`,
              productName: u.productName || u.product_name || 'Đồ uống tuyển chọn',
              variantName: u.variantName || 'Size Chuẩn',
              size: u.size || '',
              sugar: u.sugar,
              ice: u.ice,
              toppings: Array.isArray(u.toppings) ? u.toppings : [],
              optionsSummary: u.optionsSummary || u.note || (u.price_snapshot?.optionsSummary as string) || 'Tiêu chuẩn',
              price: Number(u.priceSnapshot ?? u.price ?? (u.price_snapshot?.unitPrice as number) ?? u.refundableAmount ?? 0),
              status: u.status || 'QUEUED',
              refundableAmount: Number(u.refundableAmount ?? u.priceSnapshot ?? 0),
              note: u.note || ''
            }))
          : (order.units && order.units.length > 0 ? order.units : []);

        const rawPrep = d.preparationStatus || d.orderStatus || d.status;
        const normalizedPrep =
          d.orderStatus === 'CANCELLED'
            ? 'CANCELLED'
            : rawPrep === 'STARTED'
              ? 'PREPARING'
              : (rawPrep || order.prepStatus);

        const updatedOrder: OrderItem = {
          ...order,
          version: d.version ?? order.version,
          customer: contact.name || order.customer || defaultCustomer,
          customerPhone: contact.phone || order.customerPhone || '',
          customerEmail: contact.email || order.customerEmail || '',
          deliveryAddress: d.deliveryAddress !== undefined ? d.deliveryAddress : order.deliveryAddress,
          itemsCount: mappedUnits.length || order.itemsCount,
          total: d.totalVnd ?? (d.total_vnd ? parseInt(d.total_vnd, 10) : (d.amountDue ?? d.total ?? order.total)),
          subtotalVnd: d.subtotalVnd ?? order.subtotalVnd,
          discountVnd: d.discountVnd ?? order.discountVnd,
          deliveryFeeVnd: d.deliveryFeeVnd ?? order.deliveryFeeVnd,
          couponCode: d.couponCode ?? order.couponCode,
          paymentMethod: d.paymentMethod || order.paymentMethod,
          prepStatus: normalizedPrep,
          fulfillmentStatus: d.fulfillmentStatus || d.fulfillment_status || order.fulfillmentStatus,
          paymentStatus: d.paymentStatus || d.payment_status || order.paymentStatus,
          units: mappedUnits
        };
        setSelectedOrder(updatedOrder);
      }
    } catch {
      // Use fallback existing state
    }
  };

  // 3. Quick Action: Bàn giao quầy (F05) for READY orders
  const handleHandoff = async (order: OrderItem) => {
    setActionLoadingId(order.id);
    try {
      const res = await apiRequest(`/api/v1/fulfillment/orders/${order.id}/handoff`, {
        method: 'POST',
        csrfToken,
        idempotencyKey: generateUUID(),
        body: {
          expectedVersion: order.version || 1,
          recipientType: order.channel === 'POS' ? 'CUSTOMER' : 'COURIER',
          recipientRef: order.channel === 'POS' ? `Khách tại quầy (${order.customer})` : 'Shipper đối tác'
        }
      });

      if (!res.ok) {
        notify(res.error?.message || 'Bàn giao đơn hàng thất bại.', 'error');
        return;
      }
      notify(`Bàn giao đơn hàng #${order.code} thành công (F05)!`, 'success');

      // Update state locally
      setOrders(prev =>
        prev.map(o =>
          o.id === order.id
            ? {
                ...o,
                prepStatus: 'COMPLETED',
                fulfillmentStatus: o.channel === 'POS' ? 'COMPLETED' : 'HANDED_TO_COURIER',
                version: o.version + 1
              }
            : o
        )
      );

      if (selectedOrder && selectedOrder.id === order.id) {
        setSelectedOrder(prev =>
          prev
            ? {
                ...prev,
                prepStatus: 'COMPLETED',
                fulfillmentStatus: prev.channel === 'POS' ? 'COMPLETED' : 'HANDED_TO_COURIER',
                version: prev.version + 1
              }
            : null
        );
      }
      onOrderMutated?.();
    } catch (err: any) {
      notify(`Lỗi thao tác: ${err?.message || 'Không thể kết nối máy chủ.'}`, 'error');
    } finally {
      setActionLoadingId(null);
    }
  };

  // 4. Quick Action: Hoàn tất giao hàng (F06)
  const handleCompleteDelivery = async (order: OrderItem) => {
    setActionLoadingId(order.id);
    try {
      const res = await apiRequest(`/api/v1/fulfillment/orders/${order.id}/delivery-outcomes`, {
        method: 'POST',
        csrfToken,
        idempotencyKey: generateUUID(),
        body: {
          expectedVersion: order.version || 1,
          outcome: 'DELIVERED',
          reference: `Xác nhận giao bởi Backoffice Staff lúc ${new Date().toLocaleTimeString('vi-VN')}`
        }
      });

      if (!res.ok) {
        notify(res.error?.message || 'Không thể xác nhận hoàn tất giao hàng.', 'error');
        return;
      }
      notify(`Đã xác nhận hoàn tất giao hàng #${order.code}!`, 'success');

      setOrders(prev =>
        prev.map(o =>
          o.id === order.id
            ? {
                ...o,
                prepStatus: 'COMPLETED',
                fulfillmentStatus: 'DELIVERED',
                version: o.version + 1
              }
            : o
        )
      );

      if (selectedOrder && selectedOrder.id === order.id) {
        setSelectedOrder(prev =>
          prev
            ? {
                ...prev,
                prepStatus: 'COMPLETED',
                fulfillmentStatus: 'DELIVERED',
                version: prev.version + 1
              }
            : null
        );
      }
      onOrderMutated?.();
    } catch (err: any) {
      notify(`Lỗi thao tác: ${err?.message || 'Không thể kết nối máy chủ.'}`, 'error');
    } finally {
      setActionLoadingId(null);
    }
  };

  // 5. Open Cancel Entire Order Modal
  const openCancelOrderModal = (order: OrderItem) => {
    setCancelModalState({
      isOpen: true,
      orderId: order.id,
      unitId: undefined,
      productName: undefined,
      refundableAmount: order.total,
      reason: 'Khách yêu cầu hủy toàn bộ đơn',
      isSubmitting: false
    });
  };

  // 6. Open Cancel Single Unit Modal (O10)
  const openCancelUnitModal = (orderId: string, unit: OrderUnit) => {
    setCancelModalState({
      isOpen: true,
      orderId,
      unitId: unit.unitId,
      productName: unit.productName,
      refundableAmount: unit.refundableAmount ?? unit.price,
      reason: 'Khách yêu cầu hủy ly này trước khi pha',
      isSubmitting: false
    });
  };

  // 7. Submit Cancellation (Order or Unit)
  const handleConfirmCancellation = async () => {
    const { orderId, unitId, reason } = cancelModalState;
    if (!orderId) return;

    setCancelModalState(prev => ({ ...prev, isSubmitting: true }));
    try {
      const isUnitCancel = Boolean(unitId);
      const targetOrder = orders.find(o => o.id === orderId) || selectedOrder;
      const expectedVersion = targetOrder?.version || 1;

      const res = await apiRequest(`/api/v1/orders/${orderId}/cancel-commands`, {
        method: 'POST',
        csrfToken,
        idempotencyKey: generateUUID(),
        body: isUnitCancel
          ? {
              expectedVersion,
              scope: 'UNITS',
              unitIds: [unitId],
              orderUnitId: unitId,
              reason: reason.trim() || 'Hủy ly đồ uống'
            }
          : {
              expectedVersion,
              scope: 'ALL',
              reason: reason.trim() || 'Khách hủy toàn bộ đơn'
            }
      });

      if (!res.ok) {
        notify(res.error?.message || 'Không thể hủy đơn hàng trên máy chủ.', 'error');
        return;
      }
      notify(
        isUnitCancel
          ? `Đã hủy ly thành công! Hoàn tiền: ${(cancelModalState.refundableAmount || 0).toLocaleString('vi-VN')} ₫.`
          : `Đã hủy toàn bộ đơn hàng #${targetOrder?.code || orderId}!`,
        'success'
      );

      // Apply changes to local state
      if (isUnitCancel) {
        setOrders(prev =>
          prev.map(ord => {
            if (ord.id !== orderId) return ord;
            const updatedUnits = ord.units?.map(u => (u.unitId === unitId ? { ...u, status: 'CANCELLED' as const } : u));
            const activeUnits = updatedUnits?.filter(u => u.status !== 'CANCELLED') || [];
            const newTotal = activeUnits.reduce((sum, u) => sum + (u.price || 0), 0);
            return {
              ...ord,
              total: activeUnits.length === 0 ? 0 : (newTotal > 0 ? newTotal : ord.total),
              prepStatus: activeUnits.length === 0 ? 'CANCELLED' : ord.prepStatus,
              units: updatedUnits,
              version: ord.version + 1
            };
          })
        );

        if (selectedOrder && selectedOrder.id === orderId) {
          setSelectedOrder(prev => {
            if (!prev) return null;
            const updatedUnits = prev.units?.map(u => (u.unitId === unitId ? { ...u, status: 'CANCELLED' as const } : u));
            const activeUnits = updatedUnits?.filter(u => u.status !== 'CANCELLED') || [];
            const newTotal = activeUnits.reduce((sum, u) => sum + (u.price || 0), 0);
            return {
              ...prev,
              total: activeUnits.length === 0 ? 0 : (newTotal > 0 ? newTotal : prev.total),
              prepStatus: activeUnits.length === 0 ? 'CANCELLED' : prev.prepStatus,
              units: updatedUnits,
              version: prev.version + 1
            };
          });
        }
      } else {
        // Cancel entire order
        setOrders(prev =>
          prev.map(ord =>
            ord.id === orderId
              ? {
                  ...ord,
                  prepStatus: 'CANCELLED',
                  fulfillmentStatus: 'CANCELLED',
                  paymentStatus: 'REFUNDED',
                  version: ord.version + 1,
                  units: ord.units?.map(u => ({ ...u, status: 'CANCELLED' as const }))
                }
              : ord
          )
        );

        if (selectedOrder && selectedOrder.id === orderId) {
          setSelectedOrder(prev =>
            prev
              ? {
                  ...prev,
                  prepStatus: 'CANCELLED',
                  fulfillmentStatus: 'CANCELLED',
                  paymentStatus: 'REFUNDED',
                  version: prev.version + 1,
                  units: prev.units?.map(u => ({ ...u, status: 'CANCELLED' as const }))
                }
              : null
          );
        }
      }

      setCancelModalState(prev => ({ ...prev, isOpen: false }));
      onOrderMutated?.();
    } catch (err: any) {
      notify(`Lỗi xử lý hủy: ${err?.message || 'Vui lòng kiểm tra lại.'}`, 'error');
    } finally {
      setCancelModalState(prev => ({ ...prev, isSubmitting: false }));
    }
  };

  // 8. Open Print Receipt Simulation
  const handlePrintReceipt = (order: OrderItem) => {
    setReceiptOrder(order);
    setIsReceiptModalOpen(true);
  };

  // 9. Filtered orders calculation
  const filteredOrders = useMemo(() => {
    return orders.filter(ord => {
      // Channel Filter
      if (channelFilter !== 'ALL' && ord.channel !== channelFilter) {
        return false;
      }

      // Status Tab Filter
      if (statusTab !== 'ALL') {
        if (statusTab === 'QUEUED') {
          if (ord.prepStatus !== 'QUEUED' && ord.prepStatus !== 'PENDING') return false;
        } else if (statusTab === 'PREPARING') {
          if (ord.prepStatus !== 'PREPARING') return false;
        } else if (statusTab === 'READY') {
          if (ord.prepStatus !== 'READY') return false;
        } else if (statusTab === 'COMPLETED') {
          if (ord.prepStatus !== 'COMPLETED' && ord.fulfillmentStatus !== 'COMPLETED' && ord.fulfillmentStatus !== 'DELIVERED') return false;
        } else if (statusTab === 'CANCELLED') {
          if (ord.prepStatus !== 'CANCELLED' && ord.fulfillmentStatus !== 'CANCELLED') return false;
        }
      }

      // Search Query Filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchCode = ord.code.toLowerCase().includes(q);
        const matchCustomer = ord.customer.toLowerCase().includes(q);
        const matchPhone = ord.customerPhone ? ord.customerPhone.includes(q) : false;
        return matchCode || matchCustomer || matchPhone;
      }

      return true;
    });
  }, [orders, channelFilter, statusTab, searchQuery]);

  // Statistics counters for tabs
  const tabCounts = useMemo(() => {
    return {
      ALL: orders.length,
      QUEUED: orders.filter(o => o.prepStatus === 'QUEUED' || o.prepStatus === 'PENDING').length,
      PREPARING: orders.filter(o => o.prepStatus === 'PREPARING').length,
      READY: orders.filter(o => o.prepStatus === 'READY').length,
      COMPLETED: orders.filter(o => o.prepStatus === 'COMPLETED' || o.fulfillmentStatus === 'COMPLETED' || o.fulfillmentStatus === 'DELIVERED').length,
      CANCELLED: orders.filter(o => o.prepStatus === 'CANCELLED' || o.fulfillmentStatus === 'CANCELLED').length
    };
  }, [orders]);

  // Operational metrics for top strip
  const orderMetrics = useMemo(() => {
    const totalCount = orders.length;
    const preparingCount = orders.filter(o => o.prepStatus === 'PREPARING').length;
    const readyCount = orders.filter(o => o.prepStatus === 'READY').length;
    const completedCount = orders.filter(
      o => o.prepStatus === 'COMPLETED' || o.fulfillmentStatus === 'COMPLETED' || o.fulfillmentStatus === 'DELIVERED'
    ).length;
    const totalRevenue = orders
      .filter(o => o.paymentStatus === 'PAID')
      .reduce((sum, o) => sum + (o.total || 0), 0);

    return {
      totalCount,
      preparingCount,
      readyCount,
      completedCount,
      totalRevenue
    };
  }, [orders]);

  // Helpers for Status Badges (Soft Tint Swiss Modern Luxury)
  const renderStatusBadge = (prepStatus: string, fulfillmentStatus: string) => {
    if (prepStatus === 'CANCELLED' || fulfillmentStatus === 'CANCELLED') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-rose-50 text-rose-700 border border-rose-200/60">
          <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
          <span>Đã Hủy</span>
        </span>
      );
    }
    if (prepStatus === 'COMPLETED' || fulfillmentStatus === 'COMPLETED' || fulfillmentStatus === 'DELIVERED') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-sky-50 text-sky-700 border border-sky-200/60">
          <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
          <span>Hoàn Tất</span>
        </span>
      );
    }
    if (prepStatus === 'READY' || fulfillmentStatus === 'READY') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-900 border border-amber-300/80 shadow-xs">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
          <span>Sẵn Sàng</span>
        </span>
      );
    }
    if (prepStatus === 'PREPARING') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-800 border border-emerald-200/70">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
          <span>Đang Pha</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-stone-100 text-stone-600 border border-stone-200/60">
        <span className="w-1.5 h-1.5 rounded-full bg-stone-400" />
        <span>Chờ Pha</span>
      </span>
    );
  };

  const renderPaymentBadge = (status: string) => {
    switch (status) {
      case 'PAID':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-800 bg-emerald-50/80 px-2 py-0.5 rounded-full border border-emerald-200/60">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            <span>Đã Thu</span>
          </span>
        );
      case 'REFUNDED':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-700 bg-rose-50/80 px-2 py-0.5 rounded-full border border-rose-200/60">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
            <span>Đã Hoàn</span>
          </span>
        );
      case 'PARTIALLY_REFUNDED':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-800 bg-amber-50/80 px-2 py-0.5 rounded-full border border-amber-200/60">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
            <span>Hoàn 1 Phần</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 bg-amber-50/60 px-2 py-0.5 rounded-full border border-amber-200/40">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
            <span>Chưa Thu</span>
          </span>
        );
    }
  };

  return (
    <div className={`${embedded ? 'space-y-4' : 'space-y-6 animate-fade-up'}`}>
      {!embedded && (
      <>
      {/* ─── Top Header & Summary Bar ─── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-swiss-border">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] uppercase tracking-widest text-swiss-secondary font-medium">Điều Phối Luồng Đơn Hàng</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-swiss-pine/10 text-swiss-pine font-bold">O06 — O11</span>
          </div>
          <h1 className="font-brand text-2xl sm:text-3xl text-swiss-dark font-normal">Quản Lý & Điều Phối Đơn Hàng</h1>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={fetchOrders}
            disabled={loading}
            className="px-3.5 py-2 rounded-xl border border-swiss-border bg-white hover:bg-stone-50 text-swiss-dark text-xs font-semibold flex items-center gap-2 transition-all shadow-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-swiss-secondary ${loading ? 'animate-spin' : ''}`} />
            <span>Làm Mới</span>
          </button>
        </div>
      </div>

      {/* ─── Metric Strip (Swiss Modern Luxury Glanceable Stats) ─── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-3.5 rounded-2xl bg-white border border-swiss-border/80 shadow-xs flex items-center gap-3 transition-all hover:border-swiss-dark/20">
          <div className="w-10 h-10 rounded-xl bg-stone-100 flex items-center justify-center text-stone-700 flex-shrink-0">
            <ShoppingBag className="w-5 h-5 text-stone-600" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold tracking-wider text-swiss-secondary block">Tổng Đơn Ngày</span>
            <div className="flex items-baseline gap-1.5 mt-0.5">
              <span className="font-brand text-xl font-bold text-swiss-dark">{orderMetrics.totalCount}</span>
              <span className="text-[11px] text-swiss-secondary font-medium">đơn</span>
            </div>
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-white border border-swiss-border/80 shadow-xs flex items-center gap-3 transition-all hover:border-swiss-dark/20">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-700 flex-shrink-0">
            <Coffee className="w-5 h-5 text-emerald-600" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold tracking-wider text-swiss-secondary block">Đang Pha Chế</span>
            <div className="flex items-baseline gap-1.5 mt-0.5">
              <span className="font-brand text-xl font-bold text-emerald-800">{orderMetrics.preparingCount}</span>
              <span className="text-[11px] text-emerald-600/80 font-medium">đơn tại bếp</span>
            </div>
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-white border border-amber-200/80 bg-amber-50/20 shadow-xs flex items-center gap-3 transition-all hover:border-amber-300">
          <div className="w-10 h-10 rounded-xl bg-amber-100/70 flex items-center justify-center text-amber-800 flex-shrink-0">
            <Sparkles className="w-5 h-5 text-amber-700" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold tracking-wider text-amber-900 block">Sẵn Sàng Giao</span>
            <div className="flex items-baseline gap-1.5 mt-0.5">
              <span className="font-brand text-xl font-bold text-amber-900">{orderMetrics.readyCount}</span>
              <span className="text-[11px] text-amber-700 font-medium">chờ bàn giao</span>
            </div>
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-white border border-swiss-border/80 shadow-xs flex items-center gap-3 transition-all hover:border-swiss-dark/20">
          <div className="w-10 h-10 rounded-xl bg-sky-50 flex items-center justify-center text-sky-700 flex-shrink-0">
            <CheckCircle2 className="w-5 h-5 text-sky-600" />
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold tracking-wider text-swiss-secondary block">Đã Hoàn Tất</span>
            <div className="flex items-baseline gap-1.5 mt-0.5">
              <span className="font-brand text-xl font-bold text-swiss-dark">{orderMetrics.completedCount}</span>
              <span className="text-[10px] text-swiss-secondary tabular-nums">({orderMetrics.totalRevenue.toLocaleString('vi-VN')} ₫)</span>
            </div>
          </div>
        </div>
      </div>
      </>
      )}

      {/* ─── Status Tabs (Swiss Segmented Pill Bar) ─── */}
      <div className="bg-stone-100/80 p-1.5 rounded-2xl flex items-center gap-1 overflow-x-auto scrollbar-none border border-stone-200/60">
        {[
          { key: 'ALL', label: 'Tất Cả' },
          { key: 'QUEUED', label: 'Chờ Xử Lý' },
          { key: 'PREPARING', label: 'Đang Pha' },
          { key: 'READY', label: 'Sẵn Sàng' },
          { key: 'COMPLETED', label: 'Hoàn Tất' },
          { key: 'CANCELLED', label: 'Đã Hủy' }
        ].map(tab => {
          const isSelected = statusTab === tab.key;
          const count = tabCounts[tab.key as OrderStatusTab];
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusTab(tab.key as OrderStatusTab)}
              className={`px-4 py-2 rounded-xl text-xs font-medium whitespace-nowrap transition-all flex items-center gap-2 ${
                isSelected
                  ? 'bg-white text-stone-900 font-semibold shadow-xs'
                  : 'text-stone-600 hover:text-stone-900 hover:bg-white/60'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold tabular-nums transition-colors ${
                  isSelected ? 'bg-stone-200 text-stone-900' : 'bg-stone-200/60 text-stone-500'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* ─── Search & Filters Bar ─── */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
        {/* Search Input */}
        <div className="md:col-span-8 relative">
          <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="Tìm theo mã đơn (VRT-...), tên khách hàng, số điện thoại..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-9 py-2.5 rounded-2xl border border-stone-200 bg-white text-xs text-stone-800 placeholder-stone-400 focus:border-stone-500 focus:ring-2 focus:ring-stone-400/10 focus:outline-none transition-all shadow-xs"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 p-1"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Channel Filter (Segmented Switch) */}
        <div className="md:col-span-4 flex items-center gap-1.5 bg-stone-100/80 p-1 rounded-2xl border border-stone-200/60 shadow-xs">
          <Filter className="w-3.5 h-3.5 text-stone-400 ml-2 flex-shrink-0" />
          <span className="text-[11px] text-stone-500 font-medium">Kênh:</span>
          {(['ALL', 'WEB', 'POS'] as OrderChannelFilter[]).map(ch => (
            <button
              key={ch}
              type="button"
              onClick={() => setChannelFilter(ch)}
              className={`flex-1 py-1.5 text-center text-xs rounded-xl font-medium transition-all ${
                channelFilter === ch
                  ? 'bg-white text-stone-900 shadow-xs font-semibold'
                  : 'text-stone-500 hover:text-stone-900 hover:bg-white/50'
              }`}
            >
              {ch === 'ALL' ? 'Tất Cả' : ch === 'WEB' ? 'Web' : 'POS'}
            </button>
          ))}
        </div>
      </div>

      {/* ─── Orders Table (5-Column Streamlined Swiss Luxury Table) ─── */}
      <div className="bg-white rounded-3xl border border-stone-200/80 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-stone-50/90 border-b border-stone-200/80 text-[11px] uppercase tracking-wider text-stone-500 font-semibold">
              <tr>
                <th className="py-3.5 px-4 font-semibold">Đơn Hàng & Kênh</th>
                <th className="py-3.5 px-4 font-semibold">Khách Hàng</th>
                <th className="py-3.5 px-4 font-semibold">Giá Trị & Thanh Toán</th>
                <th className="py-3.5 px-4 font-semibold">Tiến Độ Vận Hành</th>
                <th className="py-3.5 px-4 font-semibold text-right">Thao Tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-16 px-4 text-center text-stone-400">
                    <ShoppingBag className="w-9 h-9 text-stone-300 mx-auto mb-2.5 opacity-70" />
                    <p className="font-semibold text-xs text-stone-600">Không tìm thấy đơn hàng nào khớp bộ lọc</p>
                    <p className="text-[11px] text-stone-400 mt-1">
                      Thử đổi tab trạng thái, xóa ô tìm kiếm hoặc đổi kênh bán hàng.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredOrders.map(ord => {
                  const isReady = ord.prepStatus === 'READY';
                  const isHandedToCourier = ord.fulfillmentStatus === 'HANDED_TO_COURIER';
                  const isActionLoading = actionLoadingId === ord.id;
                  const isTerminal = ord.prepStatus === 'COMPLETED' || ord.prepStatus === 'CANCELLED';
                  const isKdsFiltered = activeKdsFilterOrderId === ord.id;

                  return (
                    <tr
                      key={ord.id}
                      className={`transition-colors group ${
                        isKdsFiltered ? 'bg-amber-50/60 hover:bg-amber-50/80' : 'hover:bg-stone-50/70'
                      }`}
                    >
                      {/* Column 1: Đơn Hàng & Kênh */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-brand font-bold text-stone-900 text-[13px] tracking-tight">
                            #{ord.code}
                          </span>
                          <span
                            className={`px-1.5 py-0.2 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                              ord.channel === 'POS'
                                ? 'bg-amber-100/70 text-amber-800 border border-amber-200/60'
                                : 'bg-sky-100/70 text-sky-800 border border-sky-200/60'
                            }`}
                          >
                            {ord.channel}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-stone-500 mt-1">
                          <span className="flex items-center gap-1 font-mono text-[10.5px]">
                            <Clock className="w-3 h-3 text-stone-400" />
                            {new Date(ord.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                          </span>
                          <span>•</span>
                          <span className="font-medium text-stone-600">{ord.itemsCount} ly</span>
                        </div>
                      </td>

                      {/* Column 2: Khách Hàng */}
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-stone-900 text-xs">{ord.customer}</p>
                        {ord.customerPhone ? (
                          <span className="text-[11px] text-stone-500 font-mono flex items-center gap-1 mt-0.5">
                            <Phone className="w-3 h-3 text-stone-400" />
                            {ord.customerPhone}
                          </span>
                        ) : (
                          <span className="text-[11px] text-stone-400 italic mt-0.5">Khách vãng lai</span>
                        )}
                      </td>

                      {/* Column 3: Giá Trị & Thanh Toán */}
                      <td className="py-3.5 px-4">
                        <div className="font-brand font-bold text-sm text-stone-900 tabular-nums">
                          {ord.total.toLocaleString('vi-VN')} ₫
                        </div>
                        <div className="mt-1">
                          {renderPaymentBadge(ord.paymentStatus)}
                        </div>
                      </td>

                      {/* Column 4: Tiến Độ Vận Hành */}
                      <td className="py-3.5 px-4">
                        <div className="flex flex-col gap-1 items-start">
                          {renderStatusBadge(ord.prepStatus, ord.fulfillmentStatus)}
                          {ord.fulfillmentStatus && ord.fulfillmentStatus !== 'PENDING' && (
                            <span className="text-[10px] text-stone-500 font-medium">
                              {ord.fulfillmentStatus === 'HANDED_TO_COURIER'
                                ? '🚚 Đang giao Shipper'
                                : ord.fulfillmentStatus === 'DELIVERED'
                                ? '✓ Đã giao tận tay'
                                : ord.fulfillmentStatus === 'CANCELLED'
                                ? 'Hủy luồng giao'
                                : 'Chờ bàn giao'}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Column 5: Thao Tác */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Quick Action: Bàn giao quầy F05 for READY */}
                          {isReady && (
                            <button
                              type="button"
                              disabled={isActionLoading}
                              onClick={() => handleHandoff(ord)}
                              className="h-8 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-all"
                              title="Bàn giao đồ uống cho khách/shipper (F05)"
                            >
                              <CheckCircle className="w-3.5 h-3.5" />
                              <span>Bàn Giao</span>
                            </button>
                          )}

                          {/* Quick Action: Hoàn tất giao hàng for in-transit */}
                          {isHandedToCourier && ord.prepStatus !== 'CANCELLED' && (
                            <button
                              type="button"
                              disabled={isActionLoading}
                              onClick={() => handleCompleteDelivery(ord)}
                              className="h-8 px-3 rounded-xl bg-sky-600 hover:bg-sky-700 active:scale-95 text-white text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-all"
                              title="Xác nhận shipper đã giao tới tay khách (F06)"
                            >
                              <Truck className="w-3.5 h-3.5" />
                              <span>Giao Xong</span>
                            </button>
                          )}

                          {/* Optional: Filter KDS by this order in Split mode */}
                          {onToggleKdsOrderFilter && !isTerminal && (
                            <button
                              type="button"
                              onClick={() => onToggleKdsOrderFilter(isKdsFiltered ? null : ord.id, ord.code)}
                              className={`h-8 px-2.5 rounded-xl border text-[11px] font-semibold transition-all flex items-center gap-1 ${
                                isKdsFiltered
                                  ? 'bg-swiss-dark text-white border-swiss-dark shadow-xs'
                                  : 'bg-white text-stone-600 border-stone-200 hover:border-stone-400 hover:bg-stone-50'
                              }`}
                              title={isKdsFiltered ? 'Bỏ lọc ly tại bếp' : 'Xem các ly của đơn này tại bếp KDS'}
                            >
                              <Coffee className="w-3.5 h-3.5" />
                              {!compactSplit && <span>Bếp</span>}
                            </button>
                          )}

                          {/* Detail button */}
                          <button
                            type="button"
                            onClick={() => handleOpenDetail(ord)}
                            className="h-8 px-3 rounded-xl border border-stone-200 hover:border-stone-400 bg-white hover:bg-stone-50 text-xs font-medium text-stone-700 transition-colors flex items-center gap-1.5 shadow-xs"
                          >
                            <Eye className="w-3.5 h-3.5 text-stone-400 group-hover:text-stone-600" />
                            <span>{compactSplit ? 'Xem' : 'Chi Tiết'}</span>
                          </button>

                          {/* Quick Action: Hủy đơn nếu chưa xong */}
                          {!isTerminal && (
                            <button
                              type="button"
                              onClick={() => openCancelOrderModal(ord)}
                              className="h-8 w-8 rounded-xl text-stone-400 hover:text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition-colors flex items-center justify-center"
                              title="Hủy đơn hàng"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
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

      {/* ─── MODAL 1: ORDER DETAIL MODAL ─── */}
      {isDetailModalOpen && selectedOrder && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/50 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-stone-200 space-y-6 animate-scale-up text-xs font-sans">
            {/* Header */}
            <div className="flex justify-between items-start pb-4 border-b border-stone-200">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-stone-500">Chi Tiết Đơn Hàng</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                      selectedOrder.channel === 'POS'
                        ? 'bg-amber-100/70 text-amber-800 border border-amber-200/60'
                        : 'bg-sky-100/70 text-sky-800 border border-sky-200/60'
                    }`}
                  >
                    Kênh {selectedOrder.channel}
                  </span>
                </div>
                <h3 className="font-brand text-2xl sm:text-3xl text-stone-900">#{selectedOrder.code}</h3>
                <span className="text-[11px] text-stone-500">
                  Đặt lúc: {new Date(selectedOrder.createdAt).toLocaleString('vi-VN')}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handlePrintReceipt(selectedOrder)}
                  className="px-3.5 py-1.5 rounded-xl border border-stone-200 hover:bg-stone-50 text-stone-700 text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-xs"
                >
                  <Printer className="w-3.5 h-3.5 text-stone-400" />
                  <span>In Phiếu</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsDetailModalOpen(false)}
                  className="w-8 h-8 rounded-full hover:bg-stone-100 flex items-center justify-center text-stone-400 hover:text-stone-700 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Customer & Order Breakdown Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Customer Box */}
              <div className="p-4 bg-stone-50/80 rounded-2xl border border-stone-200/70 space-y-2">
                <div className="flex items-center gap-1.5 text-stone-700 font-bold uppercase tracking-wider text-[10px]">
                  <User className="w-3.5 h-3.5 text-stone-500" />
                  <span>Thông Tin Khách Hàng</span>
                </div>
                <div>
                  <p className="font-semibold text-sm text-stone-900">{selectedOrder.customer}</p>
                  {selectedOrder.customerPhone && (
                    <p className="text-stone-500 font-mono text-[11px] mt-0.5">{selectedOrder.customerPhone}</p>
                  )}
                  {selectedOrder.customerEmail && (
                    <p className="text-stone-500 text-[11px]">{selectedOrder.customerEmail}</p>
                  )}
                </div>
                {selectedOrder.deliveryAddress ? (
                  <div className="pt-2 border-t border-stone-200/60">
                    <div className="flex items-start gap-1 text-[11px] text-stone-600">
                      <MapPin className="w-3.5 h-3.5 text-stone-400 flex-shrink-0 mt-0.5" />
                      <span>
                        {typeof selectedOrder.deliveryAddress === 'string'
                          ? selectedOrder.deliveryAddress
                          : selectedOrder.deliveryAddress.fullAddress ||
                            [
                              selectedOrder.deliveryAddress.street || selectedOrder.deliveryAddress.line1,
                              selectedOrder.deliveryAddress.ward,
                              selectedOrder.deliveryAddress.district,
                              selectedOrder.deliveryAddress.city,
                            ]
                              .filter(Boolean)
                              .join(', ') ||
                            'Giao tận nơi'}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="pt-2 border-t border-stone-200/60">
                    <div className="flex items-center gap-1 text-[11px] text-stone-500">
                      <MapPin className="w-3.5 h-3.5 text-stone-400 flex-shrink-0" />
                      <span>Nhận tại quầy (Pickup)</span>
                    </div>
                  </div>
                )}
                {selectedOrder.notes && (
                  <p className="text-[11px] text-amber-800 bg-amber-50/80 p-2 rounded-xl border border-amber-200/60">
                    Ghi chú: {selectedOrder.notes}
                  </p>
                )}
              </div>

              {/* Status & Financial Summary */}
              <div className="p-4 bg-stone-50/80 rounded-2xl border border-stone-200/70 space-y-2">
                <div className="flex items-center gap-1.5 text-stone-700 font-bold uppercase tracking-wider text-[10px]">
                  <DollarSign className="w-3.5 h-3.5 text-stone-500" />
                  <span>Trạng Thái & Thanh Toán</span>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-stone-200/60">
                  <span className="text-stone-500">Thanh toán:</span>
                  <div className="flex items-center gap-1">
                    {renderPaymentBadge(selectedOrder.paymentStatus)}
                    <span className="text-[10px] text-stone-400">({selectedOrder.paymentMethod || 'Tiền mặt'})</span>
                  </div>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-stone-200/60">
                  <span className="text-stone-500">Tiến độ pha chế:</span>
                  {renderStatusBadge(selectedOrder.prepStatus, selectedOrder.fulfillmentStatus)}
                </div>
                <div className="flex justify-between items-center py-1 border-b border-stone-200/60">
                  <span className="text-stone-500">Giao nhận:</span>
                  <span className="font-semibold text-stone-800">{selectedOrder.fulfillmentStatus}</span>
                </div>
                {(selectedOrder.subtotalVnd !== undefined || (selectedOrder.discountVnd ?? 0) > 0 || (selectedOrder.deliveryFeeVnd ?? 0) > 0) && (
                  <div className="space-y-1 pt-1 text-[11px] text-stone-600 border-b border-stone-200/60 pb-2">
                    {selectedOrder.subtotalVnd !== undefined && (
                      <div className="flex justify-between">
                        <span>Tạm tính:</span>
                        <span>{selectedOrder.subtotalVnd.toLocaleString('vi-VN')} ₫</span>
                      </div>
                    )}
                    {(selectedOrder.discountVnd ?? 0) > 0 && (
                      <div className="flex justify-between text-emerald-700">
                        <span>Giảm giá {selectedOrder.couponCode ? `(${selectedOrder.couponCode})` : ''}:</span>
                        <span>-{selectedOrder.discountVnd?.toLocaleString('vi-VN')} ₫</span>
                      </div>
                    )}
                    {(selectedOrder.deliveryFeeVnd ?? 0) > 0 && (
                      <div className="flex justify-between">
                        <span>Phí giao hàng:</span>
                        <span>+{selectedOrder.deliveryFeeVnd?.toLocaleString('vi-VN')} ₫</span>
                      </div>
                    )}
                  </div>
                )}
                <div className="flex justify-between items-baseline pt-2">
                  <span className="text-stone-900 font-bold">Tổng thanh toán:</span>
                  <span className="font-brand text-lg font-bold text-stone-900">
                    {selectedOrder.total.toLocaleString('vi-VN')} ₫
                  </span>
                </div>
              </div>
            </div>

            {/* List of Order Units / Cups with O10 Cancel Unit */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-swiss-dark text-xs uppercase tracking-wider flex items-center gap-1.5">
                  <Coffee className="w-4 h-4 text-swiss-pine" />
                  <span>Danh Sách Ly / Món Trong Đơn ({selectedOrder.units?.length || selectedOrder.itemsCount || 1} Ly)</span>
                </h4>
                <span className="text-[11px] text-swiss-secondary">Hủy ly cá nhân hóa (O10)</span>
              </div>

              <div className="space-y-2.5">
                {(selectedOrder.units || [
                  {
                    unitId: `unit_${selectedOrder.id}_default`,
                    productName: 'Trà Tuyển Chọn VÉRITÉ',
                    variantName: 'Size Chuẩn (380ml)',
                    size: 'M',
                    sugar: '50% đường',
                    ice: '70% đá',
                    toppings: ['Thạch Sen'],
                    optionsSummary: '50% đường · 70% đá · Thạch Sen',
                    price: selectedOrder.total,
                    status: selectedOrder.prepStatus === 'COMPLETED' ? 'COMPLETED' : 'PREPARING',
                    refundableAmount: selectedOrder.total
                  }
                ]).map((unit, idx) => {
                  const isUnitCancelled = unit.status === 'CANCELLED';
                  const isOrderCancelled = selectedOrder.prepStatus === 'CANCELLED';
                  const canCancelUnit = !isUnitCancelled && !isOrderCancelled && unit.status !== 'COMPLETED';

                  return (
                    <div
                      key={unit.unitId || idx}
                      className={`p-3.5 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isUnitCancelled
                          ? 'bg-rose-50/50 border-rose-200 opacity-70'
                          : 'bg-white border-swiss-border shadow-xs hover:border-swiss-dark/40'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-swiss-dark text-xs">{unit.productName}</span>
                          <span
                            className={`text-[9px] font-bold px-2 py-0.5 rounded-full uppercase ${
                              isUnitCancelled
                                ? 'bg-rose-50 text-rose-700 border border-rose-200/60'
                                : unit.status === 'READY'
                                ? 'bg-amber-50 text-amber-800 border border-amber-200/60'
                                : unit.status === 'COMPLETED'
                                ? 'bg-sky-50 text-sky-700 border border-sky-200/60'
                                : 'bg-emerald-50 text-emerald-800 border border-emerald-200/60'
                            }`}
                          >
                            {unit.status}
                          </span>
                        </div>

                        <div className="text-[11px] text-swiss-secondary mt-1 flex flex-wrap gap-x-2 gap-y-0.5">
                          <span className="font-medium text-swiss-pine">{unit.variantName || `Size ${unit.size || 'M'}`}</span>
                          {unit.sugar && <span>• {unit.sugar}</span>}
                          {unit.ice && <span>• {unit.ice}</span>}
                          {unit.toppings && unit.toppings.length > 0 && (
                            <span className="text-swiss-dark">• Topping: {unit.toppings.join(', ')}</span>
                          )}
                        </div>

                        {unit.note && (
                          <p className="text-[10px] text-amber-700 italic mt-0.5">Ghi chú pha chế: {unit.note}</p>
                        )}
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-3 pt-2 sm:pt-0 border-t sm:border-0 border-swiss-border/50">
                        <span className="font-brand text-sm font-semibold text-swiss-pine">
                          {(unit.price || 0).toLocaleString('vi-VN')} ₫
                        </span>

                        {canCancelUnit ? (
                          <button
                            type="button"
                            onClick={() => openCancelUnitModal(selectedOrder.id, unit)}
                            className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-semibold flex items-center gap-1 transition-colors"
                            title="Hủy ly này trước khi pha & hoàn tiền (O10)"
                          >
                            <Ban className="w-3 h-3" />
                            <span>Hủy Ly (O10)</span>
                          </button>
                        ) : isUnitCancelled ? (
                          <span className="text-[11px] text-rose-600 font-semibold italic">Đã Hủy Ly</span>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Modal Bottom Actions */}
            <div className="pt-4 border-t border-stone-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {selectedOrder.prepStatus === 'READY' && (
                  <button
                    type="button"
                    disabled={actionLoadingId === selectedOrder.id}
                    onClick={() => handleHandoff(selectedOrder)}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors"
                  >
                    <CheckCircle className="w-4 h-4" />
                    <span>Bàn Giao Quầy (F05)</span>
                  </button>
                )}

                {selectedOrder.prepStatus !== 'CANCELLED' && selectedOrder.prepStatus !== 'COMPLETED' && (
                  <button
                    type="button"
                    onClick={() => openCancelOrderModal(selectedOrder)}
                    className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hủy Toàn Bộ Đơn</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setIsDetailModalOpen(false)}
                className="px-5 py-2.5 bg-stone-900 hover:bg-stone-800 text-white rounded-xl text-xs font-semibold uppercase tracking-wider transition-colors ml-auto shadow-xs"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      </ModalPortal>
      )}

      {/* ─── MODAL 2: CANCEL ORDER OR UNIT MODAL (O10) ─── */}
      {cancelModalState.isOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-stone-900/50 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-3xl p-6 sm:p-7 max-w-md w-full shadow-2xl border border-stone-200 space-y-4 animate-scale-up text-xs font-sans">
            <div className="flex justify-between items-center pb-2 border-b border-stone-200">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-rose-600" />
                <h3 className="font-brand text-xl text-stone-900">
                  {cancelModalState.unitId ? 'Xác Nhận Hủy Ly (O10)' : 'Xác Nhận Hủy Toàn Bộ Đơn'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCancelModalState(prev => ({ ...prev, isOpen: false }))}
                className="text-stone-400 hover:text-stone-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 bg-rose-50 rounded-2xl border border-rose-200 text-rose-900 space-y-1.5">
              {cancelModalState.unitId ? (
                <>
                  <p className="font-semibold text-xs">Món hủy: {cancelModalState.productName || 'Ly đồ uống'}</p>
                  <p className="text-[11px] text-rose-800">
                    Số tiền hoàn dự kiến: <strong className="font-brand text-sm font-bold">{(cancelModalState.refundableAmount || 0).toLocaleString('vi-VN')} ₫</strong>
                  </p>
                </>
              ) : (
                <p className="text-xs">
                  Thao tác này sẽ hủy toàn bộ các ly chưa pha trong đơn và ghi nhận hoàn tiền cho khách.
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px] uppercase font-bold text-stone-700">
                Lý Do Hủy Bắt Buộc *
              </label>
              <textarea
                rows={3}
                required
                value={cancelModalState.reason}
                onChange={e => setCancelModalState(prev => ({ ...prev, reason: e.target.value }))}
                placeholder="Nhập lý do khách hủy hoặc sự cố pha chế..."
                className="w-full p-3 rounded-xl border border-stone-200 text-xs text-stone-800 placeholder-stone-400 focus:border-stone-500 focus:ring-2 focus:ring-stone-400/10 focus:outline-none transition-all"
              />
            </div>

            <div className="pt-2 border-t border-stone-200 flex justify-end gap-2">
              <button
                type="button"
                disabled={cancelModalState.isSubmitting}
                onClick={() => setCancelModalState(prev => ({ ...prev, isOpen: false }))}
                className="px-4 py-2 rounded-xl border border-stone-200 hover:bg-stone-50 text-stone-700 text-xs font-semibold transition-colors"
              >
                Bỏ Qua
              </button>
              <button
                type="button"
                disabled={cancelModalState.isSubmitting || !cancelModalState.reason.trim()}
                onClick={handleConfirmCancellation}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-colors"
              >
                {cancelModalState.isSubmitting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Đang Xử Lý...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Xác Nhận Hủy</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </ModalPortal>
      )}

      {/* ─── MODAL 3: PRINT RECEIPT PREVIEW (SIMULATION) ─── */}
      {isReceiptModalOpen && receiptOrder && (
        <ModalPortal>
          <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-stone-900/50 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-sm w-full shadow-2xl border border-stone-200 space-y-4 animate-scale-up text-xs font-mono">
            {/* Header / Brand */}
            <div className="text-center pb-3 border-b border-dashed border-stone-200">
              <h4 className="font-brand text-2xl font-normal text-stone-900 uppercase tracking-widest">VÉRITÉ</h4>
              <p className="text-[10px] text-stone-500 uppercase tracking-widest mt-0.5">Haute Tea House — Vietnam</p>
              <p className="text-[10px] text-stone-500">Đ/C: 128 Điện Biên Phủ, Quận 1, TP.HCM</p>
              <p className="text-[10px] text-stone-500">Hotline: 1900 8821</p>
            </div>

            {/* Meta */}
            <div className="space-y-1 text-[11px] border-b border-dashed border-stone-200 pb-3">
              <div className="flex justify-between">
                <span>Số phiếu:</span>
                <span className="font-bold">#{receiptOrder.code}</span>
              </div>
              <div className="flex justify-between">
                <span>Thời gian:</span>
                <span>{new Date(receiptOrder.createdAt).toLocaleString('vi-VN')}</span>
              </div>
              <div className="flex justify-between">
                <span>Khách hàng:</span>
                <span className="font-semibold">{receiptOrder.customer}</span>
              </div>
              <div className="flex justify-between">
                <span>Kênh bán:</span>
                <span>{receiptOrder.channel === 'POS' ? 'Quầy Thu Ngân POS' : 'Website Trực Tuyến'}</span>
              </div>
            </div>

            {/* Line Items */}
            <div className="space-y-2 border-b border-dashed border-stone-200 pb-3">
              {(receiptOrder.units || [
                {
                  unitId: 'u1',
                  productName: 'Trà Tuyển Chọn',
                  variantName: 'Size Chuẩn',
                  price: receiptOrder.total,
                  status: 'COMPLETED' as const
                }
              ]).map((u, i) => (
                <div key={i} className="flex justify-between items-start text-[11px]">
                  <div className="flex-1 pr-2">
                    <p className="font-semibold text-stone-900">{u.productName}</p>
                    <p className="text-[10px] text-stone-500">{u.variantName} {u.optionsSummary ? `· ${u.optionsSummary}` : ''}</p>
                  </div>
                  <span className="font-bold text-stone-900">{(u.price || 0).toLocaleString('vi-VN')} ₫</span>
                </div>
              ))}
            </div>

            {/* Totals */}
            <div className="space-y-1 pt-1 text-[11px]">
              <div className="flex justify-between">
                <span>Tạm tính:</span>
                <span>{receiptOrder.total.toLocaleString('vi-VN')} ₫</span>
              </div>
              <div className="flex justify-between">
                <span>Thuế GTGT (VAT 8%):</span>
                <span>Đã bao gồm</span>
              </div>
              <div className="flex justify-between font-bold text-sm text-stone-900 pt-1 border-t border-stone-200">
                <span>TỔNG CỘNG:</span>
                <span>{receiptOrder.total.toLocaleString('vi-VN')} ₫</span>
              </div>
              <div className="flex justify-between text-[10px] text-stone-500 pt-0.5">
                <span>Hình thức thanh toán:</span>
                <span>{receiptOrder.paymentMethod || 'Đã thanh toán'}</span>
              </div>
            </div>

            {/* Footer QR simulation */}
            <div className="text-center pt-3 border-t border-dashed border-stone-200 text-[10px] text-stone-500 space-y-1">
              <p className="font-semibold text-stone-900">CẢM ƠN QUÝ KHÁCH & HẸN GẶP LẠI</p>
              <p className="italic">Thưởng thức trọn vẹn tinh túy trà cổ thụ Tây Côn Lĩnh</p>
              <div className="py-2 text-[10px] font-mono tracking-widest text-stone-400">
                |||| | ||||| ||| |||| || |||||| |
              </div>
            </div>

            {/* Actions */}
            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  window.print();
                }}
                className="flex-1 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold text-center transition-colors flex items-center justify-center gap-1.5 shadow-xs"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>In Hóa Đơn</span>
              </button>
              <button
                type="button"
                onClick={() => setIsReceiptModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-stone-200 hover:bg-stone-50 text-stone-700 text-xs font-semibold transition-colors"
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
