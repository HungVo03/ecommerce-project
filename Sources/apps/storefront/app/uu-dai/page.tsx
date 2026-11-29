'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useCart } from '../../context/CartContext';
import { useStaffAuth, isCustomerActor } from '../../context/StaffAuthContext';
import { MENU_ITEMS } from '../../data/menu';
import { apiRequest } from '../../lib/api';
import { buildQuickCartItem } from '../../lib/quick-add';
import type { MenuItem } from '../../types';
import { Copy, Check, ArrowUpRight, Crown, Coffee, Tag, Plus } from 'lucide-react';

interface ComboDef {
  id: string;
  name: string;
  price: number;
  originalPrice: number;
  desc: string;
  imageUrl: string;
  badge: string;
  drinkSlugs: string[];
}

const COMBOS: ComboDef[] = [
  {
    id: 'combo_sang',
    name: 'Combo Cưng Sáng Tỉnh Táo',
    price: 49000,
    originalPrice: 61000,
    desc: '1 Cà Phê Muối Béo Cưng (M) và 1 Bạc Xỉu 3 Tầng Thơm Béo (M). Khởi đầu ngày mới tràn đầy cảm hứng.',
    imageUrl: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=600&q=80',
    badge: 'Cà phê sáng',
    drinkSlugs: ['ca-phe-muoi-beo-cung', 'bac-xiu-3-tang-thom-beo'],
  },
  {
    id: 'combo_hen_ho',
    name: 'Combo Hẹn Hò Ngọt Ngào',
    price: 69000,
    originalPrice: 74000,
    desc: '1 Trà Sữa Nướng Cưng (M) và 1 Trà Đào Cam Sả Mát Lạnh (M). Một béo thơm, một thanh mát cho hai người.',
    imageUrl: '/tea-placeholder.svg',
    badge: 'Cặp đôi Cưng',
    drinkSlugs: ['tra-sua-nuong-cung', 'tra-dao-cam-sa-mat-lanh'],
  },
  {
    id: 'combo_dong_bon',
    name: 'Combo Đồng Bọn 3 Ly',
    price: 119000,
    originalPrice: 129000,
    desc: '1 Trà Sữa Ô Long Kem Cheese (M), 1 Trà Ổi Hồng Dâu Tây (M) và 1 Lục Trà Mãng Cầu Tươi (M).',
    imageUrl: 'https://images.unsplash.com/photo-1556881286-fc6915169721?auto=format&fit=crop&w=600&q=80',
    badge: 'Nhóm 3 người',
    drinkSlugs: ['tra-sua-o-long-kem-cheese', 'tra-oi-hong-dau-tay', 'luc-tra-mang-cau-tuoi'],
  },
];

const VOUCHERS = [
  {
    code: 'CUNGTEA10',
    primary: '-10%',
    sublabel: 'Giảm theo đơn',
    stubClass: 'bg-[#2B231D] text-[#FAF8F5] dark:bg-[#262421] dark:text-[#EFE9DE]',
    title: 'Giảm 10% cho toàn bộ đơn hàng',
    desc: 'Áp dụng cho khách hàng hội viên đặt món trực tuyến qua website.',
    expiry: 'HSD: 31/12/2026',
    minSpend: 'Mọi giá trị đơn',
  },
  {
    code: 'FREESHIP',
    primary: 'Freeship',
    sublabel: 'Miễn phí giao',
    stubClass: 'bg-[#8A5200] text-[#FAF8F5] dark:bg-[#7A4808] dark:text-[#EFE9DE]',
    title: 'Miễn phí giao hàng tận nơi',
    desc: 'Tự động giảm 100% phí giao hàng khu vực nội thành TP. Hồ Chí Minh.',
    expiry: 'HSD: 31/12/2026',
    minSpend: 'Đơn từ 120.000 ₫',
  },
  {
    code: 'CUNGTEA20K',
    primary: '-20K',
    sublabel: 'Giảm trực tiếp',
    stubClass: 'bg-[#1E3F32] text-[#FAF8F5] dark:bg-[#193329] dark:text-[#EFE9DE]',
    title: 'Giảm ngay 20.000 ₫ trực tiếp',
    desc: 'Ưu đãi đặc quyền dành cho đơn hàng từ 3 ly bất kỳ.',
    expiry: 'HSD: 31/12/2026',
    minSpend: 'Đơn từ 100.000 ₫',
  },
];

export default function PromotionsPage() {
  const { showToast, addToCart, applyCoupon, couponCode: activeCartCoupon, setIsCartOpen } = useCart();
  const { isAuthenticated, actor } = useStaffAuth();
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [addingComboId, setAddingComboId] = useState<string | null>(null);
  const [liveMenu, setLiveMenu] = useState<MenuItem[]>(MENU_ITEMS);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;
    void apiRequest<any>('/api/v1/menu?limit=50').then(res => {
      if (!active || !res.ok || !Array.isArray(res.data?.items) || res.data.items.length === 0) return;
      const mapped: MenuItem[] = res.data.items.map((it: any) => {
        const matched = MENU_ITEMS.find(
          m => m.id === it.id || m.slug === it.slug || m.name.toLowerCase() === it.name.toLowerCase()
        );
        return {
          id: it.id,
          slug: it.slug || matched?.slug || it.id,
          name: it.name,
          category: it.categoryId || matched?.category || 'milktea',
          categoryName: matched?.categoryName || 'Trà Sữa Cưng',
          fromPrice: it.fromPrice ?? matched?.fromPrice ?? 0,
          tasteDescription: it.tasteDescription || matched?.tasteDescription || '',
          imageUrl: it.imageUrl || matched?.imageUrl || '/tea-placeholder.svg',
          available: it.available !== false,
          variants: Array.isArray(it.variants) ? it.variants : matched?.variants ?? [],
          modifierGroups: Array.isArray(it.modifierGroups) ? it.modifierGroups : matched?.modifierGroups,
        };
      });
      setLiveMenu(mapped);
    });
    return () => {
      active = false;
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const handleCopy = (code: string) => {
    if (navigator?.clipboard?.writeText) {
      void navigator.clipboard.writeText(code);
    }
    setCopiedCode(code);
    showToast(`Đã sao chép mã ${code}`);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopiedCode(null), 2400);
  };

  const handleApplyVoucher = async (code: string) => {
    if (await applyCoupon(code)) {
      setIsCartOpen(true);
    }
  };

  const handleAddCombo = async (combo: ComboDef) => {
    if (addingComboId) return;
    setAddingComboId(combo.id);
    try {
      const availableLive = liveMenu.filter(m => m.available);
      let addedCount = 0;
      for (let i = 0; i < combo.drinkSlugs.length; i += 1) {
        const slug = combo.drinkSlugs[i];
        const matched =
          liveMenu.find(m => m.slug === slug && m.available) ||
          (availableLive.length > 0 ? availableLive[i % availableLive.length] : undefined) ||
          MENU_ITEMS.find(m => m.slug === slug);
        if (!matched || !matched.available) continue;
        const cartItem = await buildQuickCartItem(matched, 1);
        if (cartItem) {
          addToCart(cartItem);
          addedCount += 1;
        }
      }
      if (addedCount > 0) {
        showToast(`Đã thêm ${combo.name} (${addedCount} ly) vào giỏ`);
        setIsCartOpen(true);
      } else {
        showToast('Các món trong combo hiện tạm hết');
      }
    } finally {
      setAddingComboId(null);
    }
  };

  const isMember = Boolean(isAuthenticated && actor && isCustomerActor(actor));

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12 space-y-12">
      {/* Header + Member Lounge Shortcut */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 space-y-3 flex flex-col justify-center">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-[#7A7067] dark:text-[#D99B52]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#D99B52]" />
            <span>Khuyến mãi &amp; voucher đặc quyền</span>
          </div>
          <h1 className="font-brand text-3xl sm:text-5xl font-normal text-[#2B231D] dark:text-[#EFE9DE] tracking-[-0.02em] leading-[1.08]">
            Ưu đãi &amp; combo{' '}
            <span className="text-[#8C7A6B] dark:text-[#D99B52]">cưng chiều bạn</span>
          </h1>
          <p className="text-sm text-[#5C534B] dark:text-[#AAA398] font-normal leading-relaxed max-w-xl">
            Chọn nhanh combo gợi ý với một lần chạm hoặc gắn trực tiếp mã giảm giá vào giỏ hàng của bạn.
          </p>
        </div>

        {/* Member Club Card — unified warm espresso card */}
        <div className="lg:col-span-5 rounded-[16px] bg-[#231E1A] dark:bg-[#1C1A18] border border-[#382F28] dark:border-[rgba(239,233,222,0.10)] text-[#FAF8F5] dark:text-[#EFE9DE] p-6 flex flex-col justify-between gap-4 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-xs text-[#C7B9A7] dark:text-[#AAA398]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#D99B52]" />
                <span>Cưng Tea Member Lounge</span>
              </div>
              <h2 className="font-brand text-2xl font-normal text-[#FAF8F5] dark:text-[#EFE9DE]">
                {isMember ? `Kho ưu đãi của ${actor?.displayName}` : 'Mở khóa ưu đãi riêng hội viên'}
              </h2>
            </div>
            <div className="w-9 h-9 rounded-[10px] bg-white/10 border border-white/10 flex items-center justify-center shrink-0 text-[#D99B52]">
              <Crown className="w-4 h-4 stroke-[1.5]" />
            </div>
          </div>

          <p className="text-xs text-[#C7B9A7] dark:text-[#AAA398] font-normal leading-relaxed">
            {isMember
              ? 'Truy cập trang Hội Viên để xem mã tặng riêng, theo dõi tiến độ thăng hạng và áp dụng một chạm.'
              : 'Đăng nhập tài khoản hội viên để nhận mã giảm giá theo hạng thẻ và tự động kiểm tra điều kiện đơn.'}
          </p>

          <div>
            <Link
              href={isMember ? '/hoi-vien' : '/login?redirect=/hoi-vien'}
              className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#FAF8F5] hover:bg-[#EFE9DE] text-[#1A1410] px-4 h-10 text-xs font-medium transition-colors active:scale-[0.98]"
            >
              <span>{isMember ? 'Vào trang Hội Viên' : 'Đăng nhập hội viên'}</span>
              <ArrowUpRight className="w-4 h-4 stroke-[1.5]" />
            </Link>
          </div>
        </div>
      </div>

      {/* Section 1: Combo Tiết Kiệm (1-Tap Add Combo) */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)] pb-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-[#7A7067] dark:text-[#D99B52]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#D99B52]" />
              <span>Gợi ý tiết kiệm</span>
            </div>
            <h2 className="font-brand text-2xl sm:text-3xl font-normal text-[#2B231D] dark:text-[#EFE9DE]">
              Combo đồ uống gợi ý
            </h2>
          </div>
          <Link
            href="/menu"
            className="text-xs font-medium text-[#5C534B] dark:text-[#AAA398] hover:text-[#2B231D] dark:hover:text-[#EFE9DE] inline-flex items-center gap-1 transition-colors"
          >
            <span>Tự chọn ly riêng</span>
            <ArrowUpRight className="w-4 h-4 stroke-[1.5]" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {COMBOS.map(combo => {
            const isAdding = addingComboId === combo.id;
            return (
              <article
                key={combo.id}
                className="group bg-white dark:bg-[#1C1A18] rounded-[16px] p-4 sm:p-5 border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)] hover:border-[#C58F49]/70 dark:hover:border-[rgba(239,233,222,0.20)] transition-colors duration-200 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3.5">
                  <div className="relative rounded-[10px] overflow-hidden aspect-[4/3] bg-[#262421]">
                    {!failedImages[combo.id] ? (
                      <img
                        src={combo.imageUrl}
                        alt={combo.name}
                        loading="lazy"
                        decoding="async"
                        onError={() => setFailedImages(prev => ({ ...prev, [combo.id]: true }))}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[#8A847A]">
                        <Coffee className="w-10 h-10 stroke-[1.5]" />
                      </div>
                    )}
                    <span className="absolute top-3 left-3 bg-[#12110F]/80 backdrop-blur-xs text-[#EFE9DE] text-xs font-medium px-2.5 py-1 rounded-[6px] border border-[rgba(239,233,222,0.10)]">
                      {combo.badge}
                    </span>
                    <span className="absolute bottom-3 right-3 bg-[#D97706] text-white text-xs font-medium px-2.5 py-1 rounded-[6px] price">
                      Tiết kiệm {(combo.originalPrice - combo.price).toLocaleString('vi-VN')} ₫
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <h3 className="text-base font-medium text-[#2B231D] dark:text-[#EFE9DE] leading-snug">
                      {combo.name}
                    </h3>
                    <p className="text-xs text-[#5C534B] dark:text-[#AAA398] font-normal leading-relaxed">
                      {combo.desc}
                    </p>
                  </div>
                </div>

                <div className="pt-4 border-t border-[#F0EBE1] dark:border-[rgba(239,233,222,0.08)] flex items-center justify-between gap-3">
                  <div className="flex items-baseline gap-2">
                    <span className="text-lg font-medium text-[#2B231D] dark:text-[#EFE9DE] price">
                      {combo.price.toLocaleString('vi-VN')} ₫
                    </span>
                    <span className="text-xs text-[#7A7067] dark:text-[#8A847A] line-through price">
                      {combo.originalPrice.toLocaleString('vi-VN')} ₫
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={isAdding}
                    onClick={() => void handleAddCombo(combo)}
                    className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-[10px] bg-[#2B231D] dark:bg-[#EFE9DE] hover:bg-[#1A1410] dark:hover:bg-[#F7F3EC] disabled:opacity-50 text-[#FAF8F5] dark:text-[#161513] text-xs font-medium transition-colors cursor-pointer shrink-0 active:scale-[0.98]"
                  >
                    <Plus className="w-4 h-4 stroke-[1.5]" />
                    <span>{isAdding ? 'Đang thêm' : 'Thêm combo'}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Section 2: Perforated Artisan Ticket-Stub Vouchers (1-Tap Apply + Copy) */}
      <section className="space-y-5">
        <div className="space-y-1 border-b border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)] pb-4">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-[#7A7067] dark:text-[#D99B52]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#D99B52]" />
            <span>Mã giảm giá trực tuyến</span>
          </div>
          <h2 className="font-brand text-2xl sm:text-3xl font-normal text-[#2B231D] dark:text-[#EFE9DE]">
            Voucher áp dụng tại giỏ hàng
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
          {VOUCHERS.map(v => {
            const isCopied = copiedCode === v.code;
            const isApplied = activeCartCoupon?.toUpperCase() === v.code;
            return (
              <article
                key={v.code}
                className={`group relative flex flex-col sm:flex-row rounded-[16px] bg-white dark:bg-[#1C1A18] border transition-colors duration-200 overflow-hidden ${
                  isApplied
                    ? 'border-[#16A34A] dark:border-[#4CC38A]'
                    : 'border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)] hover:border-[#C58F49]/70 dark:hover:border-[rgba(239,233,222,0.20)]'
                }`}
              >
                {/* Left Perforated Reward Stub */}
                <div
                  className={`relative sm:w-36 shrink-0 p-5 flex sm:flex-col items-center sm:items-start justify-between gap-2 ${v.stubClass}`}
                >
                  <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-[6px] bg-white/12 text-white/90">
                    Ưu đãi quán
                  </span>
                  <div className="sm:my-auto text-right sm:text-left">
                    <p className="text-2xl font-medium tracking-tight leading-none price">{v.primary}</p>
                    <p className="text-xs opacity-80 mt-1.5">{v.sublabel}</p>
                  </div>
                  <div
                    aria-hidden="true"
                    className="hidden sm:block absolute top-3 bottom-3 right-0 border-r border-dashed border-white/20"
                  />
                  <div
                    aria-hidden="true"
                    className="hidden sm:block absolute -top-2.5 -right-2.5 w-5 h-5 rounded-full bg-[#FAF8F5] dark:bg-[#161513]"
                  />
                  <div
                    aria-hidden="true"
                    className="hidden sm:block absolute -bottom-2.5 -right-2.5 w-5 h-5 rounded-full bg-[#FAF8F5] dark:bg-[#161513]"
                  />
                </div>

                {/* Right Ticket Body */}
                <div className="flex-1 p-5 flex flex-col justify-between gap-4 min-w-0">
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-base font-medium text-[#2B231D] dark:text-[#EFE9DE] leading-snug">
                        {v.title}
                      </h3>
                      <span className="shrink-0 font-mono text-xs font-medium px-2.5 py-1 rounded-[6px] bg-[#F0EBE1] dark:bg-[#262421] text-[#2B231D] dark:text-[#EFE9DE] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.12)]">
                        {v.code}
                      </span>
                    </div>
                    <p className="text-xs text-[#5C534B] dark:text-[#AAA398] leading-relaxed">{v.desc}</p>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px]">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] bg-[#FAF8F5] dark:bg-[#262421] text-[#5C534B] dark:text-[#AAA398] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.10)] price">
                        <Tag className="w-3.5 h-3.5 stroke-[1.5] text-[#7A7067] dark:text-[#8A847A]" />
                        {v.minSpend}
                      </span>
                      <span className="text-[#7A7067] dark:text-[#8A847A]">{v.expiry}</span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#F0EBE1] dark:border-[rgba(239,233,222,0.08)] flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopy(v.code)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5C534B] dark:text-[#AAA398] hover:text-[#2B231D] dark:hover:text-[#EFE9DE] px-2.5 h-9 rounded-[8px] hover:bg-[#F0EBE1] dark:hover:bg-[#262421] transition-colors cursor-pointer"
                    >
                      {isCopied ? (
                        <>
                          <Check className="w-4 h-4 stroke-[1.5] text-[#16A34A] dark:text-[#4CC38A]" />
                          <span className="text-[#16A34A] dark:text-[#4CC38A]">Đã chép</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4 stroke-[1.5]" />
                          <span>Sao chép mã</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => (isApplied ? setIsCartOpen(true) : void handleApplyVoucher(v.code))}
                      className={`inline-flex items-center gap-1.5 rounded-[10px] px-4 h-9 text-xs font-medium transition-colors cursor-pointer active:scale-[0.98] ${
                        isApplied
                          ? 'bg-[#16A34A] dark:bg-[#4CC38A] text-white dark:text-[#161513]'
                          : 'bg-[#2B231D] dark:bg-[#EFE9DE] hover:bg-[#1A1410] dark:hover:bg-[#F7F3EC] text-[#FAF8F5] dark:text-[#161513]'
                      }`}
                    >
                      {isApplied ? (
                        <>
                          <Check className="w-4 h-4 stroke-[1.5]" />
                          <span>Đang áp dụng</span>
                        </>
                      ) : (
                        <span>Áp dụng ngay</span>
                      )}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
