import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type RefObject,
} from 'react';
import { flushSync } from 'react-dom';
import { useIsPhone } from '@/hooks/useIsPhone';
import { Link, useNavigate } from 'react-router-dom';
import {
  AddIcon,
  ArrowRightIcon,
  BellIcon,
  CheckCircleIcon,
  CheckIcon,
  DangerCircleIcon,
  EyeClosedIcon,
  EyeIcon,
  LetterOpenedIcon,
  LockIcon,
  RefreshIcon,
  UserIcon,
  UserRoundedIcon,
  WiFiOffIcon,
  type IconComponent,
} from '@/components/icons';
import { useApp } from '@/store/AppProvider';
import { ApiRequestError } from '@/api/client';
import { authApi } from '@/api/endpoints';
import { AuthShell } from '@/components/auth/AuthShell';
import { AuthInput } from '@/components/auth/AuthInput';
import { CodeInput } from '@/components/auth/CodeInput';
import { GoogleSignIn } from '@/components/auth/GoogleSignIn';
import { PasswordStrength } from '@/components/auth/PasswordStrength';
import { Button, Spinner } from '@/components/ui';

/* One box serves everything: login, signup and password recovery. There is no
   separate «ورود / ثبتنام» control any more — the mode is a state of this one
   form, switched by the link under the button, so the card never reads as two
   stacked boxes. */
type Mode = 'login' | 'register' | 'reset';
type FieldName = 'name' | 'username' | 'email' | 'password' | 'confirm';
type Values = { name: string; username: string; email: string; password: string; confirm: string };
type ResetValues = { email: string; code: string; password: string; confirm: string };
type ResetField = keyof ResetValues;
type ResetFieldErr = Partial<Record<ResetField, string>>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Optional public handle — mirrors the server's USERNAME_RE exactly. */
const USERNAME_RE = /^[a-z0-9_-]{3,24}$/;

const PASSWORD_MIN = 8;
const RESEND_SECONDS = 60;

/** Persian digits inside Persian sentences (۸، ۳ …) — the app is fa-IR */
const faNum = (n: number) => String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
/** 59 → «۰:۵۹» — the resend countdown */
const mmss = (seconds: number) =>
  `${faNum(Math.floor(seconds / 60))}:${faNum(seconds % 60).padStart(2, '۰')}`;
/** keep the client caps in step with the server's zod schema */
const MAX = { name: 80, email: 200, password: 128, username: 24 } as const;

type StepId = 'profile' | 'email' | 'password';
type Step = { id: StepId; label: string; fields: FieldName[] };

/** Signup is three short screens: who you are, the address (and its code, in
 *  the SAME box), then the password.
 *
 *  The code is confirmed BEFORE the account exists, so an inbox nobody can
 *  read never becomes an account. It lives inside the email step instead of a
 *  fourth screen: the address and the code that proves it are one idea.
 *  Where the server cannot deliver mail (GET /auth/features) the same step
 *  simply never draws the boxes. */
function registerSteps(withVerify: boolean): Step[] {
  return [
    { id: 'profile', label: 'مشخصات', fields: ['name', 'username'] },
    { id: 'email', label: withVerify ? 'ایمیل و تأیید' : 'ایمیل', fields: ['email'] },
    { id: 'password', label: 'رمز عبور', fields: ['password', 'confirm'] },
  ];
}

/** One icon per step, so the trail is understood before it is read. */
const STEP_ICONS: Record<StepId, IconComponent> = {
  profile: UserRoundedIcon,
  email: LetterOpenedIcon,
  password: LockIcon,
};

/** Fast client-side validation (UX layer only — the server re-validates
 *  everything with zod, and its word is the authoritative one). Persian,
 *  plain-language messages; no internal detail ever reaches the user. */
function validate(mode: Mode, v: Values): Partial<Record<FieldName, string>> {
  const errs: Partial<Record<FieldName, string>> = {};
  if (mode === 'register' && v.name.trim().length < 2) errs.name = 'نام باید حداقل ۲ حرف باشد.';
  if (mode === 'register' && v.username.trim() && !USERNAME_RE.test(v.username.trim().toLowerCase()))
    errs.username = 'آیدی باید ۳ تا ۲۴ کاراکتر لاتین، رقم، خط تیره یا زیرخط باشد.';
  if (!v.email.trim()) errs.email = 'ایمیل را وارد کنید.';
  else if (!EMAIL_RE.test(v.email.trim())) errs.email = 'ایمیل واردشده معتبر نیست.';
  if (!v.password) errs.password = 'رمز عبور را وارد کنید.';
  else if (mode === 'register' && v.password.length < PASSWORD_MIN)
    errs.password = `رمز عبور باید حداقل ${faNum(PASSWORD_MIN)} کاراکتر باشد.`;
  if (mode === 'register' && v.confirm !== v.password)
    errs.confirm = 'تکرار رمز عبور با رمز عبور یکسان نیست.';
  return errs;
}

/** Order used to focus the first broken field after a failed submit. */
const FIELD_ORDER: Record<'login' | 'register', FieldName[]> = {
  login: ['email', 'password'],
  register: ['name', 'username', 'email', 'password', 'confirm'],
};

/**
 * Centred three-step trail.
 *
 * The old row hugged one side because each item sized to its own label and the
 * connector lines absorbed the rest. Here every step is an equal column: the
 * circle is centred over its label and a single hairline runs between the
 * first and last circle (16.7% inset on both sides of a 3-column grid), with
 * an accent fill for the part already walked. A completed step is a button —
 * going back is a click, not a guess.
 */
function StepTrail({
  steps,
  phone,
  current,
  onJump,
  busy,
}: {
  steps: Step[];
  phone: boolean;
  current: number;
  onJump: (index: number) => void;
  busy: boolean;
}) {
  const progress = steps.length > 1 ? (current / (steps.length - 1)) * 100 : 0;

  return (
    <nav className="pn-auth-steps" aria-label="مراحل ثبت‌نام">
      <div className="relative">
        <div
          aria-hidden="true"
          className="absolute top-4 right-[16.6667%] left-[16.6667%] h-px bg-[#E7E7EC]"
        >
          <span
            className="absolute top-0 right-0 h-px bg-[#007AFF] transition-[width] duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>

        <ol className="relative grid grid-cols-3">
          {steps.map((s, i) => {
            const Icon = STEP_ICONS[s.id];
            const done = i < current;
            const active = i === current;
            return (
              <li key={s.id} className="flex min-w-0 flex-col items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => done && onJump(i)}
                  disabled={!done || busy}
                  aria-current={active ? 'step' : undefined}
                  aria-label={`مرحله ${faNum(i + 1)}: ${s.label}${done ? ' (تکمیل‌شده)' : ''}`}
                  className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-[#007AFF]/40 ${
                    active
                      ? 'bg-[#007AFF] text-white'
                      : done
                        ? 'bg-[#EAF2FF] text-[#007AFF] hover:bg-[#DCE9FF]'
                        : 'bg-[#F5F5F7] text-[#AAAAAA]'
                  }`}
                >
                  {done ? (
                    <CheckIcon className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  )}
                  {phone && <span>{s.id === 'email' ? 'ایمیل' : s.label}</span>}
                </button>
                {!phone && (
                  <span
                    className={`w-full text-center text-[0.6875rem] leading-5 ${
                      active
                        ? 'font-semibold text-[#1D1D1F]'
                        : 'text-[#8A8A8F]'
                    }`}
                  >
                    {s.label}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </nav>
  );
}

function CodeActions({ phone, sent, busy, resendIn, onResend, onEdit }: {
  phone: boolean;
  sent: boolean;
  busy: boolean;
  resendIn: number;
  onResend: () => void;
  onEdit: () => void;
}) {
  return (
    <>
      {!phone && (
        <div className="mt-1 min-h-6">
          {sent && (
            <p
              role="status"
              className="flex items-center gap-1.5 text-xs leading-6 text-emerald-700 "
            >
              <CheckCircleIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
              کد ۶ رقمی ارسال شد.
            </p>
          )}
        </div>
      )}
      <div className="pn-code-actions mt-2 flex flex-wrap items-center gap-2">
        {/* the wait is visible: a disabled «ارسال دوباره» with no
            explanation reads as a broken button */}
        <button
          type="button"
          onClick={onResend}
          disabled={busy || !sent || resendIn > 0}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-[12px] border border-[#E7E7EC] px-2.5 text-xs font-medium text-[#4A4A4F] transition-colors hover:border-[#D6D6DD] hover:text-[#1D1D1F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF]/45 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-[#E7E7EC] disabled:hover:text-[#4A4A4F]"
        >
          <RefreshIcon className="h-3.5 w-3.5" aria-hidden="true" />
          {resendIn > 0 ? `ارسال دوباره تا ${mmss(resendIn)}` : 'ارسال دوبارهٔ کد'}
        </button>
        <button
          type="button"
          onClick={onEdit}
          disabled={busy}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-[12px] border border-[#E7E7EC] px-2.5 text-xs font-medium text-[#4A4A4F] transition-colors hover:border-[#D6D6DD] hover:text-[#1D1D1F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF]/45 disabled:opacity-50"
        >
          <LetterOpenedIcon className="h-3.5 w-3.5" aria-hidden="true" />
          تغییر ایمیل
        </button>
      </div>
    </>
  );
}

export default function LoginPage({ initialMode = 'login' }: { initialMode?: Mode }) {
  const { login, register, resetPassword, loginWithGoogle, online } = useApp();
  const navigate = useNavigate();
  const phone = useIsPhone();
  const [showUsername, setShowUsername] = useState(false);

  const [mode, setMode] = useState<Mode>(initialMode);
  const [step, setStep] = useState(0);
  const [values, setValues] = useState<Values>({
    name: '',
    username: '',
    email: '',
    password: '',
    confirm: '',
  });
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [fieldErr, setFieldErr] = useState<Partial<Record<FieldName, string>>>({});
  /* tone lets a 429 (rate limit) read as a warning, not a failure */
  const [formErr, setFormErr] = useState<{ tone: 'error' | 'warn'; text: string } | null>(null);

  /* the two consents of the last signup step: terms are required, the
     announcement list is not */
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [consentErr, setConsentErr] = useState<string | null>(null);
  const termsRef = useRef<HTMLInputElement>(null);

  /* Email ownership is proven INSIDE the email step. The capability comes from
     the server, so a deployment with no mail provider never draws a code box. */
  const [verification, setVerification] = useState<'loading' | 'unavailable' | 'required' | 'disabled'>('loading');
  const verifyFeature = verification === 'required';
  /* null → Google sign-in is not configured, and the button is not drawn */
  const [googleClientId, setGoogleClientId] = useState<string | null>(null);
  const [codeSent, setCodeSent] = useState(false);
  /** seconds left before «ارسال دوباره» is allowed again — the server's 60s
   *  window, shown instead of letting people press a button that fails */
  const [resendIn, setResendIn] = useState(0);
  const [code, setCode] = useState('');
  const [codeErr, setCodeErr] = useState<string | null>(null);
  /** signed proof from /auth/email/confirm — /auth/register demands it */
  const [emailProof, setEmailProof] = useState<string | null>(null);
  const [proofEmail, setProofEmail] = useState<string | null>(null);

  /* password recovery lives in the same card in two screens: (1) email + code,
     (2) new password. On phones the code replaces the editable address. */
  const [resetStep, setResetStep] = useState(0);
  const [resetSent, setResetSent] = useState(false);
  const [reset, setReset] = useState<ResetValues>({ email: '', code: '', password: '', confirm: '' });
  const [resetFieldErr, setResetFieldErr] = useState<ResetFieldErr>({});

  // Only an explicit false from the server permits signup without a code.
  // A slow or failed request must not silently skip email confirmation.
  useEffect(() => {
    if (verification !== 'loading') return;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      controller.abort();
      setVerification('unavailable');
    }, 12000);
    authApi
      .features(controller.signal)
      .then((features) => {
        if (controller.signal.aborted) return;
        if (typeof features?.emailVerification !== 'boolean') {
          setVerification('unavailable');
          return;
        }
        setVerification(features.emailVerification ? 'required' : 'disabled');
        setGoogleClientId(features.googleClientId ?? null);
      })
      .catch(() => {
        if (!controller.signal.aborted) setVerification('unavailable');
      })
      .finally(() => window.clearTimeout(timeout));
    return () => {
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [verification]);

  const nameRef = useRef<HTMLInputElement>(null);
  const usernameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const resetEmailRef = useRef<HTMLInputElement>(null);
  const resetPasswordRef = useRef<HTMLInputElement>(null);
  const resetConfirmRef = useRef<HTMLInputElement>(null);
  /** the server-error banner; focused after a failed attempt so keyboard and
   *  screen-reader users are taken to the explanation instead of being left
   *  on a submit button with no visible change */
  const formErrRef = useRef<HTMLDivElement>(null);
  const summaryRef = useRef<HTMLDivElement>(null);

  const fieldRefs: Record<FieldName, RefObject<HTMLInputElement>> = {
    name: nameRef,
    username: usernameRef,
    email: emailRef,
    password: passwordRef,
    confirm: confirmRef,
  };

  const steps = useMemo(() => registerSteps(verifyFeature), [verifyFeature]);
  /* clamp: losing a step must never leave the caret past the end */
  const currentStep = Math.min(step, steps.length - 1);
  const stepId: StepId = mode === 'login' ? 'profile' : steps[currentStep].id;
  const isLastStep = currentStep === steps.length - 1;
  const emailStep = mode === 'register' && stepId === 'email';
  const checkingEmail = emailStep && verification === 'loading';
  const checkFailed = emailStep && verification === 'unavailable';
  const emailVerifiedHere = Boolean(emailProof) && proofEmail === values.email.trim();

  /* Every message that is currently visible, in one place: the summary at the
     top of the card and the inline lines below share this list, so they can
     never disagree. */
  const visibleErrors = useMemo(() => {
    if (mode === 'reset') {
      return Object.entries(resetFieldErr).filter(([, m]) => Boolean(m)) as [string, string][];
    }
    return Object.entries(fieldErr).filter(([, m]) => Boolean(m)) as [string, string][];
  }, [mode, fieldErr, resetFieldErr]);
  const showSummary = !phone && submitted && visibleErrors.length > 1;

  /* Land on the first field of the current screen. On the very first paint
     this only happens on desktop, so the mobile keyboard never opens before
     the user taps something. The code box focuses itself. */
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const desktop = window.matchMedia('(min-width: 1024px)').matches;
    if (mode === 'reset') {
      if (resetStep === 1) resetPasswordRef.current?.focus();
      else if (!resetSent && desktop) resetEmailRef.current?.focus();
      return;
    }
    if (currentStep === 0 && !desktop) return;
    const target: FieldName | undefined =
      mode === 'login' ? 'email' : steps[currentStep].fields[0];
    if (!target) return;
    fieldRefs[target].current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, currentStep, stepId, resetSent, resetStep]);

  /* a server error is announced by role="alert"; this also moves the caret so
     pressing Tab continues from the message, not from the button */
  useEffect(() => {
    if (formErr) formErrRef.current?.focus();
  }, [formErr]);

  /* the summary only exists after the render that showed it, so the caret is
     moved here and not inside the submit handler (the ref was still null
     there and focus stayed on the field behind it) */
  useEffect(() => {
    if (showSummary) summaryRef.current?.focus();
  }, [showSummary]);

  /* the resend countdown ticks once a second and stops at zero */
  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = window.setTimeout(() => setResendIn((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [resendIn]);

  /** Take the caret to the first broken field. The click that triggered the
   *  validation also parks focus on the submit button, so the same field is
   *  focused again on the next frame — that loses the race the plain call
   *  sometimes lost on mouse input. */
  const focusField = (field: FieldName | undefined | null) => {
    if (!field) return;
    const node = fieldRefs[field].current;
    if (!node) return;
    node.focus();
    window.requestAnimationFrame(() => {
      if (document.activeElement !== node) node.focus();
    });
  };

  const switchMode = (next: Mode) => {
    if (busy || next === mode) return;
    setMode(next);
    setStep(0);
    setFieldErr({});
    setFormErr(null);
    setSubmitted(false);
    setConsentErr(null);
    setCodeErr(null);
    setResendIn(0);
    /* never carry a typed secret from one form into the other */
    setValues((prev) => ({ ...prev, password: '', confirm: '' }));
    setShowPw(false);
    if (next !== 'reset') navigate(next === 'login' ? '/login' : '/signup', { replace: true });
  };

  const change = (field: FieldName, value: string) => {
    const next = { ...values, [field]: value };
    setValues(next);
    /* a confirmation covers the exact address that was confirmed — editing it
       drops the proof (and any code already sent), so both have to be earned
       again for the new address */
    if (field === 'email' && value.trim() !== values.email.trim()) {
      if (codeSent) {
        setCodeSent(false);
        setCode('');
        setCodeErr(null);
        setResendIn(0);
      }
      if (proofEmail && value.trim() !== proofEmail) {
        setEmailProof(null);
        setProofEmail(null);
      }
    }
    /* an error must never outlive the thing that caused it: refresh just this
       field's message as the user types, and drop it once it is valid again */
    setFieldErr((prev) => {
      if (!prev[field]) return prev;
      const errs = validate(mode, next);
      const updated = { ...prev };
      if (errs[field]) updated[field] = errs[field];
      else delete updated[field];
      return updated;
    });
  };

  const blur = (field: FieldName) => () => {
    /* don't nag about an untouched empty field — only once it has content or
       the user already tried to continue */
    if (!values[field] && !submitted) return;
    const errs = validate(mode, values);
    setFieldErr((prev) => {
      const updated = { ...prev };
      if (errs[field]) updated[field] = errs[field];
      else delete updated[field];
      return updated;
    });
  };

  /** every rule is checked, but only the current step's messages are shown */
  const stepErrors = () => {
    const all = validate(mode, values);
    if (mode === 'login') return all;
    const out: Partial<Record<FieldName, string>> = {};
    for (const field of steps[currentStep].fields) {
      const message = all[field];
      if (message) out[field] = message;
    }
    return out;
  };

  const goNext = () => {
    const errs = stepErrors();
    setSubmitted(true);
    setFieldErr(errs);
    if (Object.keys(errs).length > 0) {
      focusField(steps[currentStep].fields.find((f) => errs[f]));
      return;
    }
    setFieldErr({});
    setSubmitted(false);
    setFormErr(null);
    setStep((s) => Math.min(s + 1, steps.length - 1));
  };

  const goBack = () => {
    if (busy) return;
    setStep((s) => Math.max(s - 1, 0));
    setFieldErr({});
    setSubmitted(false);
    setFormErr(null);
    setCodeErr(null);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return; // a request already in flight — never double-submit
    if (mode === 'reset') {
      await submitReset();
      return;
    }
    /* the email step mails the code AND confirms it in place */
    if (emailStep) {
      if (checkingEmail) return;
      if (checkFailed) {
        setVerification('loading');
        return;
      }
      if (verification === 'disabled' || emailVerifiedHere) {
        goNext();
        return;
      }
      if (!codeSent) {
        await requestCode();
        return;
      }
      await confirmCode();
      return;
    }
    /* signup walks through its steps first; only the last one talks to the API */
    if (mode === 'register' && !isLastStep) {
      goNext();
      return;
    }

    setSubmitted(true);
    const errs = validate(mode, values);
    setFieldErr(errs);
    setFormErr(null);
    /* terms are a hard block on the final screen — as a consent should be */
    if (mode === 'register' && !acceptTerms) {
      setConsentErr('برای ساخت حساب باید قوانین و شرایط استفاده را بپذیرید.');
      if (!phone || !Object.keys(errs).length) {
        termsRef.current?.focus();
        return;
      }
    }
    if (Object.keys(errs).length > 0) {
      const first = FIELD_ORDER[mode === 'login' ? 'login' : 'register'].find((f) => errs[f]);
      /* more than one problem: the summary takes the caret (see the effect
         above) and names every one of them; a single one is handled by its
         own field */
      if (phone || Object.keys(errs).length === 1) focusField(first);
      return;
    }

    setBusy(true);
    try {
      if (mode === 'login') {
        await login(values.email.trim(), values.password);
      } else {
        await register(
          values.name.trim(),
          values.email.trim(),
          values.password,
          values.username.trim().toLowerCase() || undefined,
          emailProof ?? undefined,
          { acceptTerms, marketingOptIn },
        );
      }
      navigate('/', { replace: true });
    } catch (err) {
      if (err instanceof ApiRequestError && err.offline) {
        setFormErr({
          tone: 'error',
          text: 'اتصال به سرور برقرار نیست. اتصال اینترنت را بررسی کنید و دوباره تلاش کنید.',
        });
      } else if (err instanceof ApiRequestError && err.status === 429) {
        /* too many failed attempts (server-side, IP+email) — a warning, not an error */
        setFormErr({ tone: 'warn', text: err.message });
      } else {
        /* server messages are already Persian + generic (no enumeration) */
        setFormErr({ tone: 'error', text: (err as Error).message });
      }
    } finally {
      setBusy(false);
    }
  };

  const pwToggle = (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => setShowPw((s) => !s)}
      aria-label={showPw ? 'پنهان کردن رمز عبور' : 'نمایش رمز عبور'}
      aria-pressed={showPw}
      aria-controls={
        mode === 'reset'
          ? 'auth-reset-password auth-reset-confirm'
          : mode === 'register'
            ? 'auth-password auth-confirm'
            : 'auth-password'
      }
      disabled={busy}
      className="flex h-8 w-8 items-center justify-center rounded-xl text-[#AAAAAA] transition-colors hover:bg-[#F5F5F7] hover:text-[#1D1D1F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 disabled:opacity-40   "
    >
      {showPw ? (
        <EyeClosedIcon className="h-4 w-4" aria-hidden="true" />
      ) : (
        <EyeIcon className="h-4 w-4" aria-hidden="true" />
      )}
    </button>
  );

  /** Mail the code for the address on screen, keeping the user on this step. */
  const requestCode = async () => {
    const errs = stepErrors();
    setSubmitted(true);
    setFieldErr(errs);
    if (Object.keys(errs).length > 0) {
      focusField('email');
      return;
    }
    setBusy(true);
    setFormErr(null);
    try {
      await authApi.startEmailCode(values.email.trim());
      setFieldErr({});
      setSubmitted(false);
      setCodeSent(true);
      setResendIn(RESEND_SECONDS);
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 429) {
        /* a code went out less than a minute ago — it is still the valid one */
        setFieldErr({});
        setSubmitted(false);
        setCodeSent(true);
        setResendIn(RESEND_SECONDS);
        return;
      }
      setFormErr({ tone: 'error', text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };

  /** Code box: the server mints a short-lived proof that /register demands.
   *  `override` is the value the last box just produced — state has not
   *  re-rendered yet when auto-submit fires, so it cannot be read from here. */
  const confirmCode = async (override?: string) => {
    if (busy) return;
    const clean = (override ?? code).replace(/\D/g, '');
    if (clean.length !== 6) {
      setCodeErr('کد تأیید ۶ رقم است.');
      return;
    }
    setBusy(true);
    setCodeErr(null);
    setFormErr(null);
    try {
      const { emailProof: proof } = await authApi.confirmEmailCode(values.email.trim(), clean);
      setEmailProof(proof);
      setProofEmail(values.email.trim());
      setCode('');
      setCodeSent(false);
      goNext();
    } catch (err) {
      setCodeErr((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const resendCode = async () => {
    if (busy) return;
    setBusy(true);
    setCodeErr(null);
    setFormErr(null);
    try {
      await authApi.startEmailCode(values.email.trim());
      setCode('');
      setCodeErr(null);
      setCodeSent(true);
      setResendIn(RESEND_SECONDS);
    } catch (err) {
      setCodeErr((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  /** Drop the proof so the address (and its code) can be changed. */
  const editEmail = () => {
    if (busy) return;
    setEmailProof(null);
    setProofEmail(null);
    setCode('');
    setCodeErr(null);
    setCodeSent(false);
    setResendIn(0);
    window.requestAnimationFrame(() => emailRef.current?.focus());
  };

  /** Google sign-in: the popup hands over a one-time code, the server trades
   *  it with Google and this session starts exactly like a password login. */
  const handleGoogleCode = async (code: string) => {
    if (busy) return;
    setBusy(true);
    setFormErr(null);
    try {
      await loginWithGoogle(code);
      navigate('/', { replace: true });
    } catch (err) {
      setFormErr({ tone: 'error', text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };

  /* ── password recovery ──────────────────────────────────────────────── */

  const startReset = () => {
    if (busy) return;
    setMode('reset');
    setResetStep(0);
    setResetSent(false);
    setResendIn(0);
    setFormErr(null);
    setResetFieldErr({});
    setSubmitted(false);
    setReset({ email: values.email.trim(), code: '', password: '', confirm: '' });
    setShowPw(false);
    navigate('/login', { replace: true });
  };

  /** Send (or resend) the recovery code. The 60s window is mirrored in the
   *  chip under the boxes, so this is never clicked straight into a 429. */
  const sendResetCode = async (email = reset.email.trim()) => {
    setBusy(true);
    try {
      await authApi.forgotPassword(email);
      setReset((r) => ({ ...r, email }));
      setResetFieldErr({});
      setSubmitted(false);
      setResetSent(true);
      setResendIn(RESEND_SECONDS);
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 429) {
        /* a code was sent less than a minute ago and is still the valid one */
        setResetFieldErr({});
        setSubmitted(false);
        setResetSent(true);
        setResendIn(RESEND_SECONDS);
        return;
      }
      setFormErr({
        tone: 'error',
        text: (err as Error).message,
      });
    } finally {
      setBusy(false);
    }
  };

  /** back to the email field — the code in flight belongs to another inbox */
  const editResetEmail = () => {
    if (busy) return;
    setResetSent(false);
    setResendIn(0);
    setReset((r) => ({ ...r, code: '' }));
    setResetFieldErr({});
    setSubmitted(false);
    window.requestAnimationFrame(() => resetEmailRef.current?.focus());
  };

  const submitReset = async () => {
    setFormErr(null);

    /* ── screen 1: the email, then its code ─────────────────────────────── */
    if (resetStep === 0) {
      const email = reset.email.trim();
      if (!resetSent) {
        const errs: ResetFieldErr = {};
        if (!email) errs.email = 'ایمیل را وارد کنید.';
        else if (!EMAIL_RE.test(email)) errs.email = 'ایمیل واردشده معتبر نیست.';
        setResetFieldErr(errs);
        setSubmitted(true);
        if (Object.keys(errs).length > 0) {
          resetEmailRef.current?.focus();
          return;
        }
        await sendResetCode(email);
        return;
      }
      if (reset.code.replace(/\D/g, '').length !== 6) {
        setResetFieldErr({ code: 'کد تأیید ۶ رقم است.' });
        setSubmitted(true);
        return;
      }
      /* the code is proven by the server together with the new password; this
         screen only makes sure six digits are actually there */
      setResetFieldErr({});
      setSubmitted(false);
      setResetStep(1);
      return;
    }

    /* ── screen 2: the new password ─────────────────────────────────────── */
    const clean = reset.code.replace(/\D/g, '');
    const errs: ResetFieldErr = {};
    if (!reset.password) errs.password = 'رمز عبور تازه را وارد کنید.';
    else if (reset.password.length < PASSWORD_MIN)
      errs.password = `رمز عبور باید حداقل ${faNum(PASSWORD_MIN)} کاراکتر باشد.`;
    if (reset.confirm !== reset.password) errs.confirm = 'تکرار رمز عبور با رمز عبور یکسان نیست.';
    setResetFieldErr(errs);
    setSubmitted(true);
    if (errs.password) {
      resetPasswordRef.current?.focus();
      return;
    }
    if (errs.confirm) {
      resetConfirmRef.current?.focus();
      return;
    }
    if (Object.keys(errs).length > 0) return;

    setBusy(true);
    try {
      await resetPassword(reset.email.trim(), clean, reset.password);
      navigate('/', { replace: true });
    } catch (err) {
      const message = (err as Error).message;
      /* a rejected code belongs to the screen that owns it, not to a banner
         over the password boxes */
      if (/کد/.test(message)) {
        setResetStep(0);
        setResetFieldErr({ code: message });
        setSubmitted(true);
      } else {
        setFormErr({
          tone: err instanceof ApiRequestError && err.status === 429 ? 'warn' : 'error',
          text: message,
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const busyLabel =
    mode === 'login'
      ? 'در حال ورود…'
      : mode === 'reset'
        ? resetStep === 1
          ? 'در حال تغییر رمز…'
          : 'در حال ارسال کد…'
        : stepId === 'email'
          ? codeSent
            ? 'در حال تأیید کد…'
            : 'در حال ارسال کد…'
          : 'در حال ساخت حساب…';

  const idleLabel =
    mode === 'login'
      ? 'ورود به دفترچه'
      : mode === 'reset'
        ? resetStep === 1
          ? 'تغییر رمز و ورود'
          : resetSent
            ? 'تأیید کد و ادامه'
            : 'ارسال کد بازیابی'
        : stepId === 'email'
          ? !verifyFeature || emailVerifiedHere
            ? 'ادامه'
            : codeSent
              ? 'تأیید کد و ادامه'
              : 'دریافت کد'
          : isLastStep
            ? 'ساخت حساب و شروع'
            : 'ادامه';

  /* Back exists wherever the wizard is past its first screen — signup steps
     and the second recovery screen. */
  const showBack = (mode === 'register' && currentStep > 0) || (mode === 'reset' && resetStep === 1);

  const resetPasswordField = (
    ref: RefObject<HTMLInputElement>,
    id: string,
    label: string,
    value: string,
    onValue: (v: string) => void,
    error: string | undefined,
    withToggle: boolean,
  ) => (
    <AuthInput
      ref={ref}
      id={id}
      name={id}
      type={showPw ? 'text' : 'password'}
      label={label}
      placeholder={phone ? (withToggle ? `حداقل ${faNum(PASSWORD_MIN)} کاراکتر` : 'رمز تازه رو دوباره بنویس') : undefined}
      icon={<LockIcon className="h-4 w-4" />}
      trailing={withToggle ? pwToggle : undefined}
      value={value}
      onChange={(e) => onValue(e.target.value)}
      autoComplete="new-password"
      maxLength={MAX.password}
      enterKeyHint={phone && !withToggle ? 'go' : 'next'}
      /* locked until a code exists, so the order of the screen is obvious */
      disabled={busy || !resetSent}
      error={error}
    />
  );

  const cardTitle =
    mode === 'login'
      ? 'خوش برگشتی!'
      : mode === 'register'
        ? 'به سمپا نوت خوش اومدی!'
        : 'بازیابی رمز عبور';
  const cardSubtitle =
    mode === 'login'
      ? 'برای ادامه مسیرت ورود کن.'
      : mode === 'register'
        ? 'برای ادامه مسیرت ثبت‌نام کن.'
        : resetStep === 0
          ? 'کد بازیابی را به ایمیلتان می‌فرستیم.'
          : 'کد تأیید می‌شود؛ رمز تازه را انتخاب کنید.';

  const usernameVisible = !phone || showUsername || Boolean(values.username || fieldErr.username);
  const phoneHeading = () => {
    if (mode === 'login') return ['خوش برگشتی!', 'وارد شو و نوشتن جزوه‌هات رو ادامه بده.'];
    if (mode === 'reset') {
      if (resetStep === 1) return ['رمز تازه انتخاب کن', `رمزت باید حداقل ${faNum(PASSWORD_MIN)} کاراکتر داشته باشه.`];
      return ['بازیابی رمز عبور', resetSent ? 'کد ۶ رقمی رو به این ایمیل فرستادیم.' : 'کد بازیابی رو به ایمیل حسابت می‌فرستیم.'];
    }
    if (stepId === 'profile') return ['ثبت‌نام رایگان', 'برای ساخت اولین جزوه‌ات، اسمت رو بنویس.'];
    if (stepId === 'password') return ['یک رمز انتخاب کن', 'این آخرین مرحلهٔ ساخت حسابته.'];
    if (emailVerifiedHere) return ['ایمیل تأیید شد', 'برای انتخاب رمز عبور ادامه بده.'];
    if (codeSent) return ['تأیید ایمیل', 'کد ۶ رقمی ایمیلت رو وارد کن.'];
    if (checkingEmail || checkFailed) return ['ایمیلت رو وارد کن', 'برای ادامه، وضعیت تأیید ایمیل رو بررسی می‌کنیم.'];
    return ['ایمیلت رو وارد کن', verifyFeature ? 'برای دریافت کد ۶ رقمی، ایمیلت رو وارد کن.' : 'با این ایمیل وارد سمپا نوت می‌شی.'];
  };
  const [title, subtitle] = phone ? phoneHeading() : [cardTitle, cardSubtitle];

  return (
    <AuthShell phone={phone}>
      {!online && (
        <p
          role="status"
          className="mb-3 flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs leading-6 text-amber-700 pn-shadow-border  "
        >
          <WiFiOffIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
          اتصال اینترنت قطع به نظر می‌رسد؛ اگر ورود ناموفق بود، اتصال را بررسی کنید.
        </p>
      )}

      {/* ONE card for everything: login, signup steps and recovery all render
          in this same box, with the actions pinned to the bottom. The fixed
          min-height keeps it the same size from the login form to the third
          signup step, so nothing jumps between states. */}
      <form
        onSubmit={submit}
        onKeyDown={(event) => {
          if (!phone || event.key !== 'Enter' || event.nativeEvent.isComposing) return;
          const field = event.target;
          let next: HTMLInputElement | null = null;
          if (field === nameRef.current) next = usernameRef.current;
          if (field === emailRef.current && mode === 'login') next = passwordRef.current;
          if (field === passwordRef.current) next = confirmRef.current;
          if (field === resetPasswordRef.current) next = resetConfirmRef.current;
          if (next) {
            event.preventDefault();
            next.focus();
          }
        }}
        noValidate
        aria-busy={busy}
        className="pn-auth-card mx-auto flex w-full max-w-[26rem] flex-col gap-4 sm:gap-5 lg:max-w-none"
      >
        <div className="pn-auth-heading text-center" aria-live="polite">
          <h1 className="text-[1.5rem] font-extrabold leading-[1.6] tracking-tight text-[#1D1D1F] sm:text-[1.75rem]">
            {title}
          </h1>
          <p className="mt-1.5 text-sm leading-6 text-[#AAAAAA]">{subtitle}</p>
        </div>

        {mode === 'register' && (
          <StepTrail
            steps={steps}
            phone={phone}
            current={currentStep}
            onJump={(i) => {
              if (busy) return;
              setStep(i);
              setFieldErr({});
              setSubmitted(false);
              setFormErr(null);
            }}
            busy={busy}
          />
        )}

        {/* Error summary: when more than one field failed, the reader gets the
            full list in one place instead of hunting for red lines. The inline
            messages below still mark each field. */}
        {showSummary && (
          <div
            ref={summaryRef}
            tabIndex={-1}
            role="alert"
            className="rounded-xl bg-red-50 px-3 py-2.5 text-xs leading-6 text-red-700 pn-shadow-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400/60  "
          >
            <p className="mb-1 flex items-center gap-1.5 font-semibold">
              <DangerCircleIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
              برای ادامه این موارد را اصلاح کنید:
            </p>
            <ul className="list-inside list-disc space-y-0.5 pr-1">
              {visibleErrors.map(([field, message]) => (
                <li key={field}>{message}</li>
              ))}
            </ul>
          </div>
        )}

        {formErr && (
          <div
            ref={formErrRef}
            role="alert"
            tabIndex={-1}
            className={`flex items-start gap-2 rounded-xl px-3 py-2.5 text-xs leading-6 pn-shadow-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400/60 ${
              formErr.tone === 'warn'
                ? 'bg-amber-50 text-amber-800  '
                : 'bg-red-50 text-red-700  '
            }`}
          >
            <DangerCircleIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{formErr.text}</span>
          </div>
        )}

        {/* One field per row: horizontally paired fields made long Persian
            labels wrap and the two columns drift out of alignment. */}
        <div id="auth-fields" className="grid">
          {mode === 'login' && (
            <>
              <AuthInput
                ref={emailRef}
                id="auth-email"
                placeholder={phone ? 'name@example.com' : undefined}
                name="email"
                type="email"
                label="ایمیل"
                icon={<UserIcon className="h-4 w-4" />}
                value={values.email}
                onChange={(e) => change('email', e.target.value)}
                /* pasted addresses often carry a trailing space; trim on blur so
                   the field shows what the server will actually use */
                onBlur={() => {
                  const trimmed = values.email.trim();
                  if (trimmed !== values.email) change('email', trimmed);
                  blur('email')();
                }}
                required
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={MAX.email}
                enterKeyHint="next"
                disabled={busy}
                error={fieldErr.email}
              />
              <AuthInput
                ref={passwordRef}
                id="auth-password"
                placeholder={phone ? 'رمز عبورت رو وارد کن' : undefined}
                name="password"
                type={showPw ? 'text' : 'password'}
                label="رمز عبور"
                icon={<LockIcon className="h-4 w-4" />}
                trailing={pwToggle}
                value={values.password}
                onChange={(e) => change('password', e.target.value)}
                onBlur={blur('password')}
                required
                autoComplete="current-password"
                maxLength={MAX.password}
                enterKeyHint="go"
                disabled={busy}
                error={fieldErr.password}
              />
              {/* password recovery sits under the password it recovers, where
                  people look when the login fails — not in a footer far below */}
              <div className="-mt-0.5 flex justify-start">
                <button
                  type="button"
                  onClick={startReset}
                  disabled={busy}
                  className="rounded-xl px-0.5 py-1 text-xs font-medium text-[#007AFF] transition-colors hover:text-[#0069DB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF]/45 disabled:opacity-40"
                >
                  فراموشی رمز عبور؟
                </button>
              </div>
            </>
          )}

          {mode === 'register' && stepId === 'profile' && (
            <>
              <AuthInput
                ref={nameRef}
                id="auth-name"
                placeholder={phone ? 'مثلاً سارا محمدی' : undefined}
                name="name"
                label="نام و نام خانوادگی"
                icon={<UserRoundedIcon className="h-4 w-4" />}
                value={values.name}
                onChange={(e) => change('name', e.target.value)}
                onBlur={blur('name')}
                required
                autoComplete="name"
                maxLength={MAX.name}
                enterKeyHint={usernameVisible ? 'next' : 'go'}
                disabled={busy}
                error={fieldErr.name}
              />
              {usernameVisible ? (
                <AuthInput
                  ref={usernameRef}
                  id="auth-username"
                  placeholder={phone ? 'sara_m' : undefined}
                  name="username"
                  label="آیدی"
                  /* optional → an explicit pill beside the label, not just a
                     lighter type colour nobody notices */
                  optional
                  icon={<UserIcon className="h-4 w-4" />}
                  value={values.username}
                  /* lowercased as you type: what you see is exactly what is stored,
                     instead of silently changing case on submit */
                  onChange={(e) => change('username', e.target.value.toLowerCase())}
                  onBlur={blur('username')}
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={MAX.username}
                  enterKeyHint={phone ? 'go' : 'next'}
                  disabled={busy}
                  error={fieldErr.username}
                  /* last field of the step: no reserved error band under it, so
                     the empty space above «ادامه» goes away */
                  compact
                />
              ) : (
                <button
                  type="button"
                  className="pn-add-username"
                  onClick={() => {
                    flushSync(() => setShowUsername(true));
                    usernameRef.current?.focus();
                  }}
                >
                  <AddIcon className="h-4 w-4" aria-hidden="true" />
                  افزودن آیدی <span>(اختیاری)</span>
                </button>
              )}
            </>
          )}

          {/* ایمیل + کد تأیید در یک باکس: the address and the code that proves
              it are one idea, so the code appears right under the field it
              belongs to instead of on a separate step. */}
          {mode === 'register' && stepId === 'email' && (
            <>
              {phone && verifyFeature && codeSent ? (
                <bdi dir="ltr" className="pn-code-email">{values.email}</bdi>
              ) : (
                <AuthInput
                  ref={emailRef}
                  id="auth-email"
                  placeholder={phone ? 'name@example.com' : undefined}
                  name="email"
                  type="email"
                  label="ایمیل"
                  icon={<UserIcon className="h-4 w-4" />}
                  value={values.email}
                  onChange={(e) => change('email', e.target.value)}
                  onBlur={() => {
                    const trimmed = values.email.trim();
                    if (trimmed !== values.email) change('email', trimmed);
                    blur('email')();
                  }}
                  required
                  inputMode="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={MAX.email}
                  enterKeyHint={verifyFeature && !emailVerifiedHere ? 'send' : 'next'}
                  disabled={busy || emailVerifiedHere}
                  error={fieldErr.email}
                />
              )}

              {checkFailed && (
                <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm leading-6 text-red-700">
                  بررسی تنظیمات تأیید ایمیل انجام نشد. دوباره تلاش کن.
                </p>
              )}
              {verifyFeature && !emailVerifiedHere && (
                <div>
                  <CodeInput
                    value={code}
                    onChange={(next) => {
                      setCode(next);
                      setCodeErr(null);
                    }}
                    onComplete={(complete) => {
                      /* six digits are in — confirm without asking for a click */
                      void confirmCode(complete);
                    }}
                    disabled={busy || !codeSent}
                    invalid={Boolean(codeErr)}
                    autoFocus={codeSent}
                    error={codeErr ?? undefined}
                  />
                  {(!phone || codeSent) && (
                    <CodeActions
                      phone={phone}
                      sent={codeSent}
                      busy={busy}
                      resendIn={resendIn}
                      onResend={resendCode}
                      onEdit={editEmail}
                    />
                  )}
                </div>
              )}

              {verifyFeature && emailVerifiedHere && (
                <p className="flex flex-wrap items-center gap-1.5 text-xs leading-6 text-emerald-700 ">
                  <CheckCircleIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>ایمیل تأیید شد.</span>
                  <button
                    type="button"
                    onClick={editEmail}
                    disabled={busy}
                    className="rounded-full px-1 underline decoration-current/30 underline-offset-2 hover:text-emerald-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 disabled:opacity-40 "
                  >
                    تغییر
                  </button>
                </p>
              )}
            </>
          )}

          {mode === 'register' && stepId === 'password' && (
            <>
              <AuthInput
                ref={passwordRef}
                id="auth-password"
                placeholder={phone ? `حداقل ${faNum(PASSWORD_MIN)} کاراکتر` : undefined}
                name="password"
                type={showPw ? 'text' : 'password'}
                label="رمز عبور"
                icon={<LockIcon className="h-4 w-4" />}
                trailing={pwToggle}
                value={values.password}
                onChange={(e) => change('password', e.target.value)}
                onBlur={blur('password')}
                required
                autoComplete="new-password"
                maxLength={MAX.password}
                enterKeyHint="next"
                disabled={busy}
                error={fieldErr.password}
              />
              {!phone && (
                <p className="-mt-0.5 mb-1 text-[0.6875rem] leading-6 text-ink-400 ">
                  حداقل {faNum(PASSWORD_MIN)} کاراکتر؛ طول رمز از پیچیدگی تزئینی مهم‌تر است.
                </p>
              )}
              <AuthInput
                ref={confirmRef}
                id="auth-confirm"
                placeholder={phone ? 'رمز رو دوباره بنویس' : undefined}
                name="confirm"
                type={showPw ? 'text' : 'password'}
                label="تکرار رمز عبور"
                icon={<LockIcon className="h-4 w-4" />}
                value={values.confirm}
                onChange={(e) => change('confirm', e.target.value)}
                onBlur={blur('confirm')}
                required
                autoComplete="new-password"
                maxLength={MAX.password}
                enterKeyHint="go"
                disabled={busy}
                error={fieldErr.confirm}
              />
              {values.password && <PasswordStrength value={values.password} />}
            </>
          )}

          {mode === 'reset' && resetStep === 0 && (
            <>
              {phone && resetSent ? (
                <bdi dir="ltr" className="pn-code-email">{reset.email}</bdi>
              ) : (
                <AuthInput
                  ref={resetEmailRef}
                  id="auth-reset-email"
                  placeholder={phone ? 'name@example.com' : undefined}
                  name="email"
                  type="email"
                  label="ایمیل حساب"
                  icon={<UserIcon className="h-4 w-4" />}
                  value={reset.email}
                  onChange={(e) => {
                    setReset((r) => ({ ...r, email: e.target.value }));
                    setResetFieldErr((prev) => ({ ...prev, email: undefined }));
                  }}
                  inputMode="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={MAX.email}
                  enterKeyHint="go"
                  /* locked once a code is in flight — «تغییر ایمیل» reopens it */
                  disabled={busy || resetSent}
                  error={resetFieldErr.email}
                />
              )}

              {(!phone || resetSent) && (
                <>
                  <CodeInput
                    value={reset.code}
                    onChange={(next) => {
                      setReset((r) => ({ ...r, code: next }));
                      setResetFieldErr((prev) => ({ ...prev, code: undefined }));
                    }}
                    disabled={busy || !resetSent}
                    invalid={Boolean(resetFieldErr.code)}
                    autoFocus={resetSent}
                    label="کد بازیابی"
                    error={resetFieldErr.code}
                  />
                  <CodeActions
                    phone={phone}
                    sent={resetSent}
                    busy={busy}
                    resendIn={resendIn}
                    onResend={() => void sendResetCode()}
                    onEdit={editResetEmail}
                  />
                </>
              )}
            </>
          )}

          {mode === 'reset' && resetStep === 1 && (
            <>
              {resetPasswordField(
                resetPasswordRef,
                'auth-reset-password',
                'رمز عبور تازه',
                reset.password,
                (v) => {
                  setReset((r) => ({ ...r, password: v }));
                  setResetFieldErr((prev) => ({ ...prev, password: undefined }));
                },
                resetFieldErr.password,
                true,
              )}
              {resetPasswordField(
                resetConfirmRef,
                'auth-reset-confirm',
                'تکرار رمز تازه',
                reset.confirm,
                (v) => {
                  setReset((r) => ({ ...r, confirm: v }));
                  setResetFieldErr((prev) => ({ ...prev, confirm: undefined }));
                },
                resetFieldErr.confirm,
                false,
              )}
              {reset.password && <PasswordStrength value={reset.password} />}
              <p className="mt-1 text-[0.6875rem] leading-6 text-ink-500 ">
                پس از تغییر رمز روی همین دستگاه وارد می‌مانید و نشست دستگاه‌های دیگر بسته می‌شود.
              </p>
            </>
          )}
        </div>

        {/* Everything below the fields is pinned to the bottom of the card, so
            the layout is identical in all three flows. */}
        <div className="pn-auth-actions space-y-3 pt-1 sm:space-y-4">
          {mode === 'register' && isLastStep && (
            <div className="pn-auth-consent space-y-3 rounded-xl bg-[#F5F5F7] px-3.5 py-3">
              <div className="flex items-start gap-2.5">
                <input
                  ref={termsRef}
                  id="auth-terms"
                  aria-labelledby="auth-terms-label"
                  type="checkbox"
                  required
                  checked={acceptTerms}
                  onChange={(e) => {
                    setAcceptTerms(e.target.checked);
                    if (e.target.checked) setConsentErr(null);
                  }}
                  disabled={busy}
                  aria-invalid={consentErr ? true : undefined}
                  aria-describedby={consentErr ? 'auth-consent-err' : undefined}
                  className="mt-0.5 h-[1.125rem] w-[1.125rem] shrink-0 cursor-pointer rounded-md accent-[#007AFF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2"
                />
                <span id="auth-terms-label" className="text-xs leading-6 text-ink-600 ">
                  <label htmlFor="auth-terms" className="cursor-pointer font-medium text-ink-800 ">
                    قوانین و شرایط استفاده
                  </label>{' '}
                  و{' '}
                  <Link
                    to="/help/privacy"
                    target={phone ? '_blank' : undefined}
                    rel="noopener noreferrer"
                    className="font-medium text-accent-700 underline decoration-accent-300 underline-offset-2 hover:text-accent-800  "
                  >
                    حریم خصوصی
                  </Link>{' '}
                  <label htmlFor="auth-terms" className="cursor-pointer">
                    را می‌پذیرم.<span className="text-red-500" aria-hidden="true"> *</span>
                  </label>
                </span>
              </div>

              <div className="flex items-start gap-2.5">
                <input
                  id="auth-marketing"
                  type="checkbox"
                  checked={marketingOptIn}
                  onChange={(e) => setMarketingOptIn(e.target.checked)}
                  disabled={busy}
                  className="mt-0.5 h-[1.125rem] w-[1.125rem] shrink-0 cursor-pointer rounded-md accent-[#007AFF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2"
                />
                <label
                  htmlFor="auth-marketing"
                  className="cursor-pointer text-xs leading-6 text-ink-600 "
                >
                  <BellIcon className="ml-0.5 inline h-3.5 w-3.5 align-[-2px]" aria-hidden="true" />
                  {phone ? 'ایمیل اخبار و نکات مطالعه (اختیاری)' : 'ایمیل‌های اطلاع‌رسانی (به‌روزرسانی‌ها و نکات مطالعه) را بفرستید — اختیاری'}
                </label>
              </div>

              {consentErr && (
                <p
                  id="auth-consent-err"
                  role="alert"
                  className="flex items-start gap-1 text-xs leading-6 text-red-600 "
                >
                  <DangerCircleIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{consentErr}</span>
                </p>
              )}
            </div>
          )}

          {/* RTL reads from the right: the primary action sits at the start
              (right) and «بازگشت» trails at the end (left), lighter than the
              action it must never compete with. */}
          <div className="flex items-center gap-2">
            <Button
              type="submit"
              disabled={busy || checkingEmail}
              /* `!` because Button's own size class (min-h-9) is emitted later
                 in the stylesheet and would otherwise win the cascade */
              className="!min-h-12 flex-1 justify-center !rounded-[12px] !bg-[#007AFF] !text-base font-semibold !text-white !shadow-none hover:!bg-[#0069DB]"
              aria-busy={busy || checkingEmail}
            >
              {(busy || checkingEmail) && <Spinner />}
              {checkingEmail ? 'در حال بررسی…' : checkFailed ? 'تلاش دوباره' : busy ? busyLabel : idleLabel}
            </Button>
            {showBack && (
              /* Icon-only square: a labelled ghost button next to the primary
                 read as a second, competing action, and its text shrank the
                 submit button. The arrow alone is unambiguous one screen in,
                 so the word lives in the tooltip and the accessible name. */
              <button
                type="button"
                onClick={mode === 'reset' ? () => setResetStep(0) : goBack}
                disabled={busy}
                title="بازگشت"
                aria-label="بازگشت به مرحلهٔ قبل"
                className="group flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] border border-[#E7E7EC] bg-white text-[#8A8A8F] transition-colors hover:border-[#D6D6DD] hover:bg-[#F5F5F7] hover:text-[#1D1D1F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF]/45 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ArrowRightIcon
                  className="h-[1.125rem] w-[1.125rem] transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </button>
            )}
          </div>

          {/* Google is offered on the first screen only: mid-wizard it would
              throw away a half-filled signup, and recovery is email-only. */}
          {googleClientId && mode !== 'reset' && (mode === 'login' || currentStep === 0) && (
            <div className="pn-entry-google space-y-3">
              <div className="flex items-center gap-3 text-xs text-[#8A8A8F]">
                <span aria-hidden="true" className="h-px flex-1 bg-[#E9E9EF]" />
                <span>یا</span>
                <span aria-hidden="true" className="h-px flex-1 bg-[#E9E9EF]" />
              </div>
              <GoogleSignIn clientId={googleClientId} disabled={busy} onCode={handleGoogleCode} />
            </div>
          )}

          {mode !== 'reset' && (
            <p className="pt-1 text-center text-xs leading-6 text-[#8A8A8F]">
              {mode === 'login' ? 'حساب کاربری ندارید؟ ' : 'قبلاً ثبت‌نام کرده‌اید؟ '}
              <button
                type="button"
                onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
                disabled={busy}
                className="rounded-full px-1.5 text-sm font-semibold text-[#007AFF] transition-colors hover:text-[#0069DB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF]/45 disabled:opacity-40"
              >
                {mode === 'login' ? (phone ? 'ثبت‌نام رایگان' : 'ثبت‌نام') : 'ورود'}
              </button>
            </p>
          )}

          {mode === 'reset' && (
            <div className="border-t border-[#EDEDF2] pt-4 text-center">
              <button
                type="button"
                onClick={() => switchMode('login')}
                disabled={busy}
                className="rounded-full px-3 py-1 text-xs text-[#8A8A8F] transition-colors hover:text-[#1D1D1F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF]/45 disabled:opacity-40"
              >
                بازگشت به ورود
              </button>
            </div>
          )}
        </div>
      </form>
    </AuthShell>
  );
}
