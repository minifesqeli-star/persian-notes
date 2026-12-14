import { Dropdown } from '@/components/Dropdown';
import { useMemo, type CSSProperties, type ReactNode } from 'react';
import { effectiveStrokeStyle, penStore, snapshotRendering, supportsPressure, usePen, type PenPoint, type PenStroke } from './penStore';
import { strokeGeometry } from './penStroke';

/* ════════════════════════════════════════════════════════════════════════
   ضخامت و تنظیمات قلم

   کارت تنظیمات با همان زبان طراحی بقیهٔ پنل‌های برنامه ساخته شده است:
   سرتیتر با عنوان و دکمهٔ بستن، بخش‌های جدا با خط مویی، ردیف‌های آرام
   با عنوان و مقدار، نوارهای کشویی با دستگیرهٔ گرد و رنگ تأکیدی، و
   کلیدهای روشن/خاموش کپسولی. هیچ رنگ یا فونتی بیرون از توکن‌های
   accent/ink/surface/line استفاده نشده است.
   ════════════════════════════════════════════════════════════════════════ */

const SECTION = 'mb-1.5 text-[0.625rem] font-bold text-ink-400 dark:text-ink-500';

/**
 * نمونهٔ زندهٔ جوهر — یک stroke ساختگی با فشار متغیر که با همان موتور
 * جوهر صفحه کشیده می‌شود.
 *
 * نکتهٔ مهم: این نمونه برای «دیدن اثر واقعی تنظیمات» است، نه یک خط ثابت.
 * پروفایل فشاری (سبک → سنگین → سبک) و همان الگوریتم ضخامت (منحنی فشار،
 * صاف‌سازی، نازک‌شدن دو سر) اجرا می‌شود؛ پس جابه‌جایی «حساسیت فشار» یا
 * خاموش‌کردن «فشار قلم» بلافاصله در همین خط دیده می‌شود.
 */
export function PenInkPreview({ className = '' }: { className?: string }) {
  const pen = usePen();

  const geometry = useMemo(() => {
    const N = 56;
    const points: PenPoint[] = [];
    for (let i = 0; i <= N; i += 1) {
      const u = i / N;
      points.push({
        x: 10 + u * 108,
        y: 19 + Math.sin(u * Math.PI * 1.35) * 3.4,
        /* پروفایل فشار: شروع سبک، میانهٔ سنگین، پایان سبک */
        p: 0.08 + 0.92 * Math.pow(Math.sin(Math.PI * u), 0.65),
      });
    }
    const tool: PenStroke['tool'] = pen.tool === 'eraser' ? 'pen' : pen.tool;
    const paint = effectiveStrokeStyle(tool, pen);
    const stroke: PenStroke = {
      id: 'ink-preview',
      tool,
      color: pen.color,
      /* مقیاس‌شده تا در ارتفاع ۳۸px بخواند و سرریز نکند */
      width: Math.min(9, Math.max(1.4, paint.width * 0.42)),
      opacity: Math.max(0.55, Math.min(1, paint.opacity)),
      points,
      rendering: snapshotRendering(pen),
    };
    return strokeGeometry(stroke);
  }, [pen]);

  return (
    <svg className={`pn-pen-width-preview ${className}`} width="128" height="38" viewBox="0 0 128 38" aria-hidden="true">
      {geometry && (
        <g opacity={pen.opacity}>
          <path d={geometry.d} fill={pen.color} />
          {geometry.caps.map((cap, i) => (
            <circle key={i} cx={cap.x} cy={cap.y} r={cap.r} fill={pen.color} />
          ))}
        </g>
      )}
    </svg>
  );
}

/** نوار کشویی کارت تنظیمات — دقیقاً همان نوار فوتر: برچسب، نوار تخت با
    پرشدگی رنگ تأکیدی و مقدار؛ بی‌دستگیره و بی‌کپسول، در یک ردیف. */
function PanelSlider({
  label,
  display,
  min,
  max,
  step,
  value,
  disabled,
  onChange,
  ariaLabel,
}: {
  label: string;
  display: string;
  min: number;
  max: number;
  step: number;
  value: number;
  disabled?: boolean;
  onChange: (v: number) => void;
  ariaLabel: string;
}) {
  const fill = ((value - min) / (max - min)) * 100;
  return (
    <div className="pn-pen-setbar mb-2 last:mb-0">
      <span className={`pn-pen-setbar-label ${disabled ? 'opacity-45' : ''}`}>{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={ariaLabel}
        className="pn-pen-range"
        style={{ ['--fill' as string]: `${fill}%` } as CSSProperties}
      />
      <b className={`pn-pen-width-value tabular-nums ${disabled ? 'opacity-45' : ''}`}>{display}</b>
    </div>
  );
}

/** ردیف کلید روشن/خاموش — قاب ردیف همیشه بی‌رنگ و ثابت می‌ماند؛ فقط خودِ
    کلید با همان زبان خط مویی و گوشهٔ ۲px فوتر روشن/خاموش می‌شود. */
function SwitchRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: ReactNode;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-2.5 rounded-[2px] px-2 py-1.5 text-right text-ink-700 transition-colors hover:bg-surface-2 dark:text-ink-200 dark:hover:bg-surface-3/70"
    >
      <span className="min-w-0">
        <span className="block text-[0.71875rem] font-medium">{label}</span>
        {hint && <span className="mt-0.5 block text-[0.625rem] font-medium text-ink-400 dark:text-ink-500">{hint}</span>}
      </span>
      <span className={`pn-pen-toggle ${checked ? 'is-on' : ''}`} aria-hidden="true">
        <span className="pn-pen-toggle-knob" />
      </span>
    </button>
  );
}

/* ════════════════════════════════════════════════════════════════════════
   کنترل‌های زمینه‌ای فوتر — بسته به ابزار انتخاب‌شده

   هر ابزار فقط چیزی را نشان می‌دهد که واقعاً روی خط اثر دارد:
     • قلم، مداد، ماژیک، نشانگر → نوار ضخامت
     • هایلایتر → ضخامت + شفافیت (شفافیت همان چیزی است که هایلایتر را
       هایلایتر می‌کند؛ ضخامت و شفافیتش هر دو اعمال می‌شوند)
     • پاک‌کن → اندازهٔ پاک‌کن (همان ضخامتی که شعاع پاک‌کردن را می‌سازد)
   برای ابزارهایی که شفافیتشان ثابت است نوار شفافیت نمایش داده نمی‌شود،
   پس هیچ نوار بی‌اثری در فوتر نمی‌ماند. هر دو کنترل همیشه در کارت
   تنظیمات (چرخ‌دنده) هستند.
   ════════════════════════════════════════════════════════════════════════ */
export function PenContextControls() {
  const pen = usePen();
  const eraser = pen.tool === 'eraser';
  const bars = [
    {
      key: 'width',
      label: eraser ? 'اندازه' : 'ضخامت',
      display: pen.width.toFixed(1),
      aria: eraser ? 'اندازهٔ پاک‌کن' : 'ضخامت قلم',
      min: 1,
      max: 24,
      step: 0.5,
      value: pen.width,
      onChange: (v: number) => penStore.set({ width: v }),
      alt: false,
    },
    ...(pen.tool === 'highlighter'
      ? [{
          key: 'opacity',
          label: 'شفافیت',
          display: `${Math.round(pen.opacity * 100)}٪`,
          aria: 'شفافیت جوهر',
          min: 0.1,
          max: 0.6,
          step: 0.02,
          value: pen.opacity,
          onChange: (v: number) => penStore.set({ opacity: v }),
          alt: true,
        }]
      : []),
  ];

  return (
    <>
      {bars.map((bar) => (
        <div key={bar.key} className={`pn-pen-foobar ${bar.alt ? 'pn-pen-foobar--alt' : ''}`}>
          <span className="pn-pen-foobar-label">{bar.label}</span>
          <input
            type="range"
            min={bar.min}
            max={bar.max}
            step={bar.step}
            value={bar.value}
            onChange={(e) => bar.onChange(Number(e.target.value))}
            aria-label={bar.aria}
            className="pn-pen-range"
            style={{ ['--fill' as string]: `${((bar.value - bar.min) / (bar.max - bar.min)) * 100}%` } as CSSProperties}
          />
          <b className="pn-pen-width-value tabular-nums">{bar.display}</b>
        </div>
      ))}
    </>
  );
}

/** پنل تنظیمات — مثل بقیهٔ ابزارها در ستون چپ و جایگزین پنل صفحات می‌نشیند
    (نه کارت شناور). سرتیتر، دکمهٔ بازگشت و اسکرول را همان ستون می‌دهد، پس
    اینجا فقط بدنهٔ پنل ساخته می‌شود. */
export function PenAdvancedPanel() {
  const pen = usePen();

  return (
    <div id="pn-pen-advanced" className="pn-pen-advanced">
      {/* جوهر */}
      <div className="px-3.5 py-2.5">
        <p className={SECTION}>جوهر</p>
        <div className="mb-2 flex items-center justify-between gap-2 rounded-[2px] border border-ink-200/70 bg-surface-2/50 px-2 py-1 dark:border-ink-700/60 dark:bg-surface-3/40">
          <span className="text-[0.625rem] font-medium text-ink-400 dark:text-ink-500">نمونهٔ جوهر</span>
          <PenInkPreview />
        </div>
        <PanelSlider
          label="ضخامت"
          display={pen.width.toFixed(1)}
          min={1}
          max={24}
          step={0.5}
          value={pen.width}
          onChange={(v) => penStore.set({ width: v })}
          ariaLabel="ضخامت قلم"
        />
        {pen.tool !== 'eraser' && <PanelSlider
          label="شفافیت"
          display={`${Math.round(pen.opacity * 100)}٪`}
          min={0.1}
          max={1}
          step={0.02}
          value={pen.opacity}
          onChange={(v) => penStore.set({ opacity: v })}
          ariaLabel="شفافیت جوهر"
        />}
      </div>

      {pen.tool !== 'eraser' && pen.tool !== 'laser' && <div className="px-3.5 py-2">
        <PanelSlider label="هموارسازی" display={`${Math.round(pen.smoothing * 100)}٪`}
          min={0} max={0.6} step={0.05} value={pen.smoothing}
          onChange={value => penStore.set({ smoothing: value })} ariaLabel="هموارسازی خط" />
      </div>}

      {/* قلم لمسی */}
      <div className="border-t border-ink-200/70 px-3.5 py-2 dark:border-ink-700/70">
        <p className={`${SECTION} mt-0.5`}>قلم لمسی</p>
        {supportsPressure(pen.tool) && <>
        <SwitchRow
          label="فشار قلم"
          hint="فشار واقعی قلم یا شبیه‌سازی فشار با سرعت حرکت ماوس و انگشت"
          checked={pen.pressure}
          onChange={(v) => penStore.set({ pressure: v })}
        />
        <PanelSlider
          label="حساسیت فشار"
          display={`${Math.round(pen.pressureStrength * 100)}٪`}
          min={0}
          max={1}
          step={0.05}
          value={pen.pressureStrength}
          disabled={!pen.pressure}
          onChange={(v) => penStore.set({ pressureStrength: v })}
          ariaLabel="حساسیت فشار قلم"
        />
        </> }
        <label className="mb-2 block text-xs">حالت ورودی
          <Dropdown className="mt-1 block w-full rounded border border-ink-200 bg-surface-1 p-1.5" value={pen.inputMode} onChange={event => {
            const value = event.target.value;
            penStore.set({ inputMode: value === 'pen' || value === 'pen-touch' ? value : 'auto' });
          }}>
            <option value="auto">حالت خودکار</option>
            <option value="pen">فقط قلم</option>
            <option value="pen-touch">قلم و انگشت</option>
          </Dropdown>
          <span className="mt-1 block text-ink-500">در حالت خودکار قلم و ماوس می‌نویسند. برای پیمایش و بزرگ‌نمایی از لمس استفاده کنید.</span>
        </label>
        <label className="block text-xs">دکمهٔ کناری قلم
          <Dropdown className="mt-1 block w-full rounded border border-ink-200 bg-surface-1 p-1.5" value={pen.sideButton} onChange={event => {
            const value = event.target.value;
            penStore.set({ sideButton: value === 'eraser' || value === 'off' ? value : 'menu' });
          }}>
            <option value="menu">منوی سریع قلم</option>
            <option value="eraser">پاک‌کن موقت</option>
            <option value="off">غیرفعال</option>
          </Dropdown>
          <span className="mt-1 block text-ink-500">در صورت پشتیبانی مرورگر و قلم.</span>
        </label>
      </div>

      {/* کمک‌های ترسیم */}
      <div className="border-t border-ink-200/70 px-3.5 py-2 dark:border-ink-700/70">
        <p className={`${SECTION} mt-0.5`}>کمک‌های ترسیم</p>
        <SwitchRow
          label="خط صاف"
          hint="نگه‌داشتن قلم در پایان ضربه، خط را صاف می‌کند"
          checked={pen.snapStraight}
          onChange={(v) => penStore.set({ snapStraight: v })}
        />
        <SwitchRow
          label="تشخیص شکل"
          hint="برای تشخیص دایره، بیضی، مربع یا مستطیل، قلم را در پایان نگه دارید"
          checked={pen.snapShape}
          onChange={(v) => penStore.set({ snapShape: v })}
        />
      </div>
    </div>
  );
}
