'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { apiRequest } from '../../../lib/api';
import { useTheme } from '../../../context/ThemeContext';
import ModalPortal from '@/components/ModalPortal';
import { LucianSlidingTabs } from './lucian/LucianSlidingTabs';
import { LucianRollingMetric } from './lucian/LucianRollingMetric';
import { LucianStorageMeter } from './lucian/LucianStorageMeter';
import { LucianUsageMeter } from './lucian/LucianUsageMeter';
import {
  Package,
  Plus,
  Minus,
  Edit,
  Trash2,
  AlertTriangle,
  RefreshCw,
  Search,
  Filter,
  Truck,
  BookOpen,
  Scale,
  X,
  Phone,
  User,
  Eye,
  Calculator,
  ArrowUpDown,
  LayoutGrid,
  Table2,
  BarChart3,
  Power,
} from 'lucide-react';

export interface InventoryManagerProps {
  csrfToken?: string;
  onNotification?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export interface Ingredient {
  id: string;
  name: string;
  unit: string;
  inStock: number;
  reserved: number;
  available: number;
  lowStockThreshold: number;
  supplierId: string | null;
  supplierName?: string;
  active: boolean;
  version: number;
  costPerUnit?: number;
}

export interface Supplier {
  id: string;
  name: string;
  contactPerson: string;
  phone: string;
  note: string;
  active: boolean;
  version: number;
  itemCount?: number;
}

export interface StockAdjustmentRecord {
  id: string;
  ingredientId: string;
  ingredientName: string;
  unit: string;
  bookStock: number | null;
  countedStock: number | null;
  variance: number;
  movementType?: string;
  reason: string;
  reference: string;
  adjustedAt: string;
  adjustedBy: string;
}

export interface RecipeIngredient {
  ingredientId: string;
  ingredientName: string;
  quantity: number;
  unit: string;
}

export interface ModifierDelta {
  optionId: string;
  optionName: string;
  ingredients: {
    ingredientId: string;
    ingredientName: string;
    quantity: number;
    unit: string;
  }[];
}

export interface RecipeVersion {
  recipeId: string;
  variantId: string;
  productName: string;
  variantName: string;
  version: number;
  state: 'ACTIVE' | 'SCHEDULED' | 'ARCHIVED';
  effectiveAt: string;
  baseIngredients: RecipeIngredient[];
  modifierDeltas: ModifierDelta[];
  estimatedUnitCost: number;
}

const INITIAL_SUPPLIERS: Supplier[] = [
  {
    id: 'sup_1',
    name: 'HTX Chè Cổ Thụ Tây Côn Lĩnh',
    contactPerson: 'Bác Hoàng A Pao',
    phone: '0912 345 678',
    note: 'Cung cấp chè Shan Tuyết cổ thụ 300 năm, hữu cơ vùng cao Hà Giang',
    active: true,
    version: 1,
    itemCount: 2,
  },
  {
    id: 'sup_2',
    name: 'Trang Trại Sữa Tươi Ba Vì Mộc',
    contactPerson: 'Chị Nguyễn Mai Lan',
    phone: '0988 765 432',
    note: 'Sữa tươi thanh trùng 100% nguyên chất giao mới mỗi 06:00 sáng',
    active: true,
    version: 1,
    itemCount: 2,
  },
  {
    id: 'sup_3',
    name: 'Sen Tươi Đồng Tháp Mười',
    contactPerson: 'Anh Lê Minh Tâm',
    phone: '0903 112 233',
    note: 'Hạt sen tươi hấp sơ đóng gói hút chân không, chứng nhận VietGAP',
    active: true,
    version: 1,
    itemCount: 1,
  },
  {
    id: 'sup_4',
    name: 'Làng Nghề Mật Mía Cổ Truyền Ba Đồn',
    contactPerson: 'Cô Trần Thị Huệ',
    phone: '0935 443 211',
    note: 'Mật mía cô đặc thủ công chảo gang truyền thống không hóa chất',
    active: true,
    version: 1,
    itemCount: 1,
  },
  {
    id: 'sup_5',
    name: 'Nông Trại Cà Phê Di Linh Hữu Cơ',
    contactPerson: "Anh K'Brẹo",
    phone: '0976 554 321',
    note: 'Cà phê Robusta & Arabica sơ chế Honey, rang mộc độ sánh cao',
    active: true,
    version: 1,
    itemCount: 2,
  },
];

const INITIAL_INGREDIENTS: Ingredient[] = [
  {
    id: 'ing_1',
    name: 'Cốt Trà Shan Tuyết Cổ Thụ',
    unit: 'Gram',
    inStock: 14500,
    reserved: 450,
    available: 14050,
    lowStockThreshold: 2000,
    supplierId: 'sup_1',
    supplierName: 'HTX Chè Cổ Thụ Tây Côn Lĩnh',
    active: true,
    version: 1,
    costPerUnit: 350,
  },
  {
    id: 'ing_2',
    name: 'Sữa Tươi Thanh Trùng Mộc',
    unit: 'Lít',
    inStock: 8.5,
    reserved: 1.5,
    available: 7.0,
    lowStockThreshold: 10.0,
    supplierId: 'sup_2',
    supplierName: 'Trang Trại Sữa Tươi Ba Vì Mộc',
    active: true,
    version: 1,
    costPerUnit: 38000,
  },
  {
    id: 'ing_3',
    name: 'Hạt Sen Tươi Mộc Hấp',
    unit: 'Gram',
    inStock: 5200,
    reserved: 300,
    available: 4900,
    lowStockThreshold: 1000,
    supplierId: 'sup_3',
    supplierName: 'Sen Tươi Đồng Tháp Mười',
    active: true,
    version: 1,
    costPerUnit: 220,
  },
  {
    id: 'ing_4',
    name: 'Mật Mía Ba Đồn Sánh',
    unit: 'Lít',
    inStock: 12.0,
    reserved: 0.8,
    available: 11.2,
    lowStockThreshold: 3.0,
    supplierId: 'sup_4',
    supplierName: 'Làng Nghề Mật Mía Cổ Truyền Ba Đồn',
    active: true,
    version: 1,
    costPerUnit: 45000,
  },
  {
    id: 'ing_5',
    name: 'Hạt Cà Phê Di Linh Rang Mộc',
    unit: 'Gram',
    inStock: 25000,
    reserved: 1200,
    available: 23800,
    lowStockThreshold: 5000,
    supplierId: 'sup_5',
    supplierName: 'Nông Trại Cà Phê Di Linh Hữu Cơ',
    active: true,
    version: 1,
    costPerUnit: 280,
  },
  {
    id: 'ing_6',
    name: 'Kem Béo Thực Vật Cao Cấp',
    unit: 'Hộp',
    inStock: 24,
    reserved: 2,
    available: 22,
    lowStockThreshold: 6,
    supplierId: 'sup_2',
    supplierName: 'Trang Trại Sữa Tươi Ba Vì Mộc',
    active: true,
    version: 1,
    costPerUnit: 52000,
  },
  {
    id: 'ing_7',
    name: 'Bột Matcha Uji Thượng Hạng',
    unit: 'Gram',
    inStock: 850,
    reserved: 50,
    available: 800,
    lowStockThreshold: 500,
    supplierId: 'sup_1',
    supplierName: 'HTX Chè Cổ Thụ Tây Côn Lĩnh',
    active: true,
    version: 1,
    costPerUnit: 1200,
  },
  {
    id: 'ing_8',
    name: 'Muối Hồng Himalaya Tinh Khiết',
    unit: 'Gram',
    inStock: 3200,
    reserved: 100,
    available: 3100,
    lowStockThreshold: 800,
    supplierId: 'sup_5',
    supplierName: 'Nông Trại Cà Phê Di Linh Hữu Cơ',
    active: true,
    version: 1,
    costPerUnit: 90,
  },
];

const INITIAL_ADJUSTMENTS: StockAdjustmentRecord[] = [
  {
    id: 'adj_1',
    ingredientId: 'ing_2',
    ingredientName: 'Sữa Tươi Thanh Trùng Mộc',
    unit: 'Lít',
    bookStock: 9.0,
    countedStock: 8.5,
    variance: -0.5,
    reason: 'Hao hụt bình rót quầy bar & kiểm kê chốt ca',
    reference: 'KK-20261120-01',
    adjustedAt: '2026-11-20T22:30:00Z',
    adjustedBy: 'Hoàng Minh (Thủ kho)',
  },
  {
    id: 'adj_2',
    ingredientId: 'ing_1',
    ingredientName: 'Cốt Trà Shan Tuyết Cổ Thụ',
    unit: 'Gram',
    bookStock: 14400,
    countedStock: 14500,
    variance: 100,
    reason: 'Nhập dư đợt kiểm tra quy cách túi đóng gói',
    reference: 'KK-20261119-02',
    adjustedAt: '2026-11-19T17:15:00Z',
    adjustedBy: 'Trần Văn An (Quản lý)',
  },
];

const INITIAL_RECIPES: RecipeVersion[] = [
  {
    recipeId: 'rec_1',
    variantId: 'var_olong_sen_l',
    productName: 'Trà Ô Long Sen Vàng Mộc',
    variantName: 'Size Lớn (L - 700ml)',
    version: 2,
    state: 'ACTIVE',
    effectiveAt: '2026-01-01T00:00:00Z',
    estimatedUnitCost: 17310,
    baseIngredients: [
      { ingredientId: 'ing_1', ingredientName: 'Cốt Trà Shan Tuyết Cổ Thụ', quantity: 15, unit: 'Gram' },
      { ingredientId: 'ing_2', ingredientName: 'Sữa Tươi Thanh Trùng Mộc', quantity: 0.12, unit: 'Lít' },
      { ingredientId: 'ing_3', ingredientName: 'Hạt Sen Tươi Mộc Hấp', quantity: 30, unit: 'Gram' },
      { ingredientId: 'ing_4', ingredientName: 'Mật Mía Ba Đồn Sánh', quantity: 0.02, unit: 'Lít' },
    ],
    modifierDeltas: [
      {
        optionId: 'opt_more_sen',
        optionName: 'Thêm Sen Tươi (+30g)',
        ingredients: [{ ingredientId: 'ing_3', ingredientName: 'Hạt Sen Tươi Mộc Hấp', quantity: 30, unit: 'Gram' }],
      },
      {
        optionId: 'opt_less_sweet',
        optionName: 'Độ ngọt 50%',
        ingredients: [{ ingredientId: 'ing_4', ingredientName: 'Mật Mía Ba Đồn Sánh', quantity: -0.01, unit: 'Lít' }],
      },
    ],
  },
  {
    recipeId: 'rec_2',
    variantId: 'var_cafe_muoi_m',
    productName: 'Cà Phê Muối Di Sản Ba Đồn',
    variantName: 'Size Vừa (M - 500ml)',
    version: 1,
    state: 'ACTIVE',
    effectiveAt: '2026-01-01T00:00:00Z',
    estimatedUnitCost: 13900,
    baseIngredients: [
      { ingredientId: 'ing_5', ingredientName: 'Hạt Cà Phê Di Linh Rang Mộc', quantity: 25, unit: 'Gram' },
      { ingredientId: 'ing_2', ingredientName: 'Sữa Tươi Thanh Trùng Mộc', quantity: 0.04, unit: 'Lít' },
      { ingredientId: 'ing_6', ingredientName: 'Kem Béo Thực Vật Cao Cấp', quantity: 0.1, unit: 'Hộp' },
      { ingredientId: 'ing_8', ingredientName: 'Muối Hồng Himalaya Tinh Khiết', quantity: 2, unit: 'Gram' },
    ],
    modifierDeltas: [],
  },
  {
    recipeId: 'rec_3',
    variantId: 'var_matcha_com_l',
    productName: 'Matcha Cốm Non Phủ Kem',
    variantName: 'Size Lớn (L - 700ml)',
    version: 1,
    state: 'ACTIVE',
    effectiveAt: '2026-02-15T00:00:00Z',
    estimatedUnitCost: 26400,
    baseIngredients: [
      { ingredientId: 'ing_7', ingredientName: 'Bột Matcha Uji Thượng Hạng', quantity: 10, unit: 'Gram' },
      { ingredientId: 'ing_2', ingredientName: 'Sữa Tươi Thanh Trùng Mộc', quantity: 0.15, unit: 'Lít' },
      { ingredientId: 'ing_4', ingredientName: 'Mật Mía Ba Đồn Sánh', quantity: 0.02, unit: 'Lít' },
      { ingredientId: 'ing_6', ingredientName: 'Kem Béo Thực Vật Cao Cấp', quantity: 0.15, unit: 'Hộp' },
    ],
    modifierDeltas: [],
  },
];

const UNIT_OPTIONS = ['G', 'ML', 'Gram', 'Lít', 'Kg', 'Chai', 'Hộp', 'Túi', 'Gói', 'Lon', 'Quả'];

const COST_STORAGE_KEY = 'verite_ingredient_costs';
const SUPPLIER_META_STORAGE_KEY = 'verite_supplier_meta';

interface StoredSupplierMeta {
  contactPerson: string;
  phone: string;
  note: string;
}

function readStoredSupplierMeta(): Record<string, StoredSupplierMeta> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(SUPPLIER_META_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, StoredSupplierMeta>) : {};
  } catch {
    return {};
  }
}

function saveStoredSupplierMeta(id: string, meta: StoredSupplierMeta) {
  if (typeof window === 'undefined' || !id) return;
  try {
    const current = readStoredSupplierMeta();
    current[id] = meta;
    localStorage.setItem(SUPPLIER_META_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage quota errors
  }
}

function computeRecipeBaseCost(
  items: { ingredientId: string; quantity: number }[],
  ingredients: Ingredient[]
): number {
  return Math.round(
    items.reduce((acc, curr) => {
      const ing = ingredients.find(i => i.id === curr.ingredientId);
      return acc + (Number(curr.quantity) || 0) * (ing?.costPerUnit || 0);
    }, 0)
  );
}

function readStoredIngredientCosts(): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(COST_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function saveStoredIngredientCost(id: string, cost: number) {
  if (typeof window === 'undefined' || !id) return;
  try {
    const current = readStoredIngredientCosts();
    current[id] = cost;
    localStorage.setItem(COST_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage quota errors
  }
}

function normalizeUnitFamily(unit: string): { family: 'mass' | 'volume' | 'other'; factorToBase: number; baseUnit: string } {
  const u = unit.trim().toLowerCase();
  if (u === 'g' || u === 'gram') return { family: 'mass', factorToBase: 1, baseUnit: 'G' };
  if (u === 'kg') return { family: 'mass', factorToBase: 1000, baseUnit: 'G' };
  if (u === 'ml') return { family: 'volume', factorToBase: 1, baseUnit: 'ML' };
  if (u === 'lít' || u === 'lit' || u === 'l') return { family: 'volume', factorToBase: 1000, baseUnit: 'ML' };
  return { family: 'other', factorToBase: 1, baseUnit: unit };
}

function getDefaultCostPerUnit(name: string, unit: string): number {
  const lower = name.toLowerCase();
  const info = normalizeUnitFamily(unit);

  let baseCost = 100;
  if (lower.includes('matcha')) baseCost = 1200;
  else if (lower.includes('bạch trà') || lower.includes('ô long') || lower.includes('trà')) baseCost = 450;
  else if (lower.includes('trân châu') || lower.includes('thạch')) baseCost = 65;
  else if (lower.includes('sữa')) baseCost = 40;
  else if (lower.includes('đường') || lower.includes('mật') || lower.includes('siro')) baseCost = 35;
  else if (lower.includes('cà phê')) baseCost = 280;
  else if (info.family === 'volume') baseCost = 40;
  else if (info.family === 'mass') baseCost = 120;
  else return 25000;

  return baseCost * info.factorToBase;
}

function getEquivalentPriceHint(unit: string, cost: number): string | null {
  if (!cost || cost <= 0) return null;
  const u = unit.trim().toLowerCase();
  if (u === 'ml') return `≈ ${(cost * 1000).toLocaleString('vi-VN')} ₫ / 1 Lít`;
  if (u === 'g' || u === 'gram') return `≈ ${(cost * 1000).toLocaleString('vi-VN')} ₫ / 1 Kg`;
  if (u === 'lít' || u === 'lit' || u === 'l') {
    return `≈ ${(Math.round((cost / 1000) * 100) / 100).toLocaleString('vi-VN')} ₫ / 1 ML`;
  }
  if (u === 'kg') {
    return `≈ ${(Math.round((cost / 1000) * 100) / 100).toLocaleString('vi-VN')} ₫ / 1 G`;
  }
  return null;
}

function getQuickStockStep(ing: Ingredient): number {
  const u = ing.unit.trim().toLowerCase();
  if (u === 'g' || u === 'gram' || u === 'ml') {
    return ing.lowStockThreshold >= 1000 ? 500 : 100;
  }
  return 1;
}

const PRESET_DRINKS = [
  {
    productName: 'Trà Ô Long Sen Vàng Mộc',
    variants: [
      { id: 'var_olong_sen_m', name: 'Size Vừa (M - 500ml)' },
      { id: 'var_olong_sen_l', name: 'Size Lớn (L - 700ml)' },
    ],
  },
  {
    productName: 'Cà Phê Muối Di Sản Ba Đồn',
    variants: [
      { id: 'var_cafe_muoi_m', name: 'Size Vừa (M - 500ml)' },
      { id: 'var_cafe_muoi_l', name: 'Size Lớn (L - 700ml)' },
    ],
  },
  {
    productName: 'Matcha Cốm Non Phủ Kem',
    variants: [
      { id: 'var_matcha_com_m', name: 'Size Vừa (M - 500ml)' },
      { id: 'var_matcha_com_l', name: 'Size Lớn (L - 700ml)' },
    ],
  },
  {
    productName: 'Trà Sữa Thiết Quan Âm Nướng Khói',
    variants: [
      { id: 'var_tqa_m', name: 'Size Vừa (M - 500ml)' },
      { id: 'var_tqa_l', name: 'Size Lớn (L - 700ml)' },
    ],
  },
  {
    productName: 'Bạch Trà Shan Tuyết Ủ Lạnh 24H',
    variants: [
      { id: 'var_st_chai', name: 'Chai Thủy Tinh 350ml' },
    ],
  },
  {
    productName: 'Hồng Trà Quế Hoa Mật Mía Ba Đồn',
    variants: [
      { id: 'var_qh_m', name: 'Size Vừa (M - 500ml)' },
      { id: 'var_qh_l', name: 'Size Lớn (L - 700ml)' },
    ],
  },
];

const VALUATION_PALETTE = [
  { bar: 'bg-emerald-600 dark:bg-emerald-500', dot: 'bg-emerald-600 dark:bg-emerald-400' },
  { bar: 'bg-amber-500 dark:bg-amber-400', dot: 'bg-amber-500 dark:bg-amber-400' },
  { bar: 'bg-sky-600 dark:bg-sky-400', dot: 'bg-sky-600 dark:bg-sky-400' },
  { bar: 'bg-stone-500 dark:bg-stone-400', dot: 'bg-stone-500 dark:bg-stone-400' },
  { bar: 'bg-zinc-300 dark:bg-zinc-600', dot: 'bg-zinc-400 dark:bg-zinc-500' },
];

function formatCompactVnd(amount: number): string {
  if (amount >= 1_000_000_000) {
    return `${(amount / 1_000_000_000).toFixed(2).replace('.', ',')} Tỷ`;
  }
  if (amount >= 1_000_000) {
    const val = amount / 1_000_000;
    return `${val >= 100 ? Math.round(val) : val.toFixed(1).replace('.', ',')} Tr`;
  }
  if (amount >= 1_000) {
    return `${Math.round(amount / 1_000)}K`;
  }
  return `${Math.round(amount)} ₫`;
}

function IngredientStatusBadge({
  active,
  inStock,
  lowStockThreshold,
}: {
  active: boolean;
  inStock: number;
  lowStockThreshold: number;
}) {
  if (!active) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-zinc-100 text-zinc-700 border border-zinc-200 dark:bg-zinc-800/70 dark:text-zinc-300 dark:border-zinc-700 whitespace-nowrap">
        <span className="w-1.5 h-1.5 rounded-full bg-zinc-400" />
        Tạm ngưng
      </span>
    );
  }
  if (inStock <= 0) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-rose-50 text-rose-800 border border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-700/50 whitespace-nowrap">
        <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
        Cần nhập gấp
      </span>
    );
  }
  if (inStock <= lowStockThreshold) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-700/50 whitespace-nowrap">
        <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
        Sắp hết
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-700/50 whitespace-nowrap">
      <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400" />
      Đủ tồn
    </span>
  );
}

export default function InventoryManager({ csrfToken, onNotification }: InventoryManagerProps) {
  const { isDark } = useTheme();

  // Main Navigation Tabs
  const [activeSubTab, setActiveSubTab] = useState<'ingredients' | 'adjustments' | 'suppliers' | 'bom'>('ingredients');

  // Core Data States
  const [ingredients, setIngredients] = useState<Ingredient[]>(INITIAL_INGREDIENTS);
  const [suppliers, setSuppliers] = useState<Supplier[]>(INITIAL_SUPPLIERS);
  const [adjustments, setAdjustments] = useState<StockAdjustmentRecord[]>(INITIAL_ADJUSTMENTS);
  const [recipes, setRecipes] = useState<RecipeVersion[]>(INITIAL_RECIPES);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>('');

  // Search, Filter & Presentation States
  const [searchQuery, setSearchQuery] = useState('');
  const [supplierFilter, setSupplierFilter] = useState('ALL');
  const [stockStatusFilter, setStockStatusFilter] = useState<'ALL' | 'LOW' | 'NORMAL' | 'RESERVED'>('ALL');
  const [ingredientSortBy, setIngredientSortBy] = useState<'name' | 'coverage' | 'stock' | 'cost_asc' | 'cost_desc' | 'total_value'>('name');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('cards');
  const [showAnalytics, setShowAnalytics] = useState<boolean>(false);
  const [hoveredSegmentId, setHoveredSegmentId] = useState<string | null>(null);

  // Modal States - Ingredients
  const [isAddIngredientOpen, setIsAddIngredientOpen] = useState(false);
  const [editingIngredient, setEditingIngredient] = useState<Ingredient | null>(null);
  const [deletingIngredient, setDeletingIngredient] = useState<Ingredient | null>(null);

  // Ingredient Form Fields
  const [ingName, setIngName] = useState('');
  const [ingUnit, setIngUnit] = useState('Gram');
  const [ingInitialStock, setIngInitialStock] = useState<number>(0);
  const [ingThreshold, setIngThreshold] = useState<number>(100);
  const [ingSupplierId, setIngSupplierId] = useState<string>('');
  const [ingCost, setIngCost] = useState<number>(1000);

  // Package Calculator
  const [usePackageCalc, setUsePackageCalc] = useState<boolean>(true);
  const [packagePrice, setPackagePrice] = useState<number | ''>('');
  const [packageSize, setPackageSize] = useState<number | ''>('');
  const [packageUnit, setPackageUnit] = useState<string>('Lít');
  const [packageInitialCount, setPackageInitialCount] = useState<number | ''>('');

  // Modal States - Stock Count / Adjustment (I05)
  const [isStockAdjustmentOpen, setIsStockAdjustmentOpen] = useState(false);
  const [adjustingIngredient, setAdjustingIngredient] = useState<Ingredient | null>(null);
  const [countedStockInput, setCountedStockInput] = useState<number>(0);
  const [adjustmentReason, setAdjustmentReason] = useState('Kiểm kê định kỳ');
  const [adjustmentRef, setAdjustmentRef] = useState('');

  // Modal States - Suppliers (I06)
  const [isAddSupplierOpen, setIsAddSupplierOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [supName, setSupName] = useState('');
  const [supContact, setSupContact] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supNote, setSupNote] = useState('');
  const [supActive, setSupActive] = useState(true);

  // Modal States - BOM Recipes (I03, I07)
  const [isRecipeModalOpen, setIsRecipeModalOpen] = useState(false);
  const [editingRecipe, setEditingRecipe] = useState<RecipeVersion | null>(null);
  const [recipeAdjustMode, setRecipeAdjustMode] = useState<'update' | 'new_version'>('update');
  const [viewingRecipe, setViewingRecipe] = useState<RecipeVersion | null>(null);
  const [recProductName, setRecProductName] = useState('');
  const [recVariantName, setRecVariantName] = useState('');
  const [recVariantId, setRecVariantId] = useState('');
  const [recEffectiveAt, setRecEffectiveAt] = useState(new Date().toISOString().slice(0, 10));
  const [recBaseItems, setRecBaseItems] = useState<{ ingredientId: string; quantity: number }[]>([]);
  const [recModifierDeltas, setRecModifierDeltas] = useState<ModifierDelta[]>([]);
  const [recipeSearchQuery, setRecipeSearchQuery] = useState('');
  const [recipeStatusFilter, setRecipeStatusFilter] = useState<'ALL' | 'ACTIVE' | 'ARCHIVED'>('ALL');
  const [adjustmentSearchQuery, setAdjustmentSearchQuery] = useState('');
  const [adjustmentTypeFilter, setAdjustmentTypeFilter] = useState<'ALL' | 'POSITIVE' | 'NEGATIVE' | 'EXACT'>('ALL');
  const [catalogPresets, setCatalogPresets] = useState<{ productName: string; variants: { id: string; name: string }[] }[]>(PRESET_DRINKS);
  const [catalogModifierOptions, setCatalogModifierOptions] = useState<{ optionId: string; optionName: string; groupName: string }[]>([]);
  const [recipeFormError, setRecipeFormError] = useState<string | null>(null);
  const [isSavingRecipe, setIsSavingRecipe] = useState<boolean>(false);
  const [internalToast, setInternalToast] = useState<{ msg: string; type: 'success' | 'error' | 'info' } | null>(null);

  const modalCalculatedCost = useMemo(() => {
    return computeRecipeBaseCost(recBaseItems, ingredients);
  }, [recBaseItems, ingredients]);

  const notify = useCallback(
    (msg: string, type: 'success' | 'error' | 'info' = 'info') => {
      if (onNotification) {
        onNotification(msg, type);
      } else {
        setInternalToast({ msg, type });
      }
    },
    [onNotification]
  );

  useEffect(() => {
    if (!internalToast) return;
    const t = setTimeout(() => setInternalToast(null), 4000);
    return () => clearTimeout(t);
  }, [internalToast]);

  // Load Inventory Data from backend API with fallback
  const fetchInventoryData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [ingRes, stockRes, recRes] = await Promise.all([
        apiRequest<{
          items?: Record<string, unknown>[];
          suppliers?: Record<string, unknown>[];
        }>('/api/v1/inventory/ingredients?limit=100'),
        apiRequest<{
          movements?: Record<string, unknown>[];
        }>('/api/v1/inventory/stock?limit=100'),
        apiRequest<{
          items?: Record<string, unknown>[];
          variants?: { variantId: string; variantName: string; productId: string; productName: string }[];
          modifierOptions?: { optionId: string; optionName: string; groupName: string }[];
        }>('/api/v1/inventory/recipes'),
      ]);

      let nextIngredients: Ingredient[] | null = null;

      if (ingRes.ok && ingRes.data) {
        const storedSupMeta = readStoredSupplierMeta();
        if (Array.isArray(ingRes.data.suppliers)) {
          const apiSuppliers: Supplier[] = ingRes.data.suppliers.map((s: Record<string, unknown>) => {
            const id = String(s.id || '');
            const meta = storedSupMeta[id];
            const initMatch = INITIAL_SUPPLIERS.find(init => init.id === id);
            return {
              id,
              name: String(s.name || ''),
              contactPerson: meta?.contactPerson || initMatch?.contactPerson || 'Đại diện kinh doanh',
              phone: meta?.phone || initMatch?.phone || '0900 000 000',
              note: meta?.note || initMatch?.note || '',
              active: s.active !== false,
              version: Number(s.version) || 1,
              itemCount: 0,
            };
          });
          setSuppliers(apiSuppliers);
        }

        if (Array.isArray(ingRes.data.items)) {
          const storedCosts = readStoredIngredientCosts();
          const apiIngredients: Ingredient[] = ingRes.data.items.map((i: Record<string, unknown>) => {
            const id = String(i.id || '');
            const name = String(i.name || '');
            const unit = String(i.unit || 'G');
            const onHand = parseFloat(String(i.onHand || '0')) || 0;
            const reserved = parseFloat(String(i.reserved || '0')) || 0;
            const threshold = parseFloat(String(i.lowStockThreshold || '0')) || 0;
            const initialMatch = INITIAL_INGREDIENTS.find(
              init => init.id === id || init.name.toLowerCase() === name.toLowerCase()
            );
            const costPerUnit =
              storedCosts[id] !== undefined
                ? storedCosts[id]
                : i.costPerUnit !== undefined && i.costPerUnit !== null
                  ? Number(i.costPerUnit)
                  : initialMatch?.costPerUnit ?? getDefaultCostPerUnit(name, unit);
            return {
              id,
              name,
              unit,
              inStock: onHand,
              reserved,
              available: onHand - reserved,
              lowStockThreshold: threshold,
              supplierId: (i.supplierId as string) || null,
              active: i.active !== false,
              version: Number(i.version) || 1,
              costPerUnit,
            };
          });
          nextIngredients = apiIngredients;
          setIngredients(apiIngredients);
        }
      }

      if (stockRes.ok && stockRes.data && Array.isArray(stockRes.data.movements)) {
        const ingLookup = nextIngredients ?? INITIAL_INGREDIENTS;
        const apiAdjustments: StockAdjustmentRecord[] = stockRes.data.movements.map((m: Record<string, unknown>) => {
          const ingredientId = String(m.ingredientId || '');
          const matched = ingLookup.find(i => i.id === ingredientId);
          const delta = parseFloat(String(m.quantity || '0')) || 0;
          return {
            id: String(m.id || ''),
            ingredientId,
            ingredientName: String(m.ingredientName || matched?.name || ingredientId),
            unit: String(m.unit || matched?.unit || 'G'),
            bookStock: null,
            countedStock: null,
            variance: delta,
            movementType: String(m.kind || 'STOCK_COUNT'),
            reason: String(
              m.reason ||
                (m.kind === 'CONSUME'
                  ? 'Xuất kho pha chế'
                  : m.kind === 'RESERVE'
                    ? 'Giữ kho đơn hàng'
                    : m.kind === 'RELEASE'
                      ? 'Nhả giữ kho'
                      : 'Điều chỉnh kiểm kê')
            ),
            reference: String(m.reference || m.orderId || m.id || 'LEDGER'),
            adjustedAt: String(m.createdAt || new Date().toISOString()),
            adjustedBy: String(m.actorId || 'Hệ thống'),
          };
        });
        setAdjustments(apiAdjustments);
      }

      if (recRes.ok && recRes.data && Array.isArray(recRes.data.items)) {
        const ingLookup = nextIngredients ?? INITIAL_INGREDIENTS;
        const apiRecipes: RecipeVersion[] = recRes.data.items.map((r: Record<string, unknown>) => {
          const rawBase = Array.isArray(r.baseIngredients) ? (r.baseIngredients as Record<string, unknown>[]) : [];
          const baseIngredients: RecipeIngredient[] = rawBase.map(b => {
            const ingId = String(b.ingredientId || '');
            const matched = ingLookup.find(i => i.id === ingId);
            return {
              ingredientId: ingId,
              ingredientName: String(b.ingredientName || matched?.name || ingId),
              quantity: parseFloat(String(b.quantity || '0')) || 0,
              unit: String(b.unit || matched?.unit || 'G'),
            };
          });

          const rawMods = Array.isArray(r.modifierDeltas) ? (r.modifierDeltas as Record<string, unknown>[]) : [];
          const modMap = new Map<string, ModifierDelta>();
          rawMods.forEach(m => {
            const optionId = String(m.optionId || '');
            const ingId = String(m.ingredientId || '');
            const matched = ingLookup.find(i => i.id === ingId);
            if (!modMap.has(optionId)) {
              modMap.set(optionId, {
                optionId,
                optionName: String(m.optionName || optionId),
                ingredients: [],
              });
            }
            modMap.get(optionId)!.ingredients.push({
              ingredientId: ingId,
              ingredientName: String(m.ingredientName || matched?.name || ingId),
              quantity: parseFloat(String(m.quantity || '0')) || 0,
              unit: String(m.unit || matched?.unit || 'G'),
            });
          });

          return {
            recipeId: String(r.recipeId || ''),
            variantId: String(r.variantId || ''),
            productName: String(r.productName || 'Sản phẩm'),
            variantName: String(r.variantName || ''),
            version: Number(r.version) || 1,
            state: (r.state as RecipeVersion['state']) || 'ACTIVE',
            effectiveAt: String(r.effectiveAt || new Date().toISOString()),
            baseIngredients,
            modifierDeltas: Array.from(modMap.values()),
            estimatedUnitCost: computeRecipeBaseCost(baseIngredients, ingLookup),
          };
        });
        setRecipes(apiRecipes);

        if (Array.isArray(recRes.data.variants) && recRes.data.variants.length > 0) {
          const prodMap = new Map<string, { productName: string; variants: { id: string; name: string }[] }>();
          for (const v of recRes.data.variants) {
            if (!prodMap.has(v.productName)) {
              prodMap.set(v.productName, { productName: v.productName, variants: [] });
            }
            prodMap.get(v.productName)!.variants.push({ id: v.variantId, name: v.variantName });
          }
          setCatalogPresets(Array.from(prodMap.values()));
        }

        if (Array.isArray(recRes.data.modifierOptions)) {
          setCatalogModifierOptions(recRes.data.modifierOptions);
        }
      }
    } catch {
      // Offline fallback: keep realistic memory state
    } finally {
      setLastSyncedAt(
        new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
      );
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchInventoryData();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchInventoryData]);

  // Map supplier names to ingredients
  const enrichedIngredients = useMemo(() => {
    const supMap = new Map<string, string>();
    suppliers.forEach(s => supMap.set(s.id, s.name));

    return ingredients.map(ing => ({
      ...ing,
      supplierName: ing.supplierId ? supMap.get(ing.supplierId) || 'Nhà cung cấp ngoài' : 'Chưa gắn nhà cung cấp',
    }));
  }, [ingredients, suppliers]);

  // Filtered ingredients
  const filteredIngredients = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return enrichedIngredients.filter(ing => {
      const matchSearch =
        !q ||
        ing.name.toLowerCase().includes(q) ||
        (ing.supplierName && ing.supplierName.toLowerCase().includes(q)) ||
        ing.unit.toLowerCase().includes(q);

      const matchSupplier = supplierFilter === 'ALL' || ing.supplierId === supplierFilter;

      const isLow = ing.active && ing.inStock <= ing.lowStockThreshold;
      const matchStatus =
        stockStatusFilter === 'ALL' ||
        (stockStatusFilter === 'LOW' && isLow) ||
        (stockStatusFilter === 'NORMAL' && ing.active && !isLow) ||
        (stockStatusFilter === 'RESERVED' && ing.reserved > 0);

      return matchSearch && matchSupplier && matchStatus;
    });
  }, [enrichedIngredients, searchQuery, supplierFilter, stockStatusFilter]);

  // Sorted ingredients
  const sortedIngredients = useMemo(() => {
    const list = [...filteredIngredients];
    switch (ingredientSortBy) {
      case 'name':
        return list.sort((a, b) => a.name.localeCompare(b.name, 'vi'));
      case 'coverage':
        return list.sort((a, b) => {
          const ratioA = (a.inStock - a.reserved) / Math.max(a.lowStockThreshold, 1);
          const ratioB = (b.inStock - b.reserved) / Math.max(b.lowStockThreshold, 1);
          return ratioA - ratioB;
        });
      case 'stock':
        return list.sort((a, b) => b.inStock - a.inStock);
      case 'cost_desc':
        return list.sort((a, b) => (b.costPerUnit || 0) - (a.costPerUnit || 0));
      case 'cost_asc':
        return list.sort((a, b) => (a.costPerUnit || 0) - (b.costPerUnit || 0));
      case 'total_value':
        return list.sort((a, b) => b.inStock * (b.costPerUnit || 0) - a.inStock * (a.costPerUnit || 0));
      default:
        return list;
    }
  }, [filteredIngredients, ingredientSortBy]);

  // KPI Metrics
  const kpis = useMemo(() => {
    const totalItems = ingredients.length;
    const activeItems = ingredients.filter(i => i.active);
    const activeCount = activeItems.length;
    const outOfStockCount = activeItems.filter(i => i.inStock <= 0).length;
    const lowOnlyCount = activeItems.filter(i => i.inStock > 0 && i.inStock <= i.lowStockThreshold).length;
    const lowStockCount = outOfStockCount + lowOnlyCount;
    const healthyCount = Math.max(activeCount - lowStockCount, 0);
    const reservedCount = ingredients.filter(i => i.reserved > 0).length;
    const activeSuppliersCount = suppliers.filter(s => s.active).length;
    const totalValue = ingredients.reduce((sum, i) => sum + i.inStock * (i.costPerUnit ?? 0), 0);

    return {
      totalItems,
      activeCount,
      outOfStockCount,
      lowOnlyCount,
      lowStockCount,
      healthyCount,
      reservedCount,
      activeSuppliersCount,
      totalValue,
    };
  }, [ingredients, suppliers]);

  const activeRecipesCount = useMemo(
    () => recipes.filter(r => r.state === 'ACTIVE').length,
    [recipes]
  );

  // Visual Analytics Data (Valuation Breakdown)
  const analyticsData = useMemo(() => {
    const valued = enrichedIngredients
      .map(ing => ({
        id: ing.id,
        name: ing.name,
        value: Math.round(ing.inStock * (ing.costPerUnit ?? 0)),
      }))
      .sort((a, b) => b.value - a.value);

    const total = valued.reduce((sum, v) => sum + v.value, 0);
    const topItems = valued.slice(0, 4).map((item, idx) => ({
      ...item,
      pct: total > 0 ? Math.round((item.value / total) * 100) : 0,
      color: VALUATION_PALETTE[idx % 4],
    }));

    const restValue = valued.slice(4).reduce((sum, v) => sum + v.value, 0);
    const segments =
      restValue > 0
        ? [
            ...topItems,
            {
              id: 'others',
              name: `Khác (${valued.length - 4} loại)`,
              value: restValue,
              pct: total > 0 ? Math.max(1, 100 - topItems.reduce((s, t) => s + t.pct, 0)) : 0,
              color: VALUATION_PALETTE[4],
            },
          ]
        : topItems;

    return {
      totalValuation: total,
      segments,
      topSharePct: topItems[0]?.pct ?? 0,
    };
  }, [enrichedIngredients]);

  // Enriched & filtered adjustments
  const enrichedAdjustments = useMemo(() => {
    const ingMap = new Map(ingredients.map(i => [i.id, i]));
    return adjustments.map(adj => {
      const matched = ingMap.get(adj.ingredientId);
      return {
        ...adj,
        ingredientName: matched?.name || adj.ingredientName,
        unit: matched?.unit || adj.unit,
        costPerUnit: matched?.costPerUnit || 0,
      };
    });
  }, [adjustments, ingredients]);

  const filteredAdjustments = useMemo(() => {
    const q = adjustmentSearchQuery.toLowerCase().trim();
    return enrichedAdjustments.filter(adj => {
      const matchSearch =
        !q ||
        adj.ingredientName.toLowerCase().includes(q) ||
        adj.reference.toLowerCase().includes(q) ||
        adj.reason.toLowerCase().includes(q) ||
        adj.ingredientId.toLowerCase().includes(q);
      const matchType =
        adjustmentTypeFilter === 'ALL' ||
        (adjustmentTypeFilter === 'POSITIVE' && adj.variance > 0) ||
        (adjustmentTypeFilter === 'NEGATIVE' && adj.variance < 0) ||
        (adjustmentTypeFilter === 'EXACT' && adj.variance === 0);
      return matchSearch && matchType;
    });
  }, [enrichedAdjustments, adjustmentSearchQuery, adjustmentTypeFilter]);

  // Enriched & filtered recipes for BOM Tab
  const enrichedRecipes = useMemo(() => {
    const ingMap = new Map(ingredients.map(i => [i.id, i]));
    return recipes.map(r => {
      const baseIngredients = r.baseIngredients.map(b => {
        const matched = ingMap.get(b.ingredientId);
        return {
          ...b,
          ingredientName: matched?.name || b.ingredientName,
          unit: matched?.unit || b.unit,
        };
      });
      const modifierDeltas = r.modifierDeltas.map(mod => ({
        ...mod,
        ingredients: mod.ingredients.map(mi => {
          const matched = ingMap.get(mi.ingredientId);
          return {
            ...mi,
            ingredientName: matched?.name || mi.ingredientName,
            unit: matched?.unit || mi.unit,
          };
        }),
      }));

      let maxProducibleCups: number | null = baseIngredients.length > 0 ? Infinity : 0;
      let hasInactiveIngredient = false;
      for (const b of baseIngredients) {
        const matched = ingMap.get(b.ingredientId);
        if (!matched) {
          maxProducibleCups = 0;
          continue;
        }
        if (!matched.active) hasInactiveIngredient = true;
        if (b.quantity > 0) {
          const cups = Math.floor(Math.max(matched.available, 0) / b.quantity);
          maxProducibleCups = Math.min(maxProducibleCups ?? cups, cups);
        }
      }
      if (maxProducibleCups === Infinity) maxProducibleCups = 0;

      return {
        ...r,
        baseIngredients,
        modifierDeltas,
        estimatedUnitCost: computeRecipeBaseCost(baseIngredients, ingredients),
        maxProducibleCups,
        hasInactiveIngredient,
      };
    });
  }, [recipes, ingredients]);

  const filteredRecipes = useMemo(() => {
    return enrichedRecipes.filter(r => {
      const q = recipeSearchQuery.toLowerCase().trim();
      const matchSearch =
        !q ||
        r.productName.toLowerCase().includes(q) ||
        r.variantName.toLowerCase().includes(q) ||
        r.variantId.toLowerCase().includes(q) ||
        r.baseIngredients.some(b => b.ingredientName.toLowerCase().includes(q));
      const matchStatus = recipeStatusFilter === 'ALL' || r.state === recipeStatusFilter;
      return matchSearch && matchStatus;
    });
  }, [enrichedRecipes, recipeSearchQuery, recipeStatusFilter]);

  const getPackageUnitOptions = (targetUnit: string): string[] => {
    const info = normalizeUnitFamily(targetUnit);
    if (info.family === 'volume') return ['Lít', 'ML'];
    if (info.family === 'mass') return ['Kg', 'G'];
    return [targetUnit];
  };

  const getPackageToIngFactor = (pkgUnit: string, targetUnit: string): number => {
    const pkgInfo = normalizeUnitFamily(pkgUnit);
    const targetInfo = normalizeUnitFamily(targetUnit);
    if (pkgInfo.family !== 'other' && pkgInfo.family === targetInfo.family) {
      return pkgInfo.factorToBase / targetInfo.factorToBase;
    }
    return 1;
  };

  const handlePackageCalcChange = (
    newPrice: number | '',
    newSize: number | '',
    newCount: number | '',
    newPkgUnit: string = packageUnit
  ) => {
    setPackagePrice(newPrice);
    setPackageSize(newSize);
    setPackageInitialCount(newCount);
    setPackageUnit(newPkgUnit);

    const priceNum = typeof newPrice === 'number' ? newPrice : 0;
    const sizeNum = typeof newSize === 'number' ? newSize : 0;
    const countNum = typeof newCount === 'number' ? newCount : 0;
    const sizeInIngUnit = sizeNum * getPackageToIngFactor(newPkgUnit, ingUnit);

    if (priceNum > 0 && sizeInIngUnit > 0) {
      const calculatedUnitCost = Math.round((priceNum / sizeInIngUnit) * 100) / 100;
      setIngCost(calculatedUnitCost);
    }

    if (!editingIngredient && countNum > 0 && sizeInIngUnit > 0) {
      setIngInitialStock(Math.round(countNum * sizeInIngUnit * 100) / 100);
    }
  };

  const handleUnitChange = (nextUnit: string) => {
    const prevInfo = normalizeUnitFamily(ingUnit);
    const nextInfo = normalizeUnitFamily(nextUnit);
    if (prevInfo.family !== 'other' && prevInfo.family === nextInfo.family && prevInfo.factorToBase !== nextInfo.factorToBase) {
      const ratio = nextInfo.factorToBase / prevInfo.factorToBase;
      setIngCost(prevCost => Math.round(prevCost * ratio * 100) / 100);
      setIngThreshold(prevThr => Math.round((prevThr / ratio) * 100) / 100);
    }
    setIngUnit(nextUnit);
    if (nextInfo.family === 'volume') setPackageUnit('Lít');
    else if (nextInfo.family === 'mass') setPackageUnit('Kg');
    else setPackageUnit(nextUnit);
  };

  // ==========================================
  // 1. INGREDIENTS CRUD HANDLERS (I01, I02)
  // ==========================================
  const handleOpenAddIngredient = () => {
    setIngName('');
    setIngUnit('G');
    setIngInitialStock(1000);
    setIngThreshold(200);
    setIngSupplierId(suppliers[0]?.id || '');
    setIngCost(250);
    setPackagePrice(250000);
    setPackageSize(1);
    setPackageUnit('Kg');
    setPackageInitialCount(1);
    setUsePackageCalc(true);
    setIsAddIngredientOpen(true);
  };

  const handleOpenEditIngredient = (ing: Ingredient) => {
    setEditingIngredient(ing);
    setIngName(ing.name);
    setIngUnit(ing.unit);
    setIngThreshold(ing.lowStockThreshold);
    setIngSupplierId(ing.supplierId || '');
    const currentCost = ing.costPerUnit ?? getDefaultCostPerUnit(ing.name, ing.unit);
    setIngCost(currentCost);
    const unitInfo = normalizeUnitFamily(ing.unit);
    const defaultPkgUnit = unitInfo.family === 'volume' ? 'Lít' : unitInfo.family === 'mass' ? 'Kg' : ing.unit;
    const factor = getPackageToIngFactor(defaultPkgUnit, ing.unit);
    setPackageUnit(defaultPkgUnit);
    setPackageSize(1);
    setPackagePrice(Math.round(currentCost * factor));
    setPackageInitialCount('');
    setUsePackageCalc(true);
  };

  const handleSaveIngredient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ingName.trim()) {
      notify('Vui lòng nhập tên nguyên liệu.', 'error');
      return;
    }

    const isEdit = !!editingIngredient;
    const targetId = editingIngredient ? editingIngredient.id : null;
    const expectedVer = editingIngredient ? editingIngredient.version : null;

    let savedId = targetId || `ing_${Date.now()}`;
    let savedVersion = editingIngredient ? editingIngredient.version + 1 : 1;
    let initialStockApplied = false;

    try {
      const res = await apiRequest<{ id?: string; version?: number }>('/api/v1/inventory/ingredients', {
        method: 'POST',
        csrfToken: csrfToken || undefined,
        body: {
          ingredientId: targetId,
          expectedVersion: expectedVer,
          name: ingName.trim(),
          unit: ingUnit,
          lowStockThreshold: String(ingThreshold),
          supplierId: ingSupplierId || null,
          active: editingIngredient ? editingIngredient.active : true,
        },
      });

      if (!res.ok) {
        notify(res.error?.message || 'Không thể lưu nguyên liệu. Vui lòng kiểm tra lại.', 'error');
        if (res.status === 409) void fetchInventoryData();
        return;
      }

      if (res.data?.id) savedId = res.data.id;
      if (res.data?.version) savedVersion = res.data.version;

      if (!isEdit && ingInitialStock > 0) {
        const initRef = `INIT-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`;
        const adjRes = await apiRequest<{ version?: number; onHand?: string }>('/api/v1/inventory/stock-adjustments', {
          method: 'POST',
          idempotencyKey: `init_stock_${savedId}_${Date.now()}`,
          csrfToken: csrfToken || undefined,
          body: {
            ingredientId: savedId,
            expectedVersion: savedVersion,
            countedOnHand: String(ingInitialStock),
            reason: 'Nhập tồn kho ban đầu khi tạo nguyên liệu',
            reference: initRef,
          },
        });
        if (adjRes.ok && adjRes.data?.version) {
          savedVersion = adjRes.data.version;
          initialStockApplied = true;
          const initRecord: StockAdjustmentRecord = {
            id: `adj_${Date.now()}`,
            ingredientId: savedId,
            ingredientName: ingName.trim(),
            unit: ingUnit,
            bookStock: 0,
            countedStock: ingInitialStock,
            variance: ingInitialStock,
            movementType: 'STOCK_COUNT',
            reason: 'Nhập tồn kho ban đầu khi tạo nguyên liệu',
            reference: initRef,
            adjustedAt: new Date().toISOString(),
            adjustedBy: 'Quản trị viên kho',
          };
          setAdjustments(prev => [initRecord, ...prev]);
        }
      }

      notify(isEdit ? 'Đã cập nhật nguyên liệu thành công.' : 'Đã thêm nguyên liệu mới vào sổ kho.', 'success');
    } catch {
      notify('Lưu nguyên liệu (chế độ ngoại tuyến).', 'info');
    }

    if (isEdit && editingIngredient) {
      saveStoredIngredientCost(editingIngredient.id, ingCost);
      setIngredients(prev =>
        prev.map(i =>
          i.id === editingIngredient.id
            ? {
                ...i,
                name: ingName.trim(),
                unit: ingUnit,
                lowStockThreshold: ingThreshold,
                supplierId: ingSupplierId || null,
                costPerUnit: ingCost,
                version: savedVersion,
              }
            : i
        )
      );
      setEditingIngredient(null);
    } else {
      saveStoredIngredientCost(savedId, ingCost);
      const effectiveStock = initialStockApplied || ingInitialStock > 0 ? ingInitialStock : 0;
      if (!initialStockApplied && effectiveStock > 0) {
        const initRecord: StockAdjustmentRecord = {
          id: `adj_${Date.now()}`,
          ingredientId: savedId,
          ingredientName: ingName.trim(),
          unit: ingUnit,
          bookStock: 0,
          countedStock: effectiveStock,
          variance: effectiveStock,
          movementType: 'STOCK_COUNT',
          reason: 'Nhập tồn kho ban đầu khi tạo nguyên liệu',
          reference: `INIT-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`,
          adjustedAt: new Date().toISOString(),
          adjustedBy: 'Quản trị viên kho',
        };
        setAdjustments(prev => [initRecord, ...prev]);
      }
      const newIngredient: Ingredient = {
        id: savedId,
        name: ingName.trim(),
        unit: ingUnit,
        inStock: effectiveStock,
        reserved: 0,
        available: effectiveStock,
        lowStockThreshold: ingThreshold,
        supplierId: ingSupplierId || null,
        active: true,
        version: savedVersion,
        costPerUnit: ingCost,
      };
      setIngredients(prev => [newIngredient, ...prev]);
      setIsAddIngredientOpen(false);
    }
  };

  const handleConfirmDeactivateIngredient = async () => {
    if (!deletingIngredient) return;
    const nextActive = !deletingIngredient.active;
    let nextVersion = deletingIngredient.version + 1;

    try {
      const res = await apiRequest<{ version?: number }>('/api/v1/inventory/ingredients', {
        method: 'POST',
        csrfToken: csrfToken || undefined,
        body: {
          ingredientId: deletingIngredient.id,
          expectedVersion: deletingIngredient.version,
          name: deletingIngredient.name,
          unit: deletingIngredient.unit,
          lowStockThreshold: String(deletingIngredient.lowStockThreshold),
          supplierId: deletingIngredient.supplierId || null,
          active: nextActive,
        },
      });
      if (!res.ok) {
        notify(res.error?.message || 'Không thể đổi trạng thái nguyên liệu.', 'error');
        if (res.status === 409) void fetchInventoryData();
        return;
      }
      if (res.data?.version) nextVersion = res.data.version;
    } catch {
      // Offline fallback
    }

    setIngredients(prev =>
      prev.map(i => (i.id === deletingIngredient.id ? { ...i, active: nextActive, version: nextVersion } : i))
    );
    notify(
      `Đã ${deletingIngredient.active ? 'ngừng sử dụng' : 'kích hoạt lại'} nguyên liệu "${deletingIngredient.name}".`,
      'info'
    );
    setDeletingIngredient(null);
  };

  // ==========================================
  // 2. STOCK COUNT & ADJUSTMENT (I05)
  // ==========================================
  const handleOpenStockAdjustment = (ing?: Ingredient, quickDelta?: number) => {
    const target = ing || ingredients[0];
    if (!target) {
      notify('Chưa có nguyên liệu nào để kiểm kê.', 'error');
      return;
    }
    const nextCounted =
      typeof quickDelta === 'number'
        ? Math.max(0, Math.round((target.inStock + quickDelta) * 100) / 100)
        : target.inStock;
    setAdjustingIngredient(target);
    setCountedStockInput(nextCounted);
    setAdjustmentReason(
      typeof quickDelta === 'number'
        ? quickDelta > 0
          ? 'Nhập bổ sung khẩn cấp'
          : 'Hao hụt bay hơi tự nhiên'
        : 'Kiểm kê định kỳ cuối ngày'
    );
    setAdjustmentRef(`KK-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-01`);
    setIsStockAdjustmentOpen(true);
  };

  const handleSelectAdjustmentTarget = (targetId: string) => {
    const found = ingredients.find(i => i.id === targetId);
    if (found) {
      setAdjustingIngredient(found);
      setCountedStockInput(found.inStock);
    }
  };

  const handleSubmitStockAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustingIngredient) return;

    const variance = countedStockInput - adjustingIngredient.inStock;
    const idempotencyKey = `adj_key_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    let nextVersion = adjustingIngredient.version + 1;
    let updatedStock = countedStockInput;
    let updatedAvailable = countedStockInput - adjustingIngredient.reserved;
    let movementId = `adj_${Date.now()}`;

    try {
      const res = await apiRequest<{
        movementId?: string;
        onHand?: string;
        available?: string;
        version?: number;
      }>('/api/v1/inventory/stock-adjustments', {
        method: 'POST',
        idempotencyKey,
        csrfToken: csrfToken || undefined,
        body: {
          ingredientId: adjustingIngredient.id,
          expectedVersion: adjustingIngredient.version,
          countedOnHand: String(countedStockInput),
          reason: adjustmentReason || 'Kiểm kê kho',
          reference: adjustmentRef || 'KK-AUDIT',
        },
      });

      if (!res.ok) {
        notify(res.error?.message || 'Không thể ghi nhận phiếu cân kho.', 'error');
        if (res.status === 409) void fetchInventoryData();
        return;
      }

      if (res.data?.version) nextVersion = res.data.version;
      if (res.data?.onHand !== undefined) updatedStock = parseFloat(res.data.onHand) || countedStockInput;
      if (res.data?.available !== undefined) {
        updatedAvailable = parseFloat(res.data.available) || (updatedStock - adjustingIngredient.reserved);
      }
      if (res.data?.movementId) movementId = res.data.movementId;

      notify(`Đã xác nhận điều chỉnh kho cho "${adjustingIngredient.name}".`, 'success');
    } catch {
      notify('Đã ghi nhận điều chỉnh kho vào sổ kiểm kê nội bộ (ngoại tuyến).', 'info');
    }

    setIngredients(prev =>
      prev.map(i =>
        i.id === adjustingIngredient.id
          ? {
              ...i,
              inStock: updatedStock,
              available: updatedAvailable,
              version: nextVersion,
            }
          : i
      )
    );

    const newRecord: StockAdjustmentRecord = {
      id: movementId,
      ingredientId: adjustingIngredient.id,
      ingredientName: adjustingIngredient.name,
      unit: adjustingIngredient.unit,
      bookStock: adjustingIngredient.inStock,
      countedStock: updatedStock,
      variance,
      movementType: 'STOCK_COUNT',
      reason: adjustmentReason || 'Kiểm kê định kỳ',
      reference: adjustmentRef || 'KK-MANUAL',
      adjustedAt: new Date().toISOString(),
      adjustedBy: 'Quản trị viên kho',
    };
    setAdjustments(prev => [newRecord, ...prev]);
    setIsStockAdjustmentOpen(false);
  };

  // ==========================================
  // 3. SUPPLIERS CRUD (I06)
  // ==========================================
  const handleOpenAddSupplier = () => {
    setSupName('');
    setSupContact('');
    setSupPhone('');
    setSupNote('');
    setSupActive(true);
    setIsAddSupplierOpen(true);
  };

  const handleOpenEditSupplier = (sup: Supplier) => {
    setEditingSupplier(sup);
    setSupName(sup.name);
    setSupContact(sup.contactPerson);
    setSupPhone(sup.phone);
    setSupNote(sup.note);
    setSupActive(sup.active);
  };

  const handleSaveSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supName.trim()) {
      notify('Tên nhà cung cấp không được để trống.', 'error');
      return;
    }

    const isEdit = !!editingSupplier;
    const supId = editingSupplier ? editingSupplier.id : null;
    const expectedVer = editingSupplier ? editingSupplier.version : null;
    let savedId = supId || `sup_${Date.now()}`;
    let savedVersion = editingSupplier ? editingSupplier.version + 1 : 1;

    try {
      const res = await apiRequest<{ id?: string; version?: number }>('/api/v1/inventory/suppliers', {
        method: 'POST',
        csrfToken: csrfToken || undefined,
        body: {
          supplierId: supId,
          expectedVersion: expectedVer,
          name: supName.trim(),
          active: supActive,
        },
      });

      if (!res.ok) {
        notify(res.error?.message || 'Không thể lưu thông tin nhà cung cấp.', 'error');
        if (res.status === 409) void fetchInventoryData();
        return;
      }

      if (res.data?.id) savedId = res.data.id;
      if (res.data?.version) savedVersion = res.data.version;
      notify(isEdit ? 'Đã cập nhật nhà cung cấp.' : 'Đã tạo mới nhà cung cấp.', 'success');
    } catch {
      notify('Lưu nhà cung cấp (chế độ ngoại tuyến).', 'info');
    }

    const meta = {
      contactPerson: supContact.trim() || 'Đại diện kinh doanh',
      phone: supPhone.trim() || '0900 000 000',
      note: supNote.trim(),
    };
    saveStoredSupplierMeta(savedId, meta);

    if (isEdit && editingSupplier) {
      setSuppliers(prev =>
        prev.map(s =>
          s.id === editingSupplier.id
            ? {
                ...s,
                name: supName.trim(),
                contactPerson: meta.contactPerson,
                phone: meta.phone,
                note: meta.note,
                active: supActive,
                version: savedVersion,
              }
            : s
        )
      );
      setEditingSupplier(null);
    } else {
      const newSup: Supplier = {
        id: savedId,
        name: supName.trim(),
        contactPerson: meta.contactPerson,
        phone: meta.phone,
        note: meta.note,
        active: supActive,
        version: savedVersion,
        itemCount: 0,
      };
      setSuppliers(prev => [newSup, ...prev]);
      setIsAddSupplierOpen(false);
    }
  };

  const handleToggleSupplierActive = async (sup: Supplier) => {
    const nextActive = !sup.active;
    let nextVersion = sup.version + 1;

    try {
      const res = await apiRequest<{ version?: number }>('/api/v1/inventory/suppliers', {
        method: 'POST',
        csrfToken: csrfToken || undefined,
        body: {
          supplierId: sup.id,
          expectedVersion: sup.version,
          name: sup.name,
          active: nextActive,
        },
      });
      if (!res.ok) {
        notify(res.error?.message || 'Không thể cập nhật trạng thái nhà cung cấp.', 'error');
        if (res.status === 409) void fetchInventoryData();
        return;
      }
      if (res.data?.version) nextVersion = res.data.version;
    } catch {
      // Offline fallback
    }

    setSuppliers(prev =>
      prev.map(s => (s.id === sup.id ? { ...s, active: nextActive, version: nextVersion } : s))
    );
    notify(`Đã chuyển trạng thái nhà cung cấp "${sup.name}" sang ${nextActive ? 'Hoạt động' : 'Tạm ngưng'}.`, 'info');
  };

  // ==========================================
  // 4. BOM RECIPES MANAGEMENT (I03, I07)
  // ==========================================
  const handleOpenCreateRecipe = () => {
    const firstProduct = catalogPresets[0];
    const firstVariant = firstProduct?.variants[0];
    setRecipeFormError(null);
    setEditingRecipe(null);
    setRecipeAdjustMode('new_version');
    setRecProductName(firstProduct?.productName || 'Trà Ô Long Sen Vàng Mộc');
    setRecVariantName(firstVariant?.name || 'Size Tiêu Chuẩn (M - 500ml)');
    setRecVariantId(firstVariant?.id || `var_${Date.now()}`);
    setRecEffectiveAt(new Date().toISOString().slice(0, 10));
    setRecBaseItems(
      ingredients.slice(0, 2).map((ing, idx) => ({
        ingredientId: ing.id,
        quantity: idx === 0 ? 12 : 100,
      }))
    );
    setRecModifierDeltas([]);
    setIsRecipeModalOpen(true);
  };

  const handleOpenEditRecipe = (recipe: RecipeVersion, mode: 'update' | 'new_version' = 'update') => {
    setRecipeFormError(null);
    setEditingRecipe(recipe);
    setRecipeAdjustMode(mode);
    setRecProductName(recipe.productName);
    setRecVariantName(recipe.variantName);
    setRecVariantId(recipe.variantId);
    setRecEffectiveAt(
      recipe.effectiveAt
        ? new Date(recipe.effectiveAt).toISOString().slice(0, 10)
        : new Date().toISOString().slice(0, 10)
    );
    const validIngIds = new Set(ingredients.map(i => i.id));
    const fallbackIngId = ingredients[0]?.id || '';
    setRecBaseItems(
      recipe.baseIngredients.map(b => ({
        ingredientId: validIngIds.has(b.ingredientId) ? b.ingredientId : fallbackIngId,
        quantity: b.quantity,
      }))
    );
    const clonedDeltas: ModifierDelta[] = recipe.modifierDeltas ? JSON.parse(JSON.stringify(recipe.modifierDeltas)) : [];
    setRecModifierDeltas(
      clonedDeltas.map(mod => ({
        ...mod,
        ingredients: mod.ingredients.map(mi => ({
          ...mi,
          ingredientId: validIngIds.has(mi.ingredientId) ? mi.ingredientId : fallbackIngId,
        })),
      }))
    );
    setIsRecipeModalOpen(true);
  };

  const handleAddRecipeRow = () => {
    if (ingredients.length === 0) return;
    setRecBaseItems(prev => [...prev, { ingredientId: ingredients[0].id, quantity: 10 }]);
  };

  const handleRemoveRecipeRow = (index: number) => {
    setRecBaseItems(prev => prev.filter((_, i) => i !== index));
  };

  const handleUpdateRecipeRow = (index: number, field: 'ingredientId' | 'quantity', val: string | number) => {
    setRecBaseItems(prev =>
      prev.map((item, i) => (i === index ? { ...item, [field]: val } : item))
    );
  };

  const handleAddModifierDelta = () => {
    if (ingredients.length === 0) return;
    const firstOpt = catalogModifierOptions[0];
    setRecModifierDeltas(prev => [
      ...prev,
      {
        optionId: firstOpt?.optionId || `opt_${Date.now()}`,
        optionName: firstOpt ? `${firstOpt.groupName}: ${firstOpt.optionName}` : 'Tùy chọn Topping mới (+20g)',
        ingredients: [
          {
            ingredientId: ingredients[0].id,
            ingredientName: ingredients[0].name,
            quantity: 20,
            unit: ingredients[0].unit,
          },
        ],
      },
    ]);
  };

  const handleRemoveModifierDelta = (index: number) => {
    setRecModifierDeltas(prev => prev.filter((_, i) => i !== index));
  };

  const handleUpdateModifierDeltaName = (index: number, name: string) => {
    setRecModifierDeltas(prev => prev.map((m, i) => (i === index ? { ...m, optionName: name } : m)));
  };

  const handleAddModifierIngredientRow = (deltaIndex: number) => {
    if (ingredients.length === 0) return;
    setRecModifierDeltas(prev =>
      prev.map((mod, mIdx) => {
        if (mIdx !== deltaIndex) return mod;
        return {
          ...mod,
          ingredients: [
            ...mod.ingredients,
            {
              ingredientId: ingredients[0].id,
              ingredientName: ingredients[0].name,
              quantity: 10,
              unit: ingredients[0].unit,
            },
          ],
        };
      })
    );
  };

  const handleRemoveModifierIngredientRow = (deltaIndex: number, ingIndex: number) => {
    setRecModifierDeltas(prev =>
      prev.map((mod, mIdx) => {
        if (mIdx !== deltaIndex) return mod;
        return {
          ...mod,
          ingredients: mod.ingredients.filter((_, iIdx) => iIdx !== ingIndex),
        };
      })
    );
  };

  const handleUpdateModifierIngredient = (
    deltaIndex: number,
    ingIndex: number,
    field: 'ingredientId' | 'quantity',
    val: string | number
  ) => {
    setRecModifierDeltas(prev =>
      prev.map((mod, mIdx) => {
        if (mIdx !== deltaIndex) return mod;
        const newIngs = mod.ingredients.map((item, iIdx) => {
          if (iIdx !== ingIndex) return item;
          if (field === 'ingredientId') {
            const found = ingredients.find(ing => ing.id === val);
            return {
              ...item,
              ingredientId: String(val),
              ingredientName: found?.name || item.ingredientName,
              unit: found?.unit || item.unit,
            };
          }
          return { ...item, quantity: Number(val) || 0 };
        });
        return { ...mod, ingredients: newIngs };
      })
    );
  };

  const handleArchiveRecipe = (recipeId: string) => {
    setRecipes(prev =>
      prev.map(r => (r.recipeId === recipeId ? { ...r, state: 'ARCHIVED' as const } : r))
    );
    notify('Đã chuyển công thức vào danh mục lưu trữ.', 'info');
  };

  const handleRestoreRecipe = (recipeId: string) => {
    setRecipes(prev =>
      prev.map(r => (r.recipeId === recipeId ? { ...r, state: 'ACTIVE' as const } : r))
    );
    notify('Đã kích hoạt lại công thức BOM.', 'success');
  };

  const handleSaveRecipeVersion = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecipeFormError(null);
    if (recBaseItems.length === 0) {
      const msg = 'Vui lòng thêm ít nhất 1 nguyên liệu định mức.';
      setRecipeFormError(msg);
      notify(msg, 'error');
      return;
    }

    const compiledItems: RecipeIngredient[] = recBaseItems.map(item => {
      const ing = ingredients.find(i => i.id === item.ingredientId);
      return {
        ingredientId: item.ingredientId,
        ingredientName: ing ? ing.name : 'Nguyên liệu',
        quantity: Number(item.quantity) || 0,
        unit: ing ? ing.unit : 'Gram',
      };
    });

    const calculatedCost = computeRecipeBaseCost(compiledItems, ingredients);
    let savedRecipeId = `rec_${Date.now()}`;
    let savedVersion = editingRecipe ? editingRecipe.version + 1 : 1;
    let savedState: RecipeVersion['state'] = new Date(recEffectiveAt) > new Date() ? 'SCHEDULED' : 'ACTIVE';

    setIsSavingRecipe(true);
    try {
      const isInPlaceUpdate = Boolean(editingRecipe && recipeAdjustMode === 'update');
      const endpoint = isInPlaceUpdate
        ? `/api/v1/inventory/recipes/${editingRecipe!.recipeId}`
        : '/api/v1/inventory/recipes';
      const method = isInPlaceUpdate ? 'PUT' : 'POST';

      let res = await apiRequest<{
        recipeId?: string;
        version?: number;
        state?: RecipeVersion['state'];
      }>(endpoint, {
        method,
        csrfToken: csrfToken || undefined,
        body: {
          variantId: recVariantId || `var_${Date.now()}`,
          expectedActiveVersion: editingRecipe ? editingRecipe.version : 1,
          effectiveAt: new Date(recEffectiveAt).toISOString(),
          baseIngredients: compiledItems.map(c => ({
            ingredientId: c.ingredientId,
            quantity: String(c.quantity),
          })),
          modifierDeltas: recModifierDeltas.map(m => ({
            optionId: m.optionId,
            ingredients: m.ingredients.map(i => ({
              ingredientId: i.ingredientId,
              quantity: String(i.quantity),
            })),
          })),
        },
      });

      if (!res.ok && isInPlaceUpdate && res.status === 404) {
        res = await apiRequest<{
          recipeId?: string;
          version?: number;
          state?: RecipeVersion['state'];
        }>('/api/v1/inventory/recipes', {
          method: 'POST',
          csrfToken: csrfToken || undefined,
          body: {
            variantId: recVariantId || `var_${Date.now()}`,
            expectedActiveVersion: editingRecipe ? editingRecipe.version : 1,
            effectiveAt: new Date(recEffectiveAt).toISOString(),
            baseIngredients: compiledItems.map(c => ({
              ingredientId: c.ingredientId,
              quantity: String(c.quantity),
            })),
            modifierDeltas: recModifierDeltas.map(m => ({
              optionId: m.optionId,
              ingredients: m.ingredients.map(i => ({
                ingredientId: i.ingredientId,
                quantity: String(i.quantity),
              })),
            })),
          },
        });
      }

      if (!res.ok) {
        const errMsg = res.error?.message || 'Không thể lưu công thức BOM. Vui lòng kiểm tra mã biến thể.';
        setRecipeFormError(errMsg);
        notify(errMsg, 'error');
        return;
      }

      if (res.data?.recipeId) savedRecipeId = res.data.recipeId;
      if (res.data?.version) savedVersion = res.data.version;
      if (res.data?.state) savedState = res.data.state;

      notify(
        editingRecipe
          ? recipeAdjustMode === 'new_version'
            ? `Đã ban hành phiên bản công thức mới v${savedVersion}.`
            : 'Đã cập nhật định mức công thức.'
          : 'Đã ban hành công thức BOM mới.',
        'success'
      );
    } catch {
      notify('Đã lưu công thức BOM vào danh mục vận hành (ngoại tuyến).', 'info');
    } finally {
      setIsSavingRecipe(false);
    }

    if (editingRecipe) {
      if (recipeAdjustMode === 'new_version') {
        const newRecipeVer: RecipeVersion = {
          recipeId: savedRecipeId,
          variantId: recVariantId || editingRecipe.variantId,
          productName: recProductName || editingRecipe.productName,
          variantName: recVariantName || editingRecipe.variantName,
          version: savedVersion,
          state: savedState,
          effectiveAt: new Date(recEffectiveAt).toISOString(),
          baseIngredients: compiledItems,
          modifierDeltas: recModifierDeltas,
          estimatedUnitCost: calculatedCost,
        };
        setRecipes(prev => [
          newRecipeVer,
          ...prev.map(r => (r.recipeId === editingRecipe.recipeId && savedState === 'ACTIVE' ? { ...r, state: 'ARCHIVED' as const } : r)),
        ]);
      } else {
        setRecipes(prev =>
          prev.map(r =>
            r.recipeId === editingRecipe.recipeId
              ? {
                  ...r,
                  productName: recProductName || r.productName,
                  variantName: recVariantName || r.variantName,
                  variantId: recVariantId || r.variantId,
                  effectiveAt: new Date(recEffectiveAt).toISOString(),
                  baseIngredients: compiledItems,
                  modifierDeltas: recModifierDeltas,
                  estimatedUnitCost: calculatedCost,
                }
              : r
          )
        );
      }
    } else {
      const newRecipe: RecipeVersion = {
        recipeId: savedRecipeId,
        variantId: recVariantId || `var_${Date.now()}`,
        productName: recProductName || 'Đồ uống pha chế',
        variantName: recVariantName || 'Size Chuẩn',
        version: savedVersion,
        state: savedState,
        effectiveAt: new Date(recEffectiveAt).toISOString(),
        baseIngredients: compiledItems,
        modifierDeltas: recModifierDeltas,
        estimatedUnitCost: calculatedCost,
      };
      setRecipes(prev => [newRecipe, ...prev]);
    }

    setIsRecipeModalOpen(false);
    setEditingRecipe(null);
  };

  const hasActiveFilters =
    Boolean(searchQuery) ||
    supplierFilter !== 'ALL' ||
    stockStatusFilter !== 'ALL' ||
    ingredientSortBy !== 'name';

  const resetIngredientFilters = () => {
    setSearchQuery('');
    setSupplierFilter('ALL');
    setStockStatusFilter('ALL');
    setIngredientSortBy('name');
  };

  const modalCardClass =
    'bg-white dark:bg-[#1C1A18] rounded-2xl border border-swiss-border p-6 shadow-[0_24px_64px_rgba(17,22,20,0.18)] dark:shadow-[0_24px_64px_rgba(0,0,0,0.55)] w-full space-y-5 animate-scale-up';
  const inputClass =
    'w-full px-3 py-2 bg-swiss-canvas dark:bg-[#262421] border border-swiss-border rounded-xl text-sm text-swiss-dark placeholder:text-swiss-secondary/70 focus:outline-none focus:border-swiss-dark transition-colors duration-150';
  const labelClass = 'block text-xs font-medium text-swiss-dark mb-1';
  const secondaryBtnClass =
    'px-4 py-2 rounded-xl bg-swiss-canvas dark:bg-[#262421] hover:bg-swiss-sand dark:hover:bg-[#2E2B27] border border-swiss-border text-swiss-dark text-xs font-medium transition-colors duration-150';
  const primaryBtnClass =
    'px-4 py-2 rounded-xl bg-swiss-dark hover:bg-swiss-pine dark:bg-[#EFE9DE] dark:hover:bg-[#F7F3EC] text-white dark:text-[#161513] text-xs font-medium flex items-center justify-center gap-2 transition-colors duration-150';

  return (
    <div className="space-y-6 animate-fade-up">
      {internalToast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl shadow-[0_8px_24px_rgba(17,22,20,0.12)] border text-xs font-medium flex items-center gap-3 animate-fade-up ${
            internalToast.type === 'error'
              ? 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/90 dark:text-rose-200 dark:border-rose-800'
              : internalToast.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/90 dark:text-emerald-200 dark:border-emerald-800'
              : 'bg-white text-swiss-dark border-swiss-border dark:bg-[#262421]'
          }`}
        >
          <span>{internalToast.msg}</span>
          <button
            type="button"
            onClick={() => setInternalToast(null)}
            aria-label="Đóng thông báo"
            className="text-swiss-secondary hover:text-swiss-dark"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>
      )}

      {/* HEADER & NAVIGATION SECTION */}
      <div className="ux ux-card space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs text-swiss-secondary">
                Vận hành & chuỗi cung ứng
              </span>
              {lastSyncedAt && (
                <span className="inline-flex items-center gap-1.5 text-xs text-swiss-secondary tabular-nums">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400" />
                  Đồng bộ {lastSyncedAt}
                </span>
              )}
            </div>
            <h1 className="font-brand text-2xl sm:text-[28px] leading-tight text-swiss-dark font-normal tracking-[-0.01em]">
              Kho nguyên liệu & công thức BOM
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={fetchInventoryData}
              disabled={isLoading}
              aria-label="Làm mới dữ liệu kho"
              title="Làm mới dữ liệu kho"
              className="h-10 w-10 grid place-items-center rounded-xl bg-swiss-canvas dark:bg-[#262421] hover:bg-swiss-sand text-swiss-secondary hover:text-swiss-dark border border-swiss-border transition-colors duration-150 disabled:opacity-50"
            >
              <RefreshCw
                className={`w-4 h-4 ${isLoading ? 'animate-spin text-swiss-pine' : ''}`}
                strokeWidth={1.5}
              />
            </button>

            <button
              type="button"
              onClick={() => handleOpenStockAdjustment()}
              className="px-4 py-2 rounded-xl bg-swiss-canvas dark:bg-[#262421] hover:bg-swiss-sand text-swiss-dark border border-swiss-border text-xs font-medium transition-colors duration-150 flex items-center gap-2"
            >
              <Scale className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
              <span>Kiểm kê kho</span>
            </button>

            <button
              type="button"
              onClick={handleOpenAddIngredient}
              className={primaryBtnClass}
            >
              <Plus className="w-4 h-4" strokeWidth={1.5} />
              <span>Nguyên liệu mới</span>
            </button>
          </div>
        </div>

        {/* Sub-view Sliding Tabs */}
        <div className="pt-4 border-t border-swiss-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <LucianSlidingTabs
              ariaLabel="Phân hệ quản lý kho và định mức"
              value={activeSubTab}
              onChange={setActiveSubTab}
              tabs={[
                { id: 'ingredients', label: `Nguyên liệu & tồn kho (${ingredients.length})` },
                { id: 'bom', label: `Công thức BOM (${recipes.length})` },
                { id: 'suppliers', label: `Nhà cung cấp (${suppliers.length})` },
                { id: 'adjustments', label: `Lịch sử kiểm kê (${adjustments.length})` },
              ]}
            />
          </div>

          <span className="text-xs text-swiss-secondary tabular-nums shrink-0">
            Trị giá tồn {formatCompactVnd(kpis.totalValue)}
          </span>
        </div>
      </div>

      {/* VISUAL WAREHOUSE HEALTH STRIP (Rolling KPIs + StorageMeter #472) */}
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <LucianRollingMetric
            title="Tổng nguyên liệu"
            valueText={String(kpis.totalItems)}
            badgeText={`${kpis.activeCount} đang dùng`}
            badgeTone="up"
            subtitle={`Trị giá ${formatCompactVnd(kpis.totalValue)}`}
            statusTone="live"
            onClick={() => {
              setActiveSubTab('ingredients');
              resetIngredientFilters();
            }}
          />

          <LucianRollingMetric
            title="Cảnh báo tồn thấp"
            valueText={String(kpis.lowStockCount)}
            badgeText={
              kpis.outOfStockCount > 0
                ? `${kpis.outOfStockCount} hết kho`
                : kpis.lowStockCount > 0
                  ? 'Cần nhập thêm'
                  : 'Đủ định mức'
            }
            badgeTone={
              kpis.outOfStockCount > 0 ? 'down' : kpis.lowStockCount > 0 ? 'warn' : 'up'
            }
            subtitle={
              kpis.lowStockCount > 0
                ? 'Nhấn để lọc nguyên liệu sắp hết'
                : `${kpis.healthyCount}/${kpis.totalItems} đạt ngưỡng an toàn`
            }
            statusTone={
              kpis.outOfStockCount > 0
                ? 'danger'
                : kpis.lowStockCount > 0
                  ? 'warn'
                  : 'paused'
            }
            onClick={() => {
              setActiveSubTab('ingredients');
              setStockStatusFilter(prev => (prev === 'LOW' ? 'ALL' : 'LOW'));
            }}
          />

          <LucianRollingMetric
            title="Công thức BOM"
            valueText={String(activeRecipesCount)}
            badgeText={`${recipes.length} phiên bản`}
            badgeTone="up"
            subtitle={`${kpis.activeSuppliersCount} nhà cung cấp đang hợp tác`}
            statusTone="paused"
            onClick={() => setActiveSubTab('bom')}
          />
        </div>

        <LucianStorageMeter
          title="Phân bổ sức khỏe kho nguyên liệu"
          totalLabel={`${kpis.activeCount} nguyên liệu đang theo dõi`}
          segments={[
            {
              id: 'healthy',
              label: 'Đủ tồn',
              value: kpis.healthyCount,
              color: isDark ? '#4CC38A' : '#1E3F32',
            },
            {
              id: 'low',
              label: 'Sắp hết',
              value: kpis.lowOnlyCount,
              color: '#D99B52',
            },
            {
              id: 'danger',
              label: 'Cần nhập gấp',
              value: kpis.outOfStockCount,
              color: isDark ? '#E5484D' : '#A32626',
            },
          ]}
        />
      </div>

      {/* ======================================================== */}
      {/* SUBTAB 1: INGREDIENTS LIST & USAGE METERS                */}
      {/* ======================================================== */}
      {activeSubTab === 'ingredients' && (
        <div className="space-y-4">
          {/* Collapsible Valuation Analytics */}
          {showAnalytics && enrichedIngredients.length > 0 && (
            <div className="p-5 bg-white dark:bg-[#1C1A18] rounded-2xl border border-swiss-border space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-medium text-swiss-dark">
                    Phân bổ giá trị tồn kho
                  </h2>
                  <p className="text-xs text-swiss-secondary mt-0.5">
                    Nhấn vào nhóm nguyên liệu để lọc nhanh danh sách bên dưới
                  </p>
                </div>
                <span className="font-mono text-xs font-medium text-swiss-dark tabular-nums">
                  {formatCompactVnd(analyticsData.totalValuation)}
                </span>
              </div>

              <div
                className="h-3 w-full rounded-full overflow-hidden flex gap-1 bg-swiss-sand dark:bg-[#262421]"
                role="img"
                aria-label="Tỷ trọng giá trị tồn kho theo nguyên liệu"
              >
                {analyticsData.segments.map(seg => {
                  const isHighlighted = hoveredSegmentId === seg.id;
                  return (
                    <button
                      key={seg.id}
                      type="button"
                      onMouseEnter={() => setHoveredSegmentId(seg.id)}
                      onMouseLeave={() => setHoveredSegmentId(null)}
                      onClick={() => {
                        if (seg.id !== 'others') {
                          setSearchQuery(prev => (prev === seg.name ? '' : seg.name));
                        }
                      }}
                      className={`h-full transition-opacity duration-150 ${seg.color.bar} ${
                        hoveredSegmentId && !isHighlighted ? 'opacity-45' : 'opacity-100'
                      }`}
                      style={{ width: `${Math.max(seg.pct, 3)}%` }}
                      title={`${seg.name}: ${seg.value.toLocaleString('vi-VN')} ₫ (${seg.pct}%)`}
                    />
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {analyticsData.segments.map(seg => (
                  <button
                    key={seg.id}
                    type="button"
                    onMouseEnter={() => setHoveredSegmentId(seg.id)}
                    onMouseLeave={() => setHoveredSegmentId(null)}
                    onClick={() => {
                      if (seg.id !== 'others') {
                        setSearchQuery(prev => (prev === seg.name ? '' : seg.name));
                      }
                    }}
                    className={`flex items-center justify-between text-left text-xs px-3 py-2 rounded-xl transition-colors duration-150 ${
                      hoveredSegmentId === seg.id
                        ? 'bg-swiss-sand dark:bg-[#262421]'
                        : 'hover:bg-swiss-canvas dark:hover:bg-[#262421]/60'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0 pr-2">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${seg.color.dot}`} />
                      <span className="truncate text-swiss-dark">{seg.name}</span>
                    </span>
                    <span className="font-mono text-swiss-secondary shrink-0 tabular-nums">
                      <strong className="text-swiss-dark font-medium">{seg.pct}%</strong> · {formatCompactVnd(seg.value)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Search, Quick Filter Chips & View Switcher */}
          <div className="bg-white dark:bg-[#1C1A18] p-4 rounded-2xl border border-swiss-border space-y-3">
            <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center">
              <div className="relative flex-1 min-w-0">
                <Search
                  className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-swiss-secondary pointer-events-none"
                  strokeWidth={1.5}
                />
                <input
                  type="text"
                  placeholder="Tìm tên nguyên liệu, nhà cung cấp hoặc đơn vị"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-8 py-2 bg-swiss-canvas dark:bg-[#262421] rounded-xl text-sm text-swiss-dark border border-swiss-border focus:outline-none focus:border-swiss-dark transition-colors duration-150"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Xóa từ khóa tìm kiếm"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-swiss-secondary hover:text-swiss-dark"
                  >
                    <X className="w-4 h-4" strokeWidth={1.5} />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <div className="flex items-center gap-2 bg-swiss-canvas dark:bg-[#262421] px-3 py-2 rounded-xl border border-swiss-border text-xs text-swiss-secondary">
                  <Filter className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                  <select
                    aria-label="Lọc theo nhà cung cấp"
                    value={supplierFilter}
                    onChange={e => setSupplierFilter(e.target.value)}
                    className="bg-transparent text-swiss-dark font-medium text-xs focus:outline-none cursor-pointer max-w-[160px]"
                  >
                    <option value="ALL">Tất cả nhà cung cấp</option>
                    {suppliers.map(s => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2 bg-swiss-canvas dark:bg-[#262421] px-3 py-2 rounded-xl border border-swiss-border text-xs text-swiss-secondary">
                  <ArrowUpDown className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                  <select
                    aria-label="Sắp xếp nguyên liệu"
                    value={ingredientSortBy}
                    onChange={e =>
                      setIngredientSortBy(
                        e.target.value as 'name' | 'coverage' | 'stock' | 'cost_asc' | 'cost_desc' | 'total_value'
                      )
                    }
                    className="bg-transparent text-swiss-dark font-medium text-xs focus:outline-none cursor-pointer"
                  >
                    <option value="name">Tên (A–Z)</option>
                    <option value="coverage">Ưu tiên sắp hết</option>
                    <option value="total_value">Giá trị tồn cao nhất</option>
                    <option value="stock">Số lượng tồn nhiều nhất</option>
                    <option value="cost_desc">Đơn giá cao nhất</option>
                    <option value="cost_asc">Đơn giá thấp nhất</option>
                  </select>
                </div>

                {/* View Switcher */}
                <div
                  className="inline-flex p-1 bg-swiss-canvas dark:bg-[#262421] rounded-xl border border-swiss-border"
                  role="group"
                  aria-label="Chế độ hiển thị nguyên liệu"
                >
                  <button
                    type="button"
                    onClick={() => setViewMode('cards')}
                    className={`px-3 py-1 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors duration-150 ${
                      viewMode === 'cards'
                        ? 'bg-white dark:bg-[#2E2B27] text-swiss-dark'
                        : 'text-swiss-secondary hover:text-swiss-dark'
                    }`}
                    title="Dạng thẻ trực quan"
                  >
                    <LayoutGrid className="w-4 h-4" strokeWidth={1.5} />
                    <span className="hidden sm:inline">Thẻ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('table')}
                    className={`px-3 py-1 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors duration-150 ${
                      viewMode === 'table'
                        ? 'bg-white dark:bg-[#2E2B27] text-swiss-dark'
                        : 'text-swiss-secondary hover:text-swiss-dark'
                    }`}
                    title="Dạng bảng dữ liệu"
                  >
                    <Table2 className="w-4 h-4" strokeWidth={1.5} />
                    <span className="hidden sm:inline">Bảng</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setShowAnalytics(prev => !prev)}
                  className={`px-3 py-2 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors duration-150 ${
                    showAnalytics
                      ? 'bg-swiss-sand dark:bg-[#2E2B27] border-swiss-dark/30 text-swiss-dark'
                      : 'bg-swiss-canvas dark:bg-[#262421] border-swiss-border text-swiss-secondary hover:text-swiss-dark'
                  }`}
                  title="Bật/Tắt biểu đồ tỷ trọng giá trị kho"
                >
                  <BarChart3 className="w-4 h-4" strokeWidth={1.5} />
                  <span className="hidden sm:inline">Tỷ trọng</span>
                </button>
              </div>
            </div>

            {/* Quick Status Filter Pills */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-swiss-border">
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { key: 'ALL' as const, label: `Tất cả (${kpis.totalItems})` },
                  { key: 'NORMAL' as const, label: `Đủ tồn (${kpis.healthyCount})` },
                  { key: 'LOW' as const, label: `Sắp hết (${kpis.lowStockCount})` },
                  { key: 'RESERVED' as const, label: `Đang giữ đơn (${kpis.reservedCount})` },
                ].map(chip => {
                  const active = stockStatusFilter === chip.key;
                  return (
                    <button
                      key={chip.key}
                      type="button"
                      onClick={() => setStockStatusFilter(chip.key)}
                      className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors duration-150 border tabular-nums ${
                        active
                          ? 'bg-swiss-pine text-white border-swiss-pine'
                          : 'bg-swiss-canvas dark:bg-[#262421] text-swiss-secondary border-swiss-border hover:text-swiss-dark'
                      }`}
                    >
                      {chip.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-3 text-xs text-swiss-secondary tabular-nums">
                <span>
                  Hiển thị <strong className="text-swiss-dark font-medium">{sortedIngredients.length}</strong> / {kpis.totalItems} mục
                </span>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetIngredientFilters}
                    className="text-swiss-dark underline hover:opacity-80 font-medium"
                  >
                    Đặt lại bộ lọc
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* DATA VIEW: CARDS (DEFAULT) */}
          {sortedIngredients.length > 0 && viewMode === 'cards' && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {sortedIngredients.map(ing => {
                const available = ing.inStock - ing.reserved;
                const totalVal = Math.round(ing.inStock * (ing.costPerUnit ?? 0));
                const safeMax = Math.max(ing.inStock, ing.lowStockThreshold * 3, 1);
                const thresholdPct =
                  ing.lowStockThreshold > 0
                    ? Math.min(95, Math.max(4, (ing.lowStockThreshold / safeMax) * 100))
                    : 0;
                const meterTone: 'normal' | 'warn' | 'danger' =
                  ing.inStock <= 0 ? 'danger' : ing.inStock <= ing.lowStockThreshold ? 'warn' : 'normal';
                const quickStep = getQuickStockStep(ing);

                return (
                  <article
                    key={ing.id}
                    className={`p-5 bg-white dark:bg-[#1C1A18] rounded-2xl border transition-colors duration-150 flex flex-col justify-between space-y-4 ${
                      ing.inStock <= 0
                        ? 'border-rose-300 dark:border-rose-700/60'
                        : ing.inStock <= ing.lowStockThreshold
                          ? 'border-amber-300 dark:border-amber-600/50'
                          : 'border-swiss-border hover:border-swiss-dark/30'
                    } ${!ing.active ? 'opacity-60' : ''}`}
                  >
                    <div className="space-y-4">
                      {/* Card Header */}
                      <div className="flex justify-between items-start gap-3">
                        <div className="min-w-0 flex-1">
                          <h3 className="text-base text-swiss-dark font-medium leading-snug">
                            {ing.name}
                          </h3>
                          <p className="text-xs text-swiss-secondary flex items-center gap-2 mt-1 truncate">
                            <Truck className="w-4 h-4 shrink-0 text-swiss-secondary" strokeWidth={1.5} />
                            <span className="truncate">{ing.supplierName}</span>
                          </p>
                        </div>
                        <IngredientStatusBadge
                          active={ing.active}
                          inStock={ing.inStock}
                          lowStockThreshold={ing.lowStockThreshold}
                        />
                      </div>

                      {/* Visual Stock Meter (#299) */}
                      <LucianUsageMeter
                        label={`Khả dụng ${available.toLocaleString('vi-VN')} ${ing.unit}`}
                        current={ing.inStock}
                        max={safeMax}
                        unit={ing.unit}
                        forceTone={meterTone}
                        warningText="Chạm ngưỡng tồn tối thiểu"
                        thresholdPct={thresholdPct}
                      />

                      {/* Crisp Stock Breakdown & Valuation */}
                      <div className="grid grid-cols-3 gap-2 pt-1 text-xs tabular-nums">
                        <div>
                          <span className="text-swiss-secondary block">Giữ đơn</span>
                          <span
                            className={`font-mono font-medium ${
                              ing.reserved > 0 ? 'text-amber-700 dark:text-amber-300' : 'text-swiss-dark'
                            }`}
                          >
                            {ing.reserved.toLocaleString('vi-VN')} {ing.unit}
                          </span>
                        </div>
                        <div>
                          <span className="text-swiss-secondary block">Ngưỡng min</span>
                          <span className="font-mono font-medium text-swiss-dark">
                            {ing.lowStockThreshold.toLocaleString('vi-VN')} {ing.unit}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="text-swiss-secondary block">Trị giá tồn</span>
                          <span className="font-mono font-semibold text-swiss-dark">
                            {totalVal.toLocaleString('vi-VN')} ₫
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-xs text-swiss-secondary pt-2 border-t border-swiss-border tabular-nums">
                        <span>Đơn giá vốn</span>
                        <span className="font-mono font-medium text-swiss-dark">
                          {(ing.costPerUnit ?? 0).toLocaleString('vi-VN')} ₫ / {ing.unit}
                        </span>
                      </div>
                    </div>

                    {/* 1-Click Quick Stocktake & Edit Actions */}
                    <div className="pt-3 border-t border-swiss-border flex items-center justify-between gap-2">
                      <div className="inline-flex items-center rounded-xl border border-swiss-border bg-swiss-canvas dark:bg-[#262421] overflow-hidden">
                        <button
                          type="button"
                          onClick={() => handleOpenStockAdjustment(ing, -quickStep)}
                          className="px-2.5 py-2 text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand dark:hover:bg-[#2E2B27] transition-colors duration-150"
                          title={`Giảm nhanh ${quickStep.toLocaleString('vi-VN')} ${ing.unit}`}
                          aria-label={`Giảm nhanh ${quickStep} ${ing.unit} cho ${ing.name}`}
                        >
                          <Minus className="w-4 h-4" strokeWidth={1.5} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenStockAdjustment(ing)}
                          className="px-3 py-2 border-x border-swiss-border text-xs font-medium text-swiss-dark hover:bg-swiss-sand dark:hover:bg-[#2E2B27] flex items-center gap-1.5 transition-colors duration-150"
                        >
                          <Scale className="w-4 h-4 text-swiss-pine dark:text-emerald-400" strokeWidth={1.5} />
                          <span>Kiểm kê</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenStockAdjustment(ing, quickStep)}
                          className="px-2.5 py-2 text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand dark:hover:bg-[#2E2B27] transition-colors duration-150"
                          title={`Nhập nhanh +${quickStep.toLocaleString('vi-VN')} ${ing.unit}`}
                          aria-label={`Nhập nhanh +${quickStep} ${ing.unit} cho ${ing.name}`}
                        >
                          <Plus className="w-4 h-4" strokeWidth={1.5} />
                        </button>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleOpenEditIngredient(ing)}
                          className="p-2 rounded-lg text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand dark:hover:bg-[#2E2B27] transition-colors duration-150"
                          title="Chỉnh sửa thông tin"
                        >
                          <Edit className="w-4 h-4" strokeWidth={1.5} />
                        </button>

                        <button
                          type="button"
                          onClick={() => setDeletingIngredient(ing)}
                          className={`p-2 rounded-lg transition-colors duration-150 ${
                            ing.active
                              ? 'text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                              : 'text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                          }`}
                          title={ing.active ? 'Ngừng sử dụng nguyên liệu' : 'Kích hoạt lại'}
                        >
                          {ing.active ? (
                            <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                          ) : (
                            <Power className="w-4 h-4" strokeWidth={1.5} />
                          )}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* DATA VIEW: TABLE */}
          {sortedIngredients.length > 0 && viewMode === 'table' && (
            <div className="bg-white dark:bg-[#1C1A18] rounded-2xl border border-swiss-border overflow-hidden">
              <div className="overflow-x-auto focus:outline-none" tabIndex={0}>
                <table className="w-full text-left text-xs border-collapse">
                  <caption className="sr-only">
                    Bảng danh mục nguyên liệu tồn kho, lượng giữ đơn, khả dụng và trị giá
                  </caption>
                  <thead>
                    <tr className="border-b border-swiss-border text-swiss-secondary text-xs font-medium bg-swiss-canvas/70 dark:bg-[#262421]">
                      <th scope="col" className="py-3 px-4 font-medium">Nguyên liệu & nhà cung cấp</th>
                      <th scope="col" className="py-3 px-4 font-medium min-w-[280px]">Mức tồn kho & ngưỡng</th>
                      <th scope="col" className="py-3 px-4 font-medium text-right">Đơn giá vốn</th>
                      <th scope="col" className="py-3 px-4 font-medium text-right">Trị giá tồn</th>
                      <th scope="col" className="py-3 px-4 font-medium">Trạng thái</th>
                      <th scope="col" className="py-3 px-4 font-medium text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-swiss-border">
                    {sortedIngredients.map(ing => {
                      const available = ing.inStock - ing.reserved;
                      const totalVal = Math.round(ing.inStock * (ing.costPerUnit ?? 0));
                      const safeMax = Math.max(ing.inStock, ing.lowStockThreshold * 3, 1);
                      const thresholdPct =
                        ing.lowStockThreshold > 0
                          ? Math.min(95, Math.max(4, (ing.lowStockThreshold / safeMax) * 100))
                          : 0;
                      const meterTone: 'normal' | 'warn' | 'danger' =
                        ing.inStock <= 0 ? 'danger' : ing.inStock <= ing.lowStockThreshold ? 'warn' : 'normal';
                      const quickStep = getQuickStockStep(ing);

                      return (
                        <tr
                          key={ing.id}
                          className={`transition-colors duration-150 hover:bg-swiss-canvas/50 dark:hover:bg-[#262421]/60 ${
                            !ing.active ? 'opacity-60' : ''
                          }`}
                        >
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-sm text-swiss-dark">{ing.name}</span>
                              <span className="px-2 py-0.5 rounded-md bg-swiss-sand dark:bg-[#262421] text-xs font-mono text-swiss-secondary">
                                {ing.unit}
                              </span>
                            </div>
                            <div className="text-xs text-swiss-secondary flex items-center gap-2 mt-1">
                              <Truck className="w-4 h-4 shrink-0 text-swiss-secondary" strokeWidth={1.5} />
                              <span>{ing.supplierName}</span>
                            </div>
                          </td>

                          <td className="py-3 px-4">
                            <div className="space-y-2 max-w-sm">
                              <LucianUsageMeter
                                label={`Khả dụng ${available.toLocaleString('vi-VN')} ${ing.unit}`}
                                current={ing.inStock}
                                max={safeMax}
                                unit={ing.unit}
                                forceTone={meterTone}
                                warningText="Chạm ngưỡng tồn tối thiểu"
                                thresholdPct={thresholdPct}
                              />
                              <div className="flex items-center gap-2 text-xs text-swiss-secondary font-mono tabular-nums px-1">
                                <span>Min {ing.lowStockThreshold.toLocaleString('vi-VN')} {ing.unit}</span>
                                <span>·</span>
                                <span className={ing.reserved > 0 ? 'text-amber-700 dark:text-amber-300 font-medium' : ''}>
                                  Giữ {ing.reserved.toLocaleString('vi-VN')}
                                </span>
                              </div>
                            </div>
                          </td>

                          <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                            <span className="text-swiss-dark font-medium">
                              {(ing.costPerUnit ?? 0).toLocaleString('vi-VN')} ₫
                            </span>
                            <span className="text-xs text-swiss-secondary block">/ {ing.unit}</span>
                          </td>

                          <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap font-semibold text-swiss-dark">
                            {totalVal.toLocaleString('vi-VN')} ₫
                          </td>

                          <td className="py-3 px-4">
                            <IngredientStatusBadge
                              active={ing.active}
                              inStock={ing.inStock}
                              lowStockThreshold={ing.lowStockThreshold}
                            />
                          </td>

                          <td className="py-3 px-4">
                            <div className="flex items-center justify-end gap-2">
                              <div className="inline-flex items-center rounded-lg border border-swiss-border bg-swiss-canvas dark:bg-[#262421] overflow-hidden">
                                <button
                                  type="button"
                                  onClick={() => handleOpenStockAdjustment(ing, -quickStep)}
                                  className="p-2 text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand dark:hover:bg-[#2E2B27] transition-colors duration-150"
                                  title={`Giảm nhanh ${quickStep} ${ing.unit}`}
                                >
                                  <Minus className="w-4 h-4" strokeWidth={1.5} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenStockAdjustment(ing)}
                                  className="px-3 py-2 border-x border-swiss-border text-xs font-medium text-swiss-dark hover:bg-swiss-sand dark:hover:bg-[#2E2B27] inline-flex items-center gap-1.5 transition-colors duration-150"
                                >
                                  <Scale className="w-4 h-4 text-swiss-pine dark:text-emerald-400" strokeWidth={1.5} />
                                  <span>Kiểm kê</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenStockAdjustment(ing, quickStep)}
                                  className="p-2 text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand dark:hover:bg-[#2E2B27] transition-colors duration-150"
                                  title={`Nhập nhanh +${quickStep} ${ing.unit}`}
                                >
                                  <Plus className="w-4 h-4" strokeWidth={1.5} />
                                </button>
                              </div>

                              <button
                                type="button"
                                onClick={() => handleOpenEditIngredient(ing)}
                                className="p-2 rounded-lg text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand dark:hover:bg-[#2E2B27] transition-colors duration-150"
                                title="Chỉnh sửa thông tin"
                              >
                                <Edit className="w-4 h-4" strokeWidth={1.5} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingIngredient(ing)}
                                className={`p-2 rounded-lg transition-colors duration-150 ${
                                  ing.active
                                    ? 'text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                                    : 'text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                                }`}
                                title={ing.active ? 'Tạm ngưng nguyên liệu' : 'Kích hoạt lại'}
                              >
                                {ing.active ? (
                                  <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                                ) : (
                                  <Power className="w-4 h-4" strokeWidth={1.5} />
                                )}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {sortedIngredients.length === 0 && (
            <div className="p-12 text-center bg-white dark:bg-[#1C1A18] rounded-2xl border border-swiss-border space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-swiss-canvas dark:bg-[#262421] border border-swiss-border flex items-center justify-center mx-auto text-swiss-secondary">
                <Package className="w-5 h-5" strokeWidth={1.5} />
              </div>
              <p className="text-sm text-swiss-secondary">
                Không tìm thấy nguyên liệu nào khớp với điều kiện tìm kiếm
              </p>
              <div className="flex items-center justify-center gap-2">
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetIngredientFilters}
                    className={secondaryBtnClass}
                  >
                    Đặt lại bộ lọc
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleOpenAddIngredient}
                  className={primaryBtnClass}
                >
                  <Plus className="w-4 h-4" strokeWidth={1.5} />
                  <span>Nguyên liệu mới</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ======================================================== */}
      {/* SUBTAB 2: STOCK ADJUSTMENTS & COUNT HISTORY              */}
      {/* ======================================================== */}
      {activeSubTab === 'adjustments' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-[#1C1A18] p-5 sm:p-6 rounded-2xl border border-swiss-border space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-swiss-border">
              <div>
                <h2 className="font-brand text-xl text-swiss-dark font-normal">
                  Nhật ký cân kho & điều chỉnh tồn
                </h2>
                <p className="text-xs text-swiss-secondary mt-0.5">
                  Ghi nhận đầy đủ biến động kiểm kê, chênh lệch thực tế so với sổ cái và lý do sai biệt
                </p>
              </div>

              <button
                type="button"
                onClick={() => handleOpenStockAdjustment()}
                className={primaryBtnClass + ' shrink-0'}
              >
                <Plus className="w-4 h-4" strokeWidth={1.5} />
                <span>Lập phiếu cân kho</span>
              </button>
            </div>

            {/* Summary Strip */}
            <div className="grid grid-cols-3 gap-3 tabular-nums">
              <div className="p-3 rounded-xl bg-swiss-canvas dark:bg-[#262421] border border-swiss-border">
                <span className="text-xs text-swiss-secondary block">Tổng phiếu</span>
                <span className="font-mono text-lg font-medium text-swiss-dark">
                  {enrichedAdjustments.length}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-swiss-canvas dark:bg-[#262421] border border-swiss-border">
                <span className="text-xs text-swiss-secondary block">Phiếu dư kho</span>
                <span className="font-mono text-lg font-medium text-emerald-700 dark:text-emerald-300">
                  {enrichedAdjustments.filter(a => a.variance > 0).length}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-swiss-canvas dark:bg-[#262421] border border-swiss-border">
                <span className="text-xs text-swiss-secondary block">Phiếu hao hụt</span>
                <span className="font-mono text-lg font-medium text-rose-700 dark:text-rose-300">
                  {enrichedAdjustments.filter(a => a.variance < 0).length}
                </span>
              </div>
            </div>

            {/* Search & Filter Bar */}
            <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
              <div className="relative flex-1">
                <Search
                  className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-swiss-secondary pointer-events-none"
                  strokeWidth={1.5}
                />
                <input
                  type="text"
                  placeholder="Tìm mã phiếu, tên nguyên liệu hoặc lý do"
                  value={adjustmentSearchQuery}
                  onChange={e => setAdjustmentSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 bg-swiss-canvas dark:bg-[#262421] rounded-xl text-sm text-swiss-dark border border-swiss-border focus:outline-none focus:border-swiss-dark"
                />
              </div>

              <div className="flex p-1 bg-swiss-canvas dark:bg-[#262421] rounded-xl border border-swiss-border text-xs">
                {[
                  { key: 'ALL', label: `Tất cả (${enrichedAdjustments.length})` },
                  { key: 'POSITIVE', label: 'Dư / Nhập' },
                  { key: 'NEGATIVE', label: 'Hao hụt / Xuất' },
                  { key: 'EXACT', label: 'Khớp 100%' },
                ].map(tab => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setAdjustmentTypeFilter(tab.key as typeof adjustmentTypeFilter)}
                    className={`px-3 py-1 rounded-lg transition-colors duration-150 font-medium tabular-nums ${
                      adjustmentTypeFilter === tab.key
                        ? 'bg-white dark:bg-[#2E2B27] text-swiss-dark'
                        : 'text-swiss-secondary hover:text-swiss-dark'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Adjustments Table */}
            <div className="overflow-x-auto focus:outline-none" tabIndex={0}>
              <table className="w-full text-left text-xs border-collapse">
                <caption className="sr-only">Lịch sử phiếu kiểm kê và cân kho nguyên liệu</caption>
                <thead>
                  <tr className="border-b border-swiss-border text-swiss-secondary text-xs font-medium bg-swiss-canvas/70 dark:bg-[#262421]">
                    <th scope="col" className="py-3 px-3 font-medium">Mã phiếu & thời gian</th>
                    <th scope="col" className="py-3 px-3 font-medium">Nguyên liệu</th>
                    <th scope="col" className="py-3 px-3 font-medium text-right">Tồn sổ sách</th>
                    <th scope="col" className="py-3 px-3 font-medium text-right">Tồn thực đếm</th>
                    <th scope="col" className="py-3 px-3 font-medium text-right">Chênh lệch</th>
                    <th scope="col" className="py-3 px-3 font-medium text-right">Trị giá lệch</th>
                    <th scope="col" className="py-3 px-3 font-medium">Lý do điều chỉnh</th>
                    <th scope="col" className="py-3 px-3 font-medium">Người lập</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-swiss-border">
                  {filteredAdjustments.map(record => {
                    const isDiff = record.variance !== 0;
                    const isPositive = record.variance > 0;
                    const varianceCost = Math.round(record.variance * record.costPerUnit);

                    return (
                      <tr key={record.id} className="hover:bg-swiss-canvas/50 dark:hover:bg-[#262421]/60 transition-colors duration-150">
                        <td className="py-3 px-3 tabular-nums">
                          <span className="font-mono font-medium text-swiss-dark block">{record.reference}</span>
                          <span className="text-xs text-swiss-secondary">
                            {new Date(record.adjustedAt).toLocaleString('vi-VN')}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <span className="font-medium text-swiss-dark">{record.ingredientName}</span>
                          <span className="text-xs text-swiss-secondary block font-mono">
                            {record.ingredientId}{record.movementType ? ` · ${record.movementType}` : ''}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-swiss-secondary tabular-nums">
                          {record.bookStock !== null ? `${record.bookStock.toLocaleString('vi-VN')} ${record.unit}` : '—'}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-medium text-swiss-dark tabular-nums">
                          {record.countedStock !== null ? `${record.countedStock.toLocaleString('vi-VN')} ${record.unit}` : '—'}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums">
                          {isDiff ? (
                            <span
                              className={`px-2 py-0.5 rounded-lg text-xs font-medium ${
                                isPositive
                                  ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : 'bg-rose-50 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                              }`}
                            >
                              {isPositive ? '+' : ''}
                              {record.variance.toLocaleString('vi-VN')} {record.unit}
                            </span>
                          ) : (
                            <span className="text-emerald-700 dark:text-emerald-300 font-medium">Khớp 100%</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums">
                          {isDiff && varianceCost !== 0 ? (
                            <span
                              className={`px-2 py-0.5 rounded-lg text-xs font-medium border ${
                                isPositive
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-700/50'
                                  : 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-700/50'
                              }`}
                            >
                              {isPositive ? '+' : ''}
                              {varianceCost.toLocaleString('vi-VN')} ₫
                            </span>
                          ) : (
                            <span className="text-swiss-secondary text-xs">0 ₫</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-swiss-secondary max-w-xs truncate">
                          {record.reason}
                        </td>
                        <td className="py-3 px-3 text-swiss-dark font-medium">
                          {record.adjustedBy}
                        </td>
                      </tr>
                    );
                  })}
                  {filteredAdjustments.length === 0 && (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-swiss-secondary text-xs">
                        Chưa có phiếu kiểm kê hoặc biến động kho nào khớp bộ lọc
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* SUBTAB 3: SUPPLIERS DIRECTORY                            */}
      {/* ======================================================== */}
      {activeSubTab === 'suppliers' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#1C1A18] p-4 rounded-2xl border border-swiss-border">
            <div>
              <h2 className="font-brand text-xl text-swiss-dark font-normal">
                Danh bạ đối tác & nhà cung cấp
              </h2>
              <p className="text-xs text-swiss-secondary mt-0.5">
                Quản lý thông tin nhà vườn, nông trại đặc sản và đơn vị cung ứng hữu cơ
              </p>
            </div>

            <button
              type="button"
              onClick={handleOpenAddSupplier}
              className={primaryBtnClass + ' shrink-0'}
            >
              <Plus className="w-4 h-4" strokeWidth={1.5} />
              <span>Thêm nhà cung cấp</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {suppliers.map(sup => {
              const suppliedItems = ingredients.filter(i => i.supplierId === sup.id);
              const totalSuppliedValue = suppliedItems.reduce(
                (acc, curr) => acc + curr.inStock * (curr.costPerUnit || 0),
                0
              );

              return (
                <div
                  key={sup.id}
                  className={`p-5 bg-white dark:bg-[#1C1A18] rounded-2xl border transition-colors duration-150 flex flex-col justify-between space-y-4 ${
                    sup.active ? 'border-swiss-border' : 'border-swiss-border/60 opacity-65'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex justify-between items-start gap-2">
                      <div className="min-w-0">
                        <h3 className="text-base text-swiss-dark font-medium leading-snug">{sup.name}</h3>
                        <span className="text-xs text-swiss-secondary font-mono">{sup.id}</span>
                      </div>
                      <span
                        className={`text-xs px-2.5 py-1 rounded-lg font-medium border whitespace-nowrap ${
                          sup.active
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-700/50'
                            : 'bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700'
                        }`}
                      >
                        {sup.active ? 'Đang hợp tác' : 'Tạm ngưng'}
                      </span>
                    </div>

                    <div className="space-y-2 text-xs text-swiss-secondary">
                      <div className="flex items-center gap-2">
                        <User className="w-4 h-4 text-swiss-secondary shrink-0" strokeWidth={1.5} />
                        <span className="font-medium text-swiss-dark">{sup.contactPerson}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Phone className="w-4 h-4 text-swiss-secondary shrink-0" strokeWidth={1.5} />
                        <span className="font-mono text-swiss-dark tabular-nums">{sup.phone}</span>
                      </div>
                      {sup.note && (
                        <p className="text-xs text-swiss-secondary pt-2 border-t border-swiss-border leading-relaxed">
                          {sup.note}
                        </p>
                      )}
                    </div>

                    <div className="pt-2">
                      <div className="flex justify-between items-center mb-2">
                        <span className="text-xs text-swiss-secondary tabular-nums">
                          Mặt hàng cung ứng ({suppliedItems.length})
                        </span>
                        {totalSuppliedValue > 0 && (
                          <span className="text-xs text-swiss-pine dark:text-emerald-300 font-mono font-medium tabular-nums">
                            {totalSuppliedValue.toLocaleString('vi-VN')} ₫
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {suppliedItems.map(item => (
                          <span
                            key={item.id}
                            className="px-2.5 py-1 rounded-lg bg-swiss-canvas dark:bg-[#262421] text-xs text-swiss-dark border border-swiss-border"
                          >
                            {item.name}
                          </span>
                        ))}
                        {suppliedItems.length === 0 && (
                          <span className="text-xs text-swiss-secondary">Chưa gắn nguyên liệu</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-swiss-border flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => handleToggleSupplierActive(sup)}
                      className={`text-xs px-3 py-1.5 rounded-lg border transition-colors duration-150 font-medium ${
                        sup.active
                          ? 'border-swiss-border text-swiss-secondary hover:text-rose-700 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                          : 'border-emerald-200 dark:border-emerald-700/50 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
                      }`}
                    >
                      {sup.active ? 'Tạm ngưng' : 'Kích hoạt lại'}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenEditSupplier(sup)}
                      className="px-3 py-1.5 rounded-lg bg-swiss-canvas dark:bg-[#262421] hover:bg-swiss-sand text-swiss-dark border border-swiss-border text-xs font-medium flex items-center gap-1.5 transition-colors duration-150"
                    >
                      <Edit className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                      <span>Sửa</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* SUBTAB 4: BOM RECIPES MANAGEMENT                         */}
      {/* ======================================================== */}
      {activeSubTab === 'bom' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-[#1C1A18] p-4 rounded-2xl border border-swiss-border">
            <div>
              <h2 className="font-brand text-xl text-swiss-dark font-normal">
                Định mức công thức pha chế (BOM)
              </h2>
              <p className="text-xs text-swiss-secondary mt-0.5">
                Liên kết biến thể đồ uống với định lượng nguyên liệu nền, tự động tính giá vốn và sức phục vụ
              </p>
            </div>

            <button
              type="button"
              onClick={handleOpenCreateRecipe}
              className={primaryBtnClass + ' shrink-0'}
            >
              <Plus className="w-4 h-4" strokeWidth={1.5} />
              <span>Ban hành BOM mới</span>
            </button>
          </div>

          {/* Search & Status Filters */}
          <div className="bg-white dark:bg-[#1C1A18] p-4 rounded-2xl border border-swiss-border flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-swiss-secondary pointer-events-none"
                strokeWidth={1.5}
              />
              <input
                type="text"
                placeholder="Tìm tên đồ uống, mã biến thể hoặc nguyên liệu định mức"
                value={recipeSearchQuery}
                onChange={e => setRecipeSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-swiss-canvas dark:bg-[#262421] rounded-xl text-sm text-swiss-dark border border-swiss-border focus:outline-none focus:border-swiss-dark"
              />
            </div>

            <div className="flex items-center gap-2">
              <div className="flex p-1 bg-swiss-canvas dark:bg-[#262421] rounded-xl border border-swiss-border text-xs">
                <button
                  type="button"
                  onClick={() => setRecipeStatusFilter('ALL')}
                  className={`px-3 py-1 rounded-lg transition-colors duration-150 font-medium tabular-nums ${
                    recipeStatusFilter === 'ALL'
                      ? 'bg-white dark:bg-[#2E2B27] text-swiss-dark'
                      : 'text-swiss-secondary hover:text-swiss-dark'
                  }`}
                >
                  Tất cả ({recipes.length})
                </button>
                <button
                  type="button"
                  onClick={() => setRecipeStatusFilter('ACTIVE')}
                  className={`px-3 py-1 rounded-lg transition-colors duration-150 font-medium tabular-nums ${
                    recipeStatusFilter === 'ACTIVE'
                      ? 'bg-white dark:bg-[#2E2B27] text-emerald-800 dark:text-emerald-300'
                      : 'text-swiss-secondary hover:text-swiss-dark'
                  }`}
                >
                  Đang áp dụng ({recipes.filter(r => r.state === 'ACTIVE').length})
                </button>
                <button
                  type="button"
                  onClick={() => setRecipeStatusFilter('ARCHIVED')}
                  className={`px-3 py-1 rounded-lg transition-colors duration-150 font-medium tabular-nums ${
                    recipeStatusFilter === 'ARCHIVED'
                      ? 'bg-white dark:bg-[#2E2B27] text-swiss-dark'
                      : 'text-swiss-secondary hover:text-swiss-dark'
                  }`}
                >
                  Lưu trữ ({recipes.filter(r => r.state === 'ARCHIVED').length})
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredRecipes.map(recipe => {
              const itemCosts = recipe.baseIngredients.map(b => {
                const ing = ingredients.find(i => i.id === b.ingredientId);
                return Math.round((Number(b.quantity) || 0) * (ing?.costPerUnit || 0));
              });
              const totalBaseCost = itemCosts.reduce((s, c) => s + c, 0);

              return (
                <article
                  key={recipe.recipeId}
                  className={`p-5 bg-white dark:bg-[#1C1A18] rounded-2xl border space-y-4 transition-colors duration-150 ${
                    recipe.state === 'ARCHIVED'
                      ? 'border-swiss-border/60 opacity-70'
                      : 'border-swiss-border hover:border-swiss-dark/30'
                  }`}
                >
                  <div className="flex justify-between items-start gap-3">
                    <div className="min-w-0">
                      <span className="text-xs font-mono text-swiss-secondary block">
                        #{recipe.variantId}
                      </span>
                      <h3 className="font-brand text-xl text-swiss-dark font-normal leading-snug">
                        {recipe.productName}
                      </h3>
                      <p className="text-xs text-swiss-secondary font-medium mt-0.5">{recipe.variantName}</p>
                    </div>

                    <div className="text-right space-y-1 shrink-0">
                      <div className="flex items-center justify-end gap-2">
                        <span
                          className={`px-2.5 py-1 rounded-lg text-xs font-medium border tabular-nums ${
                            recipe.state === 'ACTIVE'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-700/50'
                              : recipe.state === 'SCHEDULED'
                              ? 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-700/50'
                              : 'bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700'
                          }`}
                        >
                          v{recipe.version} ·{' '}
                          {recipe.state === 'ACTIVE'
                            ? 'Đang áp dụng'
                            : recipe.state === 'SCHEDULED'
                              ? 'Đã lên lịch'
                              : 'Lưu trữ'}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleOpenEditRecipe(recipe, 'update')}
                          className="p-2 rounded-lg text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-sand dark:hover:bg-[#2E2B27] transition-colors duration-150"
                          title="Chỉnh sửa nhanh công thức"
                        >
                          <Edit className="w-4 h-4" strokeWidth={1.5} />
                        </button>
                      </div>
                      <span className="text-xs text-swiss-secondary block tabular-nums">
                        Hiệu lực {new Date(recipe.effectiveAt).toLocaleDateString('vi-VN')}
                      </span>
                    </div>
                  </div>

                  {/* Base Ingredients + Visual Cost Share Bar */}
                  <div className="space-y-3 p-4 bg-swiss-canvas/70 dark:bg-[#262421] rounded-xl border border-swiss-border">
                    <div className="flex items-center justify-between text-xs text-swiss-secondary">
                      <span className="font-medium tabular-nums">
                        Định mức cơ sở ({recipe.baseIngredients.length} thành phần)
                      </span>
                      {totalBaseCost > 0 && <span>Tỷ trọng giá vốn</span>}
                    </div>

                    {totalBaseCost > 0 && (
                      <div className="h-2 w-full rounded-full overflow-hidden flex gap-1 bg-swiss-sand dark:bg-[#1C1A18]">
                        {recipe.baseIngredients.map((_, idx) => {
                          const pct = Math.max(4, Math.round((itemCosts[idx] / totalBaseCost) * 100));
                          const pal = VALUATION_PALETTE[idx % VALUATION_PALETTE.length];
                          return <div key={idx} className={`h-full ${pal.bar}`} style={{ width: `${pct}%` }} />;
                        })}
                      </div>
                    )}

                    <div className="space-y-2 pt-1">
                      {recipe.baseIngredients.map((b, idx) => {
                        const itemCost = itemCosts[idx];
                        const pal = VALUATION_PALETTE[idx % VALUATION_PALETTE.length];
                        return (
                          <div key={idx} className="flex justify-between items-center text-xs gap-2">
                            <span className="text-swiss-dark flex items-center gap-2 min-w-0">
                              <span className={`w-2 h-2 rounded-full shrink-0 ${pal.dot}`} />
                              <span className="truncate">{b.ingredientName}</span>
                            </span>
                            <div className="flex items-center gap-2 shrink-0 tabular-nums">
                              <span className="px-2.5 py-0.5 rounded-lg bg-white dark:bg-[#1C1A18] border border-swiss-border font-mono font-medium text-swiss-dark">
                                {b.quantity} {b.unit}
                              </span>
                              {itemCost > 0 && (
                                <span className="text-xs text-swiss-secondary font-mono w-16 text-right">
                                  {itemCost.toLocaleString('vi-VN')} ₫
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Modifier Deltas */}
                  {recipe.modifierDeltas.length > 0 && (
                    <div className="space-y-1.5 p-3 bg-amber-50/70 dark:bg-amber-950/30 rounded-xl text-xs border border-amber-200 dark:border-amber-700/40">
                      <span className="text-xs font-medium text-amber-800 dark:text-amber-300 block">
                        Tùy chỉnh theo topping
                      </span>
                      {recipe.modifierDeltas.map((mod, mIdx) => (
                        <div key={mIdx} className="text-xs text-amber-900 dark:text-amber-200 flex justify-between gap-2">
                          <span>{mod.optionName}</span>
                          <span className="font-mono text-right tabular-nums">
                            {mod.ingredients
                              .map(i => `${i.quantity > 0 ? '+' : ''}${i.quantity} ${i.unit} ${i.ingredientName}`)
                              .join(', ')}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Estimated Unit Cost & Actions */}
                  <div className="pt-3 border-t border-swiss-border flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className="text-xs text-swiss-secondary block">
                        Giá vốn ước tính / ly
                      </span>
                      <div className="flex items-center gap-2 flex-wrap mt-0.5">
                        <span className="font-brand text-xl text-swiss-dark font-medium price tabular-nums">
                          {recipe.estimatedUnitCost.toLocaleString('vi-VN')} ₫
                        </span>
                        <span
                          className={`text-xs px-2.5 py-0.5 rounded-lg font-medium border tabular-nums ${
                            recipe.hasInactiveIngredient || recipe.maxProducibleCups === 0
                              ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-700/50'
                              : recipe.maxProducibleCups <= 15
                              ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-700/50'
                              : 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-700/50'
                          }`}
                        >
                          {recipe.hasInactiveIngredient
                            ? 'Có nguyên liệu tạm ngưng'
                            : `Pha tối đa ~${recipe.maxProducibleCups.toLocaleString('vi-VN')} ly`}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          recipe.state === 'ARCHIVED'
                            ? handleRestoreRecipe(recipe.recipeId)
                            : handleArchiveRecipe(recipe.recipeId)
                        }
                        className="p-2 rounded-xl bg-swiss-canvas dark:bg-[#262421] hover:bg-swiss-sand text-swiss-secondary hover:text-swiss-dark border border-swiss-border transition-colors duration-150"
                        title={recipe.state === 'ARCHIVED' ? 'Kích hoạt lại công thức' : 'Lưu trữ công thức'}
                      >
                        <Power className="w-4 h-4" strokeWidth={1.5} />
                      </button>

                      <button
                        type="button"
                        onClick={() => setViewingRecipe(recipe)}
                        className="px-3 py-2 rounded-xl bg-swiss-canvas dark:bg-[#262421] hover:bg-swiss-sand text-swiss-dark border border-swiss-border text-xs font-medium flex items-center gap-1.5 transition-colors duration-150"
                      >
                        <Eye className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                        <span>Xem</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenEditRecipe(recipe, 'new_version')}
                        className="px-3 py-2 rounded-xl bg-swiss-canvas dark:bg-[#262421] hover:bg-swiss-sand text-swiss-dark border border-swiss-border text-xs font-medium flex items-center gap-1.5 transition-colors duration-150 tabular-nums"
                      >
                        <Plus className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                        <span>Bản v{recipe.version + 1}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenEditRecipe(recipe, 'update')}
                        className={primaryBtnClass}
                      >
                        <Edit className="w-4 h-4" strokeWidth={1.5} />
                        <span>Điều chỉnh</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {filteredRecipes.length === 0 && (
            <div className="p-12 text-center bg-white dark:bg-[#1C1A18] rounded-2xl border border-swiss-border space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-swiss-canvas dark:bg-[#262421] border border-swiss-border flex items-center justify-center mx-auto text-swiss-secondary">
                <BookOpen className="w-5 h-5" strokeWidth={1.5} />
              </div>
              <p className="text-sm text-swiss-secondary">
                Không tìm thấy công thức định mức nào khớp với điều kiện tìm kiếm
              </p>
              <button
                type="button"
                onClick={() => {
                  setRecipeSearchQuery('');
                  setRecipeStatusFilter('ALL');
                }}
                className={primaryBtnClass + ' mx-auto'}
              >
                Xóa bộ lọc
              </button>
            </div>
          )}
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 1: ADD / EDIT INGREDIENT (I01, I02)                */}
      {/* ======================================================== */}
      {(isAddIngredientOpen || editingIngredient) && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
            <div className={`${modalCardClass} max-w-lg max-h-[90vh] overflow-y-auto`}>
              <div className="flex justify-between items-center pb-3 border-b border-swiss-border">
                <h3 className="font-brand text-xl text-swiss-dark font-normal">
                  {editingIngredient ? 'Chỉnh sửa nguyên liệu' : 'Thêm nguyên liệu mới'}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setIsAddIngredientOpen(false);
                    setEditingIngredient(null);
                  }}
                  aria-label="Đóng cửa sổ"
                  className="p-2 rounded-lg hover:bg-swiss-canvas dark:hover:bg-[#262421] text-swiss-secondary hover:text-swiss-dark transition-colors duration-150"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>

              <form onSubmit={handleSaveIngredient} className="space-y-4">
                <div>
                  <label className={labelClass}>
                    Tên nguyên liệu <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ví dụ: Cốt trà Shan Tuyết cổ thụ"
                    value={ingName}
                    onChange={e => setIngName(e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-medium text-swiss-dark">Đơn vị tính</label>
                      {normalizeUnitFamily(ingUnit).factorToBase > 1 && (
                        <button
                          type="button"
                          onClick={() => handleUnitChange(normalizeUnitFamily(ingUnit).baseUnit)}
                          className="text-xs font-medium text-swiss-pine hover:underline"
                        >
                          Quy về {normalizeUnitFamily(ingUnit).baseUnit}
                        </button>
                      )}
                    </div>
                    <select
                      value={ingUnit}
                      onChange={e => handleUnitChange(e.target.value)}
                      className={inputClass}
                    >
                      {UNIT_OPTIONS.map(u => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className={labelClass}>Ngưỡng cảnh báo tối thiểu</label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      required
                      value={ingThreshold}
                      onChange={e => setIngThreshold(parseFloat(e.target.value) || 0)}
                      className={`${inputClass} font-mono tabular-nums`}
                    />
                  </div>
                </div>

                {/* Package Calculator */}
                <div className="p-4 bg-swiss-canvas dark:bg-[#262421] border border-swiss-border rounded-2xl space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-swiss-dark font-medium text-xs">
                      <Calculator className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                      <span>Quy cách nhập hàng & tự tính giá vốn</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setUsePackageCalc(!usePackageCalc)}
                      className="text-xs font-medium text-swiss-pine hover:text-swiss-dark underline transition-colors duration-150"
                    >
                      {usePackageCalc ? 'Nhập đơn giá trực tiếp' : 'Dùng trợ lý quy đổi'}
                    </button>
                  </div>

                  {usePackageCalc ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs text-swiss-secondary mb-1">
                            Giá mua 1 kiện / gói (₫)
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="1000"
                            placeholder="175000"
                            value={packagePrice}
                            onChange={e =>
                              handlePackageCalcChange(
                                e.target.value === '' ? '' : parseFloat(e.target.value) || 0,
                                packageSize,
                                packageInitialCount
                              )
                            }
                            className="w-full px-3 py-2 bg-white dark:bg-[#1C1A18] border border-swiss-border rounded-xl text-xs font-mono tabular-nums text-swiss-dark focus:outline-none focus:border-swiss-dark"
                          />
                        </div>

                        <div>
                          <label className="block text-xs text-swiss-secondary mb-1">
                            Định lượng 1 kiện / gói
                          </label>
                          <div className="flex gap-2">
                            <input
                              type="number"
                              min="0.001"
                              step="any"
                              placeholder="1"
                              value={packageSize}
                              onChange={e =>
                                handlePackageCalcChange(
                                  packagePrice,
                                  e.target.value === '' ? '' : parseFloat(e.target.value) || 0,
                                  packageInitialCount,
                                  packageUnit
                                )
                              }
                              className="flex-1 min-w-0 px-3 py-2 bg-white dark:bg-[#1C1A18] border border-swiss-border rounded-xl text-xs font-mono tabular-nums text-swiss-dark focus:outline-none focus:border-swiss-dark"
                            />
                            {getPackageUnitOptions(ingUnit).length > 1 ? (
                              <select
                                value={packageUnit}
                                onChange={e =>
                                  handlePackageCalcChange(packagePrice, packageSize, packageInitialCount, e.target.value)
                                }
                                className="px-2 py-2 bg-white dark:bg-[#1C1A18] border border-swiss-border rounded-xl text-xs font-medium text-swiss-dark focus:outline-none focus:border-swiss-dark"
                              >
                                {getPackageUnitOptions(ingUnit).map(u => (
                                  <option key={u} value={u}>
                                    {u}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span className="px-3 py-2 bg-white dark:bg-[#1C1A18] border border-swiss-border rounded-xl text-xs text-swiss-secondary flex items-center">
                                {ingUnit}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {!editingIngredient && (
                        <div>
                          <label className="block text-xs text-swiss-secondary mb-1">
                            Số kiện / gói nhập ban đầu
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            placeholder="10"
                            value={packageInitialCount}
                            onChange={e =>
                              handlePackageCalcChange(
                                packagePrice,
                                packageSize,
                                e.target.value === '' ? '' : parseFloat(e.target.value) || 0
                              )
                            }
                            className="w-full px-3 py-2 bg-white dark:bg-[#1C1A18] border border-swiss-border rounded-xl text-xs font-mono tabular-nums text-swiss-dark focus:outline-none focus:border-swiss-dark"
                          />
                        </div>
                      )}

                      {typeof packagePrice === 'number' && typeof packageSize === 'number' && packagePrice > 0 && packageSize > 0 && (() => {
                        const factor = getPackageToIngFactor(packageUnit, ingUnit);
                        const sizeInBase = packageSize * factor;
                        const unitCost = Math.round((packagePrice / sizeInBase) * 100) / 100;
                        return (
                          <div className="p-3 bg-emerald-50/90 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-700/40 rounded-xl text-xs text-emerald-900 dark:text-emerald-200 space-y-1 tabular-nums">
                            <div className="flex items-center justify-between font-mono gap-2">
                              <span>Đơn giá quy đổi</span>
                              <span className="font-medium text-right">
                                {packagePrice.toLocaleString('vi-VN')} ₫ ÷ {packageSize.toLocaleString('vi-VN')} {packageUnit}
                                {factor !== 1 ? ` (${sizeInBase.toLocaleString('vi-VN')} ${ingUnit})` : ''} ={' '}
                                {unitCost.toLocaleString('vi-VN', { maximumFractionDigits: 2 })} ₫/{ingUnit}
                              </span>
                            </div>
                            {!editingIngredient && typeof packageInitialCount === 'number' && packageInitialCount > 0 && (
                              <div className="flex items-center justify-between font-mono pt-1 border-t border-emerald-200/60 dark:border-emerald-700/40">
                                <span>Tồn ban đầu</span>
                                <span className="font-medium">
                                  {packageInitialCount} × {sizeInBase.toLocaleString('vi-VN')} ={' '}
                                  {(packageInitialCount * sizeInBase).toLocaleString('vi-VN')} {ingUnit}
                                </span>
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  ) : (
                    <p className="text-xs text-swiss-secondary">
                      Nhập thẳng đơn giá vốn trên mỗi đơn vị tính {ingUnit} ở ô bên dưới
                    </p>
                  )}
                </div>

                {/* Standard Cost & Initial Stock */}
                <div className={`grid ${!editingIngredient ? 'grid-cols-2' : 'grid-cols-1'} gap-3`}>
                  <div>
                    <label className={labelClass}>
                      Đơn giá vốn (₫ / {ingUnit}) <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      required
                      value={ingCost}
                      onChange={e => setIngCost(parseFloat(e.target.value) || 0)}
                      className={`${inputClass} font-mono font-medium tabular-nums`}
                    />
                    <span className="text-xs text-swiss-secondary mt-1 block tabular-nums">
                      {ingCost.toLocaleString('vi-VN', { maximumFractionDigits: 2 })} ₫ / 1 {ingUnit}
                      {getEquivalentPriceHint(ingUnit, ingCost) && (
                        <span className="ml-2 text-swiss-pine font-medium">
                          ({getEquivalentPriceHint(ingUnit, ingCost)})
                        </span>
                      )}
                    </span>
                  </div>

                  {!editingIngredient && (
                    <div>
                      <label className={labelClass}>
                        Tồn kho ban đầu ({ingUnit}) <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        required
                        value={ingInitialStock}
                        onChange={e => setIngInitialStock(parseFloat(e.target.value) || 0)}
                        className={`${inputClass} font-mono font-medium tabular-nums`}
                      />
                      <span className="text-xs text-swiss-secondary mt-1 block tabular-nums">
                        Tổng tồn {ingInitialStock.toLocaleString('vi-VN')} {ingUnit}
                      </span>
                    </div>
                  )}
                </div>

                <div>
                  <label className={labelClass}>Nhà cung cấp phụ trách</label>
                  <select
                    value={ingSupplierId}
                    onChange={e => setIngSupplierId(e.target.value)}
                    className={inputClass}
                  >
                    <option value="">Chọn nhà cung cấp</option>
                    {suppliers.map(s => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.contactPerson})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="pt-3 border-t border-swiss-border flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddIngredientOpen(false);
                      setEditingIngredient(null);
                    }}
                    className={secondaryBtnClass}
                  >
                    Hủy bỏ
                  </button>
                  <button type="submit" className={primaryBtnClass}>
                    {editingIngredient ? 'Cập nhật' : 'Lưu vào kho'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ======================================================== */}
      {/* MODAL 2: CONFIRM DEACTIVATE INGREDIENT                   */}
      {/* ======================================================== */}
      {deletingIngredient && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
            <div className={`${modalCardClass} max-w-md space-y-4`}>
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-700/50 text-amber-700 dark:text-amber-300">
                  <AlertTriangle className="w-4 h-4" strokeWidth={1.5} />
                </div>
                <h3 className="font-brand text-xl text-swiss-dark font-normal">
                  Xác nhận thay đổi trạng thái
                </h3>
              </div>
              <p className="text-xs text-swiss-secondary leading-relaxed">
                Bạn có chắc chắn muốn {deletingIngredient.active ? 'ngừng sử dụng' : 'kích hoạt lại'} nguyên liệu{' '}
                <strong className="text-swiss-dark font-medium">&ldquo;{deletingIngredient.name}&rdquo;</strong>?
              </p>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeletingIngredient(null)}
                  className={secondaryBtnClass}
                >
                  Đóng
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeactivateIngredient}
                  className={`px-4 py-2 rounded-xl text-white text-xs font-medium transition-colors duration-150 ${
                    deletingIngredient.active ? 'bg-rose-700 hover:bg-rose-800' : 'bg-emerald-700 hover:bg-emerald-800'
                  }`}
                >
                  {deletingIngredient.active ? 'Xác nhận ngừng' : 'Kích hoạt lại'}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ======================================================== */}
      {/* MODAL 3: STOCK COUNT & ADJUSTMENT (I05)                  */}
      {/* ======================================================== */}
      {isStockAdjustmentOpen && adjustingIngredient && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
            <div className={`${modalCardClass} max-w-lg`}>
              <div className="flex justify-between items-center pb-3 border-b border-swiss-border">
                <div>
                  <span className="text-xs text-swiss-secondary block">
                    Phiếu kiểm kê & cân chỉnh kho
                  </span>
                  <h3 className="font-brand text-xl text-swiss-dark font-normal">
                    Cân chỉnh sổ sách kho
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsStockAdjustmentOpen(false)}
                  aria-label="Đóng cửa sổ"
                  className="p-2 rounded-lg hover:bg-swiss-canvas dark:hover:bg-[#262421] text-swiss-secondary hover:text-swiss-dark transition-colors duration-150"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>

              <form onSubmit={handleSubmitStockAdjustment} className="space-y-4">
                <div>
                  <label className={labelClass}>Nguyên liệu cân kho</label>
                  <select
                    value={adjustingIngredient.id}
                    onChange={e => handleSelectAdjustmentTarget(e.target.value)}
                    className={inputClass}
                  >
                    {ingredients.map(ing => (
                      <option key={ing.id} value={ing.id}>
                        {ing.name} (Hiện có {ing.inStock} {ing.unit})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Stock Comparison Cards */}
                <div className="grid grid-cols-3 gap-3 p-4 bg-swiss-canvas dark:bg-[#262421] rounded-2xl border border-swiss-border text-center tabular-nums">
                  <div>
                    <span className="text-xs text-swiss-secondary block">Tồn sổ sách</span>
                    <span className="font-mono text-base font-medium text-swiss-dark block mt-1">
                      {adjustingIngredient.inStock.toLocaleString('vi-VN')} {adjustingIngredient.unit}
                    </span>
                  </div>

                  <div>
                    <span className="text-xs text-swiss-secondary block">Tồn thực đếm</span>
                    <span className="font-mono text-base font-medium text-swiss-pine dark:text-emerald-300 block mt-1">
                      {countedStockInput.toLocaleString('vi-VN')} {adjustingIngredient.unit}
                    </span>
                  </div>

                  <div>
                    <span className="text-xs text-swiss-secondary block">Độ lệch</span>
                    {countedStockInput - adjustingIngredient.inStock !== 0 ? (
                      <span
                        className={`font-mono text-base font-semibold block mt-1 ${
                          countedStockInput - adjustingIngredient.inStock > 0
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : 'text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {countedStockInput - adjustingIngredient.inStock > 0 ? '+' : ''}
                        {(countedStockInput - adjustingIngredient.inStock).toLocaleString('vi-VN')}
                      </span>
                    ) : (
                      <span className="text-emerald-700 dark:text-emerald-300 font-medium text-xs block mt-2">
                        Khớp 100%
                      </span>
                    )}
                  </div>

                  <div className="col-span-3 pt-2 mt-1 border-t border-swiss-border flex justify-between items-center text-xs px-1">
                    <span className="text-swiss-secondary">
                      Đơn giá{' '}
                      <strong className="font-mono text-swiss-dark font-medium">
                        {(adjustingIngredient.costPerUnit || 0).toLocaleString('vi-VN')} ₫/{adjustingIngredient.unit}
                      </strong>
                    </span>
                    <span className="text-swiss-secondary">
                      Trị giá lệch{' '}
                      <strong
                        className={`font-mono font-medium ${
                          countedStockInput - adjustingIngredient.inStock >= 0
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : 'text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {Math.round(
                          (countedStockInput - adjustingIngredient.inStock) * (adjustingIngredient.costPerUnit || 0)
                        ).toLocaleString('vi-VN')}{' '}
                        ₫
                      </strong>
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className={labelClass}>
                    Số lượng kiểm kê thực tế ({adjustingIngredient.unit}) <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={countedStockInput}
                    onChange={e => setCountedStockInput(parseFloat(e.target.value) || 0)}
                    className={`${inputClass} text-base font-mono font-medium tabular-nums`}
                  />

                  {/* 1-Click Quick Delta Chips */}
                  {(() => {
                    const step = getQuickStockStep(adjustingIngredient);
                    const deltas = [-step * 5, -step, 0, step, step * 5];
                    return (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {deltas.map(delta => (
                          <button
                            key={delta}
                            type="button"
                            onClick={() =>
                              setCountedStockInput(
                                delta === 0
                                  ? adjustingIngredient.inStock
                                  : Math.max(0, Math.round((countedStockInput + delta) * 100) / 100)
                              )
                            }
                            className="px-2.5 py-1 rounded-lg bg-swiss-canvas dark:bg-[#262421] hover:bg-swiss-sand border border-swiss-border text-xs font-mono text-swiss-dark tabular-nums transition-colors duration-150"
                          >
                            {delta === 0
                              ? 'Khớp sổ'
                              : `${delta > 0 ? '+' : ''}${delta.toLocaleString('vi-VN')} ${adjustingIngredient.unit}`}
                          </button>
                        ))}
                      </div>
                    );
                  })()}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelClass}>
                      Lý do điều chỉnh <span className="text-rose-600">*</span>
                    </label>
                    <select
                      value={adjustmentReason}
                      onChange={e => setAdjustmentReason(e.target.value)}
                      className={inputClass}
                    >
                      <option value="Kiểm kê định kỳ cuối ngày">Kiểm kê định kỳ cuối ngày</option>
                      <option value="Hao hụt bay hơi tự nhiên">Hao hụt bay hơi tự nhiên</option>
                      <option value="Hỏng vỡ rơi đổ quầy bar">Hỏng vỡ rơi đổ quầy bar</option>
                      <option value="Điều chỉnh sai số cân nhập">Điều chỉnh sai số cân nhập</option>
                      <option value="Nhập bổ sung khẩn cấp">Nhập bổ sung khẩn cấp</option>
                    </select>
                  </div>

                  <div>
                    <label className={labelClass}>Mã tham chiếu / biên bản</label>
                    <input
                      type="text"
                      required
                      value={adjustmentRef}
                      onChange={e => setAdjustmentRef(e.target.value)}
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-swiss-border flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsStockAdjustmentOpen(false)}
                    className={secondaryBtnClass}
                  >
                    Hủy bỏ
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-swiss-pine hover:bg-swiss-pine-dark text-white text-xs font-medium transition-colors duration-150"
                  >
                    Xác nhận cập nhật sổ kho
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ======================================================== */}
      {/* MODAL 4: ADD / EDIT SUPPLIER (I06)                       */}
      {/* ======================================================== */}
      {(isAddSupplierOpen || editingSupplier) && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
            <div className={`${modalCardClass} max-w-lg`}>
              <div className="flex justify-between items-center pb-3 border-b border-swiss-border">
                <h3 className="font-brand text-xl text-swiss-dark font-normal">
                  {editingSupplier ? 'Chỉnh sửa nhà cung cấp' : 'Thêm nhà cung cấp mới'}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setIsAddSupplierOpen(false);
                    setEditingSupplier(null);
                  }}
                  aria-label="Đóng cửa sổ"
                  className="p-2 rounded-lg hover:bg-swiss-canvas dark:hover:bg-[#262421] text-swiss-secondary hover:text-swiss-dark transition-colors duration-150"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>

              <form onSubmit={handleSaveSupplier} className="space-y-4">
                <div>
                  <label className={labelClass}>
                    Tên nhà cung cấp / nông trại <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ví dụ: HTX Chè Shan Tuyết Hà Giang"
                    value={supName}
                    onChange={e => setSupName(e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelClass}>Người đại diện liên hệ</label>
                    <input
                      type="text"
                      placeholder="Bác Hoàng A Pao"
                      value={supContact}
                      onChange={e => setSupContact(e.target.value)}
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Số điện thoại</label>
                    <input
                      type="text"
                      placeholder="0912 345 678"
                      value={supPhone}
                      onChange={e => setSupPhone(e.target.value)}
                      className={`${inputClass} font-mono tabular-nums`}
                    />
                  </div>
                </div>

                <div>
                  <label className={labelClass}>Ghi chú vùng nguyên liệu</label>
                  <textarea
                    rows={3}
                    placeholder="Chứng nhận VietGAP, lịch giao hàng cố định"
                    value={supNote}
                    onChange={e => setSupNote(e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="checkbox"
                    id="supActiveCheck"
                    checked={supActive}
                    onChange={e => setSupActive(e.target.checked)}
                    className="w-4 h-4 rounded border-swiss-border text-swiss-pine"
                  />
                  <label htmlFor="supActiveCheck" className="text-xs text-swiss-dark font-medium cursor-pointer">
                    Kích hoạt hợp tác ngay
                  </label>
                </div>

                <div className="pt-3 border-t border-swiss-border flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddSupplierOpen(false);
                      setEditingSupplier(null);
                    }}
                    className={secondaryBtnClass}
                  >
                    Hủy bỏ
                  </button>
                  <button type="submit" className={primaryBtnClass}>
                    {editingSupplier ? 'Cập nhật' : 'Lưu nhà cung cấp'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ======================================================== */}
      {/* MODAL 5: CREATE / ADJUST BOM RECIPE (I03, I07)           */}
      {/* ======================================================== */}
      {isRecipeModalOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
            <div className={`${modalCardClass} max-w-xl max-h-[90vh] overflow-y-auto`}>
              <div className="flex justify-between items-center pb-3 border-b border-swiss-border">
                <div>
                  <span className="text-xs text-swiss-secondary block">
                    {editingRecipe ? 'Hiệu chỉnh định mức BOM' : 'Định mức sản phẩm BOM'}
                  </span>
                  <h3 className="font-brand text-xl text-swiss-dark font-normal">
                    {editingRecipe
                      ? `Điều chỉnh công thức: ${recProductName}`
                      : 'Ban hành công thức pha chế mới'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsRecipeModalOpen(false);
                    setEditingRecipe(null);
                  }}
                  aria-label="Đóng cửa sổ"
                  className="p-2 rounded-lg hover:bg-swiss-canvas dark:hover:bg-[#262421] text-swiss-secondary hover:text-swiss-dark transition-colors duration-150"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>

              {editingRecipe && (
                <div className="p-3 bg-swiss-canvas dark:bg-[#262421] rounded-2xl border border-swiss-border space-y-2">
                  <span className="text-xs font-medium text-swiss-secondary block">
                    Chế độ điều chỉnh BOM
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <label
                      className={`flex items-start gap-2 p-3 rounded-xl border cursor-pointer transition-colors duration-150 ${
                        recipeAdjustMode === 'update'
                          ? 'bg-white dark:bg-[#1C1A18] border-swiss-dark text-swiss-dark'
                          : 'bg-white/60 dark:bg-[#1C1A18]/50 border-swiss-border text-swiss-secondary hover:bg-white'
                      }`}
                    >
                      <input
                        type="radio"
                        name="recipeAdjustMode"
                        checked={recipeAdjustMode === 'update'}
                        onChange={() => setRecipeAdjustMode('update')}
                        className="mt-0.5"
                      />
                      <div>
                        <div className="font-medium text-swiss-dark tabular-nums">
                          Cập nhật bản v{editingRecipe.version}
                        </div>
                        <div className="text-xs text-swiss-secondary">
                          Sửa trực tiếp định lượng đang áp dụng
                        </div>
                      </div>
                    </label>

                    <label
                      className={`flex items-start gap-2 p-3 rounded-xl border cursor-pointer transition-colors duration-150 ${
                        recipeAdjustMode === 'new_version'
                          ? 'bg-white dark:bg-[#1C1A18] border-swiss-dark text-swiss-dark'
                          : 'bg-white/60 dark:bg-[#1C1A18]/50 border-swiss-border text-swiss-secondary hover:bg-white'
                      }`}
                    >
                      <input
                        type="radio"
                        name="recipeAdjustMode"
                        checked={recipeAdjustMode === 'new_version'}
                        onChange={() => setRecipeAdjustMode('new_version')}
                        className="mt-0.5"
                      />
                      <div>
                        <div className="font-medium text-swiss-dark tabular-nums">
                          Ban hành bản v{editingRecipe.version + 1}
                        </div>
                        <div className="text-xs text-swiss-secondary">
                          Lưu vết lịch sử, tạo phiên bản kế tiếp
                        </div>
                      </div>
                    </label>
                  </div>
                </div>
              )}

              {!editingRecipe && (
                <div className="p-3 bg-swiss-canvas dark:bg-[#262421] rounded-2xl border border-swiss-border space-y-2">
                  <span className="text-xs font-medium text-swiss-secondary block">
                    Chọn món & biến thể từ thực đơn
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {catalogPresets.map((p, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setRecProductName(p.productName);
                          setRecVariantName(p.variants[0]?.name || 'Size Vừa (M)');
                          setRecVariantId(p.variants[0]?.id || `var_${Date.now()}`);
                        }}
                        className={`px-3 py-1 rounded-lg text-xs border transition-colors duration-150 ${
                          recProductName === p.productName
                            ? 'bg-swiss-dark text-white border-swiss-dark'
                            : 'bg-white dark:bg-[#1C1A18] text-swiss-dark border-swiss-border hover:bg-swiss-sand'
                        }`}
                      >
                        {p.productName}
                      </button>
                    ))}
                  </div>
                  {(() => {
                    const activeProd = catalogPresets.find(p => p.productName === recProductName);
                    if (!activeProd || activeProd.variants.length <= 1) return null;
                    return (
                      <div className="flex flex-wrap gap-2 pt-2 border-t border-swiss-border">
                        {activeProd.variants.map(v => (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() => {
                              setRecVariantName(v.name);
                              setRecVariantId(v.id);
                            }}
                            className={`px-2.5 py-1 rounded-lg text-xs font-mono border transition-colors duration-150 ${
                              recVariantId === v.id
                                ? 'bg-swiss-pine text-white border-swiss-pine'
                                : 'bg-white dark:bg-[#1C1A18] text-swiss-secondary border-swiss-border hover:text-swiss-dark'
                            }`}
                          >
                            {v.name} ({v.id})
                          </button>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              )}

              <form onSubmit={handleSaveRecipeVersion} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={labelClass}>
                      Tên đồ uống <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Ví dụ: Trà Ô Long Sen Vàng Mộc"
                      value={recProductName}
                      onChange={e => setRecProductName(e.target.value)}
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>
                      Biến thể / kích cỡ <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Size Lớn (L - 700ml)"
                      value={recVariantName}
                      onChange={e => setRecVariantName(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={labelClass}>Mã biến thể</label>
                    <input
                      type="text"
                      value={recVariantId}
                      onChange={e => setRecVariantId(e.target.value)}
                      className={`${inputClass} font-mono`}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Ngày bắt đầu hiệu lực</label>
                    <input
                      type="date"
                      required
                      value={recEffectiveAt}
                      onChange={e => setRecEffectiveAt(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                </div>

                {/* Base Recipe Rows */}
                <div className="space-y-2 pt-2">
                  <div className="flex justify-between items-center">
                    <div>
                      <label className="block text-xs font-medium text-swiss-dark">
                        Định mức nguyên liệu nền <span className="text-rose-600">*</span>
                      </label>
                      <span className="text-xs text-swiss-secondary">
                        Định lượng cốt trà, sữa, sen hoặc phụ liệu cho 1 ly
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddRecipeRow}
                      className="text-xs text-swiss-pine hover:underline font-medium flex items-center gap-1"
                    >
                      <Plus className="w-4 h-4" strokeWidth={1.5} />
                      <span>Thêm nguyên liệu</span>
                    </button>
                  </div>

                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {recBaseItems.map((item, idx) => {
                      const selIng = ingredients.find(i => i.id === item.ingredientId);
                      return (
                        <div
                          key={idx}
                          className="flex items-center gap-2 p-2 bg-swiss-canvas dark:bg-[#262421] rounded-xl border border-swiss-border"
                        >
                          <select
                            value={item.ingredientId}
                            onChange={e => handleUpdateRecipeRow(idx, 'ingredientId', e.target.value)}
                            className="flex-1 px-3 py-2 bg-white dark:bg-[#1C1A18] border border-swiss-border rounded-lg text-xs text-swiss-dark focus:outline-none"
                          >
                            {ingredients.map(ing => (
                              <option key={ing.id} value={ing.id}>
                                {ing.name} ({ing.unit})
                              </option>
                            ))}
                          </select>

                          <div className="w-28 flex items-center gap-1 bg-white dark:bg-[#1C1A18] border border-swiss-border rounded-lg px-2 py-2">
                            <input
                              type="number"
                              step="any"
                              min="0.001"
                              value={item.quantity}
                              onChange={e =>
                                handleUpdateRecipeRow(idx, 'quantity', parseFloat(e.target.value) || 0)
                              }
                              className="w-full text-xs font-mono font-medium tabular-nums text-swiss-dark focus:outline-none bg-transparent"
                            />
                            <span className="text-xs text-swiss-secondary whitespace-nowrap">
                              {selIng?.unit || 'đv'}
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleRemoveRecipeRow(idx)}
                            disabled={recBaseItems.length <= 1}
                            className="p-2 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg disabled:opacity-40"
                            title="Xóa dòng nguyên liệu này"
                          >
                            <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Modifier Deltas */}
                <div className="space-y-2 pt-2 border-t border-swiss-border">
                  <div className="flex justify-between items-center">
                    <div>
                      <label className="block text-xs font-medium text-swiss-dark">
                        Định mức tùy chỉnh theo topping
                      </label>
                      <span className="text-xs text-swiss-secondary">
                        Định lượng tăng hoặc giảm khi khách chọn thêm topping hay giảm đường
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddModifierDelta}
                      className="text-xs text-amber-800 dark:text-amber-300 hover:underline font-medium flex items-center gap-1"
                    >
                      <Plus className="w-4 h-4" strokeWidth={1.5} />
                      <span>Thêm tùy chỉnh</span>
                    </button>
                  </div>

                  {recModifierDeltas.length === 0 ? (
                    <div className="p-3 bg-swiss-canvas dark:bg-[#262421] rounded-xl text-center text-xs text-swiss-secondary">
                      Chưa cấu hình tùy chỉnh topping cho công thức này
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                      {recModifierDeltas.map((mod, mIdx) => (
                        <div
                          key={mIdx}
                          className="p-3 bg-amber-50/50 dark:bg-amber-950/20 rounded-xl border border-amber-200 dark:border-amber-700/40 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            {catalogModifierOptions.length > 0 ? (
                              <select
                                value={mod.optionId}
                                onChange={e => {
                                  const optId = e.target.value;
                                  const opt = catalogModifierOptions.find(o => o.optionId === optId);
                                  setRecModifierDeltas(prev =>
                                    prev.map((m, i) =>
                                      i === mIdx
                                        ? {
                                            ...m,
                                            optionId: optId,
                                            optionName: opt ? `${opt.groupName}: ${opt.optionName}` : m.optionName,
                                          }
                                        : m
                                    )
                                  );
                                }}
                                className="flex-1 px-3 py-1.5 bg-white dark:bg-[#1C1A18] border border-amber-200 dark:border-amber-700/40 rounded-lg text-xs font-medium text-swiss-dark focus:outline-none"
                              >
                                {catalogModifierOptions.map(opt => (
                                  <option key={opt.optionId} value={opt.optionId}>
                                    {opt.groupName}: {opt.optionName}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <input
                                type="text"
                                value={mod.optionName}
                                onChange={e => handleUpdateModifierDeltaName(mIdx, e.target.value)}
                                placeholder="Ví dụ: Thêm sen tươi (+30g)"
                                className="flex-1 px-3 py-1.5 bg-white dark:bg-[#1C1A18] border border-amber-200 dark:border-amber-700/40 rounded-lg text-xs font-medium text-swiss-dark focus:outline-none"
                              />
                            )}
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleAddModifierIngredientRow(mIdx)}
                                className="text-xs text-amber-800 dark:text-amber-300 hover:underline font-medium px-2 py-1"
                              >
                                + Nguyên liệu
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveModifierDelta(mIdx)}
                                className="p-1.5 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg"
                                title="Xóa tùy chỉnh này"
                              >
                                <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                              </button>
                            </div>
                          </div>

                          <div className="space-y-2 pl-2 border-l-2 border-amber-300 dark:border-amber-600/50">
                            {mod.ingredients.map((ing, iIdx) => (
                              <div key={iIdx} className="flex items-center gap-2">
                                <select
                                  value={ing.ingredientId}
                                  onChange={e =>
                                    handleUpdateModifierIngredient(mIdx, iIdx, 'ingredientId', e.target.value)
                                  }
                                  className="flex-1 px-2 py-1.5 bg-white dark:bg-[#1C1A18] border border-amber-200 dark:border-amber-700/40 rounded-lg text-xs text-swiss-dark"
                                >
                                  {ingredients.map(ingItem => (
                                    <option key={ingItem.id} value={ingItem.id}>
                                      {ingItem.name} ({ingItem.unit})
                                    </option>
                                  ))}
                                </select>
                                <div className="w-24 flex items-center gap-1 bg-white dark:bg-[#1C1A18] border border-amber-200 dark:border-amber-700/40 rounded-lg px-2 py-1.5">
                                  <input
                                    type="number"
                                    step="any"
                                    value={ing.quantity}
                                    onChange={e =>
                                      handleUpdateModifierIngredient(
                                        mIdx,
                                        iIdx,
                                        'quantity',
                                        parseFloat(e.target.value) || 0
                                      )
                                    }
                                    className="w-full text-xs font-mono font-medium tabular-nums text-swiss-dark focus:outline-none bg-transparent"
                                  />
                                  <span className="text-xs text-amber-900 dark:text-amber-300">{ing.unit}</span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveModifierIngredientRow(mIdx, iIdx)}
                                  disabled={mod.ingredients.length <= 1}
                                  className="p-1.5 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg disabled:opacity-40"
                                >
                                  <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Estimated Cost Preview */}
                <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 rounded-2xl border border-emerald-200 dark:border-emerald-700/40 flex justify-between items-center text-xs">
                  <div>
                    <span className="text-emerald-900 dark:text-emerald-200 font-medium block">
                      Ước tính giá vốn định mức
                    </span>
                    <span className="text-xs text-emerald-700 dark:text-emerald-300/80">
                      Tự động tính từ đơn giá các nguyên liệu nền
                    </span>
                  </div>
                  <span className="font-brand text-lg text-emerald-950 dark:text-emerald-200 font-semibold price tabular-nums">
                    {modalCalculatedCost.toLocaleString('vi-VN')} ₫
                  </span>
                </div>

                {recipeFormError && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/40 text-rose-800 dark:text-rose-200 text-xs flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" strokeWidth={1.5} />
                    <span>{recipeFormError}</span>
                  </div>
                )}

                <div className="pt-3 border-t border-swiss-border flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsRecipeModalOpen(false);
                      setEditingRecipe(null);
                      setRecipeFormError(null);
                    }}
                    className={secondaryBtnClass}
                  >
                    Hủy bỏ
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingRecipe}
                    className={`${primaryBtnClass} disabled:opacity-60`}
                  >
                    {isSavingRecipe
                      ? 'Đang lưu...'
                      : editingRecipe
                        ? recipeAdjustMode === 'update'
                          ? `Lưu cập nhật (v${editingRecipe.version})`
                          : `Ban hành bản v${editingRecipe.version + 1}`
                        : 'Ban hành công thức'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ======================================================== */}
      {/* MODAL 6: VIEW RECIPE DETAILS                             */}
      {/* ======================================================== */}
      {viewingRecipe && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
            <div className={`${modalCardClass} max-w-lg max-h-[90vh] overflow-y-auto`}>
              <div className="flex justify-between items-start pb-3 border-b border-swiss-border">
                <div>
                  <span className="text-xs font-mono text-swiss-secondary block">
                    Chi tiết BOM #{viewingRecipe.recipeId}
                  </span>
                  <h3 className="font-brand text-xl text-swiss-dark font-normal">{viewingRecipe.productName}</h3>
                  <p className="text-xs text-swiss-secondary font-medium">{viewingRecipe.variantName}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setViewingRecipe(null)}
                  aria-label="Đóng cửa sổ"
                  className="p-2 rounded-lg hover:bg-swiss-canvas dark:hover:bg-[#262421] text-swiss-secondary hover:text-swiss-dark transition-colors duration-150"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex justify-between items-center py-2 px-3 bg-swiss-canvas dark:bg-[#262421] rounded-xl">
                  <span className="text-swiss-secondary">Phiên bản & trạng thái</span>
                  <span
                    className={`font-mono font-medium px-2.5 py-0.5 rounded-lg text-xs tabular-nums ${
                      viewingRecipe.state === 'ACTIVE'
                        ? 'text-emerald-800 bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : viewingRecipe.state === 'SCHEDULED'
                        ? 'text-blue-800 bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300'
                        : 'text-zinc-700 bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300'
                    }`}
                  >
                    v{viewingRecipe.version} ·{' '}
                    {viewingRecipe.state === 'ACTIVE'
                      ? 'Đang áp dụng'
                      : viewingRecipe.state === 'SCHEDULED'
                        ? 'Đã lên lịch'
                        : 'Lưu trữ'}
                  </span>
                </div>

                <div className="space-y-2">
                  <span className="text-xs font-medium text-swiss-secondary block">
                    Định lượng nguyên liệu cơ bản
                  </span>
                  <div className="divide-y divide-swiss-border border border-swiss-border rounded-xl overflow-hidden">
                    {viewingRecipe.baseIngredients.map((item, i) => {
                      const ing = ingredients.find(ingItem => ingItem.id === item.ingredientId);
                      const lineCost = Math.round((Number(item.quantity) || 0) * (ing?.costPerUnit || 0));
                      return (
                        <div key={i} className="flex justify-between items-center p-3 bg-white dark:bg-[#1C1A18]">
                          <div>
                            <span className="font-medium text-swiss-dark">{item.ingredientName}</span>
                            {ing && (
                              <span className="text-xs text-swiss-secondary ml-2 font-mono tabular-nums">
                                ({ing.costPerUnit?.toLocaleString('vi-VN')} ₫/{item.unit})
                              </span>
                            )}
                          </div>
                          <div className="text-right font-mono tabular-nums">
                            <span className="font-medium text-swiss-pine dark:text-emerald-300">
                              {item.quantity} {item.unit}
                            </span>
                            {lineCost > 0 && (
                              <span className="text-xs text-swiss-dark block font-medium">
                                {lineCost.toLocaleString('vi-VN')} ₫
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {viewingRecipe.modifierDeltas && viewingRecipe.modifierDeltas.length > 0 && (
                  <div className="space-y-2">
                    <span className="text-xs font-medium text-amber-800 dark:text-amber-300 block">
                      Định mức tùy chỉnh theo topping
                    </span>
                    <div className="p-3 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-700/40 rounded-xl space-y-2">
                      {viewingRecipe.modifierDeltas.map((mod, mIdx) => (
                        <div key={mIdx} className="text-xs text-amber-950 dark:text-amber-200 flex justify-between gap-2">
                          <span className="font-medium">{mod.optionName}</span>
                          <span className="font-mono font-medium tabular-nums text-right">
                            {mod.ingredients
                              .map(i => `${i.quantity > 0 ? '+' : ''}${i.quantity} ${i.unit} ${i.ingredientName}`)
                              .join(', ')}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex justify-between items-center pt-3 border-t border-swiss-border">
                  <span className="font-medium text-swiss-dark">Ước tính giá vốn mỗi ly</span>
                  <span className="font-brand text-lg text-swiss-dark font-semibold price tabular-nums">
                    {viewingRecipe.estimatedUnitCost.toLocaleString('vi-VN')} ₫
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-swiss-border flex flex-wrap justify-between items-center gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const rec = viewingRecipe;
                      setViewingRecipe(null);
                      handleOpenEditRecipe(rec, 'update');
                    }}
                    className={primaryBtnClass}
                  >
                    <Edit className="w-4 h-4" strokeWidth={1.5} />
                    <span>Điều chỉnh công thức</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const rec = viewingRecipe;
                      setViewingRecipe(null);
                      handleOpenEditRecipe(rec, 'new_version');
                    }}
                    className={secondaryBtnClass + ' flex items-center gap-1.5 tabular-nums'}
                  >
                    <Plus className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                    <span>Ban hành bản v{viewingRecipe.version + 1}</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setViewingRecipe(null)}
                  className={secondaryBtnClass}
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
