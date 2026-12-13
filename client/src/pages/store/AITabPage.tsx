import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '@/store/StoreProvider';
import { ACCENT, AiSheetArt, PlanStrip } from '@/components/store/StoreBits';
import { CheckIcon, StarsIcon } from '@/components/icons';

/* ════════════════════════════════════════════════════════════════════════
   تب هوش مصنوعی
   ۱) هیرو تیره + کلید دورهٔ پرداخت (ماهانه/سالانه)
   ۲) نوار سه‌سطحی: رایگان · پرو (کارت مرکزی) · بستهٔ اعتبار
   ۳) جعبهٔ ۱۱ قابلیت هوشمند + پیش‌نمایش «قبل / بعد»
   ════════════════════════════════════════════════════════════════════════ */

const CAPABILITIES = [
  'خلاصه‌سازی',
  'اصلاح نگارشی',
  'نکات امتحانی',
  'طراحی سوال',
  'فلش‌کارت',
  'ساخت جدول',
  'ساده‌سازی',
  'حرفه‌ای‌سازی',
  'نکات کلیدی',
  'ادامه متن',
  'ساختاردهی',
] as const;

const BEFORE_AFTER: Record<string, { before: string; after: string }> = {
  'خلاصه‌سازی': {
    before: 'قلب در قفسهٔ سینه قرار دارد و با انقباض خود خون را در سراسر بدن به گردش در می‌آورد.',
    after: 'قلب در قفسهٔ سینه است و با انقباض، خون را در بدن گردش می‌دهد.',
  },
  'اصلاح نگارشی': {
    before: 'این جزوه بسیار مفید می‌باشد و ما از آن استفاده می‌کنیم.',
    after: 'این جزوه بسیار مفید است و آن را به‌کار می‌بریم.',
  },
  'نکات امتحانی': {
    before: 'برای امتحان، فصل‌های دو و سه را بخوانید.',
    after: 'نکته: فصل ۲ (آناتومی) و ۳ (فیزیولوژی) بیشترین بارم را دارند.',
  },
  'طراحی سوال': {
    before: 'جزوه‌ای بدون تمرین و پرسش دارید.',
    after: 'پرسش ۱: اجزای اصلی سلول را نام ببرید. پرسش ۲: نقش میتوکندری ...',
  },
  'فلش‌کارت': {
    before: 'میتوکندری: تولید انرژی سلول (ATP)',
    after: 'روی کارت: میتوکندری  ←  پشت: ATP · تنفس سلولی',
  },
  'ساخت جدول': {
    before: 'مقایسهٔ سلول پروکاریوت و یوکاریوت در متن آمده بود.',
    after: '| ویژگی | پروکاریوت | یوکاریوت |  —  هسته، ریبوزوم، ...',
  },
  'ساده‌سازی': {
    before: 'فرایند فسفریلاسیون اکسیداتیو در غشای داخلی میتوکندری رخ می‌دهد.',
    after: 'ساخت انرژی در میتوکندری انجام می‌شود.',
  },
  'حرفه‌ای‌سازی': {
    before: 'قلب خون را پمپ می‌کند و ما آن را مطالعه کردیم.',
    after: 'قلب با انقباض ریتمیک، خون را در گردش خون پمپ می‌کند.',
  },
  'نکات کلیدی': {
    before: 'فصل دوم دربارهٔ دستگاه گردش خون است.',
    after: 'کلیدواژه‌ها: دهلیز، بطن، سیستول، دیاستول، برون‌ده قلبی.',
  },
  'ادامه متن': {
    before: 'دستگاه گردش خون از قلب ...',
    after: 'دستگاه گردش خون از قلب، رگ‌ها و خون تشکیل شده است.',
  },
  'ساختاردهی': {
    before: 'متن پراکنده با عنوان‌های نامنظم.',
    after: 'ساختار: مقدمه ← آناتومی قلب ← گردش خون ← خلاصه و مرور.',
  },
};

export default function AITabPage() {
  const { products, formatToman } = useStore();
  const navigate = useNavigate();
  const [cycle, setCycle] = useState<'monthly' | 'yearly'>('monthly');
  const [capability, setCapability] = useState<string>('خلاصه‌سازی');

  const aiProducts = useMemo(() => {
    const plans = products.filter((product) => product.category === 'ai_plan');
    const credits = products.filter((product) => product.category === 'ai_credit');
    const pro = plans.find(
      (plan) => plan.subCategory === 'پرو' && plan.billingCycle === cycle
    );
    const free = plans.find((plan) => plan.priceToman === 0);
    return { pro, free, credits };
  }, [products, cycle]);

  const strip = useMemo(() => {
    const byFeature: typeof products = [];
    if (aiProducts.free) byFeature.push(aiProducts.free);
    if (aiProducts.pro) byFeature.push(aiProducts.pro);
    byFeature.push(...aiProducts.credits);
    return byFeature;
  }, [aiProducts]);

  const diff = BEFORE_AFTER[capability] ?? BEFORE_AFTER['خلاصه‌سازی'];

  return (
    <>
      {/* ── هیرو + کلید دوره ─────────────────────────────────────────── */}
      <section className="overflow-hidden rounded-2xl bg-ink-900 text-white shadow-card dark:bg-surface-2">
        <div className="flex flex-col gap-6 p-5 sm:p-6 md:flex-row md:items-center">
          <div className="hidden h-40 shrink-0 md:block">
            <AiSheetArt />
          </div>
          <div className="min-w-0 grow">
            <p className="flex items-center gap-1.5 text-[0.6875rem] font-medium text-white/70">
              <StarsIcon className="h-3.5 w-3.5" style={{ color: '#7cc8e8' }} aria-hidden="true" />
              دستیار مطالعه
            </p>
            <h1 className="mt-1.5 text-xl font-extrabold tracking-tight">هوش مصنوعی پرشین‌نوت</h1>
            <p className="mt-1.5 max-w-xl text-[0.8125rem] leading-6 text-white/75">
              دستیار هوشمند مطالعه و جزوه‌نویسی شما — با یک کلیک از متن جزوه، خلاصه، سوال، جدول و فلش‌کارت بسازید.
            </p>

            <div className="mt-4 inline-flex items-center rounded-lg bg-white/10 p-0.5">
              {(['monthly', 'yearly'] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setCycle(option)}
                  aria-pressed={cycle === option}
                  className={`min-h-8 rounded-md px-3 text-[0.6875rem] font-semibold transition-colors ${
                    cycle === option ? 'bg-white text-ink-900' : 'text-white/70 hover:text-white'
                  }`}
                >
                  {option === 'monthly' ? 'ماهانه' : 'سالانه'}
                </button>
              ))}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => navigate('/subscription')}
                className="flex min-h-9 items-center rounded-lg bg-accent-600 px-3.5 text-[0.75rem] font-semibold text-white transition-colors hover:bg-accent-700"
              >
                فعال‌سازی رایگان
              </button>
              <button
                type="button"
                onClick={() => navigate('/subscription')}
                className="flex min-h-9 items-center rounded-lg bg-white/10 px-3.5 text-[0.75rem] font-semibold text-white transition-colors hover:bg-white/15"
              >
                {cycle === 'monthly' ? 'ارتقا به پرو' : 'پرو سالانه — دو ماه هدیه'}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ── نوار سه‌سطحی ───────────────────────────────────────────────── */}
      <section className="rounded-2xl bg-white p-4 shadow-card dark:bg-surface-2 sm:p-5">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[0.9375rem] font-bold tracking-tight text-ink-900 dark:text-ink-100">
            طرح‌های اشتراک
          </h2>
          <p className="text-[0.6875rem] text-ink-500 dark:text-ink-400">
            {cycle === 'monthly' ? 'پرداخت ماهانه — هر زمان قابل لغو' : 'پرداخت سالانه — بهترین ارزش'}
          </p>
        </div>
        <PlanStrip products={strip} onSelectPlan={() => navigate('/subscription')} />
      </section>

      {/* ── ۱۱ قابلیت + پیش‌نمایش قبل/بعد ────────────────────────────────── */}
      <section className="rounded-2xl bg-white p-4 shadow-card dark:bg-surface-2 sm:p-5">
        <h2 className="mb-3 text-[0.9375rem] font-bold tracking-tight text-ink-900 dark:text-ink-100">
          ۱۱ قابلیت هوشمند مطالعه
        </h2>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex flex-wrap content-start gap-1.5">
            {CAPABILITIES.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setCapability(item)}
                aria-pressed={capability === item}
                className={`min-h-8 rounded-full px-3 text-[0.6875rem] font-medium transition-colors ${
                  capability === item
                    ? 'bg-ink-900 text-white dark:bg-white dark:text-ink-900'
                    : 'bg-surface-2 text-ink-600 hover:bg-surface-3 dark:bg-surface-3 dark:text-ink-300'
                }`}
              >
                {item}
              </button>
            ))}
          </div>

          <div className="rounded-xl bg-ink-50 p-3 dark:bg-surface-1">
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="rounded-lg bg-white p-2.5 shadow-ring dark:bg-surface-3">
                <p className="text-[0.5625rem] font-semibold text-ink-400 dark:text-ink-500">قبل</p>
                <p className="mt-1 text-[0.6875rem] leading-5 text-ink-600 line-through decoration-ink-300 dark:text-ink-300">
                  {diff.before}
                </p>
              </div>
              <div className="rounded-lg bg-white p-2.5 shadow-ring dark:bg-surface-3">
                <p className="flex items-center gap-1 text-[0.5625rem] font-semibold" style={{ color: ACCENT }}>
                  <CheckIcon className="h-3 w-3" aria-hidden="true" />
                  بعد
                </p>
                <p className="mt-1 text-[0.6875rem] leading-5 text-ink-800 dark:text-ink-100">
                  {diff.after}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('/editor/new')}
              className="mt-2.5 min-h-9 w-full rounded-lg bg-accent-600 px-3 text-[0.75rem] font-semibold text-white transition-colors hover:bg-accent-700"
            >
              اعمال تغییرات در جزوه
            </button>
            <p className="mt-2 text-center text-[0.625rem] text-ink-400 dark:text-ink-500">
              پیش‌نمایش زنده با محتوای واقعی جزوه
            </p>
          </div>
        </div>
      </section>

      {/* بستهٔ اعتبار — price row */}
      {aiProducts.credits.length > 0 && (
        <section className="rounded-2xl bg-white p-4 shadow-card dark:bg-surface-2 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-[0.9375rem] font-bold tracking-tight text-ink-900 dark:text-ink-100">
                بستهٔ اعتبار
              </h2>
              <p className="mt-0.5 text-[0.6875rem] text-ink-500 dark:text-ink-400">
                پرداخت مصرفی — بدون اشتراک ماهانه
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {aiProducts.credits.map((credit) => (
                <div key={credit._id} className="flex items-center gap-2">
                  <div>
                    <p className="text-[0.75rem] font-semibold text-ink-900 dark:text-ink-100">
                      {credit.titleFa}
                    </p>
                    <p className="text-[0.6875rem] tabular-nums text-ink-500 dark:text-ink-400">
                      {formatToman(credit.priceToman)}
                    </p>
                  </div>
                </div>
              ))}
              <button
                type="button"
                onClick={() => navigate('/subscription')}
                className="min-h-9 rounded-lg bg-accent-600 px-3 text-[0.75rem] font-semibold text-white transition-colors hover:bg-accent-700"
              >
                خرید بسته
              </button>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
