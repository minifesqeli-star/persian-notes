import type { ReactNode } from 'react';
import { MagnifierZoomInIcon, MagnifierZoomOutIcon, MaximizeSquare2Icon } from '@/components/icons';
import { SaveStatusBadge } from '@/components/editor/SaveStatusBadge';
import { RibbonDropdown, RibbonMenuItem, RibbonMenuSection } from '@/editor/ribbon/RibbonUI';
import { faDigits } from '@/utils/fa';
import type { PageKind, SaveState } from '@/types';

export const PAGE_KIND_LABELS: Record<PageKind, string> = {
  framed: 'صفحه حاشیه‌دار',
  blank: 'صفحه ساده',
  notebook: 'صفحه دفترچه‌ای',
  booklet: 'جزوه کلاسیک',
  cover: 'صفحه جلد',
  toc: 'فهرست مطالب',
  cornell: 'برگهٔ کورنل',
  grid: 'برگهٔ مهندسی',
  exam: 'برگهٔ پاسخنامه',
  timeline: 'خط زمان',
  planner: 'برنامهٔ هفتگی',
};

/** بزرگ‌نمایی — همان کنترل فوتر وضعیت، قابل استفاده در هر فوتری */
export function ZoomControls({
  zoom,
  zoomIsManual,
  onZoomChange,
  onZoomFit,
}: {
  zoom: number;
  zoomIsManual: boolean;
  onZoomChange: (z: number) => void;
  onZoomFit: () => void;
}) {
  return (
    <div className="flex items-center gap-1 tabular-nums">
      <button
        type="button"
        onClick={() => onZoomChange(Math.max(0.5, Math.round((zoom - 0.1) * 100) / 100))}
        title="کوچک‌نمایی"
        aria-label="کوچک‌نمایی"
        className="flex h-6 w-6 items-center justify-center rounded-md text-ink-500 transition-colors hover:bg-surface-2 hover:text-ink-900 dark:hover:bg-surface-3 dark:hover:text-ink-100"
      >
        <MagnifierZoomOutIcon className="h-4 w-4" aria-hidden="true" />
      </button>

      <RibbonDropdown
        width={185}
        button={{
          title: zoomIsManual ? 'بزرگ‌نمایی دستی' : 'تناسب خودکار با عرض صفحه',
          label: <span className="text-[0.6875rem] font-semibold tabular-nums">{faDigits(Math.round(zoom * 100))}٪</span>,
        }}
      >
        <RibbonMenuSection label="بزرگ‌نمایی صفحه" />
        <RibbonMenuItem
          icon={<MaximizeSquare2Icon className="h-4 w-4" />}
          label="تناسب با عرض صفحه"
          hint={`${faDigits(Math.round(zoom * 100))}٪`}
          active={!zoomIsManual}
          onClick={onZoomFit}
        />
        {[0.5, 0.75, 1, 1.25, 1.5].map((z) => (
          <RibbonMenuItem
            key={z}
            label={`${faDigits(Math.round(z * 100))}٪`}
            active={zoomIsManual && Math.abs(zoom - z) < 0.005}
            onClick={() => onZoomChange(z)}
          />
        ))}
      </RibbonDropdown>

      <button
        type="button"
        onClick={() => onZoomChange(Math.min(1.5, Math.round((zoom + 0.1) * 100) / 100))}
        title="بزرگ‌نمایی"
        aria-label="بزرگ‌نمایی"
        className="flex h-6 w-6 items-center justify-center rounded-md text-ink-500 transition-colors hover:bg-surface-2 hover:text-ink-900 dark:hover:bg-surface-3 dark:hover:text-ink-100"
      >
        <MagnifierZoomInIcon className="h-4 w-4" aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={onZoomFit}
        title="تناسب با عرض صفحه"
        className={`pn-pen-fitdoc rounded-md px-1.5 py-0.5 text-[0.6875rem] font-medium transition-colors ${
          !zoomIsManual
            ? 'text-accent-700 dark:text-accent-300'
            : 'text-ink-500 hover:bg-surface-2 hover:text-ink-900 dark:hover:bg-surface-3'
        }`}
      >
        تناسب
      </button>
    </div>
  );
}

/** «صفحه ۲ از ۷» — همان جایگاه در فوتر */
export function PagePosition({ activePageNumber, totalPages }: { activePageNumber: number; totalPages: number }) {
  return (
    <span className="pn-pen-pagepos whitespace-nowrap font-medium text-ink-600 dark:text-ink-300">
      صفحه {faDigits(activePageNumber)} از {faDigits(totalPages)}
    </span>
  );
}

interface EditorStatusBarProps {
  saveState: SaveState;
  wordCount: number;
  activePageNumber: number;
  totalPages: number;
  activePageKind?: PageKind;
  zoom: number;
  zoomIsManual: boolean;
  onZoomChange: (z: number) => void;
  onZoomFit: () => void;
  collabPresence?: ReactNode;
}

export function EditorStatusBar({
  saveState,
  wordCount,
  activePageNumber,
  totalPages,
  activePageKind = 'framed',
  zoom,
  zoomIsManual,
  onZoomChange,
  onZoomFit,
  collabPresence,
}: EditorStatusBarProps) {
  return (
    <footer
      className="pn-editor-statusbar hidden h-8 shrink-0 items-center justify-between gap-3 border-t border-ink-200/70 bg-surface-1 px-3.5 text-[0.71875rem] text-ink-500 md:flex dark:border-ink-800/80 dark:text-ink-400"
      aria-label="نوار وضعیت سند"
    >
      {/* Right (RTL start): Save status + Word count */}
      <div className="flex items-center gap-2.5">
        <SaveStatusBadge state={saveState} />
        <span className="h-3 w-px bg-ink-200/80 dark:bg-ink-700" aria-hidden="true" />
        <span className="tabular-nums text-ink-500 dark:text-ink-400">{faDigits(wordCount)} کلمه</span>
      </div>

      {/* Center: Quiet active page kind + Collab */}
      <div className="flex items-center gap-2">
        <span className="text-[0.6875rem] font-medium text-ink-500 dark:text-ink-400">
          {PAGE_KIND_LABELS[activePageKind] ?? 'صفحه حاشیه‌دار'}
        </span>
        {collabPresence}
      </div>

      {/* Left (RTL end): Inline Zoom Controls + Page Position */}
      <div className="flex items-center gap-1 tabular-nums">
        <ZoomControls zoom={zoom} zoomIsManual={zoomIsManual} onZoomChange={onZoomChange} onZoomFit={onZoomFit} />

        <span className="mx-1 h-3 w-px bg-ink-200/80 dark:bg-ink-700" aria-hidden="true" />

        <PagePosition activePageNumber={activePageNumber} totalPages={totalPages} />
      </div>
    </footer>
  );
}
