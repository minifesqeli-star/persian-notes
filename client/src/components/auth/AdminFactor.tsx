import { useEffect, useState, type ReactNode } from 'react';
import { api } from '@/api/client';

interface Status { verified: boolean; configured?: boolean; remaining?: number | null }

export function AdminFactor({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>();
  const [error, setError] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    api<Status>('/auth/admin-session').then(s => { if (live) setStatus(s); })
      .catch(() => { if (live) setError('وضعیت ورود دریافت نشد. صفحه را دوباره بارگذاری کنید.'); });
    return () => { live = false; };
  }, []);
  useEffect(() => {
    if (!status?.verified || !status.remaining) return;
    const expires = Date.now() + status.remaining * 1000;
    const expire = () => setStatus({ verified: false, configured: true });
    const check = () => { if (Date.now() >= expires) expire(); };
    const timer = window.setTimeout(expire, status.remaining * 1000);
    document.addEventListener('visibilitychange', check);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', check); };
  }, [status]);

  if (status?.verified) return <>{children}</>;
  return <section dir="rtl" className="mx-auto my-12 w-full max-w-sm space-y-4 rounded-2xl bg-surface p-6 shadow-sm">
    <h1 className="text-lg font-bold">تأیید دومرحله‌ای مدیر</h1>
    {!status && !error && <p role="status">در حال بررسی نشست…</p>}
    {status?.configured === false && <p>برای فعال‌سازی یا بازیابی دسترسی با مسئول سرور تماس بگیرید.</p>}
    {status?.configured && <form className="space-y-4" onSubmit={async e => {
      e.preventDefault();
      if (busy || code.length !== 6) return;
      setBusy(true); setError('');
      try {
        setStatus(await api<Status>('/auth/admin-session', { method: 'POST', body: { code } }));
      } catch (e) {
        setError(e instanceof Error ? e.message : 'تأیید انجام نشد.');
      } finally { setCode(''); setBusy(false); }
    }}>
      <label className="block text-sm" htmlFor="admin-factor">کد شش‌رقمی برنامهٔ احراز هویت را وارد کنید.</label>
      <input id="admin-factor" className="w-full rounded-xl border bg-transparent p-3 text-center text-xl tracking-widest"
        autoComplete="one-time-code" inputMode="numeric" dir="ltr" value={code} disabled={busy}
        onChange={e => setCode(e.target.value.replace(/[۰-۹٠-٩]/g, c => String(c.charCodeAt(0) & 15))
          .replace(/\D/g,'').slice(0,6))} />
      <button className="w-full rounded-xl bg-accent-500 p-3 font-semibold text-white disabled:opacity-50"
        disabled={busy || code.length !== 6}>{busy ? 'در حال بررسی…' : 'ورود به مدیریت'}</button>
    </form>}
    {error && <p role="alert">{error}</p>}
    <a className="block text-sm underline" href="/">بازگشت به خانه</a>
  </section>;
}
