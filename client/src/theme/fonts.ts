/**
 * ══════════════════════════════════════════════════════════════════════════
 *  FONTS — the ONE source of truth for typography choices.
 *
 *  Every font below is actually bundled/vendored by public/fonts.css, so the
 *  pickers can never offer a family the app cannot render (that was the old
 *  drift: the editor ribbon had its own list, settings had none, and the app
 *  shell was hard-wired to Sahel).
 *
 *    DOC_FONTS — the document/selection fonts (تیتر، متن، نمایشی …)
 *    UI_FONTS  — the families that are safe for the whole APPLICATION chrome
 *                (labels, buttons, nav, dialogs). Display/one-weight and
 *                Latin-only families are excluded on purpose: they have no
 *                proper Persian text face, so using them for the UI would
 *                silently fall back to system fonts mid-sentence.
 *
 *  applyUiFont() writes `--pn-ui-font` (+ `data-ui-font` for QA) on <html>.
 *  The A4 sheet keeps its OWN font (`.ProseMirror` → --pn-doc-font), so
 *  changing the site font never rewrites how an existing note looks or
 *  exports.
 * ══════════════════════════════════════════════════════════════════════════
 */

export interface FontOption {
  /** the exact CSS font-family name (also what TipTap marks store) */
  value: string;
  /** Persian display name */
  label: string;
  /** group shown in the picker */
  group: 'فارسی' | 'عربی' | 'انگلیسی';
  /** display/one-weight face — fine for the document, not for dense UI */
  display?: boolean;
  /** no Persian glyphs at all */
  latinOnly?: boolean;
}

export const DOC_FONTS: FontOption[] = [
  { value: 'Sahel', label: 'ساحل', group: 'فارسی' },
  { value: 'Vazirmatn', label: 'وزیرمتن', group: 'فارسی' },
  { value: 'Shabnam', label: 'شبنم', group: 'فارسی' },
  { value: 'Samim', label: 'صمیم', group: 'فارسی' },
  { value: 'Parastoo', label: 'پرستو', group: 'فارسی' },
  { value: 'Gandom', label: 'گندم', group: 'فارسی' },
  { value: 'B Titr', label: 'ب تیتر', group: 'فارسی', display: true },
  { value: 'Lalezar', label: 'لاله‌زار', group: 'فارسی', display: true },
  { value: 'Tanha', label: 'تنها', group: 'فارسی', display: true },
  { value: 'Dast Nevis', label: 'دست‌نویس', group: 'فارسی', display: true },
  { value: 'Noto Naskh Arabic', label: 'نسخ', group: 'عربی' },
  { value: 'Markazi Text', label: 'مرکزی', group: 'عربی' },
  { value: 'Inter', label: 'Inter', group: 'انگلیسی', latinOnly: true },
  { value: 'Merriweather', label: 'Merriweather', group: 'انگلیسی', latinOnly: true },
  { value: 'Comic Sans', label: 'Comic Sans', group: 'انگلیسی', latinOnly: true },
];

/** families safe to typeset the whole application in */
export const UI_FONTS: FontOption[] = DOC_FONTS.filter((f) => !f.display && !f.latinOnly);

export const DEFAULT_UI_FONT = 'Sahel';

/** fallbacks after the chosen family — keeps Latin words and digits sane */
const FALLBACK = "'Geist', 'Vazirmatn', Tahoma, 'Segoe UI', system-ui, sans-serif";

export function isKnownUiFont(value: string | null | undefined): boolean {
  return Boolean(value) && UI_FONTS.some((f) => f.value === value);
}

/** resolve any stored value (legacy/unknown → the default) */
export function resolveUiFont(value: string | null | undefined): string {
  return isKnownUiFont(value) ? (value as string) : DEFAULT_UI_FONT;
}

/** the CSS value applied to <html> */
export function uiFontStack(value: string | null | undefined): string {
  const family = resolveUiFont(value);
  return `'${family}', ${FALLBACK}`;
}

/** render the chosen UI font onto <html> (live, no reload) */
export function applyUiFont(value: string | null | undefined): void {
  if (typeof document === 'undefined') return;
  const family = resolveUiFont(value);
  const root = document.documentElement;
  root.style.setProperty('--pn-ui-font', `'${family}', ${FALLBACK}`);
  root.dataset.uiFont = family;
}
