/* minimal copyPage ClipboardItem check with the loader stubs */
await import('./copy-page-behavior.mjs.loader.mjs');
const { register } = await import('node:module');
const { pathToFileURL } = await import('node:url');
register(`data:text/javascript,${encodeURIComponent(`
export async function load(url, context, next) {
  if (url.includes('PageBorder')) {
    const src = await next(url, context);
    let code = typeof src.source === 'string' ? src.source : new TextDecoder().decode(src.source);
    code = code.replace(/import\s+orn7AssetUrl\s+from\s+'[^']*';/g, "const orn7AssetUrl = '';");
    return { ...src, source: code, shortCircuit: true };
  }
  return next(url, context);
}
`)}`, { parentURL: pathToFileURL(new URL('.', import.meta.url).pathname.replace(/^\([A-Za-z]:)/, '$1')) });
const dom = new (await import('jsdom')).JSDOM('<!doctype html><html><body></body></html>');
globalThis.document = dom.window.document;
globalThis.window = dom.window;
try { Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true }); } catch {}
globalThis.ClipboardItem = class { constructor(items) { globalThis.__it = items; } };
globalThis.navigator.clipboard = { write: async (i) => { globalThis.__written = i; } };
const { copyPagesToClipboard } = await import('../src/utils/copyPage.ts');
const flavor = await copyPagesToClipboard({
  pages: [{ id: 'p1', kind: 'framed', html: '<p>سلام</p>', floatingElements: [] }],
  meta: { title: 't' },
  settings: { fontSize: 16, lineHeight: 2 },
});
console.log('flavor:', flavor, '| written:', !!globalThis.__written, '| html flavor:', typeof globalThis.__written?.[0]?.['text/html']);
