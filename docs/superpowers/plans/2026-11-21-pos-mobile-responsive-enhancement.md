# POS Mobile Responsive & Touch Checkout Enhancement Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tối ưu hóa trải nghiệm di động cho màn hình POS: bổ sung Sticky Floating Bottom Cart Bar, Segmented Tab Switcher (Thực Đơn / Đơn Quầy) trên mobile và tinh chỉnh touch padding.

**Architecture:** Bổ sung state `mobileTab ('menu' | 'cart')`; trên màn hình nhỏ `< lg`, hỗ trợ chuyển tab và thanh giỏ hàng nổi cố định ở chân màn hình (Floating Bottom Dock), đồng thời trên desktop `>= lg` giữ nguyên bố cục 2 cột song song.

**Tech Stack:** Next.js 15, React 19, Tailwind CSS v4, Lucide React, ModalPortal.

---

### Task 1: Bổ sung Mobile Tab Switcher & Sticky Floating Bottom Dock trong `pos-panel.tsx`

**Files:**
- Modify: `Sources/apps/storefront/app/backoffice/pos-panel.tsx`
- Modify: `Sources/apps/storefront/app/backoffice/components/PosCustomizerModal.tsx`

**Steps:**
- [x] Thêm state `mobileTab: 'menu' | 'cart'` (mặc định `'menu'`) trong `pos-panel.tsx`.
- [x] Thêm thanh chuyển tab trên mobile (`lg:hidden`): `[Thực Đơn (N món)]` và `[Đơn Hàng (M ly)]`.
- [x] Thêm **Floating Bottom Cart Dock** cố định ở chân màn hình mobile khi `lines.length > 0` và đang ở tab menu:
  - Hiển thị: Tổng số ly, Tổng tiền, nút "Xem Đơn & Thu Tiền" kèm icon trượt mở. Chạm vào sẽ chuyển tức thì sang tab `'cart'` hiển thị ngay đầu màn hình mobile.
- [x] Nút `[← Quay lại thực đơn]` ở đầu đơn hàng trên mobile giúp thu ngân quay lại chọn món nhanh.
- [x] Tối ưu padding và font size trên mobile (`sm:`, `lg:`) cho cả `pos-panel.tsx` và `PosCustomizerModal.tsx`.

### Task 2: Kiểm tra biên dịch & Build

- [x] Chạy `npx tsc --noEmit` đạt 0 lỗi TypeScript.
- [x] Chạy `npm run build` xác minh build thành công 12/12 routes.
