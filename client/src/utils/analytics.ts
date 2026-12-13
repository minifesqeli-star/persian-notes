/**
 * GA4 conversion events, pushed into the GTM dataLayer that index.html creates
 * before any script runs. Queuing is intentional: GTM itself is loaded after
 * the page is idle, but dataLayer exists from the first line of <head>, so an
 * early event is not lost — it is replayed when the container boots.
 *
 * Only product-level facts are sent (which CTA, which auth method). No email,
 * name, note title or any user content ever goes into analytics.
 */
type Params = Record<string, string | number | boolean>;

export function track(event: string, params?: Params): void {
  if (typeof window === 'undefined') return;
  const w = window as unknown as { dataLayer?: Array<Record<string, unknown>> };
  if (!Array.isArray(w.dataLayer)) return;
  w.dataLayer.push({ event, ...(params ?? {}) });
}
