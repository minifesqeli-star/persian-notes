import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AltArrowLeftIcon, RefreshIcon } from '@/components/icons';
import { api } from '@/api/client';
import { Button } from '@/components/ui';
import { faDigits, formatDateOnly } from '@/utils/fa';

/* ═══════════════════════════════════════════════════════════════════════
   اشتراک — the account-level subscription summary.

   Read-only by design: GET /subscription/my is the authoritative source and
   every purchase/renewal lives on /subscription (one checkout system, no
   duplicate flows here). No plan or date is invented in the client.

   One fact, one channel: the status is a single labelled pill (no extra dot),
   the plan header carries no decorative badge, and the empty card says the
   state once instead of repeating it in a header + paragraph + footer note.
   ═══════════════════════════════════════════════════════════════════════ */

interface SubscriptionPlan {
  name: string;
  slug: string;
  interval: string;
}

interface SubscriptionView {
  plan: SubscriptionPlan;
  status: 'active' | 'cancelled';
  endDate: string;
  daysLeft: number;
  autoRenew: boolean;
  cancelledButActive: boolean;
}

interface MySubscriptionState {
  subscription: SubscriptionView | null;
  currentPlan: { name: string; slug: string; interval: string } | null;
  isPaid: boolean;
}

const INTERVAL_LABELS: Record<string, string> = {
  monthly: 'ماهانه',
  quarterly: '۳ ماهه',
  yearly: 'سالانه',
  lifetime: 'مادام‌العمر',
};

function Meta({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-ink-500 dark:text-ink-400">{label}</dt>
      <dd className="mt-1 text-[0.8125rem] font-semibold text-ink-900 dark:text-ink-100">{value}</dd>
    </div>
  );
}

function Skeleton() {
  return (
    <div aria-hidden="true" className="animate-pulse px-5 py-5">
      <div className="space-y-2">
        <div className="h-2.5 w-24 rounded bg-surface-3" />
        <div className="h-4 w-36 rounded bg-surface-3" />
      </div>
      <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="space-y-2">
            <div className="h-2.5 w-16 rounded bg-surface-3" />
            <div className="h-3.5 w-24 rounded bg-surface-3" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function SubscriptionSummary() {
  const navigate = useNavigate();
  const [state, setState] = useState<MySubscriptionState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setState(await api<MySubscriptionState>('/subscription/my'));
    } catch (e) {
      setError((e as Error).message || 'وضعیت اشتراک خوانده نشد.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await api<MySubscriptionState>('/subscription/my');
        if (!cancelled) setState(data);
      } catch (e) {
        if (!cancelled) setError((e as Error).message || 'وضعیت اشتراک خوانده نشد.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  if (loading) {
    return (
      <div className="overflow-hidden rounded-xl bg-white pn-shadow-card dark:bg-surface-1">
        <Skeleton />
      </div>
    );
  }

  if (error && !state) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white px-5 py-4 pn-shadow-card dark:bg-surface-1">
        <p role="alert" className="text-[0.8125rem] text-red-600 dark:text-red-400">{error}</p>
        <Button variant="secondary" size="sm" onClick={() => void load()} className="gap-1.5">
          <RefreshIcon size={14} aria-hidden="true" /> تلاش دوباره
        </Button>
      </div>
    );
  }

  const sub = state?.subscription ?? null;

  if (!sub) {
    return (
      <div className="flex flex-col gap-3 rounded-xl bg-white px-5 py-4 pn-shadow-card sm:flex-row sm:items-center sm:justify-between dark:bg-surface-1">
        <p className="max-w-md text-[0.8125rem] leading-6 text-ink-600 dark:text-ink-300">
          اشتراک فعالی ندارید. با یک پلن، سقف مصرف هوش مصنوعی و امکانات گروهی بیشتری در اختیار شما قرار می‌گیرد.
        </p>
        <Button size="sm" onClick={() => navigate('/subscription')} className="shrink-0 gap-1">
          مشاهدهٔ پلن‌ها
          <AltArrowLeftIcon size={16} aria-hidden="true" />
        </Button>
      </div>
    );
  }

  const cancelled = sub.cancelledButActive || sub.status === 'cancelled';

  return (
    <div className="overflow-hidden rounded-xl bg-white pn-shadow-card dark:bg-surface-1">
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
        <div className="min-w-0">
          <p className="text-xs text-ink-500 dark:text-ink-400">پلن فعلی</p>
          <p className="mt-0.5 truncate text-[0.9375rem] font-bold text-ink-900 dark:text-ink-100">
            {sub.plan.name}
            {INTERVAL_LABELS[sub.plan.interval] && (
              <span className="ms-1.5 text-xs font-normal text-ink-500 dark:text-ink-400">
                · {INTERVAL_LABELS[sub.plan.interval]}
              </span>
            )}
          </p>
        </div>
        <span
          className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-[0.6875rem] font-semibold ${
            cancelled
              ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
              : 'bg-accent-600/10 text-accent-700 dark:text-accent-200'
          }`}
        >
          {cancelled ? 'لغو شده · فعال تا پایان دوره' : 'فعال'}
        </span>
      </div>

      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-t border-line px-5 py-4 sm:grid-cols-3">
        <Meta label="پایان دوره" value={formatDateOnly(sub.endDate)} />
        <Meta label="زمان باقی‌مانده" value={sub.daysLeft > 0 ? `${faDigits(sub.daysLeft)} روز` : 'امروز'} />
        <Meta label="تمدید خودکار" value={sub.autoRenew ? 'روشن' : 'خاموش'} />
      </dl>

      <div className="flex border-t border-line px-5 py-3">
        <Button size="sm" onClick={() => navigate('/subscription')} className="gap-1">
          مدیریت اشتراک
          <AltArrowLeftIcon size={16} aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
