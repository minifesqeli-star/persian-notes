/** فروشگاه — types shared by the store context, pages and modals.
 *  Every price/total here is what the SERVER returned; the browser never
 *  computes a price or a discount. */

export type StoreCategory =
  | 'ai_plan'
  | 'ai_credit'
  | 'bundle'
  | 'template_border'
  | 'block_table'
  | 'icon_shape';

export type StoreBillingCycle = 'one_time' | 'monthly' | 'yearly';
export type StoreBadge = 'special' | 'bestseller' | 'discount' | 'free';
export type StorePreviewKind = 'plan' | 'credit' | 'bundle' | 'template' | 'block' | 'icon';

export interface StorePreviewConfig {
  kind: StorePreviewKind;
  templateKey?: string | null;
  planSlug?: string | null;
  samples?: string[];
}

export interface StoreProduct {
  _id: string;
  slug: string;
  titleFa: string;
  subtitleFa: string;
  descriptionFa: string;
  category: StoreCategory;
  subCategory: string;
  priceToman: number;
  originalPriceToman: number;
  billingCycle: StoreBillingCycle;
  isFeatured: boolean;
  seasonalTag: string | null;
  badgeType: StoreBadge | null;
  includedItemsFa: string[];
  colorPalette: string[];
  itemCount: number;
  editorAssetKey: string | null;
  previewConfig: StorePreviewConfig;
  sortOrder: number;
}

export interface StorePayment {
  mode: 'manual' | 'sandbox';
  instructions: string;
  instant: boolean;
}

export interface StoreOrderItem {
  productId: string;
  slug: string;
  titleFa: string;
  priceToman: number;
}

export interface StoreOrder {
  id: string;
  orderNumber: string;
  status: 'pending' | 'paid' | 'cancelled';
  items: StoreOrderItem[];
  subtotal: number;
  discount: number;
  total: number;
  couponCode: string | null;
  createdAt: string;
}

export interface StoreCouponQuote {
  coupon: {
    code: string;
    discountType: 'percent' | 'fixed';
    discountValue: number;
  } | null;
  subtotal: number;
  discountAmount: number;
  total: number;
}

export interface StoreCheckoutResult {
  order: StoreOrder;
  payment: StorePayment;
  activated: boolean;
  ownedProductIds: string[];
  message: string;
}

export interface StoreMyResponse {
  products: StoreProduct[];
  ownedProductIds: string[];
  orders: StoreOrder[];
  payment: StorePayment;
}
