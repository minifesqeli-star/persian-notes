import { useState, type FormEvent } from 'react';
import { CloseIcon, LetterOpenedIcon } from '@/components/icons';
import { useApp } from '@/store/AppProvider';
import { Button, Spinner } from '@/components/ui';

/**
 * «ایمیل تأیید نشده» strip for signed-in users.
 *
 * Only rendered when the server actually reports `emailVerified === false`,
 * i.e. when verification is enabled on that deployment — so an install with
 * no mail provider never shows a notice nobody can act on. The code input
 * lives inside the strip instead of a modal: one step, no route, and the
 * user never loses the page they were on.
 */
export function EmailVerifyNotice() {
  const { user, sendEmailCode, verifyEmail } = useApp();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  if (!user || user.emailVerified !== false) return null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (code.length !== 6) {
      setError('کد تأیید ۶ رقم است.');
      return;
    }
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      /* success clears user.emailVerified, so this component unmounts itself */
      await verifyEmail(code);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const send = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      await sendEmailCode();
      setNote('کد فرستاده شد.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="border-b border-line bg-amber-50/70 px-3 py-2 text-xs leading-5 text-amber-900 dark:border-white/10 dark:bg-amber-950/25 dark:text-amber-200">
      <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-x-2 gap-y-1">
        <LetterOpenedIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
        <p className="min-w-0 grow">
          ایمیل حسابتان تأیید نشده است؛ برای دریافت رسید و بازیابی حساب، تأییدش کنید.
        </p>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls="email-verify-form"
          className="shrink-0 rounded-lg px-2 py-1 font-semibold underline decoration-amber-400 underline-offset-2 hover:text-amber-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 dark:hover:text-white"
        >
          {open ? 'بستن' : 'تأیید ایمیل'}
        </button>
      </div>

      {open && (
        <form id="email-verify-form" onSubmit={submit} className="mx-auto mt-2 flex max-w-3xl flex-wrap items-center gap-2">
          <input
            value={code}
            onChange={(e) => {
              setCode(e.target.value.replace(/\D/g, '').slice(0, 6));
              setError(null);
            }}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            aria-label="کد تأیید ایمیل"
            aria-invalid={error ? true : undefined}
            disabled={busy}
            className="min-h-9 w-28 rounded-lg bg-white px-2 text-center text-sm tracking-[0.3em] text-ink-900 pn-shadow-input focus-visible:pn-shadow-input-focus dark:bg-ink-950 dark:text-ink-100"
          />
          <Button type="submit" disabled={busy || code.length !== 6} className="min-h-9 justify-center px-3">
            {busy && <Spinner />}
            تأیید
          </Button>
          <Button type="button" variant="secondary" onClick={send} disabled={busy} className="min-h-9 justify-center px-3">
            ارسال کد
          </Button>
          {error && (
            <p role="alert" className="flex items-center gap-1 text-amber-900 dark:text-amber-200">
              <CloseIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {error}
            </p>
          )}
          {note && !error && (
            <p role="status" className="text-emerald-700 dark:text-emerald-300">
              {note}
            </p>
          )}
        </form>
      )}
    </div>
  );
}
