import { MenuItem } from '../types';

const COMMON_MODIFIERS = [
  {
    id: 'grp_sugar',
    name: 'Mức Độ Ngọt',
    minSelections: 1,
    maxSelections: 1,
    options: [
      { id: 'opt_s0', name: '0% Đường (Không ngọt)', surcharge: 0, available: true },
      { id: 'opt_s30', name: '30% Đường (Ngọt nhẹ)', surcharge: 0, available: true },
      { id: 'opt_s50', name: '50% Đường (Khuyên dùng)', surcharge: 0, isDefault: true, available: true },
      { id: 'opt_s70', name: '70% Đường', surcharge: 0, available: true },
      { id: 'opt_s100', name: '100% Đường chuẩn quán', surcharge: 0, available: true }
    ]
  },
  {
    id: 'grp_ice',
    name: 'Mức Độ Đá / Nhiệt',
    minSelections: 1,
    maxSelections: 1,
    options: [
      { id: 'opt_ice_hot', name: 'Ấm nóng', surcharge: 0, available: true },
      { id: 'opt_ice_none', name: 'Không đá', surcharge: 0, available: true },
      { id: 'opt_ice_50', name: '50% Đá mát (Khuyên dùng)', surcharge: 0, isDefault: true, available: true },
      { id: 'opt_ice_100', name: '100% Đá mát lạnh', surcharge: 0, available: true }
    ]
  },
  {
    id: 'grp_topping',
    name: 'Topping Cưng Chọn Thêm',
    minSelections: 0,
    maxSelections: 3,
    options: [
      { id: 'opt_pearl', name: 'Trân Châu Hoàng Kim Nấu Mật Mía', surcharge: 10000, available: true },
      { id: 'opt_cheese', name: 'Kem Phô Mai Cheese Béo Mặn', surcharge: 12000, available: true },
      { id: 'opt_coconut_jelly', name: 'Thạch Dừa Giòn Thơm', surcharge: 8000, available: true },
      { id: 'opt_grass_jelly', name: 'Sương Sáo Thảo Mộc Thanh Mát', surcharge: 8000, available: true }
    ]
  }
];

export const MENU_ITEMS: MenuItem[] = [
  // ─── 1. TRÀ SỮA MỘC (MILK TEA) ──────────────────────────
  {
    id: 'prd_tra_sua_nuong',
    slug: 'tra-sua-nuong-cung',
    name: 'Trà Sữa Nướng Cưng',
    category: 'milktea',
    categoryName: 'Trà Sữa Mộc',
    fromPrice: 35000,
    imageUrl: '/tea-placeholder.svg',
    available: true,
    tasteDescription: 'Trà ô long sao lửa than củi caramel nướng thơm lừng, hòa quyện sữa tươi béo ngậy ngọt dịu.',
    elevation: 'Mộc Châu',
    variants: [
      { id: 'var_tsn_m', name: 'Size M (500ml)', price: 35000, available: true },
      { id: 'var_tsn_l', name: 'Size L (700ml)', price: 45000, available: true }
    ],
    modifierGroups: COMMON_MODIFIERS
  },
  {
    id: 'prd_tra_sua_olong_cheese',
    slug: 'tra-sua-o-long-kem-cheese',
    name: 'Trà Sữa Ô Long Kem Cheese',
    category: 'milktea',
    categoryName: 'Trà Sữa Mộc',
    fromPrice: 42000,
    imageUrl: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?auto=format&fit=crop&w=800&q=80',
    available: true,
    tasteDescription: 'Cốt trà ô long thượng hạng đậm đà phủ lớp kem phô mai béo mặn sánh mịn, thơm lừng vị mộc.',
    elevation: 'Bảo Lộc',
    variants: [
      { id: 'var_olc_m', name: 'Size M (500ml)', price: 42000, available: true },
      { id: 'var_olc_l', name: 'Size L (700ml)', price: 52000, available: true }
    ],
    modifierGroups: COMMON_MODIFIERS
  },
  {
    id: 'prd_tra_sua_lai_moc',
    slug: 'tra-sua-lai-moc-hoa-nhai',
    name: 'Trà Sữa Lài Mộc Hoa Nhài',
    category: 'milktea',
    categoryName: 'Trà Sữa Mộc',
    fromPrice: 38000,
    imageUrl: 'https://images.unsplash.com/photo-1595981267035-7b04ca84a82d?auto=format&fit=crop&w=800&q=80',
    available: true,
    tasteDescription: 'Hương hoa nhài thơm thanh nhã tự nhiên kết hợp cùng sữa tươi thanh trùng, ngọt ngào dễ chịu.',
    elevation: 'Tây Côn Lĩnh',
    variants: [
      { id: 'var_tlm_m', name: 'Size M (500ml)', price: 38000, available: true },
      { id: 'var_tlm_l', name: 'Size L (700ml)', price: 48000, available: true }
    ],
    modifierGroups: COMMON_MODIFIERS
  },
  {
    id: 'prd_tra_sua_thai_xanh',
    slug: 'tra-sua-thai-xanh-cung',
    name: 'Trà Sữa Thái Xanh Cưng',
    category: 'milktea',
    categoryName: 'Trà Sữa Mộc',
    fromPrice: 35000,
    imageUrl: 'https://images.unsplash.com/photo-1541658016709-82535e94bc69?auto=format&fit=crop&w=800&q=80',
    available: true,
    tasteDescription: 'Vị trà xanh thảo mộc thanh mát quyện sữa đặc thơm bùi, màu xanh ngọc bích bắt mắt mát lành.',
    elevation: 'Thủ công',
    variants: [
      { id: 'var_tx_m', name: 'Size M (500ml)', price: 35000, available: true },
      { id: 'var_tx_l', name: 'Size L (700ml)', price: 45000, available: true }
    ],
    modifierGroups: COMMON_MODIFIERS
  },

  // ─── 2. TRÀ TRÁI CÂY TƯƠI (FRUIT TEA) ─────────────────────
  {
    id: 'prd_tra_dao_cam_sa',
    slug: 'tra-dao-cam-sa-mat-lanh',
    name: 'Trà Đào Cam Sả Mát Lạnh',
    category: 'fruittea',
    categoryName: 'Trà Trái Cây',
    fromPrice: 39000,
    imageUrl: 'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=800&q=80',
    available: true,
    tasteDescription: 'Trà đen hảo hạng pha cùng lát cam vàng tươi, tinh dầu sả the mát và những miếng đào giòn ngọt thơm.',
    elevation: 'Tươi mới',
    variants: [
      { id: 'var_dcs_m', name: 'Size M (500ml)', price: 39000, available: true },
      { id: 'var_dcs_l', name: 'Size L (700ml)', price: 49000, available: true }
    ],
    modifierGroups: COMMON_MODIFIERS
  },
  {
    id: 'prd_tra_oi_hong_dau',
    slug: 'tra-oi-hong-dau-tay',
    name: 'Trà Ổi Hồng Dâu Tây Mọng Nước',
    category: 'fruittea',
    categoryName: 'Trà Trái Cây',
    fromPrice: 42000,
    imageUrl: 'https://images.unsplash.com/photo-1556881286-fc6915169721?auto=format&fit=crop&w=800&q=80',
    available: true,
    tasteDescription: 'Sự hòa quyện ngọt ngào của ổi hồng ruột đào và dâu tây Đà Lạt tươi, chua ngọt kích thích vị giác.',
    elevation: 'Đà Lạt',
    variants: [
      { id: 'var_ohd_m', name: 'Size M (500ml)', price: 42000, available: true },
      { id: 'var_ohd_l', name: 'Size L (700ml)', price: 52000, available: true }
    ],
    modifierGroups: COMMON_MODIFIERS
  },
  {
    id: 'prd_luc_tra_mang_cau',
    slug: 'luc-tra-mang-cau-tuoi',
    name: 'Lục Trà Mãng Cầu Tươi',
    category: 'fruittea',
    categoryName: 'Trà Trái Cây',
    fromPrice: 45000,
    imageUrl: 'https://images.unsplash.com/photo-1534353473418-4cfa6c56fd38?auto=format&fit=crop&w=800&q=80',
    available: true,
    tasteDescription: 'Thịt mãng cầu xiêm tươi xé sợi mọng nước, chua ngọt đậm đà trên nền trà lài thanh khiết giải nhiệt.',
    elevation: 'Tây Ninh',
    variants: [
      { id: 'var_mc_m', name: 'Size M (500ml)', price: 45000, available: true },
      { id: 'var_mc_l', name: 'Size L (700ml)', price: 55000, available: true }
    ],
    modifierGroups: COMMON_MODIFIERS
  },
  {
    id: 'prd_tra_dua_luoi',
    slug: 'tra-dua-luoi-nha-dam',
    name: 'Trà Dưa Lưới Nha Đam Mát Rượi',
    category: 'fruittea',
    categoryName: 'Trà Trái Cây',
    fromPrice: 39000,
    imageUrl: 'https://images.unsplash.com/photo-1517256064527-09c73fc73e38?auto=format&fit=crop&w=800&q=80',
    available: true,
    tasteDescription: 'Hương dưa lưới thơm dịu mát rượi, kèm nha đam giòn sần sật bổ dưỡng cho ngày nắng rực rỡ.',
    elevation: 'Thanh mát',
    variants: [
      { id: 'var_dl_m', name: 'Size M (500ml)', price: 39000, available: true },
      { id: 'var_dl_l', name: 'Size L (700ml)', price: 49000, available: true }
    ],
    modifierGroups: COMMON_MODIFIERS
  },

  // ─── 3. CÀ PHÊ (COFFEE) ───────────────────────────────────
  {
    id: 'prd_ca_phe_muoi',
    slug: 'ca-phe-muoi-beo-cung',
    name: 'Cà Phê Muối Béo Cưng',
    category: 'coffee',
    categoryName: 'Cà Phê',
    fromPrice: 29000,
    imageUrl: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=800&q=80',
    available: true,
    tasteDescription: 'Cà phê Robusta Đắk Lắk đậm đà hòa quyện cùng lớp kem muối béo ngậy mằn mặn khó cưỡng.',
    elevation: 'Đắk Lắk',
    variants: [
      { id: 'var_cpm_m', name: 'Size M (350ml)', price: 29000, available: true },
      { id: 'var_cpm_l', name: 'Size L (500ml)', price: 39000, available: true }
    ],
    modifierGroups: COMMON_MODIFIERS
  },
  {
    id: 'prd_bac_xiu_3_tang',
    slug: 'bac-xiu-3-tang-thom-beo',
    name: 'Bạc Xỉu 3 Tầng Thơm Béo',
    category: 'coffee',
    categoryName: 'Cà Phê',
    fromPrice: 32000,
    imageUrl: 'https://images.unsplash.com/photo-1541167760496-1628856ab772?auto=format&fit=crop&w=800&q=80',
    available: true,
    tasteDescription: 'Sự kết hợp hoàn hảo giữa sữa đặc ngọt bùi, sữa tươi thanh trùng và giọt cà phê phin nguyên chất.',
    elevation: 'Sài Gòn',
    variants: [
      { id: 'var_bx_m', name: 'Size M (350ml)', price: 32000, available: true },
      { id: 'var_bx_l', name: 'Size L (500ml)', price: 42000, available: true }
    ],
    modifierGroups: COMMON_MODIFIERS
  },
  {
    id: 'prd_ca_phe_phin_sua',
    slug: 'ca-phe-sua-pha-phin-dam-vi',
    name: 'Cà Phê Sữa Pha Phin Đậm Vị',
    category: 'coffee',
    categoryName: 'Cà Phê',
    fromPrice: 28000,
    imageUrl: 'https://images.unsplash.com/photo-1511920170033-f8396924c348?auto=format&fit=crop&w=800&q=80',
    available: true,
    tasteDescription: 'Cà phê phin truyền thống nhỏ giọt kiểu Sài Gòn, đậm đà tỉnh táo cho ngày làm việc hứng khởi.',
    elevation: 'Buôn Ma Thuột',
    variants: [
      { id: 'var_cps_m', name: 'Size M (350ml)', price: 28000, available: true },
      { id: 'var_cps_l', name: 'Size L (500ml)', price: 38000, available: true }
    ],
    modifierGroups: COMMON_MODIFIERS
  },
  {
    id: 'prd_latte_sua_tuoi',
    slug: 'latte-sua-tuoi-cung-atelier',
    name: 'Latte Sữa Tươi Cưng Atelier',
    category: 'coffee',
    categoryName: 'Cà Phê',
    fromPrice: 39000,
    imageUrl: 'https://images.unsplash.com/photo-1570968915860-54d5c301fa9f?auto=format&fit=crop&w=800&q=80',
    available: true,
    tasteDescription: 'Espresso thơm nồng đánh cùng bọt sữa tươi mềm mịn như mây phong cách cafe Hàn Quốc.',
    elevation: 'Cầu Đất',
    variants: [
      { id: 'var_lat_m', name: 'Size M (350ml)', price: 39000, available: true },
      { id: 'var_lat_l', name: 'Size L (500ml)', price: 49000, available: true }
    ],
    modifierGroups: COMMON_MODIFIERS
  }
];

export const CATEGORIES = [
  { id: 'all', name: 'Tất cả' },
  { id: 'milktea', name: 'Trà Sữa Mộc' },
  { id: 'fruittea', name: 'Trà Trái Cây' },
  { id: 'coffee', name: 'Cà Phê' }
];
