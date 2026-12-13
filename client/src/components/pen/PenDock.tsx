import { useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import {
  SettingsMinimalisticIcon,
  TrashBinMinimalisticIcon,
  UndoLeftIcon,
  WaterdropIcon,
} from '@/components/icons';
import { ColorPalette } from '@/components/editor/ColorPalette';
import { SaveStatusBadge } from '@/components/editor/SaveStatusBadge';
import { ZoomControls } from '@/components/editor/EditorStatusBar';
import type { SaveState } from '@/types';
import { PEN_COLORS, penStore, usePen, type PenTool } from './penStore';
import { PenToolArt } from './PenToolArt';
import { PenContextControls } from './PenSettingsPanel';

/* ════════════════════════════════════════════════════════════════════════
   فوتر ویرایشگر در حالت قلم — یک نوار، با یک برجستگی میانی

   ساختار (راست ← چپ، RTL):

     سمت راست (سطح اصلی)  وضعیت حالت قلم · وضعیت ذخیرهٔ خودکار · کلمه‌ها
                          سپس رنگ‌های پرکاربرد + دکمهٔ رنگ سفارشی
     میانه (برجستگی)      ابزارها — قلم، مداد، هایلایتر، ماژیک، پاک‌کن، نشانگر
     سمت چپ (سطح اصلی)    کنترل‌های متناسب ابزار (ضخامت/شفافیت/اندازهٔ پاک‌کن)
                          · تنظیمات، سطل زباله، سپس زوم و واگرد

   فوتر یک سطح است: هیچ کپسول شناور یا نوار جداگانه‌ای وجود ندارد. برجستگی
   میانی همان جنس و همان رنگ فوتر است و فقط با گوشهٔ ملایم و یک خط مویی
   بالایش از سطح اصلی جدا می‌شود؛ بقیهٔ اجزا در همان سطح و هم‌تراز می‌مانند.

   شمارهٔ صفحه، نوع صفحه و تعداد کلمه اینجا نمایش داده نمی‌شوند؛ جای آن‌ها را
   واگرد و سطل زباله گرفته‌اند.

   تنظیمات قلم دیگر کارت شناور بالای فوتر نیست: مثل بقیهٔ ابزارها، ستون چپ
   را از پنل صفحات می‌گیرد و همان سرتیتر/دکمهٔ بازگشتِ آن ستون را دارد.
   دکمهٔ «بازگشت» هم آنِ نوار بالایی است؛ فوتر دکمهٔ بازگشت جداگانه ندارد.
   ════════════════════════════════════════════════════════════════════════ */

const TOOLS: Array<{ id: PenTool; label: string }> = [
  { id: 'pen', label: 'قلم' },
  { id: 'pencil', label: 'مداد' },
  { id: 'highlighter', label: 'هایلایتر' },
  { id: 'marker', label: 'ماژیک' },
  { id: 'eraser', label: 'پاک‌کن' },
  { id: 'laser', label: 'نشانگر' },
];

/* رنگ‌های پرکاربرد — از همان پالت مشترک قلم (PEN_COLORS) */
const QUICK_COLORS: string[] = [PEN_COLORS[0], PEN_COLORS[2], PEN_COLORS[3], PEN_COLORS[6], PEN_COLORS[5]];

const ICONBTN =
  'pn-pen-iconbtn flex h-6 w-6 shrink-0 items-center justify-center rounded-[2px] text-ink-500 transition-colors duration-150 hover:bg-surface-2 hover:text-ink-900 disabled:opacity-35 dark:text-ink-400 dark:hover:bg-surface-3 dark:hover:text-ink-100';

export function PenDock({
  settingsOpen,
  onToggleSettings,
  onUndo,
  onClear,
  canUndo,
  saveState,
  zoom,
  zoomIsManual,
  onZoomChange,
  onZoomFit,
  collabPresence,
}: {
  /** پنل تنظیمات قلم هم‌اکنون ستون چپ را گرفته است */
  settingsOpen: boolean;
  onToggleSettings: () => void;
  onUndo: () => void;
  onClear: () => void;
  canUndo: boolean;
  saveState: SaveState;
  zoom: number;
  zoomIsManual: boolean;
  onZoomChange: (z: number) => void;
  onZoomFit: () => void;
  collabPresence?: ReactNode;
}) {
  const pen = usePen();
  const colorRef = useRef<HTMLButtonElement | null>(null);
  const toolRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [colorOpen, setColorOpen] = useState(false);
  const tool = TOOLS.find((t) => t.id === pen.tool) ?? TOOLS[0]!;

  /* WAI-ARIA radiogroup: RTL → ArrowLeft جلو، ArrowRight عقب */
  const onToolsKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const index = TOOLS.findIndex((t) => t.id === pen.tool);
    const n = TOOLS.length;
    let next = index;
    if (e.key === 'ArrowLeft') next = (index + 1) % n;
    else if (e.key === 'ArrowRight') next = (index - 1 + n) % n;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = n - 1;
    else return;
    e.preventDefault();
    penStore.set({ tool: TOOLS[next]!.id });
    requestAnimationFrame(() => toolRefs.current[next]?.focus());
  };

  return (
    <footer dir="rtl" className="pn-pen-dock" aria-label="ابزار قلم">
      {/* ── سمت راستِ سطح اصلی: وضعیت‌ها، سپس رنگ‌ها ─────────────────── */}
      <div className="pn-pen-side pn-pen-side--start">
        <div className="pn-pen-meta">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/15 dark:ring-white/20"
            style={{ background: pen.color }}
            aria-hidden="true"
          />
          <span className="pn-pen-meta-title">حالت قلم</span>
          <span className="pn-pen-meta-sep" aria-hidden="true">·</span>
          <span className="pn-pen-meta-tool">{tool.label}</span>
          <span className="pn-pen-meta-div" aria-hidden="true" />
          <SaveStatusBadge state={saveState} />
          {collabPresence}
        </div>

        <div className="pn-pen-colors">
          {QUICK_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              title={c}
              aria-label={`رنگ ${c}`}
              aria-pressed={pen.color.toLowerCase() === c.toLowerCase()}
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => penStore.set({ color: c })}
              className={`pn-pen-swatch ${pen.color.toLowerCase() === c.toLowerCase() ? 'is-on' : ''}`}
              style={{ background: c }}
            />
          ))}
          <button
            ref={colorRef}
            type="button"
            title="رنگ سفارشی"
            aria-label="رنگ سفارشی"
            aria-haspopup="dialog"
            aria-expanded={colorOpen}
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => setColorOpen((v) => !v)}
            className={`pn-pen-color-more ${colorOpen ? 'is-open' : ''}`}
          >
            <WaterdropIcon className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* ── برجستگی میانی: فقط ابزارها ───────────────────────────────── */}
      <div className="pn-pen-bump">
        <div
          role="radiogroup"
          aria-label="ابزارهای قلم"
          onKeyDown={onToolsKeyDown}
          className="pn-pen-tools"
        >
          {TOOLS.map((item, index) => {
            const selected = pen.tool === item.id;
            return (
              <button
                key={item.id}
                ref={(el) => { toolRefs.current[index] = el; }}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={item.label}
                title={item.label}
                tabIndex={selected ? 0 : -1}
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => penStore.set({ tool: item.id })}
                className={`pn-pen-tool transition-[color,background-color] duration-150 [transition-timing-function:var(--pn-ease-out)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500/45 ${
                  selected
                    ? 'bg-accent-500/10 text-accent-700 dark:text-accent-300'
                    : 'text-ink-500 hover:bg-surface-2 hover:text-ink-900 dark:text-ink-400 dark:hover:bg-surface-3 dark:hover:text-ink-100'
                }`}
              >
                <PenToolArt tool={item.id} />
              </button>
            );
          })}
        </div>
      </div>

      {/* ── سمت چپِ سطح اصلی: شفافیت + تنظیمات، سپس زوم، واگرد و پاک‌کردن ── */}
      <div className="pn-pen-side pn-pen-side--end">
        <div className="pn-pen-group">
          <PenContextControls />
          <button
            type="button"
            title="تنظیمات قلم"
            aria-label="تنظیمات قلم"
            aria-pressed={settingsOpen}
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => { if (colorOpen) setColorOpen(false); onToggleSettings(); }}
            className={`${ICONBTN} ${settingsOpen ? 'bg-accent-500/10 !text-accent-700 dark:!text-accent-300' : ''}`}
          >
            <SettingsMinimalisticIcon className="h-4 w-4" aria-hidden="true" />
          </button>
          {/* سطل زباله دقیقاً سمت چپ تنظیمات قلم می‌نشیند (چیدمان RTL) */}
          <button type="button" title="پاک‌کردن نوشتهٔ این صفحه (قابل برگشت)" aria-label="پاک‌کردن همه" disabled={!canUndo} onPointerDown={(e) => e.preventDefault()} onClick={onClear} className={`${ICONBTN} hover:!text-rose-600`}>
            <TrashBinMinimalisticIcon className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="pn-pen-group pn-pen-group--end">
          <ZoomControls zoom={zoom} zoomIsManual={zoomIsManual} onZoomChange={onZoomChange} onZoomFit={onZoomFit} />
          <span className="pn-pen-meta-div" aria-hidden="true" />
          <button type="button" title="واگرد" aria-label="واگرد" disabled={!canUndo} onPointerDown={(e) => e.preventDefault()} onClick={onUndo} className={ICONBTN}>
            <UndoLeftIcon className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <ColorPalette
        anchorRef={colorRef}
        open={colorOpen}
        onClose={() => setColorOpen(false)}
        value={pen.color}
        onPick={(color) => penStore.set({ color })}
      />
    </footer>
  );
}
