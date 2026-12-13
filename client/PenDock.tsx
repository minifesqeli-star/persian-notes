import { useEffect, useRef } from 'react';
import { CloseIcon, TrashBinMinimalisticIcon, UndoLeftIcon } from '@/components/icons';
import { penStore, usePen, type PenTool } from './penStore';
import { PenToolArt } from './PenToolArt';
import { PenAdvancedPanel, PenColorGrid, PenWidthControl } from './PenSettingsPanel';

/* ════════════════════════════════════════════════════════════════════════
   داک قلم — یک ردیف، هم‌سطحِ فوترِ پایینِ ویرایشگر

   نوار قلم دیگر یک نوار جداگانهٔ همیشگی بالای فوتر نیست: همان ردیف پایینی
   ویرایشگر است (هم‌قد و هم‌رنگ نوار وضعیت) و تنها یک خط موی‌باریک آن را از
   بوم جدا می‌کند.

   پالت ابزار پیش‌فرض بسته است؛ با دکمهٔ «ابزار و رنگ» بالای همین ردیف و
   چسبیده به آن باز می‌شود (بدون فاصله، قوس یا سایهٔ کارت شناور) تا وقتی
   کسی ابزار عوض نمی‌کند، ارتفاعی از بوم نگیرد. قلم‌ها کوتاه‌تر شده‌اند و
   نوکشان روی خط جداکننده می‌ایستد؛ واگرد/پاک‌کردن و بستن در خود ردیف‌اند.
   ════════════════════════════════════════════════════════════════════════ */

const TOOLS: Array<{ id: PenTool; label: string; tint: string }> = [
  { id: 'pen', label: 'قلم', tint: '#334155' },
  { id: 'pencil', label: 'مداد', tint: '#b45309' },
  { id: 'highlighter', label: 'هایلایتر', tint: '#f59e0b' },
  { id: 'marker', label: 'ماژیک', tint: '#111827' },
  { id: 'eraser', label: 'پاک‌کن', tint: '#fb7185' },
  { id: 'laser', label: 'لیزر', tint: '#ef4444' },
];

export function PenDock({
  open,
  advancedOpen,
  onTogglePanel,
  onToggleAdvanced,
  onUndo,
  onClear,
  canUndo,
  onExit,
}: {
  open: boolean;
  advancedOpen: boolean;
  onTogglePanel: () => void;
  onToggleAdvanced: () => void;
  onUndo: () => void;
  onClear: () => void;
  canUndo: boolean;
  onExit: () => void;
}) {
  const pen = usePen();
  const rootRef = useRef<HTMLElement | null>(null);
  const toggleRef = useRef(onTogglePanel);
  toggleRef.current = onTogglePanel;
  const toolLabel = TOOLS.find((t) => t.id === pen.tool)?.label ?? 'قلم';

  /* کلیک بیرون پالت / Escape پالت را می‌بندد، ولی داک را نه */
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current?.contains(e.target as Node)) return;
      if ((e.target as HTMLElement | null)?.closest?.('[data-pen-trigger]')) return;
      toggleRef.current();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') toggleRef.current();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <footer ref={rootRef} dir="rtl" className="pn-pen-dock" aria-label="ابزار قلم">
      {open && (
        <div className="pn-pen-cascade" id="pn-pen-palette" role="dialog" aria-label="پالت قلم">
          <div className="pn-pen-row">
            <div className="pn-pen-pens" role="group" aria-label="ابزارهای قلم">
              {TOOLS.map((tool) => {
                const selected = pen.tool === tool.id;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    title={tool.label}
                    aria-label={tool.label}
                    aria-pressed={selected}
                    onPointerDown={(e) => e.preventDefault()}
                    onClick={() => penStore.set({ tool: tool.id })}
                    className={`pn-pen-pick ${selected ? 'is-active' : ''}`}
                    style={{ ['--pn-art-tint' as string]: tool.tint }}
                  >
                    <span className="pn-pen-pick-art">
                      <PenToolArt tool={tool.id} />
                    </span>
                  </button>
                );
              })}
            </div>

            <PenWidthControl advancedOpen={advancedOpen} onToggleAdvanced={onToggleAdvanced} />

            <span className="pn-pen-sep" aria-hidden="true" />

            <PenColorGrid />

            {advancedOpen && <PenAdvancedPanel />}
          </div>
        </div>
      )}

      <div className="pn-pen-dockbar">
        <div className="pn-pen-meta">
          <span className="pn-pen-dock-badge" aria-hidden="true">
            <span className="pn-pen-dock-dot" style={{ background: pen.color }} />
          </span>
          <span className="pn-pen-dock-state">حالت قلم</span>
          <span className="pn-pen-dock-chip">{toolLabel}</span>
          <span className="pn-pen-dock-hint tabular-nums">ضخامت {pen.width.toFixed(1)} · ذخیرهٔ خودکار</span>
        </div>

        <div className="pn-pen-actions">
          <button
            type="button"
            title="واگرد آخرین ضربه"
            aria-label="واگرد"
            disabled={!canUndo}
            onPointerDown={(e) => e.preventDefault()}
            onClick={onUndo}
            className="pn-pen-dockbtn"
          >
            <UndoLeftIcon className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            title="پاک‌کردن نوشتهٔ این صفحه"
            aria-label="پاک‌کردن همه"
            disabled={!canUndo}
            onPointerDown={(e) => e.preventDefault()}
            onClick={onClear}
            className="pn-pen-dockbtn is-danger"
          >
            <TrashBinMinimalisticIcon className="h-4 w-4" aria-hidden="true" />
          </button>
          <span className="pn-pen-dock-sep" aria-hidden="true" />
          <button
            type="button"
            title={open ? 'بستن پالت ابزار' : 'بازکردن پالت ابزار'}
            aria-label="ابزار و رنگ قلم"
            aria-expanded={open}
            aria-controls="pn-pen-palette"
            onPointerDown={(e) => e.preventDefault()}
            onClick={onTogglePanel}
            className={`pn-pen-palettebtn ${open ? 'is-open' : ''}`}
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d="M4 8.5h16M4 15.5h16" strokeLinecap="round" />
              <circle cx="9" cy="8.5" r="2.1" fill="currentColor" stroke="none" />
              <circle cx="15" cy="15.5" r="2.1" fill="currentColor" stroke="none" />
            </svg>
            <span className="pn-pen-palettebtn-text">ابزار و رنگ</span>
          </button>
          <button
            type="button"
            title="خروج از حالت قلم"
            aria-label="خروج از حالت قلم"
            onPointerDown={(e) => e.preventDefault()}
            onClick={onExit}
            className="pn-pen-dockbtn"
          >
            <CloseIcon className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </footer>
  );
}
