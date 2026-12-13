import { useEffect, useRef, useState } from 'react';
import { CheckIcon, CloseIcon, DiceIcon, DisketteIcon, RestartIcon } from '@/components/icons';

import {
  AVATAR_BGS,
  AVATAR_HAIR_COLORS,
  AVATAR_OUTFITS,
  AVATAR_SKINS,
  CuteAvatar,
  avatarConfigFromSeed,
  randomAvatarConfig,
  type AvatarConfig,
} from '@/components/avatar/CuteAvatar';
import { Button, Spinner } from '@/components/ui';
import { useApp } from '@/store/AppProvider';

/* ═══════════════════════════════════════════════════════════════════════
   AvatarStudio — «شخصیسازی آواتار».

   Edits the SAME config CuteAvatar renders, then rasterizes the preview SVG
   to a 512px PNG and hands it to the caller (the profile picture field).
   Nothing else changes: the saved image travels through the existing
   PUT /auth/me avatar path with the server's own validation.
   ═══════════════════════════════════════════════════════════════════════ */

const EAR_FORMS: Array<{ id: number; label: string }> = [
  { id: 0, label: 'ساده' },
  { id: 1, label: 'گوش گربه‌ای' },
  { id: 2, label: 'گوش خرگوشی' },
  { id: 3, label: 'گوش خرسی' },
  { id: 4, label: 'شاخک' },
  { id: 5, label: 'برگ سبز' },
  { id: 6, label: 'شاخ کوچولو' },
];

const EYE_STYLES = ['درشت', 'خندان', 'براق', 'مژه‌دار', 'خواب‌آلود'];
const MOUTH_STYLES = ['لبخند', 'خنده', 'تعجب', 'گربه‌ای', 'آرام'];
const ACCESSORIES = ['بدون', 'عینک گرد', 'هدفون', 'کلاه بافی', 'پاپیون', 'گیرهٔ ستاره'];

async function rasterize(node: HTMLElement | null, size = 512): Promise<string> {
  const svg = node?.querySelector('svg');
  if (!svg) throw new Error('پیش‌نمایش آواتار پیدا نشد.');
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(size));
  clone.setAttribute('height', String(size));
  const xml = new XMLSerializer().serializeToString(clone);
  const src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;

  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('تبدیل آواتار به تصویر ناموفق بود.'));
    img.src = src;
  });

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('مرورگر از تبدیل تصویر پشتیبانی نمی‌کند.');
  ctx.drawImage(img, 0, 0, size, size);
  return canvas.toDataURL('image/png');
}

function Choice({
  label,
  active,
  onClick,
  children,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      title={label}
      aria-label={label}
      className={`relative grid h-11 w-11 shrink-0 place-items-center rounded-xl border transition ${
        active
          ? 'border-accent-600 ring-2 ring-accent-600/25'
          : 'border-line hover:border-accent-600/40'
      }`}
    >
      {children}
      {active && (
        <span className="absolute -right-1 -top-1 grid h-4 w-4 place-items-center rounded-full bg-accent-600 text-white">
          <CheckIcon className="h-2.5 w-2.5" aria-hidden="true" />
        </span>
      )}
    </button>
  );
}

export function AvatarStudio({
  open,
  seed,
  onClose,
  onSaved,
}: {
  open: boolean;
  seed: string;
  onClose: () => void;
  /** persists the PNG through the existing profile-picture endpoint */
  onSaved: (pngDataUrl: string) => Promise<void>;
}) {
  const { toast } = useApp();
  const previewRef = useRef<HTMLDivElement>(null);
  const [config, setConfig] = useState<AvatarConfig>(() => avatarConfigFromSeed(seed));
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) setConfig(avatarConfigFromSeed(seed));
  }, [open, seed]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const set = <K extends keyof AvatarConfig>(key: K, value: AvatarConfig[K]) =>
    setConfig((c) => ({ ...c, [key]: value }));

  const save = async () => {
    setBusy(true);
    try {
      const png = await rasterize(previewRef.current, 512);
      await onSaved(png);
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="pn-modal fixed inset-0 z-50 grid place-items-center bg-black/45 p-3 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="ساخت آواتار"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="pn-modal-panel max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-line bg-surface-1 p-4 shadow-2xl dark:bg-surface-2">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-extrabold text-ink-900 dark:text-ink-100">موجود بانمک خودت را بساز</h2>
            <p className="mt-0.5 text-[0.7rem] text-ink-500 dark:text-ink-400">
              «نوتی»، دوست کوچولوی پرشی‌نوت را شکل و رنگ کن؛ همین تصویر در همه‌جا نمایش داده می‌شود.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-ink-500 hover:bg-black/[0.05] md:h-8 md:w-8 dark:text-ink-300 dark:hover:bg-white/[0.08]"
          >
            <CloseIcon className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-[180px_1fr]">
          <div className="flex flex-col items-center gap-3">
            <div
              ref={previewRef}
              className="h-[168px] w-[168px] overflow-hidden rounded-[34px] border border-line shadow-card"
            >
              <CuteAvatar fixedConfig config={config} className="h-full w-full" />
            </div>
            <div className="flex gap-1.5">
              <Button size="sm" variant="secondary" onClick={() => setConfig(randomAvatarConfig())}>
                <DiceIcon className="h-4 w-4" aria-hidden="true" />
                شانسی
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setConfig(avatarConfigFromSeed(seed))}
                aria-label="بازنشانی به آواتار پیش‌فرض"
              >
                <RestartIcon className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <span className="text-[0.7rem] font-bold text-ink-500 dark:text-ink-400">پس‌زمینه</span>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {AVATAR_BGS.map((bg, i) => (
                  <Choice key={bg.id} label={bg.label} active={config.bg === i} onClick={() => set('bg', i)}>
                    <span
                      className="h-7 w-7 rounded-lg"
                      style={{ background: `linear-gradient(135deg, ${bg.from}, ${bg.to})` }}
                    />
                  </Choice>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="text-[0.7rem] font-bold text-ink-500 dark:text-ink-400">رنگ بدن</span>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {AVATAR_SKINS.map((c, i) => (
                    <Choice key={c} label={`رنگ بدن ${i + 1}`} active={config.skin === i} onClick={() => set('skin', i)}>
                      <span className="h-7 w-7 rounded-full" style={{ background: c }} />
                    </Choice>
                  ))}
                </div>
              </div>
              <div>
                <span className="text-[0.7rem] font-bold text-ink-500 dark:text-ink-400">رنگ گوش و پنجه</span>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {AVATAR_HAIR_COLORS.map((c, i) => (
                    <Choice key={c} label={`گوش و پنجه ${i + 1}`} active={config.hairColor === i} onClick={() => set('hairColor', i)}>
                      <span className="h-7 w-7 rounded-full" style={{ background: c }} />
                    </Choice>
                  ))}
                </div>
              </div>
            </div>              <div>
                <span className="text-[0.7rem] font-bold text-ink-500 dark:text-ink-400">شکل موجود</span>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {EAR_FORMS.map((item) => (
                    <Choice
                      key={item.id}
                      label={item.label}
                      active={config.hair === item.id}
                      onClick={() => set('hair', item.id)}
                    >
                    <CuteAvatar fixedConfig config={{ ...config, hair: item.id, accessory: 0 }} className="h-10 w-10 rounded-lg" />
                  </Choice>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="text-[0.7rem] font-bold text-ink-500 dark:text-ink-400">چشم‌ها</span>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {EYE_STYLES.map((label, i) => (
                    <Choice key={label} label={label} active={config.eyes === i} onClick={() => set('eyes', i)}>
                      <CuteAvatar fixedConfig config={{ ...config, eyes: i, accessory: 0 }} className="h-10 w-10 rounded-lg" />
                    </Choice>
                  ))}
                </div>
              </div>
              <div>
                <span className="text-[0.7rem] font-bold text-ink-500 dark:text-ink-400">دهان</span>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {MOUTH_STYLES.map((label, i) => (
                    <Choice key={label} label={label} active={config.mouth === i} onClick={() => set('mouth', i)}>
                      <CuteAvatar fixedConfig config={{ ...config, mouth: i, accessory: 0 }} className="h-10 w-10 rounded-lg" />
                    </Choice>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <span className="text-[0.7rem] font-bold text-ink-500 dark:text-ink-400">اکسسوری</span>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {ACCESSORIES.map((label, i) => (
                    <Choice key={label} label={label} active={config.accessory === i} onClick={() => set('accessory', i)}>
                      <CuteAvatar fixedConfig config={{ ...config, accessory: i }} className="h-10 w-10 rounded-lg" />
                    </Choice>
                  ))}
                </div>
              </div>
              <div>
                <span className="text-[0.7rem] font-bold text-ink-500 dark:text-ink-400">رنگ شکم و لوازم</span>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {AVATAR_OUTFITS.map((c, i) => (
                    <Choice key={c} label={`شکم و لوازم ${i + 1}`} active={config.outfit === i} onClick={() => set('outfit', i)}>
                      <span className="h-7 w-7 rounded-lg" style={{ background: c }} />
                    </Choice>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3">
          <span className="me-auto text-[0.66rem] text-ink-400">
            تصویر به‌صورت PNG ۵۱۲×۵۱۲ در پروفایل ذخیره می‌شود.
          </span>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            انصراف
          </Button>
          <Button onClick={() => void save()} disabled={busy}>
            {busy ? <Spinner /> : <DisketteIcon className="h-4 w-4" aria-hidden="true" />}
            ذخیرهٔ آواتار
          </Button>
        </div>
      </div>
    </div>
  );
}
