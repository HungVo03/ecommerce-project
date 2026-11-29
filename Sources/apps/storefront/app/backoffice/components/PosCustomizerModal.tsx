'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { X, Check, Plus, Minus } from 'lucide-react';
import ModalPortal from '@/components/ModalPortal';
import { apiRequest } from '../../../lib/api';

export type MenuItem = {
  id: string;
  slug: string;
  name: string;
  fromPrice: number;
  available: boolean;
  imageUrl?: string | null;
  tasteDescription?: string | null;
};

export type Variant = {
  id: string;
  name: string;
  price: number;
  available: boolean;
};

export type ModifierOption = {
  id: string;
  name: string;
  surcharge: number;
  isDefault?: boolean;
  suspended?: boolean;
  available?: boolean;
};

export type ModifierGroup = {
  id: string;
  name: string;
  minSelections: number;
  maxSelections: number;
  options: ModifierOption[];
};

export type Line = {
  productId: string;
  variantId: string;
  name: string;
  variant: string;
  price: number;
  quantity: number;
  optionIds?: string[];
  optionSummary?: string;
  note?: string;
  imageUrl?: string | null;
};

export interface PosCustomizerModalProps {
  isOpen: boolean;
  item: MenuItem | null;
  editingLineIndex: number | null;
  initialLine?: Line | null;
  onClose: () => void;
  onConfirm: (line: Line, editIndex: number | null) => void;
}

const money = (n: number) => `${n.toLocaleString('vi-VN')} ₫`;

function getDrinkMonogram(name: string): string {
  const words = name
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'VT';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
}

// Default fallbacks for drinks if backend doesn't declare sugar/ice explicitly in modifierGroups
const DEFAULT_SUGAR_OPTIONS: ModifierOption[] = [
  { id: 'sugar_100', name: '100% đường (Ngọt vừa)', surcharge: 0 },
  { id: 'sugar_70', name: '70% đường', surcharge: 0 },
  { id: 'sugar_50', name: '50% đường (Chuẩn)', surcharge: 0, isDefault: true },
  { id: 'sugar_30', name: '30% đường (Ít ngọt)', surcharge: 0 },
  { id: 'sugar_0', name: '0% (Không đường)', surcharge: 0 }
];

const DEFAULT_ICE_OPTIONS: ModifierOption[] = [
  { id: 'ice_100', name: '100% đá (Chuẩn)', surcharge: 0, isDefault: true },
  { id: 'ice_70', name: '70% đá', surcharge: 0 },
  { id: 'ice_50', name: '50% đá (Ít đá)', surcharge: 0 },
  { id: 'ice_separate', name: 'Đá riêng', surcharge: 0 },
  { id: 'ice_hot', name: 'Uống nóng (Không đá)', surcharge: 0 }
];

export default function PosCustomizerModal({
  isOpen,
  item,
  editingLineIndex,
  initialLine,
  onClose,
  onConfirm
}: PosCustomizerModalProps) {
  const [loading, setLoading] = useState(false);
  const [variants, setVariants] = useState<Variant[]>([]);
  const [modifierGroups, setModifierGroups] = useState<ModifierGroup[]>([]);
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [selectedOptionIds, setSelectedOptionIds] = useState<string[]>([]);
  const [quantity, setQuantity] = useState<number>(1);
  const [note, setNote] = useState<string>('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [brokenImageSrc, setBrokenImageSrc] = useState<string | null>(null);
  const imageBroken = Boolean(item?.imageUrl && brokenImageSrc === item.imageUrl);

  // Load product detail on open
  useEffect(() => {
    if (!isOpen || !item) return;

    let isMounted = true;
    setLoading(true);
    setValidationError(null);

    const loadDetail = async () => {
      try {
        const res = await apiRequest<{
          variants: Variant[];
          modifierGroups: ModifierGroup[];
        }>(`/api/v1/menu/${item.slug}`);

        if (!isMounted) return;

        let vars = res.ok && res.data?.variants?.length ? res.data.variants : [];
        const mods = res.ok && res.data?.modifierGroups ? res.data.modifierGroups : [];

        // Fallback variants if empty
        if (!vars.length) {
          vars = [
            { id: `${item.id}_m`, name: 'Size M (Tiêu chuẩn)', price: item.fromPrice, available: true },
            { id: `${item.id}_l`, name: 'Size L (Lớn)', price: item.fromPrice + 12000, available: true }
          ];
        }

        setVariants(vars);
        setModifierGroups(mods);

        // Prepopulate if editing existing line
        if (initialLine) {
          setSelectedVariantId(initialLine.variantId || vars[0]?.id || '');
          setSelectedOptionIds(initialLine.optionIds || []);
          setQuantity(initialLine.quantity || 1);
          setNote(initialLine.note || '');
        } else {
          // Select default variant
          const defaultVar = vars.find(v => v.available) || vars[0];
          setSelectedVariantId(defaultVar?.id || '');
          setQuantity(1);
          setNote('');

          // Select default modifier options from groups
          const defaults: string[] = [];
          if (mods.length > 0) {
            for (const grp of mods) {
              if (grp.minSelections > 0 && grp.options?.length) {
                const chosen =
                  grp.options.find(o => o.isDefault && o.available !== false && !o.suspended) ||
                  grp.options.find(o => o.available !== false && !o.suspended) ||
                  grp.options[0];
                if (chosen) defaults.push(chosen.id);
              }
            }
          } else {
            defaults.push('sugar_50', 'ice_100');
          }
          setSelectedOptionIds(defaults);
        }
      } catch (err) {
        console.error('Failed to load item detail:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    void loadDetail();

    return () => {
      isMounted = false;
    };
  }, [isOpen, item, initialLine]);

  // Available variants
  const activeVariant = useMemo(() => {
    return variants.find(v => v.id === selectedVariantId) || variants[0];
  }, [variants, selectedVariantId]);

  // Track real option IDs returned by backend so we never send client-only fallback IDs to /api/v1/cart/lines
  const backendOptionIds = useMemo(() => {
    const ids = new Set<string>();
    for (const g of modifierGroups) {
      for (const o of g.options || []) {
        ids.add(o.id);
      }
    }
    return ids;
  }, [modifierGroups]);

  // Categorize modifier options
  const { sugarGroup, iceGroup, toppingGroup, otherGroups } = useMemo(() => {
    if (!modifierGroups || modifierGroups.length === 0) {
      return {
        sugarGroup: {
          id: 'sugar_grp',
          name: 'Mức đường',
          minSelections: 1,
          maxSelections: 1,
          options: DEFAULT_SUGAR_OPTIONS
        },
        iceGroup: {
          id: 'ice_grp',
          name: 'Mức đá',
          minSelections: 1,
          maxSelections: 1,
          options: DEFAULT_ICE_OPTIONS
        },
        toppingGroup: null as ModifierGroup | null,
        otherGroups: [] as ModifierGroup[]
      };
    }

    let sugar: ModifierGroup | null = null;
    let ice: ModifierGroup | null = null;
    let topping: ModifierGroup | null = null;
    const others: ModifierGroup[] = [];

    for (const g of modifierGroups) {
      const lower = g.name.toLowerCase();
      if (!sugar && (lower.includes('đường') || lower.includes('sugar'))) {
        sugar = g;
      } else if (!ice && (lower.includes('đá') || lower.includes('ice'))) {
        ice = g;
      } else if (!topping && (lower.includes('topping') || lower.includes('thêm'))) {
        topping = g;
      } else {
        others.push(g);
      }
    }

    return {
      sugarGroup: sugar || {
        id: 'sugar_grp',
        name: 'Mức đường',
        minSelections: 1,
        maxSelections: 1,
        options: DEFAULT_SUGAR_OPTIONS
      },
      iceGroup: ice || {
        id: 'ice_grp',
        name: 'Mức đá',
        minSelections: 1,
        maxSelections: 1,
        options: DEFAULT_ICE_OPTIONS
      },
      toppingGroup: topping,
      otherGroups: others
    };
  }, [modifierGroups]);

  // Calculate current item unit price
  const { unitPrice, optionSummaries, fallbackNotes } = useMemo(() => {
    let price = activeVariant?.price || item?.fromPrice || 0;
    const summaries: string[] = [];
    const fallbacks: string[] = [];

    const allGroups = [sugarGroup, iceGroup, toppingGroup, ...otherGroups].filter(
      (g): g is ModifierGroup => Boolean(g)
    );
    for (const grp of allGroups) {
      for (const opt of grp.options) {
        if (selectedOptionIds.includes(opt.id)) {
          if (backendOptionIds.has(opt.id)) {
            price += opt.surcharge || 0;
          } else {
            fallbacks.push(opt.name);
          }
          summaries.push(opt.name);
        }
      }
    }

    return { unitPrice: price, optionSummaries: summaries, fallbackNotes: fallbacks };
  }, [activeVariant, item, selectedOptionIds, sugarGroup, iceGroup, toppingGroup, otherGroups, backendOptionIds]);

  // Handler for single-selection groups (Sugar, Ice, Single Choice)
  const handleSelectSingleOption = (_groupId: string, optionId: string, groupOptions: ModifierOption[]) => {
    setValidationError(null);
    setSelectedOptionIds(prev => {
      const filtered = prev.filter(id => !groupOptions.some(o => o.id === id));
      return [...filtered, optionId];
    });
  };

  // Handler for multi-selection groups (Toppings, Other Modifier Groups)
  const handleToggleMultiOption = (group: ModifierGroup, optionId: string) => {
    setValidationError(null);
    setSelectedOptionIds(prev => {
      if (prev.includes(optionId)) {
        return prev.filter(id => id !== optionId);
      }
      const groupOptionIds = new Set(group.options.map(o => o.id));
      const currentGroupCount = prev.filter(id => groupOptionIds.has(id)).length;
      if (group.maxSelections > 0 && currentGroupCount >= group.maxSelections) {
        setValidationError(`Nhóm ${group.name} chỉ chọn tối đa ${group.maxSelections} lựa chọn`);
        return prev;
      }
      return [...prev, optionId];
    });
  };

  // Confirm adding / updating line
  const handleConfirm = () => {
    if (!item || !activeVariant) return;

    for (const grp of modifierGroups) {
      const groupOptionIds = new Set(grp.options.map(o => o.id));
      const count = selectedOptionIds.filter(id => groupOptionIds.has(id)).length;
      if (count < grp.minSelections || (grp.maxSelections > 0 && count > grp.maxSelections)) {
        setValidationError(
          grp.minSelections === grp.maxSelections
            ? `Vui lòng chọn đúng ${grp.minSelections} lựa chọn cho ${grp.name}`
            : `Vui lòng chọn từ ${grp.minSelections} đến ${grp.maxSelections} lựa chọn cho ${grp.name}`
        );
        return;
      }
    }
    setValidationError(null);

    const realOptionIds = selectedOptionIds.filter(id => backendOptionIds.has(id));
    const userNote = note.trim();
    const combinedNote = [fallbackNotes.join(', '), userNote].filter(Boolean).join(' · ') || undefined;

    const line: Line = {
      productId: item.id,
      variantId: activeVariant.id,
      name: item.name,
      variant: activeVariant.name,
      price: unitPrice,
      quantity,
      optionIds: realOptionIds,
      optionSummary: optionSummaries.join(', '),
      note: combinedNote,
      imageUrl: item.imageUrl
    };

    onConfirm(line, editingLineIndex);
    onClose();
  };

  if (!isOpen || !item) return null;

  return (
    <ModalPortal onClose={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pos-customizer-title"
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/45 backdrop-blur-[2px]"
        onClick={e => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className="bg-swiss-surface rounded-t-2xl sm:rounded-2xl w-full max-w-2xl max-h-[92vh] flex flex-col border border-swiss-border shadow-[0_16px_40px_rgba(26,20,16,0.16)] overflow-hidden text-swiss-dark animate-scale-up">
          {/* Header */}
          <div className="p-4 sm:px-6 sm:py-5 border-b border-swiss-border flex items-start justify-between gap-4 bg-swiss-canvas flex-shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              {item.imageUrl && !imageBroken ? (
                <img
                  src={item.imageUrl}
                  alt={item.name}
                  onError={() => setBrokenImageSrc(item.imageUrl ?? null)}
                  className="w-14 h-14 rounded-xl object-cover border border-swiss-border flex-shrink-0"
                />
              ) : (
                <div className="w-14 h-14 rounded-xl bg-swiss-sand border border-swiss-border flex items-center justify-center flex-shrink-0">
                  <span className="font-brand text-lg font-medium text-swiss-secondary select-none">
                    {getDrinkMonogram(item.name)}
                  </span>
                </div>
              )}
              <div className="min-w-0 space-y-0.5">
                <p className="text-xs font-medium text-swiss-secondary">
                  {editingLineIndex !== null ? 'Chỉnh sửa ly đang chọn' : 'Tùy biến ly tại quầy'}
                </p>
                <h3 id="pos-customizer-title" className="font-brand text-xl sm:text-2xl font-normal text-swiss-dark truncate leading-tight">
                  {item.name}
                </h3>
                {item.tasteDescription && (
                  <p className="text-xs text-swiss-secondary line-clamp-1">
                    {item.tasteDescription}
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng cửa sổ"
              className="w-9 h-9 rounded-xl text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand flex items-center justify-center flex-shrink-0 transition-colors duration-150"
            >
              <X className="w-4 h-4" strokeWidth={1.5} />
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="p-4 sm:p-6 overflow-y-auto space-y-5 flex-1 divide-y divide-swiss-border">
            {loading ? (
              <div className="py-12 text-center text-sm text-swiss-secondary space-y-3">
                <div className="w-5 h-5 border-2 border-swiss-pine border-t-transparent rounded-full animate-spin mx-auto" />
                <p>Đang tải tùy chọn món</p>
              </div>
            ) : (
              <>
                {/* 1. Size */}
                <section className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-medium text-swiss-secondary">Kích cỡ ly</h4>
                    <span className="text-xs text-swiss-secondary">Chọn 1 cỡ</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {variants.map(v => {
                      const isSelected = v.id === selectedVariantId;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          disabled={!v.available}
                          onClick={() => setSelectedVariantId(v.id)}
                          className={`px-3.5 py-3 rounded-xl border text-left transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] flex flex-col justify-between gap-1 ${
                            isSelected
                              ? 'bg-swiss-dark text-white border-swiss-dark dark:bg-[#EFE9DE] dark:text-[#161513] dark:border-[#EFE9DE]'
                              : 'bg-swiss-surface text-swiss-dark border-swiss-border hover:bg-swiss-canvas'
                          } ${!v.available ? 'opacity-40 cursor-not-allowed' : ''}`}
                        >
                          <div className="flex items-center justify-between gap-2 w-full">
                            <span className="text-sm font-medium truncate">{v.name}</span>
                            {isSelected && <Check className="w-4 h-4 flex-shrink-0" strokeWidth={1.5} />}
                          </div>
                          <span
                            className={`text-xs tabular-nums ${
                              isSelected ? 'opacity-85' : 'text-swiss-pine font-medium'
                            }`}
                          >
                            {money(v.price)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* 2. Sugar */}
                <section className="space-y-3 pt-5">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-medium text-swiss-secondary">{sugarGroup.name}</h4>
                    <span className="text-xs text-swiss-secondary">Chọn 1 mức</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {sugarGroup.options.map(opt => {
                      const isSelected = selectedOptionIds.includes(opt.id);
                      const isDisabled = opt.available === false || Boolean(opt.suspended);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={isDisabled}
                          onClick={() => handleSelectSingleOption(sugarGroup.id, opt.id, sugarGroup.options)}
                          className={`px-3.5 py-2 rounded-xl border text-xs font-medium transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1.5 ${
                            isSelected
                              ? 'bg-swiss-pine text-white border-swiss-pine dark:bg-[#D99B52] dark:text-[#161513] dark:border-[#D99B52]'
                              : 'bg-swiss-surface text-swiss-dark border-swiss-border hover:bg-swiss-canvas'
                          }`}
                        >
                          {isSelected && <Check className="w-4 h-4 flex-shrink-0" strokeWidth={1.5} />}
                          <span>{opt.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* 3. Ice */}
                <section className="space-y-3 pt-5">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-medium text-swiss-secondary">{iceGroup.name}</h4>
                    <span className="text-xs text-swiss-secondary">Chọn 1 mức</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {iceGroup.options.map(opt => {
                      const isSelected = selectedOptionIds.includes(opt.id);
                      const isDisabled = opt.available === false || Boolean(opt.suspended);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={isDisabled}
                          onClick={() => handleSelectSingleOption(iceGroup.id, opt.id, iceGroup.options)}
                          className={`px-3.5 py-2 rounded-xl border text-xs font-medium transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1.5 ${
                            isSelected
                              ? 'bg-swiss-pine text-white border-swiss-pine dark:bg-[#D99B52] dark:text-[#161513] dark:border-[#D99B52]'
                              : 'bg-swiss-surface text-swiss-dark border-swiss-border hover:bg-swiss-canvas'
                          }`}
                        >
                          {isSelected && <Check className="w-4 h-4 flex-shrink-0" strokeWidth={1.5} />}
                          <span>{opt.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* 4. Toppings (only when returned by backend) */}
                {toppingGroup && toppingGroup.options.length > 0 && (
                  <section className="space-y-3 pt-5">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs font-medium text-swiss-secondary">{toppingGroup.name}</h4>
                      <span className="text-xs text-swiss-secondary">
                        {toppingGroup.minSelections > 0
                          ? `Chọn ${toppingGroup.minSelections}–${toppingGroup.maxSelections} loại`
                          : toppingGroup.maxSelections > 0
                            ? `Tối đa ${toppingGroup.maxSelections} loại`
                            : 'Chọn nhiều loại'}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {toppingGroup.options.map(opt => {
                        const isSelected = selectedOptionIds.includes(opt.id);
                        const isDisabled = opt.available === false || Boolean(opt.suspended);
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={isDisabled}
                            onClick={() => handleToggleMultiOption(toppingGroup, opt.id)}
                            className={`px-3.5 py-3 rounded-xl border text-left flex items-center justify-between gap-2 transition-[background-color,border-color,transform] duration-150 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed ${
                              isSelected
                                ? 'bg-amber-50 border-amber-400/70 text-swiss-dark dark:bg-amber-500/15 dark:border-amber-400/50'
                                : 'bg-swiss-surface border-swiss-border text-swiss-dark hover:bg-swiss-canvas'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className={`w-4 h-4 rounded flex items-center justify-center flex-shrink-0 border transition-colors duration-150 ${
                                  isSelected
                                    ? 'bg-swiss-pine border-swiss-pine text-white dark:bg-[#D99B52] dark:border-[#D99B52] dark:text-[#161513]'
                                    : 'border-swiss-border-control bg-swiss-surface'
                                }`}
                              >
                                {isSelected && <Check className="w-3 h-3" strokeWidth={2} />}
                              </span>
                              <span className="text-xs font-medium truncate">{opt.name}</span>
                            </div>
                            <span className="text-xs font-medium text-swiss-pine tabular-nums flex-shrink-0">
                              +{money(opt.surcharge)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* 5. Other Modifier Groups */}
                {otherGroups.map(grp => (
                  <section key={grp.id} className="space-y-3 pt-5">
                    <h4 className="text-xs font-medium text-swiss-secondary">{grp.name}</h4>
                    <div className="flex flex-wrap gap-2">
                      {grp.options.map(opt => {
                        const isSelected = selectedOptionIds.includes(opt.id);
                        const isDisabled = opt.available === false || Boolean(opt.suspended);
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={isDisabled}
                            onClick={() => {
                              if (grp.maxSelections === 1) {
                                handleSelectSingleOption(grp.id, opt.id, grp.options);
                              } else {
                                handleToggleMultiOption(grp, opt.id);
                              }
                            }}
                            className={`px-3.5 py-2 rounded-xl border text-left inline-flex items-center gap-2 text-xs font-medium transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed ${
                              isSelected
                                ? 'bg-swiss-dark text-white border-swiss-dark dark:bg-[#EFE9DE] dark:text-[#161513] dark:border-[#EFE9DE]'
                                : 'bg-swiss-surface text-swiss-dark border-swiss-border hover:bg-swiss-canvas'
                            }`}
                          >
                            {isSelected && <Check className="w-4 h-4 flex-shrink-0" strokeWidth={1.5} />}
                            <span>{opt.name}</span>
                            {opt.surcharge > 0 && (
                              <span className="tabular-nums opacity-85">+{money(opt.surcharge)}</span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </section>
                ))}

                {/* 6. Note & Quantity */}
                <section className="grid sm:grid-cols-3 gap-4 pt-5 items-end">
                  <div className="sm:col-span-2 space-y-1.5">
                    <label htmlFor="pos-customizer-note" className="text-xs font-medium text-swiss-secondary block">
                      Ghi chú cho quầy pha chế
                    </label>
                    <input
                      id="pos-customizer-note"
                      type="text"
                      placeholder="Không lấy nắp, ly giấy mang đi"
                      value={note}
                      onChange={e => setNote(e.target.value)}
                      className="w-full border border-swiss-border rounded-xl px-3.5 py-2.5 text-sm text-swiss-dark focus:outline-none focus:border-swiss-pine bg-swiss-surface"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-xs font-medium text-swiss-secondary block text-center">
                      Số lượng ly
                    </span>
                    <div className="flex items-center justify-between border border-swiss-border rounded-xl p-1 bg-swiss-surface">
                      <button
                        type="button"
                        aria-label="Giảm số lượng"
                        onClick={() => setQuantity(q => Math.max(1, q - 1))}
                        disabled={quantity <= 1}
                        className="w-9 h-9 rounded-lg bg-swiss-canvas hover:bg-swiss-sand flex items-center justify-center text-swiss-dark disabled:opacity-35 transition-colors duration-150"
                      >
                        <Minus className="w-4 h-4" strokeWidth={1.5} />
                      </button>
                      <span className="w-10 text-center font-medium text-sm tabular-nums">{quantity}</span>
                      <button
                        type="button"
                        aria-label="Tăng số lượng"
                        onClick={() => setQuantity(q => q + 1)}
                        className="w-9 h-9 rounded-lg bg-swiss-canvas hover:bg-swiss-sand flex items-center justify-center text-swiss-dark transition-colors duration-150"
                      >
                        <Plus className="w-4 h-4" strokeWidth={1.5} />
                      </button>
                    </div>
                  </div>
                </section>
              </>
            )}
          </div>

          {/* Validation alert */}
          {validationError && (
            <div role="alert" className="px-4 sm:px-6 py-2.5 bg-rose-50 border-t border-rose-200 text-rose-800 text-xs font-medium">
              {validationError}
            </div>
          )}

          {/* Single-row Footer */}
          <div className="px-4 sm:px-6 py-4 border-t border-swiss-border bg-swiss-canvas flex items-center justify-between gap-3 flex-shrink-0">
            <div className="min-w-0">
              <span className="text-xs text-swiss-secondary block">
                Tổng cộng ({quantity} ly)
              </span>
              <span className="font-brand text-xl sm:text-2xl font-medium text-swiss-dark tabular-nums truncate block">
                {money(unitPrice * quantity)}
              </span>
            </div>

            <div className="flex items-center gap-2 flex-shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl border border-swiss-border bg-swiss-surface hover:bg-swiss-sand text-swiss-dark text-sm font-medium transition-colors duration-150"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={loading || !activeVariant}
                onClick={handleConfirm}
                className="px-5 py-2.5 rounded-xl bg-swiss-dark hover:bg-swiss-pine text-white dark:bg-[#EFE9DE] dark:text-[#161513] dark:hover:bg-[#D99B52] text-sm font-medium disabled:opacity-40 transition-[background-color,transform] duration-150 active:scale-[0.98] inline-flex items-center gap-2"
              >
                <Check className="w-4 h-4" strokeWidth={1.5} />
                <span>{editingLineIndex !== null ? 'Cập nhật' : 'Thêm vào đơn'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
