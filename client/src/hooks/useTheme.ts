import { useEffect } from 'react';
import type { AppSettings } from '@/types';
import { applyPalette } from '@/theme/palettes';
import { applyUiFont } from '@/theme/fonts';
import { applyUiCustomization } from '@/theme/uiCustomization';

/**
 * Applies the theme (light/dark/system) AND the selected appearance palette
 * to <html>:
 *   • theme  → class="dark" + color-scheme (Tailwind dark mode)
 *   • palette→ the --pn-* design tokens (see theme/palettes.ts), which the
 *              Tailwind `accent` scale and the glass/backdrop surfaces read
 *   • ui     → --pn-ui-font (site font), --pn-ui-font-size (site size) and
 *              --pn-border-style / --pn-radius-* (theme/uiCustomization.ts).
 *              The A4 document is pinned to its own font + px geometry, so
 *              none of this changes how a note looks or exports.
 * All react live: a change in settings re-renders the whole chrome at once,
 * and the system theme listener keeps dark mode honest for 'system'.
 */
export function useTheme(theme: AppSettings['theme'] | undefined, palette?: string, ui?: AppSettings['ui']) {
  const uiFont = ui?.fontFamily;
  const uiFontSize = ui?.fontSize;
  const uiBorderStyle = ui?.borderStyle;
  const uiRadius = ui?.radius;

  useEffect(() => {
    applyUiFont(uiFont);
    applyUiCustomization({ fontSize: uiFontSize, borderStyle: uiBorderStyle, radius: uiRadius });
    const apply = () => {
      const dark =
        theme === 'dark' ||
        (theme !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches);
      document.documentElement.classList.toggle('dark', dark);
      document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
      applyPalette(palette, dark);
    };
    apply();
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme, palette, uiFont, uiFontSize, uiBorderStyle, uiRadius]);
}
