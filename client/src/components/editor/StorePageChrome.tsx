import type { CSSProperties } from 'react';
import type { BorderSettings, PageKind } from '@/types';
import type { StorePageTemplateId } from '@/editor/storeTemplates';
import { faDigits } from '@/utils/fa';

/* ════════════════════════════════════════════════════════════════════════
   قالب‌های اختصاصی فروشگاه — لایهٔ CHROME صفحه (نه متن دمو، نه نود ویرایشگر)

   هر قالب فقط ساختار برگه را می‌کشد:
     • cornell — کورنل: نوار سربرگ (درس/جلسه/تاریخ/نام)، ستون کلیدها،
                 ناحیهٔ یادداشت خط‌دار، نوار خلاصه
     • grid    — برگهٔ مهندسی: شبکه با فاصلهٔ دلخواه (gridSizeMm) + خط‌کش
     • exam    — پاسخنامه: کادر هویت، نوار شمارهٔ سؤال، خط‌های پاسخ
     • timeline / planner — ساختار زمان/هفته

   هیچ اسم قالب یا متن دمو روی برگه نوشته نمی‌شود. جاهایی که واقعاً باید
   نوشته شوند، input/textarea واقعی‌اند و مقدارشان از noteDesign.border
   می‌آید (fields/onField) — پس روی همهٔ صفحه‌های جزوه می‌مانند و ویرایش
   در هر صفحه، همه را هم‌زمان به‌روز می‌کند.

   نوشتار روی خطوط: ناحیه‌های خط‌دار با ریتم واقعی خطِ ویرایشگر
   (fontSize × lineHeight = linePx) کشیده می‌شوند و padding-top همان
   paper هم با فرمول 64px + 0.2 × linePx تنظیم شده تا baselineِ متن
   دقیقاً روی خط بیفتد (مثل دفتر واقعی).
   ════════════════════════════════════════════════════════════════════════ */

const LINE = 'var(--page-line, rgba(0,0,0,0.12))';
const MUTED = 'var(--page-muted, #666)';
const ACCENT = 'var(--sp-accent, #014baa)';
const SECOND = 'var(--sp-second, #014baa)';
const PAPER = 'var(--page-surface, #ffffff)';
const INK = 'var(--page-ink, #171717)';

const layer: CSSProperties = {
  position: 'absolute',
  inset: 0,
  /* 4 — بالای ناحیهٔ محتوا (z 3) تا فیلدهای قابل نوشتن کلیک‌پذیر باشند؛
     خودِ لایه pointer-events ندارد، فقط فیلدها آن را روشن می‌کنند */
  zIndex: 4,
  pointerEvents: 'none',
  overflow: 'hidden',
};

interface ChromeProps {
  fields?: Partial<BorderSettings>;
  onField?: (patch: Partial<BorderSettings>) => void;
  /** fontSize × lineHeight — ریتم خط واقعی برگه */
  linePx: number;
  showPageNumbers?: boolean;
  pageNumber?: number;
}

const fieldStyle: CSSProperties = {
  position: 'absolute',
  pointerEvents: 'auto',
  border: 'none',
  borderBottom: `1px dashed ${LINE}`,
  background: 'transparent',
  outline: 'none',
  padding: '0 2px',
  fontFamily: 'inherit',
  fontSize: 11,
  lineHeight: 1.4,
  color: INK,
  borderRadius: 0,
};

/** یک فیلد واقعی روی ساختار برگه — جای برچسب‌های دموی قبلی */
function TextField({
  value,
  onChange,
  placeholder,
  style,
}: {
  value?: string;
  onChange?: (v: string) => void;
  placeholder: string;
  style: CSSProperties;
}) {
  return (
    <input
      className="pn-sp-field"
      value={value ?? ''}
      onChange={(e) => onChange?.(e.target.value)}
      readOnly={!onChange}
      placeholder={placeholder}
      dir="rtl"
      spellCheck={false}
      style={{ ...fieldStyle, ...style }}
    />
  );
}

function TextArea({
  value,
  onChange,
  placeholder,
  style,
}: {
  value?: string;
  onChange?: (v: string) => void;
  placeholder: string;
  style: CSSProperties;
}) {
  return (
    <textarea
      className="pn-sp-field pn-sp-area"
      value={value ?? ''}
      onChange={(e) => onChange?.(e.target.value)}
      readOnly={!onChange}
      placeholder={placeholder}
      dir="rtl"
      spellCheck={false}
      style={{ ...fieldStyle, resize: 'none', borderBottom: 'none', ...style }}
    />
  );
}

function CornellChrome({ fields, onField, linePx, showPageNumbers, pageNumber }: ChromeProps) {
  const cueWidth = '34%';
  const line = Math.max(18, linePx);
  return (
    <div style={layer} aria-hidden="false">
      {/* نوار سربرگ */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          right: 0,
          left: 0,
          height: 64,
          borderBottom: `1px solid ${LINE}`,
          background: `color-mix(in srgb, ${ACCENT} 6%, transparent)`,
        }}
      />
      {/* درس و جلسه — فیلد واقعی، نه برچسب دمو */}
      <TextField
        value={fields?.fieldLesson}
        onChange={(v) => onField?.({ fieldLesson: v })}
        placeholder="درس"
        style={{ top: 8, right: 28, width: 200, height: 22, fontWeight: 700, color: ACCENT }}
      />
      <TextField
        value={fields?.fieldSession}
        onChange={(v) => onField?.({ fieldSession: v })}
        placeholder="جلسه"
        style={{ top: 34, right: 28, width: 200, height: 22 }}
      />
      <TextField
        value={fields?.fieldDate}
        onChange={(v) => onField?.({ fieldDate: v })}
        placeholder="تاریخ"
        style={{ top: 8, left: 28, width: 150, height: 22 }}
      />
      <TextField
        value={fields?.fieldName}
        onChange={(v) => onField?.({ fieldName: v })}
        placeholder="نام و نام خانوادگی"
        style={{ top: 34, left: 28, width: 190, height: 22 }}
      />

      {/* ستون کلیدها (راست) — خالی و قابل نوشتن */}
      <div style={{ position: 'absolute', top: 64, bottom: 96, right: cueWidth, width: 1.5, background: ACCENT, opacity: 0.55 }} />
      <TextArea
        value={fields?.fieldCue}
        onChange={(v) => onField?.({ fieldCue: v })}
        placeholder="کلیدها / پرسش‌ها"
        style={{
          top: 64,
          right: 12,
          width: `calc(${cueWidth} - 24px)`,
          bottom: 100,
          fontSize: 11,
          lineHeight: `${line}px`,
          backgroundImage: `repeating-linear-gradient(to bottom, transparent 0 ${line - 1}px, ${LINE} ${line - 1}px ${line}px)`,
          backgroundPositionY: `${line}px`,
        }}
      />

      {/* ناحیهٔ یادداشت خط‌دار (چپ) — خط اول روی baseline متن */}
      <div
        style={{
          position: 'absolute',
          top: 64 + line,
          bottom: 96,
          right: `calc(${cueWidth} + 14px)`,
          left: 24,
          backgroundImage: `repeating-linear-gradient(to bottom, transparent 0 ${line - 1}px, ${LINE} ${line - 1}px ${line}px)`,
          opacity: 0.7,
        }}
      />

      {/* نوار خلاصه — متن واقعی */}
      <div style={{ position: 'absolute', right: 0, left: 0, bottom: 0, height: 96, borderTop: `1.5px solid ${ACCENT}`, opacity: 0.6 }} />
      <span style={{ position: 'absolute', bottom: 74, right: 28, fontSize: 9, color: MUTED }}>خلاصه</span>
      <TextArea
        value={fields?.fieldSummary}
        onChange={(v) => onField?.({ fieldSummary: v })}
        placeholder="خلاصهٔ جلسه را این‌جا بنویس…"
        style={{ bottom: 10, right: 28, left: 28, height: 58, fontSize: 11, lineHeight: '20px' }}
      />
      {showPageNumbers && (
        <span style={{ position: 'absolute', bottom: 3, left: 28, fontSize: 8, color: MUTED }}>
          صفحهٔ {faDigits(pageNumber ?? 1)}
        </span>
      )}
    </div>
  );
}

function GridChrome({ gridSizeMm = 5 }: { gridSizeMm?: number }) {
  const mm = Math.min(10, Math.max(2, gridSizeMm));
  const minor = (mm * 96) / 25.4;
  const major = minor * 5;
  return (
    <div style={layer} aria-hidden="true">
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage: `linear-gradient(to left, ${LINE} 1px, transparent 1px), linear-gradient(to bottom, ${LINE} 1px, transparent 1px)`,
          backgroundSize: `${minor}px ${minor}px`,
          opacity: 0.55,
        }}
      />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage: `linear-gradient(to left, ${LINE} 1px, transparent 1px), linear-gradient(to bottom, ${LINE} 1px, transparent 1px)`,
          backgroundSize: `${major}px ${major}px`,
          opacity: 0.9,
        }}
      />

      {/* خط‌کش بالای صفحه — بدون هیچ نوشته‌ای */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          right: 0,
          left: 0,
          height: 38,
          borderBottom: `1.5px solid ${ACCENT}`,
          background: `color-mix(in srgb, ${ACCENT} 5%, ${PAPER})`,
        }}
      />
      <div
        style={{
          position: 'absolute',
          top: 30,
          right: 0,
          left: 0,
          height: 8,
          backgroundImage: `repeating-linear-gradient(to left, ${ACCENT} 0 1px, transparent 1px ${minor}px)`,
          opacity: 0.75,
        }}
      />
    </div>
  );
}

function ExamChrome({ fields, onField, linePx, showPageNumbers, pageNumber }: ChromeProps) {
  const rows = 12;
  const line = Math.max(18, linePx);
  return (
    <div style={layer} aria-hidden="false">
      {/* کادر هویت — فیلدهای واقعی */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          right: 0,
          left: 0,
          height: 110,
          borderBottom: `1.5px solid ${ACCENT}`,
          background: `color-mix(in srgb, ${ACCENT} 5%, transparent)`,
        }}
      />
      <TextField
        value={fields?.fieldName}
        onChange={(v) => onField?.({ fieldName: v })}
        placeholder="نام و نام خانوادگی"
        style={{ top: 22, right: 28, width: 200, height: 26 }}
      />
      <TextField
        value={fields?.fieldStudentId}
        onChange={(v) => onField?.({ fieldStudentId: v })}
        placeholder="شمارهٔ دانشجویی / کلاس"
        style={{ top: 62, right: 28, width: 200, height: 26 }}
      />
      <TextField
        value={fields?.fieldDate}
        onChange={(v) => onField?.({ fieldDate: v })}
        placeholder="تاریخ / مدت"
        style={{ top: 22, left: 28, width: 170, height: 26 }}
      />
      <TextField
        value={fields?.fieldLesson}
        onChange={(v) => onField?.({ fieldLesson: v })}
        placeholder="درس"
        style={{ top: 62, left: 28, width: 170, height: 26 }}
      />
      <span style={{ position: 'absolute', top: 20, right: '50%', width: 1, height: 74, background: SECOND, opacity: 0.45 }} />

      {/* نوار شمارهٔ سؤال (راست) */}
      <div style={{ position: 'absolute', top: 110, bottom: 46, right: 56, width: 1, background: LINE }} />
      {Array.from({ length: rows }, (_, i) => {
        const top = 126 + i * 76;
        return (
          <span key={i} style={{ position: 'absolute', top, right: 18, fontSize: 9, color: MUTED }}>
            {faDigits(i + 1)}
          </span>
        );
      })}

      {/* خط‌های پاسخ — هم‌ریتم با متن، baseline روی خط */}
      <div
        style={{
          position: 'absolute',
          top: 110 + line,
          bottom: 60,
          right: 64,
          left: 34,
          backgroundImage: `repeating-linear-gradient(to bottom, transparent 0 ${line - 1}px, ${LINE} ${line - 1}px ${line}px)`,
          opacity: 0.55,
        }}
      />

      {showPageNumbers && (
        <span style={{ position: 'absolute', bottom: 16, left: 28, fontSize: 8.5, color: MUTED }}>
          صفحهٔ {faDigits(pageNumber ?? 1)}
        </span>
      )}
    </div>
  );
}

function TimelineChrome() {
  const rows = 12;
  return (
    <div style={layer} aria-hidden="true">
      <div
        style={{
          position: 'absolute',
          top: 0,
          right: 0,
          left: 0,
          height: 56,
          borderBottom: `1.5px solid ${ACCENT}`,
          background: `color-mix(in srgb, ${ACCENT} 5%, transparent)`,
        }}
      />
      <div style={{ position: 'absolute', top: 56, bottom: 0, right: 60, width: 2, background: ACCENT, opacity: 0.35 }} />
      {Array.from({ length: rows }, (_, i) => (
        <span
          key={i}
          style={{
            position: 'absolute',
            top: 90 + i * 82,
            right: 54,
            width: 12,
            height: 12,
            borderRadius: 6,
            border: `2px solid ${ACCENT}`,
            background: PAPER,
          }}
        />
      ))}
    </div>
  );
}

function PlannerChrome() {
  const days = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه'];
  const top = 64;
  const bottom = 28;
  const rowH = (1123 - top - bottom) / 7;
  return (
    <div style={layer} aria-hidden="true">
      <div
        style={{
          position: 'absolute',
          top: 0,
          right: 0,
          left: 0,
          height: top,
          borderBottom: `1.5px solid ${ACCENT}`,
          background: `color-mix(in srgb, ${ACCENT} 5%, transparent)`,
        }}
      />
      <div style={{ position: 'absolute', top, right: 96, bottom, width: 1.5, background: ACCENT, opacity: 0.3 }} />
      {days.map((day, i) => (
        <div
          key={day}
          style={{
            position: 'absolute',
            top: top + i * rowH,
            right: 0,
            left: 0,
            height: rowH,
            borderTop: i ? `1px solid ${LINE}` : 'none',
          }}
        >
          <span style={{ position: 'absolute', top: 8, right: 24, fontSize: 9, fontWeight: 700, color: ACCENT }}>
            {day}
          </span>
        </div>
      ))}
    </div>
  );
}

export function StorePageChrome({
  kind,
  pageNumber,
  accent,
  secondary,
  fields,
  onField,
  linePx = 32,
  showPageNumbers = true,
  gridSizeMm = 5,
}: {
  kind: PageKind;
  pageNumber?: number;
  /** رنگ انتخاب‌شدهٔ کاربر (همان primaryColor قاب — design tab + PDF) */
  accent?: string;
  secondary?: string;
  /** متن‌های نوشته‌شده روی ساختار برگه (noteDesign.border) */
  fields?: Partial<BorderSettings>;
  /** ویرایش فیلدها — نبودنش یعنی حالت فقط‌خواندنی (پیش‌نمایش) */
  onField?: (patch: Partial<BorderSettings>) => void;
  linePx?: number;
  showPageNumbers?: boolean;
  gridSizeMm?: number;
}) {
  if (
    kind !== 'cornell' &&
    kind !== 'grid' &&
    kind !== 'exam' &&
    kind !== 'timeline' &&
    kind !== 'planner'
  )
    return null;

  /* رنگ انتخابی با ink کاغذ مخلوط می‌شود تا روی کاغذ تیره هم خوانا بماند */
  const accentInk = accent
    ? `color-mix(in srgb, ${accent} 78%, var(--page-ink, #171717))`
    : 'var(--page-accent, #014baa)';
  const secondInk = secondary
    ? `color-mix(in srgb, ${secondary} 72%, var(--page-ink, #171717))`
    : accentInk;

  const chrome: ChromeProps = { fields, onField, linePx, showPageNumbers, pageNumber };

  return (
    <div
      style={
        {
          ...layer,
          '--sp-accent': accentInk,
          '--sp-second': secondInk,
        } as CSSProperties
      }
    >
      {kind === 'cornell' && <CornellChrome {...chrome} />}
      {kind === 'grid' && <GridChrome gridSizeMm={gridSizeMm} />}
      {kind === 'exam' && <ExamChrome {...chrome} />}
      {kind === 'timeline' && <TimelineChrome />}
      {kind === 'planner' && <PlannerChrome />}
    </div>
  );
}

/* ── پیش‌نمایش کوچک برای کارت‌های پنل طراحی (نسبت A4) ────────────────── */
export function StoreTemplateMini({ id }: { id: StorePageTemplateId }) {
  const frame: CSSProperties = {
    position: 'relative',
    width: '100%',
    aspectRatio: '1 / 1.414',
    background: '#ffffff',
    border: '1px solid rgba(0,0,0,0.12)',
    borderRadius: 2,
    overflow: 'hidden',
  };
  if (id === 'cornell') {
    return (
      <span style={frame}>
        <span style={{ position: 'absolute', top: 0, right: 0, left: 0, height: '9%', borderBottom: '1px solid rgba(0,0,0,.25)', background: 'rgba(31,115,150,.12)' }} />
        <span style={{ position: 'absolute', top: '9%', bottom: '20%', right: '34%', width: 1, background: 'rgba(0,0,0,.3)' }} />
        <span style={{ position: 'absolute', top: '9%', bottom: '20%', right: '3%', left: '36%', backgroundImage: 'repeating-linear-gradient(to bottom, transparent 0 4px, rgba(0,0,0,.16) 4px 5px)' }} />
        <span style={{ position: 'absolute', bottom: 0, right: 0, left: 0, height: '20%', borderTop: '1px solid rgba(0,0,0,.35)', background: 'rgba(31,115,150,.06)' }} />
      </span>
    );
  }
  if (id === 'grid') {
    return (
      <span style={frame}>
        <span style={{ position: 'absolute', inset: 0, backgroundImage: 'linear-gradient(to left, rgba(0,0,0,.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(0,0,0,.14) 1px, transparent 1px)', backgroundSize: '5px 5px' }} />
        <span style={{ position: 'absolute', top: 0, right: 0, left: 0, height: '8%', borderBottom: '1px solid rgba(0,0,0,.4)', background: 'rgba(47,107,79,.12)' }} />
      </span>
    );
  }
  if (id === 'timeline') {
    return (
      <span style={frame}>
        <span style={{ position: 'absolute', top: 0, right: 0, left: 0, height: '10%', borderBottom: '1px solid rgba(0,0,0,.3)', background: 'rgba(161,98,7,.12)' }} />
        <span style={{ position: 'absolute', top: '12%', bottom: '4%', right: '14%', width: 1, background: 'rgba(0,0,0,.3)' }} />
        {Array.from({ length: 6 }, (_, i) => (
          <span key={i} style={{ position: 'absolute', top: `${14 + i * 13}%`, right: '12.6%', width: 5, height: 5, borderRadius: 3, background: 'rgba(161,98,7,.75)' }} />
        ))}
      </span>
    );
  }
  if (id === 'planner') {
    return (
      <span style={frame}>
        <span style={{ position: 'absolute', top: 0, right: 0, left: 0, height: '9%', borderBottom: '1px solid rgba(0,0,0,.3)', background: 'rgba(15,118,110,.12)' }} />
        <span style={{ position: 'absolute', top: '9%', bottom: '4%', right: '24%', width: 1, background: 'rgba(0,0,0,.3)' }} />
        {Array.from({ length: 6 }, (_, i) => (
          <span key={i} style={{ position: 'absolute', top: `${20 + i * 12}%`, left: '6%', right: '24%', height: 1, background: 'rgba(0,0,0,.16)' }} />
        ))}
      </span>
    );
  }
  return (
    <span style={frame}>
      <span style={{ position: 'absolute', top: 0, right: 0, left: 0, height: '15%', borderBottom: '1px solid rgba(0,0,0,.4)', background: 'rgba(122,46,46,.08)' }} />
      <span style={{ position: 'absolute', top: '15%', bottom: '7%', right: '14%', width: 1, background: 'rgba(0,0,0,.3)' }} />
      {Array.from({ length: 8 }, (_, i) => (
        <span key={i} style={{ position: 'absolute', top: '18%', right: 2, marginTop: i * 8, width: 4, height: 4, border: '1px solid rgba(0,0,0,.3)' }} />
      ))}
      <span style={{ position: 'absolute', bottom: '7%', right: 0, left: 0, height: 1, background: 'rgba(0,0,0,.35)' }} />
    </span>
  );
}
