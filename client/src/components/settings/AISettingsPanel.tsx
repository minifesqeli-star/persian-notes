import { Dropdown } from '@/components/Dropdown';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircleIcon, DangerTriangleIcon, DisketteIcon, KeyIcon, PlugCircleIcon, ShieldCheckIcon, SquareShareLineIcon, StarsIcon, TrashBinMinimalisticIcon } from '@/components/icons';
import { aiSettingsApi } from '@/api/endpoints';
import { useApp } from '@/store/AppProvider';
import { Button, ButtonWithSpinner, Field, Select, Spinner } from '@/components/ui';
import { faDigits } from '@/utils/fa';
import type { AIProviderId, AISettingsSummary } from '@/types';

/* ════════════════════════════════════════════════════════════════════════
   «تنظیمات هوش مصنوعی» — the per-user credential panel.

   The key is write-only: it is typed here, sent once to the server, encrypted
   with AES-256-GCM, and afterwards only `hasKey` + the last four characters
   ever come back. Testing the connection uses the CURRENT form values and
   never saves them; saving is a separate, explicit action.
   ════════════════════════════════════════════════════════════════════════ */

const PROVIDERS: Array<{
  id: AIProviderId;
  label: string;
  baseUrl: string;
  model: string;
  models: string[];
  hint: string;
}> = [
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    models: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini', 'gpt-4.1'],
    hint: 'کلید از platform.openai.com گرفته می‌شود.',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'openai/gpt-4o-mini',
    models: ['openai/gpt-4o-mini', 'openai/gpt-4o', 'anthropic/claude-3.5-sonnet', 'google/gemini-2.0-flash-001'],
    hint: 'با یک کلید به چند مدل مختلف دسترسی دارید.',
  },
  {
    id: 'groq',
    label: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    model: 'llama-3.3-70b-versatile',
    models: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'mixtral-8x7b-32768'],
    hint: 'پاسخ سریع؛ برای متن‌های خیلی بلند سهمیه را بررسی کنید.',
  },
  {
    id: 'custom',
    label: 'سرویس سازگار سفارشی',
    baseUrl: '',
    model: '',
    models: [],
    hint: 'هر سرویسی که قرارداد OpenAI Chat Completions را پیاده می‌کند.',
  },
];

const FALLBACKS: Array<{
  id: AISettingsSummary['fallback'];
  label: string;
  description: string;
}> = [
  {
    id: 'local',
    label: 'موتور ساختاری داخلی (پیش‌فرض)',
    description: 'اگر کلید شخصی در دسترس نباشد، ساختاردهی محلی انجام می‌شود؛ هیچ کلید برنامه‌ای خرج نمی‌شود.',
  },
  {
    id: 'app',
    label: 'سرویس برنامه',
    description: 'اگر کلید شخصی خطا داد، از کلید برنامه استفاده می‌شود — فقط وقتی خودتان این گزینه را انتخاب کرده باشید.',
  },
  {
    id: 'none',
    label: 'بدون جانشین (خطا برگردانده شود)',
    description: 'اگر کلید شخصی کار نکند، درخواست با خطای شفاف متوقف می‌شود؛ هیچ موتور دیگری استفاده نمی‌شود.',
  },
];

interface FormState {
  useOwnKey: boolean;
  provider: AIProviderId;
  baseUrl: string;
  model: string;
  fallback: AISettingsSummary['fallback'];
}

const INITIAL_FORM: FormState = {
  useOwnKey: false,
  provider: 'openai',
  baseUrl: PROVIDERS[0].baseUrl,
  model: PROVIDERS[0].model,
  fallback: 'local',
};

function providerMeta(id: AIProviderId) {
  return PROVIDERS.find((p) => p.id === id) ?? PROVIDERS[PROVIDERS.length - 1];
}

function summaryToForm(summary: AISettingsSummary): FormState {
  return {
    useOwnKey: summary.useOwnKey,
    provider: summary.provider,
    baseUrl: summary.baseUrl,
    model: summary.model,
    fallback: summary.fallback,
  };
}

function StatusPill({ tone, children }: { tone: 'ok' | 'warn' | 'muted'; children: ReactNode }) {
  const cls =
    tone === 'ok'
      ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
      : tone === 'warn'
        ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200'
        : 'bg-surface-2 text-ink-600 dark:bg-surface-3 dark:text-ink-300';
  return <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.65625rem] font-medium ${cls}`}>{children}</span>;
}

export function AISettingsPanel() {
  const { toast } = useApp();
  const [summary, setSummary] = useState<AISettingsSummary | null>(null);
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { settings } = await aiSettingsApi.get();
      setSummary(settings);
      setForm(summaryToForm(settings));
      setApiKey('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const meta = providerMeta(form.provider);
  const keySaved = Boolean(summary?.hasKey);

  const changeProvider = (nextId: AIProviderId) => {
    if (nextId === form.provider) return;
    const prev = providerMeta(form.provider);
    const next = providerMeta(nextId);
    setForm((f) => ({
      ...f,
      provider: nextId,
      baseUrl: !f.baseUrl.trim() || f.baseUrl.trim() === prev.baseUrl ? next.baseUrl : f.baseUrl,
      model: !f.model.trim() || f.model.trim() === prev.model ? next.model : f.model,
    }));
    setTestResult(null);
    setError(null);
  };

  const resetProviderDefaults = () => {
    setForm((f) => ({ ...f, baseUrl: meta.baseUrl, model: meta.model }));
    setTestResult(null);
    setError(null);
  };

  const validate = (): string | null => {
    if (form.useOwnKey) {
      if (!form.baseUrl.trim()) return 'آدرس Base URL را وارد کنید.';
      if (!form.model.trim()) return 'نام مدل را وارد کنید.';
      if (!apiKey.trim() && !keySaved) return 'کلید API را وارد کنید؛ بدون کلید، اتصال شخصی برقرار نمی‌شود.';
    }
    if (apiKey.trim() && apiKey.trim().length < 8) return 'کلید API معتبر به نظر نمی‌رسد (حداقل ۸ نویسه).';
    return null;
  };

  const save = async () => {
    const validation = validate();
    if (validation) { setError(validation); return; }
    setSaving(true);
    setError(null);
    setTestResult(null);
    try {
      const typedKey = apiKey.trim();
      const { settings } = await aiSettingsApi.save({
        useOwnKey: form.useOwnKey,
        provider: form.provider,
        baseUrl: form.baseUrl.trim(),
        model: form.model.trim(),
        fallback: form.fallback,
        ...(typedKey ? { apiKey: typedKey } : {}),
      });
      setSummary(settings);
      setForm(summaryToForm(settings));
      setApiKey('');
      toast('تنظیمات هوش مصنوعی ذخیره شد.', 'success');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const test = async () => {
    const validation = validate();
    if (validation) { setError(validation); return; }
    setTesting(true);
    setError(null);
    setTestResult(null);
    try {
      const typedKey = apiKey.trim();
      const res = await aiSettingsApi.test({
        provider: form.provider,
        baseUrl: form.baseUrl.trim(),
        model: form.model.trim(),
        ...(typedKey ? { apiKey: typedKey } : {}),
      });
      setTestResult({
        ok: true,
        message: `${res.message} (${faDigits(res.latencyMs)} میلی‌ثانیه، مدل ${res.model})`,
      });
    } catch (e) {
      setTestResult({ ok: false, message: (e as Error).message });
    } finally {
      setTesting(false);
    }
  };

  const removeKey = async () => {
    if (!window.confirm('کلید ذخیره‌شده حذف شود؟ تا وقتی کلید جدیدی ذخیره نکنید، اتصال شخصی برقرار نمی‌شود.')) return;
    setRemoving(true);
    setError(null);
    setTestResult(null);
    try {
      const { settings } = await aiSettingsApi.removeKey();
      setSummary(settings);
      setForm(summaryToForm(settings));
      setApiKey('');
      toast('کلید ذخیره‌شده حذف شد.', 'success');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setRemoving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-8 text-sm text-ink-500 dark:text-ink-400">
        <Spinner className="h-4 w-4" /> در حال خواندن تنظیمات هوش مصنوعی…
      </div>
    );
  }

  if (!summary) {
    return (
      <div className="space-y-3">
        <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:bg-red-950/50 dark:text-red-200">
          {error ?? 'تنظیمات هوش مصنوعی خوانده نشد.'}
        </p>
        <Button variant="secondary" onClick={() => void load()}>تلاش دوباره</Button>
      </div>
    );
  }

  return (
    <div className="max-w-2xl space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl bg-surface-2 px-3.5 py-3 dark:bg-surface-2">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-[0.78125rem] font-semibold text-ink-800 dark:text-ink-100">
            وضعیت ذخیره‌شده
            {summary.useOwnKey && summary.hasKey ? (
              <StatusPill tone="ok"><CheckCircleIcon className="h-3.5 w-3.5" /> کلید شخصی فعال</StatusPill>
            ) : summary.useOwnKey ? (
              <StatusPill tone="warn"><DangerTriangleIcon className="h-3.5 w-3.5" /> کلید شخصی ذخیره نشده</StatusPill>
            ) : summary.app.available ? (
              <StatusPill tone="ok"><StarsIcon className="h-3.5 w-3.5" /> سرویس برنامه فعال</StatusPill>
            ) : (
              <StatusPill tone="muted">موتور ساختاری داخلی</StatusPill>
            )}
          </p>
          <p className="mt-1 text-[0.71875rem] leading-6 text-ink-500 dark:text-ink-400">
            این تنظیمات مخصوص حساب شماست و روی حساب‌های دیگر اثری ندارد. تغییرها با «ذخیرهٔ تنظیمات» اعمال می‌شوند.
          </p>
        </div>
        <Link
          to="/ai-notes"
          className="inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[0.71875rem] font-medium text-accent-700 transition hover:bg-white/70 dark:text-accent-300 dark:hover:bg-white/10"
        >
          رفتن به ساخت جزوه <SquareShareLineIcon className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      <div className="rounded-xl border border-black/5 p-3.5 dark:border-white/10">
        <label className="flex cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            checked={form.useOwnKey}
            onChange={(e) => { setForm((f) => ({ ...f, useOwnKey: e.target.checked })); setTestResult(null); setError(null); }}
            className="mt-0.5 accent-accent-600"
          />
          <span>
            <span className="flex items-center gap-1.5 text-sm font-semibold text-ink-900 dark:text-ink-100">
              <KeyIcon className="h-4 w-4 text-accent-600" aria-hidden="true" /> استفاده از کلید API شخصی
            </span>
            <span className="mt-0.5 block text-[0.71875rem] leading-6 text-ink-500 dark:text-ink-400">
              با فعال‌کردن این گزینه، تولید جزوه با کلید خودتان انجام می‌شود. اگر کلید را حذف یا غیرفعال کنید،
              رفتار برنامه طبق «جانشین در صورت خطا» در پایین تعیین می‌شود.
            </span>
          </span>
        </label>
      </div>

      <div className="space-y-3.5">
        <div className="flex items-center gap-2 border-b border-black/5 pb-2 dark:border-white/5">
          <PlugCircleIcon className="h-4 w-4 text-accent-600" aria-hidden="true" />
          <h3 className="text-sm font-bold text-ink-900 dark:text-ink-100">اتصال سرویس</h3>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="سرویس‌دهنده">
            <Dropdown
              value={form.provider}
              onChange={(e) => changeProvider(e.target.value as AIProviderId)}
              className="min-h-10 w-full rounded-lg bg-white px-3 text-sm pn-shadow-input dark:bg-surface-1 dark:text-gray-200"
            >
              {PROVIDERS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </Dropdown>
          </Field>
          <Field label="نام مدل" hint="نام دقیق مدل همان سرویس">
            <input
              list={`ai-models-${form.provider}`}
              value={form.model}
              onChange={(e) => { setForm((f) => ({ ...f, model: e.target.value })); setTestResult(null); }}
              dir="ltr"
              autoComplete="off"
              spellCheck={false}
              placeholder={meta.model || 'model-name'}
              className="min-h-10 w-full rounded-lg bg-white px-3 font-mono text-[0.78125rem] pn-shadow-input dark:bg-surface-1 dark:text-gray-200"
            />
            <datalist id={`ai-models-${form.provider}`}>
              {meta.models.map((m) => <option key={m} value={m} />)}
            </datalist>
          </Field>
        </div>

        <Field label="آدرس Base URL" hint="فقط https؛ میزبان عمومی و پورت ۴۴۳ (محافظ SSRF سمت سرور)">
          <input
            value={form.baseUrl}
            onChange={(e) => { setForm((f) => ({ ...f, baseUrl: e.target.value })); setTestResult(null); }}
            dir="ltr"
            autoComplete="off"
            spellCheck={false}
            placeholder={meta.baseUrl || 'https://api.example.com/v1'}
            className="min-h-10 w-full rounded-lg bg-white px-3 font-mono text-[0.75rem] pn-shadow-input dark:bg-surface-1 dark:text-gray-200"
          />
        </Field>

        <p className="-mt-1 text-[0.65625rem] leading-5 text-ink-400">{meta.hint}</p>

        <Field
          label="کلید API"
          hint={
            keySaved
              ? `کلید ذخیره‌شده: ${summary.keyHint || '••••'} — برای تغییر، کلید جدید را وارد کنید؛ خالی گذاشتن، کلید فعلی را نگه می‌دارد.`
              : 'کلید فقط یک‌بار به سرور فرستاده و رمزنگاری می‌شود؛ دیگر هرگز کامل برنمی‌گردد.'
          }
        >
          <div className="relative">
            <input
              type={showKey ? 'text' : 'password'}
              value={apiKey}
              onChange={(e) => { setApiKey(e.target.value); setTestResult(null); }}
              dir="ltr"
              autoComplete="new-password"
              spellCheck={false}
              placeholder={keySaved ? 'برای تغییر کلید، کلید جدید…' : 'sk-…'}
              className="min-h-10 w-full rounded-lg bg-white px-3 pe-16 font-mono text-[0.78125rem] pn-shadow-input dark:bg-surface-1 dark:text-gray-200"
            />
            <button
              type="button"
              onClick={() => setShowKey((v) => !v)}
              className="absolute inset-y-0 end-2 my-auto h-7 rounded-md px-2 text-[0.65625rem] font-medium text-ink-500 hover:bg-surface-2 dark:text-ink-300 dark:hover:bg-surface-3"
            >
              {showKey ? 'پنهان' : 'نمایش'}
            </button>
          </div>
        </Field>

        <div className="flex flex-wrap items-center gap-2">
          <ButtonWithSpinner loading={saving} onClick={() => void save()}>
            <DisketteIcon className="h-4 w-4" aria-hidden="true" /> ذخیرهٔ تنظیمات
          </ButtonWithSpinner>
          <Button variant="secondary" onClick={() => void test()} disabled={testing}>
            {testing && <Spinner className="h-3.5 w-3.5" />}
            <PlugCircleIcon className="h-4 w-4" aria-hidden="true" /> آزمایش اتصال
          </Button>
          {keySaved && (
            <Button variant="ghost" onClick={() => void removeKey()} disabled={removing} className="text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950">
              {removing ? <Spinner className="h-3.5 w-3.5" /> : <TrashBinMinimalisticIcon className="h-4 w-4" aria-hidden="true" />} حذف کلید
            </Button>
          )}
          <Button variant="ghost" onClick={resetProviderDefaults}>بازگردانی پیش‌فرض سرویس</Button>
        </div>

        <p className="text-[0.65625rem] leading-5 text-ink-400">
          «آزمایش اتصال» فقط همین مقادیر فرم را می‌آزماید و چیزی ذخیره نمی‌کند؛ برای ماندگاری، «ذخیرهٔ تنظیمات» را بزنید.
        </p>

        {testResult && (
          <p
            role="status"
            className={`flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-[0.75rem] leading-6 ${
              testResult.ok
                ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
                : 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-200'
            }`}
          >
            {testResult.ok ? <CheckCircleIcon className="mt-0.5 h-4 w-4 shrink-0" /> : <DangerTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" />}
            {testResult.message}
          </p>
        )}
      </div>

      <div className="space-y-2.5">
        <div className="flex items-center gap-2 border-b border-black/5 pb-2 dark:border-white/5">
          <ShieldCheckIcon className="h-4 w-4 text-accent-600" aria-hidden="true" />
          <h3 className="text-sm font-bold text-ink-900 dark:text-ink-100">جانشین در صورت خطا</h3>
        </div>
        <Select
          value={form.fallback}
          onChange={(e) => { setForm((f) => ({ ...f, fallback: e.target.value as FormState['fallback'] })); setTestResult(null); }}
        >
          {FALLBACKS.map((f) => (
            <option key={f.id} value={f.id} disabled={f.id === 'app' && !summary.app.available}>
              {f.label}
            </option>
          ))}
        </Select>
        <p className="text-[0.71875rem] leading-6 text-ink-500 dark:text-ink-400">
          {FALLBACKS.find((f) => f.id === form.fallback)?.description}
        </p>
        {form.fallback === 'app' && !summary.app.available && (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-[0.71875rem] leading-5 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            سرویس برنامه روی این نصب پیکربندی نشده است؛ در عمل موتور داخلی استفاده می‌شود. اگر کلید شخصی دارید،
            آن را ذخیره کنید یا جانشین را روی «موتور ساختاری داخلی» بگذارید.
          </p>
        )}
        <p className="text-[0.65625rem] leading-5 text-ink-400">
          سرویس برنامه: {summary.app.available ? `فعال (${summary.app.model})` : 'فعال نیست'} — انتخاب «سرویس برنامه»
          یعنی اجازهٔ استفادهٔ صریح از کلید برنامه در صورت خطای کلید شخصی.
        </p>
      </div>

      <div className="rounded-xl bg-surface-2 px-3.5 py-3 text-[0.6875rem] leading-6 text-ink-500 dark:bg-surface-2 dark:text-ink-400">
        <p className="mb-1 flex items-center gap-1.5 font-semibold text-ink-700 dark:text-ink-200">
          <ShieldCheckIcon className="h-4 w-4" aria-hidden="true" /> امنیت و جداسازی
        </p>
        <ul className="list-disc space-y-0.5 pe-5">
          <li>کلید با AES-256-GCM در سرور رمزنگاری می‌شود و هرگز در پاسخ API، لاگ یا پیام خطا نمایش داده نمی‌شود.</li>
          <li>هر حساب فقط به کلید خودش دسترسی دارد؛ کلیدها بین کاربران به اشتراک گذاشته نمی‌شوند.</li>
          <li>آدرس سفارشی قبل از ذخیره و قبل از هر درخواست بررسی می‌شود: HTTPS عمومی، بدون اعتبارنامه در URL، بدون ریدایرکت و با زمان محدود.</li>
          <li>حذف کلید، آن را از پایگاه داده پاک می‌کند و استفادهٔ شخصی را خاموش می‌کند.</li>
        </ul>
      </div>
    </div>
  );
}

export default AISettingsPanel;
