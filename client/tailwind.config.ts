import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        // Persian app: Sahel stays first for full RTL/Persian coverage.
        // Geist Sans/Mono is appended for Latin/code glyphs where supported.
        /* follows the user's site font (theme/fonts.ts writes --pn-ui-font;
           the fallback is Sahel, the shipped default) */
        sans: ['var(--pn-ui-font, Sahel)', 'Geist', 'Tahoma', 'Segoe UI', 'sans-serif'],
        mono: ['Sahel', 'Geist Mono', 'Consolas', 'monospace'],
      },
      colors: {
        // Near-monochrome neutral ramp (Vercel "ink" aesthetic), re-mapped
        // from the old blue scale to a gallery-like neutral so every surface
        // inherits the new system automatically.
        // Built from the default template palette: #1D1D1F ink · #AAAAAA
        // muted · #F5F5F7 backdrop (accent #007AFF lives in the accent ramp).
        ink: {
          50: '#f5f5f7',
          100: '#f2f2f7',
          200: '#e8e8ed',
          300: '#d2d2d7',
          400: '#aaaaaa',
          500: '#8e8e93',
          600: '#6e6e73',
          700: '#3a3a3c',
          800: '#1d1d1f',
          900: '#1d1d1f',
          950: '#111113',
        },
        // Workflow accent colors (Vercel)
        ship: '#ff5b4f',
        preview: '#de1d8d',
        develop: '#0a72ef',
        // Brand accent — driven at RUNTIME by the selected appearance
        // palette (theme/palettes.ts). The mandated primary lands on steps
        // 500/600 and the rest of the ramp is derived, so every accent-*
        // class in the app follows the user's palette with zero component
        // changes. Variables hold space-separated rgb triplets, which keeps
        // Tailwind's `<alpha-value>` (bg-accent-600/10 …) working.
        accent: {
          50: 'rgb(var(--pn-accent-50) / <alpha-value>)',
          100: 'rgb(var(--pn-accent-100) / <alpha-value>)',
          200: 'rgb(var(--pn-accent-200) / <alpha-value>)',
          300: 'rgb(var(--pn-accent-300) / <alpha-value>)',
          400: 'rgb(var(--pn-accent-400) / <alpha-value>)',
          500: 'rgb(var(--pn-accent-500) / <alpha-value>)',
          600: 'rgb(var(--pn-accent-600) / <alpha-value>)',
          700: 'rgb(var(--pn-accent-700) / <alpha-value>)',
          800: 'rgb(var(--pn-accent-800) / <alpha-value>)',
          900: 'rgb(var(--pn-accent-900) / <alpha-value>)',
          950: 'rgb(var(--pn-accent-950) / <alpha-value>)',
        },
        // Chrome surfaces + editor desk — ALSO driven by the selected palette
        // (theme/palettes.ts): rails/sidebars (1), panels/menus/cards (2),
        // hover & selected states (3), the desk behind the A4 sheet (desk).
        // In dark mode the palette tints them; in light mode 1/2 stay white.
        surface: {
          1: 'rgb(var(--pn-surface-1) / <alpha-value>)',
          2: 'rgb(var(--pn-surface-2) / <alpha-value>)',
          3: 'rgb(var(--pn-surface-3) / <alpha-value>)',
        },
        desk: 'rgb(var(--pn-desk) / <alpha-value>)',
      },
      /* palette-tinted hairlines (--pn-line is written by applyPalette per
         palette + mode). `border-line` / `divide-line` replace the old
         border-black/5 · dark:border-white/5 pairs. */
      borderColor: {
        line: 'var(--pn-line)',
        'line-strong': 'var(--pn-line-strong)',
      },
      divideColor: {
        line: 'var(--pn-line)',
      },
      boxShadow: {
        // Shadow-as-border technique: crisp 1px ring + ambient depth + inner
        // white highlight — replaces traditional `border` on cards/inputs.
        /* hairline rings follow the palette (--pn-line). The old pure black /
           pure white values were the «خط سیاه و سفید» in dark themes. */
        ring: '0 0 0 var(--pn-hairline, 0.5px) var(--pn-line)',
        'ring-strong': '0 0 0 var(--pn-hairline, 0.5px) var(--pn-line-strong)',
        card: '0 0 0 var(--pn-hairline, 0.5px) var(--pn-line), 0 1px 2px rgba(0, 0, 0, 0.06)',
        'card-hover': '0 0 0 var(--pn-hairline, 0.5px) var(--pn-line-strong), 0 4px 14px rgba(0, 0, 0, 0.10)',
        'card-accent': '0 0 0 1px rgb(var(--pn-accent-600) / 0.25), 0 2px 8px rgb(var(--pn-accent-600) / 0.10)',
        'card-accent-hover': '0 0 0 1px rgb(var(--pn-accent-600) / 0.45), 0 4px 16px rgb(var(--pn-accent-600) / 0.16)',
        'popover': '0 0 0 var(--pn-hairline, 0.5px) var(--pn-line), 0 24px 48px rgba(0, 0, 0, 0.16), 0 2px 6px rgba(0, 0, 0, 0.08)',
        'focus': 'var(--pn-focus-ring)',
      },
      // Chrome hairlines. `border` used to be 1px everywhere, which read as
      // a heavy frame; it is now a true hairline (--pn-hairline, 0.5px).
      // Explicit border-2 / border-4 utilities still win where a component
      // means a heavier rule, and the A4 document keeps its own px borders.
      borderWidth: {
        DEFAULT: 'var(--pn-hairline, 0.5px)',
        hairline: 'var(--pn-hairline, 0.5px)',
      },
      // Site-feel radius scale (theme/uiCustomization.ts writes the vars).
      // The default base is 2px (sharp corners): sm 0.5 · DEFAULT 1 · md 1.5
      // · lg 2 · xl 3 · 2xl 4 · 3xl 6; the settings slider re-proportions the
      // whole chrome live. rounded-full stays 9999px on purpose (avatars /
      // pills must remain round).
      borderRadius: {
        sm: 'var(--pn-radius-sm, 0.125rem)',
        DEFAULT: 'var(--pn-radius, 0.25rem)',
        md: 'var(--pn-radius-md, 0.375rem)',
        lg: 'var(--pn-radius-lg, 0.5rem)',
        xl: 'var(--pn-radius-xl, 0.75rem)',
        '2xl': 'var(--pn-radius-2xl, 1rem)',
        '3xl': 'var(--pn-radius-3xl, 1.5rem)',
        field: 'var(--pn-radius-lg, 2px)',
        card: 'var(--pn-radius-xl, 3px)',
      },
      backgroundImage: {
        'accent-gradient': 'var(--pn-accent-gradient)',
      },
      letterSpacing: {
        // extreme negative tracking for display headings (Vercel "minified" text)
        tight: '-0.02em',
        tighter: '-0.03em',
      },
      keyframes: {
        'spin': { to: { transform: 'rotate(360deg)' } },
      },
      animation: {
        'spin': 'spin 0.7s linear infinite',
      },
    },
  },
  plugins: [],
} satisfies Config;
