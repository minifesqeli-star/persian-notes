import { useId, useMemo, type CSSProperties } from 'react';

/* ═══════════════════════════════════════════════════════════════════════
   «نوتی» — the little creature that is the identity mark of the app.

   Not a person: a soft, minimal blob-creature (ears, stubby paws, blush)
   drawn as inline SVG:
     · deterministic from a seed (name/id) so every account gets its own
       creature without storing anything,
     · fully customizable (body color, ear form, eyes, mouth, accessory,
       accent, tummy color, background) — the studio in Settings edits
       exactly this config,
     · resolution-independent: crisp at 20px in a member list and at 512px
       when rasterized to PNG for the profile picture.
   ═══════════════════════════════════════════════════════════════════════ */

export interface AvatarConfig {
  bg: number;
  skin: number;
  hair: number;
  hairColor: number;
  eyes: number;
  mouth: number;
  accessory: number;
  outfit: number;
}

export interface AvatarPaletteItem {
  id: string;
  label: string;
  /** two stops for the background gradient */
  from: string;
  to: string;
}

export const AVATAR_BGS: AvatarPaletteItem[] = [
  { id: 'sky', label: 'آسمان', from: '#dff1ff', to: '#b6dcff' },
  { id: 'mint', label: 'نعنا', from: '#dcf7ee', to: '#a9e9d6' },
  { id: 'peach', label: 'هلویی', from: '#ffe8dc', to: '#ffc7ad' },
  { id: 'lilac', label: 'یاسی', from: '#ece4ff', to: '#cfc0ff' },
  { id: 'lemon', label: 'لیمویی', from: '#fff6d8', to: '#ffe6a3' },
  { id: 'rose', label: 'گلی', from: '#ffe4ee', to: '#ffc2d6' },
  { id: 'slate', label: 'شبانه', from: '#dfe7f5', to: '#b9c8e4' },
];

/** creature body colors (soft pastels) */
export const AVATAR_SKINS = ['#ffe7d1', '#ffd2bd', '#f9c9dd', '#cdebd8', '#cfe4fb', '#e5dcff', '#ffe9a8'];
/** accent — inner ears, paws, antenna/leaf */
export const AVATAR_HAIR_COLORS = ['#ff9fb2', '#7fd6bd', '#8fc2f5', '#c3a6f2', '#ffc86b', '#f58f6b', '#6f7ed8'];
/** tummy patch tint */
export const AVATAR_OUTFITS = ['#014baa', '#0f766e', '#c2410c', '#6d28d9', '#b91c1c', '#334155', '#0e7490'];

export const AVATAR_AXES: Array<{ key: keyof AvatarConfig; label: string; count: number }> = [
  { key: 'hair', label: 'شکل گوش‌ها', count: 7 },
  { key: 'eyes', label: 'چشم‌ها', count: 5 },
  { key: 'mouth', label: 'دهان', count: 5 },
  { key: 'accessory', label: 'اکسسوری', count: 6 },
];

export const AVATAR_DEFAULT_CONFIG: AvatarConfig = {
  bg: 0,
  skin: 0,
  hair: 1,
  hairColor: 0,
  eyes: 0,
  mouth: 0,
  accessory: 0,
  outfit: 0,
};

const AXIS_MAX: Record<keyof AvatarConfig, number> = {
  bg: AVATAR_BGS.length,
  skin: AVATAR_SKINS.length,
  hair: 7,
  hairColor: AVATAR_HAIR_COLORS.length,
  eyes: 5,
  mouth: 5,
  accessory: 6,
  outfit: AVATAR_OUTFITS.length,
};

function hash(seed: string, salt: number): number {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/** stable creature for a name/id — same seed, same face, everywhere */
export function avatarConfigFromSeed(seed: string, base: Partial<AvatarConfig> = {}): AvatarConfig {
  const s = seed?.trim() || 'persian-notes';
  const out = { ...AVATAR_DEFAULT_CONFIG };
  (Object.keys(AXIS_MAX) as Array<keyof AvatarConfig>).forEach((key, index) => {
    out[key] = hash(s, index + 1) % AXIS_MAX[key];
  });
  return { ...out, ...base };
}

export function randomAvatarConfig(): AvatarConfig {
  const pick = (max: number) => Math.floor(Math.random() * max);
  return {
    bg: pick(AVATAR_BGS.length),
    skin: pick(AVATAR_SKINS.length),
    hair: pick(AXIS_MAX.hair),
    hairColor: pick(AVATAR_HAIR_COLORS.length),
    eyes: pick(AXIS_MAX.eyes),
    mouth: pick(AXIS_MAX.mouth),
    accessory: pick(AXIS_MAX.accessory),
    outfit: pick(AVATAR_OUTFITS.length),
  };
}

/* ── ears / top features — drawn BEHIND the body ───────────────────────── */
function Ears({ variant, body, accent }: { variant: number; body: string; accent: string }) {
  if (variant === 1) {
    /* cat */
    return (
      <g>
        <path d="M37 34Q31 8 35 5Q47 15 56 26Z" fill={body} />
        <path d="M83 34Q89 8 85 5Q73 15 64 26Z" fill={body} />
        <path d="M41 31Q37 15 40 12Q48 20 53 27Z" fill={accent} />
        <path d="M79 31Q83 15 80 12Q72 20 67 27Z" fill={accent} />
      </g>
    );
  }
  if (variant === 2) {
    /* bunny */
    return (
      <g>
        <g transform="rotate(-14 47 22)">
          <ellipse cx="47" cy="22" rx="7.5" ry="17" fill={body} />
          <ellipse cx="47" cy="23" rx="3.6" ry="11" fill={accent} />
        </g>
        <g transform="rotate(14 73 22)">
          <ellipse cx="73" cy="22" rx="7.5" ry="17" fill={body} />
          <ellipse cx="73" cy="23" rx="3.6" ry="11" fill={accent} />
        </g>
      </g>
    );
  }
  if (variant === 3) {
    /* bear */
    return (
      <g>
        <circle cx="35" cy="27" r="12" fill={body} />
        <circle cx="35" cy="27" r="6.4" fill={accent} />
        <circle cx="85" cy="27" r="12" fill={body} />
        <circle cx="85" cy="27" r="6.4" fill={accent} />
      </g>
    );
  }
  if (variant === 4) {
    /* antenna */
    return (
      <g>
        <path d="M60 28Q57 17 60 9" stroke={accent} strokeWidth="3.4" strokeLinecap="round" fill="none" />
        <circle cx="60" cy="7" r="5.6" fill={accent} />
        <circle cx="58.2" cy="5.4" r="1.7" fill="#fff" opacity="0.85" />
      </g>
    );
  }
  if (variant === 5) {
    /* sprout */
    return (
      <g>
        <path d="M60 28Q61 19 60 13" stroke={accent} strokeWidth="3" strokeLinecap="round" fill="none" />
        <ellipse cx="53" cy="11" rx="7.6" ry="4.4" transform="rotate(-22 53 11)" fill={accent} />
        <ellipse cx="67" cy="9.5" rx="7.6" ry="4.4" transform="rotate(22 67 9.5)" fill={accent} />
      </g>
    );
  }
  if (variant === 6) {
    /* tiny horns */
    return (
      <g>
        <path d="M41 31Q33 20 39 13Q45 21 48 28Z" fill={accent} />
        <path d="M79 31Q87 20 81 13Q75 21 72 28Z" fill={accent} />
      </g>
    );
  }
  return null;
}

function Eyes({ variant, dark }: { variant: number; dark: string }) {
  if (variant === 1) {
    /* happy closed arcs */
    return (
      <g stroke={dark} strokeWidth="2.4" strokeLinecap="round" fill="none">
        <path d="M43 55q5 -6 10 0" />
        <path d="M67 55q5 -6 10 0" />
      </g>
    );
  }
  if (variant === 4) {
    /* sleepy */
    return (
      <g stroke={dark} strokeWidth="2.2" strokeLinecap="round" fill="none">
        <path d="M43 56h10" />
        <path d="M67 56h10" />
      </g>
    );
  }
  return (
    <g>
      <ellipse cx="48" cy="55" rx="6.4" ry="7.2" fill="#fff" />
      <ellipse cx="72" cy="55" rx="6.4" ry="7.2" fill="#fff" />
      <ellipse cx="48.6" cy="55.8" rx="4.1" ry="4.9" fill={dark} />
      <ellipse cx="72.4" cy="55.8" rx="4.1" ry="4.9" fill={dark} />
      <circle cx="50.4" cy="53.6" r={variant === 2 ? 2.2 : 1.6} fill="#fff" />
      <circle cx="74.2" cy="53.6" r={variant === 2 ? 2.2 : 1.6} fill="#fff" />
      {variant === 3 && (
        <g stroke={dark} strokeWidth="1.6" strokeLinecap="round">
          <path d="M41 51.5l-4 -2" />
          <path d="M79 51.5l4 -2" />
        </g>
      )}
    </g>
  );
}

function Mouth({ variant, ink }: { variant: number; ink: string }) {
  if (variant === 1) {
    return <path d="M53 70q7 7 14 0q-7 4 -14 0z" fill={ink} opacity="0.85" />;
  }
  if (variant === 2) {
    return <ellipse cx="60" cy="71" rx="3.2" ry="4" fill={ink} opacity="0.8" />;
  }
  if (variant === 3) {
    /* ω cat mouth */
    return (
      <path d="M53 69q3.5 3.5 7 0q3.5 3.5 7 0" stroke={ink} strokeWidth="1.8" fill="none" strokeLinecap="round" />
    );
  }
  if (variant === 4) {
    return <path d="M54 71h12" stroke={ink} strokeWidth="1.8" strokeLinecap="round" />;
  }
  return <path d="M53 68q7 8 14 0" stroke={ink} strokeWidth="2.2" fill="none" strokeLinecap="round" />;
}

function Accessory({ variant, ink, outfit, accent }: { variant: number; ink: string; outfit: string; accent: string }) {
  if (variant === 1) {
    /* round glasses */
    return (
      <g stroke={ink} strokeWidth="1.8" fill="rgba(255,255,255,0.22)">
        <circle cx="48" cy="55" r="9" />
        <circle cx="72" cy="55" r="9" />
        <path d="M57 55h6" />
      </g>
    );
  }
  if (variant === 2) {
    /* headphones */
    return (
      <g>
        <path d="M25 52q0 -30 35 -30t35 30" stroke={ink} strokeWidth="4.5" fill="none" strokeLinecap="round" />
        <rect x="17" y="48" width="11" height="21" rx="5.5" fill={outfit} />
        <rect x="92" y="48" width="11" height="21" rx="5.5" fill={outfit} />
      </g>
    );
  }
  if (variant === 3) {
    /* beanie */
    return (
      <g>
        <path d="M30 42Q31 12 60 12Q89 12 90 42Z" fill={outfit} />
        <path d="M28 38h64q4 0 4 4.5t-4.5 4.5H28q-4 0 -4-4.5t4-4.5z" fill={outfit} opacity="0.82" />
        <circle cx="60" cy="10" r="5.5" fill={accent} />
      </g>
    );
  }
  if (variant === 4) {
    /* bow, tucked by an ear */
    return (
      <g transform="translate(87 31) rotate(16)">
        <path d="M0 0l-10 -6.5v13z" fill="#e4572e" />
        <path d="M0 0l10 -6.5v13z" fill="#e4572e" />
        <circle cx="0" cy="0" r="2.8" fill="#b93c1e" />
      </g>
    );
  }
  if (variant === 5) {
    /* star clip */
    return (
      <path
        d="M82 27l2.8 5.8l6.4 .9l-4.6 4.5l1.1 6.3l-5.7 -3l-5.7 3l1.1 -6.3l-4.6 -4.5l6.4 -.9z"
        fill="#f2b201"
      />
    );
  }
  return null;
}

export function CuteAvatar({
  seed,
  config,
  className = '',
  style,
  title,
  fixedConfig,
}: {
  seed?: string | null;
  config?: Partial<AvatarConfig>;
  className?: string;
  style?: CSSProperties;
  title?: string;
  /** render `config` exactly (used by the studio) instead of hashing the seed */
  fixedConfig?: boolean;
}) {
  const auto = useId().replace(/[:]/g, '');
  const resolved = useMemo<AvatarConfig>(() => {
    if (fixedConfig) return { ...AVATAR_DEFAULT_CONFIG, ...config };
    return avatarConfigFromSeed(seed ?? '', config);
  }, [seed, config, fixedConfig]);

  const bg = AVATAR_BGS[resolved.bg % AVATAR_BGS.length] ?? AVATAR_BGS[0];
  const body = AVATAR_SKINS[resolved.skin % AVATAR_SKINS.length] ?? AVATAR_SKINS[0];
  const accent = AVATAR_HAIR_COLORS[resolved.hairColor % AVATAR_HAIR_COLORS.length] ?? AVATAR_HAIR_COLORS[0];
  const outfit = AVATAR_OUTFITS[resolved.outfit % AVATAR_OUTFITS.length] ?? AVATAR_OUTFITS[0];
  const ink = '#3a2a22';

  return (
    <svg
      viewBox="0 0 120 120"
      className={className}
      style={style}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      <defs>
        <linearGradient id={`bg-${auto}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={bg.from} />
          <stop offset="100%" stopColor={bg.to} />
        </linearGradient>
        <radialGradient id={`body-${auto}`} cx="0.35" cy="0.3" r="0.85">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.6" />
          <stop offset="100%" stopColor={body} />
        </radialGradient>
      </defs>

      <rect width="120" height="120" rx="34" fill={`url(#bg-${auto})`} />
      <circle cx="97" cy="21" r="26" fill="#ffffff" opacity="0.22" />
      <circle cx="18" cy="102" r="22" fill="#ffffff" opacity="0.14" />

      {/* ground shadow */}
      <ellipse cx="60" cy="103" rx="26" ry="4.5" fill="#000" opacity="0.1" />

      {/* ears / top features, then stubby arms — all behind the body */}
      <Ears variant={resolved.hair} body={body} accent={accent} />
      <circle cx="24" cy="68" r="8.5" fill={body} />
      <circle cx="96" cy="68" r="8.5" fill={body} />

      {/* body */}
      <ellipse cx="60" cy="62" rx="37" ry="36" fill={`url(#body-${auto})`} stroke="rgba(0,0,0,0.06)" strokeWidth="0.8" />

      {/* tummy patch — white base so the tint stays soft, never muddy */}
      <ellipse cx="60" cy="84" rx="17" ry="12" fill="#fff" opacity="0.55" />
      <ellipse cx="60" cy="84" rx="17" ry="12" fill={outfit} opacity="0.14" />

      {/* paws */}
      <ellipse cx="46" cy="95" rx="9" ry="6" fill={accent} opacity="0.9" />
      <ellipse cx="74" cy="95" rx="9" ry="6" fill={accent} opacity="0.9" />

      {/* face */}
      <Eyes variant={resolved.eyes} dark={ink} />
      <ellipse cx="60" cy="62.5" rx="3" ry="2.2" fill={ink} opacity="0.45" />
      <ellipse cx="41" cy="66" rx="5.5" ry="3.2" fill="#ff8aa0" opacity="0.32" />
      <ellipse cx="79" cy="66" rx="5.5" ry="3.2" fill="#ff8aa0" opacity="0.32" />
      <Mouth variant={resolved.mouth} ink={ink} />

      <Accessory variant={resolved.accessory} ink={ink} outfit={outfit} accent={accent} />
    </svg>
  );
}
