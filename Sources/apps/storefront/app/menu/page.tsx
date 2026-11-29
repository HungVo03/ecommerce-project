'use client';

import React, { useState, useMemo, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { MenuItem } from '../../types';
import { CATEGORIES, MENU_ITEMS } from '../../data/menu';
import { useCart } from '../../context/CartContext';
import { Search, X, Coffee, Plus, SlidersHorizontal } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { buildQuickCartItem } from '../../lib/quick-add';
import { LucianSlidingTabs, type SlidingTabOption } from '../backoffice/components/lucian/LucianSlidingTabs';

function stripEmojiPrefix(text: string): string {
  return text.replace(/^[\p{Emoji_Presentation}\p{Extended_Pictographic}\uFE0F\s]+/gu, '').trim();
}

function MenuContent() {
  const searchParams = useSearchParams();
  const initialCat = searchParams?.get('category') || 'all';

  const { openCustomizer, addToCart, showToast } = useCart();
  const [selectedCategory, setSelectedCategory] = useState<string>(initialCat);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<'default' | 'price-asc' | 'price-desc'>('default');
  const [menuItems, setMenuItems] = useState<MenuItem[]>(MENU_ITEMS);
  const [categories, setCategories] = useState(CATEGORIES);
  const [isLoading, setIsLoading] = useState(false);
  const [quickAddingId, setQuickAddingId] = useState<string | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (searchParams?.get('category')) {
      setSelectedCategory(searchParams.get('category')!);
    }
  }, [searchParams]);

  useEffect(() => {
    async function fetchLiveMenu() {
      setIsLoading(true);
      try {
        const res = await apiRequest<any>('/api/v1/menu?limit=50');
        if (res.ok && res.data && Array.isArray(res.data.items) && res.data.items.length > 0) {
          const apiCats: Array<{ id: string; name: string }> = Array.isArray(res.data.categories)
            ? res.data.categories.map((c: { id: string; name: string }) => ({
                id: c.id,
                name: stripEmojiPrefix(c.name) || c.name,
              }))
            : [];
          if (apiCats.length > 0) {
            setCategories([{ id: 'all', name: 'Tất cả' }, ...apiCats]);
          }
          const mapped = res.data.items.map((it: any) => {
            const matchedFallback = MENU_ITEMS.find(
              m => m.id === it.id || m.slug === it.slug || m.name.toLowerCase() === it.name.toLowerCase()
            );
            const catId = it.categoryId || matchedFallback?.category || 'milktea';
            const catObj = apiCats.find(c => c.id === catId);
            return {
              id: it.id,
              slug: it.slug || matchedFallback?.slug || it.id,
              name: it.name,
              category: catId,
              categoryName: catObj?.name || matchedFallback?.categoryName || 'Trà Sữa Cưng',
              fromPrice: it.fromPrice ?? matchedFallback?.fromPrice ?? 0,
              tasteDescription: it.tasteDescription || matchedFallback?.tasteDescription || '',
              imageUrl:
                !it.imageUrl || String(it.imageUrl).includes('photo-1558857563-b37cf5a2a225')
                  ? matchedFallback?.imageUrl || '/tea-placeholder.svg'
                  : it.imageUrl,
              available: it.available !== undefined ? it.available : matchedFallback?.available ?? true,
              elevation: it.elevation || matchedFallback?.elevation,
              variants: Array.isArray(it.variants) ? it.variants : matchedFallback?.variants ?? [],
              modifierGroups: Array.isArray(it.modifierGroups)
                ? it.modifierGroups
                : matchedFallback?.modifierGroups,
            };
          });
          setMenuItems(mapped);
        }
      } catch {
        // Fallback silently to local MENU_ITEMS
      } finally {
        setIsLoading(false);
      }
    }
    void fetchLiveMenu();
  }, []);

  const filteredItems = useMemo(() => {
    const result = menuItems.filter(item => {
      const matchCategory = selectedCategory === 'all' || item.category === selectedCategory;
      const matchQuery =
        searchQuery.trim() === '' ||
        item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.tasteDescription.toLowerCase().includes(searchQuery.toLowerCase());
      return matchCategory && matchQuery;
    });

    if (sortBy === 'price-asc') {
      result.sort((a, b) => a.fromPrice - b.fromPrice);
    } else if (sortBy === 'price-desc') {
      result.sort((a, b) => b.fromPrice - a.fromPrice);
    }

    return result;
  }, [selectedCategory, searchQuery, sortBy, menuItems]);

  const categoryTabs: SlidingTabOption<string>[] = useMemo(
    () =>
      categories.map(cat => ({
        id: cat.id,
        label: stripEmojiPrefix(cat.name) || cat.name,
      })),
    [categories]
  );

  const handleQuickAdd = async (item: MenuItem) => {
    if (!item.available || quickAddingId === item.id) return;
    setQuickAddingId(item.id);
    try {
      const cartItem = await buildQuickCartItem(item, 1);
      if (cartItem) {
        addToCart(cartItem);
      } else {
        showToast('Món hiện tạm ngưng phục vụ');
      }
    } finally {
      setQuickAddingId(null);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12 space-y-8">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-[#7A7067] dark:text-[#D99B52]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#D99B52]" />
            <span>Thực đơn thủ công · Trà Sữa Cưng</span>
          </div>
          <h1 className="font-brand text-3xl sm:text-5xl font-normal text-[#2B231D] dark:text-[#EFE9DE] tracking-[-0.02em] leading-[1.08]">
            Tuyển tập thức uống{' '}
            <span className="text-[#8C7A6B] dark:text-[#D99B52]">đậm vị &amp; mát lành</span>
          </h1>
          <p className="text-sm text-[#5C534B] dark:text-[#AAA398] font-normal leading-relaxed">
            Pha chế thủ công từ lá trà mộc tuyển chọn, trái cây tươi trong ngày và cà phê sạch Tây Nguyên. Bấm Thêm nhanh để chọn ngay ly tiêu chuẩn hoặc Tùy biến theo khẩu vị.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 self-start md:self-end rounded-[10px] bg-white dark:bg-[#1C1A18] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)] px-3.5 h-9 text-xs text-[#5C534B] dark:text-[#AAA398] shrink-0">
          <span>Hiển thị</span>
          <strong className="font-medium text-[#2B231D] dark:text-[#EFE9DE] price">
            {filteredItems.length}
          </strong>
          <span>thức uống</span>
        </div>
      </div>

      {/* Filter & Search Panel */}
      <div className="space-y-4 bg-white dark:bg-[#1C1A18] p-4 sm:p-5 rounded-[16px] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)]">
        {/* Lucian #039 Sliding Pill Category Filter */}
        <LucianSlidingTabs
          tabs={categoryTabs}
          value={selectedCategory}
          onChange={setSelectedCategory}
          ariaLabel="Danh mục thức uống"
        />

        {/* Search & Sort Controls */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-4 border-t border-[#F0EBE1] dark:border-[rgba(239,233,222,0.08)]">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 stroke-[1.5] text-[#7A7067] dark:text-[#8A847A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Tìm tên món hoặc hương vị"
              aria-label="Tìm kiếm thức uống"
              className="w-full h-10 pl-10 pr-9 rounded-[10px] text-xs bg-[#FAF8F5] dark:bg-[#262421] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.12)] text-[#2B231D] dark:text-[#EFE9DE] focus:outline-none focus:border-[#2B231D] dark:focus:border-[#D99B52] placeholder:text-[#7A7067]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Xóa từ khóa tìm kiếm"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#7A7067] hover:text-[#2B231D] dark:hover:text-[#EFE9DE] cursor-pointer"
              >
                <X className="w-4 h-4 stroke-[1.5]" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto text-xs text-[#5C534B] dark:text-[#AAA398]">
            <label htmlFor="menu-sort-select" className="text-xs hidden sm:inline">
              Sắp xếp
            </label>
            <select
              id="menu-sort-select"
              aria-label="Sắp xếp thực đơn"
              value={sortBy}
              onChange={e => setSortBy(e.target.value as 'default' | 'price-asc' | 'price-desc')}
              className="min-h-10 py-2 bg-[#FAF8F5] dark:bg-[#262421] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.12)] rounded-[10px] px-3.5 text-xs leading-normal text-[#2B231D] dark:text-[#EFE9DE] font-medium focus:outline-none focus:border-[#2B231D] dark:focus:border-[#D99B52]"
            >
              <option value="default">Phổ biến nhất</option>
              <option value="price-asc">Giá thấp đến cao</option>
              <option value="price-desc">Giá cao đến thấp</option>
            </select>
          </div>
        </div>
      </div>

      {/* Drink Items Grid */}
      {isLoading && menuItems.length === 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
          {[0, 1, 2, 3].map(idx => (
            <div
              key={idx}
              className="h-80 rounded-[16px] bg-white dark:bg-[#1C1A18] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)]"
            />
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="text-center py-14 bg-white dark:bg-[#1C1A18] rounded-[16px] border border-dashed border-[#D8CFC2] dark:border-[rgba(239,233,222,0.14)] p-8 space-y-3">
          <div className="w-11 h-11 rounded-[10px] bg-[#F0EBE1] dark:bg-[#262421] text-[#7A7067] dark:text-[#AAA398] flex items-center justify-center mx-auto">
            <Coffee className="w-5 h-5 stroke-[1.5]" />
          </div>
          <h3 className="text-base font-medium text-[#2B231D] dark:text-[#EFE9DE]">
            Không tìm thấy đồ uống phù hợp
          </h3>
          <p className="text-xs text-[#5C534B] dark:text-[#AAA398]">
            Thử tìm kiếm với từ khóa khác hoặc xóa bộ lọc danh mục.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('all');
              setSearchQuery('');
            }}
            className="px-4 h-9 rounded-[10px] bg-[#2B231D] dark:bg-[#EFE9DE] text-[#FAF8F5] dark:text-[#161513] text-xs font-medium mt-1 cursor-pointer"
          >
            Xem tất cả món
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
          {filteredItems.map(item => {
            const isAddingThis = quickAddingId === item.id;
            return (
              <article
                key={item.id}
                className="group bg-white dark:bg-[#1C1A18] rounded-[16px] p-4 border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)] hover:border-[#C58F49]/70 dark:hover:border-[rgba(239,233,222,0.20)] transition-colors duration-200 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  {/* Drink Photo */}
                  <div className="relative rounded-[10px] overflow-hidden aspect-[4/3] bg-[#262421]">
                    {!failedImages[item.id] ? (
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        loading="lazy"
                        decoding="async"
                        onError={() => setFailedImages(prev => ({ ...prev, [item.id]: true }))}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[#8A847A]">
                        <Coffee className="w-9 h-9 stroke-[1.5]" />
                      </div>
                    )}
                    {item.elevation && (
                      <span className="absolute bottom-2.5 left-2.5 bg-[#12110F]/80 backdrop-blur-xs text-[#EFE9DE] text-[11px] font-normal px-2.5 py-0.5 rounded-[6px] border border-[rgba(239,233,222,0.10)] max-w-[85%] truncate">
                        {item.elevation}
                      </span>
                    )}
                    {!item.available && (
                      <span className="absolute inset-0 bg-[#12110F]/70 backdrop-blur-xs flex items-center justify-center text-[#EFE9DE] text-xs font-medium">
                        Tạm hết món
                      </span>
                    )}
                  </div>

                  {/* Details */}
                  <div className="space-y-1">
                    <span className="text-xs text-[#7A7067] dark:text-[#D99B52] font-medium block truncate">
                      {stripEmojiPrefix(item.categoryName || 'Trà Sữa Cưng')}
                    </span>
                    <h3 className="text-sm font-medium text-[#2B231D] dark:text-[#EFE9DE] leading-snug line-clamp-1">
                      {item.name}
                    </h3>
                    <p className="text-xs text-[#5C534B] dark:text-[#AAA398] font-normal leading-relaxed line-clamp-2">
                      {item.tasteDescription}
                    </p>
                  </div>
                </div>

                {/* Price & 1-Tap Actions */}
                <div className="pt-3 border-t border-[#F0EBE1] dark:border-[rgba(239,233,222,0.08)] space-y-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs text-[#7A7067] dark:text-[#8A847A]">Giá từ</span>
                    <span className="text-base font-medium text-[#2B231D] dark:text-[#EFE9DE] price">
                      {item.fromPrice.toLocaleString('vi-VN')} ₫
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={!item.available || isAddingThis}
                      onClick={() => void handleQuickAdd(item)}
                      className={`flex-1 inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-[10px] text-xs font-medium transition-colors cursor-pointer active:scale-[0.98] ${
                        item.available
                          ? 'bg-[#2B231D] dark:bg-[#EFE9DE] hover:bg-[#1A1410] dark:hover:bg-[#F7F3EC] text-[#FAF8F5] dark:text-[#161513]'
                          : 'bg-[#F0EBE1] dark:bg-[#262421] text-[#8A847A] cursor-not-allowed'
                      }`}
                    >
                      <Plus className="w-4 h-4 stroke-[1.5]" />
                      <span>{isAddingThis ? 'Đang thêm' : 'Thêm nhanh'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={!item.available}
                      onClick={() => openCustomizer(item)}
                      aria-label={`Tùy biến ${item.name}`}
                      title="Chọn size, đường, đá & topping"
                      className="inline-flex items-center justify-center gap-1 h-9 px-3 rounded-[10px] bg-[#FAF8F5] dark:bg-[#262421] hover:bg-[#F0EBE1] dark:hover:bg-[#2E2B27] text-[#2B231D] dark:text-[#EFE9DE] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.12)] disabled:opacity-45 text-xs font-medium transition-colors cursor-pointer shrink-0"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5 stroke-[1.5]" />
                      <span>Tùy biến</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function MenuPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-16 text-center text-xs text-[#7A7067]">
          Đang tải thực đơn
        </div>
      }
    >
      <MenuContent />
    </Suspense>
  );
}
