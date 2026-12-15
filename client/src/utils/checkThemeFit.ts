import { safeNoteHtml } from './safeNoteHtml';
import type { NoteDesign, PageKind } from '@/types';
import { noteDesignCss, resolveNoteTypography } from './noteDesignCss';
import { columnStyle, pageSizeCssVars, resolvePageGeometry } from './pageGeometry';

/** Existing editor documents have fixed pages. Never repack manual boundaries,
 * duplicate IDs or strand a drawing just to make a theme fit. */
export type FixedSheet = { kind: PageKind; html: string; floats?: { width:number; height:number }[] };
export async function checkThemeFit(sheets: FixedSheet[], design: NoteDesign) {
  const t = resolveNoteTypography(design);
  await Promise.all(['','bold '].map(weight => document.fonts.load(weight + t.fontSize + 'px "' + t.fontFamily + '"','جزوه').catch(() => [])));
  const root = document.createElement('div');
  root.setAttribute('aria-hidden','true');
  root.inert = true;
  root.dir = 'rtl';
  root.style.cssText = 'position:fixed;left:-100000px;top:0;visibility:hidden;pointer-events:none';
  const scope = 'fit-' + Math.random().toString(36).slice(2);
  root.id = scope;
  const style = document.createElement('style');
  style.textContent = noteDesignCss(design, {scope:'#' + scope});
  const sheet = document.createElement('div');
  sheet.innerHTML = '<div class="page-content"><div class="pn-editor-wrap"><div class="ProseMirror"></div></div></div>';
  const box = sheet.querySelector<HTMLElement>('.pn-editor-wrap')!;
  const pm = box.firstElementChild as HTMLElement;
  root.append(style, sheet);
  document.body.append(root);
  try {
    for (const [index, page] of sheets.entries()) {
      const geom = resolvePageGeometry(design, page.kind);
      sheet.className = 'page-paper page-' + page.kind;
      for (const [key,value] of Object.entries(pageSizeCssVars(geom))) sheet.style.setProperty(key,value);
      box.classList.toggle('pn-columns',geom.columns.count > 1);
      box.style.cssText = '';
      Object.assign(box.style, columnStyle(geom));
      pm.innerHTML = safeNoteHtml(page.html);
      const tooLarge = page.floats?.some(f => f.width > geom.writable.width || f.height > geom.writable.height);
      if (tooLarge || box.scrollHeight > box.clientHeight + 2 || box.scrollWidth > box.clientWidth + 2)
        throw new Error('محتوا در صفحهٔ ' + (index + 1).toLocaleString('fa-IR') + ' جا نمی‌شود. ابعاد، قلم یا فاصله‌ها را تغییر دهید.');
    }
  } finally { root.remove(); }
}
