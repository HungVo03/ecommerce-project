export interface ProductVariant {
  id: string;
  name: string;
  price: number;
  available: boolean;
}

export interface ModifierOption {
  id: string;
  name: string;
  surcharge: number;
  isDefault?: boolean;
  available: boolean;
}

export interface ModifierGroup {
  id: string;
  name: string;
  minSelections: number;
  maxSelections: number;
  options: ModifierOption[];
}

export interface MenuItem {
  id: string;
  slug: string;
  name: string;
  category: string;
  categoryName: string;
  fromPrice: number;
  imageUrl: string;
  available: boolean;
  tasteDescription: string;
  elevation?: string;
  variants: ProductVariant[];
  modifierGroups?: ModifierGroup[];
}

export interface CartCustomization {
  size: 'M' | 'L';
  variantId?: string;
  sizePriceDelta: number;
  sugar: string;
  ice: string;
  toppings: Array<{ name: string; price: number; optionId?: string }>;
  optionIds?: string[];
}

export interface CartItem {
  id: string; // unique line ID
  productId: string;
  variantId?: string;
  optionIds?: string[];
  name: string;
  imageUrl: string;
  basePrice: number;
  unitPrice: number;
  quantity: number;
  customization: CartCustomization;
  note?: string;
}

export interface QuoteTotals {
  subtotal: number;
  discount: number;
  deliveryDiscount?: number;
  deliveryFee: number;
  total: number;
  couponCode?: string;
}
