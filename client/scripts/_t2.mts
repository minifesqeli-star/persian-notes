/* minimal: does the ClipboardItem path work at all in this env? */
(globalThis as any).ClipboardItem = class { constructor(items: any) { (globalThis as any).__it = items; } };
(globalThis as any).navigator.clipboard = { write: async (i: any) => { (globalThis as any).__written = i; } };
const { copyPagesToClipboard } = await import('../src/utils/copyPage.ts');
const flavor = await copyPagesToClipboard({
  pages: [{ id: 'p1', kind: 'framed', html: '<p>سلام</p>', floatingElements: [] }],
  meta: { title: 't' },
  settings: { fontSize: 16, lineHeight: 2 },
} as any);
console.log('flavor:', flavor, '| written:', !!(globalThis as any).__written, '| html flavor:', typeof (globalThis as any).__written?.[0]?.['text/html']);
