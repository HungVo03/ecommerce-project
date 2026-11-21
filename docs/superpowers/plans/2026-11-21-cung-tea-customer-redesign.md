# Trà Sữa Cưng (Cưng Tea) Customer Experience Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign and separate the customer-facing storefront of "Trà Sữa Cưng" into 4 independent, beautiful pages (Trang chủ, Menu thực đơn `/menu`, Ưu đãi `/uu-dai`, Về quán `/ve-quan`) adopting Style B (Korean Aesthetic Cafe Minimalist) across Next.js 15 App Router.

**Architecture:** Split the monolith single-page into dedicated App Router sub-routes (`/`, `/menu`, `/uu-dai`, `/ve-quan`). Unify the visual language under Style B design tokens (warm ivory, warm beige, mocha, and espresso) while preserving all existing backend quote/order contracts (`/api/v1/quotes`, `/api/v1/orders`), `CartContext`, and `CustomizerModal`.

**Tech Stack:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Lucide React icons.

**Spec:** `docs/superpowers/specs/2026-11-21-cung-tea-customer-redesign-design.md`

## Global Constraints

- Design Aesthetic: Style B (Korean Aesthetic Minimalist Cafe) with warm ivory canvas (`#FAF8F5`), warm beige (`#E5DFD5`), mocha accent (`#8C7A6B`), and espresso dark (`#2B231D`).
- Brand Name: Trà Sữa Cưng (*Cưng Tea · Daily Brew & Chill*).
- Core Offerings: 3 primary product groups: Trà Sữa (Milk Tea), Trà Trái Cây (Fruit Tea), Cà Phê (Coffee).
- Currency & Locale: VND format (`xx.xxx ₫`) with tabular numbers (`tnum`).
- Responsive: Mobile first (390px to 1440px), WCAG 2.2 AA compliant touch targets (minimum 44px).
- Backend Non-interference: Do not alter backend logic, SQL schemas, or Backoffice `/backoffice` routes.

## Review Focus

- **Empty Menu Fallback:** When the backend API `/api/v1/menu` is unreachable, the storefront must seamlessly fall back to local `MENU_ITEMS` without crashing.
- **Cross-page Cart Persistence:** Items added from `/menu` or `/` must persist across navigation to `/uu-dai` or `/ve-quan` and display properly in `CartDrawer`.
- **Customizer Modal Accessibility & Price Calculation:** Selecting size L (+15.000 ₫) and toppings must immediately update the live total price and commit accurate configuration to cart.
- **Voucher Copy Feedback:** Clicking "Sao chép mã" in `/uu-dai` must copy to clipboard and trigger a toast notification.
- **Next.js Image Domain Whitelisting:** All Unsplash drink imagery must be permitted in `next.config.ts` without throwing next/image host errors.

---

### Task 1: Style B Theme Tokens & Next.js Image Config

**Files:**
- Modify: `Sources/apps/storefront/app/globals.css`
- Modify: `Sources/apps/storefront/next.config.ts`

**Interfaces:**
- Produces: CSS utility tokens `--color-cung-canvas`, `--color-cung-surface`, `--color-cung-sand`, `--color-cung-dark`, `--color-cung-sub`, `--color-cung-mocha`, `--color-cung-espresso`, and remote pattern authorization for `images.unsplash.com`.

- [ ] **Step 1: Update `next.config.ts` with Unsplash image remotePatterns**
Add `images: { remotePatterns: [{ protocol: 'https', hostname: 'images.unsplash.com' }] }` to `nextConfig`.

- [ ] **Step 2: Add Style B Color & Spacing Tokens in `globals.css`**
Define `@theme` tokens:
```css
  --color-cung-canvas: #FAF8F5;
  --color-cung-surface: #FFFFFF;
  --color-cung-sand: #F0EBE1;
  --color-cung-border: #E8E2D8;
  --color-cung-dark: #2B231D;
  --color-cung-sub: #7A7067;
  --color-cung-mocha: #8C7A6B;
  --color-cung-espresso: #1A1410;
  --color-cung-caramel: #D97706;
```
And set `body` background to `var(--color-cung-canvas)` and text to `var(--color-cung-dark)`.

- [ ] **Step 3: Verify TypeScript compilation**
Run: `npx tsc --noEmit` in `Sources/apps/storefront`
Expected: PASS with 0 errors.

- [ ] **Step 4: Commit**
```bash
git add Sources/apps/storefront/app/globals.css Sources/apps/storefront/next.config.ts
git commit -m "style: configure Cung Tea Style B theme tokens and image remote patterns"
```

---

### Task 2: Trà Sữa Cưng Menu Data Model & Categories

**Files:**
- Modify: `Sources/apps/storefront/data/menu.ts`
- Modify: `Sources/apps/storefront/types/index.ts`

**Interfaces:**
- Consumes: `MenuItem`, `ModifierGroup`, `Variant` interfaces.
- Produces: `CATEGORIES` (Tất Cả, 🧋 Trà Sữa Mộc, 🍑 Trà Trái Cây Tươi, ☕ Cà Phê) and updated `MENU_ITEMS` list with 12 authentic, appealing items covering all 3 categories with high-res Unsplash photos, prices, descriptions, and toppings.

- [ ] **Step 1: Update Category Definitions in `data/menu.ts`**
Set `CATEGORIES` to:
```typescript
export const CATEGORIES = [
  { id: 'all', name: 'Tất Cả' },
  { id: 'milktea', name: '🧋 Trà Sữa Mộc' },
  { id: 'fruittea', name: '🍑 Trà Trái Cây' },
  { id: 'coffee', name: '☕ Cà Phê' }
];
```

- [ ] **Step 2: Add Authentic Drink Items to `MENU_ITEMS` in `data/menu.ts`**
Populate 12 items (4 Trà Sữa, 4 Trà Trái Cây, 4 Cà Phê) including:
- `prd_tra_sua_nuong`: Trà Sữa Nướng Cưng (35.000 ₫)
- `prd_tra_sua_olong_cheese`: Trà Sữa Ô Long Kem Cheese (42.000 ₫)
- `prd_tra_sua_lai_moc`: Trà Sữa Lài Mộc Hoa Nhài (38.000 ₫)
- `prd_tra_sua_thai_xanh`: Trà Sữa Thái Xanh Cưng (35.000 ₫)
- `prd_tra_dao_cam_sa`: Trà Đào Cam Sả Mát Lạnh (39.000 ₫)
- `prd_tra_oi_hong_dau`: Trà Ổi Hồng Dâu Tây Mọng Nước (42.000 ₫)
- `prd_luc_tra_mang_cau`: Lục Trà Mãng Cầu Tươi (45.000 ₫)
- `prd_tra_dua_luoi`: Trà Dưa Lưới Nha Đam (39.000 ₫)
- `prd_ca_phe_muoi`: Cà Phê Muối Béo Cưng (29.000 ₫)
- `prd_bac_xiu_3_tang`: Bạc Xỉu 3 Tầng Thơm Béo (32.000 ₫)
- `prd_ca_phe_phin_sua`: Cà Phê Sữa Pha Phin Đậm Vị (28.000 ₫)
- `prd_latte_sua_tuoi`: Latte Sữa Tươi Thanh Trùng (39.000 ₫)
All with modifier groups for Sugar (0%, 30%, 50%, 70%, 100%), Ice (Ấm nóng, Không đá, 50% đá, 100% đá), and Toppings (Trân châu hoàng kim, Kem cheese béo mặn, Thạch dừa lá dứa, Sương sáo thảo mộc).

- [ ] **Step 3: Verify TypeScript compilation**
Run: `npx tsc --noEmit` in `Sources/apps/storefront`
Expected: PASS with 0 errors.

- [ ] **Step 4: Commit**
```bash
git add Sources/apps/storefront/data/menu.ts Sources/apps/storefront/types/index.ts
git commit -m "feat: update menu data for Trà Sữa Cưng across milk tea, fruit tea, and coffee"
```

---

### Task 3: Cung Tea Navbar & Footer Components

**Files:**
- Modify: `Sources/apps/storefront/components/Navbar.tsx`
- Modify: `Sources/apps/storefront/components/Footer.tsx`

**Interfaces:**
- Consumes: Next.js `Link`, `usePathname`, `useCart`, `useStaffAuth`.
- Produces: Persistent global navigation and footer reflecting Cưng Tea branding, links to `/`, `/menu`, `/uu-dai`, `/ve-quan`, and `/tracking`.

- [ ] **Step 1: Update `Navbar.tsx` with Brand and Navigation Links**
Implement:
- Brand Logo: "Trà Sữa Cưng" with small badge `Cưng Tea · Daily Brew & Chill`.
- Nav links:
  - Trang Chủ (`/`)
  - Thực Đơn (`/menu`)
  - Ưu Đãi & Combo (`/uu-dai`)
  - Về Quán (`/ve-quan`)
  - Tra Cứu Đơn (`/tracking`)
- Active link styling using warm mocha/espresso indicators.
- Right actions: Cart Drawer button showing total items and staff portal pill.

- [ ] **Step 2: Update `Footer.tsx` with Store Info and Operating Hours**
Implement:
- Brand bio: "Trà Sữa Cưng - Nơi cưng chiều vị giác của bạn với trà sữa tươi mộc, trà trái cây thanh mát và cà phê mỗi ngày."
- Store location: 152 Pasteur, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh.
- Hotline: 0903 888 999 · Giờ mở cửa: 07:30 - 22:30.
- Quick navigation links and policy links (`/privacy`, `/terms`).

- [ ] **Step 3: Verify TypeScript compilation**
Run: `npx tsc --noEmit` in `Sources/apps/storefront`
Expected: PASS with 0 errors.

- [ ] **Step 4: Commit**
```bash
git add Sources/apps/storefront/components/Navbar.tsx Sources/apps/storefront/components/Footer.tsx
git commit -m "feat: update Navbar and Footer for Trà Sữa Cưng navigation"
```

---

### Task 4: Korean Aesthetic Homepage (Trang Chủ - `app/page.tsx`)

**Files:**
- Create: `Sources/apps/storefront/components/CungHero.tsx`
- Create: `Sources/apps/storefront/components/CungSignatureTrios.tsx`
- Create: `Sources/apps/storefront/components/CungSpaceTeaser.tsx`
- Modify: `Sources/apps/storefront/app/page.tsx`

**Interfaces:**
- Consumes: `MENU_ITEMS`, `useCart`.
- Produces: Redesigned landing page introducing Trà Sữa Cưng in Korean Aesthetic Style B.

- [ ] **Step 1: Implement `CungHero.tsx`**
Create warm, spacious hero banner:
- Slogan: *"Một Chút Ngọt Ngào, Thêm Nhiều Thư Thái"*
- Subtitle: "Khám phá bộ sưu tập Trà sữa mộc đậm vị, Trà trái cây nhiệt đới thanh mát và Cà phê béo ngậy được pha chế mới mỗi ngày."
- Two CTA buttons: "Khám Phá Menu" (`/menu`) and "Săn Ưu Đãi" (`/uu-dai`).
- Hero showcase image with clean rounded container.

- [ ] **Step 2: Implement `CungSignatureTrios.tsx`**
Create 3 interactive feature cards representing the 3 core product groups:
1. 🧋 **Trà Sữa Mộc:** Trà ủ chậm, sữa tươi thanh trùng, trân châu nấu mới.
2. 🍑 **Trà Trái Cây Tươi:** Hoa quả tươi theo mùa, mọng nước, giải nhiệt tức thì.
3. ☕ **Cà Phê Muối & Phin:** Cà phê Robusta & Arabica hảo hạng, lớp kem béo mặn sánh mịn.
Each card has a direct link to `/menu?category=...`.

- [ ] **Step 3: Implement `CungSpaceTeaser.tsx` & Assemble `app/page.tsx`**
Create cafe space teaser highlighting the cozy 152 Pasteur atelier and customer commitment.
Assemble in `app/page.tsx`:
```tsx
export default function HomePage() {
  return (
    <>
      <CungHero />
      <CungSignatureTrios />
      <CungSpaceTeaser />
    </>
  );
}
```

- [ ] **Step 4: Verify TypeScript compilation**
Run: `npx tsc --noEmit` in `Sources/apps/storefront`
Expected: PASS with 0 errors.

- [ ] **Step 5: Commit**
```bash
git add Sources/apps/storefront/components/CungHero.tsx Sources/apps/storefront/components/CungSignatureTrios.tsx Sources/apps/storefront/components/CungSpaceTeaser.tsx Sources/apps/storefront/app/page.tsx
git commit -m "feat: implement Korean Aesthetic homepage for Trà Sữa Cưng"
```

---

### Task 5: Dedicated Full Menu Page (`app/menu/page.tsx`)

**Files:**
- Create: `Sources/apps/storefront/app/menu/page.tsx`

**Interfaces:**
- Consumes: `MENU_ITEMS`, `CATEGORIES`, `useCart().openCustomizer`.
- Produces: Full catalog page with search, category filtering, price display, and customizer trigger.

- [ ] **Step 1: Implement `app/menu/page.tsx` with Search and Filter Tabs**
Create responsive page with:
- Page Header: "Thực Đơn Trà Sữa Cưng" with subtle subtitle.
- Search input with live debounced filtering.
- Category pills: Tất Cả, 🧋 Trà Sữa Mộc, 🍑 Trà Trái Cây, ☕ Cà Phê.
- Supports URL query parameter `?category=` (using `useSearchParams`).

- [ ] **Step 2: Implement Drink Product Cards & Customizer Integration**
Display filtered items in a 1-col (mobile) to 3-col (desktop) grid:
- 1:1 Aspect ratio drink photo with subtle rounded corners.
- Category tag, Drink Name, Taste profile description.
- Tabular price in VND.
- "Tùy Biến Ly" button that calls `openCustomizer(item)`.
- Graceful empty state when no drinks match search query.

- [ ] **Step 3: Verify TypeScript compilation**
Run: `npx tsc --noEmit` in `Sources/apps/storefront`
Expected: PASS with 0 errors.

- [ ] **Step 4: Commit**
```bash
git add Sources/apps/storefront/app/menu/page.tsx
git commit -m "feat: implement dedicated full menu page with filters and customizer"
```

---

### Task 6: Deals & Combos Page (`app/uu-dai/page.tsx`)

**Files:**
- Create: `Sources/apps/storefront/app/uu-dai/page.tsx`

**Interfaces:**
- Consumes: `useCart().showToast`.
- Produces: Promotions page with combo offers, voucher codes, and clipboard copy action.

- [ ] **Step 1: Implement `app/uu-dai/page.tsx`**
Create page with:
- Header: "Ưu Đãi & Combo Cưng" - Tiết kiệm hơn khi thưởng thức cùng bạn bè.
- Section 1: Combo Tiết Kiệm (Combo Cưng Sáng 49.000 ₫, Combo Hẹn Hò 69.000 ₫, Combo Đồng Bọn 119.000 ₫).
- Section 2: Mã Voucher Giảm Giá:
  - `CUNGTEA10`: Giảm 10% cho mọi đơn hàng.
  - `FREESHIP`: Miễn phí vận chuyển cho đơn từ 120.000 ₫.
  - `CUNGTEA20K`: Giảm 20.000 ₫ cho đơn từ 100.000 ₫.
- "Sao Chép Mã" button copying code to clipboard with `navigator.clipboard.writeText` and triggering `showToast('Đã sao chép mã ưu đãi!')`.
- CTA banner: "Đặt món ngay để áp dụng mã" navigating to `/menu`.

- [ ] **Step 2: Verify TypeScript compilation**
Run: `npx tsc --noEmit` in `Sources/apps/storefront`
Expected: PASS with 0 errors.

- [ ] **Step 3: Commit**
```bash
git add Sources/apps/storefront/app/uu-dai/page.tsx
git commit -m "feat: implement Deals and Combos page with interactive voucher copy"
```

---

### Task 7: Space & Contact Page (`app/ve-quan/page.tsx`)

**Files:**
- Create: `Sources/apps/storefront/app/ve-quan/page.tsx`

**Interfaces:**
- Produces: Brand story, atelier gallery, and contact information page.

- [ ] **Step 1: Implement `app/ve-quan/page.tsx`**
Create page with:
- Story: "Về Trà Sữa Cưng" - Hành trình tạo nên những ly đồ uống mộc thơm, an lành và cưng chiều cảm xúc khách hàng.
- Photo Gallery: 4 photos of Korean aesthetic cafe interiors (bàn gỗ ấm, góc ngồi máy lạnh yên tĩnh, quầy bar pha chế sạch sẽ).
- Store Details Box:
  - Địa chỉ: 152 Pasteur, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh.
  - Giờ mở cửa: 07:30 – 22:30 (Thứ 2 – Chủ Nhật).
  - Hotline giao hàng: 0903 888 999.
  - Tiện ích: Wifi cáp quang, điều hòa mát rượi, giữ xe máy miễn phí.

- [ ] **Step 2: Verify TypeScript compilation**
Run: `npx tsc --noEmit` in `Sources/apps/storefront`
Expected: PASS with 0 errors.

- [ ] **Step 3: Commit**
```bash
git add Sources/apps/storefront/app/ve-quan/page.tsx
git commit -m "feat: implement Space and Brand Story page for Trà Sữa Cưng"
```

---

### Task 8: Refine Drink Customizer & Cart Drawer for Style B

**Files:**
- Modify: `Sources/apps/storefront/components/CustomizerModal.tsx`
- Modify: `Sources/apps/storefront/components/CartDrawer.tsx`

**Interfaces:**
- Consumes: `useCart`, `CartItem`.
- Produces: Harmonized dialog and drawer styling matching Korean Aesthetic Style B.

- [ ] **Step 1: Refine `CustomizerModal.tsx` Styling**
Update modal:
- Background to `bg-[#FAF8F5]` / `bg-white` with soft rounded corners (`rounded-3xl`).
- Selection pill buttons for Size, Sugar, and Ice using warm mocha / espresso active styles.
- Topping check indicators matching warm caramel / mocha theme.
- "Thêm Vào Giỏ Hàng" button styled in espresso dark with live calculated price.

- [ ] **Step 2: Refine `CartDrawer.tsx` Styling**
Update cart drawer:
- Free shipping progress bar with warm amber / caramel accent.
- Cart item cards with clean typography and quantity stepper.
- Voucher input box and "Tiến Hành Đặt Hàng" button matching Style B.

- [ ] **Step 3: Verify TypeScript compilation**
Run: `npx tsc --noEmit` in `Sources/apps/storefront`
Expected: PASS with 0 errors.

- [ ] **Step 4: Commit**
```bash
git add Sources/apps/storefront/components/CustomizerModal.tsx Sources/apps/storefront/components/CartDrawer.tsx
git commit -m "style: refine CustomizerModal and CartDrawer for Cưng Tea Style B"
```

---

### Task 9: End-to-End Build Verification & Link Consistency

**Files:**
- Verify all routes and components across `Sources/apps/storefront`.

- [ ] **Step 1: Run Full TypeScript Type Check**
Run: `npx tsc --noEmit` in `Sources/apps/storefront`
Expected: 0 errors.

- [ ] **Step 2: Run Production Build**
Run: `npm run build` in `Sources/apps/storefront`
Expected: Build succeeds with static/dynamic route generation for `/`, `/menu`, `/uu-dai`, `/ve-quan`, `/tracking`.

- [ ] **Step 3: Final Commit**
```bash
git add -A
git commit -m "chore: complete customer experience redesign for Trà Sữa Cưng"
```
