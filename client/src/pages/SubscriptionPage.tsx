import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AltArrowDownIcon, BillIcon, BoltIcon, CoinsIcon, CrownIcon, GiftIcon, InfoCircleIcon, RefreshIcon, ShieldCheckIcon, StarsIcon, UsersGroupRoundedIcon, VerifiedCheckIcon, WalletIcon } from '@/components/icons';
import { api, ApiRequestError } from '@/api/client';
import { Badge, Button, Card, EmptyState, Modal, Spinner } from '@/components/ui';
import { faDigits, formatDate } from '@/utils/fa';

/* ════════════════════════════════════════════════════════════════════════
   اشتراک‌ها و کیف پول

   Structure:
     • یک معرفی کوتاه + وضعیت فعلی (compact)
     • سه تب: اشتراک‌ها / کیف پول / مصرف API
     • کارت پلن‌ها → مقایسه → checkout

   Everything rendered here comes from the API:
     GET  /subscription/plans      واقعی‌ترین منبع پلن‌ها و قیمت‌ها
     GET  /subscription/my         وضعیت authoritative اشتراک/کیف پول/مصرف
     POST /subscription/quote      قیمت نهایی سمت سرور (کد تخفیف)
     POST /subscription/orders     ایجاد سفارش (پرداخت هرگز در کلاینت تأیید نمی‌شود)
   هیچ قیمت یا تخفیفی در این فایل محاسبه نمی‌شود؛ فقط نمایش داده می‌شود.
   ════════════════════════════════════════════════════════════════════════ */

interface Plan {
  _id: string;
  name: string;
  slug: string;
  description: string;
  priceTomans: number;
  interval: string;
  target: string;
  maxMembers: number;
  initialCoins: number;
  monthlyApiTokens: number;
  features: string[];
  accentColor: string;
  sortOrder: number;
}

interface SubscriptionView {
  id: string;
  plan: Plan;
  status: 'active' | 'cancelled';
  startDate: string;
  endDate: string;
  autoRenew: boolean;
  daysLeft: number;
  paidAmount: number;
  couponCode: string | null;
  cancelledButActive: boolean;
}

interface PendingOrder {
  id: string;
  orderNumber: string;
  kind: 'purchase' | 'renewal';
  status: string;
  plan: { slug: string; name: string; interval: string };
  payableAmount: number;
  baseAmount: number;
  discountAmount: number;
  couponCode: string | null;
  createdAt: string;
}

interface PaymentInfo {
  mode: 'manual' | 'sandbox';
  instructions: string;
  instant: boolean;
}

interface MyState {
  subscription: SubscriptionView | null;
  currentPlan: { slug: string; name: string; monthlyApiTokens: number; priceTomans: number; interval: string; features: string[] } | null;
  isPaid: boolean;
  wallet: { balance: number; totalEarned: number; totalSpent: number };
  apiUsage: { monthlyTokensUsed: number; monthlyRequestCount: number; monthlyLimit: number; usagePercent: number };
  pendingOrders: PendingOrder[];
  payment: PaymentInfo;
}

interface Quote {
  plan: { slug: string; name: string; interval: string; priceTomans: number };
  baseAmount: number;
  discountAmount: number;
  payableAmount: number;
  coupon: { code: string; discountType: 'percent' | 'fixed'; discountValue: number } | null;
}

interface OrderResult {
  order: PendingOrder;
  payment: PaymentInfo;
  activated: boolean;
  message: string;
}

interface CoinTx {
  id: string;
  type: string;
  amount: number;
  balanceAfter: number;
  description: string;
  createdAt: string;
}

interface UsageSummary {
  plan: { name: string | null; slug: string | null; isPaid: boolean };
  month: { totalTokens: number; promptTokens: number; completionTokens: number; coinCost: number; requests: number; limit: number; remaining: number; usagePercent: number };
  today: { totalTokens: number; requests: number };
  allTime: { totalTokens: number; requests: number };
}

interface UsageRecord {
  id: string;
  action: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  createdAt: string;
}

type Tab = 'plans' | 'wallet' | 'usage';

const INTERVAL_LABELS: Record<string, string> = {
  monthly: 'ماهانه',
  quarterly: '۳ ماهه',
  yearly: 'سالانه',
  lifetime: 'مادام‌العمر',
};

const TX_LABELS: Record<string, string> = {
  earn: 'دریافت کوین',
  spend: 'مصرف کوین',
  refund: 'بازگشت کوین',
  admin_grant: 'هدیه مدیر',
  subscription_bonus: 'هدیه اشتراک',
};

const ACTION_LABELS: Record<string, string> = {
  proofread: 'اصلاح نگارشی',
  professionalize: 'حرفه‌ای‌سازی',
  summarize: 'خلاصه‌سازی',
  simplify: 'ساده‌سازی',
  key_points: 'نکات کلیدی',
  exam_points: 'نکات امتحانی',
  questions: 'سوال‌سازی',
  flashcards: 'فلش‌کارت',
  table: 'جدول',
  continue: 'ادامه متن',
  structure: 'ساختاردهی',
};

const num = (n: number | undefined | null) => faDigits((n ?? 0).toLocaleString('en-US'));

function toman(n: number) {
  if (!n) return 'رایگان';
  return `${num(n)} تومان`;
}

function formatDay(iso: string | Date | null | undefined) {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('fa-IR', { year: 'numeric', month: 'long', day: 'numeric' }).format(new Date(iso));
  } catch {
    return '—';
  }
}

/** a stable idempotency key per checkout attempt */
function newKey() {
  return `co-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export default function SubscriptionPage() {
  const [tab, setTab] = useState<Tab>('plans');
  const [plans, setPlans] = useState<Plan[]>([]);
  const [my, setMy] = useState<MyState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [checkoutSlug, setCheckoutSlug] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [p, s] = await Promise.all([
        api<{ plans: Plan[]; payment: PaymentInfo }>('/subscription/plans'),
        api<MyState>('/subscription/my'),
      ]);
      setPlans(p.plans);
      setMy(s);
      setLoadError('');
    } catch (e) {
      setLoadError((e as Error).message || 'بارگذاری اطلاعات اشتراک انجام نشد.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const sub = my?.subscription ?? null;
  const activePlanSlug = sub?.plan.slug ?? null;
  const pendingOrder = my?.pendingOrders?.[0] ?? null;
  const payment = my?.payment ?? { mode: 'manual', instructions: '', instant: false };

  const checkoutPlan = useMemo(
    () => plans.find((p) => p.slug === checkoutSlug) ?? null,
    [plans, checkoutSlug]
  );

  /* یک پلن با قیمت > 0 و بدون اشتراک فعال دیگر قابل خرید است */
  const planState = (plan: Plan) => {
    if (plan.priceTomans <= 0) return 'free' as const;
    if (activePlanSlug === plan.slug) return 'current' as const;
    if (sub && !sub.cancelledButActive) return 'blocked' as const;
    if (pendingOrder) return 'waiting' as const;
    return 'buyable' as const;
  };

  const openCheckout = (slug: string) => setCheckoutSlug(slug);

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Spinner className="h-7 w-7 text-accent-600" />
      </div>
    );
  }

  if (loadError && !my) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <Card className="p-6 text-center">
          <p className="text-sm text-red-600 dark:text-red-400">{loadError}</p>
          <Button className="mt-4" onClick={() => load()}>
            تلاش دوباره
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 pt-6 sm:px-6">
      {/* ─── معرفی + وضعیت فعلی ─────────────────────────────────────── */}
      <header className="mb-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-xl font-extrabold tracking-tight text-ink-900 dark:text-ink-100">
              اشتراک‌ها
            </h1>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-ink-500 dark:text-ink-400">
              اشتراک، سقف مصرف هوش مصنوعی، کوین هدیه و امکانات گروهی را یک‌جا در اختیار شما می‌گذارد.
              پلن‌ها را مقایسه کنید و پلنی را بردارید که با میزان استفاده شما می‌خواند.
            </p>
          </div>
        </div>
      </header>

      <StatusStrip my={my} onRenew={() => sub && openCheckout(sub.plan.slug)} />

      {pendingOrder && (
        <div className="mb-5">
          <PendingPaymentCard
            order={pendingOrder}
            payment={payment}
            onRefresh={load}
            onCancel={async () => {
              await api(`/subscription/orders/${pendingOrder.id}/cancel`, { method: 'POST', body: {} });
              await load();
            }}
          />
        </div>
      )}

      {/* ─── تب‌ها ──────────────────────────────────────────────────── */}
      <nav className="mb-6 flex gap-1 rounded-xl bg-ink-100/80 p-1 dark:bg-surface-2" aria-label="بخش‌های اشتراک">
        {(
          [
            ['plans', 'اشتراک‌ها', CrownIcon],
            ['wallet', 'کیف پول', WalletIcon],
            ['usage', 'مصرف API', BoltIcon],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            aria-current={tab === key ? 'page' : undefined}
            className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
              tab === key
                ? 'bg-white text-ink-900 pn-shadow-border dark:bg-surface-1 dark:text-ink-100'
                : 'text-ink-500 hover:text-ink-800 dark:text-ink-400 dark:hover:text-ink-200'
            }`}
          >
            <Icon size={16} aria-hidden="true" /> {label}
          </button>
        ))}
      </nav>

      {tab === 'plans' && (
        <PlansTab
          plans={plans}
          planState={planState}
          payment={payment}
          onSelect={openCheckout}
          currentSlug={activePlanSlug}
        />
      )}

      {tab === 'wallet' && <WalletTab wallet={my?.wallet} />}
      {tab === 'usage' && <UsageTab summaryFallback={my?.apiUsage} />}

      {checkoutPlan && (
        <CheckoutModal
          plan={checkoutPlan}
          my={my}
          payment={payment}
          isRenewal={activePlanSlug === checkoutPlan.slug}
          onClose={() => setCheckoutSlug(null)}
          onDone={async () => {
            await load();
          }}
        />
      )}
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════
   وضعیت فعلی — compact, not a dashboard
   ════════════════════════════════════════════════════════════════════════ */

function StatusStrip({ my, onRenew }: { my: MyState | null; onRenew: () => void }) {
  const sub = my?.subscription ?? null;
  const usage = my?.apiUsage;
  const planName = sub?.plan.name ?? my?.currentPlan?.name ?? 'رایگان';

  return (
    <Card className="mb-5 p-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <div className="flex items-center gap-1.5 text-xs text-ink-500 dark:text-ink-400">
            <CrownIcon size={16} aria-hidden="true" /> پلن فعلی
          </div>
          <div className="mt-1 flex items-center gap-2">
            <span className="text-base font-bold text-ink-900 dark:text-ink-100">{planName}</span>
            {sub ? (
              <Badge tone={sub.cancelledButActive ? 'ship' : 'develop'}>
                {sub.cancelledButActive ? 'لغو شده' : 'فعال'}
              </Badge>
            ) : (
              <Badge>پیش‌فرض</Badge>
            )}
          </div>
          <p className="mt-1 text-xs text-ink-500 dark:text-ink-400">
            {sub
              ? sub.cancelledButActive
                ? `تا ${formatDay(sub.endDate)} دسترسی دارید (تمدید لغو شده)`
                : `${sub.daysLeft} روز باقی‌مانده · تا ${formatDay(sub.endDate)}`
              : 'بدون اشتراک پرداختی'}
          </p>
          {sub && !sub.cancelledButActive && (
            <button
              type="button"
              onClick={onRenew}
              className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-accent-700 hover:underline dark:text-accent-300"
            >
              <RefreshIcon size={14} aria-hidden="true" /> تمدید اشتراک
            </button>
          )}
        </div>

        <div>
          <div className="flex items-center gap-1.5 text-xs text-ink-500 dark:text-ink-400">
            <BoltIcon size={16} aria-hidden="true" /> مصرف این ماه
          </div>
          <div className="mt-1 text-base font-bold text-ink-900 dark:text-ink-100">
            {num(usage?.monthlyTokensUsed)} <span className="text-xs font-normal text-ink-400">توکن</span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-ink-100 dark:bg-surface-3">
            <div
              className={`h-full rounded-full ${(usage?.usagePercent ?? 0) >= 90 ? 'bg-red-500' : (usage?.usagePercent ?? 0) >= 70 ? 'bg-amber-500' : 'bg-accent-600'}`}
              style={{ width: `${Math.min(100, usage?.usagePercent ?? 0)}%` }}
            />
          </div>
          <p className="mt-1 text-xs text-ink-500 dark:text-ink-400">از سقف {num(usage?.monthlyLimit)} توکن</p>
        </div>

        <div>
          <div className="flex items-center gap-1.5 text-xs text-ink-500 dark:text-ink-400">
            <CoinsIcon size={16} aria-hidden="true" /> موجودی کوین
          </div>
          <div className="mt-1 text-base font-bold text-ink-900 dark:text-ink-100">{num(my?.wallet.balance)}</div>
          <p className="mt-1 text-xs text-ink-500 dark:text-ink-400">برای مصرف مازاد هوش مصنوعی</p>
        </div>

        <div>
          <div className="flex items-center gap-1.5 text-xs text-ink-500 dark:text-ink-400">
            <StarsIcon size={16} aria-hidden="true" /> وضعیت پرداخت
          </div>
          <div className="mt-1 text-sm font-medium text-ink-800 dark:text-ink-200">
            'دستی — تأیید توسط پشتیبانی'
          </div>
          <p className="mt-1 text-xs text-ink-500 dark:text-ink-400">
            {my?.payment.mode === 'sandbox'
              ? 'اشتراک بلافاصله فعال می‌شود.'
              : 'پس از پرداخت، اشتراک تأیید می‌شود.'}
          </p>
        </div>
      </div>
    </Card>
  );
}

/* ════════════════════════════════════════════════════════════════════════
   سفارش در انتظار پرداخت
   ════════════════════════════════════════════════════════════════════════ */

function PendingPaymentCard({
  order,
  payment,
  onRefresh,
  onCancel,
}: {
  order: PendingOrder;
  payment: PaymentInfo;
  onRefresh: () => Promise<void> | void;
  onCancel: () => Promise<void> | void;
}) {
  const [busy, setBusy] = useState<'refresh' | 'cancel' | null>(null);
  const [err, setErr] = useState('');

  return (
    <div className="rounded-xl bg-amber-50 p-4 dark:bg-amber-950/30">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm font-bold text-amber-800 dark:text-amber-200">
            <BillIcon size={16} aria-hidden="true" /> سفارش در انتظار پرداخت
          </div>
          <p className="mt-1 text-sm text-amber-800/90 dark:text-amber-200/90">
            پلن «{order.plan.name}» — مبلغ {toman(order.payableAmount)} — شماره سفارش{' '}
            <span className="font-mono text-xs" dir="ltr">{order.orderNumber}</span>
          </p>
          <p className="mt-1 text-xs leading-5 text-amber-700 dark:text-amber-300/80">{payment.instructions}</p>
          {err && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{err}</p>}
        </div>
        <div className="flex shrink-0 gap-2">
          <Button
            size="sm"
            onClick={async () => {
              setBusy('refresh');
              setErr('');
              try {
                await onRefresh();
              } catch (e) {
                setErr((e as Error).message);
              } finally {
                setBusy(null);
              }
            }}
            disabled={busy !== null}
          >
            {busy === 'refresh' ? <Spinner /> : <RefreshIcon size={16} aria-hidden="true" />}
            بررسی وضعیت
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={async () => {
              setBusy('cancel');
              setErr('');
              try {
                await onCancel();
              } catch (e) {
                setErr((e as Error).message);
              } finally {
                setBusy(null);
              }
            }}
            disabled={busy !== null}
          >
            لغو سفارش
          </Button>
        </div>
      </div>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════
   تب پلن‌ها + مقایسه
   ════════════════════════════════════════════════════════════════════════ */

function PlansTab({
  plans,
  planState,
  payment,
  onSelect,
  currentSlug,
}: {
  plans: Plan[];
  planState: (plan: Plan) => 'free' | 'current' | 'blocked' | 'waiting' | 'buyable';
  payment: PaymentInfo;
  onSelect: (slug: string) => void;
  currentSlug: string | null;
}) {
  const paidPlans = plans.filter((p) => p.priceTomans > 0);

  return (
    <div className="space-y-10">
      <section aria-labelledby="plans-heading">
        <div className="mb-3 flex items-end justify-between gap-3">
          <div>
            <h2 id="plans-heading" className="text-base font-bold text-ink-900 dark:text-ink-100">
              پلن‌ها
            </h2>
            <p className="mt-0.5 text-xs text-ink-500 dark:text-ink-400">
              قیمت‌ها به تومان و برای کل دوره اعتبار است.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {plans.map((plan) => (
            <PlanCard
              key={plan._id}
              plan={plan}
              state={planState(plan)}
              payment={payment}
              onSelect={onSelect}
              isCurrent={currentSlug === plan.slug}
            />
          ))}
        </div>
      </section>

      <PlanComparison plans={plans} />
    </div>
  );
}

function PlanCard({
  plan,
  state,
  payment,
  onSelect,
  isCurrent,
}: {
  plan: Plan;
  state: 'free' | 'current' | 'blocked' | 'waiting' | 'buyable';
  payment: PaymentInfo;
  onSelect: (slug: string) => void;
  isCurrent: boolean;
}) {
  /* the facts that actually differ between plans — no invented marketing */
  const facts = [
    { icon: BoltIcon, label: `${num(plan.monthlyApiTokens)} توکن هوش مصنوعی در ماه` },
    { icon: CoinsIcon, label: plan.initialCoins > 0 ? `${num(plan.initialCoins)} کوین هدیه` : 'بدون کوین هدیه' },
    plan.maxMembers > 1
      ? { icon: UsersGroupRoundedIcon, label: `گروه کلاسی تا ${num(plan.maxMembers)} نفر` }
      : { icon: UsersGroupRoundedIcon, label: 'یک کاربر' },
  ];

  const cta = (() => {
    switch (state) {
      case 'free':
        return { label: 'پلن پیش‌فرض حساب', disabled: true, hint: 'همه حساب‌ها به‌صورت پیش‌فرض روی این پلن هستند.' };
      case 'current':
        return { label: 'پلن فعلی شما', disabled: true, hint: 'برای ادامه، این پلن را تمدید کنید.' };
      case 'blocked':
        return {
          label: 'نیازمند پایان اشتراک فعلی',
          disabled: true,
          hint: 'در هر زمان یک اشتراک فعال دارید؛ برای تغییر پلن، ابتدا اشتراک فعلی را لغو کنید.',
        };
      case 'waiting':
        return { label: 'سفارش در انتظار پرداخت', disabled: true, hint: 'ابتدا سفارش باز را تکمیل یا لغو کنید.' };
      default:
        return { label: 'انتخاب و پرداخت', disabled: false, hint: '' };
    }
  })();

  return (
    <div
      className={`relative flex flex-col rounded-2xl p-5 transition-shadow ${
        isCurrent
          ? 'pn-shadow-card ring-1 ring-accent-600/40'
          : 'pn-shadow-border hover:pn-shadow-card'
      }`}
    >
      {isCurrent && (
        <span className="absolute left-4 top-4 rounded-full bg-accent-600/10 px-2 py-0.5 text-[0.6875rem] font-bold text-accent-700 dark:bg-accent-600/20 dark:text-accent-200">
          پلن فعلی
        </span>
      )}

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base font-bold text-ink-900 dark:text-ink-100">{plan.name}</h3>
          <p className="mt-1 text-xs leading-5 text-ink-500 dark:text-ink-400">{plan.description}</p>
        </div>
        <span
          aria-hidden="true"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
          style={{ backgroundColor: `${plan.accentColor}1f`, color: plan.accentColor }}
        >
          <CrownIcon size={18} />
        </span>
      </div>

      <div className="mt-4 flex items-baseline gap-1.5">
        <span className="text-2xl font-black tracking-tight text-ink-900 dark:text-ink-100">
          {plan.priceTomans === 0 ? 'رایگان' : num(plan.priceTomans)}
        </span>
        {plan.priceTomans > 0 && <span className="text-xs text-ink-500 dark:text-ink-400">تومان / {INTERVAL_LABELS[plan.interval] ?? plan.interval}</span>}
      </div>

      <ul className="mt-4 space-y-2">
        {facts.map((f) => (
          <li key={f.label} className="flex items-start gap-2 text-xs text-ink-700 dark:text-ink-300">
            <f.icon size={14} aria-hidden="true" className="mt-0.5 shrink-0 text-ink-400" />
            {f.label}
          </li>
        ))}
      </ul>

      {plan.features.length > 0 && (
        <ul className="mt-3 space-y-1.5 border-t border-line pt-3 dark:border-ink-800">
          {plan.features.slice(0, 3).map((feature) => (
            <li key={feature} className="flex items-start gap-2 text-xs text-ink-600 dark:text-ink-400">
              <VerifiedCheckIcon size={14} aria-hidden="true" className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              {feature}
            </li>
          ))}
          {plan.features.length > 3 && (
            <li className="text-[0.6875rem] text-ink-400">و {num(plan.features.length - 3)} ویژگی دیگر — در جدول مقایسه</li>
          )}
        </ul>
      )}

      <div className="mt-auto pt-4">
        <Button
          className="w-full"
          disabled={cta.disabled}
          onClick={() => onSelect(plan.slug)}
          aria-describedby={cta.hint ? `hint-${plan.slug}` : undefined}
        >
          {cta.label}
        </Button>
        {cta.hint && (
          <p id={`hint-${plan.slug}`} className="mt-2 text-[0.6875rem] leading-4 text-ink-400">
            {cta.hint}
          </p>
        )}
      </div>
    </div>
  );
}

/* ── مقایسه ─────────────────────────────────────────────────────────── */

function PlanComparison({ plans }: { plans: Plan[] }) {
  const [expanded, setExpanded] = useState(false);
  if (plans.length < 2) return null;

  const featureUnion: string[] = [];
  for (const plan of plans) for (const f of plan.features) if (!featureUnion.includes(f)) featureUnion.push(f);

  const baseRows = [
    { label: 'قیمت', render: (p: Plan) => (p.priceTomans === 0 ? 'رایگان' : `${num(p.priceTomans)} تومان`) },
    { label: 'دوره', render: (p: Plan) => INTERVAL_LABELS[p.interval] ?? p.interval },
    { label: 'سقف توکن AI در ماه', render: (p: Plan) => num(p.monthlyApiTokens) },
    { label: 'کوین هدیه', render: (p: Plan) => num(p.initialCoins) },
    { label: 'اعضای گروه', render: (p: Plan) => (p.maxMembers > 1 ? `تا ${num(p.maxMembers)} نفر` : '—') },
  ];

  const visibleFeatures = expanded ? featureUnion : featureUnion.slice(0, 4);

  return (
    <section aria-labelledby="compare-heading">
      <div className="mb-3">
        <h2 id="compare-heading" className="text-base font-bold text-ink-900 dark:text-ink-100">
          مقایسه پلن‌ها
        </h2>
        <p className="mt-0.5 text-xs text-ink-500 dark:text-ink-400">
          فقط تفاوت‌های واقعی پلن‌ها؛ همه مقادیر از تعریف پلن‌ها در سیستم خوانده می‌شود.
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse text-sm">
          <caption className="sr-only">مقایسه پلن‌های اشتراک</caption>
          <thead>
            <tr>
              <th scope="col" className="w-40 px-3 py-2.5 text-right text-xs font-medium text-ink-500 dark:text-ink-400">
                ویژگی
              </th>
              {plans.map((p) => (
                <th key={p._id} scope="col" className="px-3 py-2.5 text-right text-xs font-bold text-ink-900 dark:text-ink-100">
                  {p.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {baseRows.map((row) => (
              <tr key={row.label} className="border-t border-line dark:border-ink-800">
                <th scope="row" className="px-3 py-2.5 text-right text-xs font-normal text-ink-600 dark:text-ink-400">
                  {row.label}
                </th>
                {plans.map((p) => (
                  <td key={p._id} className="px-3 py-2.5 text-right text-xs text-ink-800 dark:text-ink-200">
                    {row.render(p)}
                  </td>
                ))}
              </tr>
            ))}
            {visibleFeatures.map((feature) => (
              <tr key={feature} className="border-t border-line dark:border-ink-800">
                <th scope="row" className="px-3 py-2.5 text-right text-xs font-normal text-ink-600 dark:text-ink-400">
                  {feature}
                </th>
                {plans.map((p) => (
                  <td key={p._id} className="px-3 py-2.5 text-right">
                    {p.features.includes(feature) ? (
                      <VerifiedCheckIcon size={16} className="inline text-emerald-600 dark:text-emerald-400" aria-label="دارد" />
                    ) : (
                      <span className="text-ink-300 dark:text-ink-600" aria-label="ندارد">—</span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {featureUnion.length > 4 && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-accent-700 hover:underline dark:text-accent-300"
        >
          <AltArrowDownIcon size={16} className={expanded ? 'rotate-180 transition-transform' : 'transition-transform'} aria-hidden="true" />
          {expanded ? 'نمایش کمتر' : `نمایش همه ویژگی‌ها (${num(featureUnion.length)})`}
        </button>
      )}
    </section>
  );
}

/* ════════════════════════════════════════════════════════════════════════
   Checkout
   ════════════════════════════════════════════════════════════════════════ */

type CheckoutPhase = 'ready' | 'creating' | 'pending' | 'activated' | 'failed';

function CheckoutModal({
  plan,
  my,
  payment,
  isRenewal,
  onClose,
  onDone,
}: {
  plan: Plan;
  my: MyState | null;
  payment: PaymentInfo;
  isRenewal: boolean;
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const [couponInput, setCouponInput] = useState('');
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteError, setQuoteError] = useState('');
  const [quoting, setQuoting] = useState(false);
  const [phase, setPhase] = useState<CheckoutPhase>('ready');
  const [order, setOrder] = useState<PendingOrder | null>(null);
  const [error, setError] = useState('');
  const idKey = useRef(newKey());

  /* initial quote (no coupon) comes from the server too */
  useEffect(() => {
    let alive = true;
    setQuoting(true);
    api<Quote>('/subscription/quote', { method: 'POST', body: { planSlug: plan.slug } })
      .then((q) => alive && setQuote(q))
      .catch((e) => alive && setQuoteError((e as Error).message))
      .finally(() => alive && setQuoting(false));
    return () => {
      alive = false;
    };
  }, [plan.slug]);

  const applyCoupon = async () => {
    const code = couponInput.trim();
    if (!code) return;
    setQuoting(true);
    setQuoteError('');
    try {
      const q = await api<Quote>('/subscription/quote', {
        method: 'POST',
        body: { planSlug: plan.slug, couponCode: code },
      });
      setQuote(q);
    } catch (e) {
      /* keep the user's input so a typo can be fixed, not retyped */
      setQuoteError((e as Error).message);
    } finally {
      setQuoting(false);
    }
  };

  const removeCoupon = async () => {
    setCouponInput('');
    setQuoteError('');
    setQuoting(true);
    try {
      setQuote(await api<Quote>('/subscription/quote', { method: 'POST', body: { planSlug: plan.slug } }));
    } catch (e) {
      setQuoteError((e as Error).message);
    } finally {
      setQuoting(false);
    }
  };

  const submit = async () => {
    setPhase('creating');
    setError('');
    try {
      const res = await api<OrderResult>('/subscription/orders', {
        method: 'POST',
        body: {
          planSlug: plan.slug,
          couponCode: quote?.coupon?.code,
          idempotencyKey: idKey.current,
        },
      });
      setOrder(res.order);
      await onDone();
      setPhase(res.activated ? 'activated' : 'pending');
    } catch (e) {
      const err = e as ApiRequestError;
      setError(err.message || 'ثبت سفارش انجام نشد.');
      setPhase('failed');
    }
  };

  const checkStatus = async () => {
    if (!order) return;
    setQuoting(true);
    setError('');
    try {
      const res = await api<{ order: PendingOrder }>(`/subscription/orders/${order.id}`);
      setOrder(res.order);
      await onDone();
      if (res.order.status === 'activated') setPhase('activated');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setQuoting(false);
    }
  };

  const closeable = phase !== 'creating';

  return (
    <Modal open onClose={() => closeable && onClose()} title={isRenewal ? 'تمدید اشتراک' : 'تکمیل خرید اشتراک'} wide>
      {(phase === 'ready' || phase === 'creating' || phase === 'failed') && (
        <div className="space-y-5">
          {/* plan summary */}
          <div className="rounded-xl bg-surface-2 p-4 dark:bg-surface-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-ink-900 dark:text-ink-100">{plan.name}</div>
                <div className="mt-0.5 text-xs text-ink-500 dark:text-ink-400">
                  {INTERVAL_LABELS[plan.interval] ?? plan.interval} · {num(plan.monthlyApiTokens)} توکن AI در ماه
                  {plan.initialCoins > 0 ? ` · ${num(plan.initialCoins)} کوین هدیه` : ''}
                </div>
              </div>
              {isRenewal && <Badge tone="develop">تمدید</Badge>}
            </div>
          </div>

          {/* coupon */}
          <div>
            <label htmlFor="coupon" className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-ink-700 dark:text-ink-300">
              <GiftIcon size={16} aria-hidden="true" /> کد تخفیف
            </label>
            <div className="flex gap-2">
              <input
                id="coupon"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    applyCoupon();
                  }
                }}
                placeholder="مثلاً OFF20"
                className="min-h-10 w-full rounded-lg bg-white px-3 text-sm text-ink-900 pn-shadow-input placeholder:text-ink-400 focus-visible:pn-shadow-input-focus dark:bg-surface-1 dark:text-ink-100"
                aria-describedby="coupon-status"
                aria-invalid={Boolean(quoteError)}
              />
              {quote?.coupon ? (
                <Button variant="secondary" onClick={removeCoupon} disabled={quoting}>
                  حذف کد
                </Button>
              ) : (
                <Button variant="secondary" onClick={applyCoupon} disabled={quoting || !couponInput.trim()}>
                  {quoting ? <Spinner /> : 'اعمال'}
                </Button>
              )}
            </div>
            <p id="coupon-status" role="status" className="mt-1.5 text-xs">
              {quoteError ? (
                <span className="text-red-600 dark:text-red-400">{quoteError}</span>
              ) : quote?.coupon ? (
                <span className="text-emerald-700 dark:text-emerald-400">
                  کد «{quote.coupon.code}» اعمال شد —{' '}
                  {quote.coupon.discountType === 'percent'
                    ? `${num(quote.coupon.discountValue)}٪ تخفیف`
                    : `${num(quote.coupon.discountValue)} تومان تخفیف`}
                </span>
              ) : (
                <span className="text-ink-400">اختیاری — در صورت داشتن کد، وارد کنید.</span>
              )}
            </p>
          </div>

          {/* breakdown — numbers come from the server quote */}
          <div className="rounded-xl pn-shadow-border">
            <dl className="divide-y divide-line text-sm dark:divide-ink-800">
              <div className="flex items-center justify-between px-4 py-2.5">
                <dt className="text-ink-500 dark:text-ink-400">مبلغ پلن</dt>
                <dd className="text-ink-900 dark:text-ink-100">{toman(quote?.baseAmount ?? plan.priceTomans)}</dd>
              </div>
              {(quote?.discountAmount ?? 0) > 0 && (
                <div className="flex items-center justify-between px-4 py-2.5">
                  <dt className="text-ink-500 dark:text-ink-400">تخفیف</dt>
                  <dd className="text-emerald-700 dark:text-emerald-400">− {toman(quote?.discountAmount ?? 0)}</dd>
                </div>
              )}
              <div className="flex items-center justify-between px-4 py-3">
                <dt className="font-bold text-ink-900 dark:text-ink-100">مبلغ قابل پرداخت</dt>
                <dd className="text-base font-black text-ink-900 dark:text-ink-100">
                  {quoting ? <Spinner /> : toman(quote?.payableAmount ?? plan.priceTomans)}
                </dd>
              </div>
            </dl>
          </div>

          {/* payment method */}
          <div className="flex items-start gap-2 rounded-xl bg-surface-2 p-3.5 dark:bg-surface-3">
            <ShieldCheckIcon size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-ink-500" />
            <div className="text-xs leading-5 text-ink-600 dark:text-ink-300">
              <div className="font-medium text-ink-800 dark:text-ink-100">
                روش پرداخت: کارت‌به‌کارت / هماهنگی با پشتیبانی
              </div>
              {payment.instructions}
              <div className="mt-1 text-ink-500 dark:text-ink-400">
                مبلغ نهایی و اعتبارسنجی کد تخفیف سمت سرور محاسبه می‌شود؛ پس از تأیید پرداخت، اشتراک فعال می‌گردد.
              </div>
            </div>
          </div>

          {error && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/40 dark:text-red-300">
              {error}
            </p>
          )}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={onClose} disabled={phase === 'creating'}>
              انصراف
            </Button>
            <Button onClick={submit} disabled={phase === 'creating' || quoting} className="sm:min-w-44">
              {phase === 'creating' ? (
                <>
                  <Spinner /> در حال ثبت سفارش…
                </>
              ) : payment.mode === 'sandbox' ? (
                'ثبت و فعال‌سازی اشتراک'
              ) : (
                'ثبت سفارش'
              )}
            </Button>
          </div>
        </div>
      )}

      {phase === 'pending' && order && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
            <BillIcon size={18} aria-hidden="true" />
            <span className="text-sm font-bold">سفارش ثبت شد</span>
          </div>
          <p className="text-sm leading-6 text-ink-600 dark:text-ink-300">
            سفارش شما با شماره{' '}
            <span className="font-mono text-xs" dir="ltr">{order.orderNumber}</span> ثبت شد و در انتظار تأیید
            پرداخت است. پس از تأیید، اشتراک «{order.plan.name}» فعال می‌شود.
          </p>
          <div className="rounded-xl bg-surface-2 p-3.5 text-xs leading-5 text-ink-600 dark:bg-surface-3 dark:text-ink-300">
            {payment.instructions}
          </div>
          <dl className="rounded-xl pn-shadow-border text-sm">
            <div className="flex items-center justify-between px-4 py-2.5">
              <dt className="text-ink-500 dark:text-ink-400">مبلغ قابل پرداخت</dt>
              <dd className="font-bold text-ink-900 dark:text-ink-100">{toman(order.payableAmount)}</dd>
            </div>
            <div className="flex items-center justify-between border-t border-line px-4 py-2.5 dark:border-ink-800">
              <dt className="text-ink-500 dark:text-ink-400">وضعیت</dt>
              <dd className="text-amber-700 dark:text-amber-400">در انتظار پرداخت</dd>
            </div>
          </dl>
          {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={onClose}>
              بستن
            </Button>
            <Button onClick={checkStatus} disabled={quoting}>
              {quoting ? <Spinner /> : <RefreshIcon size={16} aria-hidden="true" />}
              بررسی وضعیت پرداخت
            </Button>
          </div>
        </div>
      )}

      {phase === 'activated' && order && (
        <div className="space-y-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
            <VerifiedCheckIcon size={26} aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-base font-bold text-ink-900 dark:text-ink-100">اشتراک فعال شد</h3>
            <p className="mt-1 text-sm text-ink-500 dark:text-ink-400">
              پلن «{order.plan.name}» برای حساب شما فعال است. موجودی کوین و سقف مصرف به‌روز شد.
            </p>
          </div>
          <Button onClick={onClose} className="w-full sm:w-auto">
            مشاهده وضعیت اشتراک
          </Button>
        </div>
      )}
    </Modal>
  );
}

/* ════════════════════════════════════════════════════════════════════════
   کیف پول
   ════════════════════════════════════════════════════════════════════════ */

function WalletTab({ wallet }: { wallet?: { balance: number; totalEarned: number; totalSpent: number } }) {
  const [rows, setRows] = useState<CoinTx[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadPage = useCallback(async (next: number) => {
    setLoading(true);
    setError('');
    try {
      const res = await api<{ transactions: CoinTx[]; pages: number }>(`/coins/transactions?page=${next}&limit=20`);
      setRows((prev) => (next === 1 ? res.transactions : [...prev, ...res.transactions]));
      setPages(res.pages);
      setPage(next);
    } catch (e) {
      setError((e as Error).message || 'تاریخچه تراکنش‌ها خوانده نشد.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPage(1);
  }, [loadPage]);

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { label: 'موجودی فعلی', value: wallet?.balance ?? 0, tone: 'text-ink-900 dark:text-ink-100' },
          { label: 'کل کوین دریافتی', value: wallet?.totalEarned ?? 0, tone: 'text-emerald-700 dark:text-emerald-400' },
          { label: 'کل کوین مصرفی', value: wallet?.totalSpent ?? 0, tone: 'text-ink-600 dark:text-ink-300' },
        ].map((item) => (
          <Card key={item.label} className="p-4">
            <div className="text-xs text-ink-500 dark:text-ink-400">{item.label}</div>
            <div className={`mt-1 text-xl font-black ${item.tone}`}>{num(item.value)}</div>
          </Card>
        ))}
      </div>

      <div className="flex items-start gap-2 rounded-xl bg-surface-2 p-3.5 text-xs leading-5 text-ink-600 dark:bg-surface-3 dark:text-ink-300">
        <InfoCircleIcon size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
        موجودی کوین از هدیه اشتراک و هدیه مدیر افزایش می‌یابد و برای مصرف مازاد هوش مصنوعی پس از رسیدن به سقف ماهانه
        استفاده می‌شود. خرید مستقیم کوین هنوز فعال نیست.
      </div>

      <section aria-labelledby="tx-heading">
        <h2 id="tx-heading" className="mb-3 text-sm font-bold text-ink-900 dark:text-ink-100">
          تاریخچه تراکنش‌ها
        </h2>

        {error && <p className="mb-3 text-xs text-red-600 dark:text-red-400">{error}</p>}

        {loading && rows.length === 0 ? (
          <div className="flex justify-center py-10">
            <Spinner className="h-6 w-6 text-accent-600" />
          </div>
        ) : rows.length === 0 ? (
          <EmptyState icon={<CoinsIcon className="h-6 w-6 text-amber-500" />} title="تراکنشی ثبت نشده" description="با فعال‌شدن اشتراک، کوین هدیه در همین‌جا ثبت می‌شود." />
        ) : (
          <ul className="divide-y divide-line rounded-xl pn-shadow-border dark:divide-ink-800">
            {rows.map((tx) => (
              <li key={tx.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <div className="truncate text-sm text-ink-800 dark:text-ink-200">{tx.description}</div>
                  <div className="mt-0.5 text-[0.6875rem] text-ink-400">
                    {TX_LABELS[tx.type] ?? tx.type} · {formatDate(tx.createdAt)}
                  </div>
                </div>
                <div className="shrink-0 text-left">
                  <div className={`text-sm font-bold ${tx.amount > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                    {tx.amount > 0 ? '+' : '−'}
                    {num(Math.abs(tx.amount))}
                  </div>
                  <div className="text-[0.6875rem] text-ink-400">مانده: {num(tx.balanceAfter)}</div>
                </div>
              </li>
            ))}
          </ul>
        )}

        {page < pages && (
          <div className="mt-3 text-center">
            <Button variant="secondary" onClick={() => loadPage(page + 1)} disabled={loading}>
              {loading ? <Spinner /> : 'نمایش بیشتر'}
            </Button>
          </div>
        )}
      </section>
    </div>
  );
}

/* ════════════════════════════════════════════════════════════════════════
   مصرف API
   ════════════════════════════════════════════════════════════════════════ */

function UsageTab({ summaryFallback }: { summaryFallback?: MyState['apiUsage'] }) {
  const [summary, setSummary] = useState<UsageSummary | null>(null);
  const [records, setRecords] = useState<UsageRecord[]>([]);
  const [chart, setChart] = useState<{ date: string; totalTokens: number }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [s, h, c] = await Promise.all([
          api<UsageSummary>('/api-usage/summary'),
          api<{ records: UsageRecord[] }>('/api-usage/history?limit=20'),
          api<{ chart: { date: string; totalTokens: number }[] }>('/api-usage/chart?days=30'),
        ]);
        if (!alive) return;
        setSummary(s);
        setRecords(h.records);
        setChart(c.chart);
      } catch (e) {
        if (alive) setError((e as Error).message || 'گزارش مصرف خوانده نشد.');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="flex justify-center py-10">
        <Spinner className="h-6 w-6 text-accent-600" />
      </div>
    );
  }

  if (error) return <p className="text-sm text-red-600 dark:text-red-400">{error}</p>;

  const month = summary?.month;
  const limit = month?.limit ?? summaryFallback?.monthlyLimit ?? 0;
  const used = month?.totalTokens ?? 0;
  const percent = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const maxDay = Math.max(1, ...chart.map((d) => d.totalTokens));

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <div className="text-xs text-ink-500 dark:text-ink-400">مصرف ماه جاری</div>
          <div className="mt-1 text-xl font-black text-ink-900 dark:text-ink-100">{num(used)}</div>
          <div className="text-xs text-ink-400">{num(month?.requests)} درخواست</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-ink-500 dark:text-ink-400">سقف ماهانه</div>
          <div className="mt-1 text-xl font-black text-ink-900 dark:text-ink-100">{num(limit)}</div>
          <div className="text-xs text-ink-400">پلن {summary?.plan.name ?? '—'}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-ink-500 dark:text-ink-400">باقی‌مانده</div>
          <div className="mt-1 text-xl font-black text-emerald-700 dark:text-emerald-400">{num(month?.remaining ?? Math.max(0, limit - used))}</div>
          <div className="text-xs text-ink-400">توکن</div>
        </Card>
      </div>

      <section>
        <div className="mb-2 flex items-center justify-between text-xs">
          <span className="text-ink-500 dark:text-ink-400">مصرف از سقف ماهانه</span>
          <span className="font-bold text-ink-800 dark:text-ink-200">{num(percent)}٪</span>
        </div>
        <div
          className="h-2.5 w-full overflow-hidden rounded-full bg-ink-100 dark:bg-surface-3"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          aria-label="درصد مصرف سقف ماهانه"
        >
          <div
            className={`h-full rounded-full ${percent >= 90 ? 'bg-red-500' : percent >= 70 ? 'bg-amber-500' : 'bg-accent-600'}`}
            style={{ width: `${percent}%` }}
          />
        </div>
        {percent >= 80 && (
          <p className="mt-2 flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-400">
            <InfoCircleIcon size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
            به سقف ماهانه نزدیک شده‌اید. پس از رسیدن به سقف، مصرف از موجودی کوین کسر می‌شود؛ پلن‌های بالاتر سقف بیشتری دارند.
          </p>
        )}
      </section>

      {chart.length > 0 && (
        <section aria-labelledby="chart-heading">
          <h2 id="chart-heading" className="mb-3 text-sm font-bold text-ink-900 dark:text-ink-100">
            مصرف ۳۰ روز گذشته
          </h2>
          <div className="flex h-28 items-end gap-1" dir="ltr">
            {chart.map((d) => (
              <div
                key={d.date}
                className="flex-1 rounded-t bg-accent-600/70 hover:bg-accent-600"
                style={{ height: `${Math.max(3, (d.totalTokens / maxDay) * 100)}%` }}
                title={`${d.date}: ${d.totalTokens.toLocaleString('en-US')} توکن`}
              />
            ))}
          </div>
          <div className="mt-1 text-[0.6875rem] text-ink-400" dir="ltr">
            {chart[0]?.date} → {chart[chart.length - 1]?.date}
          </div>
        </section>
      )}

      <section aria-labelledby="history-heading">
        <h2 id="history-heading" className="mb-3 text-sm font-bold text-ink-900 dark:text-ink-100">
          تاریخچه درخواست‌ها
        </h2>
        {records.length === 0 ? (
          <EmptyState icon={<BoltIcon className="h-6 w-6 text-amber-500" />} title="درخواستی ثبت نشده" description="با اولین استفاده از هوش مصنوعی، مصرف اینجا ثبت می‌شود." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead>
                <tr className="text-xs text-ink-500 dark:text-ink-400">
                  <th scope="col" className="px-3 py-2 text-right font-medium">عملیات</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">ورودی</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">خروجی</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">مجموع</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">تاریخ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line dark:divide-ink-800">
                {records.map((r) => (
                  <tr key={r.id}>
                    <td className="px-3 py-2 text-ink-800 dark:text-ink-200">{ACTION_LABELS[r.action] ?? r.action}</td>
                    <td className="px-3 py-2 text-ink-500 dark:text-ink-400">{num(r.promptTokens)}</td>
                    <td className="px-3 py-2 text-ink-500 dark:text-ink-400">{num(r.completionTokens)}</td>
                    <td className="px-3 py-2 font-medium text-ink-800 dark:text-ink-200">{num(r.totalTokens)}</td>
                    <td className="px-3 py-2 text-xs text-ink-400">{formatDate(r.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
