import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AltArrowLeftIcon, AltArrowRightIcon, BellIcon, Book2Icon, CameraIcon, CloseIcon, DatabaseIcon, LogoutIcon, PaletteIcon, Pen2Icon, QuestionCircleIcon, RestartIcon, ShieldCheckIcon, StarsIcon, UserRoundedIcon } from '@/components/icons';
import type { IconComponent } from '@/components/icons';

import { useApp } from '@/store/AppProvider';
import { Spinner, Button, Input } from '@/components/ui';
import { EduBlocksModal } from '@/components/editor/EduBlocksModal';
import { AvatarStudio } from '@/components/avatar/AvatarStudio';
import { AISettingsPanel } from '@/components/settings/AISettingsPanel';
import { SubscriptionSummary } from '@/components/settings/SubscriptionSummary';
import { GuideExperience } from '@/components/guide/GuideExperience';
import { BotAvatar, BOT_PROFILES } from '@/components/BotAvatar';
import { faDigits, formatDate, formatDateOnly, relativeTime } from '@/utils/fa';
import { loadAvatarFile } from '@/utils/imageFile';
import type { AppSettings, NotificationPosition, NotificationPrefs } from '@/types';
import { PALETTES, DEFAULT_PALETTE_ID } from '@/theme/palettes';
import { UI_FONTS } from '@/theme/fonts';
import {
  DEFAULT_UI_BORDER_STYLE,
  DEFAULT_UI_FONT_SIZE,
  DEFAULT_UI_RADIUS,
  UI_BORDER_STYLES,
  UI_FONT_SIZE_OPTIONS,
  UI_RADIUS_MAX,
  UI_RADIUS_MIN,
  applyUiCustomization,
} from '@/theme/uiCustomization';

/* ═══════════════════════════════════════════════════════════════════════
   تنظیمات — one calm page, real sections. Everything here writes to its
   source of truth: profile/security → PUT /auth/me (AppProvider.updateMe),
   اعلان‌ها/ظاهر → the per-user settings doc (saveSettings), اشتراک →
   GET /subscription/my (read-only summary, management lives on /subscription).
   No local-only state, no capabilities the backend lacks.
   ═══════════════════════════════════════════════════════════════════════ */

type TabId = 'account' | 'security' | 'notifications' | 'appearance' | 'ai' | 'privacy' | 'guide';

const TABS: { id: TabId; label: string; hint: string; help?: string; icon: IconComponent }[] = [
  { id: 'account', label: 'حساب کاربری', hint: 'نام، آیدی، تصویر و اشتراک', help: 'account', icon: UserRoundedIcon },
  { id: 'security', label: 'امنیت', hint: 'رمز عبور، نشست‌ها و خروج', help: 'security', icon: ShieldCheckIcon },
  { id: 'notifications', label: 'اعلان‌ها', hint: 'نوع و محل نمایش اعلان‌ها', help: 'notifications', icon: BellIcon },
  { id: 'appearance', label: 'ظاهر و تجربه', hint: 'تم، فونت، قاب و گوشه‌ها', help: 'appearance', icon: PaletteIcon },
  { id: 'ai', label: 'هوش مصنوعی', hint: 'کلید شخصی و مدل هوش مصنوعی', icon: StarsIcon },
  { id: 'privacy', label: 'حریم خصوصی و داده', hint: 'مالکیت داده و خروجی', help: 'privacy', icon: DatabaseIcon },
  { id: 'guide', label: 'راهنما', hint: 'راهنمای کامل و روایت‌های تصویری', icon: Book2Icon },
];

const NAV_GROUPS: { title: string; items: TabId[] }[] = [
  { title: 'حساب', items: ['account', 'security'] },
  { title: 'تجربه', items: ['notifications', 'appearance', 'ai'] },
  { title: 'داده و راهنما', items: ['privacy', 'guide'] },
];

const tabDef = (id: TabId) => TABS.find((t) => t.id === id)!;

const USERNAME_RE = /^[a-z0-9_-]{3,24}$/;

function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [query]);
  return matches;
}

/* ── phone index: a calm list of sections, not a shrunken rail ───────── */
function MobileSettingsMenu({
  user,
  avatarPreset,
  onOpen,
}: {
  user: ReturnType<typeof useApp>['user'];
  avatarPreset?: string;
  onOpen: (id: TabId) => void;
}) {
  const shownAvatar = user?.avatar ?? null;

  return (
    <div className="mx-auto max-w-2xl px-3 pb-24 pt-3" dir="rtl">
      <div className="flex min-h-12 items-center gap-2 border-b border-line py-2">
        <Link
          to="/dashboard"
          aria-label="بازگشت به داشبورد"
          className="flex h-10 w-10 items-center justify-center rounded-lg text-ink-600 transition hover:bg-surface-2 dark:text-ink-300 dark:hover:bg-surface-3"
        >
          <AltArrowRightIcon size={19} aria-hidden="true" />
        </Link>
        <div className="min-w-0">
          <h1 className="text-[1.0625rem] font-extrabold tracking-tight text-ink-900 dark:text-ink-100">تنظیمات</h1>
          <p className="mt-0.5 text-[0.6875rem] text-ink-500 dark:text-ink-400">حساب، امنیت و تجربهٔ استفاده</p>
        </div>
      </div>

      <button
        type="button"
        onClick={() => onOpen('account')}
        className="mt-4 flex w-full items-center gap-3 rounded-xl bg-white px-4 py-3.5 text-start pn-shadow-card transition hover:bg-surface-2/60 dark:bg-surface-1 dark:hover:bg-surface-2"
      >
        <span className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
          {shownAvatar
            ? <img src={shownAvatar} alt="" className="h-full w-full object-cover" />
            : <BotAvatar name={user?.name} preset={avatarPreset} className="h-full w-full" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-bold text-ink-900 dark:text-ink-100">{user?.name ?? 'حساب من'}</span>
          <span className="mt-0.5 block truncate text-xs text-ink-500 dark:text-ink-400">
            {user?.username ? <bdi dir="ltr">@{user.username}</bdi> : <bdi dir="ltr">{user?.email}</bdi>}
          </span>
        </span>
        <AltArrowLeftIcon size={17} className="shrink-0 text-ink-400" aria-hidden="true" />
      </button>

      <nav aria-label="بخش‌های تنظیمات" className="mt-5">
        {NAV_GROUPS.map((group) => (
          <section key={group.title}>
            <h2 className="px-1 pb-2 pt-4 text-[0.6875rem] font-semibold text-ink-500 dark:text-ink-400">
              {group.title}
            </h2>
            <div className="overflow-hidden rounded-xl bg-white pn-shadow-card dark:bg-surface-1">
              {group.items.map((id) => {
                const item = tabDef(id);
                const Icon = item.icon;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onOpen(id)}
                    className="flex min-h-14 w-full items-center gap-3 border-b border-line px-4 py-3 text-start transition last:border-b-0 hover:bg-surface-2/60 dark:hover:bg-surface-2"
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-ink-500 dark:bg-surface-3 dark:text-ink-300"
                    >
                      <Icon size={17} strokeWidth={1.75} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-ink-900 dark:text-ink-100">{item.label}</span>
                      <span className="mt-0.5 block truncate text-xs text-ink-500 dark:text-ink-400">{item.hint}</span>
                    </span>
                    <AltArrowLeftIcon size={16} className="shrink-0 text-ink-400" aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </nav>

      <p className="mt-6 px-1 text-[0.6875rem] leading-6 text-ink-500 dark:text-ink-400">
        تغییرات حساب، امنیت و ظاهر برنامه از همین‌جا مدیریت می‌شوند.
      </p>
    </div>
  );
}

/* ── phone section header: back + the seven sections as a compact strip ── */
function MobileSectionBar({
  tab,
  onBack,
  onSelect,
}: {
  tab: TabId;
  onBack: () => void;
  onSelect: (id: TabId) => void;
}) {
  const activeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    activeRef.current?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }, [tab]);

  return (
    <div
      className="sticky top-0 z-20 -mx-3 border-b border-line px-3 pb-2 pt-2"
      style={{ background: 'var(--pn-app-bg)' }}
    >
      <div className="flex min-h-10 items-center gap-1.5">
        <button
          type="button"
          onClick={onBack}
          aria-label="بازگشت به فهرست تنظیمات"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-ink-600 transition hover:bg-surface-2 dark:text-ink-300 dark:hover:bg-surface-3"
        >
          <AltArrowRightIcon size={18} aria-hidden="true" />
        </button>
        <h1 className="truncate text-[0.9375rem] font-bold text-ink-900 dark:text-ink-100">تنظیمات</h1>
      </div>
      <div
        aria-label="بخش‌های تنظیمات"
        className="-mx-1 mt-1 flex max-w-full gap-1 overflow-x-auto px-1 pb-1 [scrollbar-width:none]"
      >
        {TABS.map((t) => {
          const active = t.id === tab;
          return (
            <button
              key={t.id}
              ref={active ? activeRef : undefined}
              type="button"
              onClick={() => onSelect(t.id)}
              aria-current={active ? 'page' : undefined}
              className={`min-h-10 shrink-0 whitespace-nowrap rounded-lg px-3 text-xs font-medium transition focus-visible:shadow-focus ${
                active
                  ? 'bg-white text-ink-900 pn-shadow-card dark:bg-surface-1 dark:text-white'
                  : 'text-ink-500 hover:bg-surface-2/70 hover:text-ink-700 dark:text-ink-400 dark:hover:text-ink-200'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function HelpLink({ to }: { to: string }) {
  /* opens the matching article inside the guide tab — help lives in settings */
  return (
    <Link
      to={`/settings?tab=guide&topic=${to}`}
      title="راهنما"
      aria-label="راهنمای این بخش"
      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-400 transition hover:bg-surface-2 hover:text-ink-700 md:h-6 md:w-6 dark:text-ink-500 dark:hover:text-ink-200"
    >
      <QuestionCircleIcon size={16} aria-hidden="true" />
    </Link>
  );
}

function Section({
  title,
  description,
  help,
  action,
  children,
}: {
  title: string;
  description?: string;
  help?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <h2 className="text-[1.0625rem] font-bold tracking-tight text-ink-900 dark:text-ink-100">{title}</h2>
            {help && <HelpLink to={help} />}
          </div>
          {description && (
            <p className="mt-1 max-w-prose text-[0.8125rem] leading-6 text-ink-500 dark:text-ink-400">{description}</p>
          )}
        </div>
        {action}
      </header>
      <div className="space-y-5">{children}</div>
    </section>
  );
}

function ProfileRow({ label, value, note, ltr = false }: { label: string; value: ReactNode; note?: string; ltr?: boolean }) {
  return (
    <div className="flex flex-col gap-1 px-5 py-3.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
      <dt className="shrink-0 text-[0.75rem] text-ink-500 dark:text-ink-400">{label}</dt>
      <dd className="min-w-0 text-start text-[0.8125rem] font-medium text-ink-900 sm:text-end dark:text-ink-100">
        {ltr ? <bdi dir="ltr">{value}</bdi> : value}
        {note && <span className="mt-0.5 block text-xs font-normal text-ink-500 dark:text-ink-400">{note}</span>}
      </dd>
    </div>
  );
}

function SummaryItem({ label, note, className = '', children }: { label: string; note?: string; className?: string; children: ReactNode }) {
  return (
    <div className={`min-w-0 ${className}`}>
      <dt className="text-xs text-ink-500 dark:text-ink-400">{label}</dt>
      <dd className="mt-1 min-w-0 text-[0.8125rem] font-medium text-ink-900 dark:text-ink-100">
        {children}
      </dd>
      {note && <p className="mt-1 text-xs leading-5 text-ink-500 dark:text-ink-400">{note}</p>}
    </div>
  );
}

function MenuItem({ icon: Icon, onClick, children }: { icon: IconComponent; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-start text-[0.8125rem] font-medium text-ink-700 transition hover:bg-surface-2 focus-visible:shadow-focus dark:text-ink-200 dark:hover:bg-surface-3"
    >
      <Icon size={16} className="shrink-0 text-ink-400" aria-hidden="true" />
      {children}
    </button>
  );
}

/* a quiet, accessible switch — real thumb that slides between the two ends */
function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4 md:min-h-9">
      <span className="text-sm text-gray-700 dark:text-gray-300">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative h-5 w-9 shrink-0 rounded-full transition-colors duration-150 focus-visible:shadow-focus ${
          checked ? 'bg-accent-600' : 'bg-gray-300 dark:bg-surface-3'
        }`}
      >
        <span
          aria-hidden="true"
          className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-[inset-inline-start] duration-150 ${
            checked ? 'start-[18px]' : 'start-[2px]'
          }`}
        />
      </button>
    </label>
  );
}

export default function SettingsPage() {
  const { settings, saveSettings, user, toast, updateMe, logout } = useApp();
  const [params, setParams] = useSearchParams();
  const isMobile = useMediaQuery('(max-width: 767px)');
  const requestedTab = params.get('tab');
  const hasTab = Boolean(requestedTab && TABS.some((item) => item.id === requestedTab));
  const tab = (TABS.find((t) => t.id === requestedTab)?.id ?? 'account') as TabId;
  const [busy, setBusy] = useState<string | null>(null);
  const [eduOpen, setEduOpen] = useState(false);
  const [avatarStudio, setAvatarStudio] = useState(false);
  const [avatarMenuOpen, setAvatarMenuOpen] = useState(false);
  const avatarMenuRef = useRef<HTMLDivElement>(null);
  const avatarTriggerRef = useRef<HTMLButtonElement>(null);

  /* radius slider: local draft for a LIVE preview while dragging; the value
     is committed (saved) on pointer-up / key-up / blur, never per pixel */
  const [radiusDraft, setRadiusDraft] = useState(settings?.ui?.radius ?? DEFAULT_UI_RADIUS);
  useEffect(() => {
    setRadiusDraft(settings?.ui?.radius ?? DEFAULT_UI_RADIUS);
  }, [settings?.ui?.radius]);

  useEffect(() => {
    const main = document.querySelector('main');
    main?.scrollTo({ top: 0, behavior: 'auto' });
    window.scrollTo(0, 0);
  }, [tab, hasTab, isMobile]);

  /* account section state */
  const [name, setName] = useState(user?.name ?? '');
  const [username, setUsername] = useState(user?.username ?? '');
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null); // local preview until save
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  /* security section state */
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [pwError, setPwError] = useState<string | null>(null);

  /* keep the drafts honest when the server profile changes (e.g. after save) */
  useEffect(() => {
    if (editingProfile) return;
    setName(user?.name ?? '');
    setUsername(user?.username ?? '');
    setProfileError(null);
  }, [user?.name, user?.username, editingProfile]);

  /* avatar action menu: closes on outside click and Escape (focus returns) */
  useEffect(() => {
    if (!avatarMenuOpen) return;
    const onDown = (event: MouseEvent) => {
      if (!avatarMenuRef.current?.contains(event.target as Node)) setAvatarMenuOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setAvatarMenuOpen(false);
        avatarTriggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [avatarMenuOpen]);

  const nameError = name.trim().length < 2 ? 'نام نمایشی باید حداقل ۲ کاراکتر باشد.' : '';
  const usernameError =
    username.trim() && !USERNAME_RE.test(username.trim().toLowerCase())
      ? 'آیدی باید ۳ تا ۲۴ کاراکتر و فقط شامل حروف لاتین، رقم، خط تیره و زیرخط باشد.'
      : '';
  const profileDirty =
    name.trim() !== (user?.name ?? '') || username.trim().toLowerCase() !== (user?.username ?? '');

  /* switching sections while editing must not silently drop the draft */
  const selectTab = (next: TabId) => {
    if (editingProfile && profileDirty) {
      if (!window.confirm('تغییرات ذخیره‌نشدهٔ پروفایل از بین می‌رود. ادامه می‌دهید؟')) return;
    }
    setEditingProfile(false);
    setProfileError(null);
    setAvatarMenuOpen(false);
    /* keep the tab explicit: on phones «حساب کاربری» must open the section,
       not fall back to the index screen */
    setParams({ tab: next }, { replace: true });
  };

  const backToSettingsList = () => {
    if (editingProfile && profileDirty) {
      if (!window.confirm('تغییرات ذخیره‌نشدهٔ پروفایل از بین می‌رود. ادامه می‌دهید؟')) return;
    }
    setEditingProfile(false);
    setProfileError(null);
    setParams({}, { replace: true });
  };

  const cancelProfileEdit = () => {
    if (profileDirty && !window.confirm('تغییرات ذخیره‌نشده از بین می‌رود. انصراف می‌دهید؟')) return;
    setName(user?.name ?? '');
    setUsername(user?.username ?? '');
    setProfileError(null);
    setEditingProfile(false);
  };

  if (!settings) return <p className="py-16 text-center text-ink-500 dark:text-ink-400">در حال بارگذاری…</p>;
  const shownAvatar = avatarPreview ?? user?.avatar ?? null;

  /* ── site feel (فونت/قاب/گوشه‌ها): one nested patch at a time ── */
  const saveUi = (patch: Partial<AppSettings['ui']>) => {
    void saveSettings({ ui: { ...settings.ui, ...patch } });
  };
  const resetUi = () => {
    setRadiusDraft(DEFAULT_UI_RADIUS);
    saveUi({
      fontSize: DEFAULT_UI_FONT_SIZE,
      borderStyle: DEFAULT_UI_BORDER_STYLE,
      radius: DEFAULT_UI_RADIUS,
    });
  };
  const previewUiRadius = (value: number) => {
    const radius = Math.min(UI_RADIUS_MAX, Math.max(UI_RADIUS_MIN, Math.round(value)));
    setRadiusDraft(radius);
    /* live preview through the SAME painter the saved setting uses */
    applyUiCustomization({ ...settings.ui, radius });
  };
  const commitUiRadius = (value: number) => {
    const radius = Math.min(UI_RADIUS_MAX, Math.max(UI_RADIUS_MIN, Math.round(value)));
    setRadiusDraft(radius);
    if (radius === settings.ui.radius) return;
    saveUi({ radius });
  };

  const pickAvatar = (file: File | undefined) => {
    setPwError(null);
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast('فایل انتخاب‌شده تصویر نیست.', 'error');
      return;
    }
    /* NO manual size cap: loadAvatarFile auto-fits ANY input (square crop +
       progressive re-encode) under the server's 150 KB data-URL budget */
    setBusy('avatar');
    loadAvatarFile(file)
      .then((url) => setAvatarPreview(url))
      .catch((e) => toast((e as Error).message, 'error'))
      .finally(() => setBusy(null));
  };

  const saveAvatar = async () => {
    setBusy('avatar');
    try {
      await updateMe({ avatar: avatarPreview });
      setAvatarPreview(null);
      toast('تصویر پروفایل ذخیره شد.', 'success');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(null);
    }
  };

  const removeAvatar = async () => {
    setBusy('avatar');
    try {
      await updateMe({ avatar: null });
      setAvatarPreview(null);
      toast('تصویر پروفایل حذف شد.', 'success');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(null);
    }
  };

  const saveName = async (e: FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    if (nameError || usernameError || !profileDirty) return;
    setBusy('name');
    try {
      const uname = username.trim().toLowerCase();
      /* unchanged or cleared → only send when it actually differs */
      const usernamePatch = uname === (user?.username ?? '') ? {} : { username: uname || null };
      await updateMe({ name: name.trim(), ...usernamePatch });
      setEditingProfile(false);
      toast('اطلاعات حساب به‌روزرسانی شد.', 'success');
    } catch (err) {
      setProfileError((err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const changePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPwError(null);
    if (pw.next.length < 8) { setPwError('رمز جدید باید حداقل ۸ کاراکتر باشد.'); return; }
    if (pw.next !== pw.confirm) { setPwError('تکرار رمز با رمز جدید یکسان نیست.'); return; }
    setBusy('password');
    try {
      await updateMe({ currentPassword: pw.current, password: pw.next });
      setPw({ current: '', next: '', confirm: '' });
      toast('رمز عبور تغییر کرد. نشست‌های دیگر باطل شدند.', 'success');
    } catch (err) {
      setPwError((err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const setPref = (key: keyof NotificationPrefs, value: boolean) => {
    void saveSettings({ notifications: { ...settings.notifications, prefs: { ...settings.notifications.prefs, [key]: value } } });
  };
  const setPosition = (position: NotificationPosition) => {
    void saveSettings({ notifications: { ...settings.notifications, position } });
  };

  const prefGroups: { title: string; items: [keyof NotificationPrefs, string][] }[] = [
    {
      title: 'رویدادهای همکاری',
      items: [
        ['collabJoined', 'شخصی وارد سند شد'],
        ['collabEdited', 'شخصی سند را ویرایش کرد'],
        ['collabLeft', 'شخصی از سند خارج شد'],
      ],
    },
    {
      title: 'رویدادهای سند',
      items: [
        ['docMajorChange', 'تغییرات مهم سند'],
        ['docShare', 'اشتراک‌گذاری سند'],
        ['docAccessChange', 'تغییر دسترسی'],
      ],
    },
    {
      title: 'سیستم',
      items: [
        ['systemSave', 'ذخیره موفق'],
        ['systemError', 'خطا'],
        ['systemWarning', 'هشدار'],
        ['systemUpdate', 'به‌روزرسانی مهم'],
      ],
    },
  ];

  const positions: { id: NotificationPosition; label: string }[] = [
    { id: 'top-right', label: 'بالا راست' },
    { id: 'top-left', label: 'بالا چپ' },
    { id: 'bottom-right', label: 'پایین راست' },
    { id: 'bottom-left', label: 'پایین چپ' },
  ];

  const overlays = (
    <>
      <EduBlocksModal open={eduOpen} onClose={() => setEduOpen(false)} />
      <AvatarStudio
        open={avatarStudio}
        seed={user?.name ?? user?.id ?? ''}
        onClose={() => setAvatarStudio(false)}
        onSaved={async (png) => {
          await updateMe({ avatar: png });
          setAvatarPreview(null);
          setAvatarStudio(false);
          toast('آواتار ذخیره شد.', 'success');
        }}
      />
    </>
  );

  const sectionContent = (
    <>
      {tab === 'account' && (
        <>
          <Section
            title="حساب کاربری"
            description="تصویر، نام و اطلاعات تماس حساب خود را مدیریت کنید."
            help="account"
          >
            {/* identity + account facts: one surface, not a stack of boxes */}
            <div className="overflow-hidden rounded-xl bg-white pn-shadow-card dark:bg-surface-1">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-4 px-5 py-5">
                <div className="relative shrink-0">
                  <span
                    className="flex h-[4.5rem] w-[4.5rem] items-center justify-center overflow-hidden rounded-full bg-surface-2 ring-1 ring-line"
                    aria-hidden="true"
                  >
                    {shownAvatar
                      ? <img src={shownAvatar} alt="" className="h-full w-full object-cover" />
                      : <BotAvatar name={user?.name} preset={settings.avatarPreset} className="h-full w-full" />}
                  </span>
                  <button
                    ref={avatarTriggerRef}
                    type="button"
                    onClick={() => setAvatarMenuOpen((open) => !open)}
                    aria-expanded={avatarMenuOpen}
                    aria-label="تغییر تصویر پروفایل"
                    title="تغییر تصویر پروفایل"
                    className="absolute -bottom-0.5 -start-0.5 flex h-9 w-9 items-center justify-center rounded-full bg-white text-ink-700 pn-shadow-card transition hover:text-ink-900 focus-visible:shadow-focus md:h-8 md:w-8 dark:bg-surface-2 dark:text-ink-200 dark:hover:text-white"
                  >
                    {busy === 'avatar' ? <Spinner className="h-3.5 w-3.5" /> : <CameraIcon size={16} aria-hidden="true" />}
                  </button>
                  {avatarMenuOpen && (
                    <div
                      ref={avatarMenuRef}
                      role="group"
                      aria-label="تصویر پروفایل"
                      className="absolute start-0 top-full z-30 mt-2 w-52 rounded-lg bg-white p-1 pn-shadow-popover dark:bg-surface-1"
                    >
                      <MenuItem icon={CameraIcon} onClick={() => { setAvatarMenuOpen(false); fileRef.current?.click(); }}>
                        بارگذاری تصویر…
                      </MenuItem>
                      <MenuItem icon={StarsIcon} onClick={() => { setAvatarMenuOpen(false); setAvatarStudio(true); }}>
                        ساخت آواتار
                      </MenuItem>
                      {shownAvatar && (
                        <MenuItem
                          icon={CloseIcon}
                          onClick={() => {
                            setAvatarMenuOpen(false);
                            if (avatarPreview) setAvatarPreview(null);
                            else void removeAvatar();
                          }}
                        >
                          حذف تصویر
                        </MenuItem>
                      )}
                    </div>
                  )}
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => pickAvatar(e.target.files?.[0])}
                    aria-label="انتخاب تصویر پروفایل"
                  />
                </div>

                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-base font-bold text-ink-900 dark:text-ink-100">{user?.name ?? 'حساب من'}</h3>
                  <p className="mt-0.5 truncate text-[0.8125rem] text-ink-500 dark:text-ink-400">
                    {user?.username ? <bdi dir="ltr">@{user.username}</bdi> : <bdi dir="ltr">{user?.email}</bdi>}
                  </p>
                  <p className="mt-1 text-[0.75rem] text-ink-500 dark:text-ink-400">
                    PNG یا JPG — هر حجمی؛ خودکار به اندازهٔ مجاز فشرده می‌شود.
                  </p>
                </div>
              </div>

              {avatarPreview && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-accent-600/[0.05] px-5 py-3">
                  <span className="text-xs font-medium text-ink-700 dark:text-ink-200">تصویر جدید آمادهٔ ذخیره است.</span>
                  <div className="flex items-center gap-1.5">
                    <Button size="sm" onClick={saveAvatar} disabled={busy === 'avatar'}>
                      {busy === 'avatar' ? <Spinner className="h-3.5 w-3.5" /> : null} ذخیرهٔ تصویر
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setAvatarPreview(null)} disabled={busy === 'avatar'}>
                      انصراف
                    </Button>
                  </div>
                </div>
              )}

              <dl className="grid grid-cols-1 gap-x-8 gap-y-4 border-t border-line px-5 py-4 sm:grid-cols-2">
                <SummaryItem label="ایمیل حساب" note="شناسهٔ ورود؛ از اینجا قابل تغییر نیست." className="sm:col-span-2">
                  <bdi dir="ltr" className="block text-end [overflow-wrap:anywhere]">{user?.email ?? '—'}</bdi>
                </SummaryItem>
                <SummaryItem label="عضویت از">
                  {user?.createdAt ? formatDateOnly(user.createdAt) : '—'}
                </SummaryItem>
                <SummaryItem label="آخرین ورود">
                  {user?.lastLoginAt
                    ? <span title={formatDate(user.lastLoginAt)}>{relativeTime(user.lastLoginAt)}</span>
                    : '—'}
                </SummaryItem>
                {user?.role === 'admin' && <SummaryItem label="نقش حساب">مدیر</SummaryItem>}
              </dl>
            </div>
          </Section>

          <Section
            title="اطلاعات پروفایل"
            description="نام نمایشی و آیدی‌ای که در جزوه‌ها، گروه‌ها و اشتراک‌گذاری‌ها دیده می‌شود."
            action={
              !editingProfile ? (
                <Button variant="secondary" size="sm" onClick={() => setEditingProfile(true)} disabled={busy === 'avatar'} className="gap-1.5">
                  <Pen2Icon size={14} aria-hidden="true" /> ویرایش پروفایل
                </Button>
              ) : undefined
            }
          >
            {editingProfile ? (
              <form onSubmit={saveName} className="overflow-hidden rounded-xl bg-white pn-shadow-card dark:bg-surface-1">
                <div className="grid gap-5 px-5 py-5 sm:grid-cols-2">
                  <div>
                    <Input
                      label="نام نمایشی"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      disabled={busy === 'name'}
                      maxLength={80}
                      required
                      autoFocus
                      aria-invalid={Boolean(nameError)}
                    />
                    {nameError && (
                      <p role="alert" className="mt-1.5 text-xs leading-5 text-red-600 dark:text-red-400">
                        {nameError}
                      </p>
                    )}
                  </div>
                  <div>
                    <Input
                      label="آیدی کاربر"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      disabled={busy === 'name'}
                      maxLength={24}
                      dir="ltr"
                      className="text-start"
                      placeholder="lorem_ipsum"
                      autoComplete="username"
                      aria-invalid={Boolean(usernameError)}
                    />
                    <p className={`mt-1.5 text-[0.6875rem] leading-5 ${usernameError ? 'text-red-600 dark:text-red-400' : 'text-ink-500 dark:text-ink-400'}`}>
                      {usernameError || '۳ تا ۲۴ کاراکتر؛ حروف لاتین، رقم، خط تیره و زیرخط — یکتا در کل برنامه.'}
                    </p>
                  </div>
                </div>
                {profileError && (
                  <p role="alert" className="border-t border-line px-5 py-3 text-xs text-red-600 dark:text-red-400">
                    {profileError}
                  </p>
                )}
                <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-surface-2/40 px-5 py-3">
                  <Button type="button" variant="ghost" onClick={cancelProfileEdit} disabled={busy === 'name'}>
                    انصراف
                  </Button>
                  <Button type="submit" disabled={busy === 'name' || Boolean(nameError) || Boolean(usernameError) || !profileDirty}>
                    {busy === 'name' ? <Spinner /> : null} ذخیرهٔ تغییرات
                  </Button>
                </div>
              </form>
            ) : (
              <>
                <dl className="divide-y divide-line overflow-hidden rounded-xl bg-white pn-shadow-card dark:bg-surface-1">
                  <ProfileRow label="نام نمایشی" value={user?.name ?? '—'} />
                  <ProfileRow
                    label="آیدی کاربر"
                    ltr={Boolean(user?.username)}
                    value={user?.username ? `@${user.username}` : 'تعیین نشده'}
                  />
                </dl>
              </>
            )}
          </Section>

          <Section title="اشتراک">
            <SubscriptionSummary />
          </Section>
        </>
      )}

      {tab === 'security' && (
        <Section
          title="امنیت"
          description="رمز عبور را تغییر دهید یا نشست فعال این حساب را ببندید."
          help="security"
        >
          <form onSubmit={changePassword} className="max-w-sm space-y-3">
            <Input type="password" dir="ltr" label="رمز فعلی" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} autoComplete="current-password" required disabled={busy === 'password'} />
            <Input type="password" dir="ltr" label="رمز جدید (حداقل ۸ کاراکتر)" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} autoComplete="new-password" required disabled={busy === 'password'} />
            <Input type="password" dir="ltr" label="تکرار رمز جدید" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} autoComplete="new-password" required disabled={busy === 'password'} />
            {pwError && <p role="alert" className="text-xs text-red-600 dark:text-red-400">{pwError}</p>}
            <Button type="submit" disabled={busy === 'password' || !pw.current || !pw.next}>
              {busy === 'password' ? <Spinner /> : null} تغییر رمز عبور
            </Button>
          </form>
          <p className="max-w-md text-xs leading-6 text-ink-500 dark:text-ink-400">
            با تغییر رمز، نشست‌های فعال روی دستگاه‌های دیگر باطل می‌شوند؛ این دستگاه باقی می‌ماند. خروج از حساب نیز نشست را سمت سرور باطل می‌کند.
          </p>
          <div className="border-t border-line pt-5">
            <Button variant="secondary" onClick={logout} className="gap-2">
              <LogoutIcon size={16} aria-hidden="true" /> خروج از حساب
            </Button>
          </div>
        </Section>
      )}

      {tab === 'notifications' && (
        <Section
          title="اعلان‌ها"
          help="notifications"
        >
          {/* position — accessible radio group with a mini page preview */}
          <fieldset>
            <legend className="text-sm font-medium text-ink-900 dark:text-ink-100">محل نمایش اعلان‌ها</legend>
            <div className="mt-2 grid max-w-sm grid-cols-1 gap-1 sm:grid-cols-2">
              {positions.map((p) => (
                <label key={p.id} className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm text-gray-700 transition hover:bg-surface-2 dark:text-gray-300">
                  <input
                    type="radio"
                    name="notification-position"
                    value={p.id}
                    checked={settings.notifications.position === p.id}
                    onChange={() => setPosition(p.id)}
                    className="accent-accent-600"
                  />
                  {p.label}
                </label>
              ))}
            </div>
          </fieldset>

          {/* prefs — only kinds the system can really emit; collab prefs
              are stored now and activate when collaboration ships */}
          <div className="space-y-5">
            {prefGroups.map((g) => (
              <div key={g.title}>
                <p className="mb-1.5 text-xs font-medium text-ink-500 dark:text-ink-400">{g.title}</p>
                <div className="max-w-sm divide-y divide-black/5 dark:divide-white/5">
                  {g.items.map(([key, label]) => (
                    <Switch key={key} label={label} checked={settings.notifications.prefs[key]} onChange={(v) => setPref(key, v)} />
                  ))}
                </div>
              </div>
            ))}
          </div>
          <p className="max-w-md text-xs leading-6 text-ink-500 dark:text-ink-400">
            رویدادهای همکاری زمانی فعال می‌شوند که ویرایش مشترک به برنامه اضافه شود؛ انتخاب‌های شما ذخیره می‌شود.
          </p>
        </Section>
      )}

      {tab === 'appearance' && (
        <Section
          title="ظاهر و تجربه"
          description="پوسته، فونت و شکل رابط برنامه؛ برگه‌های جزوه و خروجی چاپ مستقل می‌مانند."
          help="appearance"
        >
          {/* ── palette picker (redesign): the seven appearance palettes,
              in a fixed order, each showing its name + the two colours it
              is defined by (primary + background). Applying is instant and
              persists in the SAME settings doc as every other preference. */}
          <fieldset>
            <legend className="text-sm font-medium text-ink-900 dark:text-ink-100">رنگ پوسته</legend>
            <p className="mt-1 text-xs text-ink-500 dark:text-ink-400">
              رنگ دکمه‌ها، لینک‌ها، آیتم‌های فعال، پس‌زمینه برنامه و برگه A4 —
              خروجی چاپ/PDF همچنان با کاغذ سفید ساخته می‌شود.
            </p>
            <div data-palette-picker className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
              {PALETTES.map((p) => {
                const active = (settings.palette ?? DEFAULT_PALETTE_ID) === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => void saveSettings({ palette: p.id })}
                    aria-pressed={active}
                    data-palette={p.id}
                    title={p.note ? `${p.name} — ${p.note}` : p.name}
                    className={`flex items-center gap-2.5 rounded-xl border px-2.5 py-2 text-start transition focus-visible:shadow-focus ${
                      active
                        ? 'border-accent-600/60 bg-accent-50/70 dark:border-accent-400/40 dark:bg-accent-900/25'
                        : 'border-black/5 bg-white/70 hover:border-black/10 hover:bg-white dark:border-white/10 dark:bg-white/[0.03] dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    {/* the two swatches = the two mandated colours */}
                    <span
                      className="flex h-6 w-8 shrink-0 overflow-hidden rounded-md ring-1 ring-black/10 dark:ring-white/15"
                      aria-hidden="true"
                    >
                      <span className="h-full w-1/2" style={{ background: p.primary }} />
                      <span className="h-full w-1/2" style={{ background: p.background }} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[0.8125rem] font-medium text-ink-900 dark:text-ink-100">
                        {p.name}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* display mode — the light/dark/system axis of the SAME theme
              system (the setting already existed in the settings doc) */}
          <fieldset className="border-t border-black/5 pt-5 dark:border-white/5">
            <legend className="text-sm font-medium text-ink-900 dark:text-ink-100">حالت نمایش</legend>
            <div className="mt-3 inline-flex rounded-lg border border-black/10 bg-white/70 p-1 dark:border-white/10 dark:bg-white/[0.03]">
              {(['light', 'dark', 'system'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => void saveSettings({ theme: m })}
                  aria-pressed={settings.theme === m}
                  className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition focus-visible:shadow-focus ${
                    settings.theme === m
                      ? 'bg-accent-600 text-white shadow-sm'
                      : 'text-ink-600 hover:bg-ink-100 dark:text-ink-300 dark:hover:bg-white/5'
                  }`}
                >
                  {m === 'light' ? 'روشن' : m === 'dark' ? 'تاریک' : 'سیستم'}
                </button>
              ))}
            </div>
          </fieldset>

          {/* ── SITE FONT ─────────────────────────────────────────────
              One control for the typography of the WHOLE application:
              every label, button, nav row and dialog is typeset in the
              chosen family (--pn-ui-font). The A4 document keeps its own
              font, so an existing note never restyles because of this. */}
          <fieldset className="border-t border-black/5 pt-5 dark:border-white/5">
            <legend className="text-sm font-medium text-ink-900 dark:text-ink-100">فونت برنامه</legend>
            <p className="mt-1 text-xs leading-6 text-ink-500 dark:text-ink-400">
              متن رابط کاربری (منوها، دکمه‌ها، فرم‌ها و پنجره‌ها) با این فونت نمایش داده می‌شود.
              فونت متن جزوه‌ها مستقل است و تغییر نمی‌کند.
            </p>
            <div data-font-picker className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {UI_FONTS.map((f) => {
                const active = settings.ui.fontFamily === f.value;
                return (
                  <button
                    key={f.value}
                    type="button"
                    onClick={() => saveUi({ fontFamily: f.value })}
                    aria-pressed={active}
                    data-font={f.value}
                    className={`rounded-xl border px-3 py-2 text-start transition focus-visible:shadow-focus ${
                      active
                        ? 'border-accent-600/60 bg-accent-50/70 dark:border-accent-400/40 dark:bg-accent-900/25'
                        : 'border-black/5 bg-white/70 hover:border-black/10 hover:bg-white dark:border-white/10 dark:bg-white/[0.03] dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <span className="block truncate text-[0.8125rem] font-semibold text-ink-900 dark:text-ink-100" style={{ fontFamily: `'${f.value}'` }}>
                      {f.label}
                    </span>
                    <span className="mt-0.5 block truncate text-[0.65625rem] text-ink-500 dark:text-ink-400" style={{ fontFamily: `'${f.value}'` }}>
                      جزوهٔ من — ۱۲۳۴۵
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* ── SITE SIZE + SURFACES ───────────────────────────────────
              Two knobs for the whole chrome, painted by the SAME
              theme/uiCustomization.ts tokens useTheme applies:
                • font size  → the root font-size (Tailwind rem scale)
                • border     → style of every classic chrome border
                • radius     → the borderRadius scale's base (0–20px)
              The A4 sheet has px geometry + its own font, so a note and
              its print/PDF export are untouched. */}
          <fieldset className="border-t border-black/5 pt-5 dark:border-white/5" data-ui-customizer>
            <legend className="text-sm font-medium text-ink-900 dark:text-ink-100">اندازه فونت برنامه</legend>
            <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <p className="max-w-md text-xs leading-6 text-ink-500 dark:text-ink-400">
                متن منوها، دکمه‌ها، فرم‌ها و پنجره‌ها همگی با این اندازه نمایش داده می‌شوند.
                اندازهٔ قلم داخل برگه‌های جزوه مستقل است و تغییر نمی‌کند.
              </p>
              <output className="shrink-0 text-xs font-semibold text-accent-700 dark:text-accent-300">
                {faDigits(settings.ui.fontSize)} پیکسل
              </output>
            </div>
            <div data-ui-font-size-picker className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {UI_FONT_SIZE_OPTIONS.map((size) => {
                const active = settings.ui.fontSize === size;
                const label = size <= 14 ? 'کوچک' : size === 16 ? 'استاندارد' : size === 18 ? 'بزرگ' : 'خیلی بزرگ';
                return (
                  <button
                    key={size}
                    type="button"
                    onClick={() => saveUi({ fontSize: size })}
                    aria-pressed={active}
                    data-ui-font-size={size}
                    className={`rounded-xl border px-2.5 py-2 text-center transition focus-visible:shadow-focus ${
                      active
                        ? 'border-accent-600/60 bg-accent-50/70 dark:border-accent-400/40 dark:bg-accent-900/25'
                        : 'border-black/5 bg-white/70 hover:border-black/10 hover:bg-white dark:border-white/10 dark:bg-white/[0.03] dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <span
                      className="block truncate font-semibold leading-tight text-ink-900 dark:text-ink-100"
                      style={{ fontSize: `${size}px` }}
                      aria-hidden="true"
                    >
                      جزوهٔ من
                    </span>
                    <span className="mt-1.5 block text-[0.65625rem] text-ink-500 dark:text-ink-400">
                      {label} · {faDigits(size)}
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <fieldset className="border-t border-black/5 pt-5 dark:border-white/5">
            <legend className="text-sm font-medium text-ink-900 dark:text-ink-100">قاب‌ها و گوشه‌ها</legend>
            <p className="mt-1 max-w-md text-xs leading-6 text-ink-500 dark:text-ink-400">
              استایل خط دور کارت‌ها، فیلدها و پنجره‌ها و میزان گردی گوشه‌های رابط کاربری.
              این تنظیم فقط روی خود برنامه اثر دارد؛ قاب برگه‌های جزوه از بخش «قالب صفحه» کنترل می‌شود.
            </p>

            <div data-ui-border-picker className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5" role="group" aria-label="استایل قاب رابط کاربری">
              {UI_BORDER_STYLES.map((s) => {
                const active = settings.ui.borderStyle === s.value;
                return (
                  <button
                    key={s.value}
                    type="button"
                    onClick={() => saveUi({ borderStyle: s.value })}
                    aria-pressed={active}
                    data-ui-border={s.value}
                    title={s.label}
                    className={`rounded-xl border px-2 py-2 transition focus-visible:shadow-focus ${
                      active
                        ? 'border-accent-600/60 bg-accent-50/70 dark:border-accent-400/40 dark:bg-accent-900/25'
                        : 'border-black/5 bg-white/70 hover:border-black/10 hover:bg-white dark:border-white/10 dark:bg-white/[0.03] dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="mx-auto block h-7 w-10 border-current text-ink-500 dark:text-ink-300"
                      style={{
                        borderStyle: s.value,
                        borderWidth: s.value === 'double' ? 4 : 2,
                        borderRadius: `${Math.min(radiusDraft, 10)}px`,
                      }}
                    />
                    <span className="mt-1.5 block text-[0.6875rem] font-medium text-ink-700 dark:text-ink-300">
                      {s.label}
                    </span>
                  </button>
                );
              })}
            </div>

            <div data-ui-radius-picker className="mt-5 max-w-md">
              <div className="flex items-center justify-between gap-3">
                <label htmlFor="ui-radius" className="text-sm text-gray-700 dark:text-gray-300">
                  گردی گوشه‌ها
                </label>
                <output htmlFor="ui-radius" className="text-xs font-semibold text-accent-700 dark:text-accent-300">
                  {faDigits(radiusDraft)} پیکسل
                </output>
              </div>
              <input
                id="ui-radius"
                type="range"
                dir="rtl"
                min={UI_RADIUS_MIN}
                max={UI_RADIUS_MAX}
                step={1}
                value={radiusDraft}
                onChange={(e) => previewUiRadius(Number(e.currentTarget.value))}
                onPointerUp={(e) => commitUiRadius(Number(e.currentTarget.value))}
                onKeyUp={(e) => commitUiRadius(Number(e.currentTarget.value))}
                onBlur={(e) => commitUiRadius(Number(e.currentTarget.value))}
                className="mt-2 w-full cursor-pointer accent-accent-600"
                aria-valuetext={`${faDigits(radiusDraft)} پیکسل`}
              />
              <div className="mt-2 flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className="h-10 w-16 shrink-0 border border-black/15 bg-white shadow-sm dark:border-white/20 dark:bg-surface-2"
                  style={{ borderRadius: `${radiusDraft}px` }}
                />
                <span className="text-[0.6875rem] leading-5 text-ink-500 dark:text-ink-400">
                  پیش‌نمایش گردی گوشه‌ها — صفر یعنی گوشهٔ تیز.
                </span>
              </div>
            </div>

            <div className="mt-4 flex justify-end">
              <Button variant="ghost" onClick={resetUi} className="gap-1.5 text-xs">
                <RestartIcon size={14} aria-hidden="true" /> بازگردانی ظاهر پیش‌فرض
              </Button>
            </div>
          </fieldset>

          {/* fallback avatar — pick one of the bot profiles; only applies
              while no custom picture is uploaded */}
          <fieldset>
            <legend className="text-sm font-medium text-ink-900 dark:text-ink-100">آواتار پیش‌فرض</legend>
            <p className="mt-1 text-xs text-ink-500 dark:text-ink-400">
              تا وقتی تصویر پروفایل نداشته باشید، این آواتار نمایش داده می‌شود. می‌توانید یکی از
              پیش‌فرض‌ها را انتخاب کنید یا آواتار خودتان را در استودیو بسازید.
            </p>
            <div className="mt-3">
              <Button variant="secondary" size="sm" onClick={() => setAvatarStudio(true)}>
                <StarsIcon className="h-4 w-4" aria-hidden="true" />
                ساخت آواتار سفارشی
              </Button>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2.5">
              {BOT_PROFILES.map((p) => {
                const active = settings.avatarPreset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => void saveSettings({ avatarPreset: p.id })}
                    aria-pressed={active}
                    title={p.label}
                    className={`flex h-12 w-12 items-center justify-center rounded-full transition focus-visible:shadow-focus ${
                      active ? 'ring-2 ring-accent-600 ring-offset-2 ring-offset-white dark:ring-offset-surface-1' : 'hover:scale-105'
                    }`}
                  >
                    {/* the auto chip previews the name-hash pick that
                        «پیش‌فرض» actually resolves to */}
                    <BotAvatar
                      name={user?.name}
                      preset={p.id === 'auto' ? 'auto' : p.id}
                      className="h-full w-full"
                    />
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="max-w-sm space-y-3 border-t border-black/5 pt-5 dark:border-white/5">
            <Input
              label="اندازه قلم ویرایشگر"
              type="number"
              min={12}
              max={28}
              value={settings.editor.fontSize}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (v >= 12 && v <= 28) void saveSettings({ editor: { ...settings.editor, fontSize: v } });
              }}
            />
            <Input
              label="فاصله خطوط"
              type="number"
              step="0.1"
              min={1.2}
              max={3}
              value={settings.editor.lineHeight}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (v >= 1.2 && v <= 3) void saveSettings({ editor: { ...settings.editor, lineHeight: v } });
              }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-black/5 pt-4 dark:border-white/5">
            <div>
              <h3 className="text-sm font-medium text-ink-900 dark:text-ink-100">کادرهای آموزشی</h3>
              <p className="mt-1 text-sm text-ink-500 dark:text-ink-400">
                استایل، رنگ و گوشه‌های کادرها — در ویرایشگر، چاپ و PDF اعمال می‌شود.
              </p>
            </div>
            <Button variant="secondary" onClick={() => setEduOpen(true)}>شخصی‌سازی…</Button>
          </div>
        </Section>
      )}

      {tab === 'ai' && (
        <Section
          title="هوش مصنوعی"
          description="کلید شخصی و مدل پیش‌فرض؛ این تنظیم فقط روی حساب شما اثر دارد."
        >
          <AISettingsPanel />
        </Section>
      )}

      {tab === 'privacy' && (
        <Section
          title="حریم خصوصی و داده"
          help="privacy"
        >
          <div className="max-w-md space-y-2.5 text-sm leading-7 text-gray-700 dark:text-gray-300">
            <p>هر جزوه متعلق به حسابی است که آن را ساخته است. دسترسی در سرور و در هر درخواست بررسی می‌شود؛ شناسه جزوه به‌تنهایی برای دیدن یا تغییر آن کافی نیست.</p>
            <p>جزوه‌های سطل زباله تا خالی‌کردن آن قابل بازیابی‌اند.</p>
            <p>می‌توانید هر جزوه را به PDF یا Word ببرید؛ خروجی روی دستگاه خودتان ساخته می‌شود.</p>
            <p>رمز عبور شما به‌صورت رمزنگاری‌شده ذخیره می‌شود و هرگز در پاسخ‌ها یا گزارش‌ها ظاهر نمی‌شود.</p>
          </div>
        </Section>
      )}

      {tab === 'guide' && <GuideExperience articleId={params.get('topic') ?? undefined} />}
    </>
  );

  if (isMobile) {
    if (!hasTab) {
      return (
        <>
          <MobileSettingsMenu user={user} avatarPreset={settings.avatarPreset} onOpen={selectTab} />
          {overlays}
        </>
      );
    }
    return (
      <div className="mx-auto max-w-2xl px-3 pb-24">
        <MobileSectionBar tab={tab} onBack={backToSettingsList} onSelect={selectTab} />
        <div className="space-y-8 pt-4">{sectionContent}</div>
        {overlays}
      </div>
    );
  }

  return (
    <div className={`mx-auto ${tab === 'guide' ? 'max-w-6xl' : 'max-w-5xl'} px-4 pb-14 pt-6 sm:px-6`}>
      <header className="mb-7">
        <h1 className="text-[1.375rem] font-extrabold tracking-tight text-ink-900 dark:text-ink-100">تنظیمات</h1>
        <p className="mt-1 max-w-prose text-[0.8125rem] leading-6 text-ink-500 dark:text-ink-400">
          حساب، امنیت و تجربهٔ استفاده از سمپا نوت را از اینجا مدیریت کنید.
        </p>
      </header>

      <div className="grid gap-8 md:grid-cols-[13rem_minmax(0,1fr)] lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-10">
        <nav aria-label="بخش‌های تنظیمات" className="hidden md:block">
          <div className="sticky top-6 space-y-5">
            {NAV_GROUPS.map((group) => (
              <div key={group.title}>
                <p className="mb-1.5 px-3 text-xs font-semibold text-ink-500 dark:text-ink-400">{group.title}</p>
                <ul className="space-y-0.5">
                  {group.items.map((id) => {
                    const item = tabDef(id);
                    const Icon = item.icon;
                    const active = tab === id;
                    return (
                      <li key={id}>
                        <button
                          type="button"
                          onClick={() => selectTab(id)}
                          aria-current={active ? 'page' : undefined}
                          className={`relative flex min-h-10 w-full items-center gap-2.5 rounded-lg px-3 text-start text-[0.8125rem] transition focus-visible:shadow-focus ${
                            active
                              ? 'bg-accent-600/[0.08] font-semibold text-ink-900 dark:text-white'
                              : 'font-medium text-ink-600 hover:bg-surface-2 hover:text-ink-900 dark:text-ink-400 dark:hover:bg-surface-3 dark:hover:text-ink-200'
                          }`}
                        >
                          <Icon
                            size={16}
                            strokeWidth={active ? 2 : 1.75}
                            aria-hidden="true"
                            className={active ? 'shrink-0 text-accent-700 dark:text-accent-300' : 'shrink-0 text-ink-400 dark:text-ink-500'}
                          />
                          <span className="truncate">{item.label}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </nav>

        <div className="min-w-0 space-y-9" dir="rtl">
          {sectionContent}
        </div>
      </div>

      {overlays}
    </div>
  );
}
