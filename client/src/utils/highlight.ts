/**
 * Text-highlight defaults — one place that knows which stored colours mean
 * "the default marker" and how that marker resolves for the active theme.
 *
 * The editor has always persisted its default highlighter swatch as the
 * literal #171717 (documents are plain TipTap JSON/HTML and must stay
 * portable). TipTap 2 writes the colour INLINE on <mark> and adds
 * `color: inherit`, so a normal CSS rule can never re-theme it — the editor
 * and print styles therefore target these aliases with !important.
 *
 * theme/palettes.ts writes the actual values as CSS custom properties:
 *   --pn-mark-bg   palette-tinted ink for the default marker
 *   --pn-mark-fg   readable text on that fill (normally white)
 */

export const DEFAULT_HIGHLIGHT_COLOR = '#171717';

/** literal values the default marker can carry — current UI, old exports,
 *  and imported documents (computed backgroundColor may be rgb()). */
export const DEFAULT_HIGHLIGHT_ALIASES = [
  '#171717',
  '#111111',
  '#111',
  'rgb(23, 23, 23)',
  'rgb(23,23,23)',
  'rgb(17, 17, 17)',
  'rgb(17,17,17)',
] as const;

const normalize = (v: string | null | undefined) => (v ?? '').trim().toLowerCase().replace(/\s+/g, '');

export function isDefaultHighlightColor(value: string | null | undefined): boolean {
  const v = normalize(value);
  return DEFAULT_HIGHLIGHT_ALIASES.some((alias) => normalize(alias) === v);
}

/** CSS selector for a default marker inside `scope` (a selector prefix). */
export function defaultMarkCssSelector(scope = ''): string {
  const attrs = DEFAULT_HIGHLIGHT_ALIASES.map((a) => `[data-color='${a}' i]`).join(', ');
  return `${scope ? `${scope} ` : ''}mark:is(${attrs})`;
}

/** resolved palette values for export/Word, where CSS variables do not exist.
 *  Print/PDF/Word always use WHITE paper, even when the editor is in dark
 *  mode, so they prefer the light-paper export tokens (the live tokens can
 *  be a pale dark-paper marker). */
export function resolveDefaultMarkColors(): { bg: string; fg: string } {
  const fallback = { bg: DEFAULT_HIGHLIGHT_COLOR, fg: '#ffffff' };
  if (typeof document === 'undefined') return fallback;
  const cs = getComputedStyle(document.documentElement);
  return {
    bg: cs.getPropertyValue('--pn-mark-bg-export').trim()
      || cs.getPropertyValue('--pn-mark-bg').trim()
      || fallback.bg,
    fg: cs.getPropertyValue('--pn-mark-fg-export').trim()
      || cs.getPropertyValue('--pn-mark-fg').trim()
      || fallback.fg,
  };
}

/**
 * Bake the resolved default-marker colours into inline styles.
 * Word's HTML engine ignores CSS custom properties (and `!important` loses to
 * the inline `color: inherit` TipTap emits), so the Word export would show
 * black-on-black without this pass.
 */
export function bakeDefaultHighlightColors(
  html: string,
  colors: { bg: string; fg: string } = resolveDefaultMarkColors(),
): string {
  return html.replace(/<mark\b[^>]*>/gi, (tag) => {
    let raw = '';
    const data = /data-color\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag);
    if (data) raw = data[1] ?? data[2] ?? '';
    else {
      const style = /background-color\s*:\s*([^;"']+)/i.exec(tag);
      if (style) raw = style[1];
    }
    if (!isDefaultHighlightColor(raw)) return tag;

    const styleAttr = /style\s*=\s*"([^"]*)"/i;
    if (!styleAttr.test(tag)) {
      return tag.replace(/>$/, ` style="background-color:${colors.bg}; color:${colors.fg};">`);
    }
    return tag.replace(styleAttr, (_m, style: string) => {
      const rest = style
        .replace(/background-color\s*:[^;]*;?/gi, '')
        .replace(/(^|;)\s*color\s*:\s*inherit\s*;?/gi, '$1')
        .trim();
      return `style="${rest ? `${rest}${rest.endsWith(';') ? '' : ';'} ` : ''}background-color:${colors.bg}; color:${colors.fg};"`;
    });
  });
}
