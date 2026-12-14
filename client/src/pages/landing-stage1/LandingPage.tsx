import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  type Variants,
} from 'framer-motion';
/* the trimmed set this page actually draws (icons/landing.tsx) — importing
   from '@/components/icons' here would pull the whole catalogue into the
   visitor's first paint */
import { AltArrowDownIcon, ArrowLeftIcon, ArrowLeftUpIcon, Book2Icon, CalculatorMinimalisticIcon, ChatSquareIcon, CheckCircleIcon, CheckIcon, CloseIcon, CloudIcon, CursorClickIcon, DocumentTextIcon, DownloadIcon, FileTypeIcon, GlobeIcon, HighlighterIcon, LayersIcon, LayoutListIcon, LightbulbIcon, ListIcon, MagicWand3Icon, MagnifierIcon, MenuDotsIcon, PaletteIcon, PenIcon, PlayIcon, PrinterIcon, ShieldCheckIcon, StarsIcon, TextAlignRightIcon, TextBoldIcon, TextFieldIcon, TextItalicIcon, UsersGroupRoundedIcon } from '@/components/icons/landing';
import type { IconComponent } from '@/components/icons/core';

import {
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { Link } from 'react-router-dom';

import { SampaWordmark } from '@/components/brand/BrandLogo';
import { LANDING_FAQS } from '@/content/faqs';

import { useIsPhone } from '@/hooks/useIsPhone';
import './LandingPage.css';
import './phoneLanding.css';

type TabId = 'write' | 'ai' | 'collab' | 'export';
type ExportFormat = 'pdf' | 'word' | 'html' | 'pnote';

type ExportFormatItem = {
  id: ExportFormat;
  icon: IconComponent;
  title: string;
  sub: string;
  stamp: string;
};

const EXPORT_FORMATS: ExportFormatItem[] = [
  {
    id: 'pdf',
    icon: PrinterIcon,
    title: 'PDF چاپی',
    sub: 'دقیقاً مثل صفحه‌های ویرایشگر',
    stamp: 'آمادهٔ چاپ',
  },
  {
    id: 'word',
    icon: FileTypeIcon,
    title: 'Word',
    sub: 'برای ویرایش بیشتر',
    stamp: 'آمادهٔ Word',
  },
  {
    id: 'html',
    icon: GlobeIcon,
    title: 'HTML',
    sub: 'برای انتشار در وب',
    stamp: 'آمادهٔ انتشار',
  },
  {
    id: 'pnote',
    icon: LayersIcon,
    title: 'فایل .pnote',
    sub: 'پشتیبان کامل سند',
    stamp: 'بستهٔ کامل',
  },
];

type TabItem = {
  id: TabId;
  label: string;
  icon: IconComponent;
  hint: string;
};

const TABS: TabItem[] = [
  {
    id: 'write',
    label: 'نوشتن',
    icon: PenIcon,
    hint: 'صفحه‌های واقعی A4 با سربرگ، پاورقی و شماره‌گذاری خودکار.',
  },
  {
    id: 'ai',
    label: 'هوش مصنوعی',
    icon: StarsIcon,
    hint: 'پیشنهاد دستیار را ببین، مقایسه کن و فقط با تأیید خودت اعمال کن.',
  },
  {
    id: 'collab',
    label: 'همکاری',
    icon: UsersGroupRoundedIcon,
    hint: 'هم‌زمان با هم‌کلاسی‌ها بنویس و نشانگر آن‌ها را زنده ببین.',
  },
  {
    id: 'export',
    label: 'خروجی',
    icon: DownloadIcon,
    hint: 'PDF، Word، HTML یا فایل بومی .pnote — با همان صفحه‌بندی.',
  },
];

type ProofItem = {
  icon: IconComponent;
  title: string;
  note: string;
  visual: 'page' | 'diff' | 'people' | 'files' | 'palette';
};

const PROOFS: ProofItem[] = [
  { icon: DocumentTextIcon, title: 'صفحهٔ واقعی A4', note: 'چاپ یک‌به‌یک', visual: 'page' },
  { icon: MagicWand3Icon, title: 'دستیار با تأیید', note: 'مقایسه پیش از اعمال', visual: 'diff' },
  { icon: UsersGroupRoundedIcon, title: 'همکاری زنده', note: 'نشانگر هم‌کلاسی', visual: 'people' },
  { icon: DownloadIcon, title: 'خروجی چندگانه', note: 'PDF · Word · HTML', visual: 'files' },
  { icon: PaletteIcon, title: 'ظاهر دلخواه', note: 'پالت و فونت', visual: 'palette' },
];

const fadeUp: Variants = {
  hidden: { opacity: 0, y: 22 },
  show: { opacity: 1, y: 0, transition: { duration: 0.62, ease: 'easeOut' } },
};

const stagger: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.09, delayChildren: 0.08 } },
};

const cx = (...parts: Array<string | false | null | undefined>) =>
  parts.filter(Boolean).join(' ');

function reveal(reduce: boolean) {
  return reduce
    ? {}
    : {
        initial: 'hidden' as const,
        whileInView: 'show' as const,
        viewport: { once: true, amount: 0.18 },
        variants: fadeUp,
      };
}

function heroReveal(reduce: boolean) {
  return reduce
    ? {}
    : { initial: 'hidden' as const, animate: 'show' as const, variants: fadeUp };
}
function PaperPage({
  aiMode = false,
  aiApplied = false,
  collab = false,
  exportFormat = null,
}: {
  aiMode?: boolean;
  aiApplied?: boolean;
  collab?: boolean;
  exportFormat?: ExportFormat | null;
}) {
  const stamp = exportFormat
    ? EXPORT_FORMATS.find((item) => item.id === exportFormat) ?? null
    : null;
  const StampIcon = stamp?.icon;

  return (
    <div className="pn-paper" dir="rtl">
      <div className="pn-paper-top">
        <span>جزوهٔ فیزیولوژی · فصل ۳</span>
        <span>صفحهٔ ۳</span>
      </div>
      <div className="pn-paper-rule" />

      <h3 className="pn-paper-title">سیکل قلبی</h3>
      <p className="pn-paper-lead">
        قلب یک پمپ عضلانی است که خون را در دو مسیر ششی و سیستمیک به گردش درمی‌آورد.
      </p>

      <div className="pn-paper-section">
        <span className="pn-paper-index">۰۱</span>
        <h4>برون‌ده قلبی</h4>
      </div>
      <p className="pn-paper-text">
        حجم خونی که در یک دقیقه از بطن چپ خارج می‌شود؛ حاصل‌ضرب ضربان قلب در حجم ضربه‌ای.
      </p>
      <p className={cx('pn-paper-text', aiMode && 'pn-ai-highlight')}>
        قلب خون را {aiApplied ? 'به سراسر بدن پمپاژ می‌کند.' : 'پمپ می‌کند.'}
        {aiMode && <StarsIcon className="pn-inline-sparkle" aria-hidden="true" />}
      </p>

      <div className="pn-note-box">
        <div className="pn-note-head">
          <LightbulbIcon className="pn-paper-icon" aria-hidden="true" />
          نکتهٔ امتحانی
        </div>
        <p>برون‌ده قلبی در حالت استراحت حدود ۵ لیتر در دقیقه است.</p>
      </div>

      <div className="pn-equation">
        <div className="pn-equation-formula" dir="ltr">CO = HR × SV</div>
        <div className="pn-equation-caption">برون‌ده = ضربان قلب × حجم ضربه‌ای</div>
      </div>

      <div className="pn-paper-facts">
        <div>
          <span>ضربان قلب</span>
          <strong>۷۲ <small>ضربه/دقیقه</small></strong>
        </div>
        <div>
          <span>حجم ضربه‌ای</span>
          <strong>۷۰ <small>میلی‌لیتر</small></strong>
        </div>
        <div>
          <span>برون‌ده</span>
          <strong>۵ <small>لیتر/دقیقه</small></strong>
        </div>
      </div>

      {collab && (
        <>
          <div className="pn-collab-cursor pn-collab-cursor--sara" aria-hidden="true">
            <svg viewBox="0 0 24 24" focusable="false">
              <path d="M5 3l14 9-6.5 1.4L9 20z" />
            </svg>
            <span>سالار</span>
          </div>
          <div className="pn-collab-cursor pn-collab-cursor--ali" aria-hidden="true">
            <svg viewBox="0 0 24 24" focusable="false">
              <path d="M5 3l14 9-6.5 1.4L9 20z" />
            </svg>
            <span>علی</span>
          </div>
          <div className="pn-comment-card">
            <span className="pn-comment-avatar" aria-hidden="true">ع</span>
            <div>
              <b>علی</b>
              <p>این تعریف را با هم چک کنیم؟</p>
            </div>
          </div>
        </>
      )}

      {stamp && StampIcon && (
        <span className={cx('pn-paper-stamp', `pn-paper-stamp--${stamp.id}`)}>
          <StampIcon aria-hidden="true" />
          {stamp.stamp}
        </span>
      )}

      <div className="pn-paper-foot">
        <span>جزوهٔ فیزیولوژی</span>
        <span>۳ / ۱۲</span>
      </div>
    </div>
  );
}

function HeroScene({ reduce, phone }: { reduce: boolean; phone: boolean }) {
  const sceneRef = useRef<HTMLDivElement>(null);
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const rotateX = useSpring(useTransform(pointerY, [-0.5, 0.5], [6, -6]), {
    stiffness: 110,
    damping: 18,
  });
  const rotateY = useSpring(useTransform(pointerX, [-0.5, 0.5], [-9, 9]), {
    stiffness: 110,
    damping: 18,
  });

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (reduce || !sceneRef.current) return;
    const rect = sceneRef.current.getBoundingClientRect();
    pointerX.set(Math.max(-0.5, Math.min(0.5, (event.clientX - rect.left) / rect.width - 0.5)));
    pointerY.set(Math.max(-0.5, Math.min(0.5, (event.clientY - rect.top) / rect.height - 0.5)));
  };

  const resetPointer = () => {
    pointerX.set(0);
    pointerY.set(0);
  };

  return (
    <motion.div
      ref={sceneRef}
      className="pn-scene"
      aria-hidden="true"
      onPointerDown={phone ? handlePointerMove : undefined}
      onPointerMove={handlePointerMove}
      onPointerUp={phone ? resetPointer : undefined}
      onPointerCancel={resetPointer}
      onPointerLeave={resetPointer}
    >
      <div className="pn-scene-glow" />
      <div className="pn-scene-ring" />
      <div className="pn-scene-shadow" />
      <motion.div
        className="pn-scene-stage"
        style={reduce ? undefined : { rotateX, rotateY }}
      >
        <div className="pn-sheet pn-sheet-back-2" />
        <div className="pn-sheet pn-sheet-back-1" />

        {/* Noti's paw and the page share one plane, including touch and idle tilt. */}
        <div className="pn-sheet-front">
          <div className="pn-sheet pn-sheet-main">
            <PaperPage />
            <span className="pn-sheet-badge">
              <DocumentTextIcon aria-hidden="true" />
              A4
            </span>
          </div>
          <img
            src={phone ? '/brand/noti/noti-hero-mobile.webp' : '/brand/noti/noti-hero.webp'}
            width={900}
            height={602}
            alt=""
            className="pn-hero-noti"
            draggable={false}
            fetchPriority="high"
          />
        </div>

        <div className="pn-float pn-toolbar">
          <span className="pn-tool-btn pn-tool-btn--active" title="درشت">
            <TextBoldIcon className="h-4 w-4" />
          </span>
          <span className="pn-tool-btn" title="کج">
            <TextItalicIcon className="h-4 w-4" />
          </span>
          <span className="pn-tool-divider" />
          <span className="pn-tool-btn" title="راست‌چین">
            <TextAlignRightIcon className="h-4 w-4" />
          </span>
          <span className="pn-tool-btn" title="فهرست">
            <ListIcon className="h-4 w-4" />
          </span>
          <span className="pn-tool-btn" title="هایلایت">
            <HighlighterIcon className="h-4 w-4" />
          </span>
          <span className="pn-tool-divider" />
          <span className="pn-tool-btn" title="فونت">
            <TextFieldIcon className="h-4 w-4" />
          </span>
          <span className="pn-tool-btn" title="بیشتر">
            <MenuDotsIcon className="h-4 w-4" />
          </span>
        </div>

        <div className="pn-float pn-ai-card">
          <div className="flex items-center gap-1.5">
            <span className="pn-live-dot" />
            <span className="text-[10px] font-extrabold text-ink-900 dark:text-ink-100">
              پیشنهاد دستیار
            </span>
            <span className="pn-demo-chip mr-auto">پیش‌نمایش</span>
          </div>
          <div className="mt-1.5 rounded-md border border-line bg-surface-2/[0.55] p-1.5">
            <span className="block text-[8px] font-extrabold text-ink-400">قبل</span>
            <p className="m-0 text-[10px] leading-6 text-ink-500 line-through decoration-rose-400/70">
              قلب خون را پمپ می‌کند.
            </p>
            <span className="mt-1 block text-[8px] font-extrabold text-emerald-600 dark:text-emerald-400">بعد</span>
            <p className="m-0 text-[10px] font-semibold leading-6 text-ink-800 dark:text-ink-100">
              قلب خون را به سراسر بدن پمپاژ می‌کند.
            </p>
          </div>
          <div className="mt-1.5 flex gap-1">
            <span className="inline-flex items-center gap-1 rounded bg-accent-600 px-1.5 py-1 text-[8px] font-extrabold text-white">
              <CheckIcon className="h-2.5 w-2.5" />
              اعمال
            </span>
            <span className="inline-flex items-center gap-1 rounded border border-line px-1.5 py-1 text-[8px] font-bold text-ink-500">
              <CloseIcon className="h-2.5 w-2.5" />
              رد
            </span>
          </div>
        </div>

        <div className="pn-export-chips">
          <span className="pn-export-chip pn-export-chip--accent">
            <DocumentTextIcon className="h-3.5 w-3.5" />
            PDF
          </span>
          <span className="pn-export-chip">
            <FileTypeIcon className="h-3.5 w-3.5" />
            Word
          </span>
          <span className="pn-export-chip">
            <LayersIcon className="h-3.5 w-3.5" />
            .pnote
          </span>
        </div>

        <div className="pn-hero-cursor">
          <svg viewBox="0 0 24 24" focusable="false">
            <path d="M5 3l14 9-6.5 1.4L9 20z" />
          </svg>
          <span>سالار</span>
        </div>
      </motion.div>
    </motion.div>
  );
}
function AiPanel({
  applied,
  rejected,
  onApply,
  onReject,
  onReset,
}: {
  applied: boolean;
  rejected: boolean;
  onApply: () => void;
  onReject: () => void;
  onReset: () => void;
}) {
  return (
    <>
      <div className="pn-panel-head">
        <StarsIcon className="h-4 w-4" aria-hidden="true" />
        <span>دستیار سمپا نوت</span>
        <span className="pn-demo-chip">پیش‌نمایش</span>
      </div>

      {applied ? (
        <>
          <div className="pn-panel-success mt-3">
            <CheckCircleIcon className="h-4 w-4" aria-hidden="true" />
            تغییر اعمال شد.
          </div>
          <p className="pn-panel-note">
            متن صفحه به‌روز شد؛ این تغییر فقط در همین پیش‌نمایش است.
          </p>
          <button type="button" className="pn-panel-reset" onClick={onReset}>
            <CloseIcon className="h-3.5 w-3.5" aria-hidden="true" />
            بازگردانی
          </button>
        </>
      ) : rejected ? (
        <>
          <div className="mt-3 rounded-md border border-line bg-surface-2/40 p-2 text-[9px] font-bold leading-6 text-ink-500">
            پیشنهاد رد شد. متن دست‌نخورده ماند.
          </div>
          <button type="button" className="pn-panel-reset" onClick={onReset}>
            <StarsIcon className="h-3.5 w-3.5" aria-hidden="true" />
            دوباره ببین
          </button>
        </>
      ) : (
        <>
          <div className="pn-panel-label">بازنویسی روان</div>
          <div className="pn-diff">
            <div className="pn-diff-row pn-diff-row--old">
              <span className="pn-diff-tag">قبل</span>
              <p>قلب خون را پمپ می‌کند.</p>
            </div>
            <div className="pn-diff-row pn-diff-row--new">
              <span className="pn-diff-tag">بعد</span>
              <p>قلب خون را به سراسر بدن پمپاژ می‌کند.</p>
            </div>
          </div>
          <p className="pn-panel-note">فعل دقیق‌تر شد و جمله روان‌تر.</p>
          <div className="pn-panel-actions">
            <button type="button" className="pn-demo-btn pn-demo-btn--primary" onClick={onApply}>
              <CheckIcon className="h-3.5 w-3.5" aria-hidden="true" />
              اعمال
            </button>
            <button type="button" className="pn-demo-btn pn-demo-btn--ghost" onClick={onReject}>
              <CloseIcon className="h-3.5 w-3.5" aria-hidden="true" />
              رد
            </button>
          </div>
          <div className="pn-panel-foot">
            <ShieldCheckIcon className="h-3.5 w-3.5" aria-hidden="true" />
            هیچ تغییری بدون تأیید تو اعمال نمی‌شود.
          </div>
        </>
      )}
    </>
  );
}

function ExportPanel({
  selected,
  onSelect,
}: {
  selected: ExportFormat;
  onSelect: (format: ExportFormat) => void;
}) {
  const active = EXPORT_FORMATS.find((item) => item.id === selected) ?? EXPORT_FORMATS[0];

  return (
    <>
      <div className="pn-panel-head">
        <DownloadIcon className="h-4 w-4" aria-hidden="true" />
        <span>خروجی</span>
        <span className="pn-demo-chip">پیش‌نمایش</span>
      </div>
      <p className="pn-panel-label">قالب خروجی را انتخاب کن</p>
      <div className="pn-export-list" role="group" aria-label="قالب خروجی">
        {EXPORT_FORMATS.map(({ id, icon: Icon, title, sub }) => {
          const isActive = id === selected;
          return (
            <button
              key={id}
              type="button"
              className={cx('pn-export-row', isActive && 'pn-export-row--active')}
              aria-pressed={isActive}
              onClick={() => onSelect(id)}
            >
              <span className="pn-export-icon">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>
                <span className="pn-export-title">{title}</span>
                <span className="pn-export-sub">{sub}</span>
              </span>
              {isActive ? (
                <CheckCircleIcon className="pn-export-check h-4 w-4" aria-hidden="true" />
              ) : (
                <ArrowLeftUpIcon className="pn-export-arrow h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          );
        })}
      </div>
      <p className="pn-export-note" aria-live="polite">
        <PrinterIcon className="h-3.5 w-3.5" aria-hidden="true" />
        پیش‌نمایش: خروجی «{active.title}» از همین‌جا آماده می‌شود؛ صفحه‌بندی A4 جابه‌جا نمی‌شود.
      </p>
      <p className="pn-export-note pn-export-note--muted">
        <ShieldCheckIcon className="h-3.5 w-3.5" aria-hidden="true" />
        انتخاب قالب فقط پیش‌نمایش است؛ فایلی ساخته یا ارسال نمی‌شود.
      </p>
    </>
  );
}

function WorkspaceDemo({ reduce }: { reduce: boolean }) {
  const [tab, setTab] = useState<TabId>('write');
  const [aiApplied, setAiApplied] = useState(false);
  const [aiRejected, setAiRejected] = useState(false);
  const [exportFormat, setExportFormat] = useState<ExportFormat>('pdf');
  const activeTab = TABS.find((item) => item.id === tab) ?? TABS[0];
  const split = tab === 'ai' || tab === 'export';

  const handleTabKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>, index: number) => {
    const delta =
      event.key === 'ArrowLeft' ? 1 : event.key === 'ArrowRight' ? -1 : 0;
    if (!delta) return;
    event.preventDefault();
    const next = (index + delta + TABS.length) % TABS.length;
    setTab(TABS[next].id);
    document.getElementById(`pn-tab-${TABS[next].id}`)?.focus();
  };

  const panelMotion = reduce
    ? {}
    : {
        initial: { opacity: 0, y: 8 },
        animate: { opacity: 1, y: 0 },
        exit: { opacity: 0, y: -8 },
        transition: { duration: 0.2 },
      };

  return (
    <section
      id="workspace"
      className="border-y border-line bg-surface-1/[0.45] py-16 sm:py-20 dark:bg-surface-1/20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="grid gap-8 lg:grid-cols-[0.68fr_1.32fr] lg:items-center lg:gap-6">
          <motion.div {...reveal(reduce)}>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-accent-600/20 bg-accent-600/10 px-2.5 py-1 text-[12.5px] font-extrabold text-accent-700 dark:border-accent-400/20 dark:bg-accent-400/10 dark:text-accent-300">
              <span className="pn-live-dot" />
              پیش‌نمایش زنده
            </span>
            <h2 className="mt-4 text-balance text-2xl font-black leading-[1.45] tracking-tight text-ink-900 sm:text-3xl dark:text-ink-100">
              یک محیط،
              <span className="text-accent-700 dark:text-accent-300"> چهار حالت کاری</span>
            </h2>
            <p className="mt-3 max-w-md text-sm leading-7 text-ink-600 dark:text-ink-400">
              تب‌ها را عوض کن و بخشی از همان تجربهٔ واقعیِ نوشتن، همکاری و خروجی را ببین.
              هیچ داده‌ای ساخته یا ارسال نمی‌شود.
            </p>

            <div
              className="pn-tabs mt-5"
              role="tablist"
              aria-label="حالت‌های محیط کار"
            >
              {TABS.map((item, index) => {
                const Icon = item.icon;
                const selected = tab === item.id;
                return (
                  <button
                    key={item.id}
                    id={`pn-tab-${item.id}`}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    aria-controls="pn-workspace-panel"
                    tabIndex={selected ? 0 : -1}
                    className={cx('pn-tab', selected && 'pn-tab--active')}
                    onClick={() => setTab(item.id)}
                    onKeyDown={(event) => handleTabKeyDown(event, index)}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    {item.label}
                  </button>
                );
              })}
            </div>

            <p
              className="pn-mode-hint mt-3 min-h-10 text-[0.72rem] leading-6 text-ink-500 dark:text-ink-400"
              aria-live="polite"
            >
              {activeTab.hint}
            </p>

            <div className="pn-demo-caption mt-3 flex items-center gap-1.5 text-[0.65rem] text-ink-400 dark:text-ink-500">
              <StarsIcon className="h-3.5 w-3.5" aria-hidden="true" />
              این یک پیش‌نمایش تعاملی است؛ داده‌ها نمونه‌اند.
            </div>
          </motion.div>

          <motion.div {...reveal(reduce)} className="pn-window-wrap">
            <div className="pn-window">
              <div className="pn-window-bar">
                <div className="flex min-w-0 items-center gap-2">
                  <SampaWordmark height={11} />
                  <span className="truncate text-[10px] font-extrabold text-ink-800 dark:text-ink-100">
                    جزوهٔ فیزیولوژی
                  </span>
                  <span className="hidden items-center gap-1 rounded-full bg-emerald-500/10 px-1.5 py-0.5 text-[8px] font-bold text-emerald-700 sm:inline-flex dark:text-emerald-300">
                    <CloudIcon className="h-2.5 w-2.5" aria-hidden="true" />
                    ذخیره شد
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="flex -space-x-1">
                    <span className="grid h-5 w-5 place-items-center rounded-full border-2 border-surface-1 bg-[#e4572e] text-[8px] font-black text-white">
                      س
                    </span>
                    <span className="grid h-5 w-5 place-items-center rounded-full border-2 border-surface-1 bg-[#0f8b8d] text-[8px] font-black text-white">
                      ع
                    </span>
                  </span>
                  <span className="hidden items-center gap-1 text-[8px] font-bold text-ink-500 sm:inline-flex dark:text-ink-400">
                    <span className="pn-live-dot" />
                    ۲ نفر آنلاین
                  </span>
                  <MenuDotsIcon className="h-4 w-4 text-ink-400" aria-hidden="true" />
                </div>
              </div>

              <div className="pn-window-body">
                <aside className="pn-rail" aria-hidden="true">
                  <SampaWordmark height={11} />
                  <span className="pn-rail-rule" />
                  <span className={cx('pn-rail-icon', tab === 'write' && 'pn-rail-icon--active')}>
                    <DocumentTextIcon className="h-4 w-4" />
                  </span>
                  <span className="pn-rail-icon">
                    <MagnifierIcon className="h-4 w-4" />
                  </span>
                  <span className={cx('pn-rail-icon', tab === 'ai' && 'pn-rail-icon--active')}>
                    <StarsIcon className="h-4 w-4" />
                  </span>
                  <span className={cx('pn-rail-icon', tab === 'collab' && 'pn-rail-icon--active')}>
                    <UsersGroupRoundedIcon className="h-4 w-4" />
                  </span>
                  <span className={cx('pn-rail-icon', tab === 'export' && 'pn-rail-icon--active')}>
                    <DownloadIcon className="h-4 w-4" />
                  </span>
                  <span className="pn-rail-rule" />
                  <span className="pn-rail-pages">
                    <span className="pn-rail-page pn-rail-page--active" />
                    <span className="pn-rail-page" />
                    <span className="pn-rail-page" />
                  </span>
                  <span className="mt-auto">
                    <LayoutListIcon className="h-4 w-4 text-ink-400" />
                  </span>
                </aside>

                <div
                  id="pn-workspace-panel"
                  role="tabpanel"
                  aria-labelledby={`pn-tab-${tab}`}
                  className="pn-desk"
                >
                  <div className={cx('pn-desk-inner', split && 'pn-desk-inner--split')}>
                    <div className="pn-paper-wrap">
                      <PaperPage
                        aiMode={tab === 'ai'}
                        aiApplied={aiApplied}
                        collab={tab === 'collab'}
                        exportFormat={tab === 'export' ? exportFormat : null}
                      />
                    </div>

                    <AnimatePresence mode="wait" initial={false}>
                      {tab === 'ai' && (
                        <motion.div key="ai" className="pn-side-panel" {...panelMotion}>
                          <AiPanel
                            applied={aiApplied}
                            rejected={aiRejected}
                            onApply={() => {
                              setAiApplied(true);
                              setAiRejected(false);
                            }}
                            onReject={() => {
                              setAiApplied(false);
                              setAiRejected(true);
                            }}
                            onReset={() => {
                              setAiApplied(false);
                              setAiRejected(false);
                            }}
                          />
                        </motion.div>
                      )}
                      {tab === 'export' && (
                        <motion.div key="export" className="pn-side-panel" {...panelMotion}>
                          <ExportPanel selected={exportFormat} onSelect={setExportFormat} />
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {(tab === 'write' || tab === 'collab') && (
                    <div className="pn-formatbar" aria-hidden="true">
                      <span className="pn-format-active">
                        <TextBoldIcon className="h-3.5 w-3.5" />
                      </span>
                      <span>
                        <TextItalicIcon className="h-3.5 w-3.5" />
                      </span>
                      <span>
                        <ListIcon className="h-3.5 w-3.5" />
                      </span>
                      <span>
                        <HighlighterIcon className="h-3.5 w-3.5" />
                      </span>
                      <span>
                        <TextFieldIcon className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="pn-statusbar">
                <span className="flex items-center gap-1">
                  <CloudIcon className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  ذخیره شد
                </span>
                <span>۳ صفحه</span>
                <span>۱٬۲۴۰ واژه</span>
                <span className="ms-auto">۱۰۰٪</span>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
function ProofVisual({ visual }: { visual: ProofItem['visual'] }) {
  if (visual === 'page') {
    return (
      <div className="pn-mini-page" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
    );
  }
  if (visual === 'diff') {
    return (
      <div className="pn-mini-diff" aria-hidden="true">
        <span />
        <span />
      </div>
    );
  }
  if (visual === 'people') {
    return (
      <div className="pn-mini-people" aria-hidden="true">
        <span className="pn-mini-avatar">س</span>
        <span className="pn-mini-caret" />
        <span className="pn-mini-avatar">ع</span>
      </div>
    );
  }
  if (visual === 'files') {
    return (
      <div className="pn-mini-files" aria-hidden="true">
        <span className="pn-mini-file">PDF</span>
        <span className="pn-mini-file">DOC</span>
        <span className="pn-mini-file">HTML</span>
      </div>
    );
  }
  return (
    <div className="pn-mini-palette" aria-hidden="true">
      <span className="pn-mini-swatch bg-[#014baa]" />
      <span className="pn-mini-swatch bg-[#e4572e]" />
      <span className="pn-mini-swatch bg-[#0f8b8d]" />
      <span className="pn-mini-swatch bg-[#7c5cbf]" />
    </div>
  );
}

function FeatureStrip({ reduce }: { reduce: boolean }) {
  const listReveal = reduce
    ? {}
    : {
        initial: 'hidden' as const,
        animate: 'show' as const,
        variants: stagger,
      };
  const itemReveal = reduce ? {} : { variants: fadeUp };

  return (
    <section id="proof" className="relative bg-surface-1/[0.35] py-12 sm:py-14 dark:bg-surface-1/[0.15]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <span className="text-[12.5px] font-extrabold text-accent-700 dark:text-accent-300">
              ساخته‌شده برای جزوه‌نویسی واقعی
            </span>
            <h2 className="mt-1 text-lg font-black tracking-tight text-ink-900 sm:text-xl dark:text-ink-100">
              از صفحهٔ خالی تا خروجی چاپی
            </h2>
          </div>
          <p className="max-w-sm text-[12.5px] leading-6 text-ink-400 dark:text-ink-500">
            هر ویژگی، یک بخش واقعی از محصول است؛ نه یک وعدهٔ تزئینی.
          </p>
        </div>

        <motion.ul
          {...listReveal}
          className="mt-6 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5"
        >
          {PROOFS.map(({ icon: Icon, title, note, visual }) => (
            <motion.li key={title} {...itemReveal} className="pn-proof">
              <div className="pn-proof-top">
                <span className="pn-proof-icon">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <ProofVisual visual={visual} />
              </div>
              <div className="pn-proof-title">{title}</div>
              <div className="pn-proof-note">{note}</div>
            </motion.li>
          ))}
        </motion.ul>
      </div>
    </section>
  );
}

function Header({ phone }: { phone: boolean }) {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-surface-1 backdrop-blur-xl">
      <div className="mx-auto flex min-h-14 max-w-7xl items-center gap-3 px-4 sm:px-6">
        <Link to="/" className="flex min-h-11 shrink-0 items-center gap-2" aria-label="سمپا نوت — خانه">
          <SampaWordmark height={15} />
        </Link>

        <nav
          className="mr-auto hidden items-center gap-4 text-[0.78rem] font-semibold text-ink-500 sm:flex lg:gap-5 dark:text-ink-400"
          aria-label="بخش‌های صفحه"
        >
          <a href="#workspace" className="transition-colors hover:text-ink-900 dark:hover:text-ink-100">
            پیش‌نمایش زنده
          </a>
          <a href="#features" className="transition-colors hover:text-ink-900 dark:hover:text-ink-100">
            امکانات
          </a>
          <a href="#how" className="transition-colors hover:text-ink-900 dark:hover:text-ink-100">
            روش کار
          </a>
          <a href="#faq" className="transition-colors hover:text-ink-900 dark:hover:text-ink-100">
            پرسش‌ها
          </a>
          <Link to="/help" className="transition-colors hover:text-ink-900 dark:hover:text-ink-100">
            راهنما
          </Link>
        </nav>

        <div className="mr-auto flex items-center gap-1.5 sm:mr-0">
          <Link
            to="/login"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg px-2 text-[0.72rem] font-bold text-ink-600 transition-colors hover:bg-surface-2/70 hover:text-ink-900 sm:min-h-9 sm:px-2.5 sm:text-[0.76rem] dark:text-ink-300 dark:hover:text-ink-100"
          >
            ورود
          </Link>
          <Link
            to="/signup"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-accent-600 px-3.5 text-[0.76rem] font-extrabold text-white shadow-[0_8px_20px_-12px_rgb(var(--pn-accent-600)/.8)] transition-colors hover:bg-accent-700 sm:min-h-9"
          >
            {phone ? 'ثبت‌نام رایگان' : 'شروع رایگان'}
            {!phone && <ArrowLeftIcon className="h-4 w-4" aria-hidden="true" />}
          </Link>
        </div>
      </div>
    </header>
  );
}

function HeroSection({ reduce, phone }: { reduce: boolean; phone: boolean }) {
  // Keep the text visible on the first mobile paint, independently of the 3D scene.
  const entrance = heroReveal(reduce || phone);
  return (
    <section className={cx('pn-hero', phone && 'pn-phone-hero')}>
      <span className="pn-hero-word" aria-hidden="true">جزوه</span>
      <div className="pn-hero-grid" aria-hidden="true" />
      <div className="pn-hero-layout mx-auto grid max-w-7xl items-center gap-10 px-4 pb-16 pt-10 sm:px-6 sm:pt-14 lg:grid-cols-[1.02fr_.98fr] lg:gap-4 lg:pb-24 lg:pt-20">
        <motion.div {...entrance} className="pn-intro">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-accent-600/20 bg-accent-600/10 px-2.5 py-1 text-[12.5px] font-extrabold text-accent-700 dark:border-accent-400/20 dark:bg-accent-400/10 dark:text-accent-300">
            <StarsIcon className="h-3.5 w-3.5" aria-hidden="true" />
            دفترچهٔ جزوهٔ فارسی، بدون نصب
          </span>

          <h1 className="mt-5 max-w-2xl text-balance text-[2.1rem] font-black leading-[1.45] tracking-[-0.035em] text-ink-900 sm:text-5xl sm:leading-[1.35] lg:text-[3.35rem] dark:text-ink-100">
            بنویس، <span className="text-accent-700 dark:text-accent-300">مرتب کن</span>، راحت پیدا کن.
          </h1>

          <p className="mt-5 max-w-xl text-sm leading-8 text-ink-600 sm:text-[0.94rem] dark:text-ink-400">
            سمپا نوت؛ دفترچه‌ای هوشمند برای جزوه‌نویسی فارسی، با صفحه‌های A4، قلم دیجیتال، فرمول‌نویسی، دستیار هوشمند و ویرایش گروهی.
          </p>

          <div className="pn-intro-links mt-6 flex flex-wrap items-center gap-2.5">
            <Link
              to="/signup"
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-accent-600 px-5 text-sm font-extrabold text-white shadow-[0_14px_28px_-16px_rgb(var(--pn-accent-600)/.9)] transition-[background,transform] hover:-translate-y-0.5 hover:bg-accent-700"
            >
              شروع رایگان
              <ArrowLeftIcon className="h-4 w-4" aria-hidden="true" />
            </Link>
            <a
              href="#workspace"
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-line bg-surface-1/60 px-4 text-sm font-bold text-ink-700 transition-colors hover:bg-surface-2/70 dark:bg-surface-1/40 dark:text-ink-200"
            >
              <PlayIcon className="h-4 w-4 text-accent-700 dark:text-accent-300" aria-hidden="true" />
              دیدن پیش‌نمایش زنده
            </a>
          </div>

          <ul className="pn-intro-trust mt-6 flex flex-wrap gap-x-4 gap-y-2 text-[12.5px] font-medium text-ink-500 dark:text-ink-400">
            {[
              'بدون نصب و به‌روزرسانی',
              'راست‌به‌چپ از پایه',
              'خروجی PDF و Word',
              'بدون کارت بانکی',
            ].map((item) => (
              <li key={item} className="flex items-center gap-1.5">
                <CheckCircleIcon className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>
        </motion.div>

        <motion.div {...entrance} className="pn-hero-visual">
          <HeroScene phone={phone} reduce={reduce} />
        </motion.div>
      </div>
    </section>
  );
}

type BlockItem = {
  id: string;
  title: string;
  body: string;
  icon: IconComponent;
  color: string;
  mono?: boolean;
};

const BLOCKS: BlockItem[] = [
  {
    id: 'definition',
    title: 'تعریف',
    body: 'برون‌ده قلبی، حجم خونی است که در یک دقیقه از بطن چپ خارج می‌شود.',
    icon: Book2Icon,
    color: '#014baa',
  },
  {
    id: 'exam',
    title: 'نکتهٔ امتحانی',
    body: 'در حالت استراحت، برون‌ده قلبی حدود ۵ لیتر در دقیقه است.',
    icon: LightbulbIcon,
    color: '#b45309',
  },
  {
    id: 'qa',
    title: 'پرسش و پاسخ',
    body: 'چرا ضربان قلب هنگام ورزش بالا می‌رود؟ برای رساندن اکسیژن بیشتر به بافت‌ها.',
    icon: ChatSquareIcon,
    color: '#0f766e',
  },
  {
    id: 'formula',
    title: 'معادله',
    body: 'CO = HR × SV',
    icon: CalculatorMinimalisticIcon,
    color: '#6d28d9',
    mono: true,
  },
];

type PaletteItem = {
  id: string;
  name: string;
  accent: string;
  soft: string;
  ink: string;
};

const PALETTES: PaletteItem[] = [
  { id: 'blue', name: 'آبی دانشگاه', accent: '#014baa', soft: '#eaf2fd', ink: '#0c2340' },
  { id: 'green', name: 'سبز پژوهش', accent: '#0f766e', soft: '#e7f6f3', ink: '#0c2f2b' },
  { id: 'orange', name: 'نارنجی یادداشت', accent: '#c2410c', soft: '#fff1e8', ink: '#3b190b' },
  { id: 'violet', name: 'بنفش خلاق', accent: '#6d28d9', soft: '#f2ecff', ink: '#2a174d' },
  { id: 'slate', name: 'خاکستری چاپ', accent: '#334155', soft: '#eef2f6', ink: '#111827' },
];

type StepItem = {
  number: string;
  title: string;
  copy: string;
  icon: IconComponent;
  visual: 'write' | 'arrange' | 'export';
};

const STEPS: StepItem[] = [
  {
    number: '۰۱',
    title: 'بنویس',
    copy: 'متن، معادله و کادرهای آماده را کنار هم بچین؛ بدون درگیری با قالب.',
    icon: PenIcon,
    visual: 'write',
  },
  {
    number: '۰۲',
    title: 'مرتب کن',
    copy: 'صفحه‌بندی A4، شماره‌گذاری و فهرست خودکار انجام می‌شود.',
    icon: LayersIcon,
    visual: 'arrange',
  },
  {
    number: '۰۳',
    title: 'خروجی بگیر',
    copy: 'PDF چاپی، Word، HTML یا فایل بومی .pnote؛ با همان حاشیه‌ها.',
    icon: DownloadIcon,
    visual: 'export',
  },
];

function LabHeader({
  icon: Icon,
  eyebrow,
  title,
  copy,
}: {
  icon: IconComponent;
  eyebrow: string;
  title: string;
  copy: string;
}) {
  return (
    <div className="pn-lab-head">
      <div className="pn-lab-meta">
        <span className="pn-lab-icon">
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
        <span className="pn-lab-eyebrow">{eyebrow}</span>
        <span className="pn-lab-chip">نمایش تعاملی</span>
      </div>
      <h3 className="pn-lab-title">{title}</h3>
      <p className="pn-lab-copy">{copy}</p>
    </div>
  );
}

function PageFlipDemo() {
  const [printMode, setPrintMode] = useState(false);

  const toggle = () => setPrintMode((value) => !value);

  return (
    <div className="pn-flip-demo">
      <div className="pn-flip-stage">
        <span className="pn-flip-ghost" aria-hidden="true" />
        <div className="pn-flip-shadow" aria-hidden="true" />
        <button
          type="button"
          className="pn-flip-card"
          onClick={toggle}
          aria-pressed={printMode}
          aria-label={printMode ? 'نمایش صفحهٔ ویرایش' : 'نمایش پیش‌نمایش چاپ'}
        >
          <div
            className={cx('pn-flip-inner', printMode && 'pn-flip-inner--print')}
            aria-hidden="true"
          >
            <div className="pn-flip-face pn-flip-front">
              <div className="pn-flip-page">
                <div className="pn-flip-head">
                  <span>جزوهٔ فیزیولوژی · فصل ۳</span>
                  <span>صفحهٔ ۳</span>
                </div>
                <span className="pn-flip-rule" />
                <h4>سیکل قلبی</h4>
                <p>
                  قلب یک پمپ عضلانی است که خون را در دو مسیر ششی و سیستمیک به گردش
                  درمی‌آورد.
                </p>
                <div className="pn-flip-note">
                  <span>نکته</span>
                  <p>برون‌ده قلبی در حالت استراحت حدود ۵ لیتر در دقیقه است.</p>
                </div>
                <div className="pn-flip-lines">
                  <span />
                  <span />
                  <span />
                </div>
                <div className="pn-flip-foot">
                  <span>جزوهٔ فیزیولوژی</span>
                  <span>۳ / ۱۲</span>
                </div>
              </div>
            </div>

            <div className="pn-flip-face pn-flip-back">
              <div className="pn-flip-page pn-print-sheet">
                <span className="pn-crop pn-crop--tl" />
                <span className="pn-crop pn-crop--tr" />
                <span className="pn-crop pn-crop--bl" />
                <span className="pn-crop pn-crop--br" />
                <div className="pn-print-head">
                  <span>PDF · A4</span>
                  <span>پیش‌نمایش چاپ</span>
                </div>
                <span className="pn-print-rule" />
                <h4>سیکل قلبی</h4>
                <div className="pn-print-lines">
                  <span />
                  <span />
                  <span />
                  <span />
                  <span />
                </div>
                <div className="pn-print-note">برون‌ده قلبی = ۵ لیتر در دقیقه</div>
                <span className="pn-print-stamp">آمادهٔ چاپ</span>
                <div className="pn-print-foot">
                  <span>جزوهٔ فیزیولوژی</span>
                  <span>۳ / ۱۲</span>
                </div>
              </div>
            </div>
          </div>
        </button>
        <span className="pn-flip-badge">A4 · ۲۱۰ × ۲۹۷ میلی‌متر</span>
      </div>

      <div className="pn-flip-controls">
        <button type="button" className="pn-lab-btn" onClick={toggle} aria-pressed={printMode}>
          {printMode ? (
            <PenIcon className="h-4 w-4" aria-hidden="true" />
          ) : (
            <PrinterIcon className="h-4 w-4" aria-hidden="true" />
          )}
          {printMode ? 'بازگشت به ویرایش' : 'دیدن پیش‌نمایش چاپ'}
        </button>
        <span className="pn-lab-footnote">همان صفحه، همان حاشیه‌ها؛ بدون جابه‌جایی.</span>
      </div>
    </div>
  );
}

function BlockFanDemo() {
  const [active, setActive] = useState(0);

  return (
    <div className="pn-block-demo">
      <div className="pn-block-stage">
        <span className="pn-block-stage-label">کادرهای آموزشی</span>
        <div className="pn-block-stage-shadow" aria-hidden="true" />
        {BLOCKS.map((block, index) => {
          const Icon = block.icon;
          const isActive = active === index;
          return (
            <button
              key={block.id}
              type="button"
              className={cx('pn-block-card', isActive && 'pn-block-card--active')}
              style={{ borderTopColor: block.color }}
              onClick={() => setActive(index)}
              aria-pressed={isActive}
              aria-label={`نمایش کادر ${block.title}`}
            >
              <span className="pn-block-icon" style={{ color: block.color }}>
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="pn-block-type">{block.title}</span>
              <span
                className={cx('pn-block-body', block.mono && 'pn-block-body--mono')}
                dir={block.mono ? 'ltr' : undefined}
              >
                {block.body}
              </span>
              <span className="pn-block-hint" style={{ color: block.color }}>
                {isActive ? 'در حال نمایش' : 'نمایش'}
              </span>
            </button>
          );
        })}
      </div>
      <p className="pn-block-hint-text">
        <CursorClickIcon className="h-4 w-4" aria-hidden="true" />
        روی هر کارت بزن تا همان کادر روی صفحه بیاید.
      </p>
    </div>
  );
}

function PaletteLab() {
  const [active, setActive] = useState(0);
  const palette = PALETTES[active] ?? PALETTES[0]!;
  const paletteStyle = {
    '--demo-accent': palette.accent,
    '--demo-soft': palette.soft,
    '--demo-ink': palette.ink,
  } as CSSProperties;

  return (
    <div className="pn-palette-lab">
      <div className="pn-palette-controls">
        <div className="pn-lab-meta">
          <span className="pn-lab-icon">
            <PaletteIcon className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="pn-lab-eyebrow">پالت رنگ</span>
          <span className="pn-lab-chip">پیش‌نمایش زنده</span>
        </div>
        <h3 className="pn-lab-title">حال‌وهوای جزوه را عوض کن.</h3>
        <p className="pn-lab-copy">
          یک کلیک، سربرگ، کادرها و معادله را هم‌رنگ می‌کند. پالت را انتخاب کن و
          تفاوت را همان لحظه ببین.
        </p>

        <div className="pn-swatches" role="group" aria-label="انتخاب پالت رنگ">
          {PALETTES.map((item, index) => {
            const selected = index === active;
            return (
              <button
                key={item.id}
                type="button"
                className={cx('pn-swatch', selected && 'pn-swatch--active')}
                style={{ backgroundColor: item.accent }}
                onClick={() => setActive(index)}
                aria-pressed={selected}
                aria-label={`پالت ${item.name}`}
              >
                {selected && <CheckIcon className="h-4 w-4" aria-hidden="true" />}
              </button>
            );
          })}
        </div>

        <div className="pn-palette-name" aria-live="polite">
          پالت فعال: <b>{palette.name}</b>
        </div>
        <p className="pn-palette-hint">
          <PaletteIcon className="h-4 w-4" aria-hidden="true" />
          پیش‌نمایش تعاملی؛ پالت‌های بیشتر در تنظیمات.
        </p>
      </div>

      <div className="pn-palette-preview-wrap">
        <span className="pn-palette-fan pn-palette-fan--a" aria-hidden="true" />
        <span className="pn-palette-fan pn-palette-fan--b" aria-hidden="true" />
        <div className="pn-palette-preview" style={paletteStyle}>
          <div className="pn-palette-paper">
            <div className="pn-palette-head">
              <span>جزوهٔ زیست‌شناسی · فصل ۲</span>
              <span>صفحهٔ ۴</span>
            </div>
            <span className="pn-palette-rule" />
            <h4>تنظیم عصبی</h4>
            <p>
              نورون‌ها پیام‌های عصبی را با تغییر پتانسیل غشا منتقل می‌کنند.
            </p>
            <div className="pn-palette-note">
              <span>نکته</span>
              <p>پتانسیل استراحت نورون حدود ۷۰- میلی‌ولت است.</p>
            </div>
            <div className="pn-palette-formula" dir="ltr">Vm = -70 mV</div>
            <div className="pn-palette-lines">
              <span />
              <span />
              <span />
            </div>
            <div className="pn-palette-foot">
              <span>جزوهٔ زیست‌شناسی</span>
              <span>۴ / ۱۰</span>
            </div>
          </div>
        </div>
        <span className="pn-palette-preview-badge">پیش‌نمایش A4</span>
      </div>
    </div>
  );
}

function FeatureLab({ reduce, phone }: { reduce: boolean; phone: boolean }) {
  const [lab, setLab] = useState(0);
  return (
    <section id="features" className="relative py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <span className="text-[12.5px] font-extrabold text-accent-700 dark:text-accent-300">
              اتاق امکانات
            </span>
            <h2 className="mt-2 text-balance text-2xl font-black leading-[1.45] tracking-tight text-ink-900 sm:text-3xl dark:text-ink-100">
              همان چیزی که می‌بینی،
              <span className="text-accent-700 dark:text-accent-300"> همان چاپ می‌شود.</span>
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-7 text-ink-600 dark:text-ink-400">
              صفحه را بچرخان، کادرها را جابه‌جا کن و رنگ جزوه را عوض کن. این‌ها
              نمایش‌های واقعیِ همان موتور صفحه‌بندی‌اند، نه تصویر از پیش آماده.
            </p>
          </div>
          <span className="hidden items-center gap-1.5 rounded-full border border-line bg-surface-1/70 px-3 py-1.5 text-[12.5px] font-bold text-ink-500 lg:inline-flex dark:bg-surface-1/30 dark:text-ink-400">
            <PlayIcon className="h-3.5 w-3.5 text-accent-700 dark:text-accent-300" aria-hidden="true" />
            سه نمایش تعاملی
          </span>
        </div>

        {phone && (
          <div className="pn-lab-choices" role="group" aria-label="امکانات تعاملی">
            {['صفحه‌بندی', 'کادرها', 'رنگ‌ها'].map((label, index) => (
              <button
                key={label}
                type="button"
                aria-pressed={lab === index}
                onClick={() => setLab(index)}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <div className="pn-lab-grid mt-8">
          <motion.div {...reveal(reduce)} hidden={phone && lab !== 0} className="pn-lab-card pn-lab-card--flip">
            <LabHeader
              icon={DocumentTextIcon}
              eyebrow="موتور صفحه"
              title="A4 را بچرخان؛ تفاوت را ببین."
              copy="حاشیه‌ها، سربرگ و شمارهٔ صفحه در ویرایش و چاپ یکی می‌مانند. روی صفحه بزن."
            />
            <PageFlipDemo />
          </motion.div>

          <motion.div {...reveal(reduce)} hidden={phone && lab !== 1} className="pn-lab-card pn-lab-card--blocks">
            <LabHeader
              icon={LayersIcon}
              eyebrow="کادرهای آموزشی"
              title="هر مفهوم، یک کادر."
              copy="تعریف، نکته، پرسش و معادله؛ آماده برای چیده‌شدن در جزوه."
            />
            <BlockFanDemo />
          </motion.div>

          <motion.div {...reveal(reduce)} hidden={phone && lab !== 2} className="pn-lab-card pn-lab-card--palette">
            <PaletteLab />
          </motion.div>
        </div>

        <nav
          aria-label="بخش‌های تخصصی سمپا نوت"
          className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface-1/70 px-5 py-4 text-xs sm:text-[13px] dark:bg-surface-1/30"
        >
          <span className="font-bold text-ink-700 dark:text-ink-200">
            مسیر مورد نظرتان را ببینید:
          </span>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 font-semibold text-accent-700 dark:text-accent-300">
            <a href="/jozve-nevisi" className="hover:underline">
              جزوه‌نویسی فارسی در مرورگر
            </a>
            <a href="/ai" className="hover:underline">
              ابزارهای هوش مصنوعی مطالعه
            </a>
            <a href="/pdf" className="hover:underline">
              صفحه‌بندی A4 و خروجی PDF
            </a>
            <a href="/notebook" className="hover:underline">
              دفتر دیجیتال و دسته‌بندی درس‌ها
            </a>
            <a href="/features" className="hover:underline">
              فهرست کامل امکانات
            </a>
            <a href="/blog" className="hover:underline">
              وبلاگ سمپا نوت
            </a>
            <Link to="/help" className="hover:underline">
              راهنمای استفاده
            </Link>
          </div>
        </nav>
      </div>
    </section>
  );
}

function StepVisual({ kind }: { kind: StepItem['visual'] }) {
  if (kind === 'write') {
    return (
      <div className="pn-step-visual pn-step-visual--write" aria-hidden="true">
        <div className="pn-step-page">
          <span />
          <span />
          <span />
          <span />
          <i className="pn-step-caret" />
        </div>
      </div>
    );
  }

  if (kind === 'arrange') {
    return (
      <div className="pn-step-visual pn-step-visual--arrange" aria-hidden="true">
        <div className="pn-step-page pn-step-page--ghost" />
        <span className="pn-step-block pn-step-block--a" />
        <span className="pn-step-block pn-step-block--b" />
        <span className="pn-step-block pn-step-block--c" />
      </div>
    );
  }

  return (
    <div className="pn-step-visual pn-step-visual--export" aria-hidden="true">
      <span className="pn-step-file pn-step-file--pdf">PDF</span>
      <span className="pn-step-file pn-step-file--doc">DOC</span>
      <span className="pn-step-file pn-step-file--html">HTML</span>
    </div>
  );
}

function HowItWorks({ reduce }: { reduce: boolean }) {
  return (
    <section id="how" className="relative bg-surface-1/[0.35] py-16 sm:py-20 dark:bg-surface-1/[0.15]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="max-w-2xl">
          <span className="text-[12.5px] font-extrabold text-accent-700 dark:text-accent-300">
            روش کار
          </span>
          <h2 className="mt-2 text-balance text-2xl font-black leading-[1.45] tracking-tight text-ink-900 sm:text-3xl dark:text-ink-100">
            از فکر تا جزوه،
            <span className="text-accent-700 dark:text-accent-300"> در سه قدم.</span>
          </h2>
          <p className="mt-3 max-w-xl text-sm leading-7 text-ink-600 dark:text-ink-400">
            نه قالب‌سازی دستی، نه جدول‌بندی دردناک. فقط بنویس؛ بقیهٔ مسیر را
            ابزارهای جزوه انجام می‌دهند.
          </p>
        </div>

        <div className="pn-steps mt-8">
          {STEPS.map(({ number, title, copy, icon: Icon, visual }) => (
            <motion.article key={title} {...reveal(reduce)} className="pn-step">
              <span className="pn-step-number">{number}</span>
              <span className="pn-step-icon">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <h3>{title}</h3>
              <p>{copy}</p>
              <StepVisual kind={visual} />
            </motion.article>
          ))}
        </div>
      </div>
    </section>
  );
}

function FaqSection({ reduce }: { reduce: boolean }) {
  return (
    <section id="faq" className="relative py-16 sm:py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="max-w-2xl">
          <span className="text-[12.5px] font-extrabold text-accent-700 dark:text-accent-300">
            پرسش‌های متداول
          </span>
          <h2 className="mt-2 text-balance text-2xl font-black leading-[1.45] tracking-tight text-ink-900 sm:text-3xl dark:text-ink-100">
            چیزهایی که پیش از شروع
            <span className="text-accent-700 dark:text-accent-300"> خوب است بدانی.</span>
          </h2>
          <p className="mt-3 max-w-xl text-sm leading-7 text-ink-600 dark:text-ink-400">
            پاسخ کوتاه و صریح؛ اگر جوابت اینجا نبود، بخش راهنما قدم‌به‌قدم توضیح داده است.
          </p>
        </div>

        <div className="mt-8 grid gap-2.5 lg:grid-cols-2">
          {LANDING_FAQS.map(({ q, a }) => (
            <motion.details key={q} {...reveal(reduce)} className="pn-faq">
              <summary>
                <span>{q}</span>
                <AltArrowDownIcon className="pn-faq-chevron h-4 w-4 shrink-0" aria-hidden="true" />
              </summary>
              <p>{a}</p>
            </motion.details>
          ))}
        </div>

        <p className="mt-6 text-[0.72rem] font-bold text-ink-500 dark:text-ink-400">
          راهنمای کامل:{' '}
          <Link
            to="/help"
            className="inline-flex min-h-11 items-center text-accent-700 underline decoration-accent-600/40 underline-offset-4 hover:decoration-accent-600 dark:text-accent-300"
          >
            بخش راهنما
          </Link>
        </p>
      </div>
    </section>
  );
}

function ClosingCta({ reduce }: { reduce: boolean }) {
  return (
    <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20">
      <motion.div {...reveal(reduce)} className="pn-cta p-6 sm:p-9 lg:p-11">
        <div className="relative z-10 max-w-xl lg:max-w-[58%]">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-2.5 py-1 text-[0.66rem] font-extrabold text-white/90">
            <ShieldCheckIcon className="h-3.5 w-3.5" aria-hidden="true" />
            ثبت‌نام رایگان · بدون نصب
          </span>
          <h2 className="mt-4 text-balance text-2xl font-black leading-[1.5] text-white sm:text-3xl">
            امروز اولین صفحهٔ جزوه‌ات را بنویس.
          </h2>
          <p className="mt-2 max-w-md text-[0.82rem] leading-7 text-white/80">
            صفحه‌ها آماده‌اند؛ فقط کلمه‌های تو کم است. حساب بساز و اولین جزوهٔ
            چاپی‌ات را همین حالا شروع کن.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link
              to="/signup"
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-white px-4 text-sm font-extrabold text-accent-800 transition-transform hover:-translate-y-0.5"
            >
              ساخت حساب رایگان
              <ArrowLeftIcon className="h-4 w-4" aria-hidden="true" />
            </Link>
            <a
              href="#workspace"
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/[0.35] px-4 text-sm font-bold text-white transition-colors hover:bg-white/10"
            >
              دیدن پیش‌نمایش
              <ArrowLeftUpIcon className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>
        </div>
        <span className="pn-cta-paper" aria-hidden="true" />
      </motion.div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="pn-footer" aria-labelledby="pn-footer-title">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex flex-col gap-10 pb-10 pt-12 sm:pt-14 md:flex-row md:items-start md:justify-between lg:grid lg:grid-cols-[1.55fr_.8fr_.8fr_auto] lg:gap-8 lg:pb-12">
          <div>
            <Link
              to="/"
              className="inline-flex min-h-11 items-center rounded-lg"
              aria-label="سمپا نوت — صفحهٔ اصلی"
            >
              <SampaWordmark height={17} className="pn-footer-wordmark" />
            </Link>
            <p id="pn-footer-title" className="pn-footer-brandline">
              دفترچهٔ جزوهٔ فارسی
            </p>
            <span className="pn-footer-domain" dir="ltr">
              sampanote.ir
            </span>
          </div>

          <div className="pn-footer-cols flex items-start justify-between gap-6 md:justify-start md:gap-14 lg:contents">
            <nav aria-labelledby="pn-footer-product">
              <p id="pn-footer-product" className="pn-footer-heading">
                محصول
              </p>
              <ul className="mt-1">
                {[
                  { href: '#features', label: 'امکانات' },
                  { href: '#how', label: 'روش کار' },
                  { href: '#workspace', label: 'پیش‌نمایش زنده' },
                  // Server-rendered pages: plain anchors, not <Link>, so the
                  // browser loads the crawlable document instead of handing the
                  // path to the SPA router.
                  { href: '/features', label: 'همهٔ امکانات' },
                  { href: '/jozve-nevisi', label: 'جزوه‌نویسی فارسی' },
                  { href: '/pdf', label: 'ساخت PDF فارسی' },
                  { href: '/ai', label: 'هوش مصنوعی' },
                  { href: '/notebook', label: 'دفتر دیجیتال' },
                ].map((item) => (
                  <li key={item.href}>
                    <a href={item.href} className="pn-footer-link">
                      {item.label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>

            <nav aria-labelledby="pn-footer-help">
              <p id="pn-footer-help" className="pn-footer-heading">
                راهنما و اطلاعات
              </p>
              <ul className="mt-1">
                <li>
                  <a href="#faq" className="pn-footer-link">
                    پرسش‌های متداول
                  </a>
                </li>
                <li>
                  <Link to="/help" className="pn-footer-link">
                    راهنمای استفاده
                  </Link>
                </li>
                <li>
                  <Link to="/help/security" className="pn-footer-link">
                    امنیت و حساب
                  </Link>
                </li>
                <li>
                  <a href="/faq" className="pn-footer-link">
                    سوالات متداول
                  </a>
                </li>
                <li>
                  <a href="/blog" className="pn-footer-link">
                    وبلاگ و آموزش‌ها
                  </a>
                </li>
                <li>
                  <a href="/about" className="pn-footer-link">
                    دربارهٔ سمپا نوت
                  </a>
                </li>
              </ul>
            </nav>

            {/* نماد اعتماد الکترونیکی — عیناً همان کد رسمی، بدون هیچ تغییر؛
                فقط جایش در چیدمان فوتر تعیین می‌شود (موبایل: بالای
                «راهنما و اطلاعات» / دسکتاپ: کنار آن). */}
            <a
              referrerPolicy="origin"
              target="_blank"
              aria-label="نماد اعتماد الکترونیکی"
              href="https://trustseal.enamad.ir/?id=9100438&Code=D3hYHn6W5YEsJz4yx7QDnWYHnRgWfRTT"
              {...({ code: 'D3hYHn6W5YEsJz4yx7QDnWYHnRgWfRTT' } as Record<string, string>)}
            >
              <img
                referrerPolicy="origin"
                src="https://trustseal.enamad.ir/logo.aspx?id=9100438&Code=D3hYHn6W5YEsJz4yx7QDnWYHnRgWfRTT"
                alt="نماد اعتماد الکترونیکی"
                loading="lazy"
                decoding="async"
                width={80}
                height={80}
                style={{ cursor: 'pointer' }}
                {...({ code: 'D3hYHn6W5YEsJz4yx7QDnWYHnRgWfRTT' } as Record<string, string>)}
              />
            </a>
          </div>
        </div>

        <div className="pn-footer-bottom flex flex-col gap-2 py-5 text-center sm:flex-row sm:items-center sm:justify-between sm:text-start">
          <p className="m-0">
            © ۲۰۲۶ سمپا نوت — تمام حقوق متعلق به{' '}
            <a
              href="https://aghasalar.ir/"
              target="_blank"
              rel="noopener noreferrer"
              className="pn-footer-own"
            >
              aghasalar.ir
            </a>{' '}
            است.
          </p>
          <nav aria-label="پیوندهای حقوقی" className="flex items-center justify-center gap-2 sm:justify-end">
            <Link to="/help/privacy" className="pn-footer-link">
              حریم خصوصی
            </Link>
          </nav>
        </div>
      </div>
    </footer>
  );
}

export function LandingPage() {
  const prefersReducedMotion = useReducedMotion();
  const phone = useIsPhone();
  // On phones avoid hiding the first paint or animating every section on scroll.
  const reduce = phone || Boolean(prefersReducedMotion);

  return (
    <div
      className={cx(
        'pn-landing-v2 pn-app-bg min-h-screen text-ink-900 dark:text-ink-200',
        prefersReducedMotion && 'pn-reduce',
      )}
      dir="rtl"
      lang="fa"
      data-page="landing"
    >
      <Header phone={phone} />
      <main>
        <HeroSection phone={phone} reduce={Boolean(prefersReducedMotion)} />
        {!phone && <FeatureStrip reduce={reduce} />}
        <WorkspaceDemo reduce={reduce} />
        {phone && <FeatureStrip reduce={reduce} />}
        <FeatureLab reduce={reduce} phone={phone} />
        <HowItWorks reduce={reduce} />
        <FaqSection reduce={reduce} />
        <ClosingCta reduce={reduce} />
      </main>
      <Footer />
    </div>
  );
}

export default LandingPage;
