import type { PenPoint, PenStroke } from './penStore';

/* ════════════════════════════════════════════════════════════════════════
   هندسهٔ جوهر — یک منبع، دو رندر

   SVG زندهٔ صفحه و PNG خروجی هر دو از همین فایل خط می‌گیرند، پس آنچه روی
   برگه می‌بینید عیناً در PDF/چاپ هم بیرون می‌آید.

   هیچ بافت/هاله/درخششی اینجا ساخته نمی‌شود: جوهر یک خط تمیز است، مثل
   خروجی خودکار. تنها تفاوت ابزارها در همان چیزی است که کاربر انتظار دارد:
   ضخامت و شفافیت (effectiveStrokeStyle) و نوک تختِ هایلایتر.

   ضخامت نقطه‌به‌نقطه از فشار قلم می‌آید (روبان توپر، نه خط با ضخامت ثابت).
   دستگاه‌هایی که فشار واقعی نمی‌فرستند (موشک/انگشت) فشار را از سرعت حرکت
   می‌سازند: آهسته = ضخیم‌تر، تند = نازک‌تر.
   ════════════════════════════════════════════════════════════════════════ */

export type StrokePressure = { enabled: boolean; strength: number };

export type InkGeometry = {
  /** مسیر بستهٔ توپر (ribbon) در واحد صفحهٔ A4 */
  d: string;
  /** سرهای گرد — دایره‌هایی به شعاع نصف ضخامت همان سر */
  caps: Array<{ x: number; y: number; r: number }>;
  /** هایلایتر ضربدری می‌شود تا روی هم تیره‌تر شود */
  blend: 'normal' | 'multiply';
};

const UNIFORM_EPSILON = 0.02;

/* ── اعداد موتور فشار ────────────────────────────────────────────────
   صفحهٔ A4 در واحد ۷۹۴×۱۱۲۳ ≈ ۲۱۰ میلی‌متر، پس ۱ واحد ≈ ۰٫۲۶۵ میلی‌متر.
   سرعت یک قلم واقعی در نوشتن حدود ۶۵..۴۰۰ میلی‌متر بر ثانیه است، یعنی
   ۰٫۲۵..۱٫۵ واحد بر میلی‌ثانیه. همان بازه، مرزهای موتور است. */
const SPEED_SLOW = 0.18;   // واحد/میلی‌ثانیه ≈ ۶۵ mm/s — کند (پررنگ)
const SPEED_FAST = 1.15;   // واحد/میلی‌ثانیه ≈ ۴۰۰ mm/s — تند (کم‌رنگ)
/** نمونه‌های بدون زمان (سندهای قدیمی): فاصلهٔ نمونه‌ها با این فرض
    تقریبی به سرعت تبدیل می‌شود (نرخ معمول رویدادهای قلم ≈ ۸ms) */
const ASSUMED_SAMPLE_MS = 8;
/** دامنهٔ ضخامت: سبک‌ترین لمس تا بیشترین فشار */
const MIN_FACTOR = 0.32;
const MAX_FACTOR = 1.9;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
/** منحنی نرم ۰→۱ با مشتق صفر در دو سر (بدون «شکستگی» در ضخامت) */
const smoothstep = (t: number) => t * t * (3 - 2 * t);

/** میانگین‌گیری دوجانبه روی عرض‌ها — پرش‌های نمونه‌برداری نباید به‌شکل
    «گره» روی خط بمانند. دو سر دست‌نخورده می‌مانند تا شکل stroke حفظ شود. */
function smoothWidths(w: number[]): void {
  const n = w.length;
  if (n < 5) return;
  const src = w.slice();
  for (let i = 0; i < n; i += 1) {
    const a = src[Math.max(0, i - 2)]!;
    const b = src[Math.max(0, i - 1)]!;
    const c = src[i]!;
    const d = src[Math.min(n - 1, i + 1)]!;
    const e = src[Math.min(n - 1, i + 2)]!;
    w[i] = (a + 4 * b + 6 * c + 4 * d + e) / 16;
  }
}

/**
 * فشار هر نقطه — دقیق و مستقل از نرخ نمونه‌برداری.
 *
 * ۱) دستگاه فشار واقعی می‌فرستد (قلم لمسی): فشار خام با یک منحنی ملایم
 *    باز می‌شود (بازهٔ مفید اکثر قلم‌ها ۰٫۰۵..۰٫۸ است) و سپس دوطرفه
 *    صاف می‌شود — حملهٔ سریع برای ثبت فشار، رهاشدن کندتر برای نرمی.
 * ۲) دستگاه فشار نمی‌فرستد (موشک/انگشت): فشار از **سرعت واقعی** می‌آید،
 *    واحد صفحه بر میلی‌ثانیه (نه فاصلهٔ خام نمونه‌ها که با نرخ رویداد
 *    عوض می‌شود). کند = پررنگ، تند = کم‌رنگ، با منحنی نرم.
 * ۳) سندهای قدیمی بدون timestamp: همان سرعت، با فرض ۸ms برای هر نمونه.
 */
function pressuresOf(stroke: PenStroke): number[] {
  const points = stroke.points;
  const n = points.length;
  if (!n) return [];
  if (n === 1) return [0.9];

  const raw = points.map((p) => p.p);
  const uniform = raw.every((v) => Math.abs(v - 0.5) < UNIFORM_EPSILON);

  if (!uniform) {
    /* فشار واقعی: بازکردن بازهٔ مفید + منحنی + صاف‌سازی دوطرفه */
    const expanded = raw.map((v) => Math.pow(clamp01((v - 0.03) / 0.78), 0.86));
    const forward = new Array<number>(n);
    let prev = expanded[0]!;
    for (let i = 0; i < n; i += 1) {
      /* حمله تند (۰٫۶۵ وزن نمونهٔ تازه) تا فشار واقعی از دست نرود */
      prev = i === 0 ? expanded[0]! : prev * 0.35 + expanded[i]! * 0.65;
      forward[i] = prev;
    }
    const out = new Array<number>(n);
    let next = forward[n - 1]!;
    for (let i = n - 1; i >= 0; i -= 1) {
      next = i === n - 1 ? forward[i]! : next * 0.45 + forward[i]! * 0.55;
      out[i] = next;
    }
    return out;
  }

  /* فشار ساختگی از سرعت: v = |Δp| / Δt (واحد صفحه بر میلی‌ثانیه) */
  const vel = new Array<number>(n).fill(0);
  for (let i = 1; i < n; i += 1) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    const dt = typeof a.t === 'number' && typeof b.t === 'number'
      ? Math.max(1, b.t - a.t)
      : ASSUMED_SAMPLE_MS;
    vel[i] = dist / dt;
  }
  vel[0] = vel[1] ?? 0;
  /* سرعت هم صاف می‌شود: یک رویداد پرت نباید یک برجستگی روی خط بگذارد */
  for (let i = 0; i < n; i += 1) {
    vel[i] = (vel[Math.max(0, i - 1)]! + vel[i]! * 2 + vel[Math.min(n - 1, i + 1)]!) / 4;
  }
  return vel.map((v) => 1 - 0.86 * smoothstep(clamp01((v - SPEED_SLOW) / (SPEED_FAST - SPEED_SLOW))));
}

/**
 * نازک‌شدن دو سر stroke — جوهر واقعی با نوک نازک شروع می‌شود، در میانه
 * به ضخامت کامل می‌رسد و با نوک نازک تمام می‌شود. طول ناحیهٔ نازک به طول
 * قوس و ضخامت خط بسته است، پس خط کوتاه و خط بلند هر دو طبیعی می‌مانند.
 */
function taperEnds(widths: number[], points: PenPoint[], base: number, strength: number): void {
  const n = widths.length;
  if (n < 4) return;
  const s = new Array<number>(n);
  s[0] = 0;
  for (let i = 1; i < n; i += 1) {
    s[i] = s[i - 1]! + Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.y - points[i - 1]!.y);
  }
  const total = s[n - 1]!;
  if (total < 10) return;
  const len = Math.min(total * 0.22, 5 + base * 3.4);
  if (len < 1.5) return;
  /* شدت نازک‌شدن با «حساسیت» کاربر زیاد می‌شود، ولی هرگز به صفر نمی‌رسد */
  const fade = Math.min(0.6, 0.22 + 0.38 * strength);
  for (let i = 0; i < n; i += 1) {
    const head = smoothstep(clamp01(s[i]! / len));
    const tail = smoothstep(clamp01((total - s[i]!) / len));
    const env = 1 - fade * (1 - Math.min(head, tail));
    widths[i] = Math.max(base * 0.18, widths[i]! * env);
  }
}

/** ضخامت هر نقطه؛ factor فشار با «حساسیت» کاربر مخلوط می‌شود.

    هایلایتر (و نشانگر نوری) همیشه ضخامت یکنواخت دارند: نوک تخت و ضخامت
    ثابت همان چیزی است که این ابزارها را می‌سازد؛ فشار قلم روی آن‌ها اثر
    ندارد تا خط‌کشی روی متن ناهموار نشود. */
function widthsOf(stroke: PenStroke, pressure: StrokePressure): number[] {
  const base = Math.max(0.6, stroke.width);
  const n = stroke.points.length;
  if (!n) return [];
  const flat = stroke.tool === 'highlighter' || stroke.tool === 'laser';
  if (!pressure.enabled || flat || n < 2) return new Array<number>(n).fill(base);
  const strength = clamp01(pressure.strength);
  if (strength < 0.02) return new Array<number>(n).fill(base);

  const widths = pressuresOf(stroke).map((p) => {
    /* منحنی ملایم: لمس سبک خیلی نازک، فشار کامل حداکثر — و «حساسیت»
       کاربر دامنه را کم/زیاد می‌کند (۰ = یکنواخت) */
    const factor = MIN_FACTOR + (MAX_FACTOR - MIN_FACTOR) * Math.pow(clamp01(p), 1.12);
    return Math.max(base * 0.24, base * (1 + (factor - 1) * strength));
  });
  smoothWidths(widths);
  smoothWidths(widths);
  taperEnds(widths, stroke.points, base, strength);
  return widths;
}

/** روبان: مرز بیرونی خط با ضخامت متغیر */
function ribbon(points: PenStroke['points'], widths: number[]): string {
  const first = points[0];
  if (!first) return '';
  const left: Array<[number, number]> = [];
  const right: Array<[number, number]> = [];

  for (let i = 0; i < points.length; i += 1) {
    const p = points[i]!;
    const prev = points[i - 1] ?? p;
    const next = points[i + 1] ?? p;
    let tx = next.x - prev.x;
    let ty = next.y - prev.y;
    const len = Math.hypot(tx, ty) || 1;
    tx /= len;
    ty /= len;
    const half = Math.max(0.3, widths[i] ?? 1) / 2;
    left.push([p.x - ty * half, p.y + tx * half]);
    right.push([p.x + ty * half, p.y - tx * half]);
  }

  const n = (v: number) => Math.round(v * 10) / 10;
  let d = `M ${n(left[0]![0])} ${n(left[0]![1])}`;
  for (let i = 1; i < left.length; i += 1) d += ` L ${n(left[i]![0])} ${n(left[i]![1])}`;
  for (let i = right.length - 1; i >= 0; i -= 1) d += ` L ${n(right[i]![0])} ${n(right[i]![1])}`;
  return `${d} Z`;
}

function capsOf(points: PenStroke['points'], widths: number[]): InkGeometry['caps'] {
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) return [];
  return [
    { x: first.x, y: first.y, r: Math.max(0.3, widths[0] ?? 1) / 2 },
    { x: last.x, y: last.y, r: Math.max(0.3, widths[widths.length - 1] ?? 1) / 2 },
  ];
}

/* ════════════════════════════════════════════════════════════════════════
   تشخیص شکل بسته — «مربع و مستطیل به‌جای دایره»

   نسخهٔ قبلی فقط نسبت عرض/ارتفاع را می‌سنجید: هر حلقهٔ نزدیک به مربع را
   «بیضی» می‌کرد (پس مربع و مستطیلِ کم‌اختلاف دایره درمی‌آمدند) و حلقهٔ
   ناقص‌بسته را هم اصلاً تشخیص نمی‌داد.

   اینجا سه سنجهٔ هندسی سنجیده می‌شود:
     ۱) بسته‌بودن: فاصلهٔ دو سرِ خط + پوشش زاویه‌ای حول مرکز (≈۳۶۰°). خطِ
        رفت‌وبرگشتی پوشش زاویه‌ای نزدیک صفر دارد، پس دیگر با حلقه اشتباه
        نمی‌شود؛ در عوض حلقهٔ ناقص‌بسته (تا ۳۰٪ فاصله) پذیرفته می‌شود.
     ۲) مستطیل‌بودن: خط با لبه‌های کادرِ چرخیده سازگار است.
     ۳) بیضی‌بودن: خط پیرامون بیضی با خطای شعاعی کم می‌ماند.
   ════════════════════════════════════════════════════════════════════════ */

export function detectClosedShape(points: PenPoint[]): 'ellipse' | 'rect' | null {
  const n = points.length;
  if (n < 10) return null;
  const first = points[0]!;
  const last = points[n - 1]!;

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  let perimeter = 0;
  for (let i = 0; i < n; i += 1) {
    const p = points[i]!;
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
    const prev = points[i - 1];
    if (prev) perimeter += Math.hypot(p.x - prev.x, p.y - prev.y);
  }
  const w = maxX - minX;
  const h = maxY - minY;
  const span = Math.max(w, h);
  if (span < 24 || Math.min(w, h) < 8) return null;

  /* ۱) بسته‌بودن — دو سر نزدیک + دور کامل حول مرکز */
  const gap = Math.hypot(last.x - first.x, last.y - first.y);
  if (gap > Math.max(span * 0.3, perimeter * 0.2)) return null;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  let sweep = 0;
  let prevAngle = Math.atan2(first.y - cy, first.x - cx);
  for (let i = 1; i < n; i += 1) {
    const p = points[i]!;
    const a = Math.atan2(p.y - cy, p.x - cx);
    let d = a - prevAngle;
    if (d > Math.PI) d -= Math.PI * 2;
    else if (d < -Math.PI) d += Math.PI * 2;
    sweep += d;
    prevAngle = a;
  }
  if (Math.abs(sweep) < Math.PI * 1.55) return null;

  const fit = closedShapeFit(points);
  if (!fit || fit.coverage > 1.08) return null;
  if (fit.coverage >= 0.81 && fit.boxError <= 0.13 && fit.boxError + 0.018 < fit.ovalError) return 'rect';
  if (fit.ovalError <= 0.19 && fit.ovalError <= fit.boxError + 0.025) return 'ellipse';
  return null;
}

// Fit in the tightest rotated bounding box so a slightly tilted square
// contributes the same edge and corner evidence as an upright one.
function closedShapeFit(points: PenPoint[]) {
  let best = { area: Infinity, cos: 1, sin: 0, left: 0, top: 0, width: 0, height: 0 };
  for (let degrees = 0; degrees < 90; degrees += 5) {
    const radians = degrees * Math.PI / 180;
    const cos = Math.cos(radians), sin = Math.sin(radians);
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    for (const point of points) {
      const x = point.x * cos + point.y * sin;
      const y = point.y * cos - point.x * sin;
      left = Math.min(left, x); right = Math.max(right, x);
      top = Math.min(top, y); bottom = Math.max(bottom, y);
    }
    const width = right - left, height = bottom - top;
    const area = width * height;
    if (area < best.area) best = { area, cos, sin, left, top, width, height };
  }
  if (best.width < 8 || best.height < 8) return null;
  const normalized = points.map(({ x, y }) => ({
    x: 2 * (x * best.cos + y * best.sin - best.left) / best.width - 1,
    y: 2 * (y * best.cos - x * best.sin - best.top) / best.height - 1,
  }));
  let length = 0, twiceArea = 0, boxError = 0, ovalError = 0;
  for (let i = 1; i < normalized.length; i++) {
    const a = normalized[i - 1]!, b = normalized[i]!;
    const dx = b.x - a.x, dy = b.y - a.y;
    const weight = Math.hypot(dx, dy);
    if (weight < 1e-6) continue;
    length += weight;
    twiceArea += a.x * b.y - b.x * a.y;
    // Weight by distance travelled. Repeated samples during the hold
    // should contribute nothing to the fit.
    for (const fraction of [1 / 6, 1 / 2, 5 / 6]) {
      const x = a.x + dx * fraction, y = a.y + dy * fraction;
      boxError += Math.abs(1 - Math.max(Math.abs(x), Math.abs(y))) * weight / 3;
      ovalError += Math.abs(1 - Math.hypot(x, y)) * weight / 3;
    }
  }
  if (!length) return null;
  const first = normalized[0]!, last = normalized[normalized.length - 1]!;
  twiceArea += last.x * first.y - first.x * last.y;
  return { boxError: boxError / length, ovalError: ovalError / length, coverage: Math.abs(twiceArea) / 8 };
}

export function inkPaint(stroke: PenStroke) {
  const snapshot = stroke.rendering?.version === 1 ? stroke.rendering : undefined;
  const pressure = snapshot
    ? { enabled: snapshot.pressureEnabled === true, strength: Number.isFinite(snapshot.pressureStrength) ? clamp01(snapshot.pressureStrength) : 0 }
    : { enabled: true, strength: 0.7 };
  const strength = snapshot && Number.isFinite(snapshot.smoothing) ? Math.min(0.6, Math.max(0, snapshot.smoothing)) : 0;
  const widths = widthsOf(stroke, pressure);
  const points = strength ? stroke.points.map((point, index, list) => {
    const before = list[index - 1], after = list[index + 1];
    if (!before || !after) return point;
    return {
      ...point,
      x: point.x + (((before.x + after.x) / 2) - point.x) * strength,
      y: point.y + (((before.y + after.y) / 2) - point.y) * strength,
    };
  }) : stroke.points;
  if (snapshot && stroke.tool === 'pencil') {
    for (let i = 0; i < widths.length; i++) {
      const point = points[i]!;
      widths[i] = widths[i]! * (0.93 + 0.07 * Math.cos(point.x * 2.9 + point.y * 1.7));
    }
  }
  return { points, widths };
}

export function strokeGeometry(stroke: PenStroke): InkGeometry | null {
  if (!stroke.points.length || stroke.shape) return null;
  const { points, widths } = inkPaint(stroke);
  const flat = stroke.tool === 'highlighter';
  return {
    d: ribbon(points, widths),
    caps: flat && (!stroke.rendering || points.length > 1) ? [] : capsOf(points, widths),
    blend: flat ? 'multiply' : 'normal',
  };
}
