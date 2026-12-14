import { useRef, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AddCircleIcon, AltArrowRightIcon, Book2Icon, DocumentsIcon, MagnifierIcon, MaximizeIcon, PaletteIcon, PenIcon, StarsIcon } from '@/components/icons';
import type { IconComponent } from '@/components/icons';

import { SampaAppMark } from '@/components/brand/BrandLogo';

export type HeaderNavTab = 'home' | 'insert' | 'design' | 'refs';

interface EditorHeaderProps {
  title: string;
  onTitleChange: (title: string) => void;
  readOnly?: boolean;
  activeTab: string;
  aiOpen: boolean;
  /** قلم (تبلت): دکمهٔ کنار دستیار — استودیوی قلم/تنظیمات را باز می‌کند */
  penOpen: boolean;
  onTogglePen: () => void;
  onSelectTab: (tab: HeaderNavTab) => void;
  onToggleAssistant: () => void;
  onToggleFind: () => void;
  onToggleFocus: () => void;
  /* kept for the host's API: the page count is reported by the footer
     status bar only, so the header never repeats it */
  activePageNumber: number;
  totalPages: number;
  pagesBarOpen: boolean;
  onTogglePagesBar: () => void;
  onBack: () => void;
  fileMenuSlot?: ReactNode;
}

const MODE_TABS: Array<{ id: HeaderNavTab; label: string; icon: IconComponent }> = [
  { id: 'home', label: 'نوشتن', icon: PenIcon },
  { id: 'insert', label: 'افزودن', icon: AddCircleIcon },
  { id: 'design', label: 'طراحی', icon: PaletteIcon },
  { id: 'refs', label: 'مراجع', icon: Book2Icon },
];

const CAPSULE_BTN =
  'inline-flex h-7 items-center justify-center gap-1 rounded-[8px] px-2 text-[0.75rem] font-medium text-ink-600 transition-[background-color,color,box-shadow,transform] duration-150 [transition-timing-function:var(--pn-ease-out)] hover:bg-surface-1/85 hover:text-ink-900 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500/45 dark:text-ink-300 dark:hover:bg-surface-3 dark:hover:text-ink-100';

export function EditorHeader({
  title,
  onTitleChange,
  readOnly = false,
  activeTab,
  aiOpen,
  penOpen,
  onTogglePen,
  onSelectTab,
  onToggleAssistant,
  onToggleFind,
  onToggleFocus,
  pagesBarOpen,
  onTogglePagesBar,
  onBack,
  fileMenuSlot,
}: EditorHeaderProps) {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const resolvedActive: HeaderNavTab | '' =
    activeTab === 'home' || activeTab === 'insert' || activeTab === 'design' || activeTab === 'refs'
      ? activeTab
      : '';

  const onTabKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const idx = Math.max(0, MODE_TABS.findIndex((t) => t.id === resolvedActive));
    const n = MODE_TABS.length;
    let next = -1;
    if (e.key === 'ArrowLeft') next = (idx + 1) % n;
    else if (e.key === 'ArrowRight') next = (idx - 1 + n) % n;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = n - 1;
    if (next >= 0) {
      e.preventDefault();
      onSelectTab(MODE_TABS[next].id);
      requestAnimationFrame(() => tabRefs.current[next]?.focus());
    }
  };

  return (
    <header
      dir="rtl"
      aria-label="سربرگ ویرایشگر"
      className="pn-editor-header flex h-12 shrink-0 items-center justify-between gap-2 border-b border-ink-200/75 bg-surface-1 px-2.5 sm:px-3.5 dark:border-ink-800/80"
    >
      {/* 1. Right (RTL start): Document Identity, File Menu & Workspace Mode Tabs */}
      <div className="flex min-w-0 items-center gap-1.5">
        <Link
          to="/"
          title="داشبورد سمپا"
          aria-label="صفحه اصلی سمپا"
          className="flex shrink-0 items-center justify-center rounded-lg p-0.5 transition-transform duration-150 hover:opacity-90 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500/45"
        >
          <SampaAppMark size={24} />
        </Link>

        <button
          type="button"
          onClick={onBack}
          /* یک دکمهٔ بازگشت برای همه‌چیز: در حالت قلم، بازگشت یعنی «خروج از
             حالت قلم» (فوتر دیگر دکمهٔ بازگشت جداگانه ندارد) و در حالت
             عادی یعنی «بازگشت به جزوه‌ها». */
          title={penOpen ? 'خروج از حالت قلم' : 'بازگشت به جزوه‌ها'}
          aria-label={penOpen ? 'خروج از حالت قلم' : 'بازگشت'}
          className="inline-flex h-8 shrink-0 items-center gap-0.5 rounded-lg px-1.5 text-[0.75rem] font-medium text-ink-500 transition-colors duration-150 hover:bg-surface-2 hover:text-ink-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500/45 dark:text-ink-400 dark:hover:bg-surface-3 dark:hover:text-ink-100"
        >
          <AltArrowRightIcon className="h-4 w-4" aria-hidden="true" />
          <span className="hidden xl:inline">{penOpen ? 'خروج از قلم' : 'جزوه‌ها'}</span>
        </button>

        {fileMenuSlot && <div className="hidden shrink-0 md:flex">{fileMenuSlot}</div>}

        <span className="hidden h-4 w-px shrink-0 bg-ink-200/75 md:inline-block dark:bg-ink-700" aria-hidden="true" />

        <div
          role="tablist"
          aria-label="بخش‌های ویرایشگر"
          onKeyDown={onTabKeyDown}
          className="pn-hscroll hidden md:flex min-w-0 items-center gap-0.5 rounded-xl bg-ink-100/85 p-0.5 dark:bg-surface-2"
        >
          {MODE_TABS.map((t, index) => {
            const Icon = t.icon;
            const isActive = t.id === resolvedActive;
            return (
              <button
                key={t.id}
                ref={(el) => { tabRefs.current[index] = el; }}
                type="button"
                role="tab"
                aria-selected={isActive}
                tabIndex={isActive || (resolvedActive === '' && index === 0) ? 0 : -1}
                onClick={() => onSelectTab(t.id)}
                className={`flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[9px] px-2.5 text-[0.75rem] transition-[background-color,color,box-shadow] duration-150 [transition-timing-function:var(--pn-ease-out)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500/45 ${
                  isActive
                    ? 'bg-surface-1 font-bold text-accent-800 shadow-[0_1px_2px_rgba(0,0,0,0.07)] dark:bg-surface-3 dark:text-accent-200'
                    : 'font-medium text-ink-500 hover:text-ink-900 dark:text-ink-400 dark:hover:text-ink-100'
                }`}
              >
                <Icon className="hidden h-4 w-4 opacity-80 lg:block" aria-hidden="true" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Center: the note title (the page count stays in the footer) */}
      <div className="pn-editor-title flex min-w-0 flex-1 items-center justify-center px-1">
        {readOnly ? (
          <span className="min-w-0 max-w-[280px] truncate text-[0.8125rem] font-semibold text-ink-800 dark:text-ink-100">
            {title || 'جزوه بدون عنوان'}
          </span>
        ) : (
          <input
            type="text"
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
            placeholder="عنوان جزوه..."
            aria-label="عنوان جزوه"
            className="h-8 min-w-0 w-full max-w-[280px] truncate rounded-lg border border-transparent bg-transparent px-2 text-center text-[0.8125rem] font-semibold text-ink-800 transition-[background-color,border-color] duration-150 hover:bg-surface-2/80 focus:border-accent-500/40 focus:bg-surface-2 focus:outline-none dark:text-ink-100 dark:hover:bg-surface-3/60"
          />
        )}
      </div>

      {/* 3. Left — Structured Hierarchy: [AI Studio CTA] · [Workspace Utility Capsule: Pages | Search | Focus] | [Account] */}
      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={onTogglePen}
          aria-pressed={penOpen}
          data-pen-trigger=""
          title="قلم — نوشتن و رسم روی صفحه"
          aria-label="قلم"
          className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl border px-2.5 text-[0.75rem] font-semibold transition-[background-color,border-color,color,box-shadow,transform] duration-150 [transition-timing-function:var(--pn-ease-out)] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink-500/35 ${
            penOpen
              ? 'border-ink-800 bg-ink-800 text-white shadow-xs dark:border-surface-3 dark:bg-surface-3 dark:text-ink-100'
              : 'border-ink-200/80 bg-surface-1 text-ink-700 hover:border-ink-300 hover:bg-surface-2 dark:border-ink-700 dark:bg-surface-2 dark:text-ink-200 dark:hover:bg-surface-3'
          }`}
        >
          <PenIcon className="h-4 w-4" aria-hidden="true" />
          <span className="hidden lg:inline">قلم</span>
        </button>

        <button
          type="button"
          onClick={onToggleAssistant}
          aria-pressed={aiOpen}
          title="دستیار هوشمند"
          className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl border px-2.5 text-[0.75rem] font-semibold transition-[background-color,border-color,color,box-shadow,transform] duration-150 [transition-timing-function:var(--pn-ease-out)] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500/45 ${
            aiOpen
              ? 'border-accent-700 bg-accent-700 text-white shadow-xs dark:border-accent-600 dark:bg-accent-600'
              : 'border-accent-500/20 bg-accent-500/8 text-accent-800 hover:border-accent-500/35 hover:bg-accent-500/14 dark:border-accent-400/20 dark:bg-accent-500/12 dark:text-accent-200 dark:hover:bg-accent-500/20'
          }`}
        >
          <StarsIcon className="h-4 w-4" aria-hidden="true" />
          <span className="hidden lg:inline">دستیار</span>
        </button>

        <div
          role="group"
          aria-label="ابزارهای فضای کار"
          className="hidden h-8 items-center gap-0.5 rounded-xl border border-ink-200/75 bg-ink-100/70 p-0.5 md:inline-flex dark:border-ink-700/75 dark:bg-surface-2"
        >
          <button
            type="button"
            onClick={onTogglePagesBar}
            aria-pressed={pagesBarOpen}
            title="صفحه‌ها"
            aria-label="صفحه‌ها"
            className={`inline-flex h-7 items-center gap-1 rounded-[8px] px-2 text-[0.75rem] font-semibold transition-[background-color,color,box-shadow,transform] duration-150 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500/45 ${
              pagesBarOpen && !aiOpen
                ? 'bg-surface-1 text-ink-900 shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-surface-3 dark:text-ink-100'
                : 'text-ink-600 hover:bg-surface-1/75 hover:text-ink-900 dark:text-ink-300 dark:hover:bg-surface-3'
            }`}
          >
            <DocumentsIcon className="h-4 w-4 opacity-75" aria-hidden="true" />
          </button>

          <span className="h-3.5 w-px bg-ink-200/80 dark:bg-ink-700/80" aria-hidden="true" />

          <button type="button" onClick={onToggleFind} title="جست‌وجو در متن (Ctrl+F)" aria-label="جست‌وجو" className={`${CAPSULE_BTN} w-7 px-0`}>
            <MagnifierIcon className="h-4 w-4" aria-hidden="true" />
          </button>
          <button type="button" onClick={onToggleFocus} title="حالت تمرکز (Ctrl+Shift+F)" aria-label="حالت تمرکز" className={`${CAPSULE_BTN} w-7 px-0`}>
            <MaximizeIcon className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        {penOpen && (
          <button type="button" onClick={onToggleFocus} title="حالت تمرکز" aria-label="حالت تمرکز" className={`${CAPSULE_BTN} h-8 w-8 px-0 md:hidden`}>
            <MaximizeIcon className="h-4 w-4" aria-hidden="true" />
          </button>
        )}

      </div>
    </header>
  );
}
