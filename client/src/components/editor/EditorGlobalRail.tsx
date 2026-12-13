import { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { AltArrowRightIcon, CrownIcon, DocumentTextIcon, FolderOpenIcon, PenIcon, QuestionCircleIcon, SettingsIcon, ShopIcon, StarsIcon, UsersGroupRoundedIcon, WidgetIcon } from '@/components/icons';
import type { IconComponent } from '@/components/icons';

interface RailItem {
  to: string;
  label: string;
  icon: IconComponent;
  matchPrefix?: string;
}

const RAIL_ITEMS: RailItem[] = [
  { to: '/editor/new', label: 'جزوه‌نویسی', icon: PenIcon, matchPrefix: '/editor' },
  { to: '/ai-notes', label: 'جزوه با هوش مصنوعی', icon: StarsIcon },
  { to: '/notes', label: 'جزوه‌های من', icon: DocumentTextIcon },
  { to: '/subjects', label: 'موضوعات', icon: FolderOpenIcon },
  { to: '/groups', label: 'گروه‌های من', icon: UsersGroupRoundedIcon, matchPrefix: '/groups' },
  { to: '/templates', label: 'فروشگاه قالب', icon: ShopIcon },
  { to: '/subscription', label: 'اشتراک و کوپن', icon: CrownIcon },
  { to: '/', label: 'داشبورد', icon: WidgetIcon },
  { to: '/settings', label: 'تنظیمات', icon: SettingsIcon },
  { to: '/help', label: 'راهنما', icon: QuestionCircleIcon },
];

export function EditorGlobalRail() {
  const location = useLocation();
  const navigate = useNavigate();
  const [tip, setTip] = useState<{ label: string; top: number; right: number } | null>(null);

  const showTip = (el: HTMLElement, label: string) => {
    const r = el.getBoundingClientRect();
    setTip({
      label,
      top: r.top + r.height / 2,
      right: window.innerWidth - r.left + 8,
    });
  };

  return (
    <nav
      aria-label="ناوبری سریع برنامه"
      className="pn-editor-global-rail hidden w-[44px] shrink-0 flex-col items-center justify-between border-l border-ink-200/70 bg-surface-1/90 py-2.5 md:flex dark:border-ink-800/80"
    >
      <div className="flex flex-col items-center gap-1">
        {RAIL_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = item.matchPrefix
            ? location.pathname.startsWith(item.matchPrefix)
            : item.to === '/'
              ? location.pathname === '/'
              : location.pathname === item.to || location.pathname.startsWith(`${item.to}/`);

          return (
            <NavLink
              key={item.to}
              to={item.to}
              aria-label={item.label}
              aria-current={active ? 'page' : undefined}
              onMouseEnter={(e) => showTip(e.currentTarget, item.label)}
              onMouseLeave={() => setTip(null)}
              onFocus={(e) => showTip(e.currentTarget, item.label)}
              onBlur={() => setTip(null)}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition-[background-color,color,transform] duration-150 [transition-timing-function:var(--pn-ease-out)] active:scale-[0.95] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500/45 ${
                active
                  ? 'bg-accent-600/12 text-accent-700 dark:bg-accent-500/20 dark:text-accent-200'
                  : 'text-ink-400 hover:bg-surface-2 hover:text-ink-900 dark:text-ink-500 dark:hover:bg-surface-3 dark:hover:text-ink-100'
              }`}
            >
              <Icon className="h-[17px] w-[17px]" strokeWidth={active ? 2 : 1.7} aria-hidden="true" />
            </NavLink>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => navigate('/notes')}
        aria-label="خروج به فهرست جزوه‌ها"
        onMouseEnter={(e) => showTip(e.currentTarget, 'خروج به فهرست جزوه‌ها')}
        onMouseLeave={() => setTip(null)}
        onFocus={(e) => showTip(e.currentTarget, 'خروج به فهرست جزوه‌ها')}
        onBlur={() => setTip(null)}
        className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-400 transition-[background-color,color,transform] duration-150 hover:bg-surface-2 hover:text-ink-900 active:scale-[0.95] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500/45 dark:text-ink-500 dark:hover:bg-surface-3 dark:hover:text-ink-100"
      >
        <AltArrowRightIcon className="h-4 w-4" aria-hidden="true" />
      </button>

      {tip && (
        <span
          role="tooltip"
          className="pointer-events-none fixed z-[80] -translate-y-1/2 whitespace-nowrap rounded-md bg-ink-900 px-2.5 py-1 text-[0.6875rem] font-medium text-white shadow-popover dark:bg-ink-100 dark:text-ink-900"
          style={{ top: tip.top, right: tip.right }}
        >
          {tip.label}
        </span>
      )}
    </nav>
  );
}
