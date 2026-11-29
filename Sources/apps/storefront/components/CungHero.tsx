'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useCart } from '../context/CartContext';
import { MENU_ITEMS } from '../data/menu';
import { MenuItem } from '../types';
import { apiRequest } from '../lib/api';
import { buildQuickCartItem } from '../lib/quick-add';
import { ArrowUpRight, Coffee, Leaf, Gift, Plus } from 'lucide-react';
import type { CmsSectionData } from '../lib/public-cms-home';

interface CungHeroProps {
  config?: CmsSectionData['hero'];
}

const DEAD_UNSPLASH_ID = 'photo-1558857563-b37cf5a2a225';
const safeImageUrl = (url?: string | null) =>
  !url || url.includes(DEAD_UNSPLASH_ID) ? '/tea-placeholder.svg' : url;

export default function CungHero({ config }: CungHeroProps) {
  const { openCustomizer, addToCart, showToast } = useCart();
  const [signatureDrink, setSignatureDrink] = useState<MenuItem>(MENU_ITEMS[0]);
  const [imgFailed, setImgFailed] = useState(false);
  const [quickAdding, setQuickAdding] = useState(false);

  useEffect(() => {
    let active = true;
    const loadSignatureDrink = async () => {
      try {
        const res = await apiRequest<any>('/api/v1/menu');
        if (!active || !res.ok || !Array.isArray(res.data?.items) || res.data.items.length === 0) return;
        const items = res.data.items;
        const preferred =
          items.find((it: any) => it.slug === 'tra-sua-o-long-nuong' && it.available !== false) ||
          items.find((it: any) => it.available !== false) ||
          items[0];
        if (!preferred?.slug) return;

        const detailRes = await apiRequest<any>(`/api/v1/menu/${preferred.slug}`);
        if (!active) return;
        const detail = detailRes.ok && detailRes.data ? detailRes.data : preferred;
        setSignatureDrink({
          id: detail.id || preferred.id,
          slug: detail.slug || preferred.slug,
          name: detail.name || preferred.name,
          category: detail.categoryId || preferred.categoryId || 'milktea',
          categoryName: detail.categoryName || preferred.categoryName || 'Trà Sữa Mộc',
          fromPrice: Number(detail.fromPrice ?? preferred.fromPrice ?? 35000),
          imageUrl: safeImageUrl(detail.imageUrl || preferred.imageUrl),
          available: detail.available !== false,
          tasteDescription: detail.tasteDescription || preferred.tasteDescription || '',
          elevation: detail.elevation || preferred.elevation,
          variants: Array.isArray(detail.variants) && detail.variants.length > 0 ? detail.variants : MENU_ITEMS[0].variants,
          modifierGroups: Array.isArray(detail.modifierGroups) ? detail.modifierGroups : undefined
        });
      } catch {
        // Keep static fallback
      }
    };
    void loadSignatureDrink();
    return () => { active = false; };
  }, []);

  const handleQuickAdd = async () => {
    if (quickAdding || !signatureDrink.available) return;
    setQuickAdding(true);
    try {
      const cartItem = await buildQuickCartItem(signatureDrink, 1);
      if (cartItem) {
        addToCart(cartItem);
      } else {
        showToast('Món hiện tạm ngưng phục vụ');
      }
    } finally {
      setQuickAdding(false);
    }
  };

  const badgeText = config?.badge || 'Cưng chiều vị giác mỗi ngày · Tea Atelier';
  const headline = config?.headline || 'Một chút';
  const headlineItalic = config?.headlineItalic || 'ngọt ngào';
  const description =
    config?.description ||
    'Chào mừng bạn đến với Trà Sữa Cưng. Từng ly trà sữa mộc, trà hoa quả tươi và cà phê thơm béo được chưng cất từ nguyên liệu sạch lành và sự tận tâm.';
  const imageUrl = safeImageUrl(config?.imageUrl);
  const rawPrimaryCta = config?.primaryCtaText;
  const primaryCtaText =
    !rawPrimaryCta || /^explore\s*menu$/i.test(rawPrimaryCta.trim())
      ? 'Khám phá thực đơn'
      : rawPrimaryCta;
  const primaryCtaLink = config?.primaryCtaLink || '/menu';
  const secondaryCtaText = config?.secondaryCtaText || 'Săn ưu đãi';
  const secondaryCtaLink = config?.secondaryCtaLink || '/uu-dai';
  const drinkTitle = config?.drinkTitle || signatureDrink.name;
  const drinkSubtitle =
    config?.drinkSubtitle ||
    signatureDrink.tasteDescription ||
    'Trà ô long sao lửa caramel nướng thơm lừng, hòa quyện sữa tươi béo ngậy ngọt dịu và trân châu hoàng kim.';
  const drinkPrice = config?.drinkPrice || signatureDrink.fromPrice;

  return (
    <section className="relative pt-8 pb-16 md:pt-12 md:pb-20 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto w-full">
      {/* Asymmetric 12-Col Hero */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left 7 Cols: Editorial Introduction */}
        <div className="lg:col-span-7 rounded-[16px] bg-white dark:bg-[#1C1A18] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)] p-6 sm:p-10 flex flex-col justify-between gap-8 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
          <div className="space-y-5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-[8px] bg-[#F0EBE1] dark:bg-[#262421] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)] text-[#5C534B] dark:text-[#AAA398] text-xs font-normal">
              <span className="w-1.5 h-1.5 rounded-full bg-[#D99B52]" />
              <span>{badgeText}</span>
            </div>

            <h1 className="font-brand text-4xl sm:text-5xl lg:text-[56px] font-normal text-[#2B231D] dark:text-[#EFE9DE] tracking-[-0.02em] leading-[1.06]">
              {headline}{' '}
              <span className="text-[#8C7A6B] dark:text-[#D99B52]">{headlineItalic}</span>,
              thêm nhiều thư thái
            </h1>

            <p className="text-sm sm:text-[15px] text-[#5C534B] dark:text-[#AAA398] font-normal leading-relaxed max-w-xl">
              {description}
            </p>

            {/* Primary & Secondary Actions */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href={primaryCtaLink}
                className="inline-flex items-center gap-2 px-5 h-11 rounded-[10px] bg-[#2B231D] dark:bg-[#EFE9DE] hover:bg-[#1A1410] dark:hover:bg-[#F7F3EC] text-[#FAF8F5] dark:text-[#161513] text-sm font-medium transition-colors active:scale-[0.98] group"
              >
                <Coffee className="w-4 h-4 stroke-[1.5]" />
                <span>{primaryCtaText}</span>
                <ArrowUpRight className="w-4 h-4 stroke-[1.5] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </Link>
              <Link
                href={secondaryCtaLink}
                className="inline-flex items-center gap-2 px-5 h-11 rounded-[10px] bg-[#FAF8F5] dark:bg-[#262421] hover:bg-[#F0EBE1] dark:hover:bg-[#2E2B27] text-[#2B231D] dark:text-[#EFE9DE] text-sm font-medium border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.12)] transition-colors active:scale-[0.98]"
              >
                <Gift className="w-4 h-4 stroke-[1.5] text-[#D99B52]" />
                <span>{secondaryCtaText}</span>
              </Link>
            </div>
          </div>

          {/* 3 Craft Pillars */}
          <div className="grid grid-cols-3 gap-4 pt-6 border-t border-[#F0EBE1] dark:border-[rgba(239,233,222,0.08)]">
            <div>
              <p className="text-base sm:text-lg font-medium text-[#2B231D] dark:text-[#EFE9DE] price">100%</p>
              <p className="text-xs text-[#7A7067] dark:text-[#8A847A] mt-0.5">Lá trà mộc tuyển chọn</p>
            </div>
            <div>
              <p className="text-base sm:text-lg font-medium text-[#2B231D] dark:text-[#EFE9DE] price">4 giờ</p>
              <p className="text-xs text-[#7A7067] dark:text-[#8A847A] mt-0.5">Trân châu nấu mới</p>
            </div>
            <div>
              <p className="text-base sm:text-lg font-medium text-[#D97706] dark:text-[#D99B52]">Tươi sớm</p>
              <p className="text-xs text-[#7A7067] dark:text-[#8A847A] mt-0.5">Hoa quả nhập mỗi ngày</p>
            </div>
          </div>
        </div>

        {/* Right 5 Cols: Signature Drink Moment Card */}
        <div className="lg:col-span-5 relative overflow-hidden rounded-[16px] bg-[#1C1A18] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.10)] text-[#EFE9DE] flex flex-col justify-between min-h-[380px]">
          {/* Background Product Photography */}
          {!imgFailed ? (
            <img
              src={imageUrl}
              alt={drinkTitle}
              onError={() => setImgFailed(true)}
              className="absolute inset-0 w-full h-full object-cover object-center opacity-85"
            />
          ) : (
            <div
              aria-hidden="true"
              className="absolute inset-0 flex items-center justify-center opacity-20"
            >
              <Leaf className="w-36 h-36 stroke-[1] text-[#D99B52]" />
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#12110F] via-[#12110F]/55 to-[#12110F]/15" />

          {/* Top Signature Tag */}
          <div className="relative p-6 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-[#12110F]/75 backdrop-blur-sm border border-[rgba(239,233,222,0.12)] text-xs font-medium text-[#D99B52]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#D99B52]" />
              <span>Bestseller thủ công</span>
            </span>
            <span className="text-xs font-normal text-[#EFE9DE]/85 bg-[#12110F]/65 backdrop-blur-sm px-2.5 py-1 rounded-[6px]">
              Pha tươi theo ly
            </span>
          </div>

          {/* Bottom Drink Info & 1-Tap Quick Add + Customize */}
          <div className="relative p-6 space-y-4">
            <div className="space-y-1.5">
              <h2 className="font-brand text-2xl sm:text-3xl font-normal text-[#EFE9DE] leading-tight">
                {drinkTitle}
              </h2>
              <p className="text-xs text-[#AAA398] font-normal leading-relaxed line-clamp-2">
                {drinkSubtitle}
              </p>
            </div>

            <div className="pt-4 border-t border-[rgba(239,233,222,0.12)] flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-xs text-[#AAA398] block">Giá từ</span>
                <span className="text-2xl font-medium text-[#EFE9DE] price">
                  {drinkPrice.toLocaleString('vi-VN')} ₫
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={quickAdding || !signatureDrink.available}
                  onClick={() => void handleQuickAdd()}
                  className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-[10px] bg-[#EFE9DE] hover:bg-[#F7F3EC] disabled:opacity-50 text-[#161513] text-xs font-medium transition-colors cursor-pointer active:scale-[0.98]"
                >
                  <Plus className="w-4 h-4 stroke-[1.5]" />
                  <span>{quickAdding ? 'Đang thêm' : 'Thêm nhanh'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => openCustomizer(signatureDrink)}
                  className="inline-flex items-center gap-1 px-3 h-10 rounded-[10px] bg-white/10 hover:bg-white/18 text-[#EFE9DE] border border-white/15 text-xs font-medium transition-colors cursor-pointer"
                >
                  <span>Tùy biến</span>
                  <ArrowUpRight className="w-4 h-4 stroke-[1.5]" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
