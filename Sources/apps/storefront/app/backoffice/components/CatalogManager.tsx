'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Plus,
  Trash2,
  Edit,
  Check,
  X,
  Search,
  AlertTriangle,
  Coffee,
  Sliders,
  RefreshCw,
  Clock,
  Grid,
  List,
  AlertCircle,
  Upload,
  Image as ImageIcon,
} from 'lucide-react';
import { apiRequest } from '../../../lib/api';
import ModalPortal from '@/components/ModalPortal';
import { LucianSlidingTabs } from './lucian/LucianSlidingTabs';
import { LucianStretchySwitch } from './lucian/LucianStretchySwitch';

// ==========================================
// 1. DATA MODELS & TYPES
// ==========================================

export interface ProductVariant {
  id: string;
  name: string;
  price: number;
}

export interface ModifierOption {
  id: string;
  name: string;
  surcharge: number;
  isDefault: boolean;
  active: boolean;
}

export interface ModifierGroup {
  id: string;
  name: string;
  minSelections: number;
  maxSelections: number;
  options: ModifierOption[];
}

export interface ProductItem {
  id: string;
  name: string;
  slug: string;
  categoryId: string;
  categoryName?: string;
  price: number;
  active: boolean;
  available: boolean;
  suspendedReason?: string;
  version: number;
  imageId?: string | null;
  imageUrl?: string | null;
  variants?: ProductVariant[];
  modifierGroups?: ModifierGroup[];
}

export interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  sortOrder: number;
  active: boolean;
  version: number;
}

export interface CatalogManagerProps {
  csrfToken?: string;
  onNotification?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

// ==========================================
// 2. DEFAULT INITIAL DATA (OFFLINE FALLBACK)
// ==========================================

const INITIAL_CATEGORIES: CategoryItem[] = [
  { id: 'cat_1', name: 'Ô Long Cổ Thụ', slug: 'o-long-co-thu', sortOrder: 1, active: true, version: 1 },
  { id: 'cat_2', name: 'Trà Sữa Mộc', slug: 'tra-sua-moc', sortOrder: 2, active: true, version: 1 },
  { id: 'cat_3', name: 'Bạch Trà Ủ Lạnh', slug: 'bach-tra-u-lanh', sortOrder: 3, active: true, version: 1 },
  { id: 'cat_4', name: 'Trà Trái Cây Cao Nguyên', slug: 'tra-trai-cay-cao-nguyen', sortOrder: 4, active: true, version: 1 },
  { id: 'cat_5', name: 'Trà Mộc Nguyên Bản', slug: 'tra-moc-nguyen-ban', sortOrder: 5, active: true, version: 1 },
];

const INITIAL_MODIFIER_GROUPS: ModifierGroup[] = [
  {
    id: 'grp_size',
    name: 'Kích Cỡ Ly (Size)',
    minSelections: 1,
    maxSelections: 1,
    options: [
      { id: 'opt_sz_m', name: 'Size Vừa (M - 500ml)', surcharge: 0, isDefault: true, active: true },
      { id: 'opt_sz_l', name: 'Size Lớn (L - 700ml)', surcharge: 10000, isDefault: false, active: true },
      { id: 'opt_sz_chai', name: 'Chai Thủy Tinh (350ml)', surcharge: 15000, isDefault: false, active: true },
    ],
  },
  {
    id: 'grp_sugar',
    name: 'Độ Ngọt (Lượng Đường Mật Mía)',
    minSelections: 1,
    maxSelections: 1,
    options: [
      { id: 'opt_sg_100', name: '100% Đường Mật Chuẩn Vị', surcharge: 0, isDefault: true, active: true },
      { id: 'opt_sg_70', name: '70% Đường Ít Ngọt', surcharge: 0, isDefault: false, active: true },
      { id: 'opt_sg_50', name: '50% Đường Mộc', surcharge: 0, isDefault: false, active: true },
      { id: 'opt_sg_30', name: '30% Đường Rất Ít', surcharge: 0, isDefault: false, active: true },
      { id: 'opt_sg_0', name: '0% Không Đường', surcharge: 0, isDefault: false, active: true },
    ],
  },
  {
    id: 'grp_ice',
    name: 'Độ Lạnh / Lượng Đá Viên',
    minSelections: 1,
    maxSelections: 1,
    options: [
      { id: 'opt_ice_100', name: '100% Đá Chuẩn Mát Lạnh', surcharge: 0, isDefault: true, active: true },
      { id: 'opt_ice_70', name: '70% Đá', surcharge: 0, isDefault: false, active: true },
      { id: 'opt_ice_50', name: '50% Đá Tan Dần', surcharge: 0, isDefault: false, active: true },
      { id: 'opt_ice_0', name: 'Không Đá (Ủ Lạnh Sẵn)', surcharge: 0, isDefault: false, active: true },
      { id: 'opt_ice_hot', name: 'Uống Ấm Nóng (70°C)', surcharge: 0, isDefault: false, active: true },
    ],
  },
  {
    id: 'grp_toppings',
    name: 'Topping Nghệ Nhân Đi Kèm',
    minSelections: 0,
    maxSelections: 5,
    options: [
      { id: 'opt_top_sen', name: 'Hạt Sen Tươi Mộc Hấp Mật', surcharge: 12000, isDefault: false, active: true },
      { id: 'opt_top_kem_sen', name: 'Kem Sen Tuyết Macchiato', surcharge: 15000, isDefault: false, active: true },
      { id: 'opt_top_tc_hk', name: 'Trân Châu Hoàng Kim Thủ Công', surcharge: 10000, isDefault: false, active: true },
      { id: 'opt_top_suong_sao', name: 'Sương Sáo Cổ Thụ Nước Cốt Trà', surcharge: 10000, isDefault: false, active: true },
      { id: 'opt_top_thach_nhai', name: 'Thạch Lục Trà Nhài Tây Bắc', surcharge: 10000, isDefault: false, active: true },
    ],
  },
];

const INITIAL_PRODUCTS: ProductItem[] = [
  {
    id: 'prd_sen_vang',
    name: 'Trà Ô Long Sen Vàng Tuyết Sơn',
    slug: 'tra-o-long-sen-vang-tuyet-son',
    categoryId: 'cat_1',
    categoryName: 'Ô Long Cổ Thụ',
    price: 63000,
    active: true,
    available: true,
    version: 2,
    imageId: 'img_sen_vang',
    variants: [
      { id: 'var_sen_m', name: 'Size Vừa (M)', price: 63000 },
      { id: 'var_sen_l', name: 'Size Lớn (L)', price: 73000 },
    ],
    modifierGroups: INITIAL_MODIFIER_GROUPS,
  },
  {
    id: 'prd_thiet_quan_am',
    name: 'Trà Sữa Thiết Quan Âm Nướng Khói',
    slug: 'tra-sua-thiet-quan-am-nuong-khoi',
    categoryId: 'cat_2',
    categoryName: 'Trà Sữa Mộc',
    price: 58000,
    active: true,
    available: true,
    version: 1,
    imageId: 'img_thiet_quan_am',
    variants: [
      { id: 'var_tqa_m', name: 'Size Vừa (M)', price: 58000 },
      { id: 'var_tqa_l', name: 'Size Lớn (L)', price: 68000 },
    ],
    modifierGroups: INITIAL_MODIFIER_GROUPS,
  },
  {
    id: 'prd_shan_tuyet',
    name: 'Bạch Trà Shan Tuyết Ủ Lạnh 24H',
    slug: 'bach-tra-shan-tuyet-u-lanh-24h',
    categoryId: 'cat_3',
    categoryName: 'Bạch Trà Ủ Lạnh',
    price: 68000,
    active: true,
    available: true,
    version: 2,
    imageId: 'img_shan_tuyet',
    variants: [
      { id: 'var_st_chai', name: 'Chai Thủy Tinh 350ml', price: 68000 },
    ],
    modifierGroups: INITIAL_MODIFIER_GROUPS,
  },
  {
    id: 'prd_que_hoa',
    name: 'Hồng Trà Quế Hoa Mật Mía Ba Đồn',
    slug: 'hong-tra-que-hoa-mat-mia-ba-don',
    categoryId: 'cat_1',
    categoryName: 'Ô Long Cổ Thụ',
    price: 55000,
    active: true,
    available: true,
    version: 1,
    imageId: 'img_que_hoa',
    variants: [
      { id: 'var_qh_m', name: 'Size Vừa (M)', price: 55000 },
      { id: 'var_qh_l', name: 'Size Lớn (L)', price: 65000 },
    ],
    modifierGroups: INITIAL_MODIFIER_GROUPS,
  },
  {
    id: 'prd_nhai_sua',
    name: 'Lục Trà Nhài Sữa Tươi Mộc Mạc',
    slug: 'luc-tra-nhai-sua-tuoi-moc-mac',
    categoryId: 'cat_2',
    categoryName: 'Trà Sữa Mộc',
    price: 52000,
    active: true,
    available: true,
    version: 1,
    imageId: 'img_nhai_sua',
    variants: [
      { id: 'var_ns_m', name: 'Size Vừa (M)', price: 52000 },
      { id: 'var_ns_l', name: 'Size Lớn (L)', price: 62000 },
    ],
    modifierGroups: INITIAL_MODIFIER_GROUPS,
  },
  {
    id: 'prd_buoi_hong',
    name: 'Bạch Trà Tép Bưởi Hồng Năm Roi',
    slug: 'bach-tra-tep-buoi-hong-nam-roi',
    categoryId: 'cat_3',
    categoryName: 'Bạch Trà Ủ Lạnh',
    price: 65000,
    active: true,
    available: false,
    suspendedReason: 'Tạm hết tép bưởi hồng tươi loại 1 từ nhà vườn',
    version: 3,
    imageId: 'img_buoi_hong',
    variants: [
      { id: 'var_bh_m', name: 'Size Vừa (M)', price: 65000 },
    ],
    modifierGroups: INITIAL_MODIFIER_GROUPS,
  },
  {
    id: 'prd_mang_cau',
    name: 'Trà Mãng Cầu Xiêm Tây Nguyên',
    slug: 'tra-mang-cau-xiem-tay-nguyen',
    categoryId: 'cat_4',
    categoryName: 'Trà Trái Cây Cao Nguyên',
    price: 62000,
    active: true,
    available: true,
    version: 1,
    imageId: 'img_mang_cau',
    variants: [
      { id: 'var_mc_m', name: 'Size Vừa (M)', price: 62000 },
      { id: 'var_mc_l', name: 'Size Lớn (L)', price: 72000 },
    ],
    modifierGroups: INITIAL_MODIFIER_GROUPS,
  },
];

// Helper: Normalize Vietnamese to valid URL slug
function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

function ProductThumbnail({
  imageUrl,
  name,
  categoryName,
  size = 'card',
}: {
  imageUrl?: string | null;
  name: string;
  categoryName?: string;
  size?: 'card' | 'thumb';
}) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [imageUrl]);

  if (imageUrl && !imgError) {
    return (
      <img
        src={imageUrl}
        alt={name}
        onError={() => setImgError(true)}
        className="w-full h-full object-cover"
        loading="lazy"
      />
    );
  }

  if (size === 'thumb') {
    return (
      <div className="w-full h-full flex items-center justify-center bg-swiss-sand/60 dark:bg-[#262421] text-swiss-secondary">
        <Coffee className="w-4 h-4" strokeWidth={1.5} />
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-swiss-sand/50 dark:bg-[#262421] text-swiss-secondary px-4 text-center">
      <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#1C1A18] border border-swiss-border flex items-center justify-center text-swiss-secondary">
        <Coffee className="w-4 h-4" strokeWidth={1.5} />
      </div>
      <span className="text-xs text-swiss-secondary truncate max-w-full">
        {categoryName || 'Chưa có ảnh món'}
      </span>
    </div>
  );
}

// ==========================================
// 3. MAIN COMPONENT: CatalogManager
// ==========================================

export default function CatalogManager({ csrfToken, onNotification }: CatalogManagerProps) {
  // Navigation tabs
  const [activeTab, setActiveTab] = useState<'products' | 'categories' | 'modifiers'>('products');

  // Master State
  const [products, setProducts] = useState<ProductItem[]>(INITIAL_PRODUCTS);
  const [categories, setCategories] = useState<CategoryItem[]>(INITIAL_CATEGORIES);
  const [modifierTemplates, setModifierTemplates] = useState<ModifierGroup[]>(INITIAL_MODIFIER_GROUPS);
  const [loading, setLoading] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [togglingAvailabilityId, setTogglingAvailabilityId] = useState<string | null>(null);
  const [internalToast, setInternalToast] = useState<{ msg: string; type: 'success' | 'error' | 'info' } | null>(null);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('ALL');
  const [availabilityFilter, setAvailabilityFilter] = useState<'ALL' | 'AVAILABLE' | 'SUSPENDED'>('ALL');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');

  // Product Modals
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductItem | null>(null);
  const [isUploadingProductImage, setIsUploadingProductImage] = useState(false);
  const activeProductModalRef = useRef<string | null>(null);
  const activeModifierModalRef = useRef<string | null>(null);

  const [productForm, setProductForm] = useState({
    name: '',
    slug: '',
    categoryId: '',
    price: 60000,
    active: true,
    imageId: '',
    imageUrl: '',
    variants: [{ id: 'var_std', name: 'Size Tiêu Chuẩn (M)', price: 60000 }] as ProductVariant[],
  });

  // Availability Modal (C04)
  const [availabilityModal, setAvailabilityModal] = useState<{
    open: boolean;
    product: ProductItem | null;
    command: 'SUSPEND' | 'RESUME';
    reason: string;
    resumeAt: string;
  }>({
    open: false,
    product: null,
    command: 'SUSPEND',
    reason: '',
    resumeAt: '',
  });

  // Category Modals (C07)
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<CategoryItem | null>(null);
  const [categoryForm, setCategoryForm] = useState({
    name: '',
    slug: '',
    sortOrder: 1,
    active: true,
  });

  // Modifier Groups Modal (C03)
  const [modifierModal, setModifierModal] = useState<{
    open: boolean;
    product: ProductItem | null;
    groups: ModifierGroup[];
  }>({
    open: false,
    product: null,
    groups: [],
  });

  // Delete Confirmation Dialog
  const [deleteConfirm, setDeleteConfirm] = useState<{
    open: boolean;
    type: 'product' | 'category' | 'modifierGroup' | 'modifierOption';
    id: string;
    name: string;
    meta?: { count?: number };
  }>({
    open: false,
    type: 'product',
    id: '',
    name: '',
  });

  // Internal notification helper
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
    const t = setTimeout(() => setInternalToast(null), 3800);
    return () => clearTimeout(t);
  }, [internalToast]);

  // ==========================================
  // 4. API FETCHING & SYNCHRONIZATION
  // ==========================================

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [res, menuRes] = await Promise.all([
        apiRequest<{
          items: Array<{
            id: string;
            name: string;
            categoryId: string;
            active: boolean;
            version: number;
            imageId?: string | null;
            imageUrl?: string | null;
          }>;
          categories: Array<{ id: string; name: string; version: number }>;
        }>('/api/v1/catalog/admin/products?limit=100'),
        apiRequest<{
          items: Array<{
            id: string;
            slug: string;
            imageUrl?: string | null;
            fromPrice?: number;
            available?: boolean;
          }>;
        }>('/api/v1/menu?limit=100', { silent: true }),
      ]);

      const menuMap = new Map(
        (menuRes.ok && Array.isArray(menuRes.data?.items) ? menuRes.data.items : []).map(m => [m.id, m])
      );

      if (res.ok && res.data) {
        let resolvedCats: CategoryItem[] = [];
        if (res.data.categories && res.data.categories.length > 0) {
          resolvedCats = res.data.categories.map((c, i) => ({
            id: c.id,
            name: c.name,
            slug: slugify(c.name),
            sortOrder: i + 1,
            active: true,
            version: c.version || 1,
          }));
          setCategories(resolvedCats);
        }

        if (res.data.items && res.data.items.length > 0) {
          setProducts(prev => {
            const prevMap = new Map(prev.map(p => [p.id, p]));
            return res.data!.items.map(item => {
              const matchedCat = resolvedCats.find(c => c.id === item.categoryId);
              const menuMatch = menuMap.get(item.id);
              const existing = prevMap.get(item.id);
              const resolvedPrice =
                menuMatch && typeof menuMatch.fromPrice === 'number' && menuMatch.fromPrice > 0
                  ? menuMatch.fromPrice
                  : existing?.price ?? 60000;
              const resolvedAvailable =
                menuMatch && typeof menuMatch.available === 'boolean'
                  ? menuMatch.available
                  : item.active;

              return {
                id: item.id,
                name: item.name,
                slug: menuMatch?.slug || existing?.slug || slugify(item.name),
                categoryId: item.categoryId,
                categoryName: matchedCat ? matchedCat.name : existing?.categoryName || 'Khác',
                price: resolvedPrice,
                active: item.active,
                available: resolvedAvailable,
                suspendedReason: resolvedAvailable ? undefined : existing?.suspendedReason,
                version: item.version,
                imageId: item.imageId ?? existing?.imageId ?? null,
                imageUrl: item.imageUrl ?? menuMatch?.imageUrl ?? existing?.imageUrl ?? null,
                variants:
                  existing?.variants && existing.variants.length > 0
                    ? existing.variants
                    : [{ id: `var_${item.id}_std`, name: 'Size M', price: resolvedPrice }],
                modifierGroups: existing?.modifierGroups,
              };
            });
          });
        }
      }
    } catch {
      // Backend offline: keep realistic initial data
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [refreshKey, loadData]);

  // Sync category names with products
  const categoryMap = useMemo(() => {
    const map = new Map<string, string>();
    categories.forEach(c => map.set(c.id, c.name));
    return map;
  }, [categories]);

  // Filtered Products
  const filteredProducts = useMemo(() => {
    return products.filter(p => {
      if (selectedCategoryFilter !== 'ALL' && p.categoryId !== selectedCategoryFilter) {
        return false;
      }
      if (availabilityFilter === 'AVAILABLE' && !p.available) return false;
      if (availabilityFilter === 'SUSPENDED' && p.available) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          p.name.toLowerCase().includes(q) ||
          p.slug.toLowerCase().includes(q) ||
          (categoryMap.get(p.categoryId) || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [products, selectedCategoryFilter, availabilityFilter, searchQuery, categoryMap]);

  // Category counts
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: products.length };
    products.forEach(p => {
      counts[p.categoryId] = (counts[p.categoryId] || 0) + 1;
    });
    return counts;
  }, [products]);

  // Statistics
  const stats = useMemo(() => {
    const total = products.length;
    const available = products.filter(p => p.available && p.active).length;
    const suspended = products.filter(p => !p.available).length;
    const totalCategories = categories.length;
    return { total, available, suspended, totalCategories };
  }, [products, categories]);

  // ==========================================
  // 5. PRODUCT ACTIONS (C01, C02, C04)
  // ==========================================

  const handleOpenCreateProduct = () => {
    activeProductModalRef.current = null;
    setEditingProduct(null);
    const firstCat = categories[0]?.id || 'cat_1';
    setProductForm({
      name: '',
      slug: '',
      categoryId: firstCat,
      price: 60000,
      active: true,
      imageId: '',
      imageUrl: '',
      variants: [{ id: `var_${Date.now()}`, name: 'Size Vừa (M)', price: 60000 }],
    });
    setIsProductModalOpen(true);
  };

  const handleOpenEditProduct = (product: ProductItem) => {
    activeProductModalRef.current = product.id;
    setEditingProduct(product);
    setProductForm({
      name: product.name,
      slug: product.slug,
      categoryId: product.categoryId,
      price: product.price,
      active: product.active,
      imageId: product.imageId || '',
      imageUrl: product.imageUrl || '',
      variants:
        product.variants && product.variants.length > 0
          ? [...product.variants]
          : [{ id: `var_${product.id}_m`, name: 'Size Vừa (M)', price: product.price }],
    });
    setIsProductModalOpen(true);

    // Hydrate full variant/image detail from C08 endpoint if backend is live
    void apiRequest<{
      id: string;
      name: string;
      slug: string;
      categoryId: string;
      active: boolean;
      version: number;
      imageId?: string | null;
      imageUrl?: string | null;
      variants?: ProductVariant[];
    }>(`/api/v1/catalog/admin/products/${product.id}`, { silent: true }).then(detail => {
      if (!detail.ok || !detail.data || activeProductModalRef.current !== product.id) return;
      const d = detail.data;
      const nextVariants =
        Array.isArray(d.variants) && d.variants.length > 0
          ? d.variants
          : [{ id: `var_${d.id}_m`, name: 'Size Vừa (M)', price: product.price }];
      const minPrice = Math.min(...nextVariants.map(v => v.price || 0)) || product.price;
      setEditingProduct(prev => (prev && prev.id === product.id ? { ...prev, version: d.version } : prev));
      setProductForm(prev => ({
        ...prev,
        name: d.name || prev.name,
        slug: d.slug || prev.slug,
        categoryId: d.categoryId || prev.categoryId,
        active: typeof d.active === 'boolean' ? d.active : prev.active,
        price: minPrice,
        imageId: d.imageId ?? prev.imageId,
        imageUrl: d.imageUrl ?? prev.imageUrl,
        variants: nextVariants,
      }));
    });
  };

  const handleProductImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploadingProductImage(true);
    const reader = new FileReader();
    reader.onload = async ev => {
      const base64Data = ev.target?.result as string;
      try {
        const res = await apiRequest<{
          mediaId: string;
          driveFileId: string;
          publicUrl: string;
        }>('/api/v1/cms/media/upload-drive', {
          method: 'POST',
          csrfToken,
          body: {
            fileName: file.name,
            contentType: file.type || 'image/webp',
            base64Data,
            alt: productForm.name || file.name,
            source: 'Catalog Product Upload',
          },
        });

        if (res.ok && res.data?.publicUrl) {
          setProductForm(prev => ({
            ...prev,
            imageId: res.data!.mediaId,
            imageUrl: res.data!.publicUrl,
          }));
          notify(`Đã lưu ảnh món lên Google Drive: ${file.name}`, 'success');
        } else {
          setProductForm(prev => ({
            ...prev,
            imageUrl: base64Data,
          }));
          notify('Đã cập nhật ảnh món cục bộ', 'info');
        }
      } catch {
        setProductForm(prev => ({
          ...prev,
          imageUrl: base64Data,
        }));
        notify('Đã cập nhật ảnh xem trước', 'info');
      } finally {
        setIsUploadingProductImage(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productForm.name.trim()) {
      notify('Vui lòng nhập tên món đồ uống.', 'error');
      return;
    }

    const cleanSlug = productForm.slug.trim() || slugify(productForm.name);
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(cleanSlug)) {
      notify('Đường dẫn (slug) không hợp lệ. Chỉ dùng chữ thường không dấu, số và dấu gạch nối.', 'error');
      return;
    }

    const categoryId = productForm.categoryId || categories[0]?.id || 'cat_1';
    const isEdit = !!editingProduct;

    const payload = {
      productId: isEdit ? editingProduct.id : null,
      expectedVersion: isEdit ? editingProduct.version : null,
      name: productForm.name.trim(),
      slug: cleanSlug,
      categoryId,
      active: productForm.active,
      imageId: productForm.imageId.trim() || null,
      imageUrl: productForm.imageUrl.trim() || null,
      variants: productForm.variants.map((v, i) => ({
        id: v.id || `var_${Date.now()}_${i}`,
        name: v.name.trim() || `Biến thể ${i + 1}`,
        price: Number(v.price) || productForm.price,
      })),
    };

    try {
      const res = await apiRequest('/api/v1/catalog/admin/products', {
        method: 'POST',
        csrfToken,
        body: payload,
      });
      if (!res.ok) {
        notify(res.error?.message || 'Không thể lưu món trên máy chủ, đang cập nhật giao diện cục bộ.', 'info');
      }
    } catch {
      // Offline fallback
    }

    if (isEdit) {
      setProducts(prev =>
        prev.map(p =>
          p.id === editingProduct.id
            ? {
                ...p,
                name: productForm.name.trim(),
                slug: cleanSlug,
                categoryId,
                categoryName: categoryMap.get(categoryId) || 'Khác',
                price: Number(productForm.price),
                active: productForm.active,
                imageId: productForm.imageId.trim() || null,
                imageUrl: productForm.imageUrl.trim() || null,
                variants: payload.variants,
                version: p.version + 1,
              }
            : p
        )
      );
      notify(`Đã cập nhật món "${productForm.name}".`, 'success');
    } else {
      const newProd: ProductItem = {
        id: `prd_${Date.now()}`,
        name: productForm.name.trim(),
        slug: cleanSlug,
        categoryId,
        categoryName: categoryMap.get(categoryId) || 'Khác',
        price: Number(productForm.price),
        active: productForm.active,
        available: true,
        version: 1,
        imageId: productForm.imageId.trim() || null,
        imageUrl: productForm.imageUrl.trim() || null,
        variants: payload.variants,
        modifierGroups: INITIAL_MODIFIER_GROUPS,
      };
      setProducts(prev => [newProd, ...prev]);
      notify(`Đã thêm món "${productForm.name}" vào thực đơn.`, 'success');
    }

    activeProductModalRef.current = null;
    setIsProductModalOpen(false);
  };

  // 1-Tap Availability Switch (C04)
  const handleQuickToggleAvailability = async (product: ProductItem, nextAvailable: boolean) => {
    if (togglingAvailabilityId === product.id) return;

    const command: 'SUSPEND' | 'RESUME' = nextAvailable ? 'RESUME' : 'SUSPEND';
    const defaultReason = nextAvailable
      ? 'Mở bán lại nhanh từ quản trị thực đơn'
      : 'Tạm ngưng phục vụ từ quản trị thực đơn';

    const payload = {
      command,
      targetType: 'PRODUCT' as const,
      targetId: product.id,
      expectedVersion: product.version,
      reason: defaultReason,
      resumeAt: null,
    };

    setTogglingAvailabilityId(product.id);
    try {
      const res = await apiRequest<{ version?: number }>(
        '/api/v1/catalog/admin/availability-commands',
        {
          method: 'POST',
          csrfToken,
          idempotencyKey: true,
          body: payload,
        }
      );

      if (!res.ok) {
        if (res.status === 409) {
          void loadData();
        }
        notify(res.error?.message || 'Không thể thay đổi trạng thái bán món.', 'error');
        return;
      }

      const nextVer = typeof res.data?.version === 'number' ? res.data.version : product.version + 1;
      setProducts(prev =>
        prev.map(p =>
          p.id === product.id
            ? {
                ...p,
                available: nextAvailable,
                suspendedReason: nextAvailable ? undefined : defaultReason,
                version: nextVer,
              }
            : p
        )
      );

      notify(
        nextAvailable
          ? `Đã mở bán lại món "${product.name}".`
          : `Đã tạm ngưng món "${product.name}".`,
        nextAvailable ? 'success' : 'info'
      );
    } finally {
      setTogglingAvailabilityId(null);
    }
  };

  // Availability Modal (C04 with custom reason & optional schedule)
  const handleOpenAvailability = (product: ProductItem) => {
    const isCurrentlyAvailable = product.available;
    setAvailabilityModal({
      open: true,
      product,
      command: isCurrentlyAvailable ? 'SUSPEND' : 'RESUME',
      reason: isCurrentlyAvailable
        ? product.suspendedReason || 'Tạm hết nguyên liệu tươi chất lượng cao'
        : 'Đã hoàn tất kiểm tra và khôi phục nguyên liệu phục vụ',
      resumeAt: '',
    });
  };

  const handleConfirmAvailability = async (e: React.FormEvent) => {
    e.preventDefault();
    const { product, command, reason, resumeAt } = availabilityModal;
    if (!product) return;

    if (!reason.trim()) {
      notify('Vui lòng nhập lý do điều chỉnh trạng thái mở bán.', 'error');
      return;
    }

    let formattedResumeAt: string | null = null;
    if (command === 'SUSPEND' && resumeAt) {
      try {
        const d = new Date(resumeAt);
        if (!isNaN(d.getTime())) {
          formattedResumeAt = d.toISOString();
        }
      } catch {
        formattedResumeAt = null;
      }
    }

    const payload = {
      command,
      targetType: 'PRODUCT' as const,
      targetId: product.id,
      expectedVersion: product.version,
      reason: reason.trim(),
      resumeAt: command === 'RESUME' ? null : formattedResumeAt,
    };

    const res = await apiRequest<{ version?: number }>('/api/v1/catalog/admin/availability-commands', {
      method: 'POST',
      csrfToken,
      idempotencyKey: true,
      body: payload,
    });
    if (!res.ok) {
      if (res.status === 409) void loadData();
      notify(res.error?.message || 'Không thể thay đổi trạng thái bán món.', 'error');
      return;
    }

    const nextAvailable = command === 'RESUME';
    const nextVer = typeof res.data?.version === 'number' ? res.data.version : product.version + 1;
    setProducts(prev =>
      prev.map(p =>
        p.id === product.id
          ? {
              ...p,
              available: nextAvailable,
              suspendedReason: nextAvailable ? undefined : reason.trim(),
              version: nextVer,
            }
          : p
      )
    );

    notify(
      nextAvailable
        ? `Đã mở bán lại món "${product.name}".`
        : `Đã tạm ngưng bán món "${product.name}". Các đơn hàng liên quan sẽ được thông báo.`,
      nextAvailable ? 'success' : 'info'
    );

    setAvailabilityModal(prev => ({ ...prev, open: false, product: null }));
  };

  // Product Delete / Archive
  const handleDeleteProduct = (product: ProductItem) => {
    setDeleteConfirm({
      open: true,
      type: 'product',
      id: product.id,
      name: product.name,
    });
  };

  // ==========================================
  // 6. CATEGORY ACTIONS (C07)
  // ==========================================

  const handleOpenCreateCategory = () => {
    setEditingCategory(null);
    setCategoryForm({
      name: '',
      slug: '',
      sortOrder: categories.length + 1,
      active: true,
    });
    setIsCategoryModalOpen(true);
  };

  const handleOpenEditCategory = (cat: CategoryItem) => {
    setEditingCategory(cat);
    setCategoryForm({
      name: cat.name,
      slug: cat.slug,
      sortOrder: cat.sortOrder,
      active: cat.active,
    });
    setIsCategoryModalOpen(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!categoryForm.name.trim()) {
      notify('Vui lòng nhập tên danh mục.', 'error');
      return;
    }

    const cleanSlug = categoryForm.slug.trim() || slugify(categoryForm.name);
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(cleanSlug)) {
      notify('Đường dẫn danh mục (slug) không hợp lệ.', 'error');
      return;
    }

    const isEdit = !!editingCategory;
    const payload = {
      categoryId: isEdit ? editingCategory.id : null,
      expectedVersion: isEdit ? editingCategory.version : null,
      name: categoryForm.name.trim(),
      slug: cleanSlug,
      sortOrder: Number(categoryForm.sortOrder) || 1,
      active: categoryForm.active,
    };

    const res = await apiRequest('/api/v1/catalog/admin/categories', {
      method: 'POST',
      csrfToken,
      body: payload,
    });
    if (!res.ok) {
      notify(res.error?.message || 'Không thể lưu danh mục.', 'error');
      return;
    }

    if (isEdit) {
      setCategories(prev =>
        prev.map(c =>
          c.id === editingCategory.id
            ? {
                ...c,
                name: categoryForm.name.trim(),
                slug: cleanSlug,
                sortOrder: Number(categoryForm.sortOrder),
                active: categoryForm.active,
                version: c.version + 1,
              }
            : c
        )
      );
      notify(`Đã cập nhật danh mục "${categoryForm.name}".`, 'success');
    } else {
      const newCat: CategoryItem = {
        id: `cat_${Date.now()}`,
        name: categoryForm.name.trim(),
        slug: cleanSlug,
        sortOrder: Number(categoryForm.sortOrder),
        active: categoryForm.active,
        version: 1,
      };
      setCategories(prev => [...prev, newCat].sort((a, b) => a.sortOrder - b.sortOrder));
      notify(`Đã tạo danh mục "${categoryForm.name}".`, 'success');
    }

    setIsCategoryModalOpen(false);
  };

  const handleDeleteCategory = (cat: CategoryItem) => {
    const associatedDrinksCount = products.filter(p => p.categoryId === cat.id).length;
    setDeleteConfirm({
      open: true,
      type: 'category',
      id: cat.id,
      name: cat.name,
      meta: { count: associatedDrinksCount },
    });
  };

  // ==========================================
  // 7. MODIFIERS & TOPPING GROUPS (C03)
  // ==========================================

  const handleOpenModifierModal = (product: ProductItem | null) => {
    if (product) {
      activeModifierModalRef.current = product.id;
      const groups =
        product.modifierGroups && product.modifierGroups.length > 0
          ? JSON.parse(JSON.stringify(product.modifierGroups))
          : JSON.parse(JSON.stringify(modifierTemplates));
      setModifierModal({
        open: true,
        product,
        groups,
      });

      void apiRequest<{ version: number; modifierGroups?: ModifierGroup[] }>(
        `/api/v1/catalog/admin/products/${product.id}`,
        { silent: true }
      ).then(detail => {
        if (!detail.ok || !detail.data || activeModifierModalRef.current !== product.id) return;
        const d = detail.data;
        if (Array.isArray(d.modifierGroups) && d.modifierGroups.length > 0) {
          setModifierModal(prev =>
            prev.open && prev.product?.id === product.id
              ? {
                  ...prev,
                  product: { ...prev.product, version: d.version },
                  groups: JSON.parse(JSON.stringify(d.modifierGroups)),
                }
              : prev
          );
        }
      });
    } else {
      activeModifierModalRef.current = null;
      setModifierModal({
        open: true,
        product: null,
        groups: JSON.parse(JSON.stringify(modifierTemplates)),
      });
    }
  };

  const handleAddModifierGroup = () => {
    const newGroup: ModifierGroup = {
      id: `grp_${Date.now()}`,
      name: 'Nhóm tùy chọn mới',
      minSelections: 0,
      maxSelections: 1,
      options: [
        {
          id: `opt_${Date.now()}_1`,
          name: 'Tùy chọn mặc định',
          surcharge: 0,
          isDefault: true,
          active: true,
        },
      ],
    };
    setModifierModal(prev => ({
      ...prev,
      groups: [...prev.groups, newGroup],
    }));
  };

  const handleUpdateGroupMeta = (
    groupIndex: number,
    field: 'name' | 'minSelections' | 'maxSelections',
    val: string | number
  ) => {
    setModifierModal(prev => {
      const nextGroups = [...prev.groups];
      nextGroups[groupIndex] = {
        ...nextGroups[groupIndex],
        [field]: field === 'name' ? String(val) : Math.max(0, parseInt(String(val), 10) || 0),
      };
      return { ...prev, groups: nextGroups };
    });
  };

  const handleDeleteGroup = (groupIndex: number) => {
    setModifierModal(prev => {
      const nextGroups = prev.groups.filter((_, i) => i !== groupIndex);
      return { ...prev, groups: nextGroups };
    });
  };

  const handleAddOptionToGroup = (groupIndex: number) => {
    setModifierModal(prev => {
      const nextGroups = [...prev.groups];
      const targetGroup = nextGroups[groupIndex];
      const newOption: ModifierOption = {
        id: `opt_${Date.now()}_${targetGroup.options.length + 1}`,
        name: 'Tùy chọn thêm',
        surcharge: 0,
        isDefault: false,
        active: true,
      };
      targetGroup.options = [...targetGroup.options, newOption];
      return { ...prev, groups: nextGroups };
    });
  };

  const handleUpdateOption = (
    groupIndex: number,
    optionIndex: number,
    field: keyof ModifierOption,
    val: string | number | boolean
  ) => {
    setModifierModal(prev => {
      const nextGroups = [...prev.groups];
      const group = nextGroups[groupIndex];
      const opts = [...group.options];
      const currentOpt = { ...opts[optionIndex] };

      if (field === 'isDefault') {
        const isDefaultVal = !!val;
        currentOpt.isDefault = isDefaultVal;
        if (isDefaultVal) {
          currentOpt.surcharge = 0;
          currentOpt.active = true;
          if (group.maxSelections <= 1) {
            opts.forEach((o, idx) => {
              if (idx !== optionIndex) opts[idx] = { ...o, isDefault: false };
            });
          }
        }
      } else if (field === 'surcharge') {
        const num = Math.max(0, parseInt(String(val), 10) || 0);
        currentOpt.surcharge = num;
        if (num > 0) {
          currentOpt.isDefault = false;
        }
      } else if (field === 'active') {
        currentOpt.active = Boolean(val);
      } else if (field === 'name' || field === 'id') {
        currentOpt[field] = String(val);
      }

      opts[optionIndex] = currentOpt;
      group.options = opts;
      return { ...prev, groups: nextGroups };
    });
  };

  const handleDeleteOption = (groupIndex: number, optionIndex: number) => {
    setModifierModal(prev => {
      const nextGroups = [...prev.groups];
      nextGroups[groupIndex].options = nextGroups[groupIndex].options.filter(
        (_, i) => i !== optionIndex
      );
      return { ...prev, groups: nextGroups };
    });
  };

  const handleSaveModifiers = async () => {
    const { product, groups } = modifierModal;

    for (const group of groups) {
      if (!group.name.trim()) {
        notify('Vui lòng điền đầy đủ tên nhóm tùy chọn.', 'error');
        return;
      }
      if (group.minSelections > group.maxSelections) {
        notify(`Nhóm "${group.name}": Số lượng tối thiểu không được lớn hơn tối đa.`, 'error');
        return;
      }
      if (group.options.length < group.minSelections) {
        notify(`Nhóm "${group.name}": Cần tối thiểu ${group.minSelections} tùy chọn.`, 'error');
        return;
      }
      for (const opt of group.options) {
        if (!opt.name.trim()) {
          notify(`Nhóm "${group.name}": Tùy chọn không được để trống tên.`, 'error');
          return;
        }
        if (opt.isDefault && opt.surcharge > 0) {
          notify(
            `Nhóm "${group.name}" - Tùy chọn "${opt.name}": Tùy chọn mặc định phụ thu phải bằng 0 ₫.`,
            'error'
          );
          return;
        }
      }
    }

    if (product) {
      const res = await apiRequest(`/api/v1/catalog/admin/products/${product.id}/modifier-groups`, {
        method: 'PUT',
        csrfToken,
        body: {
          expectedVersion: product.version,
          groups,
        },
      });
      if (!res.ok) {
        if (res.status === 409) void loadData();
        notify(res.error?.message || 'Không thể cập nhật nhóm tùy chọn.', 'error');
        return;
      }

      setProducts(prev =>
        prev.map(p =>
          p.id === product.id
            ? { ...p, modifierGroups: groups, version: p.version + 1 }
            : p
        )
      );
      notify(`Đã cập nhật nhóm tùy chọn cho món "${product.name}".`, 'success');
    } else {
      setModifierTemplates(groups);
      notify('Đã cập nhật danh mục nhóm tùy chọn mẫu chung.', 'success');
    }

    activeModifierModalRef.current = null;
    setModifierModal(prev => ({ ...prev, open: false }));
  };

  // ==========================================
  // 8. GENERIC DELETE CONFIRMATION HANDLER
  // ==========================================

  const handleExecuteDelete = () => {
    const { type, id, name } = deleteConfirm;

    if (type === 'product') {
      setProducts(prev => prev.filter(p => p.id !== id));
      notify(`Đã chuyển món "${name}" vào mục lưu trữ.`, 'info');
    } else if (type === 'category') {
      setCategories(prev => prev.filter(c => c.id !== id));
      notify(`Đã xóa danh mục "${name}".`, 'info');
    }

    setDeleteConfirm({ open: false, type: 'product', id: '', name: '' });
  };

  // ==========================================
  // 9. RENDER
  // ==========================================

  const modalCardClass =
    'bg-white dark:bg-[#1C1A18] rounded-2xl w-full p-6 space-y-5 border border-swiss-border shadow-[0_24px_64px_rgba(17,22,20,0.18)] dark:shadow-[0_24px_64px_rgba(0,0,0,0.55)] animate-fade-up';
  const inputClass =
    'w-full px-3 py-2 bg-swiss-canvas dark:bg-[#262421] rounded-xl border border-swiss-border text-swiss-dark text-sm placeholder:text-swiss-secondary/70 focus:outline-none focus:border-swiss-dark transition-colors duration-150';
  const labelClass = 'block text-xs font-medium text-swiss-dark mb-1';
  const secondaryBtnClass =
    'px-4 py-2 rounded-xl text-xs font-medium text-swiss-dark bg-swiss-canvas dark:bg-[#262421] hover:bg-swiss-sand dark:hover:bg-[#2E2B27] border border-swiss-border transition-colors duration-150';
  const primaryBtnClass =
    'px-4 py-2 rounded-xl bg-swiss-dark hover:bg-swiss-pine dark:bg-[#EFE9DE] dark:hover:bg-[#F7F3EC] text-white dark:text-[#161513] text-xs font-medium flex items-center justify-center gap-2 transition-colors duration-150';

  return (
    <div className="space-y-6">
      {internalToast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl border text-xs font-medium flex items-center gap-3 shadow-[0_8px_24px_rgba(17,22,20,0.12)] animate-fade-up ${
            internalToast.type === 'error'
              ? 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/90 dark:text-rose-200 dark:border-rose-800'
              : internalToast.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/90 dark:text-emerald-200 dark:border-emerald-800'
              : 'bg-white dark:bg-[#262421] text-swiss-dark border-swiss-border'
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

      {/* Top Header & Navigation */}
      <div className="ux ux-card space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-brand text-2xl sm:text-[28px] leading-tight text-swiss-dark font-normal tracking-[-0.01em]">
              Thực đơn & tùy chọn món
            </h1>
            <p className="text-sm text-swiss-secondary">
              Quản lý món đồ uống, giá bán theo kích cỡ, nhóm topping và trạng thái mở bán trên quầy lẫn trực tuyến
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setRefreshKey(k => k + 1)}
              disabled={loading}
              aria-label="Làm mới dữ liệu thực đơn"
              title="Làm mới dữ liệu"
              className="h-10 w-10 grid place-items-center rounded-xl border border-swiss-border bg-swiss-canvas dark:bg-[#262421] hover:bg-swiss-sand text-swiss-secondary hover:text-swiss-dark transition-colors duration-150 disabled:opacity-50"
            >
              <RefreshCw
                className={`w-4 h-4 ${loading ? 'animate-spin text-swiss-pine' : ''}`}
                strokeWidth={1.5}
              />
            </button>

            {activeTab === 'products' && (
              <button type="button" onClick={handleOpenCreateProduct} className={primaryBtnClass}>
                <Plus className="w-4 h-4" strokeWidth={1.5} />
                <span>Thêm món mới</span>
              </button>
            )}

            {activeTab === 'categories' && (
              <button type="button" onClick={handleOpenCreateCategory} className={primaryBtnClass}>
                <Plus className="w-4 h-4" strokeWidth={1.5} />
                <span>Thêm danh mục</span>
              </button>
            )}

            {activeTab === 'modifiers' && (
              <button type="button" onClick={() => handleOpenModifierModal(null)} className={primaryBtnClass}>
                <Sliders className="w-4 h-4" strokeWidth={1.5} />
                <span>Sửa nhóm mẫu topping</span>
              </button>
            )}
          </div>
        </div>

        {/* Sub-bar: Lucian Sliding Tabs + Live Summary */}
        <div className="pt-4 border-t border-swiss-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <LucianSlidingTabs
              ariaLabel="Phân hệ quản lý thực đơn"
              value={activeTab}
              onChange={setActiveTab}
              tabs={[
                { id: 'products', label: 'Món & thực đơn' },
                { id: 'categories', label: 'Danh mục' },
                { id: 'modifiers', label: 'Topping & tùy chọn' },
              ]}
            />
          </div>

          <div className="text-xs text-swiss-secondary tabular-nums shrink-0">
            {stats.total} món · {stats.available} đang bán · {stats.suspended} tạm ngưng
          </div>
        </div>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => {
            setActiveTab('products');
            setAvailabilityFilter('ALL');
          }}
          className={`text-left bg-white dark:bg-[#1C1A18] rounded-2xl p-4 border transition-colors duration-150 ${
            activeTab === 'products' && availabilityFilter === 'ALL'
              ? 'border-swiss-dark/40'
              : 'border-swiss-border hover:border-swiss-dark/25'
          }`}
        >
          <span className="text-xs text-swiss-secondary block">Tổng số món</span>
          <div className="flex items-baseline justify-between gap-2 mt-2">
            <span className="font-brand text-2xl sm:text-[28px] leading-none text-swiss-dark tabular-nums">
              {stats.total}
            </span>
            <span className="text-xs text-swiss-secondary tabular-nums">
              {stats.totalCategories} danh mục
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('products');
            setAvailabilityFilter(prev => (prev === 'AVAILABLE' ? 'ALL' : 'AVAILABLE'));
          }}
          className={`text-left bg-white dark:bg-[#1C1A18] rounded-2xl p-4 border transition-colors duration-150 ${
            availabilityFilter === 'AVAILABLE'
              ? 'border-emerald-500/60 bg-emerald-50/40 dark:bg-emerald-950/20'
              : 'border-swiss-border hover:border-swiss-dark/25'
          }`}
        >
          <span className="text-xs text-emerald-800 dark:text-emerald-300 block">Đang mở bán</span>
          <div className="flex items-baseline justify-between gap-2 mt-2">
            <span className="font-brand text-2xl sm:text-[28px] leading-none text-emerald-700 dark:text-emerald-300 tabular-nums">
              {stats.available}
            </span>
            <span className="text-xs text-emerald-800 dark:text-emerald-300">Sẵn sàng phục vụ</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('products');
            setAvailabilityFilter(prev => (prev === 'SUSPENDED' ? 'ALL' : 'SUSPENDED'));
          }}
          className={`text-left bg-white dark:bg-[#1C1A18] rounded-2xl p-4 border transition-colors duration-150 ${
            availabilityFilter === 'SUSPENDED'
              ? 'border-rose-400/70 bg-rose-50/40 dark:bg-rose-950/20'
              : 'border-swiss-border hover:border-swiss-dark/25'
          }`}
        >
          <span className="text-xs text-rose-800 dark:text-rose-300 block">Tạm ngưng bán</span>
          <div className="flex items-baseline justify-between gap-2 mt-2">
            <span className="font-brand text-2xl sm:text-[28px] leading-none text-rose-700 dark:text-rose-300 tabular-nums">
              {stats.suspended}
            </span>
            <span className="text-xs text-swiss-secondary">
              {stats.suspended > 0 ? 'Nhấn để lọc' : 'Không có món ẩn'}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('categories')}
          className={`text-left bg-white dark:bg-[#1C1A18] rounded-2xl p-4 border transition-colors duration-150 ${
            activeTab === 'categories'
              ? 'border-swiss-dark/40'
              : 'border-swiss-border hover:border-swiss-dark/25'
          }`}
        >
          <span className="text-xs text-swiss-secondary block">Danh mục & nhóm mẫu</span>
          <div className="flex items-baseline justify-between gap-2 mt-2">
            <span className="font-brand text-2xl sm:text-[28px] leading-none text-swiss-dark tabular-nums">
              {stats.totalCategories}
            </span>
            <span className="text-xs text-swiss-secondary tabular-nums">
              {modifierTemplates.length} nhóm topping
            </span>
          </div>
        </button>
      </div>

      {/* ======================================================== */}
      {/* TAB 1: PRODUCT LIST & MANAGEMENT (C01, C02, C04)         */}
      {/* ======================================================== */}
      {activeTab === 'products' && (
        <div className="space-y-4">
          {/* Controls: Search, Category Filter Chips, Availability & View Mode */}
          <div className="bg-white dark:bg-[#1C1A18] rounded-2xl p-4 border border-swiss-border space-y-3">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              {/* Search */}
              <div className="relative flex-1 min-w-0">
                <Search
                  className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-swiss-secondary pointer-events-none"
                  strokeWidth={1.5}
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Tìm theo tên món, đường dẫn hoặc danh mục"
                  className="w-full pl-9 pr-8 py-2 bg-swiss-canvas dark:bg-[#262421] rounded-xl border border-swiss-border text-sm text-swiss-dark placeholder:text-swiss-secondary/70 focus:outline-none focus:border-swiss-dark transition-colors duration-150"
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

              {/* Availability Filter & View toggle */}
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <div className="flex items-center bg-swiss-canvas dark:bg-[#262421] rounded-xl p-1 border border-swiss-border text-xs">
                  <button
                    type="button"
                    onClick={() => setAvailabilityFilter('ALL')}
                    className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors duration-150 ${
                      availabilityFilter === 'ALL'
                        ? 'bg-white dark:bg-[#2E2B27] text-swiss-dark'
                        : 'text-swiss-secondary hover:text-swiss-dark'
                    }`}
                  >
                    Tất cả
                  </button>
                  <button
                    type="button"
                    onClick={() => setAvailabilityFilter('AVAILABLE')}
                    className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors duration-150 ${
                      availabilityFilter === 'AVAILABLE'
                        ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'text-swiss-secondary hover:text-swiss-dark'
                    }`}
                  >
                    Đang bán
                  </button>
                  <button
                    type="button"
                    onClick={() => setAvailabilityFilter('SUSPENDED')}
                    className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors duration-150 ${
                      availabilityFilter === 'SUSPENDED'
                        ? 'bg-rose-50 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                        : 'text-swiss-secondary hover:text-swiss-dark'
                    }`}
                  >
                    Tạm ngưng
                  </button>
                </div>

                {/* View switcher */}
                <div
                  className="flex items-center bg-swiss-canvas dark:bg-[#262421] rounded-xl p-1 border border-swiss-border"
                  role="group"
                  aria-label="Chế độ hiển thị sản phẩm"
                >
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors duration-150 ${
                      viewMode === 'grid'
                        ? 'bg-white dark:bg-[#2E2B27] text-swiss-dark'
                        : 'text-swiss-secondary hover:text-swiss-dark'
                    }`}
                    title="Dạng lưới ảnh món"
                  >
                    <Grid className="w-4 h-4" strokeWidth={1.5} />
                    <span className="hidden sm:inline">Thẻ ảnh</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('table')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors duration-150 ${
                      viewMode === 'table'
                        ? 'bg-white dark:bg-[#2E2B27] text-swiss-dark'
                        : 'text-swiss-secondary hover:text-swiss-dark'
                    }`}
                    title="Dạng bảng chi tiết"
                  >
                    <List className="w-4 h-4" strokeWidth={1.5} />
                    <span className="hidden sm:inline">Bảng</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Category Filter Chips */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
              <span className="text-xs text-swiss-secondary shrink-0">Danh mục</span>
              <button
                type="button"
                onClick={() => setSelectedCategoryFilter('ALL')}
                className={`px-3 py-1 rounded-lg text-xs shrink-0 font-medium transition-colors duration-150 border ${
                  selectedCategoryFilter === 'ALL'
                    ? 'bg-swiss-pine text-white border-swiss-pine'
                    : 'bg-swiss-canvas dark:bg-[#262421] hover:bg-swiss-sand text-swiss-secondary border-swiss-border'
                }`}
              >
                Tất cả ({categoryCounts['ALL'] || 0})
              </button>
              {categories.map(cat => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategoryFilter(cat.id)}
                  className={`px-3 py-1 rounded-lg text-xs shrink-0 font-medium transition-colors duration-150 border tabular-nums ${
                    selectedCategoryFilter === cat.id
                      ? 'bg-swiss-pine text-white border-swiss-pine'
                      : 'bg-swiss-canvas dark:bg-[#262421] hover:bg-swiss-sand text-swiss-secondary border-swiss-border'
                  }`}
                >
                  {cat.name} ({categoryCounts[cat.id] || 0})
                </button>
              ))}
            </div>
          </div>

          {/* Product List Content */}
          {filteredProducts.length === 0 ? (
            <div className="bg-white dark:bg-[#1C1A18] rounded-2xl border border-swiss-border p-12 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-swiss-canvas dark:bg-[#262421] border border-swiss-border text-swiss-secondary flex items-center justify-center mx-auto">
                <Coffee className="w-5 h-5" strokeWidth={1.5} />
              </div>
              <h3 className="font-brand text-lg text-swiss-dark font-normal">
                Không tìm thấy món phù hợp
              </h3>
              <p className="text-xs text-swiss-secondary max-w-sm mx-auto">
                Thử điều chỉnh lại từ khóa tìm kiếm hoặc bỏ bớt bộ lọc danh mục đang chọn
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategoryFilter('ALL');
                  setAvailabilityFilter('ALL');
                }}
                className={primaryBtnClass + ' mx-auto'}
              >
                Xóa bộ lọc
              </button>
            </div>
          ) : viewMode === 'grid' ? (
            /* Visual-First Grid View */
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredProducts.map(item => {
                const catName = categoryMap.get(item.categoryId) || 'Khác';
                const variantCount = item.variants?.length || 1;
                return (
                  <article
                    key={item.id}
                    className={`bg-white dark:bg-[#1C1A18] rounded-2xl border overflow-hidden flex flex-col justify-between transition-colors duration-150 ${
                      item.available
                        ? 'border-swiss-border hover:border-swiss-dark/30'
                        : 'border-rose-200/80 dark:border-rose-800/40'
                    }`}
                  >
                    {/* Visual Product Photo Header */}
                    <div className="relative aspect-[16/10] bg-swiss-canvas dark:bg-[#262421] border-b border-swiss-border overflow-hidden">
                      <ProductThumbnail
                        imageUrl={item.imageUrl}
                        name={item.name}
                        categoryName={catName}
                        size="card"
                      />

                      <span className="absolute top-3 left-3 inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-medium bg-white/95 dark:bg-[#1C1A18]/95 text-swiss-dark border border-swiss-border">
                        {catName}
                      </span>

                      <span
                        className={`absolute top-3 right-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border ${
                          item.available
                            ? 'bg-white/95 dark:bg-[#1C1A18]/95 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-700/50'
                            : 'bg-rose-50/95 dark:bg-[#1C1A18]/95 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-700/50'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            item.available ? 'bg-emerald-600 dark:bg-emerald-400' : 'bg-rose-600 dark:bg-rose-400'
                          }`}
                        />
                        <span>{item.available ? 'Đang bán' : 'Tạm ngưng'}</span>
                      </span>
                    </div>

                    {/* Card Body */}
                    <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                      <div className="space-y-1">
                        <h3 className="text-base font-medium text-swiss-dark leading-snug">
                          {item.name}
                        </h3>
                        <p className="text-xs text-swiss-secondary font-mono truncate tabular-nums">
                          /{item.slug} · v{item.version}
                        </p>
                      </div>

                      <div className="space-y-2">
                        <div className="pt-3 border-t border-swiss-border flex items-baseline justify-between gap-2">
                          <span className="text-xs text-swiss-secondary tabular-nums">
                            {variantCount > 1
                              ? `${variantCount} kích cỡ`
                              : item.variants?.[0]?.name || 'Size tiêu chuẩn'}
                          </span>
                          <span className="price text-base font-semibold text-swiss-dark tabular-nums">
                            {item.price.toLocaleString('vi-VN')} ₫
                          </span>
                        </div>

                        {!item.available && item.suspendedReason && (
                          <button
                            type="button"
                            onClick={() => handleOpenAvailability(item)}
                            className="w-full text-left text-xs text-rose-800 dark:text-rose-300 bg-rose-50/70 dark:bg-rose-950/30 p-2 rounded-xl border border-rose-200/80 dark:border-rose-800/40 hover:bg-rose-100/70 transition-colors duration-150 line-clamp-2"
                            title="Nhấn để chỉnh lý do hoặc hẹn giờ mở bán"
                          >
                            Lý do: {item.suspendedReason}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Card Footer: 1-Tap Stretchy Switch + Quick Actions */}
                    <div className="px-4 py-3 bg-swiss-canvas/60 dark:bg-[#262421]/60 border-t border-swiss-border flex items-center justify-between gap-2">
                      <LucianStretchySwitch
                        size="sm"
                        checked={item.available}
                        disabled={togglingAvailabilityId === item.id}
                        label={item.available ? 'Đang bán' : 'Tạm ngưng'}
                        ariaLabel={`Chuyển trạng thái mở bán cho ${item.name}`}
                        onChange={next => void handleQuickToggleAvailability(item, next)}
                      />

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleOpenAvailability(item)}
                          className="p-2 rounded-lg text-swiss-secondary hover:text-swiss-dark hover:bg-white dark:hover:bg-[#2E2B27] transition-colors duration-150"
                          title="Đặt lý do hoặc hẹn giờ mở bán"
                          aria-label={`Đặt lý do hoặc hẹn giờ mở bán cho ${item.name}`}
                        >
                          <Clock className="w-4 h-4" strokeWidth={1.5} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenModifierModal(item)}
                          className="p-2 rounded-lg text-swiss-secondary hover:text-swiss-dark hover:bg-white dark:hover:bg-[#2E2B27] transition-colors duration-150"
                          title="Cấu hình topping"
                          aria-label={`Cấu hình topping cho ${item.name}`}
                        >
                          <Sliders className="w-4 h-4" strokeWidth={1.5} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenEditProduct(item)}
                          className="p-2 rounded-lg text-swiss-secondary hover:text-swiss-dark hover:bg-white dark:hover:bg-[#2E2B27] transition-colors duration-150"
                          title="Chỉnh sửa thông tin món"
                          aria-label={`Chỉnh sửa ${item.name}`}
                        >
                          <Edit className="w-4 h-4" strokeWidth={1.5} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteProduct(item)}
                          className="p-2 rounded-lg text-rose-600 dark:text-rose-400 hover:text-rose-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors duration-150"
                          title="Lưu trữ hoặc xóa món"
                          aria-label={`Xóa ${item.name}`}
                        >
                          <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            /* Table View */
            <div className="bg-white dark:bg-[#1C1A18] rounded-2xl border border-swiss-border overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-swiss-canvas/70 dark:bg-[#262421] border-b border-swiss-border text-xs font-medium text-swiss-secondary">
                    <tr>
                      <th className="p-4 font-medium">Món đồ uống</th>
                      <th className="p-4 font-medium">Danh mục</th>
                      <th className="p-4 font-medium">Đơn giá cơ bản</th>
                      <th className="p-4 font-medium">Mở bán một chạm</th>
                      <th className="p-4 font-medium text-center">Tùy chọn topping</th>
                      <th className="p-4 font-medium text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-swiss-border">
                    {filteredProducts.map(item => {
                      const catName = categoryMap.get(item.categoryId) || 'Khác';
                      return (
                        <tr key={item.id} className="hover:bg-swiss-canvas/50 dark:hover:bg-[#262421]/60 transition-colors duration-150">
                          <td className="p-4">
                            <div className="flex items-center gap-3">
                              <div className="w-11 h-11 rounded-xl border border-swiss-border overflow-hidden shrink-0">
                                <ProductThumbnail
                                  imageUrl={item.imageUrl}
                                  name={item.name}
                                  categoryName={catName}
                                  size="thumb"
                                />
                              </div>
                              <div className="min-w-0">
                                <div className="text-sm font-medium text-swiss-dark">
                                  {item.name}
                                </div>
                                <div className="text-xs text-swiss-secondary font-mono tabular-nums">
                                  /{item.slug} · v{item.version}
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="p-4">
                            <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs bg-swiss-canvas dark:bg-[#262421] text-swiss-dark border border-swiss-border">
                              {catName}
                            </span>
                          </td>

                          <td className="p-4">
                            <span className="price text-sm text-swiss-dark font-medium tabular-nums">
                              {item.price.toLocaleString('vi-VN')} ₫
                            </span>
                            {item.variants && item.variants.length > 1 && (
                              <div className="text-xs text-swiss-secondary tabular-nums">
                                {item.variants.length} kích cỡ
                              </div>
                            )}
                          </td>

                          <td className="p-4">
                            <div className="space-y-1">
                              <div className="flex items-center gap-2">
                                <LucianStretchySwitch
                                  size="sm"
                                  checked={item.available}
                                  disabled={togglingAvailabilityId === item.id}
                                  label={item.available ? 'Đang mở bán' : 'Tạm ngưng'}
                                  ariaLabel={`Chuyển trạng thái mở bán cho ${item.name}`}
                                  onChange={next => void handleQuickToggleAvailability(item, next)}
                                />
                                <button
                                  type="button"
                                  onClick={() => handleOpenAvailability(item)}
                                  className="p-1.5 rounded-lg text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-canvas dark:hover:bg-[#2E2B27] transition-colors duration-150"
                                  title="Đặt lý do hoặc hẹn giờ mở bán"
                                >
                                  <Clock className="w-4 h-4" strokeWidth={1.5} />
                                </button>
                              </div>
                              {!item.available && item.suspendedReason && (
                                <p
                                  className="text-xs text-rose-700 dark:text-rose-300 max-w-xs truncate"
                                  title={item.suspendedReason}
                                >
                                  {item.suspendedReason}
                                </p>
                              )}
                            </div>
                          </td>

                          <td className="p-4 text-center">
                            <button
                              type="button"
                              onClick={() => handleOpenModifierModal(item)}
                              className="px-3 py-1.5 rounded-lg text-xs bg-swiss-canvas dark:bg-[#262421] hover:bg-swiss-sand text-swiss-dark border border-swiss-border inline-flex items-center gap-1.5 transition-colors duration-150 tabular-nums"
                            >
                              <Sliders className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                              <span>{item.modifierGroups?.length || 4} nhóm</span>
                            </button>
                          </td>

                          <td className="p-4 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => handleOpenEditProduct(item)}
                                className="p-2 rounded-lg text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-canvas dark:hover:bg-[#2E2B27] transition-colors duration-150"
                                title="Chỉnh sửa thông tin món"
                              >
                                <Edit className="w-4 h-4" strokeWidth={1.5} />
                              </button>

                              <button
                                type="button"
                                onClick={() => handleDeleteProduct(item)}
                                className="p-2 rounded-lg text-rose-600 dark:text-rose-400 hover:text-rose-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors duration-150"
                                title="Lưu trữ hoặc xóa món"
                              >
                                <Trash2 className="w-4 h-4" strokeWidth={1.5} />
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
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 2: CATEGORY MANAGEMENT (C07)                         */}
      {/* ======================================================== */}
      {activeTab === 'categories' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-[#1C1A18] rounded-2xl border border-swiss-border overflow-hidden">
            <div className="p-4 sm:p-6 border-b border-swiss-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-brand text-xl text-swiss-dark font-normal">
                  Danh mục thực đơn
                </h2>
                <p className="text-xs text-swiss-secondary mt-1">
                  Thứ tự sắp xếp quyết định vị trí tab danh mục trên ứng dụng khách hàng và màn hình thu ngân POS
                </p>
              </div>
              <button
                type="button"
                onClick={handleOpenCreateCategory}
                className={primaryBtnClass + ' self-start sm:self-auto'}
              >
                <Plus className="w-4 h-4" strokeWidth={1.5} />
                <span>Thêm danh mục mới</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-swiss-canvas/70 dark:bg-[#262421] border-b border-swiss-border text-xs font-medium text-swiss-secondary">
                  <tr>
                    <th className="p-4 w-20 text-center font-medium">Thứ tự</th>
                    <th className="p-4 font-medium">Tên danh mục</th>
                    <th className="p-4 font-medium">Đường dẫn</th>
                    <th className="p-4 font-medium">Số lượng món</th>
                    <th className="p-4 font-medium">Trạng thái</th>
                    <th className="p-4 font-medium text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-swiss-border">
                  {categories.map((cat, idx) => {
                    const count = products.filter(p => p.categoryId === cat.id).length;
                    return (
                      <tr key={cat.id} className="hover:bg-swiss-canvas/50 dark:hover:bg-[#262421]/60 transition-colors duration-150">
                        <td className="p-4 text-center font-mono font-medium text-swiss-dark tabular-nums">
                          #{cat.sortOrder || idx + 1}
                        </td>
                        <td className="p-4 text-sm text-swiss-dark font-medium">
                          {cat.name}
                        </td>
                        <td className="p-4 font-mono text-xs text-swiss-secondary">
                          /{cat.slug}
                        </td>
                        <td className="p-4">
                          <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-medium bg-swiss-sand dark:bg-[#262421] text-swiss-dark tabular-nums">
                            {count} món
                          </span>
                        </td>
                        <td className="p-4">
                          {cat.active ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-700/50">
                              <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" strokeWidth={1.5} />
                              <span>Đang hiển thị</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-swiss-canvas dark:bg-[#262421] text-swiss-secondary border border-swiss-border">
                              <span>Đang ẩn</span>
                            </span>
                          )}
                        </td>
                        <td className="p-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => handleOpenEditCategory(cat)}
                              className="px-3 py-1.5 rounded-lg bg-swiss-canvas dark:bg-[#262421] hover:bg-swiss-sand text-swiss-dark text-xs font-medium border border-swiss-border inline-flex items-center gap-1.5 transition-colors duration-150"
                            >
                              <Edit className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                              <span>Sửa</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCategory(cat)}
                              className="p-2 rounded-lg text-rose-600 dark:text-rose-400 hover:text-rose-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors duration-150"
                              title="Xóa danh mục"
                            >
                              <Trash2 className="w-4 h-4" strokeWidth={1.5} />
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
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 3: MODIFIERS & TOPPING GROUPS (C03)                  */}
      {/* ======================================================== */}
      {activeTab === 'modifiers' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-[#1C1A18] rounded-2xl border border-swiss-border p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-swiss-border">
              <div>
                <h2 className="font-brand text-xl text-swiss-dark font-normal">
                  Nhóm tùy chọn & phụ thu topping mẫu
                </h2>
                <p className="text-xs text-swiss-secondary mt-1">
                  Định nghĩa kích cỡ ly, độ ngọt, lượng đá và danh mục topping thủ công đi kèm
                </p>
              </div>

              <button
                type="button"
                onClick={() => handleOpenModifierModal(null)}
                className={primaryBtnClass + ' self-start sm:self-auto'}
              >
                <Plus className="w-4 h-4" strokeWidth={1.5} />
                <span>Chỉnh sửa nhóm topping</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4">
              {modifierTemplates.map(group => (
                <div
                  key={group.id}
                  className="bg-swiss-canvas/60 dark:bg-[#262421] rounded-2xl border border-swiss-border p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base text-swiss-dark font-medium">
                        {group.name}
                      </h3>
                      <p className="text-xs text-swiss-secondary font-mono tabular-nums mt-0.5">
                        Chọn tối thiểu {group.minSelections} · Tối đa {group.maxSelections}
                      </p>
                    </div>
                    <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs bg-white dark:bg-[#1C1A18] text-swiss-dark border border-swiss-border tabular-nums shrink-0">
                      {group.options.length} lựa chọn
                    </span>
                  </div>

                  <div className="space-y-2 pt-3 border-t border-swiss-border">
                    {group.options.map(opt => (
                      <div
                        key={opt.id}
                        className="flex items-center justify-between text-xs py-2 px-3 rounded-xl bg-white dark:bg-[#1C1A18] border border-swiss-border"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-medium text-swiss-dark truncate">{opt.name}</span>
                          {opt.isDefault && (
                            <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 shrink-0">
                              Mặc định
                            </span>
                          )}
                        </div>
                        <span className="price text-swiss-dark text-xs font-medium tabular-nums shrink-0 ml-2">
                          {opt.surcharge > 0 ? `+${opt.surcharge.toLocaleString('vi-VN')} ₫` : 'Miễn phí'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 1: PRODUCT CREATE / EDIT (C02)                     */}
      {/* ======================================================== */}
      {isProductModalOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
            <form
              onSubmit={handleSaveProduct}
              className={`${modalCardClass} max-w-lg max-h-[90vh] overflow-y-auto`}
            >
              <div className="flex justify-between items-center pb-3 border-b border-swiss-border">
                <div>
                  <span className="inline-block text-xs font-medium text-swiss-secondary mb-1">
                    {editingProduct ? 'Cập nhật thông tin món' : 'Tạo món mới'}
                  </span>
                  <h3 className="font-brand text-xl text-swiss-dark font-normal">
                    {editingProduct ? `Chỉnh sửa: ${editingProduct.name}` : 'Thêm món đồ uống vào thực đơn'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    activeProductModalRef.current = null;
                    setIsProductModalOpen(false);
                  }}
                  aria-label="Đóng cửa sổ"
                  className="p-2 rounded-lg text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-canvas dark:hover:bg-[#262421] transition-colors duration-150"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <label className={labelClass}>
                    Tên món đồ uống <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={productForm.name}
                    onChange={e => {
                      const newName = e.target.value;
                      setProductForm(prev => ({
                        ...prev,
                        name: newName,
                        slug: !editingProduct ? slugify(newName) : prev.slug,
                      }));
                    }}
                    placeholder="Ví dụ: Bạch Trà Shan Tuyết Ủ Lạnh 24H"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>
                    Đường dẫn slug <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={productForm.slug}
                    onChange={e => setProductForm({ ...productForm, slug: e.target.value })}
                    placeholder="bach-tra-shan-tuyet"
                    className={`${inputClass} font-mono`}
                  />
                  <p className="text-xs text-swiss-secondary mt-1">
                    Chỉ dùng chữ thường không dấu, số và dấu gạch nối cho địa chỉ /menu/ten-mon
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={labelClass}>
                      Danh mục phân loại <span className="text-rose-600">*</span>
                    </label>
                    <select
                      value={productForm.categoryId}
                      onChange={e => setProductForm({ ...productForm, categoryId: e.target.value })}
                      className={inputClass}
                    >
                      {categories.map(c => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className={labelClass}>
                      Đơn giá khởi điểm (VNĐ) <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="number"
                      required
                      min={0}
                      step={1000}
                      value={productForm.price}
                      onChange={e => {
                        const price = Number(e.target.value);
                        setProductForm(prev => {
                          const nextVariants = [...prev.variants];
                          if (nextVariants[0]) {
                            nextVariants[0] = { ...nextVariants[0], price };
                          }
                          return { ...prev, price, variants: nextVariants };
                        });
                      }}
                      className={`${inputClass} price font-medium tabular-nums`}
                    />
                  </div>
                </div>

                {/* Variants Section */}
                <div className="pt-3 border-t border-swiss-border">
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs font-medium text-swiss-dark tabular-nums">
                      Biến thể kích cỡ & đóng gói ({productForm.variants.length})
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setProductForm(prev => ({
                          ...prev,
                          variants: [
                            ...prev.variants,
                            {
                              id: `var_${Date.now()}_${prev.variants.length + 1}`,
                              name: `Size ${prev.variants.length === 1 ? 'Lớn (L)' : 'Đặc biệt'}`,
                              price: prev.price + 10000,
                            },
                          ],
                        }));
                      }}
                      className="px-3 py-1 rounded-lg bg-swiss-canvas dark:bg-[#262421] hover:bg-swiss-sand text-swiss-dark text-xs font-medium border border-swiss-border flex items-center gap-1 transition-colors duration-150"
                    >
                      <Plus className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                      <span>Thêm size</span>
                    </button>
                  </div>

                  <div className="space-y-2">
                    {productForm.variants.map((v, idx) => (
                      <div key={v.id || idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          placeholder="Tên size (M, L, Chai 350ml)"
                          value={v.name}
                          onChange={e => {
                            const val = e.target.value;
                            setProductForm(prev => {
                              const nextV = [...prev.variants];
                              nextV[idx] = { ...nextV[idx], name: val };
                              return { ...prev, variants: nextV };
                            });
                          }}
                          className={`flex-1 ${inputClass}`}
                        />
                        <input
                          type="number"
                          placeholder="Giá"
                          step={1000}
                          value={v.price}
                          onChange={e => {
                            const val = Number(e.target.value);
                            setProductForm(prev => {
                              const nextV = [...prev.variants];
                              nextV[idx] = { ...nextV[idx], price: val };
                              return { ...prev, variants: nextV };
                            });
                          }}
                          className={`w-32 px-3 py-2 bg-swiss-canvas dark:bg-[#262421] rounded-xl border border-swiss-border text-swiss-dark text-sm price font-medium tabular-nums focus:outline-none focus:border-swiss-dark`}
                        />
                        {productForm.variants.length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              setProductForm(prev => ({
                                ...prev,
                                variants: prev.variants.filter((_, i) => i !== idx),
                              }));
                            }}
                            className="p-2 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors duration-150"
                            title="Xóa biến thể"
                          >
                            <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Image Upload & Google Drive Link */}
                <div className="space-y-2 pt-2 border-t border-swiss-border">
                  <label className={labelClass}>Hình ảnh món (Google Drive)</label>

                  <div className="flex items-center gap-3">
                    {productForm.imageUrl ? (
                      <div className="relative w-16 h-16 rounded-xl overflow-hidden border border-swiss-border bg-swiss-canvas dark:bg-[#262421] flex-shrink-0">
                        <img
                          src={productForm.imageUrl}
                          alt="Xem trước ảnh món"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ) : (
                      <div className="w-16 h-16 rounded-xl border border-dashed border-swiss-border bg-swiss-canvas dark:bg-[#262421] flex flex-col items-center justify-center text-swiss-secondary flex-shrink-0">
                        <ImageIcon className="w-4 h-4" strokeWidth={1.5} />
                        <span className="text-xs mt-1">Trống</span>
                      </div>
                    )}

                    <div className="flex-1 min-w-0 space-y-1.5">
                      <input
                        type="file"
                        id="prod_img_file_input"
                        accept="image/*"
                        onChange={handleProductImageFileChange}
                        className="hidden"
                        disabled={isUploadingProductImage}
                      />
                      <label
                        htmlFor="prod_img_file_input"
                        className={`inline-flex items-center gap-2 px-3 py-2 bg-swiss-canvas dark:bg-[#262421] hover:bg-swiss-sand text-swiss-dark rounded-xl text-xs font-medium cursor-pointer transition-colors duration-150 border border-swiss-border ${
                          isUploadingProductImage ? 'opacity-50 pointer-events-none' : ''
                        }`}
                      >
                        <Upload className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                        <span>
                          {isUploadingProductImage ? 'Đang tải lên Google Drive' : 'Tải ảnh lên Google Drive'}
                        </span>
                      </label>

                      {productForm.imageUrl && (
                        <p className="text-xs text-emerald-700 dark:text-emerald-300 font-mono truncate">
                          {productForm.imageUrl}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="pt-1">
                    <span className="text-xs text-swiss-secondary block mb-1">
                      Mã media (tùy chọn)
                    </span>
                    <input
                      type="text"
                      value={productForm.imageId}
                      onChange={e => setProductForm({ ...productForm, imageId: e.target.value })}
                      placeholder="img_sen_vang_2026"
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                </div>

                {/* Active Toggle */}
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="checkbox"
                    id="prod_active_toggle"
                    checked={productForm.active}
                    onChange={e => setProductForm({ ...productForm, active: e.target.checked })}
                    className="w-4 h-4 rounded border-swiss-border text-swiss-pine cursor-pointer"
                  />
                  <label htmlFor="prod_active_toggle" className="text-xs text-swiss-dark font-medium cursor-pointer select-none">
                    Kích hoạt hiển thị trên hệ thống thực đơn
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-swiss-border">
                <button
                  type="button"
                  onClick={() => {
                    activeProductModalRef.current = null;
                    setIsProductModalOpen(false);
                  }}
                  className={secondaryBtnClass}
                >
                  Hủy bỏ
                </button>
                <button type="submit" className={primaryBtnClass}>
                  {editingProduct ? 'Lưu thay đổi' : 'Tạo món mới'}
                </button>
              </div>
            </form>
          </div>
        </ModalPortal>
      )}

      {/* ======================================================== */}
      {/* MODAL 2: AVAILABILITY COMMAND MODAL (C04)                */}
      {/* ======================================================== */}
      {availabilityModal.open && availabilityModal.product && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
            <form onSubmit={handleConfirmAvailability} className={`${modalCardClass} max-w-md`}>
              <div className="flex justify-between items-center pb-3 border-b border-swiss-border">
                <div className="flex items-center gap-3">
                  <div
                    className={`p-2 rounded-xl border ${
                      availabilityModal.command === 'SUSPEND'
                        ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-700/50'
                        : 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-700/50'
                    }`}
                  >
                    <AlertTriangle className="w-4 h-4" strokeWidth={1.5} />
                  </div>
                  <div>
                    <span className="text-xs text-swiss-secondary block">
                      Điều chỉnh trạng thái bán
                    </span>
                    <h3 className="font-brand text-lg text-swiss-dark font-normal">
                      {availabilityModal.command === 'SUSPEND' ? 'Tạm ngưng phục vụ' : 'Mở bán phục vụ trở lại'}
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setAvailabilityModal(prev => ({ ...prev, open: false, product: null }))
                  }
                  aria-label="Đóng cửa sổ"
                  className="p-2 rounded-lg text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-canvas dark:hover:bg-[#262421] transition-colors duration-150"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>

              <div className="space-y-4">
                <div className="p-3 rounded-xl bg-swiss-canvas dark:bg-[#262421] border border-swiss-border text-xs">
                  <span className="text-swiss-secondary block">Món đồ uống</span>
                  <p className="text-base text-swiss-dark font-medium mt-0.5">
                    {availabilityModal.product.name}
                  </p>
                  <span className="text-xs text-swiss-secondary font-mono tabular-nums">
                    {availabilityModal.product.id} · v{availabilityModal.product.version}
                  </span>
                </div>

                <div>
                  <label className={labelClass}>
                    Lý do điều chỉnh <span className="text-rose-600">*</span>
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={availabilityModal.reason}
                    onChange={e =>
                      setAvailabilityModal(prev => ({ ...prev, reason: e.target.value }))
                    }
                    placeholder={
                      availabilityModal.command === 'SUSPEND'
                        ? 'Ví dụ: Hết nguyên liệu tép bưởi tươi từ nhà vườn'
                        : 'Ví dụ: Đã nhập đủ nguyên liệu và hoàn tất kiểm định chất lượng'
                    }
                    className={`${inputClass} resize-none`}
                  />
                </div>

                {availabilityModal.command === 'SUSPEND' && (
                  <div>
                    <label className={labelClass}>
                      Thời gian tự động mở bán lại (tùy chọn)
                    </label>
                    <input
                      type="datetime-local"
                      value={availabilityModal.resumeAt}
                      onChange={e =>
                        setAvailabilityModal(prev => ({ ...prev, resumeAt: e.target.value }))
                      }
                      className={inputClass}
                    />
                    <p className="text-xs text-swiss-secondary mt-1">
                      Nếu để trống, món giữ trạng thái tạm ngưng cho đến khi nhân viên bật lại
                    </p>
                  </div>
                )}

                {availabilityModal.command === 'SUSPEND' && (
                  <div className="p-3 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-700/40 text-amber-900 dark:text-amber-200 text-xs flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
                    <p className="leading-relaxed">
                      Lệnh này gỡ món khỏi thực đơn khách hàng. Nếu có đơn đang chờ pha chế chứa món này, KDS và Thu ngân sẽ nhận cảnh báo xử lý.
                    </p>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-swiss-border">
                <button
                  type="button"
                  onClick={() =>
                    setAvailabilityModal(prev => ({ ...prev, open: false, product: null }))
                  }
                  className={secondaryBtnClass}
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  className={`px-4 py-2 rounded-xl text-white text-xs font-medium transition-colors duration-150 ${
                    availabilityModal.command === 'SUSPEND'
                      ? 'bg-rose-700 hover:bg-rose-800'
                      : 'bg-emerald-700 hover:bg-emerald-800'
                  }`}
                >
                  {availabilityModal.command === 'SUSPEND' ? 'Xác nhận tạm ngưng' : 'Xác nhận mở bán lại'}
                </button>
              </div>
            </form>
          </div>
        </ModalPortal>
      )}

      {/* ======================================================== */}
      {/* MODAL 3: CATEGORY CREATE / EDIT (C07)                    */}
      {/* ======================================================== */}
      {isCategoryModalOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
            <form onSubmit={handleSaveCategory} className={`${modalCardClass} max-w-md`}>
              <div className="flex justify-between items-center pb-3 border-b border-swiss-border">
                <div>
                  <span className="text-xs text-swiss-secondary block mb-0.5">
                    Quản trị danh mục
                  </span>
                  <h3 className="font-brand text-xl text-swiss-dark font-normal">
                    {editingCategory ? `Sửa danh mục: ${editingCategory.name}` : 'Thêm danh mục mới'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCategoryModalOpen(false)}
                  aria-label="Đóng cửa sổ"
                  className="p-2 rounded-lg text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-canvas dark:hover:bg-[#262421] transition-colors duration-150"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <label className={labelClass}>
                    Tên danh mục <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={categoryForm.name}
                    onChange={e => {
                      const name = e.target.value;
                      setCategoryForm(prev => ({
                        ...prev,
                        name,
                        slug: !editingCategory ? slugify(name) : prev.slug,
                      }));
                    }}
                    placeholder="Ví dụ: Bạch Trà Thượng Hạng"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>
                    Đường dẫn slug <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={categoryForm.slug}
                    onChange={e => setCategoryForm({ ...categoryForm, slug: e.target.value })}
                    placeholder="bach-tra-thuong-hang"
                    className={`${inputClass} font-mono`}
                  />
                </div>

                <div>
                  <label className={labelClass}>Thứ tự sắp xếp hiển thị</label>
                  <input
                    type="number"
                    min={1}
                    value={categoryForm.sortOrder}
                    onChange={e =>
                      setCategoryForm({ ...categoryForm, sortOrder: Number(e.target.value) || 1 })
                    }
                    className={`${inputClass} tabular-nums`}
                  />
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="checkbox"
                    id="cat_active_toggle"
                    checked={categoryForm.active}
                    onChange={e => setCategoryForm({ ...categoryForm, active: e.target.checked })}
                    className="w-4 h-4 rounded border-swiss-border text-swiss-pine cursor-pointer"
                  />
                  <label htmlFor="cat_active_toggle" className="text-xs text-swiss-dark font-medium cursor-pointer select-none">
                    Hiển thị danh mục này trên thực đơn
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-swiss-border">
                <button
                  type="button"
                  onClick={() => setIsCategoryModalOpen(false)}
                  className={secondaryBtnClass}
                >
                  Hủy bỏ
                </button>
                <button type="submit" className={primaryBtnClass}>
                  {editingCategory ? 'Lưu danh mục' : 'Tạo danh mục'}
                </button>
              </div>
            </form>
          </div>
        </ModalPortal>
      )}

      {/* ======================================================== */}
      {/* MODAL 4: MODIFIERS & TOPPINGS EDITOR (C03)               */}
      {/* ======================================================== */}
      {modifierModal.open && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
            <div className={`${modalCardClass} max-w-3xl max-h-[90vh] overflow-y-auto`}>
              <div className="flex justify-between items-center pb-3 border-b border-swiss-border">
                <div>
                  <span className="text-xs text-swiss-secondary block mb-0.5">
                    Cấu hình tùy chọn & phụ thu
                  </span>
                  <h3 className="font-brand text-xl text-swiss-dark font-normal">
                    {modifierModal.product
                      ? `Tùy chọn cho: ${modifierModal.product.name}`
                      : 'Danh mục nhóm tùy chọn topping mẫu'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    activeModifierModalRef.current = null;
                    setModifierModal(prev => ({ ...prev, open: false }));
                  }}
                  aria-label="Đóng cửa sổ"
                  className="p-2 rounded-lg text-swiss-secondary hover:text-swiss-dark hover:bg-swiss-canvas dark:hover:bg-[#262421] transition-colors duration-150"
                >
                  <X className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </div>

              <div className="space-y-4">
                {modifierModal.groups.map((group, gIdx) => (
                  <div
                    key={group.id || gIdx}
                    className="bg-swiss-canvas dark:bg-[#262421] rounded-2xl p-4 border border-swiss-border space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-3 border-b border-swiss-border">
                      <div className="flex-1">
                        <label className={labelClass}>
                          Tên nhóm tùy chọn #{gIdx + 1}
                        </label>
                        <input
                          type="text"
                          value={group.name}
                          onChange={e => handleUpdateGroupMeta(gIdx, 'name', e.target.value)}
                          placeholder="Ví dụ: Kích cỡ ly hoặc Topping thêm"
                          className="w-full px-3 py-2 bg-white dark:bg-[#1C1A18] rounded-xl border border-swiss-border text-xs font-medium text-swiss-dark focus:outline-none focus:border-swiss-dark"
                        />
                      </div>

                      <div className="flex items-end gap-2">
                        <div>
                          <label className={labelClass}>Tối thiểu</label>
                          <input
                            type="number"
                            min={0}
                            value={group.minSelections}
                            onChange={e => handleUpdateGroupMeta(gIdx, 'minSelections', e.target.value)}
                            className="w-16 px-2 py-2 bg-white dark:bg-[#1C1A18] rounded-xl border border-swiss-border text-xs font-medium text-swiss-dark text-center tabular-nums focus:outline-none focus:border-swiss-dark"
                          />
                        </div>
                        <div>
                          <label className={labelClass}>Tối đa</label>
                          <input
                            type="number"
                            min={1}
                            value={group.maxSelections}
                            onChange={e => handleUpdateGroupMeta(gIdx, 'maxSelections', e.target.value)}
                            className="w-16 px-2 py-2 bg-white dark:bg-[#1C1A18] rounded-xl border border-swiss-border text-xs font-medium text-swiss-dark text-center tabular-nums focus:outline-none focus:border-swiss-dark"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteGroup(gIdx)}
                          className="p-2 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-xl transition-colors duration-150"
                          title="Xóa nhóm tùy chọn này"
                        >
                          <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                        </button>
                      </div>
                    </div>

                    {/* Options List */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-swiss-secondary tabular-nums">
                          Danh sách lựa chọn ({group.options.length})
                        </span>
                        <button
                          type="button"
                          onClick={() => handleAddOptionToGroup(gIdx)}
                          className="px-3 py-1 rounded-lg bg-white dark:bg-[#1C1A18] hover:bg-swiss-sand text-swiss-dark text-xs font-medium border border-swiss-border flex items-center gap-1 transition-colors duration-150"
                        >
                          <Plus className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                          <span>Thêm lựa chọn</span>
                        </button>
                      </div>

                      <div className="space-y-2">
                        {group.options.map((opt, oIdx) => (
                          <div
                            key={opt.id || oIdx}
                            className="flex flex-col sm:flex-row items-start sm:items-center gap-2 p-2 rounded-xl bg-white dark:bg-[#1C1A18] border border-swiss-border"
                          >
                            <input
                              type="text"
                              value={opt.name}
                              onChange={e =>
                                handleUpdateOption(gIdx, oIdx, 'name', e.target.value)
                              }
                              placeholder="Tên lựa chọn"
                              className="flex-1 w-full px-3 py-2 bg-swiss-canvas dark:bg-[#262421] rounded-lg border border-swiss-border text-xs text-swiss-dark focus:outline-none focus:border-swiss-dark"
                            />

                            <div className="flex items-center gap-2 w-full sm:w-auto">
                              <div className="flex items-center gap-1">
                                <span className="text-xs text-swiss-secondary">+</span>
                                <input
                                  type="number"
                                  min={0}
                                  step={1000}
                                  value={opt.surcharge}
                                  onChange={e =>
                                    handleUpdateOption(gIdx, oIdx, 'surcharge', e.target.value)
                                  }
                                  placeholder="0"
                                  disabled={opt.isDefault}
                                  className="w-24 px-2 py-2 bg-swiss-canvas dark:bg-[#262421] rounded-lg border border-swiss-border text-xs price font-medium tabular-nums text-swiss-dark focus:outline-none focus:border-swiss-dark disabled:opacity-50"
                                />
                                <span className="text-xs text-swiss-secondary">₫</span>
                              </div>

                              <label className="flex items-center gap-1.5 cursor-pointer text-xs text-swiss-dark shrink-0 select-none">
                                <input
                                  type="checkbox"
                                  checked={opt.isDefault}
                                  onChange={e =>
                                    handleUpdateOption(gIdx, oIdx, 'isDefault', e.target.checked)
                                  }
                                  className="w-4 h-4 rounded border-swiss-border text-swiss-pine"
                                />
                                <span>Mặc định (0₫)</span>
                              </label>

                              <button
                                type="button"
                                onClick={() => handleDeleteOption(gIdx, oIdx)}
                                className="p-2 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors duration-150"
                                title="Xóa lựa chọn này"
                              >
                                <X className="w-4 h-4" strokeWidth={1.5} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}

                <button
                  type="button"
                  onClick={handleAddModifierGroup}
                  className="w-full py-3 rounded-2xl border border-dashed border-swiss-border hover:border-swiss-dark/40 bg-swiss-canvas dark:bg-[#262421] hover:bg-swiss-sand text-swiss-dark text-xs font-medium flex items-center justify-center gap-2 transition-colors duration-150"
                >
                  <Plus className="w-4 h-4 text-swiss-secondary" strokeWidth={1.5} />
                  <span>Thêm nhóm tùy chọn mới</span>
                </button>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-swiss-border">
                <button
                  type="button"
                  onClick={() => {
                    activeModifierModalRef.current = null;
                    setModifierModal(prev => ({ ...prev, open: false }));
                  }}
                  className={secondaryBtnClass}
                >
                  Đóng
                </button>
                <button type="button" onClick={handleSaveModifiers} className={primaryBtnClass}>
                  Lưu nhóm tùy chọn
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* ======================================================== */}
      {/* MODAL 5: DELETE CONFIRMATION DIALOG                      */}
      {/* ======================================================== */}
      {deleteConfirm.open && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
            <div className={`${modalCardClass} max-w-sm space-y-4`}>
              <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/50 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
                <AlertTriangle className="w-5 h-5" strokeWidth={1.5} />
              </div>

              <div className="text-center space-y-1">
                <h3 className="font-brand text-lg text-swiss-dark font-normal">
                  Xác nhận xóa
                </h3>
                <p className="text-xs text-swiss-secondary leading-relaxed">
                  Bạn có chắc chắn muốn xóa{' '}
                  {deleteConfirm.type === 'product' ? 'món đồ uống' : 'danh mục'}{' '}
                  <strong className="text-swiss-dark font-medium">
                    &ldquo;{deleteConfirm.name}&rdquo;
                  </strong>
                  ?
                </p>
                {deleteConfirm.type === 'category' && (deleteConfirm.meta?.count ?? 0) > 0 && (
                  <div className="mt-2 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-700/40 text-amber-900 dark:text-amber-200 text-xs text-left flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.5} />
                    <span>
                      Hiện có {deleteConfirm.meta?.count} món thuộc danh mục này và sẽ được chuyển về nhóm Chưa phân loại.
                    </span>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setDeleteConfirm({ open: false, type: 'product', id: '', name: '' })}
                  className={`flex-1 ${secondaryBtnClass}`}
                >
                  Hủy bỏ
                </button>
                <button
                  type="button"
                  onClick={handleExecuteDelete}
                  className="flex-1 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-medium transition-colors duration-150"
                >
                  Đồng ý xóa
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
