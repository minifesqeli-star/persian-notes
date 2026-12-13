import { api } from './client';
import type {
  StoreCheckoutResult,
  StoreCouponQuote,
  StoreMyResponse,
  StorePayment,
  StoreProduct,
} from '@/types/store';

/** فروشگاه — thin REST bindings. The server owns every price and total. */
export const storeApi = {
  catalog: () => api<{ products: StoreProduct[]; payment: StorePayment }>('/store/catalog'),
  product: (slug: string) => api<{ product: StoreProduct }>(`/store/products/${slug}`),
  my: () => api<StoreMyResponse>('/store/my'),
  validateCoupon: (code: string, slugs: string[]) =>
    api<StoreCouponQuote>('/store/coupons/validate', {
      method: 'POST',
      body: { code, slugs },
    }),
  checkout: (slugs: string[], couponCode: string | null, idempotencyKey: string) =>
    api<StoreCheckoutResult>('/store/checkout', {
      method: 'POST',
      body: { slugs, couponCode, idempotencyKey },
    }),
};
