import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { CloseIcon, CrownBoldIcon, CrownIcon, DocumentTextBoldIcon, DocumentTextIcon, FileStackIcon, FolderOpenBoldIcon, FolderOpenIcon, HamburgerMenuIcon, LogoutIcon, PanelRightCloseIcon, PanelRightOpenIcon, PenBoldIcon, PenIcon, SettingsBoldIcon, SettingsIcon, ShieldCheckBoldIcon, ShieldCheckIcon, ShopBoldIcon, ShopIcon, StarsBoldIcon, StarsIcon, TrashBinMinimalisticBoldIcon, TrashBinMinimalisticIcon, UsersGroupRoundedBoldIcon, UsersGroupRoundedIcon, WidgetBoldIcon, WidgetIcon } from '@/components/icons';
import type { IconComponent } from '@/components/icons';

import { useApp } from '@/store/AppProvider';
import { SampaAppMark, SampaWordmark } from '@/components/brand/BrandLogo';
import { EmailVerifyNotice } from '@/components/auth/EmailVerifyNotice';

/* ── navigation model ──────────────────────────────────────────────────
   Destinations are unchanged (same routes, same permission rules); this
   only describes HOW they are grouped and drawn. */
type NavItem = {
  to: string;
  label: string;
  icon: IconComponent;
  /* admin-only destination — filtered out for everyone else below (the
     route itself is server-gated; this just keeps the rail honest) */
  admin?: boolean;
  /* per-item active rule for nested routes (e.g. /editor/:id keeps
     «جزوه‌نویسی» lit, /groups/:id keeps «گروه‌های من» lit) */
  match?: (pathname: string) => boolean;
};

type NavGroup = { id: string; label: string; items: NavItem[] };

const startsWithSection = (section: string) => (pathname: string) =>
  pathname === section || pathname.startsWith(`${section}/`);

const NAV_GROUPS: NavGroup[] = [
  {
    id: 'study',
    label: 'فضای مطالعه',
    items: [
      { to: '/', label: 'داشبورد', icon: WidgetIcon },
      { to: '/notes', label: 'جزوه‌های من', icon: DocumentTextIcon },
      /* the editor owns /editor/new AND every /editor/:id document */
      { to: '/editor/new', label: 'جزوه‌نویسی', icon: PenIcon, match: startsWithSection('/editor') },
      { to: '/ai-notes', label: 'جزوه با هوش مصنوعی', icon: StarsIcon },
      { to: '/subjects', label: 'موضوعات', icon: FolderOpenIcon },
    ],
  },
  {
    id: 'social',
    label: 'اجتماعی',
    items: [
      { to: '/groups', label: 'گروه‌های من', icon: UsersGroupRoundedIcon, match: startsWithSection('/groups') },
      { to: '/subscription', label: 'اشتراک و کوپن', icon: CrownIcon },
    ],
  },
  {
    id: 'services',
    label: 'سرویس‌ها و مدیریت',
    items: [
      { to: '/store', label: 'فروشگاه', icon: ShopIcon, match: startsWithSection('/store') },
      { to: '/templates', label: 'قالب‌های آماده', icon: FileStackIcon },
      { to: '/admin', label: 'پنل مدیریت', icon: ShieldCheckIcon, admin: true },
    ],
  },
];

/* lower utility area: settings is a normal destination, the trash is a
   secondary content-management tool, logout is an action — not a page */
const UTILITY_NAV: NavItem[] = [
  { to: '/settings', label: 'تنظیمات', icon: SettingsIcon },
  { to: '/trash', label: 'سطل زباله', icon: TrashBinMinimalisticIcon },
];

/* Phone bottom bar: the five destinations a note app is actually used for.
   «نوشتن» is the raised center action; everything else stays in the drawer. */
const MOBILE_TABS = [
  { to: '/', label: 'داشبورد', icon: WidgetIcon, end: true },
  { to: '/notes', label: 'جزوه‌ها', icon: DocumentTextIcon },
  { to: '/editor/new', label: 'نوشتن', icon: PenIcon, primary: true },
  { to: '/ai-notes', label: 'هوش مصنوعی', icon: StarsIcon },
] as const;

/* Tablets start with the icon rail. Phones use the drawer and tab bar. */
const RAIL_BP = 1200;
const MOBILE_BP = 768;

/* The selected destination is always the solid Bold cut, while every other
   row follows the shell weight (Bold Duotone on light, Bold on dark). Keyed by
   route so the nav model above stays a plain data table. */
const ACTIVE_ICON: Record<string, IconComponent> = {
  '/': WidgetBoldIcon,
  '/notes': DocumentTextBoldIcon,
  '/editor/new': PenBoldIcon,
  '/ai-notes': StarsBoldIcon,
  '/subjects': FolderOpenBoldIcon,
  '/groups': UsersGroupRoundedBoldIcon,
  '/subscription': CrownBoldIcon,
  '/store': ShopBoldIcon,
  '/admin': ShieldCheckBoldIcon,
  '/settings': SettingsBoldIcon,
  '/trash': TrashBinMinimalisticBoldIcon,
};

const ICON_CLS = 'h-5 w-5 shrink-0 transition-colors duration-150 motion-reduce:transition-none';

/**
 * A single nav row, shared by the groups and the utility area so height,
 * icon weight, active styling and the collapsed tooltip stay identical.
 *
 * The collapsed tooltip is `position: fixed` on purpose: the nav scrolls, and
 * a tooltip anchored inside a scroll container would be clipped by it.
 */
function NavRow({
  item, active, collapsed, roomy, tone = 'primary', onNavigate,
}: {
  item: NavItem;
  active: boolean;
  collapsed: boolean;
  roomy: boolean;
  tone?: 'primary' | 'utility';
  onNavigate: () => void;
}) {
  const Icon = (active && ACTIVE_ICON[item.to]) || item.icon;
  const utility = tone === 'utility';
  const linkRef = useRef<HTMLAnchorElement>(null);
  const [tip, setTip] = useState<{ top: number; right: number } | null>(null);

  const showTip = () => {
    const node = linkRef.current;
    if (!collapsed || !node) return;
    const rect = node.getBoundingClientRect();
    setTip({ top: rect.top + rect.height / 2, right: window.innerWidth - rect.left + 8 });
  };

  return (
    <Link
      ref={linkRef}
      to={item.to}
      onClick={onNavigate}
      onMouseEnter={showTip}
      onFocus={showTip}
      onMouseLeave={() => setTip(null)}
      onBlur={() => setTip(null)}
      aria-current={active ? 'page' : undefined}
      aria-label={collapsed ? item.label : undefined}
      className={[
        'group relative flex items-center gap-3 rounded-md outline-none',
        'transition-[background-color,color] duration-150 ease-out motion-reduce:transition-none',
        /* دسکتاپ: ارتفاع ردیف با ارتفاع پنجره نفس می‌کشد تا ناوبری هرگز
           اسکرول نخورد (pn-nav-row)؛ موبایل: ارتفاع لمسی ثابت */
        roomy ? 'h-11' : 'pn-nav-row',
        collapsed ? 'justify-center px-0' : 'px-2.5',
        active
          ? utility
            ? 'bg-accent-600/[0.07] font-medium text-accent-700 dark:bg-accent-500/[0.14] dark:text-accent-200'
            : 'bg-accent-600/[0.09] font-semibold text-accent-700 dark:bg-accent-500/[0.16] dark:text-accent-100'
          : utility
            ? 'font-medium text-ink-500 hover:bg-surface-2 hover:text-ink-800 dark:text-ink-400 dark:hover:bg-surface-3/60 dark:hover:text-ink-200'
            : 'font-medium text-ink-600 hover:bg-surface-2 hover:text-ink-900 dark:text-ink-400 dark:hover:bg-surface-3/60 dark:hover:text-white',
      ].join(' ')}
    >
      <Icon
        aria-hidden="true"
        strokeWidth={active ? 2.1 : 1.7}
        className={[
          ICON_CLS,
          active
            ? 'text-accent-600 dark:text-accent-300'
            : 'text-ink-400 group-hover:text-ink-700 dark:text-ink-500 dark:group-hover:text-ink-200',
        ].join(' ')}
      />
      {!collapsed && <span className="min-w-0 grow truncate text-[0.8125rem]">{item.label}</span>}

      {collapsed && tip && (
        <span
          role="tooltip"
          className="pointer-events-none fixed z-[60] -translate-y-1/2 whitespace-nowrap rounded-md bg-ink-900 px-2 py-1 text-[0.6875rem] font-medium text-white shadow-popover motion-safe:animate-[pn-fade-in_0.12s_ease-out] dark:bg-ink-100 dark:text-ink-900"
          style={{ top: tip.top, right: tip.right }}
        >
          {item.label}
        </span>
      )}
    </Link>
  );
}

export function AppLayout({ children }: { children: React.ReactNode }) {
  const { logout, online, tags, user } = useApp();
  const isAdmin = user?.role === 'admin';
  const navigate = useNavigate();
  const location = useLocation();
  /* Responsive rail — below 1200px (: portrait tablets, small laptops) the
     nav starts as an icon rail so the content keeps its width. Manual toggle
     still wins; only the route change / crossing the breakpoint re-applies
     the automatic rule. PHONES (<768px) skip the rail entirely: a fixed top
     bar plus a bottom tab bar, with the long tail of destinations in an
     off-canvas drawer, so content keeps the FULL viewport width. */
  const [collapsedRail, setCollapsed] = useState(
    () => typeof window === 'undefined' || window.innerWidth < RAIL_BP,
  );
  /* true once the user pressed the collapse/expand button — an explicit
     choice that survives resizes until the route changes. */
  const manualCollapsed = useRef(false);
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < MOBILE_BP,
  );
  const [drawerOpen, setDrawerOpen] = useState(false);

  /* entering the editor (جزوه‌نویسی) auto-collapses the rail: the A4 sheet
     needs every pixel of horizontal room. Leaving the editor restores the
     expanded rail automatically (still respecting the responsive default on
     narrow viewports). A route change also closes the drawer — navigation
     must never leave it covering the new page. */
  const onEditorRoute = location.pathname.startsWith('/editor');
  const moreActive = drawerOpen || !['/', '/notes', '/ai-notes'].some((path) =>
    path === '/' ? location.pathname === '/' : location.pathname === path || location.pathname.startsWith(`${path}/`),
  );

  /* Site-feel settings (font size / border style / corner radius) are for
     the app chrome, NEVER the note-writing experience. A root class lets
     index.css pin the editor route to the shipped 16px/solid/8px values,
     including portalled menus; layout effect = before the first paint. */
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('pn-editor-route', onEditorRoute);
    return () => root.classList.remove('pn-editor-route');
  }, [onEditorRoute]);

  useEffect(() => {
    manualCollapsed.current = false;
    setCollapsed(onEditorRoute || window.innerWidth < RAIL_BP);
    setDrawerOpen(false);
  }, [onEditorRoute]);

  /* tablet/laptop rotation or window resize: snap to the icon rail the moment
     the window goes under 1200px, expand it again when it grows back — unless
     the user collapsed it by hand (their override sticks). Leaving the phone
     breakpoint also closes the drawer. */
  useEffect(() => {
    const onResize = () => {
      const mobile = window.innerWidth < MOBILE_BP;
      setIsMobile(mobile);
      if (!mobile) {
        setDrawerOpen(false);
        if (!manualCollapsed.current) setCollapsed(window.innerWidth < RAIL_BP || window.location.pathname.startsWith('/editor'));
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const drawer = useRef<HTMLElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const tabs = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (!drawerOpen || !isMobile || onEditorRoute) return;
    const background = [content.current, tabs.current];
    const trigger = tabs.current?.querySelector('button');
    drawer.current?.querySelector('button')?.focus();
    background.forEach((element) => element?.setAttribute('inert', ''));
    return () => {
      background.forEach((element) => element?.removeAttribute('inert'));
      trigger?.focus({ preventScroll: true });
    };
  }, [drawerOpen, isMobile, onEditorRoute]);

  /* Escape closes the drawer — the same affordance the desktop toggle has */
  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  /* inside the drawer the nav is always expanded; on desktop/tablet the
     familiar rail (full / icon rail) applies unchanged */
  const collapsed = isMobile ? false : collapsedRail;
  const closeDrawer = () => setDrawerOpen(false);

  const isItemActive = (item: NavItem) => {
    if (item.match) return item.match(location.pathname);
    if (item.to === '/') return location.pathname === '/';
    return location.pathname === item.to || location.pathname.startsWith(`${item.to}/`);
  };

  const navGroups = NAV_GROUPS
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => !item.admin || isAdmin),
    }))
    .filter((group) => group.items.length > 0);

  const toggleRail = () => {
    if (isMobile) {
      closeDrawer();
      return;
    }
    manualCollapsed.current = true;
    setCollapsed((c) => !c);
  };

  return (
    <div
      className="pn-app-bg flex max-md:flex-col h-screen supports-[height:100dvh]:h-dvh overflow-hidden text-ink-900 dark:text-ink-200"
      dir="rtl"
    >
      {/* ── phone backdrop for the drawer (omitted on /editor which has its own shell) ── */}
      {!onEditorRoute && isMobile && drawerOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[2px] motion-safe:animate-[pn-fade-in_0.15s_ease-out]"
          aria-hidden="true"
          onClick={closeDrawer}
        />
      )}

      {/* Sidebar — off-canvas drawer on phones, inline rail everywhere else (omitted on /editor) */}
      {!onEditorRoute && (
      <aside
        ref={drawer}
        className={`pn-glass-panel flex shrink-0 flex-col border-l-[0.5px] border-line ${
          isMobile
            ? `fixed inset-y-0 right-0 z-50 w-72 shadow-2xl transition-transform duration-200 ease-out motion-reduce:transition-none ${
                drawerOpen ? 'translate-x-0' : 'invisible translate-x-full'
              }`
            : `transition-[width] duration-200 ease-out motion-reduce:transition-none ${collapsed ? 'w-[60px]' : 'w-60'}`
        }`}
        aria-hidden={isMobile && !drawerOpen ? true : undefined}
        style={isMobile ? {
          paddingTop: 'env(safe-area-inset-top)',
          paddingBottom: 'env(safe-area-inset-bottom)',
        } : undefined}
      >
        {/* ── brand header: mark + product name + subtitle, with the
               collapse control kept quiet so it never competes with them ── */}
        <div
          className={`flex shrink-0 border-b-[0.5px] border-line ${
            collapsed ? 'flex-col items-center gap-1.5 px-1 pb-2.5 pt-3' : 'items-center gap-2 px-4 pb-3 pt-3'
          }`}
        >
          {/* the whole lockup (mark + name + subtitle) moves as ONE block so the
              subtitle always sits under the title, never under the mark */}
          <div className={`flex min-w-0 ${collapsed ? 'justify-center' : 'flex-1 flex-col items-start gap-1.5'}`}>
            <h1 className="sr-only">سمپا نوت</h1>
            {collapsed ? <SampaAppMark size={28} /> : <SampaWordmark height={14} />}
            {!collapsed && (
              <p className="max-w-full truncate text-[0.6875rem] text-ink-500 dark:text-ink-400">
                دفترچه جزوه فارسی
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={toggleRail}
            title={isMobile ? 'بستن منو' : collapsed ? 'باز کردن منو' : 'جمع کردن منو'}
            aria-label={isMobile ? 'بستن منو' : collapsed ? 'باز کردن منو' : 'جمع کردن منو'}
            aria-expanded={isMobile ? drawerOpen : !collapsed}
            aria-controls="pn-sidebar-nav"
            className={`flex shrink-0 items-center justify-center rounded-md text-ink-400 outline-none transition-colors duration-150 hover:bg-surface-3 hover:text-ink-900 motion-reduce:transition-none dark:text-ink-500 dark:hover:text-white ${
              isMobile ? 'h-10 w-10' : 'h-7 w-7'
            } ${collapsed ? '' : 'ms-auto'}`}
          >
            {isMobile ? (
              <CloseIcon className="h-4 w-4" aria-hidden="true" />
            ) : collapsed ? (
              <PanelRightOpenIcon className="h-4 w-4" aria-hidden="true" />
            ) : (
              <PanelRightCloseIcon className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* ── destinations, grouped ── */}
        <nav
          id="pn-sidebar-nav"
          aria-label="ناوبری اصلی"
          className="pn-nav-rail flex min-h-0 grow flex-col px-2 pb-1.5"
        >
          {navGroups.map((group, index) => (
            <div key={group.id} className={index === 0 ? 'pt-2' : 'mt-4'}>
              {/* collapsed rail: a hairline keeps the groups legible without
                  spending width on labels */}
              {collapsed && index > 0 && <div className="mx-2.5 my-2 h-[0.5px] bg-line" aria-hidden="true" />}
              {!collapsed && (
                <p className="pn-nav-label px-2.5 text-[0.625rem] font-medium tracking-tight text-ink-400 dark:text-ink-500">
                  {group.label}
                </p>
              )}
              <div className="space-y-1">
                {group.items.map((item) => (
                  <NavRow
                    key={item.to}
                    item={item}
                    active={isItemActive(item)}
                    collapsed={collapsed}
                    roomy={isMobile}
                    onNavigate={closeDrawer}
                  />
                ))}
              </div>
            </div>
          ))}
        </nav>

        {/* ── utility area: settings + trash, then the logout ACTION, kept
               apart from navigation with a restrained danger tint ── */}
        <div className="shrink-0 border-t border-line px-2 pb-2.5 pt-1.5">
          <div className="space-y-1">
            {UTILITY_NAV.map((item) => (
              <NavRow
                key={item.to}
                item={item}
                active={isItemActive(item)}
                collapsed={collapsed}
                roomy={isMobile}
                tone="utility"
                onNavigate={closeDrawer}
              />
            ))}
          </div>

          <div className="mx-1 my-2 h-[0.5px] bg-line" aria-hidden="true" />

          <button
            type="button"
            onClick={() => { logout(); navigate('/login'); }}
            aria-label="خروج از حساب"
            className={`group flex w-full items-center gap-2.5 rounded-md text-[0.8125rem] font-medium text-red-600/90 outline-none transition-[background-color,color] duration-150 hover:bg-red-600/[0.07] hover:text-red-700 motion-reduce:transition-none dark:text-red-300/90 dark:hover:bg-red-400/10 dark:hover:text-red-200 ${
              isMobile ? 'h-11' : 'pn-nav-row'
            } ${collapsed ? 'justify-center px-0' : 'px-2.5'}`}
          >
            <LogoutIcon
              aria-hidden="true"
              strokeWidth={1.7}
              className="h-[1.125rem] w-[1.125rem] shrink-0"
            />
            {!collapsed && <span className="truncate">خروج از حساب</span>}
          </button>
        </div>
      </aside>
      )}

      {/* Main column — the global search header was removed (dead weight);
          search remains available from the editor toolbar (Ctrl+F) and the
          dedicated search page. */}
      <div ref={content} className="flex min-h-0 min-w-0 flex-1 flex-col">
        {/* phone-only top bar: brand only. The drawer lives behind the
            bottom «بیشتر» tab, so the top hamburger was a duplicate. The
            editor owns its own top edge and hides this bar entirely. */}
        {isMobile && !onEditorRoute && (
          <header
            className="pn-phone-brand flex shrink-0 items-center gap-2 border-b-[0.5px] border-line bg-white/70 px-4 backdrop-blur dark:bg-surface-1/70"
            style={{ paddingTop: 'env(safe-area-inset-top)' }}
          >
            <NavLink to="/" onClick={closeDrawer} className="flex min-h-11 min-w-0 items-center gap-2">
              <SampaWordmark height={13} className="shrink-0" />
              <h1 className="sr-only">سمپا نوت</h1>
            </NavLink>
          </header>
        )}
        {/* unverified-email strip: renders nothing unless the account is
            actually unverified (i.e. verification is on and pending) */}
        <EmailVerifyNotice />
        <main className={`min-h-0 flex-1 overflow-y-auto ${isMobile && !onEditorRoute ? 'pn-main-mobile-tabs' : ''}`} style={{ animation: 'pn-fade-in 0.15s ease-out' }}>
          {children}
        </main>
      </div>

      {/* Phone bottom navigation — top-level destinations only; the drawer
          keeps the long tail (trash, store, settings, admin, logout). */}
      {isMobile && !onEditorRoute && (
        <nav ref={tabs} className="pn-mobile-tabs" aria-label="ناوبری اصلی">
          {MOBILE_TABS.map((item) => {
            const Icon = item.icon;
            if ('primary' in item && item.primary) {
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) => `pn-mobile-tab pn-mobile-tab--primary${isActive ? ' is-active' : ''}`}
                >
                  <span className="pn-mobile-tab-icon"><Icon className="h-5 w-5" aria-hidden="true" /></span>
                  <span>{item.label}</span>
                </NavLink>
              );
            }
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={'end' in item ? item.end : false}
                className={({ isActive }) => `pn-mobile-tab${isActive ? ' is-active' : ''}`}
              >
                <span className="pn-mobile-tab-icon"><Icon className="h-5 w-5" aria-hidden="true" /></span>
                <span>{item.label}</span>
              </NavLink>
            );
          })}
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="منوی بیشتر"
            aria-expanded={drawerOpen}
            className={`pn-mobile-tab${moreActive ? ' is-active' : ''}`}
          >
            <span className="pn-mobile-tab-icon"><HamburgerMenuIcon className="h-5 w-5" aria-hidden="true" /></span>
            <span>بیشتر</span>
          </button>
        </nav>
      )}
    </div>
  );
}
