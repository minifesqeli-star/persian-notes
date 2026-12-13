import { useEffect, useState } from 'react';
import { api } from '@/api/client';
import { storeApi } from '@/api/store';

/* ════════════════════════════════════════════════════════════════════════
   مالکیت قالب‌های فروشگاه داخل ویرایشگر

   ویرایشگر StoreProvider را نمی‌شناسد (فروشگاه فقط داخل /store سوار است)،
   پس همان دو منبع معتبر سرور را یک بار می‌خواند: کاتالوگ + entitlements.
   نتیجه در سطح ماژول کش می‌شود (هر تب یک درخواست) و پس از هر خرید با
   invalidateOwnedStoreTemplates() باطل می‌شود.
   ════════════════════════════════════════════════════════════════════════ */

let cache: Promise<Set<string>> | null = null;

async function loadOwnedTemplateKeys(): Promise<Set<string>> {
  const [catalog, entitlements] = await Promise.all([
    storeApi.catalog(),
    api<{ productIds: string[] }>('/store/entitlements'),
  ]);
  const ownedIds = new Set(entitlements.productIds);
  const keys = new Set<string>();
  for (const product of catalog.products) {
    if (!ownedIds.has(product._id)) continue;
    const key = product.previewConfig?.templateKey;
    if (key) keys.add(key);
  }
  return keys;
}

export function invalidateOwnedStoreTemplates(): void {
  cache = null;
}

export function useOwnedStoreTemplates(): { ownedKeys: Set<string>; ready: boolean } {
  const [ownedKeys, setOwnedKeys] = useState<Set<string>>(() => new Set());
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    cache = cache ?? loadOwnedTemplateKeys().catch((err) => {
      cache = null;
      throw err;
    });

    cache
      .then((keys) => {
        if (!alive) return;
        setOwnedKeys(new Set(keys));
      })
      .catch(() => {
        /* offline / not signed in: everything simply stays locked — the
           gallery still renders, no purchase is ever inferred locally */
      })
      .finally(() => {
        if (alive) setReady(true);
      });

    return () => {
      alive = false;
    };
  }, []);

  return { ownedKeys, ready };
}
