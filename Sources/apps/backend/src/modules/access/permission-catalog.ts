/** Danh mục quyền chi tiết mà Tổng Quản Lý có thể gán cho vai trò hoặc từng người dùng. */
export interface PermissionGroup { id: string; label: string; items: { code: string; label: string }[] }

export const PERMISSION_CATALOG: PermissionGroup[] = [
  { id: 'pos', label: 'Bán hàng POS & Ca tiền mặt', items: [
    { code: 'pos.sell', label: 'Bán hàng tại quầy' }, { code: 'pos.receipt', label: 'In biên lai' },
    { code: 'cash.manage', label: 'Mở/đóng ca, duyệt hoàn tiền' }, { code: 'finance.read', label: 'Xem tài chính' } ] },
  { id: 'orders', label: 'Đơn hàng', items: [{ code: 'orders.read', label: 'Xem & xử lý đơn hàng' }] },
  { id: 'kitchen', label: 'Bếp pha chế (KDS)', items: [
    { code: 'kitchen.read', label: 'Xem hàng đợi pha chế' }, { code: 'kitchen.write', label: 'Nhận món, hoàn thành, pha lại' } ] },
  { id: 'catalog', label: 'Thực đơn', items: [
    { code: 'catalog.read', label: 'Xem thực đơn' }, { code: 'catalog.write', label: 'Sửa thực đơn, tạm ngưng bán' } ] },
  { id: 'inventory', label: 'Kho & BOM', items: [
    { code: 'inventory.read', label: 'Xem kho' }, { code: 'inventory.write', label: 'Nhập, kiểm kê, sửa định mức' } ] },
  { id: 'promotions', label: 'Khuyến mãi', items: [
    { code: 'pricing.promotions', label: 'Xem khuyến mãi' }, { code: 'pricing.manage', label: 'Tạo/xóa coupon' } ] },
  { id: 'reports', label: 'Báo cáo', items: [
    { code: 'reports.read', label: 'Xem dashboard & báo cáo' }, { code: 'reports.export', label: 'Xuất báo cáo' } ] },
  { id: 'care', label: 'Chăm sóc khách hàng', items: [
    { code: 'care.read', label: 'Xem hồ sơ & khiếu nại' }, { code: 'care.write', label: 'Xử lý khiếu nại' },
    { code: 'cskh.manage', label: 'Quản trị CSKH' }, { code: 'privacy.manage', label: 'Xử lý yêu cầu quyền riêng tư' } ] },
  { id: 'cms', label: 'CMS Trang chủ', items: [
    { code: 'cms.write', label: 'Sửa bản nháp' }, { code: 'cms.manage', label: 'Xuất bản & khôi phục' } ] },
  { id: 'admin', label: 'Quản trị hệ thống', items: [
    { code: 'staff.manage', label: 'Quản lý nhân sự & phân quyền' }, { code: 'settings.read', label: 'Xem cấu hình' },
    { code: 'settings.write', label: 'Sửa cấu hình' }, { code: 'audit.read', label: 'Xem nhật ký kiểm toán' } ] },
];

export const ALL_PERMISSION_CODES: string[] = PERMISSION_CATALOG.flatMap(g => g.items.map(i => i.code));

const PERMISSION_LABELS: Record<string, string> = Object.fromEntries([
  ...PERMISSION_CATALOG.flatMap(g => g.items.map(i => [i.code, i.label])),
  ['payments.read', 'Xem thông tin thanh toán'],
  ['reports.analytics', 'Xem báo cáo phân tích'],
  ['reports.finance', 'Xem báo cáo tài chính'],
  ['reports.inventory', 'Xem báo cáo kho'],
  ['reports.customers', 'Xem báo cáo khách hàng'],
  ['reports.care', 'Xem báo cáo CSKH'],
  ['customer.portal', 'Cổng hội viên khách hàng'],
]);

export function formatPermissionLabel(code: string): string {
  const label = PERMISSION_LABELS[code];
  return label ? `${label} (${code})` : code;
}
