'use client';

import React, { useState, useEffect } from 'react';
import { useCart } from '../context/CartContext';
import { CartItem } from '../types';
import { X, ArrowRight, Check } from 'lucide-react';
import ModalPortal from './ModalPortal';

export default function CustomizerModal() {
  const { activeItemForCustomizer, closeCustomizer, addToCart, showToast } = useCart();

  const item = activeItemForCustomizer;

  const [selectedVariantId, setSelectedVariantId] = useState('');
  const [selectedSugar, setSelectedSugar] = useState<string>('50%');
  const [selectedSugarOptionId, setSelectedSugarOptionId] = useState<string>('');
  const [selectedIce, setSelectedIce] = useState<string>('50% đá');
  const [selectedIceOptionId, setSelectedIceOptionId] = useState<string>('');
  const [selectedToppings, setSelectedToppings] = useState<Array<{ groupId: string; name: string; price: number; optionId: string }>>([]);
  const [note, setNote] = useState<string>('');

  const isOptionAvailable = (opt: { available?: boolean; suspended?: boolean }) =>
    opt.available !== false && !opt.suspended;

  const groups = item?.modifierGroups || [];
  const sugarGroup = groups.find(g => /ngọt|đường|sugar/i.test(g.name));
  const iceGroup = groups.find(g => g !== sugarGroup && /đá|ice|nhiệt/i.test(g.name));
  const toppingGroups = groups.filter(g => g !== sugarGroup && g !== iceGroup);

  // Reset states when item changes
  useEffect(() => {
    if (item) {
      setSelectedVariantId(item.variants.find(v => v.available)?.id || '');

      const allGroups = item.modifierGroups || [];
      const sGroup = allGroups.find(g => /ngọt|đường|sugar/i.test(g.name));
      const iGroup = allGroups.find(g => g !== sGroup && /đá|ice|nhiệt/i.test(g.name));

      if (sGroup) {
        const availSugar = sGroup.options.filter(isOptionAvailable);
        const defSugar =
          availSugar.find(o => o.isDefault) ||
          availSugar.find(o => /50%/.test(o.name)) ||
          (sGroup.minSelections > 0 ? availSugar[0] : undefined);
        setSelectedSugarOptionId(defSugar?.id || '');
        setSelectedSugar(defSugar?.name || '50%');
      } else {
        setSelectedSugarOptionId('');
        setSelectedSugar('50%');
      }

      if (iGroup) {
        const availIce = iGroup.options.filter(isOptionAvailable);
        const defIce =
          availIce.find(o => o.isDefault) ||
          availIce.find(o => /50%|chuẩn/i.test(o.name)) ||
          (iGroup.minSelections > 0 ? availIce[0] : undefined);
        setSelectedIceOptionId(defIce?.id || '');
        setSelectedIce(defIce?.name || '50% đá');
      } else {
        setSelectedIceOptionId('');
        setSelectedIce('50% đá');
      }

      setSelectedToppings([]);
      setNote('');
    }
  }, [item]);

  if (!item) return null;

  // Calculate unit price
  const basePrice = item.fromPrice;
  const selectedVariant = item.variants.find(v => v.id === selectedVariantId && v.available);
  const sizeDelta = (selectedVariant?.price ?? basePrice) - basePrice;
  const sugarSurcharge = sugarGroup?.options.find(o => o.id === selectedSugarOptionId)?.surcharge || 0;
  const iceSurcharge = iceGroup?.options.find(o => o.id === selectedIceOptionId)?.surcharge || 0;
  const toppingTotal = selectedToppings.reduce((sum, t) => sum + t.price, 0);
  const unitPrice = basePrice + sizeDelta + sugarSurcharge + iceSurcharge + toppingTotal;

  const handleToggleTopping = (
    group: { id: string; name: string; minSelections: number; maxSelections: number },
    option: { id: string; name: string; surcharge: number }
  ) => {
    setSelectedToppings(prev => {
      const exists = prev.some(t => t.optionId === option.id);
      if (exists) {
        return prev.filter(t => t.optionId !== option.id);
      }
      if (group.maxSelections === 1) {
        return [
          ...prev.filter(t => t.groupId !== group.id),
          { groupId: group.id, name: option.name, price: option.surcharge, optionId: option.id }
        ];
      }
      const groupCount = prev.filter(t => t.groupId === group.id).length;
      if (group.maxSelections > 0 && groupCount >= group.maxSelections) {
        showToast(`Nhóm ${group.name} chỉ chọn tối đa ${group.maxSelections} lựa chọn`);
        return prev;
      }
      return [...prev, { groupId: group.id, name: option.name, price: option.surcharge, optionId: option.id }];
    });
  };

  const handleCommit = () => {
    const matchingVariant = selectedVariant;
    if (!matchingVariant) { showToast('Vui lòng chọn biến thể còn bán.'); return; }

    const allOptionIds = [
      ...(selectedSugarOptionId ? [selectedSugarOptionId] : []),
      ...(selectedIceOptionId ? [selectedIceOptionId] : []),
      ...selectedToppings.map(t => t.optionId)
    ];

    for (const group of groups) {
      const count = group.options.filter(option => allOptionIds.includes(option.id)).length;
      if (count < group.minSelections || (group.maxSelections > 0 && count > group.maxSelections)) {
        showToast(
          group.minSelections === group.maxSelections
            ? `Vui lòng chọn đúng ${group.minSelections} lựa chọn cho ${group.name}.`
            : `Vui lòng chọn từ ${group.minSelections} đến ${group.maxSelections} lựa chọn cho ${group.name}.`
        );
        return;
      }
    }

    const resolvedVariantId = matchingVariant.id;
    const selectedSize: 'M' | 'L' = /\bsize\s*l\b|\(l\)|^l$|700\s*ml|lớn|large/i.test(matchingVariant.name.trim()) ? 'L' : 'M';
    const toppingsSummary = selectedToppings.map(({ name, price, optionId }) => ({ name, price, optionId }));

    const cartLine: CartItem = {
      id: `${item.id}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      productId: item.id,
      variantId: resolvedVariantId,
      optionIds: allOptionIds,
      name: item.name,
      imageUrl: item.imageUrl,
      basePrice,
      unitPrice,
      quantity: 1,
      customization: {
        size: selectedSize,
        variantId: resolvedVariantId,
        sizePriceDelta: sizeDelta,
        sugar: selectedSugar,
        ice: selectedIce,
        toppings: toppingsSummary,
        optionIds: allOptionIds
      },
      note: note.trim() || undefined
    };

    addToCart(cartLine);
  };

  const visibleToppingGroups = toppingGroups
    .map(group => ({
      group,
      options: group.options.filter(isOptionAvailable)
    }))
    .filter(entry => entry.options.length > 0);

  return (
    <ModalPortal onClose={closeCustomizer}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="customizer-modal-title"
        className="fixed inset-0 z-50 bg-[#1A1410]/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-6 overflow-hidden"
        onClick={e => {
          if (e.target === e.currentTarget) closeCustomizer();
        }}
      >
        <div className="bg-white dark:bg-[#1C1A18] rounded-t-[28px] sm:rounded-3xl max-w-lg w-full max-h-[92dvh] sm:max-h-[90vh] flex flex-col overflow-hidden shadow-2xl border-t sm:border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.10)] animate-fade-up">
          {/* Mobile Drag Handle */}
          <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0">
            <span className="w-10 h-1 rounded-full bg-[#E8E2D8] dark:bg-[rgba(239,233,222,0.2)]" />
          </div>

          {/* Sticky Header */}
          <div className="flex items-start justify-between px-5 sm:px-8 pt-3 sm:pt-6 pb-4 border-b border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)] shrink-0">
            <div className="min-w-0 pr-3">
              <span className="text-[10px] uppercase tracking-[0.2em] text-[#8C7A6B] dark:text-[#D99B52] font-bold">
                Pha Chế Theo Gu · Cưng Tea
              </span>
              <h3 id="customizer-modal-title" className="text-lg sm:text-2xl font-extrabold text-[#2B231D] dark:text-[#EFE9DE] mt-0.5 truncate">
                {item.name}
              </h3>
            </div>
            <button
              type="button"
              onClick={closeCustomizer}
              aria-label="Đóng cửa sổ tùy biến"
              className="p-2 rounded-full hover:bg-[#FAF8F5] dark:hover:bg-[#262421] text-[#7A7067] dark:text-[#AAA398] hover:text-[#2B231D] dark:hover:text-[#EFE9DE] transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Scrollable Crafting Body */}
          <div className="flex-1 overflow-y-auto px-5 sm:px-8 py-5 space-y-5">
            {/* Visual Item Preview + Live Cup Recipe */}
            <div className="bg-[#FAF8F5] dark:bg-[#262421] p-3.5 sm:p-4 rounded-2xl border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)] space-y-3">
              <div className="flex gap-3.5 items-center">
                <img
                  src={!item.imageUrl || item.imageUrl.includes('photo-1558857563-b37cf5a2a225') ? '/tea-placeholder.svg' : item.imageUrl}
                  alt={item.name}
                  onError={e => { e.currentTarget.src = '/tea-placeholder.svg'; }}
                  className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl object-cover flex-shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-xs text-[#7A7067] dark:text-[#AAA398] leading-relaxed font-light line-clamp-2">
                    {item.tasteDescription}
                  </p>
                  {item.elevation && (
                    <span className="text-[10px] text-[#8C7A6B] dark:text-[#D99B52] font-bold block mt-1">
                      Đặc trưng: {item.elevation}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#E8E2D8]/70 dark:border-[rgba(239,233,222,0.06)] text-[11px]">
                <span className="px-2 py-0.5 rounded-md bg-white dark:bg-[#1C1A18] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.10)] text-[#2B231D] dark:text-[#EFE9DE] font-semibold">
                  {selectedVariant?.name || 'Size tiêu chuẩn'}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-white dark:bg-[#1C1A18] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.10)] text-[#5C534B] dark:text-[#AAA398]">
                  Đường: {selectedSugar}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-white dark:bg-[#1C1A18] border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.10)] text-[#5C534B] dark:text-[#AAA398]">
                  Đá: {selectedIce}
                </span>
                {selectedToppings.length > 0 && (
                  <span className="px-2 py-0.5 rounded-md bg-[#D99B52]/15 text-[#8C5B1A] dark:text-[#D99B52] font-semibold">
                    +{selectedToppings.length} topping
                  </span>
                )}
              </div>
            </div>

            {/* 1. Size Selection */}
            <fieldset className="space-y-2.5">
              <legend className="text-xs uppercase tracking-wider font-bold text-[#2B231D] dark:text-[#EFE9DE]">
                1. Chọn Kích Cỡ Ly
              </legend>
              <div className="grid grid-cols-2 gap-2.5">
                {item.variants.filter(v => v.available).map(variant => (
                  <button
                    key={variant.id}
                    type="button"
                    onClick={() => setSelectedVariantId(variant.id)}
                    className={`min-h-[46px] p-3.5 rounded-2xl border text-xs font-bold flex justify-between items-center transition-all active:scale-[0.98] cursor-pointer ${
                      selectedVariantId === variant.id
                        ? 'bg-[#2B231D] border-[#2B231D] text-white dark:bg-[#EFE9DE] dark:text-[#161513] dark:border-[#EFE9DE]'
                        : 'bg-white dark:bg-[#262421] border-[#E8E2D8] dark:border-[rgba(239,233,222,0.12)] text-[#2B231D] dark:text-[#EFE9DE] hover:border-[#2B231D] dark:hover:border-[#D99B52]'
                    }`}
                  >
                    <span>{variant.name}</span>
                    <span className="price">{variant.price.toLocaleString('vi-VN')} ₫</span>
                  </button>
                ))}
              </div>
            </fieldset>

            {/* 2. Sweetness Selection */}
            <fieldset className="space-y-2">
              <div className="flex justify-between items-center text-xs">
                <legend className="uppercase tracking-wider font-bold text-[#2B231D] dark:text-[#EFE9DE]">
                  2. {sugarGroup ? sugarGroup.name : 'Độ Ngọt'}
                </legend>
                <span className="text-[#8C7A6B] dark:text-[#D99B52] font-bold">
                  {selectedSugar === '50%' ? '50% (Khuyên dùng)' : selectedSugar}
                </span>
              </div>
              {sugarGroup ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-center text-xs">
                  {sugarGroup.options.filter(isOptionAvailable).map(opt => {
                    const isSelected = selectedSugarOptionId === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setSelectedSugarOptionId(opt.id);
                          setSelectedSugar(opt.name);
                        }}
                        className={`min-h-[44px] p-2.5 rounded-xl border transition-all active:scale-[0.98] text-xs font-semibold cursor-pointer ${
                          isSelected
                            ? 'border-[#2B231D] bg-[#2B231D] text-white dark:bg-[#EFE9DE] dark:text-[#161513] dark:border-[#EFE9DE] shadow-xs'
                            : 'border-[#E8E2D8] dark:border-[rgba(239,233,222,0.12)] bg-[#FAF8F5] dark:bg-[#262421] text-[#2B231D] dark:text-[#EFE9DE] hover:border-[#2B231D] dark:hover:border-[#D99B52]'
                        }`}
                      >
                        {opt.name}
                        {opt.surcharge > 0 ? ` (+${opt.surcharge.toLocaleString('vi-VN')} ₫)` : ''}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="grid grid-cols-5 gap-1.5 text-center text-xs">
                  {['0%', '30%', '50%', '70%', '100%'].map(lvl => {
                    const isSelected = selectedSugar === lvl;
                    return (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setSelectedSugar(lvl)}
                        className={`min-h-[44px] p-2.5 rounded-xl border transition-all active:scale-[0.98] text-xs font-semibold cursor-pointer ${
                          isSelected
                            ? 'border-[#2B231D] bg-[#2B231D] text-white dark:bg-[#EFE9DE] dark:text-[#161513] dark:border-[#EFE9DE] shadow-xs'
                            : 'border-[#E8E2D8] dark:border-[rgba(239,233,222,0.12)] bg-[#FAF8F5] dark:bg-[#262421] text-[#2B231D] dark:text-[#EFE9DE] hover:border-[#2B231D] dark:hover:border-[#D99B52]'
                        }`}
                      >
                        {lvl}
                      </button>
                    );
                  })}
                </div>
              )}
            </fieldset>

            {/* 3. Ice Level Selection */}
            <fieldset className="space-y-2">
              <div className="flex justify-between items-center text-xs">
                <legend className="uppercase tracking-wider font-bold text-[#2B231D] dark:text-[#EFE9DE]">
                  3. {iceGroup ? iceGroup.name : 'Mức Nhiệt / Đá'}
                </legend>
                <span className="text-[#8C7A6B] dark:text-[#D99B52] font-bold">
                  {selectedIce}
                </span>
              </div>
              {iceGroup ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-center text-xs">
                  {iceGroup.options.filter(isOptionAvailable).map(opt => {
                    const isSelected = selectedIceOptionId === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setSelectedIceOptionId(opt.id);
                          setSelectedIce(opt.name);
                        }}
                        className={`min-h-[44px] p-2.5 rounded-xl border transition-all active:scale-[0.98] text-xs font-semibold cursor-pointer ${
                          isSelected
                            ? 'border-[#2B231D] bg-[#2B231D] text-white dark:bg-[#EFE9DE] dark:text-[#161513] dark:border-[#EFE9DE] shadow-xs'
                            : 'border-[#E8E2D8] dark:border-[rgba(239,233,222,0.12)] bg-[#FAF8F5] dark:bg-[#262421] text-[#2B231D] dark:text-[#EFE9DE] hover:border-[#2B231D] dark:hover:border-[#D99B52]'
                        }`}
                      >
                        {opt.name}
                        {opt.surcharge > 0 ? ` (+${opt.surcharge.toLocaleString('vi-VN')} ₫)` : ''}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
                  {[
                    { id: 'Nóng', label: 'Ấm nóng' },
                    { id: 'Không đá', label: 'Không đá' },
                    { id: '50% đá', label: '50% Đá' },
                    { id: '100% đá', label: '100% Đá' }
                  ].map(ice => {
                    const isSelected = selectedIce === ice.id;
                    return (
                      <button
                        key={ice.id}
                        type="button"
                        onClick={() => setSelectedIce(ice.id)}
                        className={`min-h-[44px] p-2.5 rounded-xl border transition-all active:scale-[0.98] text-xs font-semibold cursor-pointer ${
                          isSelected
                            ? 'border-[#2B231D] bg-[#2B231D] text-white dark:bg-[#EFE9DE] dark:text-[#161513] dark:border-[#EFE9DE] shadow-xs'
                            : 'border-[#E8E2D8] dark:border-[rgba(239,233,222,0.12)] bg-[#FAF8F5] dark:bg-[#262421] text-[#2B231D] dark:text-[#EFE9DE] hover:border-[#2B231D] dark:hover:border-[#D99B52]'
                        }`}
                      >
                        {ice.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </fieldset>

            {/* 4. Topping & Modifier Selection */}
            {visibleToppingGroups.map(({ group, options }, idx) => (
              <fieldset key={group.id} className="space-y-2.5">
                <legend className="text-xs uppercase tracking-wider font-bold text-[#2B231D] dark:text-[#EFE9DE] flex justify-between items-center w-full">
                  <span>{4 + idx}. {group.name}</span>
                  <span className="text-[10px] text-[#7A7067] dark:text-[#AAA398] font-normal lowercase">
                    {group.minSelections > 0
                      ? `(chọn ${group.minSelections}–${group.maxSelections})`
                      : group.maxSelections > 0
                      ? `(tối đa ${group.maxSelections} loại)`
                      : '(tùy chọn)'}
                  </span>
                </legend>
                <div className="space-y-2 text-xs">
                  {options.map(topping => {
                    const isChecked = selectedToppings.some(t => t.optionId === topping.id);
                    return (
                      <label
                        key={topping.id}
                        className={`min-h-[48px] flex items-center justify-between p-3.5 rounded-2xl border cursor-pointer transition-all active:scale-[0.99] ${
                          isChecked
                            ? 'border-[#2B231D] bg-[#F0EBE1] text-[#2B231D] dark:border-[#D99B52] dark:bg-[#262421] dark:text-[#EFE9DE]'
                            : 'border-[#E8E2D8] dark:border-[rgba(239,233,222,0.12)] bg-[#FAF8F5] dark:bg-[#262421]/60 hover:border-[#2B231D] dark:hover:border-[#8C7A6B]'
                        }`}
                      >
                        <span className="flex items-center gap-3">
                          <input
                            type={group.maxSelections === 1 ? 'radio' : 'checkbox'}
                            name={group.maxSelections === 1 ? `group_${group.id}` : undefined}
                            checked={isChecked}
                            onChange={() => handleToggleTopping(group, topping)}
                            className="rounded text-[#2B231D] focus:ring-[#2B231D] w-4 h-4 accent-[#D99B52]"
                          />
                          <span className="font-semibold text-[#2B231D] dark:text-[#EFE9DE]">{topping.name}</span>
                        </span>
                        <span className="font-bold text-[#8C7A6B] dark:text-[#D99B52] price">
                          +{topping.surcharge.toLocaleString('vi-VN')} ₫
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            ))}

            {/* Special Note */}
            <div>
              <label htmlFor="customizer-note" className="block text-xs uppercase tracking-wider font-bold text-[#2B231D] dark:text-[#EFE9DE] mb-1.5">
                Ghi Chú Cho Barista (Tùy chọn)
              </label>
              <input
                id="customizer-note"
                type="text"
                value={note}
                onChange={e => setNote(e.target.value)}
                placeholder="Ví dụ: Để đá riêng, ít ngọt, nhiều trân châu..."
                className="w-full px-4 py-3 bg-[#FAF8F5] dark:bg-[#262421] rounded-xl border border-[#E8E2D8] dark:border-[rgba(239,233,222,0.12)] text-xs text-[#2B231D] dark:text-[#EFE9DE] placeholder:text-[#7A7067]/60 dark:placeholder:text-[#8A847A] focus:outline-none focus:border-[#2B231D] dark:focus:border-[#D99B52]"
              />
            </div>
          </div>

          {/* Sticky Action Footer */}
          <div className="px-5 sm:px-8 pt-3.5 pb-[max(1rem,env(safe-area-inset-bottom))] sm:py-5 border-t border-[#E8E2D8] dark:border-[rgba(239,233,222,0.08)] bg-white dark:bg-[#1C1A18] flex items-center justify-between gap-3 shrink-0">
            <div>
              <span className="text-[10px] uppercase text-[#7A7067] dark:text-[#AAA398] font-semibold block">
                Tổng cộng ly này
              </span>
              <span className="text-xl sm:text-2xl font-black text-[#2B231D] dark:text-[#EFE9DE] price">
                {unitPrice.toLocaleString('vi-VN')} ₫
              </span>
            </div>

            <button
              type="button"
              onClick={handleCommit}
              className="px-6 sm:px-8 py-3.5 bg-[#2B231D] hover:bg-[#8C7A6B] text-white dark:bg-[#EFE9DE] dark:hover:bg-[#F7F3EC] dark:text-[#161513] rounded-full text-xs font-bold uppercase tracking-wider transition-all active:scale-[0.98] shadow-md flex items-center gap-2 cursor-pointer"
            >
              <span>Thêm Vào Giỏ</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
