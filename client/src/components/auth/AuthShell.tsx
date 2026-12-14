import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  ArrowLeftIcon,
  BoltIcon,
  CloudIcon,
  NotesIcon,
  type IconComponent,
} from '@/components/icons';
import { SampaWordmark } from '@/components/brand/BrandLogo';
import './phoneAuth.css';

/**
 * Shared chrome for the auth pages (ورود / ثبت‌نام / بازیابی رمز).
 *
 * One white card (24px radius) split in two: the form sits on the RIGHT — the
 * side an RTL reader starts from — and the «نوتی» panel sits on the LEFT.
 * On tablets the mascot hangs over the card. Phones use PhoneAuthShell.
 *
 * The tablet/desktop page is one viewport tall. When a very
 * short screen cannot hold the card, the form pane scrolls inside the card
 * instead of the document — the header and the card never move.
 *
 * Radii follow the signup spec, not the old 2px editorial system:
 * card 24 · chips 20 · inputs / buttons / icon boxes 12 · pills 999.
 *
 * The page is set in Sahel and keeps the light
 * palette in both themes.
 */
const PANEL_FEATURES: { icon: IconComponent; label: string; tile: string }[] = [
  { icon: BoltIcon, label: 'سریع و آسان', tile: 'bg-[#EAF2FF] text-[#007AFF]' },
  { icon: NotesIcon, label: 'همیشه همراهت', tile: 'bg-[#F0F7E2] text-[#7DA82C]' },
  { icon: CloudIcon, label: 'همگام‌سازی ابری', tile: 'bg-[#EAF6FF] text-[#007AFF]' },
];

/** One scroll surface follows the visible viewport, including the keyboard.
 * Keep the focused control visible when iOS changes its height after focus. */
function PhoneAuthShell({ children }: { children: ReactNode }) {
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = scroller.current;
    if (!root || !window.ResizeObserver) return;
    const observer = new ResizeObserver(() => {
      const field = document.activeElement;
      if (!(field instanceof HTMLInputElement) || !root.contains(field)) return;
      const rect = field.getBoundingClientRect();
      const bounds = root.getBoundingClientRect();
      if (rect.bottom > bounds.bottom - 16 || rect.top < bounds.top + 16) {
        field.scrollIntoView({ block: 'center', behavior: 'instant' });
      }
    });
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={scroller} className="pn-phone-auth" dir="rtl">
      <header>
        <Link to="/" aria-label="سمپا نوت — صفحهٔ اصلی">
          <SampaWordmark height={18} className="!text-[#007AFF]" />
        </Link>
        <Link to="/">
          صفحهٔ اصلی
          <ArrowLeftIcon className="h-4 w-4" aria-hidden="true" />
        </Link>
      </header>
      <main>
        <img src="/brand/noti/noti-mobile.webp" width={375} height={278} alt="" draggable={false} />
        {children}
      </main>
    </div>
  );
}

export function AuthShell({ children, phone }: { children: ReactNode; phone: boolean }) {
  if (phone) return <PhoneAuthShell>{children}</PhoneAuthShell>;

  return (
    <div
      dir="rtl"
      style={{ fontFamily: "'Sahel', 'Geist', Tahoma, sans-serif", lineHeight: 1.75 }}
      className="pn-auth-v2 relative flex h-screen h-dvh flex-col overflow-hidden overscroll-none bg-[#F5F5F7] text-[#1D1D1F]"
    >
      {/* ── پس‌زمینه: حباب‌های بسیار کم‌رنگ، تا کارت تنها نقطهٔ تمرکز بماند ── */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <span className="absolute -right-[14rem] -top-[16rem] h-[36rem] w-[36rem] rounded-full bg-white opacity-70" />
        <span className="absolute -left-[18rem] top-[18%] h-[34rem] w-[34rem] rounded-full bg-[#EDF3FF] opacity-60" />
        <span className="absolute -bottom-[20rem] right-[24%] h-[34rem] w-[34rem] rounded-full bg-[#F4F9EC] opacity-50" />
        <span className="absolute -left-[8rem] bottom-[6%] h-[20rem] w-[20rem] rounded-full bg-white opacity-60" />
      </div>

      {/* ── نوار بالا: لوگو راست، بازگشت به صفحهٔ اصلی چپ ─────────────── */}
      <header className="relative z-10 mx-auto flex w-full max-w-[65rem] shrink-0 items-center justify-between gap-4 px-5 py-4 lg:px-8">
        <Link to="/" className="flex min-h-11 items-center" aria-label="سمپا نوت — صفحهٔ اصلی">
          <SampaWordmark height={26} className="!text-[#007AFF]" />
        </Link>

        <Link
          to="/"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-sm font-medium text-[#1D1D1F] transition-opacity hover:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF]/50"
        >
          <ArrowLeftIcon className="h-4 w-4" aria-hidden="true" />
          صفحهٔ اصلی
        </Link>
      </header>

      {/* On phones the card starts right under the header instead of being
          centred: the mascot hangs from the card's top edge, so a changing
          viewport (URL bar, keyboard) must not move that edge. */}
      <main className="relative z-10 flex min-h-0 grow items-start justify-center px-4 pt-4 pb-4 lg:items-center lg:px-8 lg:pt-0 lg:pb-6">
        <div className="relative flex h-full w-full max-w-[65rem] items-start justify-center lg:items-center">
          <div className="relative w-full">
          {/* ── موبایل: نوتی از لبهٔ بالای کارت آویزان است ──────────────
              The mascot is portalled to <body> and pinned with position:fixed.
              Inside the page tree a transformed ancestor (route transition)
              makes a fixed child scroll with the content, and on short phones
              that dragged the mascot down. 112px tall, 40px above the card
              top: header 76px + pt-4 (16px) − 40px = 52px from the viewport
              top, and it can never move. */}
          {typeof document !== 'undefined' &&
            createPortal(
              <img
                src="/brand/noti/noti.webp"
                alt="نوتی، دستیار سمپا نوت"
                width={990}
                height={734}
                className="pn-auth-mascot pointer-events-none fixed left-1/2 top-[3.25rem] z-20 h-[7rem] w-auto -translate-x-1/2 select-none lg:hidden"
                draggable={false}
              />,
              document.body,
            )}

          <div className="pn-auth-surface relative flex max-h-[calc(100dvh-7rem)] flex-col overflow-hidden rounded-[24px] bg-white shadow-[0_28px_70px_-38px_rgba(29,29,31,0.30)] ring-1 ring-[#E9ECF3] lg:grid  lg:grid-cols-2 lg:overflow-visible">
            {/* ── موبایل: نوار بالای کارت که نوتی رویش است ───────────────
                The mascot's lower 72px hang over the card, so the scrolling
                pane starts exactly at its bottom edge. Without this band the
                form scrolled up UNDER the mascot. */}
            <div aria-hidden="true" className="pn-auth-spacer h-[4.5rem] shrink-0 lg:hidden" />
            {/* ── ستون فرم (راست) ─────────────────────────────────── */}
            <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6 pt-4 lg:overflow-y-auto lg:px-11 lg:py-9">
              {children}
            </div>

            {/* ── پنل نوتی (چپ): ایجنت از لبهٔ بالای همین باکس آویزان است ── */}
            <aside className="relative hidden flex-col items-center rounded-l-[24px] bg-[#F8FBFF] px-8 pb-9 lg:flex">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 overflow-hidden rounded-l-[24px]"
              >
                <span className="absolute -left-[7rem] top-[18%] h-[20rem] w-[20rem] rounded-full bg-[#EFF5FF]" />
                <span className="absolute -right-[4rem] top-[4%] h-[9rem] w-[9rem] rounded-full bg-[#F5FAEC]" />
                <span className="absolute -bottom-[7rem] left-[18%] h-[16rem] w-[16rem] rounded-full bg-[#F5FAEC] opacity-80" />
              </div>

              <img
                src="/brand/noti/noti.webp"
                alt="نوتی، دستیار سمپا نوت"
                width={990}
                height={734}
                className="pointer-events-none relative z-10 -mt-9 w-[21rem] max-w-[84%] select-none"
                draggable={false}
              />

              <div className="relative mt-3 text-center">
                <h2 className="text-[1.875rem] font-extrabold leading-[1.55] tracking-tight text-[#1D1D1F]">
                  نوشته‌هاتو
                  <br />
                  <span className="text-[#007AFF]">به نوتی بسپر!</span>
                </h2>
                <p className="mx-auto mt-2.5 max-w-[18rem] text-sm leading-7 text-[#9A9A9F]">
                  یک همراه کوچولو برای مسیر بزرگ یادگیری تو.
                </p>
              </div>

              <ul className="relative mt-7 grid w-full grid-cols-3 gap-3">
                {PANEL_FEATURES.map((feature) => (
                  <li
                    key={feature.label}
                    className="flex flex-col items-center gap-2.5 rounded-[20px] bg-white/80 px-2 py-4 text-center ring-1 ring-[#EDF0F7]"
                  >
                    <span className={`flex h-11 w-11 items-center justify-center rounded-xl ${feature.tile}`}>
                      <feature.icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="text-xs font-medium leading-5 text-[#4A4A4F]">
                      {feature.label}
                    </span>
                  </li>
                ))}
              </ul>
            </aside>
          </div>
          </div>
        </div>
      </main>
    </div>
  );
}
