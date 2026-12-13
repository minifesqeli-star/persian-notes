/**
 * ══════════════════════════════════════════════════════════════════════════
 *  PALETTES — the ONE source of truth for the app's appearance palettes.
 *
 *  Seven palettes, in a fixed order, each defined by exactly two mandated
 *  hex values (primary + background). Everything else the chrome needs —
 *  the full accent ramp, the app backdrop gradient, the glass tints, the
 *  focus ring — is DERIVED from those two values, so the mandated colours
 *  are used verbatim and nothing can drift out of sync.
 *
 *  HOW IT WIRKS (no parallel theme system):
 *    applyPalette(id, dark) writes CSS custom properties on <html>:
 *      --pn-accent-50 … --pn-accent-950   (space-separated rgb triplets so
 *                                         Tailwind's `<alpha-value>` keeps
 *                                         working: bg-accent-600/10 …)
 *      --pn-primary / --pn-primary-rgb    (the raw mandated primary)
 *      --pn-app-bg                        (the workspace backdrop gradient)
 *      --pn-glass-panel / --pn-glass-surface / --pn-glass-menu
 *      --pn-surface-1/2/3               (chrome surfaces: rails, sidebars,
 *                                        panels, menus, hover states)
 *      --pn-desk                        (the editor "desk" behind the sheet)
 *      --pn-paper / --pn-paper-*        (the A4 sheet behind the NOTES; the
 *                                        palette's own light background in
 *                                        light mode and a palette-tinted dark
 *                                        sheet with light document ink in dark)
 *      --pn-focus-ring / --pn-accent-gradient
 *    tailwind.config.ts maps the EXISTING `accent` scale onto those
 *    variables, so every one of the ~160 accent-* class usages already in
 *    the app follows the selected palette without touching a single
 *    component. The A4 document's EXPORTS and edu-block colours still use
 *    their own literal tokens; only the on-screen paper surface follows the
 *    palette, while print/PDF deliberately keeps white paper.
 *
 *  The palette the user picked lives in their settings doc (AppSettings
 *  → the Settings route/model) — same storage as every other appearance
 *  preference; this module only renders it.
 * ══════════════════════════════════════════════════════════════════════════
 */

export interface Palette {
  /** stable id — persisted in the user's settings doc */
  id: string;
  /** display name (shown in the picker) */
  name: string;
  /** MANDATED primary — buttons, links, active states, focus accents */
  primary: string;
  /** MANDATED background — the main app backdrop */
  background: string;
  /** the `#EOFFC2` typo is corrected here — kept easy to fix later */
  note?: string;
}

/* The seven palettes, IN THE SPECIFIED ORDER. The two hex values of each
   row are mandatory and must never be "approximated". */
export const PALETTES: Palette[] = [
  { id: 'ocean-blue', name: 'آبی اقیانوسی', primary: '#007AFF', background: '#F5F5F7' },
  { id: 'burgundy', name: 'زرشکی', primary: '#7F011F', background: '#F5EBD0' },
  { id: 'tangerine', name: 'نارنگی', primary: '#EC5E27', background: '#FDFDF1' },
  { id: 'plum', name: 'بنفش تیره', primary: '#381932', background: '#FFF3E6' },
  { id: 'midnight-indigo', name: 'نیلی نیمه‌شب', primary: '#282B4A', background: '#EEEBDA' },
  { id: 'berry', name: 'توتی', primary: '#890149', background: '#F3F3E7' },
  {
    id: 'forest-green', name: 'سبز جنگلی', primary: '#064734', background: '#E0FFC2',
    note: 'the requested background was written #EOFFC2 (letter O) — invalid hex; #E0FFC2 is used provisionally',
  },
];

export const DEFAULT_PALETTE_ID: Palette['id'] = 'ocean-blue';

/** resolve a stored id (unknown/legacy → the default palette) */
export function paletteById(id: string | null | undefined): Palette {
  return PALETTES.find((p) => p.id === id) ?? PALETTES.find((p) => p.id === DEFAULT_PALETTE_ID)!;
}

/* ── colour maths (tiny, dependency-free, deterministic) ───────────────── */

type RGB = [number, number, number];

function hexToRgb(hex: string): RGB {
  const h = hex.replace('#', '').trim();
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = Number.parseInt(full.slice(0, 6), 16);
  if (Number.isNaN(n)) return [0, 0, 0];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** mix two colours; t = 0 → a, t = 1 → b */
function mix(a: RGB, b: RGB, t: number): RGB {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

const WHITE: RGB = [255, 255, 255];
const BLACK: RGB = [0, 0, 0];

const rgbCss = ([r, g, b]: RGB) => `${r} ${g} ${b}`;
const rgbaCss = ([r, g, b]: RGB, a: number) => `rgba(${r}, ${g}, ${b}, ${a})`;

/** literal hex — used where a value leaves the browser (Word inline styles) */
function rgbHex([r, g, b]: RGB): string {
  return `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
}

/** relative luminance (WCAG) — used for the on-primary text colour */
function luminance([r, g, b]: RGB): number {
  const f = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

/* ── token derivation ──────────────────────────────────────────────────── */

/** the full accent ramp for one primary.
 *  LIGHT: the exact primary is 500 and 600 (Tailwind's button/active steps),
 *         so the mandated colour is what the user actually sees on CTAs;
 *         700+ darken (hover/pressed/text-on-tinted), 400- lighten (tints).
 *  DARK:  the whole ramp lifts toward white so every step stays legible on
 *         the dark shell, while still reading as "the same" primary. */
function accentRamp(primary: RGB, dark: boolean): Record<string, RGB> {
  const p = primary;
  if (!dark) {
    return {
      50: mix(p, WHITE, 0.92),
      100: mix(p, WHITE, 0.82),
      200: mix(p, WHITE, 0.64),
      300: mix(p, WHITE, 0.44),
      400: mix(p, WHITE, 0.2),
      500: p,
      600: p,
      700: mix(p, BLACK, 0.16),
      800: mix(p, BLACK, 0.3),
      900: mix(p, BLACK, 0.44),
      950: mix(p, BLACK, 0.58),
    };
  }
  return {
    50: mix(p, WHITE, 0.88),
    100: mix(p, WHITE, 0.76),
    200: mix(p, WHITE, 0.58),
    300: mix(p, WHITE, 0.38),
    400: mix(p, WHITE, 0.18),
    500: mix(p, WHITE, 0.08),
    600: mix(p, WHITE, 0.16),
    700: mix(p, WHITE, 0.28),
    800: mix(p, WHITE, 0.4),
    900: mix(p, WHITE, 0.52),
    950: mix(p, WHITE, 0.62),
  };
}

/**
 * Render one palette onto <html>. Called by the theme hook whenever the
 * user's palette OR light/dark mode changes (and once at startup).
 */
export function applyPalette(id: string | null | undefined, dark: boolean): void {
  if (typeof document === 'undefined') return;
  const palette = paletteById(id);
  const primary = hexToRgb(palette.primary);
  const background = hexToRgb(palette.background);
  const ramp = accentRamp(primary, dark);
  const root = document.documentElement;

  for (const [step, rgb] of Object.entries(ramp)) {
    root.style.setProperty(`--pn-accent-${step}`, rgbCss(rgb));
  }
  root.style.setProperty('--pn-primary', palette.primary);
  root.style.setProperty('--pn-primary-rgb', rgbCss(primary));
  /* text that must sit ON the primary (button labels): white unless the
     primary is very light */
  root.style.setProperty('--pn-on-primary', luminance(primary) > 0.45 ? '#111111' : '#ffffff');

  /* ── app backdrop: the mandated background, with a whisper of the primary
        at the bottom so the glass panels have something to frost against
        (a flat colour made the glass read as a plain card). Dark mode keeps
        the app's dark shell and tints it with the primary instead. ── */
  /* APPLE LIGHT SHELL: the backdrop is a NEUTRAL grey (never tinted with the
     accent), because Apple groups content as grey canvas + white cards. Dark
     keeps the palette-tinted shell. */
  root.style.setProperty(
    '--pn-app-bg',
    dark
      ? `linear-gradient(180deg, #0d1117 0%, ${rgbaCss(mix([13, 17, 23], primary, 0.1), 1)} 100%)`
      : `linear-gradient(180deg, ${palette.background} 0%, ${rgbaCss(mix(background, BLACK, 0.035), 1)} 100%)`,
  );

  /* ── glass: white / near-black frosted. Light uses pure white frost (Apple
        sidebars + bars read as white sheets over the grey canvas). ── */
  root.style.setProperty('--pn-glass-panel', dark ? rgbaCss(mix([28, 32, 36], primary, 0.1), 0.6) : 'rgba(255, 255, 255, 0.72)');
  root.style.setProperty('--pn-glass-surface', dark ? rgbaCss(mix([26, 26, 26], primary, 0.1), 0.82) : 'rgba(255, 255, 255, 0.86)');
  root.style.setProperty('--pn-glass-menu', dark ? rgbaCss(mix([22, 24, 28], primary, 0.12), 0.7) : 'rgba(252, 252, 253, 0.8)');

  /* ── chrome surfaces (item: «theme هارو بهتر اعمال کن»). Rails, sidebars,
        panels, menus, hover/active states and skeletons read these instead
        of a hardcoded neutral, so the palette is visible on the whole shell
        and not only on the accent ramp:
          DARK  — the familiar dark shell (rail/panel/raised) mixed with the
                  palette primary, dark enough to stay a dark UI, tinted
                  enough to tell the seven palettes apart.
          LIGHT — white stays white for the resting surfaces (rails, cards,
                  panels) because the mandated background already colours
                  the backdrop; the interactive steps (hover / active /
                  chips / inputs) carry a light wash of the primary, which
                  is what makes switching palettes obvious in light mode
                  too — same subtlety, no muddy greys. ── */
  const DARK_RAIL = [17, 17, 17] as RGB; /* #111    */
  const DARK_PANEL = [26, 26, 26] as RGB; /* #1a1a1a */
  const DARK_RAISED = [38, 38, 38] as RGB; /* #262626 */
  const DARK_DESK = [13, 17, 23] as RGB; /* #0d1117 */
  const LIGHT_DESK = [236, 241, 247] as RGB; /* #ecf1f7 */
  /* Apple light surfaces: white cards on a neutral grey canvas.
       1 = cards / rails / panels  → pure white
       2 = resting grey (grouped background, chips)  → #F5F5F7
       3 = hover / pressed grey  → #ECECEF */
  const LIGHT_SURFACE_2 = [245, 245, 247] as RGB; /* #f5f5f7 */
  const LIGHT_SURFACE_3 = [236, 236, 239] as RGB; /* #ececef */
  const LIGHT_DESK_GREY = [240, 240, 243] as RGB; /* #f0f0f3 */
  root.style.setProperty('--pn-surface-1', rgbCss(dark ? mix(DARK_RAIL, primary, 0.14) : WHITE));
  root.style.setProperty('--pn-surface-2', rgbCss(dark ? mix(DARK_PANEL, primary, 0.12) : LIGHT_SURFACE_2));
  root.style.setProperty('--pn-surface-3', rgbCss(dark ? mix(DARK_RAISED, primary, 0.16) : LIGHT_SURFACE_3));
  root.style.setProperty('--pn-desk', rgbCss(dark ? mix(DARK_DESK, primary, 0.1) : LIGHT_DESK_GREY));

  /* ── chrome hairlines (borders, dividers, 1px card/input rings) ────────
     These used to be pure black (light) / pure white (dark), which is exactly
     what read as «خط سیاه و سفید» against a coloured palette. Both are now a
     tint of the palette's own primary:
       LIGHT — the primary pushed slightly toward ink, at low alpha: a soft
               tinted rule on white, never a black hairline.
       DARK  — the primary lifted toward white so the line survives on the
               dark shell (a raw dark primary would disappear), still tinted.
     applyPalette() owns the exact values; index.css carries the same recipe
     as a first-paint fallback. */
  /* LIGHT uses Apple's neutral separator (rgba(60,60,67,α)) instead of an
     accent tint, so hairlines read grey on white, never blue. */
  root.style.setProperty('--pn-line', dark ? rgbaCss(mix(primary, WHITE, 0.46), 0.16) : 'rgba(60, 60, 67, 0.14)');
  root.style.setProperty('--pn-line-strong', dark ? rgbaCss(mix(primary, WHITE, 0.55), 0.3) : 'rgba(60, 60, 67, 0.26)');

  /* ── the A4 sheet ("paper") ──────────────────────────────────────────
     The sheet belongs to the selected theme in BOTH modes:
       LIGHT — the palette's own mandated background. All seven values are
               light by design; using the exact colour keeps the paper in
               the same family as the app backdrop without inventing a
               second, parallel tint.
       DARK  — a dark sheet tinted with the palette primary over a neutral
               charcoal base. It stays clearly darker than the document ink
               (so notes remain readable) but is intentionally lighter than
               the desk so it still reads as a stack of pages.
     The matching ink/line/soft tokens let every document rule adapt without
     hardcoding a second dark palette in the components.
     Exports/print keep literal white paper (printCss.ts), so printed
     documents remain white-on-paper. */
  const PAPER_DARK_BASE: RGB = [28, 29, 32]; /* #1c1d20 */
  const paper = dark ? mix(PAPER_DARK_BASE, primary, 0.2) : background;
  root.style.setProperty('--pn-paper', `rgb(${rgbCss(paper)})`);
  root.style.setProperty('--pn-paper-ink', dark ? '#f2efe7' : '#1d1d1f');
  root.style.setProperty('--pn-paper-muted', dark ? '#c4bfb5' : '#aaaaaa');
  root.style.setProperty('--pn-paper-line', dark ? 'rgba(255, 255, 255, 0.15)' : 'rgba(0, 0, 0, 0.12)');
  root.style.setProperty('--pn-paper-soft', dark ? 'rgba(255, 255, 255, 0.055)' : 'rgba(0, 0, 0, 0.04)');
  root.style.setProperty('--pn-paper-strong', dark ? 'rgba(255, 255, 255, 0.095)' : 'rgba(0, 0, 0, 0.06)');
  root.style.setProperty(
    '--pn-paper-accent',
    rgbHex(dark ? mix(primary, WHITE, 0.62) : primary),
  );

  /* ── the default text-highlight marker ───────────────────────────────
     The highlighter's default swatch is persisted as the literal #171717
     (see utils/highlight.ts). index.css/printCss resolve exactly that value
     to these tokens, so the default marker belongs to the selected palette
     while every explicit swatch keeps its own colour.
     LIGHT: palette-tinted ink (45 % primary, 55 % document ink) keeps the
            familiar dark-marker character.
     DARK:  the sheet is dark now, so the same marker becomes a pale palette
            tint with dark text — visible without turning into a second
            accent.
     EXPORT: print/PDF and Word keep the light-paper marker (they are always
            white paper), exposed as separate tokens. */
  const MARK_INK: RGB = [23, 23, 23]; /* #171717 */
  const markBgLight = mix(primary, MARK_INK, 0.45);
  const markBgDark = mix(primary, WHITE, 0.72);
  const markBg = dark ? markBgDark : markBgLight;
  root.style.setProperty('--pn-mark-bg', rgbHex(markBg));
  root.style.setProperty('--pn-mark-fg', luminance(markBg) > 0.45 ? '#171717' : '#ffffff');
  root.style.setProperty('--pn-mark-bg-export', rgbHex(markBgLight));
  root.style.setProperty(
    '--pn-mark-fg-export',
    luminance(markBgLight) > 0.45 ? '#171717' : '#ffffff',
  );

  /* ── focus ring + the brand gradient (both follow the palette) ── */
  root.style.setProperty(
    '--pn-focus-ring',
    dark
      ? `0 0 0 2px ${rgbaCss(mix(primary, WHITE, 0.35), 0.55)}, 0 0 0 1px rgba(255, 255, 255, 0.14)`
      : `0 0 0 2px ${rgbaCss(primary, 0.45)}, 0 0 0 1px rgba(0, 0, 0, 0.12)`,
  );
  const c600 = ramp[700];
  const c400 = ramp[400];
  root.style.setProperty(
    '--pn-accent-gradient',
    `linear-gradient(135deg, ${rgbaCss(c600, 1)} 0%, ${rgbaCss(ramp[500], 1)} 55%, ${rgbaCss(c400, 1)} 100%)`,
  );

  /* CSS + QA hook (attribute selectors, screenshots, probes) */
  root.dataset.palette = palette.id;
}
