/* ════════════════════════════════════════════════════════════════════════
   کش مالکیت فروشگاه برای builderهای غیرِ React

   گالری «قالب آماده جدول» (editor/ribbon/contextual/contexts/table.tsx)
   یک تابع خالص است و به context دسترسی ندارد؛ StoreProvider بعد از هر
   تغییر entitlements، اسلاگ‌های خریداری‌شده را همین‌جا می‌ریزد تا پک‌های
   فروشگاه فقط وقتی قابل اعمال باشند که واقعاً خریده شده‌اند.
   ════════════════════════════════════════════════════════════════════════ */

let ownedSlugs = new Set<string>();

export function setOwnedStoreSlugs(slugs: string[]): void {
  ownedSlugs = new Set(slugs);
}

export function isStoreSlugOwned(slug: string): boolean {
  return ownedSlugs.has(slug);
}

export function ownedStoreSlugs(): Set<string> {
  return ownedSlugs;
}
