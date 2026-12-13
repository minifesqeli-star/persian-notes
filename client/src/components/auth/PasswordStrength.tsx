/**
 * نمایشگر قدرت رمز — نسخهٔ فشردهٔ تک‌خطی:
 * فقط یک نوار باریک + برچسب سطح، بدون چک‌لیست (متن زیر باکس را شلوغ نمی‌کند).
 * قواعد سرور دست‌نخورده می‌مانند؛ این صرفاً یک نشانگر بصری زنده است.
 */
const RULES = [
  (v: string) => v.length >= 8,
  (v: string) => v.length >= 12,
  (v: string) => /[a-z]/.test(v) && /[A-Z]/.test(v),
  (v: string) => /[\d\W_]/.test(v),
] as const;

const LEVELS = [
  { label: 'ضعیف', bar: 'bg-red-400', text: 'text-red-500 dark:text-red-400' },
  { label: 'ضعیف', bar: 'bg-orange-400', text: 'text-orange-500 dark:text-orange-400' },
  { label: 'متوسط', bar: 'bg-amber-400', text: 'text-amber-600 dark:text-amber-400' },
  { label: 'خوب', bar: 'bg-emerald-400', text: 'text-emerald-600 dark:text-emerald-400' },
  { label: 'عالی', bar: 'bg-emerald-500', text: 'text-emerald-600 dark:text-emerald-400' },
];

export function PasswordStrength({ value }: { value: string }) {
  if (!value) return null;

  const score = RULES.filter((r) => r(value)).length; // 0..4
  const level = LEVELS[Math.min(score, LEVELS.length - 1)];
  const filled = Math.max(1, score);

  return (
    <div className="flex items-center gap-2.5" aria-live="polite">
      {/* the four segments carry flex-1: without it they are empty spans with
          zero width and the meter renders as a lone label */}
      <div className="flex h-1 grow gap-1" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            className={`h-full flex-1 rounded-full transition-colors duration-200 ${
              i < filled ? level.bar : 'bg-ink-200 dark:bg-white/10'
            }`}
          />
        ))}
      </div>
      <span className={`shrink-0 text-[0.6875rem] font-semibold ${level.text}`}>{level.label}</span>
    </div>
  );
}
