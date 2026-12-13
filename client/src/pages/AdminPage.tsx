import { useCallback, useEffect, useMemo, useState } from 'react';
import { AltArrowLeftIcon, AltArrowRightIcon, CheckIcon, DangerTriangleIcon, DocumentTextIcon, EraserIcon, ForbiddenCircleIcon, LayersIcon, MagnifierIcon, PulseIcon, RefreshIcon, RestartIcon, ServerIcon, ShieldCheckIcon, ShieldWarningIcon, ShopIcon, TrashBinMinimalisticIcon, UserCheckIcon, UsersGroupRoundedIcon } from '@/components/icons';
import { adminApi } from '@/api/endpoints';
import { useApp } from '@/store/AppProvider';
import { BotAvatar } from '@/components/BotAvatar';
import { Button, EmptyState, Input, Modal, PageTitle, Select, Skeleton } from '@/components/ui';
import { faDigits, formatDate, relativeTime } from '@/utils/fa';
import type { AdminGroupRow, AdminNoteRow, AdminOverview, AdminStoreRequestRow, AdminTemplateRow, AdminUserRow } from '@/types';

/**
 * پنل مدیریت — user + resource management for the site operator.
 *
 * ONE page, five tabs (نمای کلی / کاربران / جزوه‌ها / گروه‌ها / قالب‌ها). The
 * server is the authority: every action hits /api/admin (admin-gated) and the
 * page only renders what comes back. Rows live in local state on purpose —
 * admin data must never enter the global app store.
 *
 * Theming: every surface is a palette token (surface-1/2/3, ink-*, accent-*)
 * with a dark variant — no `dark:bg-white` slabs, so dark mode and the seven
 * palettes stay legible instead of glaring.
 */

type Tab = 'overview' | 'users' | 'notes' | 'groups' | 'templates' | 'requests';

const TABS: Array<{ id: Tab; label: string; icon: typeof UsersGroupRoundedIcon }> = [
  { id: 'overview', label: 'نمای کلی', icon: PulseIcon },
  { id: 'users', label: 'کاربران', icon: UsersGroupRoundedIcon },
  { id: 'notes', label: 'جزوه‌ها', icon: DocumentTextIcon },
  { id: 'groups', label: 'گروه‌ها', icon: LayersIcon },
  { id: 'templates', label: 'قالب‌ها', icon: ShopIcon },
  { id: 'requests', label: 'درخواست خرید', icon: ShieldCheckIcon },
];

const num = (n: number) => faDigits(n.toLocaleString('en-US'));
const chars = (n: number) => `${num(n)} نویسه`;

/** debounce a search box → one request per pause, not per keystroke */
function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function AdminPage() {
  const { toast, user } = useApp();
  const [tab, setTab] = useState<Tab>('overview');
  /* remounts the active tab → every tab keeps its own load() and the header
     refresh button works without threading callbacks through all five */
  const [refreshKey, setRefreshKey] = useState(0);

  return (
    <div className="mx-auto max-w-6xl p-4 sm:p-6" style={{ animation: 'pn-fade-in 0.15s ease-out' }} dir="rtl">
      <PageTitle
        title="پنل مدیریت"
        description="مدیریت کاربران و منابع سایت — دسترسی فقط برای مدیران."
        actions={
          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-lg bg-accent-600/10 px-2.5 py-1 text-[0.6875rem] font-semibold text-accent-700 sm:inline-flex dark:bg-accent-500/15 dark:text-accent-200">
              <ShieldCheckIcon className="h-4 w-4" aria-hidden="true" />
              {user?.name ?? 'مدیر'}
            </span>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setRefreshKey((k) => k + 1)}
              title="به‌روزرسانی اطلاعات"
              aria-label="به‌روزرسانی اطلاعات پنل"
            >
              <RefreshIcon className="h-4 w-4" aria-hidden="true" />
              به‌روزرسانی
            </Button>
          </div>
        }
      />

      {/* tabs — accent-tinted selection (NOT a white pill: white slabs glare
          in dark mode and fight every palette) */}
      <div
        className="mt-4 flex gap-1 overflow-x-auto rounded-2xl border-[0.5px] border-line bg-surface-1/80 p-1 shadow-card backdrop-blur-md dark:bg-surface-1/60"
        role="tablist"
        aria-label="بخش‌های پنل مدیریت"
      >
        {TABS.map((t) => {
          const active = tab === t.id;
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.id)}
              className={`flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl px-3 text-[0.8125rem] font-medium transition-[background,color] duration-100 ${
                active
                  ? 'bg-accent-600/10 text-accent-800 ring-[0.5px] ring-inset ring-accent-600/25 dark:bg-accent-500/15 dark:text-accent-100 dark:ring-accent-400/25'
                  : 'text-ink-500 hover:bg-surface-2/80 hover:text-ink-900 dark:text-ink-400 dark:hover:bg-surface-2/60 dark:hover:text-ink-100'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              {t.label}
            </button>
          );
        })}
      </div>

      <div className="mt-4">
        <div key={`${tab}-${refreshKey}`}>
          {tab === 'overview' && <OverviewTab onError={(m) => toast(m, 'error')} onGo={setTab} />}
          {tab === 'users' && <UsersTab selfId={user?.id ?? ''} toast={toast} />}
          {tab === 'notes' && <NotesTab toast={toast} />}
          {tab === 'groups' && <GroupsTab toast={toast} />}
          {tab === 'templates' && <TemplatesTab toast={toast} />}
          {tab === 'requests' && <RequestsTab toast={toast} />}
        </div>
      </div>
    </div>
  );
}

/* ── shared bits ──────────────────────────────────────────────────────── */

/** the ONE panel surface of this page — theme-safe in light, dark and every
 *  palette (translucent surface-1 over the app backdrop, never pure white) */
function Panel({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={`overflow-hidden rounded-2xl border-[0.5px] border-line bg-surface-1/80 shadow-card backdrop-blur-md dark:bg-surface-1/60 ${className}`}
    >
      {children}
    </div>
  );
}

function PanelHead({ title, hint, action }: { title: string; hint?: string; action?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 border-b-[0.5px] border-line px-3.5 py-2.5">
      <div className="min-w-0 grow">
        <h2 className="text-[0.8125rem] font-bold text-ink-900 dark:text-ink-100">{title}</h2>
        {hint && <p className="mt-0.5 text-[0.6875rem] text-ink-500 dark:text-ink-400">{hint}</p>}
      </div>
      {action}
    </div>
  );
}

function Pager({ page, pages, onChange }: { page: number; pages: number; onChange: (p: number) => void }) {
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-between gap-2 border-t-[0.5px] border-line px-3 py-2 text-xs text-ink-500 dark:text-ink-400">
      <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        <AltArrowRightIcon className="h-4 w-4" aria-hidden="true" />
        قبلی
      </Button>
      <span>
        صفحه {faDigits(page)} از {faDigits(pages)}
      </span>
      <Button size="sm" variant="ghost" disabled={page >= pages} onClick={() => onChange(page + 1)}>
        بعدی
        <AltArrowLeftIcon className="h-4 w-4" aria-hidden="true" />
      </Button>
    </div>
  );
}

function Toolbar({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end gap-2 border-b-[0.5px] border-line bg-surface-2/40 px-3 py-3 dark:bg-surface-2/25">
      {children}
    </div>
  );
}

function LoadingRows({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-2 p-3" aria-busy="true">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-14 rounded-xl" />
      ))}
    </div>
  );
}

function RowIcon({ children, tone = 'accent' }: { children: React.ReactNode; tone?: 'accent' | 'pink' | 'amber' | 'emerald' }) {
  const tones: Record<string, string> = {
    accent: 'bg-accent-600/10 text-accent-700 dark:bg-accent-500/15 dark:text-accent-200',
    pink: 'bg-pink-600/10 text-pink-700 dark:bg-pink-500/15 dark:text-pink-300',
    amber: 'bg-amber-500/10 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300',
    emerald: 'bg-emerald-600/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  };
  return (
    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tones[tone]}`} aria-hidden="true">
      {children}
    </span>
  );
}

function Chip({ children, tone = 'neutral' }: { children: React.ReactNode; tone?: 'neutral' | 'admin' | 'danger' | 'self' }) {
  const tones: Record<string, string> = {
    neutral: 'bg-surface-3/80 text-ink-600 dark:bg-surface-3 dark:text-ink-300',
    admin: 'bg-accent-600/10 text-accent-700 dark:bg-accent-500/15 dark:text-accent-200',
    danger: 'bg-red-600/10 text-red-600 dark:bg-red-500/15 dark:text-red-300',
    self: 'bg-surface-3/80 text-ink-500 dark:bg-surface-3 dark:text-ink-400',
  };
  return <span className={`rounded-md px-1.5 py-0.5 text-[0.625rem] font-bold ${tones[tone]}`}>{children}</span>;
}

/* ── overview ─────────────────────────────────────────────────────────── */

function Stat({
  label, value, hint, icon, tone = 'accent', meter,
}: {
  label: string;
  value: string;
  hint: string;
  icon: React.ReactNode;
  tone?: 'accent' | 'pink' | 'amber' | 'emerald';
  meter?: { ratio: number; label: string };
}) {
  return (
    <div className="group rounded-2xl border-[0.5px] border-line bg-surface-1/80 p-4 shadow-card backdrop-blur-md transition-[transform,box-shadow] duration-150 hover:-translate-y-0.5 hover:shadow-card-accent-hover dark:bg-surface-1/60">
      <div className="flex items-start gap-3">
        <RowIcon tone={tone}>{icon}</RowIcon>
        <div className="min-w-0 grow">
          <p className="text-[0.6875rem] font-medium text-ink-500 dark:text-ink-400">{label}</p>
          <p className="mt-0.5 truncate text-2xl font-extrabold tracking-tight text-ink-900 dark:text-ink-100">{value}</p>
        </div>
      </div>
      <p className="mt-2 text-[0.6875rem] leading-4 text-ink-400 dark:text-ink-500">{hint}</p>
      {meter && (
        <div className="mt-2">
          <div className="h-1 overflow-hidden rounded-full bg-surface-3 dark:bg-surface-3">
            <span
              className="block h-full rounded-full bg-accent-600 transition-[width] duration-300 dark:bg-accent-400"
              style={{ width: `${Math.min(100, Math.max(0, Math.round(meter.ratio * 100)))}%` }}
            />
          </div>
          <p className="mt-1 text-[0.625rem] text-ink-400 dark:text-ink-500">{meter.label}</p>
        </div>
      )}
    </div>
  );
}

function OverviewTab({ onError, onGo }: { onError: (m: string) => void; onGo: (t: Tab) => void }) {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await adminApi.overview());
    } catch (e) {
      onError('بارگذاری آمار ناموفق بود: ' + (e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [onError]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !data) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-32 rounded-2xl" />
        ))}
      </div>
    );
  }
  if (!data) {
    return (
      <EmptyState
        icon={<DangerTriangleIcon className="h-6 w-6 text-amber-500" />}
        title="آمار در دسترس نیست"
        description="اتصال به سرور برقرار نشد."
        action={<Button variant="secondary" onClick={() => void load()}>تلاش دوباره</Button>}
      />
    );
  }

  const s = data.stats;
  const activeRatio = s.users.total ? s.users.activeThisWeek / s.users.total : 0;
  const trashRatio = s.notes.total ? s.notes.trashed / s.notes.total : 0;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Stat
          label="کاربران"
          value={num(s.users.total)}
          hint={`${num(s.users.admins)} مدیر · ${num(s.users.blocked)} مسدود`}
          icon={<UsersGroupRoundedIcon className="h-4 w-4" />}
          meter={{ ratio: activeRatio, label: `${num(s.users.activeThisWeek)} فعال در ۷ روز گذشته` }}
        />
        <Stat
          label="جزوه‌ها"
          value={num(s.notes.total)}
          hint={`${num(s.notes.group)} گروهی · ${num(s.versions)} نسخه ذخیره‌شده`}
          icon={<DocumentTextIcon className="h-4 w-4" />}
          tone="amber"
          meter={{ ratio: trashRatio, label: `${num(s.notes.trashed)} در سطل زباله` }}
        />
        <Stat
          label="گروه‌ها"
          value={num(s.groups.total)}
          hint={`${num(s.groups.activeMembers)} عضویت فعال · ${num(s.groups.activeInvites)} دعوت باز`}
          icon={<LayersIcon className="h-4 w-4" />}
          tone="emerald"
        />
        <Stat
          label="قالب‌ها"
          value={num(s.templates.total)}
          hint={`${num(s.templates.user)} کاربرساخته`}
          icon={<ShopIcon className="h-4 w-4" />}
          tone="pink"
          meter={{ ratio: s.templates.total ? s.templates.user / s.templates.total : 0, label: `${num(s.templates.builtin)} قالب پیش‌فرض` }}
        />
        <Stat label="موضوعات و برچسب‌ها" value={num(s.subjects)} hint={`${num(s.tags)} برچسب`} icon={<PulseIcon className="h-4 w-4" />} tone="emerald" />
        <Stat
          label="حجم محتوا (تقریبی)"
          value={chars(s.contentChars)}
          hint="مجموع متن جزوه‌ها، بدون پیوست‌ها"
          icon={<ServerIcon className="h-4 w-4" />}
          tone="pink"
        />
      </div>

      {/* shortcut strip — the overview is a launchpad, not a dead report */}
      <div className="flex flex-wrap gap-2">
        {([
          { id: 'users' as Tab, label: 'مدیریت کاربران' },
          { id: 'notes' as Tab, label: 'مدیریت جزوه‌ها' },
          { id: 'groups' as Tab, label: 'مدیریت گروه‌ها' },
        ]).map((q) => (
          <Button key={q.id} variant="secondary" size="sm" onClick={() => onGo(q.id)}>
            {q.label}
            <AltArrowLeftIcon className="h-4 w-4" aria-hidden="true" />
          </Button>
        ))}
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel>
          <PanelHead title="ثبت‌نام‌های اخیر" hint={`${num(s.users.newThisWeek)} حساب جدید در هفته اخیر`} />
          {data.recentUsers.length === 0 ? (
            <p className="p-3.5 text-xs text-ink-500 dark:text-ink-400">هنوز کاربری ثبت‌نام نکرده است.</p>
          ) : (
            <ul className="divide-y-[0.5px] divide-line">
              {data.recentUsers.map((u) => (
                <li key={u.id} className="flex items-center gap-2.5 px-3.5 py-2.5 transition-colors hover:bg-surface-2/60 dark:hover:bg-surface-2/40">
                  <BotAvatar name={u.name} className="h-8 w-8" />
                  <div className="min-w-0 grow">
                    <p className="flex flex-wrap items-center gap-1.5 truncate text-[0.8125rem] font-semibold text-ink-900 dark:text-ink-100">
                      {u.name}
                      {u.role === 'admin' && <Chip tone="admin">مدیر</Chip>}
                      {u.blocked && <Chip tone="danger">مسدود</Chip>}
                    </p>
                    <p className="truncate text-[0.6875rem] text-ink-500 dark:text-ink-400" dir="ltr" style={{ textAlign: 'right' }}>
                      {u.email}
                    </p>
                  </div>
                  <span className="shrink-0 text-[0.6875rem] text-ink-400 dark:text-ink-500">{relativeTime(u.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel>
          <PanelHead title="آخرین جزوه‌ها" hint="بر اساس آخرین ویرایش" />
          {data.recentNotes.length === 0 ? (
            <p className="p-3.5 text-xs text-ink-500 dark:text-ink-400">هنوز جزوه‌ای ساخته نشده است.</p>
          ) : (
            <ul className="divide-y-[0.5px] divide-line">
              {data.recentNotes.map((n) => (
                <li key={n.id} className="flex items-center gap-2.5 px-3.5 py-2.5 transition-colors hover:bg-surface-2/60 dark:hover:bg-surface-2/40">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-2/80 text-ink-500 dark:bg-surface-2/60 dark:text-ink-300" aria-hidden="true">
                    <DocumentTextIcon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 grow">
                    <p className="flex items-center gap-1.5 truncate text-[0.8125rem] font-semibold text-ink-900 dark:text-ink-100">
                      <span className="truncate">{n.title}</span>
                      {n.trashed && <Chip tone="danger">سطل زباله</Chip>}
                      {n.group && <Chip>گروهی</Chip>}
                    </p>
                    <p className="truncate text-[0.6875rem] text-ink-500 dark:text-ink-400">
                      {n.owner} · {num(n.wordCount)} واژه
                    </p>
                  </div>
                  <span className="shrink-0 text-[0.6875rem] text-ink-400 dark:text-ink-500">{relativeTime(n.updatedAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}

/* ── users ────────────────────────────────────────────────────────────── */

function UsersTab({ selfId, toast }: { selfId: string; toast: ReturnType<typeof useApp>['toast'] }) {
  const [rows, setRows] = useState<AdminUserRow[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selected, setSelected] = useState<AdminUserRow | null>(null);
  const q = useDebounced(query);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.users({ q, role, status, page });
      setRows(res.users);
      setTotal(res.total);
      setPages(res.pages);
    } catch (e) {
      toast('بارگذاری کاربران ناموفق بود: ' + (e as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  }, [q, role, status, page, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setPage(1);
  }, [q, role, status]);

  const act = async (id: string, fn: () => Promise<unknown>, success: string) => {
    if (busyId) return;
    setBusyId(id);
    try {
      await fn();
      toast(success, 'success');
      setSelected(null);
      await load();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const setRoleOf = (u: AdminUserRow, next: 'user' | 'admin') => {
    if (next === u.role) return;
    const label = next === 'admin' ? 'مدیر' : 'کاربر عادی';
    if (next === 'user' && !window.confirm(`دسترسی مدیریت «${u.name}» گرفته شود؟`)) return;
    void act(u.id, () => adminApi.updateUser(u.id, { role: next }), `نقش ${u.name} به ${label} تغییر کرد.`);
  };

  const toggleBlock = (u: AdminUserRow) => {
    const blocking = !u.blocked;
    if (blocking && !window.confirm(`حساب «${u.name}» مسدود شود؟ تمام نشست‌های فعالش بسته می‌شود.`)) return;
    void act(u.id, () => adminApi.updateUser(u.id, { blocked: blocking }), blocking ? `حساب ${u.name} مسدود شد.` : `مسدودی ${u.name} برداشته شد.`);
  };

  const revoke = (u: AdminUserRow) => {
    if (!window.confirm(`همه دستگاه‌های «${u.name}» از حساب خارج شوند؟`)) return;
    void act(u.id, () => adminApi.revokeSessions(u.id), `نشست‌های ${u.name} بسته شد.`);
  };

  const remove = (u: AdminUserRow) => {
    if (!window.confirm(`حساب «${u.name}» و ${faDigits(u.notes)} جزوه‌اش برای همیشه حذف شود؟ این عمل بازگشت‌پذیر نیست.`)) return;
    void act(u.id, () => adminApi.removeUser(u.id), `حساب ${u.name} حذف شد.`);
  };

  /** tiny 2-option control instead of a native <select>: the OS dropdown is a
   *  white sheet in dark mode (untameable), this one follows the theme */
  const roleSwitch = (u: AdminUserRow) => (
    <div
      className="inline-flex rounded-lg bg-surface-2/80 p-0.5 dark:bg-surface-2/50"
      role="group"
      aria-label={`نقش ${u.name}`}
    >
      {(['user', 'admin'] as const).map((r) => {
        const active = u.role === r;
        return (
          <button
            key={r}
            type="button"
            disabled={selfId === u.id || busyId === u.id}
            aria-pressed={active}
            onClick={() => setRoleOf(u, r)}
            className={`min-h-7 rounded-md px-2 text-[0.6875rem] font-semibold transition-colors duration-100 disabled:cursor-not-allowed disabled:opacity-40 ${
              active
                ? 'bg-surface-1 text-ink-900 shadow-ring dark:bg-surface-3 dark:text-ink-100'
                : 'text-ink-500 hover:text-ink-800 dark:text-ink-400 dark:hover:text-ink-200'
            }`}
          >
            {r === 'admin' ? 'مدیر' : 'کاربر'}
          </button>
        );
      })}
    </div>
  );

  const isSelf = selected?.id === selfId;

  return (
    <>
      <Panel>
        <Toolbar>
          <div className="min-w-48 grow">
            <span className="mb-1.5 block text-xs font-medium text-ink-700 dark:text-ink-300">جست‌وجو</span>
            <div className="relative">
              <MagnifierIcon className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" aria-hidden="true" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="نام، ایمیل یا آیدی…" aria-label="جست‌وجوی کاربران" className="pr-8" />
            </div>
          </div>
          <Select value={role} onChange={(e) => setRole(e.target.value)} label="نقش" className="w-auto min-w-32">
            <option value="">همه نقش‌ها</option>
            <option value="admin">مدیر</option>
            <option value="user">کاربر</option>
          </Select>
          <Select value={status} onChange={(e) => setStatus(e.target.value)} label="وضعیت" className="w-auto min-w-32">
            <option value="">همه</option>
            <option value="active">فعال</option>
            <option value="blocked">مسدود</option>
          </Select>
          <span className="ms-auto pb-2 text-[0.6875rem] text-ink-500 dark:text-ink-400">{num(total)} کاربر</span>
        </Toolbar>

        {loading ? (
          <LoadingRows />
        ) : rows.length === 0 ? (
          <EmptyState icon="◙" title="کاربری پیدا نشد" description="عبارت جست‌وجو یا فیلترها را تغییر دهید." />
        ) : (
          <ul className="divide-y-[0.5px] divide-line">
            {rows.map((u) => {
              const self = u.id === selfId;
              return (
                <li key={u.id} className="flex flex-wrap items-center gap-2.5 px-3.5 py-3 transition-colors hover:bg-surface-2/50 dark:hover:bg-surface-2/30">
                  <BotAvatar name={u.name} className="h-9 w-9" />
                  <button
                    type="button"
                    onClick={() => setSelected(u)}
                    className="min-w-40 grow rounded-lg text-right outline-none focus-visible:shadow-focus"
                    aria-label={`جزئیات ${u.name}`}
                  >
                    <p className="flex flex-wrap items-center gap-1.5 text-[0.8125rem] font-semibold text-ink-900 dark:text-ink-100">
                      {u.name}
                      {u.role === 'admin' && <Chip tone="admin">مدیر</Chip>}
                      {u.blocked && <Chip tone="danger">مسدود</Chip>}
                      {self && <Chip tone="self">شما</Chip>}
                    </p>
                    <p className="truncate text-[0.6875rem] text-ink-500 dark:text-ink-400" dir="ltr" style={{ textAlign: 'right' }}>
                      {u.email}{u.username ? ` · @${u.username}` : ''}
                    </p>
                    <p className="mt-0.5 text-[0.6875rem] text-ink-400 dark:text-ink-500">
                      {faDigits(u.notes)} جزوه · {chars(u.contentChars)} · {faDigits(u.ownedGroups)} گروه
                      {' · '}عضویت {relativeTime(u.createdAt)}
                      {u.lastLoginAt ? ` · آخرین ورود ${relativeTime(u.lastLoginAt)}` : ' · بدون ورود'}
                    </p>
                  </button>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {roleSwitch(u)}
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={self || busyId === u.id}
                      title={self ? 'حساب خودتان را نمی‌توانید مسدود کنید' : undefined}
                      onClick={() => toggleBlock(u)}
                    >
                      {u.blocked ? <UserCheckIcon className="h-4 w-4" aria-hidden="true" /> : <ForbiddenCircleIcon className="h-4 w-4" aria-hidden="true" />}
                      {u.blocked ? 'رفع مسدودی' : 'مسدود'}
                    </Button>
                    <Button size="sm" variant="ghost" disabled={self || busyId === u.id} onClick={() => revoke(u)} title="بستن همه نشست‌های فعال">
                      <ShieldWarningIcon className="h-4 w-4" aria-hidden="true" />
                      خروج دستگاه‌ها
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={self || busyId === u.id}
                      title={self ? 'حساب خودتان را نمی‌توانید حذف کنید' : undefined}
                      aria-label={`حذف ${u.name}`}
                      onClick={() => remove(u)}
                    >
                      <TrashBinMinimalisticIcon className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <Pager page={page} pages={pages} onChange={setPage} />
      </Panel>

      <Modal open={!!selected} onClose={() => setSelected(null)} title="جزئیات کاربر">
        {selected && (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <BotAvatar name={selected.name} className="h-12 w-12" />
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-ink-900 dark:text-ink-100">
                  {selected.name}
                  {selected.role === 'admin' && <Chip tone="admin">مدیر</Chip>}
                  {selected.blocked && <Chip tone="danger">مسدود</Chip>}
                </p>
                <p className="truncate text-xs text-ink-500 dark:text-ink-400" dir="ltr" style={{ textAlign: 'right' }}>
                  {selected.email}{selected.username ? ` · @${selected.username}` : ''}
                </p>
              </div>
            </div>

            <dl className="grid grid-cols-2 gap-2">
              {[
                { k: 'جزوه‌ها', v: `${faDigits(selected.notes)} · ${chars(selected.contentChars)}` },
                { k: 'گروه‌های تحت مالکیت', v: faDigits(selected.ownedGroups) },
                { k: 'عضویت از', v: formatDate(selected.createdAt) },
                { k: 'آخرین ورود', v: selected.lastLoginAt ? formatDate(selected.lastLoginAt) : 'بدون ورود' },
              ].map((item) => (
                <div key={item.k} className="rounded-xl border-[0.5px] border-line bg-surface-2/50 px-3 py-2 dark:bg-surface-2/30">
                  <dt className="text-[0.625rem] text-ink-500 dark:text-ink-400">{item.k}</dt>
                  <dd className="mt-0.5 text-xs font-semibold text-ink-900 dark:text-ink-100">{item.v}</dd>
                </div>
              ))}
            </dl>

            <div className="flex flex-wrap items-center gap-2">
              {roleSwitch(selected)}
              <Button size="sm" variant="secondary" disabled={isSelf || busyId === selected.id} onClick={() => toggleBlock(selected)}>
                {selected.blocked ? <UserCheckIcon className="h-4 w-4" aria-hidden="true" /> : <ForbiddenCircleIcon className="h-4 w-4" aria-hidden="true" />}
                {selected.blocked ? 'رفع مسدودی' : 'مسدود کردن'}
              </Button>
              <Button size="sm" variant="secondary" disabled={isSelf || busyId === selected.id} onClick={() => revoke(selected)}>
                <ShieldWarningIcon className="h-4 w-4" aria-hidden="true" />
                خروج از همه دستگاه‌ها
              </Button>
              <Button size="sm" variant="danger" disabled={isSelf || busyId === selected.id} onClick={() => remove(selected)}>
                <TrashBinMinimalisticIcon className="h-4 w-4" aria-hidden="true" />
                حذف حساب
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}

/* ── notes ────────────────────────────────────────────────────────────── */

function NotesTab({ toast }: { toast: ReturnType<typeof useApp>['toast'] }) {
  const [rows, setRows] = useState<AdminNoteRow[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState('');
  const [trashed, setTrashed] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const q = useDebounced(query);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.notes({ q, page, trashed: trashed === '' ? undefined : trashed === 'true' });
      setRows(res.notes);
      setTotal(res.total);
      setPages(res.pages);
    } catch (e) {
      toast('بارگذاری جزوه‌ها ناموفق بود: ' + (e as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  }, [q, page, trashed, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setPage(1);
  }, [q, trashed]);

  const act = async (fn: () => Promise<unknown>, success: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      toast(success, 'success');
      await load();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const restore = (n: AdminNoteRow) => {
    void act(() => adminApi.restoreNote(n.id), `«${n.title}» بازیابی شد.`);
  };

  const remove = (n: AdminNoteRow) => {
    if (!window.confirm(`«${n.title}» و تاریخچه نسخه‌هایش برای همیشه حذف شود؟`)) return;
    void act(() => adminApi.removeNote(n.id), `«${n.title}» حذف شد.`);
  };

  const purge = () => {
    if (!window.confirm('همه جزوه‌های داخل سطل زباله (همه کاربران) برای همیشه حذف شوند؟')) return;
    void act(async () => {
      const res = await adminApi.purgeTrash();
      toast(`${faDigits(res.removed)} جزوه از سطل زباله پاک شد.`, 'success');
    }, 'سطل زباله پاک‌سازی شد.');
  };

  return (
    <Panel>
      <Toolbar>
        <div className="min-w-40 grow">
          <span className="mb-1.5 block text-xs font-medium text-ink-700 dark:text-ink-300">جست‌وجوی عنوان</span>
          <div className="relative">
            <MagnifierIcon className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" aria-hidden="true" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="عنوان جزوه…" aria-label="جست‌وجوی جزوه‌ها" className="pr-8" />
          </div>
        </div>
        <Select value={trashed} onChange={(e) => setTrashed(e.target.value)} label="وضعیت" className="w-auto min-w-32">
          <option value="">همه</option>
          <option value="false">فعال</option>
          <option value="true">سطل زباله</option>
        </Select>
        <Button variant="danger" size="sm" className="mb-0.5" disabled={busy} onClick={purge}>
          <EraserIcon className="h-4 w-4" aria-hidden="true" />
          پاک‌سازی سطل زباله
        </Button>
        <span className="ms-auto pb-2 text-[0.6875rem] text-ink-500 dark:text-ink-400">{num(total)} جزوه</span>
      </Toolbar>

      {loading ? (
        <LoadingRows rows={6} />
      ) : rows.length === 0 ? (
        <EmptyState icon="▤" title="جزوه‌ای پیدا نشد" description="عبارت جست‌وجو یا فیلتر را تغییر دهید." />
      ) : (
        <ul className="divide-y-[0.5px] divide-line">
          {rows.map((n) => (
            <li key={n.id} className="flex flex-wrap items-center gap-2.5 px-3.5 py-2.5 transition-colors hover:bg-surface-2/50 dark:hover:bg-surface-2/30">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300" aria-hidden="true">
                <DocumentTextIcon className="h-4 w-4" />
              </span>
              <div className="min-w-40 grow">
                <p className="flex items-center gap-1.5 truncate text-[0.8125rem] font-semibold text-ink-900 dark:text-ink-100">
                  <span className="truncate">{n.title}</span>
                  {n.trashed && <Chip tone="danger">سطل زباله</Chip>}
                  {n.group && <Chip>{n.group}</Chip>}
                </p>
                <p className="truncate text-[0.6875rem] text-ink-500 dark:text-ink-400">
                  {n.owner} · {num(n.wordCount)} واژه · {chars(n.chars)} · {relativeTime(n.updatedAt)}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {n.trashed && (
                  <Button size="sm" variant="ghost" disabled={busy} onClick={() => restore(n)}>
                    <RestartIcon className="h-4 w-4" aria-hidden="true" />
                    بازیابی
                  </Button>
                )}
                <Button size="sm" variant="danger" disabled={busy} aria-label={`حذف ${n.title}`} onClick={() => remove(n)}>
                  <TrashBinMinimalisticIcon className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Pager page={page} pages={pages} onChange={setPage} />
    </Panel>
  );
}

/* ── groups ───────────────────────────────────────────────────────────── */

function GroupsTab({ toast }: { toast: ReturnType<typeof useApp>['toast'] }) {
  const [rows, setRows] = useState<AdminGroupRow[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const q = useDebounced(query);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.groups({ q, page });
      setRows(res.groups);
      setTotal(res.total);
      setPages(res.pages);
    } catch (e) {
      toast('بارگذاری گروه‌ها ناموفق بود: ' + (e as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  }, [q, page, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setPage(1);
  }, [q]);

  const remove = async (g: AdminGroupRow) => {
    if (busy) return;
    if (!window.confirm(`گروه «${g.name}» با ${faDigits(g.notes)} جزوه گروهی حذف شود؟`)) return;
    setBusy(true);
    try {
      const res = await adminApi.removeGroup(g.id);
      toast(`گروه «${res.name}» و ${faDigits(res.removedNotes)} جزوه‌اش حذف شد.`, 'success');
      await load();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel>
      <Toolbar>
        <div className="min-w-40 grow">
          <span className="mb-1.5 block text-xs font-medium text-ink-700 dark:text-ink-300">جست‌وجوی گروه</span>
          <div className="relative">
            <MagnifierIcon className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" aria-hidden="true" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="نام گروه…" aria-label="جست‌وجوی گروه‌ها" className="pr-8" />
          </div>
        </div>
        <span className="ms-auto pb-2 text-[0.6875rem] text-ink-500 dark:text-ink-400">{num(total)} گروه</span>
      </Toolbar>

      {loading ? (
        <LoadingRows />
      ) : rows.length === 0 ? (
        <EmptyState icon="◙" title="گروهی پیدا نشد" description="هنوز گروهی ساخته نشده یا فیلتر چیزی ندارد." />
      ) : (
        <ul className="divide-y-[0.5px] divide-line">
          {rows.map((g) => (
            <li key={g.id} className="flex flex-wrap items-center gap-2.5 px-3.5 py-2.5 transition-colors hover:bg-surface-2/50 dark:hover:bg-surface-2/30">
              <RowIcon tone="emerald"><LayersIcon className="h-4 w-4" /></RowIcon>
              <div className="min-w-40 grow">
                <p className="truncate text-[0.8125rem] font-semibold text-ink-900 dark:text-ink-100">{g.name}</p>
                <p className="truncate text-[0.6875rem] text-ink-500 dark:text-ink-400">
                  مالک: {g.owner} · {faDigits(g.members)} عضو · {faDigits(g.notes)} جزوه · {formatDate(g.createdAt)}
                </p>
              </div>
              <Button size="sm" variant="danger" disabled={busy} aria-label={`حذف گروه ${g.name}`} onClick={() => void remove(g)}>
                <TrashBinMinimalisticIcon className="h-4 w-4" aria-hidden="true" />
                حذف
              </Button>
            </li>
          ))}
        </ul>
      )}
      <Pager page={page} pages={pages} onChange={setPage} />
    </Panel>
  );
}

/* ── templates ────────────────────────────────────────────────────────── */

/* درخواست‌های خرید فروشگاه — تأیید این‌جا دارایی را در سرور فعال می‌کند */
function RequestsTab({ toast }: { toast: ReturnType<typeof useApp>['toast'] }) {
  const [rows, setRows] = useState<AdminStoreRequestRow[]>([]);
  const [total, setTotal] = useState(0);
  const [pending, setPending] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('pending');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.storeRequests({ status, page });
      setRows(res.requests);
      setTotal(res.total);
      setPending(res.pending);
      setPages(res.pages);
    } catch (e) {
      toast('بارگذاری درخواست‌ها ناموفق بود: ' + (e as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  }, [status, page, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setPage(1);
  }, [status]);

  const act = async (row: AdminStoreRequestRow, action: 'approve' | 'reject') => {
    if (busy) return;
    const verb = action === 'approve' ? 'تأیید' : 'رد';
    if (!window.confirm(`${verb} درخواست ${row.orderNumber} از ${row.user.name}؟`)) return;
    setBusy(true);
    try {
      if (action === 'approve') await adminApi.approveStoreRequest(row.id);
      else await adminApi.rejectStoreRequest(row.id);
      toast(
        action === 'approve'
          ? `درخواست ${row.orderNumber} تأیید شد و دارایی‌ها فعال شدند.`
          : `درخواست ${row.orderNumber} رد شد.`,
        'success'
      );
      await load();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel>
      <Toolbar>
        <Select value={status} onChange={(e) => setStatus(e.target.value)} label="وضعیت" className="w-auto min-w-32">
          <option value="pending">در انتظار بررسی</option>
          <option value="paid">تأییدشده</option>
          <option value="cancelled">ردشده</option>
          <option value="all">همه</option>
        </Select>
        <span className="ms-auto pb-2 text-[0.6875rem] text-ink-500 dark:text-ink-400">
          {num(pending)} در انتظار · {num(total)} در این پیشخوان
        </span>
        <Button size="sm" variant="ghost" className="mb-0.5" disabled={loading} onClick={() => void load()}>
          <RefreshIcon className="h-4 w-4" aria-hidden="true" />
          به‌روزرسانی
        </Button>
      </Toolbar>

      {loading && !rows.length ? (
        <Skeleton className="m-3 h-20" />
      ) : !rows.length ? (
        <EmptyState
          icon={<ShopIcon className="h-6 w-6" aria-hidden="true" />}
          title="درخواستی نیست"
          description="درخواست‌های خرید از سمت فروشگاه این‌جا ظاهر می‌شوند."
        />
      ) : (
        <ul className="divide-y-[0.5px] divide-line">
          {rows.map((row) => (
            <li key={row.id} className="px-3.5 py-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[0.75rem] font-bold text-ink-900 dark:text-ink-100">
                    {row.orderNumber} · {row.user.name}
                  </p>
                  <p className="mt-0.5 text-[0.6875rem] text-ink-500 dark:text-ink-400">
                    {row.user.email} · {formatDate(row.createdAt)}
                  </p>
                  <p className="mt-1 text-[0.6875rem] text-ink-700 dark:text-ink-300">
                    {row.items.map((item) => item.titleFa).join('، ')}
                  </p>
                  <p className="mt-1 text-[0.6875rem] text-ink-500 dark:text-ink-400">
                    {row.couponCode ? `کد تخفیف ${row.couponCode} · ` : ''}
                    مجموع {num(row.total)} تومان
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {row.status === 'pending' ? (
                    <>
                      <Button size="sm" disabled={busy} onClick={() => void act(row, 'approve')}>
                        <CheckIcon className="h-4 w-4" aria-hidden="true" />
                        تأیید
                      </Button>
                      <Button size="sm" variant="danger" disabled={busy} onClick={() => void act(row, 'reject')}>
                        <ForbiddenCircleIcon className="h-4 w-4" aria-hidden="true" />
                        رد
                      </Button>
                    </>
                  ) : (
                    <span className="text-[0.6875rem] font-medium text-ink-500 dark:text-ink-400">
                      {row.status === 'paid' ? 'تأییدشده' : 'ردشده'}
                    </span>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Pager page={page} pages={pages} onChange={setPage} />
    </Panel>
  );
}

function TemplatesTab({ toast }: { toast: ReturnType<typeof useApp>['toast'] }) {
  const [rows, setRows] = useState<AdminTemplateRow[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const q = useDebounced(query);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.templates({ q, page });
      setRows(res.templates);
      setTotal(res.total);
      setPages(res.pages);
    } catch (e) {
      toast('بارگذاری قالب‌ها ناموفق بود: ' + (e as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  }, [q, page, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setPage(1);
  }, [q]);

  const remove = async (t: AdminTemplateRow) => {
    if (busy) return;
    if (!window.confirm(`قالب «${t.name}» حذف شود؟`)) return;
    setBusy(true);
    try {
      await adminApi.removeTemplate(t.id);
      toast(`قالب «${t.name}» حذف شد.`, 'success');
      await load();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const userTemplates = useMemo(() => rows.filter((t) => !t.builtin).length, [rows]);

  return (
    <Panel>
      <Toolbar>
        <div className="min-w-40 grow">
          <span className="mb-1.5 block text-xs font-medium text-ink-700 dark:text-ink-300">جست‌وجوی قالب</span>
          <div className="relative">
            <MagnifierIcon className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" aria-hidden="true" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="نام قالب…" aria-label="جست‌وجوی قالب‌ها" className="pr-8" />
          </div>
        </div>
        <span className="ms-auto pb-2 text-[0.6875rem] text-ink-500 dark:text-ink-400">
          {num(total)} قالب · {faDigits(userTemplates)} کاربرساخته در این صفحه
        </span>
      </Toolbar>

      {loading ? (
        <LoadingRows />
      ) : rows.length === 0 ? (
        <EmptyState icon="▦" title="قالبی پیدا نشد" description="عبارت جست‌وجو را تغییر دهید." />
      ) : (
        <ul className="divide-y-[0.5px] divide-line">
          {rows.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center gap-2.5 px-3.5 py-2.5 transition-colors hover:bg-surface-2/50 dark:hover:bg-surface-2/30">
              <RowIcon tone="pink"><ShopIcon className="h-4 w-4" /></RowIcon>
              <div className="min-w-40 grow">
                <p className="flex items-center gap-1.5 truncate text-[0.8125rem] font-semibold text-ink-900 dark:text-ink-100">
                  <span className="truncate">{t.name}</span>
                  <Chip tone={t.builtin ? 'neutral' : 'admin'}>{t.builtin ? 'پیش‌فرض' : 'کاربرساخته'}</Chip>
                </p>
                <p className="truncate text-[0.6875rem] text-ink-500 dark:text-ink-400">
                  {t.category}{t.owner ? ` · ${t.owner}` : ''} · {formatDate(t.createdAt)}
                </p>
              </div>
              <Button
                size="sm"
                variant="danger"
                disabled={busy || t.builtin}
                title={t.builtin ? 'قالب‌های پیش‌فرض قابل حذف نیستند' : undefined}
                aria-label={`حذف قالب ${t.name}`}
                onClick={() => void remove(t)}
              >
                <TrashBinMinimalisticIcon className="h-4 w-4" aria-hidden="true" />
                حذف
              </Button>
            </li>
          ))}
        </ul>
      )}
      <Pager page={page} pages={pages} onChange={setPage} />
    </Panel>
  );
}

export default AdminPage;
