import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AltArrowDownIcon,
  AltArrowLeftIcon,
  ClockCircleIcon,
  CopyIcon,
  FileStackIcon,
  FolderTreeIcon,
  HistoryIcon,
  LayersIcon,
  MagnifierIcon,
  MenuDotsVerticalIcon,
  NotebookIcon,
  NotesIcon,
  PenIcon,
  SettingsMinimalisticIcon,
  StarIcon,
  StarsIcon,
  TrashBinMinimalisticIcon,
} from '@/components/icons';
import { notesApi } from '@/api/endpoints';
import { NoteThumb } from '@/components/notes/NoteThumb';
import { NewNoteModal } from '@/components/notes/NewNoteModal';
import { NoteManagePanel } from '@/components/notes/NoteManagePanel';
import { EmptyState, Skeleton } from '@/components/ui';
import { useApp } from '@/store/AppProvider';
import { faDigits, relativeTime } from '@/utils/fa';
import type { Note, Subject } from '@/types';

/**
 * داشبورد — «میز مطالعه»:
 *   ۱) سربرگ: تاریخ شمسی، سلام ساعت‌محور، یک جملهٔ واقعی + جست‌وجو و ساخت
 *   ۲) کتابخانه: نوار کاشی‌های آیکونی (مقصدهای اصلی) — در بالاترین ارجحیت
 *   ۳) صحنه: «ادامهٔ نوشتن» + «این هفته» (نمودار واقعی هفت روز)
 *   ۴) جزوه‌های اخیر: فهرست جمع‌وجور (۶ ردیف، نه دیوارِ پیش‌نمایش) با فیلتر
 *   ۵) موضوعات: درخت پوشه‌ها با شمار جزوه
 *
 * زبان طراحی سایت رعایت شده است: شعاع ۲ پیکسلی توکن‌ها (rounded-lg/md)،
 * hairlineهای پالت‌محور، سطوح glass، و آیکون‌های Solar. هیچ داده‌ای ساختگی نیست.
 */

const DAY = 86_400_000;
const MAX_ROWS = 6;

type SortMode = 'edited' | 'created' | 'title';
type Period = 'all' | 'week' | 'month';

const SORT_LABELS: Record<SortMode, string> = {
  edited: 'آخرین ویرایش',
  created: 'تاریخ ایجاد',
  title: 'نام',
};

const PERIODS: { id: Period; label: string }[] = [
  { id: 'all', label: 'همیشه' },
  { id: 'week', label: 'هفته' },
  { id: 'month', label: 'ماه' },
];

const ACCENT = 'rgb(var(--pn-accent-600))';

/* همهٔ دکمه‌ها هم‌مقیاس با کنترل‌های خود سایت: شعاع ۲px، ارتفاع ۹ */
const BTN_ACCENT =
  'inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-accent-700 px-3.5 text-[0.8125rem] font-semibold text-white shadow-ring transition-colors hover:bg-accent-800 focus-visible:shadow-focus';

const BTN_NEUTRAL =
  'inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-white px-3 text-[0.8125rem] font-medium text-ink-700 pn-shadow-border transition-colors hover:bg-surface-2 focus-visible:shadow-focus dark:bg-surface-2 dark:text-ink-200 dark:hover:bg-surface-3';

const BTN_PRIMARY =
  'inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg bg-ink-900 px-3.5 text-[0.8125rem] font-semibold text-white shadow-ring transition-colors hover:bg-ink-700 focus-visible:shadow-focus dark:bg-white dark:text-ink-900 dark:hover:bg-ink-200';

const LINK_SUBTLE =
  'inline-flex items-center gap-0.5 rounded px-1 text-[0.6875rem] font-medium text-accent-700 transition-colors hover:underline focus-visible:shadow-focus dark:text-accent-300';

const MENU_ITEM =
  'flex min-h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-start text-[0.78125rem] text-ink-700 transition-colors hover:bg-surface-3 focus-visible:shadow-focus dark:text-ink-200 dark:hover:bg-white/10';

const CARD = 'rounded-lg bg-white pn-shadow-border dark:bg-surface-2';

/** برآورد تعداد صفحه — همان قرارداد NoteCard (~۳۰۰ کلمه در صفحه). */
const pageCount = (n: Note) => Math.max(1, Math.ceil((n.wordCount || 0) / 300));

const subjectObjectOf = (note: Note): Subject | null =>
  note.subjectId && typeof note.subjectId === 'object' ? note.subjectId : null;

const subjectOf = (note: Note, subjects: Subject[]): Subject | null => {
  const direct = subjectObjectOf(note);
  if (direct) return direct;
  return subjects.find((s) => s._id === note.subjectId) ?? null;
};

const dotStyle = (subject: Subject | null) => ({
  background: subject?.color || ACCENT,
});

const chipClass = (active: boolean) =>
  [
    'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-[0.75rem] font-medium',
    'transition-colors focus-visible:shadow-focus',
    active
      ? 'bg-ink-900 text-white shadow-ring dark:bg-white dark:text-ink-900'
      : 'bg-white text-ink-600 pn-shadow-border hover:bg-surface-2 hover:text-ink-900 dark:bg-surface-2 dark:text-ink-300 dark:hover:bg-surface-3 dark:hover:text-white',
  ].join(' ');

/** سرصفحهٔ بخش — آیکون + عنوان (+ لینک سمت چپ). */
function SectionHead({
  id,
  icon,
  title,
  hint,
  href,
  linkLabel = 'مشاهده',
}: {
  id: string;
  icon: ReactNode;
  title: string;
  hint?: string;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <div className="flex min-w-0 items-center gap-2">
        <span
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-surface-2 text-ink-500 dark:bg-white/[0.05] dark:text-ink-400"
          aria-hidden="true"
        >
          {icon}
        </span>
        <div className="min-w-0">
          <h2 id={id} className="truncate text-[0.8125rem] font-bold tracking-tight text-ink-900 dark:text-ink-100">
            {title}
          </h2>
          {hint && (
            <p className="truncate text-[0.625rem] text-ink-400 dark:text-ink-500">{hint}</p>
          )}
        </div>
      </div>
      {href && (
        <Link to={href} className={LINK_SUBTLE}>
          {linkLabel}
          <AltArrowLeftIcon className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}

/** کتابخانه — کاشی‌های آیکونی؛ بالای صفحه و در اولین نگاه. */
function LibraryBand({
  counts,
}: {
  counts: { notes: number; favorites: number; trash: number; subjects: number; templates: number };
}) {
  const items = [
    { to: '/notes', label: 'همهٔ جزوه‌ها', icon: NotesIcon, count: counts.notes },
    { to: '/favorites', label: 'علاقه‌مندی‌ها', icon: StarIcon, count: counts.favorites },
    { to: '/subjects', label: 'موضوعات', icon: FolderTreeIcon, count: counts.subjects },
    { to: '/templates', label: 'قالب‌های آماده', icon: FileStackIcon, count: counts.templates },
    { to: '/search', label: 'جست‌وجوی پیشرفته', icon: MagnifierIcon, count: undefined },
    { to: '/trash', label: 'سطل زباله', icon: TrashBinMinimalisticIcon, count: counts.trash },
  ] as const;

  return (
    <section aria-labelledby="pn-library" className={`mt-5 ${CARD} p-3 sm:p-4`}>
      <SectionHead
        id="pn-library"
        icon={<LayersIcon className="h-4 w-4" aria-hidden="true" />}
        title="کتابخانه"
        hint="همهٔ مقصدهای مطالعه، یک‌جا"
      />

      <ul className="mt-3 grid grid-cols-3 gap-1.5 sm:grid-cols-6">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <li key={item.to}>
              <Link
                to={item.to}
                className="flex h-full min-w-0 flex-col items-center gap-1.5 rounded-md bg-surface-2/70 px-2 py-3 text-center transition-colors hover:bg-surface-3 focus-visible:shadow-focus dark:bg-white/[0.04] dark:hover:bg-white/[0.08]"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-md bg-white text-accent-700 pn-shadow-border dark:bg-surface-1 dark:text-accent-300">
                  <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                </span>
                <span className="w-full truncate text-[0.6875rem] font-medium text-ink-700 dark:text-ink-200">
                  {item.label}
                </span>
                <span className="h-4 text-[0.625rem] leading-4 text-ink-400 dark:text-ink-500">
                  {typeof item.count === 'number' ? faDigits(item.count) : ''}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** «ادامهٔ نوشتن» — آخرین جزوهٔ ویرایش‌شده با پیش‌نمایش A4. */
function ContinueCard({
  note,
  subject,
  onManage,
}: {
  note: Note;
  subject: Subject | null;
  onManage: () => void;
}) {
  return (
    <section
      aria-labelledby="pn-continue"
      className="relative overflow-hidden rounded-lg pn-glass-panel pn-shadow-card"
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_120%_at_100%_0%,rgb(var(--pn-accent-600)/0.14),transparent_60%)]"
      />
      <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[2px] bg-accent-gradient" />

      <div className="relative flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:gap-5">
        <div className="hidden shrink-0 self-start overflow-hidden rounded-md pn-shadow-border sm:block">
          <NoteThumb note={note} width={88} />
        </div>

        <div className="min-w-0 grow">
          <p
            id="pn-continue"
            className="flex items-center gap-1.5 text-[0.6875rem] font-semibold text-accent-700 dark:text-accent-300"
          >
            <PenIcon className="h-3.5 w-3.5" aria-hidden="true" />
            ادامهٔ نوشتن
          </p>

          <div className="mt-1 flex min-w-0 items-center gap-1.5">
            <h2 className="truncate text-[1.0625rem] font-extrabold tracking-tight text-ink-900 dark:text-white">
              {note.title}
            </h2>
            {note.favorite && (
              <StarIcon className="h-4 w-4 shrink-0 fill-amber-400 text-amber-400" aria-hidden="true" />
            )}
          </div>

          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.6875rem] text-ink-500 dark:text-ink-400">
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={dotStyle(subject)} aria-hidden="true" />
              <span className="truncate">{subject?.name ?? 'بدون موضوع'}</span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap">{faDigits(pageCount(note))} صفحه</span>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap">{faDigits(note.wordCount)} کلمه</span>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap">{relativeTime(note.updatedAt)}</span>
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <Link to={`/editor/${note._id}`} className={BTN_ACCENT}>
              ادامهٔ نوشتن
              <AltArrowLeftIcon className="h-4 w-4" aria-hidden="true" />
            </Link>
            <button
              type="button"
              onClick={onManage}
              className={BTN_NEUTRAL}
              aria-label={`مدیریت «${note.title}»`}
            >
              <SettingsMinimalisticIcon className="h-4 w-4" aria-hidden="true" />
              مدیریت
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

type WeekDay = { key: string; label: string; full: string; count: number; pct: number; today: boolean };

/** «این هفته» — ویرایش‌های هفت روز اخیر از روی updatedAt واقعی + شماره‌های کتابخانه. */
function WeekPulse({
  days,
  weekCount,
  stats,
}: {
  days: WeekDay[];
  weekCount: number;
  stats: { label: string; value: string }[];
}) {
  return (
    <section aria-labelledby="pn-pulse" className={`${CARD} flex flex-col p-4`}>
      <SectionHead
        id="pn-pulse"
        icon={<HistoryIcon className="h-4 w-4" aria-hidden="true" />}
        title="این هفته"
        hint={weekCount > 0 ? `${faDigits(weekCount)} جزوه ویرایش شده` : 'هنوز چیزی ویرایش نکردی'}
      />

      <ul className="mt-4 grid grid-cols-7 items-end gap-1.5" aria-label="ویرایش‌های هفت روز گذشته">
        {days.map((d) => (
          <li key={d.key} className="flex min-w-0 flex-col items-center gap-1.5">
            <span className="flex h-14 w-full items-end">
              <span
                aria-hidden="true"
                title={`${d.full} — ${faDigits(d.count)} ویرایش`}
                className={[
                  'w-full rounded-sm transition-colors',
                  d.count === 0
                    ? 'bg-line'
                    : d.today
                      ? 'bg-accent-600'
                      : 'bg-accent-600/30 dark:bg-accent-400/45',
                ].join(' ')}
                style={{ height: d.count === 0 ? '3px' : `${Math.max(16, d.pct)}%` }}
              />
            </span>
            <span
              className={[
                'text-[0.625rem] leading-4',
                d.today ? 'font-bold text-accent-700 dark:text-accent-300' : 'text-ink-400 dark:text-ink-500',
              ].join(' ')}
            >
              {d.label}
            </span>
            <span className="sr-only">
              {d.full}: {faDigits(d.count)} ویرایش
            </span>
          </li>
        ))}
      </ul>

      <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-line pt-3">
        {stats.map((s) => (
          <div key={s.label} className="text-center">
            <dt className="text-[0.625rem] text-ink-500 dark:text-ink-400">{s.label}</dt>
            <dd className="mt-0.5 text-[0.9375rem] font-extrabold tracking-tight text-ink-900 dark:text-white">
              {s.value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** یک ردیف جزوه — جمع‌وجور، با آیکون، متادیتا و منوی عملیات. */
function NoteRow({
  note,
  subject,
  menuOpen,
  onMenu,
}: {
  note: Note;
  subject: Subject | null;
  menuOpen: boolean;
  onMenu: (el: HTMLElement) => void;
}) {
  return (
    <li className="group flex items-center gap-1 px-1.5 py-1">
      <Link
        to={`/editor/${note._id}`}
        className="flex min-h-12 min-w-0 grow items-center gap-2.5 rounded-md px-1.5 py-0.5 focus-visible:shadow-focus"
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-surface-2 text-ink-400 transition-colors group-hover:text-accent-700 dark:bg-white/[0.05] dark:text-ink-500 dark:group-hover:text-accent-300">
          <NotebookIcon className="h-4 w-4" aria-hidden="true" />
        </span>

        <span className="min-w-0 grow">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="truncate text-[0.84375rem] font-semibold text-ink-900 transition-colors group-hover:text-accent-700 dark:text-white dark:group-hover:text-accent-300">
              {note.title}
            </span>
            {note.favorite && (
              <StarIcon className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-400" aria-hidden="true" />
            )}
          </span>
          <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[0.6875rem] text-ink-500 dark:text-ink-400">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={dotStyle(subject)} aria-hidden="true" />
            <span className="truncate">{subject?.name ?? 'بدون موضوع'}</span>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap">{faDigits(pageCount(note))} صفحه</span>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap">{relativeTime(note.updatedAt)}</span>
          </span>
        </span>
      </Link>

      <button
        type="button"
        onClick={(e) => onMenu(e.currentTarget)}
        aria-label={`عملیات «${note.title}»`}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        className={[
          'flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink-400 transition-[background-color,color,opacity] duration-150',
          'hover:bg-surface-2 hover:text-ink-800 focus-visible:opacity-100 focus-visible:shadow-focus',
          'dark:text-ink-500 dark:hover:bg-white/5 dark:hover:text-ink-200',
          menuOpen ? 'opacity-100' : 'opacity-100 sm:opacity-0 sm:group-hover:opacity-100',
        ].join(' ')}
      >
        <MenuDotsVerticalIcon className="h-4 w-4" aria-hidden="true" />
      </button>
    </li>
  );
}

/** درخت موضوعات — پوشه‌های ریشه با زیرموضوع‌های بازشو و شمار جزوه‌ها. */
function SubjectsCard({
  subjects,
  counts,
  expanded,
  onToggle,
}: {
  subjects: Subject[];
  counts: Map<string, number>;
  expanded: Record<string, boolean>;
  onToggle: (id: string) => void;
}) {
  const roots = subjects.filter((s) => !s.parentId);

  return (
    <section aria-labelledby="pn-subjects" className={`${CARD} p-4`}>
      <SectionHead
        id="pn-subjects"
        icon={<FolderTreeIcon className="h-4 w-4" aria-hidden="true" />}
        title="موضوعات"
        hint={`${faDigits(roots.length)} پوشهٔ اصلی`}
        href="/subjects"
        linkLabel="مدیریت"
      />

      <ul className="mt-2 grid gap-x-5 sm:grid-cols-2 lg:grid-cols-3">
        {roots.map((s) => {
          const kids = subjects.filter((c) => c.parentId === s._id);
          const open = expanded[s._id] ?? false;
          return (
            <li key={s._id} className="min-w-0">
              <div className="flex min-w-0 items-center gap-0.5">
                {kids.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => onToggle(s._id)}
                    aria-expanded={open}
                    aria-label={open ? `بستن زیرموضوع‌های ${s.name}` : `نمایش زیرموضوع‌های ${s.name}`}
                    className="flex h-6 w-5 shrink-0 items-center justify-center rounded text-ink-400 transition-colors hover:bg-surface-2 hover:text-ink-700 focus-visible:shadow-focus dark:text-ink-500 dark:hover:bg-white/5 dark:hover:text-ink-200"
                  >
                    <AltArrowDownIcon
                      className={`h-3.5 w-3.5 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                ) : (
                  <span className="w-5 shrink-0" aria-hidden="true" />
                )}

                <Link
                  to={`/notes?subject=${s._id}`}
                  className="flex min-h-9 min-w-0 grow items-center gap-2 rounded-md px-1.5 text-[0.8125rem] text-ink-700 transition-colors hover:bg-surface-2 focus-visible:shadow-focus dark:text-ink-200 dark:hover:bg-white/5"
                >
                  <span className="h-2 w-2 shrink-0 rounded-full" style={dotStyle(s)} aria-hidden="true" />
                  <span className="truncate">{s.name}</span>
                  <span className="ms-auto shrink-0 text-[0.6875rem] text-ink-400 dark:text-ink-500">
                    {faDigits(counts.get(s._id) ?? 0)}
                  </span>
                </Link>
              </div>

              {open && kids.length > 0 && (
                <ul className="mr-2.5 space-y-0.5 border-r border-line pr-2">
                  {kids.map((c) => (
                    <li key={c._id}>
                      <Link
                        to={`/notes?subject=${c._id}`}
                        className="flex min-h-9 min-w-0 items-center gap-2 rounded-md px-1.5 text-[0.78125rem] text-ink-600 transition-colors hover:bg-surface-2 focus-visible:shadow-focus dark:text-ink-300 dark:hover:bg-white/5"
                      >
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={dotStyle(c)} aria-hidden="true" />
                        <span className="truncate">{c.name}</span>
                        <span className="ms-auto shrink-0 text-[0.6875rem] text-ink-400 dark:text-ink-500">
                          {faDigits(counts.get(c._id) ?? 0)}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const { user, subjects, templates, toast } = useApp();

  const [notes, setNotes] = useState<Note[]>([]);
  const [trashCount, setTrashCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [newNote, setNewNote] = useState(false);
  const [manageNote, setManageNote] = useState<Note | null>(null);

  /* فیلترها و مرتب‌سازی فهرست */
  const [query, setQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('edited');
  const [period, setPeriod] = useState<Period>('all');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  /* منوی عملیات سریع — fixed تا از قاب فهرست بیرون بماند */
  const [menu, setMenu] = useState<{ note: Note; top: number; right: number } | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [live, trashed] = await Promise.all([
        notesApi.list(),
        notesApi.list({ trashed: true }),
      ]);
      setNotes(live.notes);
      setTrashCount(trashed.notes.length);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!menu) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('[data-note-menu]')) setMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenu(null);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menu]);

  const sorted = useMemo(() => {
    const list = [...notes];
    if (sortMode === 'created') {
      list.sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
    } else if (sortMode === 'title') {
      list.sort((a, b) => a.title.localeCompare(b.title, 'fa'));
    } else {
      list.sort((a, b) => +new Date(b.updatedAt) - +new Date(a.updatedAt));
    }
    return list;
  }, [notes, sortMode]);

  const continueEditing = sorted[0];
  const defaultView = sortMode === 'edited' && period === 'all' && !subjectFilter;

  const visible = useMemo(() => {
    const cutoff =
      period === 'week' ? Date.now() - 7 * DAY : period === 'month' ? Date.now() - 30 * DAY : 0;
    return sorted.filter((n) => {
      if (cutoff && +new Date(n.updatedAt) < cutoff) return false;
      if (!subjectFilter) return true;
      return (subjectOf(n, subjects)?._id ?? '') === subjectFilter;
    });
  }, [sorted, period, subjectFilter, subjects]);

  const listed = useMemo(
    () => visible.filter((n) => n._id !== continueEditing?._id || !defaultView).slice(0, MAX_ROWS),
    [visible, continueEditing, defaultView],
  );

  const subjectCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const n of notes) {
      const id = subjectOf(n, subjects)?._id;
      if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    return counts;
  }, [notes, subjects]);

  const totalWords = useMemo(() => notes.reduce((sum, n) => sum + (n.wordCount || 0), 0), [notes]);
  const favorites = useMemo(() => notes.filter((n) => n.favorite), [notes]);

  /* نبض هفته: شمار جزوه‌های ویرایش‌شده در هر یک از هفت روز اخیر (واقعی) */
  const week = useMemo(() => {
    const midnight = new Date();
    midnight.setHours(0, 0, 0, 0);
    const days = Array.from({ length: 7 }, (_, i) => {
      const start = new Date(midnight.getTime() - (6 - i) * DAY);
      const end = new Date(start.getTime() + DAY);
      const count = notes.filter((n) => {
        const t = +new Date(n.updatedAt);
        return t >= +start && t < +end;
      }).length;
      return {
        key: start.toISOString(),
        label: start.toLocaleDateString('fa-IR', { weekday: 'narrow' }),
        full: start.toLocaleDateString('fa-IR', { weekday: 'long', day: 'numeric', month: 'long' }),
        count,
        today: i === 6,
      };
    });
    const max = Math.max(1, ...days.map((d) => d.count));
    return {
      days: days.map((d) => ({ ...d, pct: Math.round((d.count / max) * 100) })),
      total: days.reduce((sum, d) => sum + d.count, 0),
    };
  }, [notes]);

  /* سربرگ: سلامِ ساعت‌محور + یک جملهٔ واقعی از فعالیت کاربر */
  const firstName = user?.name?.trim().split(/\s+/)[0];
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'صبح بخیر' : hour < 17 ? 'عصر بخیر' : 'شب بخیر';
  const today = new Date().toLocaleDateString('fa-IR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const todayKey = new Date().toDateString();
  const editedToday = notes.filter((n) => new Date(n.updatedAt).toDateString() === todayKey).length;
  const lastUpdated = notes.reduce<string | null>(
    (acc, n) => (!acc || n.updatedAt > acc ? n.updatedAt : acc),
    null,
  );
  const subtitle = loading
    ? ''
    : notes.length === 0
      ? 'اولین جزوه‌ات را بساز — یا از یک قالب آماده شروع کن.'
      : editedToday > 0
        ? `امروز ${faDigits(editedToday)} جزوه را ویرایش کردی؛ از همان‌جا ادامه بده.`
        : lastUpdated
          ? `آخرین ویرایش ${relativeTime(lastUpdated)}`
          : '';

  const stats = [
    { label: 'جزوه', value: faDigits(notes.length) },
    { label: 'کلمه', value: faDigits(totalWords) },
    { label: 'موضوع', value: faDigits(subjects.length) },
  ];

  /* ── اکشن‌ها ──────────────────────────────────────────────────────── */
  const submitSearch = (e: FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    navigate(q ? `/search?q=${encodeURIComponent(q)}` : '/search');
  };

  const trash = async (n: Note) => {
    setMenu(null);
    try {
      await notesApi.update(n._id, { trashed: true });
      toast('به سطل زباله منتقل شد.', 'info');
      await load();
    } catch (e) {
      toast('انتقال به سطل زباله ناموفق بود: ' + (e as Error).message, 'error');
    }
  };

  const duplicate = async (n: Note) => {
    setMenu(null);
    try {
      await notesApi.clone(n._id);
      toast('روگرفت جزوه ساخته شد.', 'success');
      await load();
    } catch (e) {
      toast('تکثیر ناموفق بود: ' + (e as Error).message, 'error');
    }
  };

  const toggleFavorite = async (n: Note) => {
    setMenu(null);
    try {
      await notesApi.update(n._id, { favorite: !n.favorite });
      await load();
    } catch (e) {
      toast('تغییر علاقه‌مندی ناموفق بود: ' + (e as Error).message, 'error');
    }
  };

  const openMenu = (n: Note, el: HTMLElement) => {
    const rect = el.getBoundingClientRect();
    const width = 208;
    const right = Math.min(Math.max(8, window.innerWidth - rect.right), window.innerWidth - width - 8);
    setMenu({ note: n, top: Math.min(rect.bottom + 4, window.innerHeight - 300), right });
  };

  const activeFilters = Boolean(subjectFilter) || period !== 'all';

  return (
    <div
      className="mx-auto w-full max-w-6xl px-4 pb-14 pt-5 sm:px-6 sm:pt-8"
      style={{ animation: 'pn-fade-in 0.2s ease-out' }}
    >
      {error && (
        <div
          role="alert"
          className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-red-50 px-4 py-3 text-[0.8125rem] text-red-700 pn-shadow-border dark:bg-red-950/40 dark:text-red-300"
        >
          <span>بارگذاری جزوه‌ها ناموفق بود: {error}</span>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void load();
            }}
            className="min-h-8 rounded-md bg-white px-2.5 text-xs font-semibold text-red-700 shadow-ring transition-colors hover:bg-red-100 dark:bg-red-900/40 dark:text-red-200"
          >
            تلاش دوباره
          </button>
        </div>
      )}

      {loading ? (
        <div className="space-y-5" aria-busy="true">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-2.5">
              <Skeleton className="h-3 w-44" />
              <Skeleton className="h-7 w-56" />
              <Skeleton className="h-3 w-64" />
            </div>
            <Skeleton className="h-9 w-72 rounded-lg" />
          </div>
          <Skeleton className="h-28 rounded-lg" />
          <div className="grid gap-3 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <Skeleton className="h-40 rounded-lg" />
            <Skeleton className="h-40 rounded-lg" />
          </div>
          <Skeleton className="h-64 rounded-lg" />
        </div>
      ) : (
        <>
          {/* ── ۱) سربرگ ──────────────────────────────────────────────── */}
          <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-[0.6875rem] font-medium text-ink-400 dark:text-ink-500">
                <ClockCircleIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {today}
              </p>
              <h1 className="mt-1.5 text-[1.625rem] font-extrabold leading-tight tracking-tighter text-ink-900 dark:text-white sm:text-[1.875rem]">
                {greeting}
                {firstName ? `، ${firstName}` : ''}
              </h1>
              {subtitle && (
                <p className="mt-1.5 flex max-w-md items-start gap-1.5 text-[0.8125rem] leading-6 text-ink-500 dark:text-ink-400">
                  {editedToday > 0 && notes.length > 0 && (
                    <span
                      className="mt-[0.6rem] h-1.5 w-1.5 shrink-0 rounded-full bg-accent-600 dark:bg-accent-300"
                      aria-hidden="true"
                    />
                  )}
                  <span className="min-w-0">{subtitle}</span>
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 sm:flex-nowrap">
              <form role="search" onSubmit={submitSearch} className="w-full sm:w-60">
                <label className="sr-only" htmlFor="pn-dash-search">
                  جست‌وجو در جزوه‌ها
                </label>
                <div className="relative">
                  <MagnifierIcon
                    className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400 dark:text-ink-500"
                    aria-hidden="true"
                  />
                  <input
                    id="pn-dash-search"
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="جست‌وجو در همهٔ جزوه‌ها…"
                    className="h-9 w-full rounded-lg bg-white pr-9 pl-3 text-sm text-ink-900 pn-shadow-input placeholder:text-ink-400 focus-visible:pn-shadow-input-focus dark:bg-surface-2 dark:text-ink-100"
                  />
                </div>
              </form>

              <button
                type="button"
                onClick={() => navigate('/ai-notes')}
                className={BTN_NEUTRAL}
                aria-label="ساخت جزوه با هوش مصنوعی"
              >
                <StarsIcon className="h-4 w-4 shrink-0 text-accent-600 dark:text-accent-300" aria-hidden="true" />
                <span className="hidden sm:inline">هوش مصنوعی</span>
              </button>

              <button type="button" onClick={() => setNewNote(true)} className={BTN_PRIMARY}>
                <PenIcon className="h-4 w-4" aria-hidden="true" />
                جزوهٔ تازه
              </button>
            </div>
          </header>

          {/* ── ۲) کتابخانه — بالاترین ارجحیت بعد از سربرگ ─────────────── */}
          <LibraryBand
            counts={{
              notes: notes.length,
              favorites: favorites.length,
              trash: trashCount,
              subjects: subjects.length,
              templates: templates.length,
            }}
          />

          {/* ── ۳) صحنه: ادامهٔ نوشتن + نبض هفته ──────────────────────── */}
          <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            {continueEditing && defaultView ? (
              <ContinueCard
                note={continueEditing}
                subject={subjectOf(continueEditing, subjects)}
                onManage={() => setManageNote(continueEditing)}
              />
            ) : (
              <section className={`${CARD} flex flex-col justify-center p-4`}>
                <h2 className="flex items-center gap-1.5 text-[0.9375rem] font-bold tracking-tight text-ink-900 dark:text-white">
                  <NotebookIcon className="h-4 w-4 text-accent-600 dark:text-accent-300" aria-hidden="true" />
                  {notes.length === 0 ? 'قفسهٔ تو منتظر اولین جزوه است' : 'یک جزوه برای ادامه انتخاب کن'}
                </h2>
                <p className="mt-1 text-[0.8125rem] leading-6 text-ink-500 dark:text-ink-400">
                  {notes.length === 0
                    ? 'با ساخت یک جزوهٔ تازه یا انتخاب قالب آماده شروع کن.'
                    : 'از فهرست پایین یک جزوه را باز کن تا اینجا به‌عنوان ادامهٔ فعالیت بماند.'}
                </p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <button type="button" onClick={() => setNewNote(true)} className={BTN_ACCENT}>
                    <PenIcon className="h-4 w-4" aria-hidden="true" />
                    جزوهٔ تازه
                  </button>
                  <button type="button" onClick={() => navigate('/templates')} className={BTN_NEUTRAL}>
                    <FileStackIcon className="h-4 w-4" aria-hidden="true" />
                    شروع از قالب
                  </button>
                </div>
              </section>
            )}

            <WeekPulse days={week.days} weekCount={week.total} stats={stats} />
          </div>

          {/* ── ۴) جزوه‌های اخیر — فهرست جمع‌وجور ───────────────────────── */}
          <section aria-labelledby="pn-shelf" className={`mt-3 ${CARD} p-3 sm:p-4`}>
            <SectionHead
              id="pn-shelf"
              icon={<NotesIcon className="h-4 w-4" aria-hidden="true" />}
              title="جزوه‌های اخیر"
              hint={
                notes.length === 0
                  ? 'هنوز جزوه‌ای نساخته‌ای'
                  : `نمایش ${faDigits(listed.length)} از ${faDigits(visible.length)} جزوه`
              }
              href="/notes"
              linkLabel="همهٔ جزوه‌ها"
            />

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div
                role="group"
                aria-label="بازهٔ زمانی"
                className="flex rounded-md bg-surface-2 p-0.5 dark:bg-white/[0.06]"
              >
                {PERIODS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPeriod(p.id)}
                    aria-pressed={period === p.id}
                    className={[
                      'h-7 rounded px-2.5 text-[0.6875rem] font-medium transition-colors focus-visible:shadow-focus',
                      period === p.id
                        ? 'bg-white text-ink-900 shadow-ring dark:bg-surface-1 dark:text-white'
                        : 'text-ink-500 hover:text-ink-800 dark:text-ink-400 dark:hover:text-ink-100',
                    ].join(' ')}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <label className="sr-only" htmlFor="pn-dash-sort">
                  مرتب‌سازی جزوه‌ها
                </label>
                <select
                  id="pn-dash-sort"
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as SortMode)}
                  className="h-8 cursor-pointer rounded-md bg-white px-2.5 text-[0.6875rem] text-ink-600 pn-shadow-border focus-visible:shadow-focus dark:bg-surface-1 dark:text-ink-300"
                >
                  {(Object.keys(SORT_LABELS) as SortMode[]).map((m) => (
                    <option key={m} value={m}>
                      {SORT_LABELS[m]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {subjects.length > 0 && (
              <div className="-mx-3 mt-2.5 flex gap-1.5 overflow-x-auto px-3 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden">
                <button
                  type="button"
                  onClick={() => setSubjectFilter('')}
                  aria-pressed={!subjectFilter}
                  className={chipClass(!subjectFilter)}
                >
                  همهٔ موضوعات
                  <span className="text-[0.625rem] opacity-60">{faDigits(notes.length)}</span>
                </button>
                {subjects.map((s) => (
                  <button
                    key={s._id}
                    type="button"
                    onClick={() => setSubjectFilter(subjectFilter === s._id ? '' : s._id)}
                    aria-pressed={subjectFilter === s._id}
                    className={chipClass(subjectFilter === s._id)}
                  >
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={dotStyle(s)} aria-hidden="true" />
                    {s.name}
                    <span className="text-[0.625rem] opacity-60">
                      {faDigits(subjectCounts.get(s._id) ?? 0)}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {notes.length === 0 ? (
              <EmptyState
                icon={<NotebookIcon className="h-6 w-6 text-accent-600 dark:text-accent-300" aria-hidden="true" />}
                title="اولین جزوه‌ات را بساز"
                description="یک صفحهٔ خالی یا یک قالب آماده — هر کدام را که راحت‌تری انتخاب کن."
                action={
                  <div className="flex flex-wrap justify-center gap-1.5">
                    <button type="button" onClick={() => setNewNote(true)} className={BTN_ACCENT}>
                      <PenIcon className="h-4 w-4" aria-hidden="true" />
                      ساخت جزوه
                    </button>
                    <button type="button" onClick={() => navigate('/templates')} className={BTN_NEUTRAL}>
                      <FileStackIcon className="h-4 w-4" aria-hidden="true" />
                      شروع از قالب
                    </button>
                  </div>
                }
              />
            ) : listed.length === 0 ? (
              <div className="mt-3 rounded-md bg-surface-2/60 px-4 py-7 text-center dark:bg-white/[0.03]">
                {activeFilters ? (
                  <>
                    <p className="text-[0.8125rem] text-ink-500 dark:text-ink-400">
                      برای این فیلترها جزوه‌ای نیست.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSubjectFilter('');
                        setPeriod('all');
                      }}
                      className="mt-1.5 text-xs font-semibold text-accent-700 hover:underline dark:text-accent-300"
                    >
                      پاک کردن فیلترها
                    </button>
                  </>
                ) : (
                  <p className="text-[0.8125rem] text-ink-500 dark:text-ink-400">
                    جزوهٔ تازه‌ای غیر از ادامهٔ فعالیت نداری؛ بقیه در «همهٔ جزوه‌ها» است.
                  </p>
                )}
              </div>
            ) : (
              <>
                <ul className="mt-2 divide-y divide-line">
                  {listed.map((n) => (
                    <NoteRow
                      key={n._id}
                      note={n}
                      subject={subjectOf(n, subjects)}
                      menuOpen={menu?.note._id === n._id}
                      onMenu={(el) => openMenu(n, el)}
                    />
                  ))}
                </ul>

                {visible.length > listed.length && (
                  <Link
                    to="/notes"
                    className="mt-1 flex min-h-9 items-center justify-center gap-1.5 rounded-md text-[0.6875rem] font-medium text-ink-500 transition-colors hover:bg-surface-2 hover:text-ink-900 focus-visible:shadow-focus dark:text-ink-400 dark:hover:bg-white/[0.05] dark:hover:text-white"
                  >
                    نمایش همهٔ {faDigits(visible.length)} جزوه
                    <AltArrowLeftIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                )}
              </>
            )}
          </section>

          {/* ── ۵) موضوعات ─────────────────────────────────────────────── */}
          {subjects.length > 0 && (
            <div className="mt-3">
              <SubjectsCard
                subjects={subjects}
                counts={subjectCounts}
                expanded={expanded}
                onToggle={(id) => setExpanded((x) => ({ ...x, [id]: !x[id] }))}
              />
            </div>
          )}

          {activeFilters && (
            <p className="mt-2 text-[0.625rem] leading-5 text-ink-400 dark:text-ink-500">
              فیلتر بازه و موضوع فقط روی همین فهرست اثر دارند؛ فیلتر و مرتب‌سازی کامل در «همهٔ جزوه‌ها» است.
            </p>
          )}
        </>
      )}

      {/* منوی عملیات سریع — fixed، با سرتیتر نام جزوه */}
      {menu && (
        <div
          data-note-menu=""
          role="menu"
          aria-label="عملیات جزوه"
          className="pn-glass-panel fixed z-[60] w-52 overflow-hidden rounded-lg p-1 shadow-popover"
          style={{ top: menu.top, right: menu.right, animation: 'pn-scale-in 0.12s ease-out' }}
        >
          <p className="truncate px-2.5 pb-1 pt-1.5 text-[0.625rem] text-ink-400 dark:text-ink-500">
            {menu.note.title}
          </p>
          <Link
            role="menuitem"
            to={`/editor/${menu.note._id}`}
            onClick={() => setMenu(null)}
            className={MENU_ITEM}
          >
            <PenIcon className="h-4 w-4 shrink-0 text-ink-400 dark:text-ink-500" aria-hidden="true" />
            باز کردن
          </Link>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setManageNote(menu.note);
              setMenu(null);
            }}
            className={MENU_ITEM}
          >
            <SettingsMinimalisticIcon
              className="h-4 w-4 shrink-0 text-ink-400 dark:text-ink-500"
              aria-hidden="true"
            />
            مدیریت و شخصی‌سازی
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => void toggleFavorite(menu.note)}
            className={MENU_ITEM}
          >
            <StarIcon
              className={[
                'h-4 w-4 shrink-0',
                menu.note.favorite ? 'fill-amber-400 text-amber-400' : 'text-ink-400 dark:text-ink-500',
              ].join(' ')}
              aria-hidden="true"
            />
            {menu.note.favorite ? 'حذف از علاقه‌مندی‌ها' : 'افزودن به علاقه‌مندی‌ها'}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => void duplicate(menu.note)}
            className={MENU_ITEM}
          >
            <CopyIcon className="h-4 w-4 shrink-0 text-ink-400 dark:text-ink-500" aria-hidden="true" />
            تکثیر جزوه
          </button>
          <div className="my-1 h-[0.5px] bg-line" aria-hidden="true" />
          <button
            type="button"
            role="menuitem"
            onClick={() => void trash(menu.note)}
            className="flex min-h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-start text-[0.78125rem] text-red-600/90 transition-colors hover:bg-red-600/[0.07] focus-visible:shadow-focus dark:text-red-300/90 dark:hover:bg-red-400/10"
          >
            <TrashBinMinimalisticIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
            انتقال به سطل زباله
          </button>
        </div>
      )}

      <NewNoteModal open={newNote} onClose={() => setNewNote(false)} />
      <NoteManagePanel
        note={manageNote}
        open={Boolean(manageNote)}
        onClose={() => setManageNote(null)}
        onChanged={load}
      />
    </div>
  );
}
