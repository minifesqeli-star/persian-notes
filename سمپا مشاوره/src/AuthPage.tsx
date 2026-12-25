import { Bridge } from "./Bridge";
import { phoneLayout } from "./phoneViewport";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import {
  ArrowLeftIcon,
  CalendarIcon,
  ChatSquareIcon,
  CheckCircleIcon,
  DangerCircleIcon,
  EyeIcon,
  GraphUpIcon,
  LetterIcon,
  LockIcon,
  RefreshIcon,
  SmartphoneIcon,
  StarsIcon,
  UserIcon,
} from "@solar-icons/react/bold-duotone";
import { Brand, Theme, api, token } from "./ui";
import { recoveryContact } from "./recoveryContact";
import { normalizeContactDigits, normalizeContactPhone, preferredSignupMethod } from "./authContactNormalization";

type Mode = "login" | "signup";
type Screen = Mode | "reset";
type SignupStep = "profile" | "verify" | "password";
type SignupMethod = "email" | "phone";
type ResetStep = "email" | "code" | "password";
type Verification = "loading" | "required" | "disabled" | "unavailable";
type StepIcon = typeof UserIcon;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^09\d{9}$/;
const PASSWORD_MIN = 8;
const RESEND_SECONDS = 60;

const faNum = (n: number) => n.toLocaleString("fa-IR");
const mmss = (seconds: number) =>
  `${faNum(Math.floor(seconds / 60))}:${faNum(seconds % 60).padStart(2, "۰")}`;

const onlyDigits = (text: string) => normalizeContactDigits(text).replace(/\D/g, "");
const normalizePhone = normalizeContactPhone;

function passwordScore(value: string) {
  if (!value) return 0;
  let score = 0;
  if (value.length >= PASSWORD_MIN) score++;
  if (value.length >= 12) score++;
  if (/[A-Za-zآ-ی]/.test(value) && /[0-9٠-٩]/.test(value)) score++;
  if (/[^A-Za-z0-9آ-ی٠-٩]/.test(value)) score++;
  return Math.min(4, Math.max(1, score));
}

const strengthLabels = ["", "خیلی ضعیف", "ضعیف", "متوسط", "قوی"];

function PasswordMeter({ value }: { value: string }) {
  if (!value) return null;
  const score = passwordScore(value);
  return (
    <div className={`pw-meter s${score}`} aria-live="polite">
      <div className="pw-bars" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
      </div>
      <small>قدرت رمز: {strengthLabels[score]}</small>
    </div>
  );
}

function AuthField({
  label,
  name,
  type = "text",
  value,
  onChange,
  onBlur,
  icon,
  error,
  trailing,
  autoComplete,
  inputMode,
  autoFocus,
  placeholder,
  maxLength,
}: {
  label: string;
  name: string;
  type?: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  icon?: ReactNode;
  error?: string;
  trailing?: ReactNode;
  autoComplete?: string;
  inputMode?: "email" | "numeric" | "text";
  autoFocus?: boolean;
  placeholder?: string;
  maxLength?: number;
}) {
  const id = "auth-" + name;
  return (
    <div className="auth-field">
      <label htmlFor={id}>{label}</label>
      <div
        className={
          "auth-input" +
          (icon ? "" : " no-icon") +
          (error ? " invalid" : "") +
          (trailing ? " has-trailing" : "")
        }
      >
        {icon}
        <input
          id={id}
          name={name}
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          placeholder={placeholder}
          autoComplete={autoComplete}
          inputMode={inputMode}
          maxLength={maxLength}
          autoFocus={
            autoFocus &&
            !(
              window.matchMedia(phoneLayout).matches &&
              window.matchMedia("(pointer: coarse)").matches
            )
          }
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? id + "-error" : undefined}
          dir={["email","phone","resetEmail"].includes(name) ? "ltr" : name === "name" || !value ? "rtl" : "ltr"}
        />
        {trailing}
      </div>
      {error && (
        <p className="auth-err" id={id + "-error"} role="alert">
          <DangerCircleIcon />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}

function EyeButton({ shown, toggle }: { shown: boolean; toggle: () => void }) {
  return (
    <button
      type="button"
      className="auth-eye"
      onClick={toggle}
      aria-label={shown ? "پنهان کردن رمز" : "نمایش رمز"}
      aria-pressed={shown}
    >
      {shown ? (
        <span className="auth-eye-crossed" aria-hidden="true"><EyeIcon /></span>
      ) : <EyeIcon />}
    </button>
  );
}

function CodeBoxes({
  value,
  onChange,
  onComplete,
  disabled,
  invalid,
  autoFocus,
}: {
  value: string;
  onChange: (next: string) => void;
  onComplete?: (complete: string) => void;
  disabled?: boolean;
  invalid?: boolean;
  autoFocus?: boolean;
}) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const chars = value.padEnd(6, " ").slice(0, 6).split("");

  const focusBox = (index: number) => {
    const node = refs.current[Math.max(0, Math.min(5, index))];
    node?.focus();
    node?.select();
  };

  useEffect(() => {
    if (autoFocus) focusBox(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoFocus]);

  const commit = (next: string) => {
    onChange(next);
    if (/^\d{6}$/.test(next)) onComplete?.(next);
  };

  const fill = (text: string, start: number) => {
    const digits = onlyDigits(text);
    if (!digits) return;
    const from = digits.length >= 6 ? 0 : start;
    const nextChars = value.padEnd(6, " ").slice(0, 6).split("");
    let cursor = from;
    for (const digit of digits.slice(0, 6 - from)) {
      nextChars[cursor] = digit;
      cursor += 1;
    }
    const next = nextChars.join("").replace(/\s+$/, "");
    commit(next);
    focusBox(cursor);
  };

  const handleChange = (index: number, raw: string) => {
    const digits = onlyDigits(raw);
    const nextChars = value.padEnd(6, " ").slice(0, 6).split("");
    if (!digits) {
      nextChars[index] = " ";
      commit(nextChars.join("").replace(/\s+$/, ""));
      return;
    }
    if (digits.length > 1) {
      fill(digits, index);
      return;
    }
    nextChars[index] = digits;
    commit(nextChars.join("").replace(/\s+$/, ""));
    if (index < 5) focusBox(index + 1);
  };

  const handleKeyDown = (
    index: number,
    event: KeyboardEvent<HTMLInputElement>,
  ) => {
    if (event.key === "Backspace") {
      if (!chars[index].trim() && index > 0) {
        event.preventDefault();
        const nextChars = [...chars];
        nextChars[index - 1] = " ";
        onChange(nextChars.join("").replace(/\s+$/, ""));
        focusBox(index - 1);
      }
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      focusBox(index + 1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      focusBox(index - 1);
    }
  };

  return (
    <div
      className="code-boxes"
      dir="ltr"
      onPaste={(e) => {
        e.preventDefault();
        const index = refs.current.indexOf(e.target as HTMLInputElement);
        fill(e.clipboardData.getData("text"), Math.max(index, 0));
      }}
    >
      {chars.map((char, index) => (
        <input
          key={index}
          ref={(el) => {
            refs.current[index] = el;
          }}
          value={char.trim()}
          onChange={(e) => handleChange(index, e.target.value)}
          onKeyDown={(e) => handleKeyDown(index, e)}
          onFocus={(e) => e.target.select()}
          inputMode="numeric"
          autoComplete={index === 0 ? "one-time-code" : "off"}
          maxLength={index === 0 ? 6 : 1}
          disabled={disabled}
          className={invalid ? "invalid" : ""}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? "otp-error" : undefined}
          aria-label={`رقم ${faNum(index + 1)} کد تأیید`}
        />
      ))}
    </div>
  );
}

export default function AuthPage({
  mode,
  onSwitch,
  onHome,
}: {
  mode: Mode;
  onSwitch: (signup: boolean) => void;
  onHome: () => void;
}) {
  const [screen, setScreen] = useState<Screen>(mode);
  const [verification, setVerification] = useState<Verification>("loading");
  const [phoneEnabled, setPhoneEnabled] = useState(false);
  const [verifyTry, setVerifyTry] = useState(0);
  const [step, setStep] = useState<SignupStep>("profile");
  const [signupMethod, setSignupMethod] = useState<SignupMethod>("email");
  const methodInteracted = useRef(false);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [emailProof, setEmailProof] = useState("");
  const [phoneProof, setPhoneProof] = useState("");
  const [code, setCode] = useState("");
  const [codeErr, setCodeErr] = useState("");

  const [showPw, setShowPw] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<{
    tone: "error" | "ok";
    text: string;
  } | null>(null);
  const [info, setInfo] = useState("");

  const [resetStep, setResetStep] = useState<ResetStep>("email");
  const [resetEmail, setResetEmail] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [resetPw, setResetPw] = useState("");
  const [resetConfirm, setResetConfirm] = useState("");

  useEffect(() => {
    let alive = true;
    api("auth/features")
      .then((x) => {
        if (!alive) return;
        setVerification(x.emailVerification ? "required" : "disabled");
        setPhoneEnabled(x.phoneVerification === true);
      })
      .catch(() => {
        if (alive) { setVerification("unavailable"); setPhoneEnabled(false); }
      });
    return () => {
      alive = false;
    };
  }, [verifyTry]);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = window.setTimeout(
      () => setResendIn((s) => Math.max(0, s - 1)),
      1000,
    );
    return () => window.clearTimeout(timer);
  }, [resendIn]);

  useEffect(() => {
    if (screen !== "signup" || step !== "profile") return;
    setSignupMethod(current=>preferredSignupMethod({phoneAvailable:phoneEnabled,current,
      interacted:methodInteracted.current,email,phone}));
  }, [phoneEnabled, screen, step, email, phone]);

  const verify = verification === "required";
  const phoneSignup = signupMethod === "phone";
  const needsCode = phoneSignup ? phoneEnabled : verify;
  const steps: { id: SignupStep; label: string; icon: StepIcon }[] = needsCode
    ? [
        { id: "profile", label: "مشخصات", icon: UserIcon },
        {
          id: "verify",
          label: phoneSignup ? "موبایل و تأیید" : "ایمیل و تأیید",
          icon: phoneSignup ? SmartphoneIcon : LetterIcon,
        },
        { id: "password", label: "رمز عبور", icon: LockIcon },
      ]
    : [
        { id: "profile", label: "مشخصات", icon: UserIcon },
        { id: "password", label: "رمز عبور", icon: LockIcon },
      ];

  const recoverySteps = [
    { id: "email", label: "راه تماس", icon: LetterIcon },
    { id: "code", label: "کد بازیابی", icon: ChatSquareIcon },
    { id: "password", label: "رمز جدید", icon: LockIcon },
  ] as const;
  const recoveryIndex = recoverySteps.findIndex(
    (item) => item.id === resetStep,
  );
  let title = "";
  let subtitle = "";
  if (screen === "login") {
    title = "خوش برگشتی!";
    subtitle = info || "برای ادامه مسیرت وارد شو.";
  } else if (screen === "signup") {
    if (step === "profile") {
      title = "ثبت‌نام در سمپا مشاوره";
      subtitle = "";
    } else if (step === "verify") {
      title = phoneSignup ? "شماره‌ات رو تأیید کن" : "ایمیلت رو تأیید کن";
      subtitle = "";
    } else {
      title = "یک رمز انتخاب کن";
      subtitle = "این آخرین مرحلهٔ ساخت حسابه.";
    }
  } else if (resetStep === "email") {
    title = "بازیابی رمز عبور";
    subtitle = phoneEnabled ? "ایمیل یا موبایل تأییدشدهٔ حسابت را وارد کن." : "ایمیل تأییدشدهٔ حسابت را وارد کن؛ برای موبایل، وضعیت پیامک را بررسی کن.";
  } else if (resetStep === "code") {
    title = "کد بازیابی رو وارد کن";
    subtitle = "اگر این راه تماس برای بازیابی قابل استفاده باشد، کد ۶ رقمی دریافت می‌کنی.";
  } else {
    title = "رمز تازه انتخاب کن";
    subtitle = "رمزت باید حداقل ۸ کاراکتر داشته باشه.";
  }

  const clearField = (key: string) =>
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });

  const switchTo = (next: Mode) => {
    if (busy) return;
    setErrors({});
    setBanner(null);
    setCodeErr("");
    setCode("");
    setPassword("");
    setConfirm("");
    setInfo("");
    setStep("profile");
    setPhone("");
    setEmailProof("");
    setPhoneProof("");
    setSignupMethod("email");
    methodInteracted.current = false;
    setShowPw(false);
    setShowConfirm(false);
    onSwitch(next === "signup");
  };

  const submitLogin = async () => {
    const errs: Record<string, string> = {};
    const loginPhone = normalizePhone(email);
    const loginIsPhone = !email.includes("@") && PHONE_RE.test(loginPhone);
    if (!email.trim()) errs.email = "ایمیل یا شماره موبایل رو وارد کن.";
    else if (!loginIsPhone && !EMAIL_RE.test(email.trim()))
      errs.email = "ایمیل یا شماره موبایل معتبر نیست.";
    if (!password) errs.password = "رمز عبور رو وارد کن.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    setBanner(null);
    try {
      const data = await api("auth/login", {
        email: loginIsPhone ? loginPhone : email.trim(),
        password,
      });
      sessionStorage.setItem(token, data.token);
      location.reload();
    } catch (e) {
      setBanner({ tone: "error", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const profileNext = async () => {
    const errs: Record<string, string> = {};
    if (name.trim().length < 2) errs.name = "نام باید حداقل ۲ حرف باشد.";
    if (phoneSignup) {
      const cleanPhone = normalizePhone(phone);
      if (!cleanPhone) errs.phone = "شماره موبایل رو وارد کن.";
      else if (!PHONE_RE.test(cleanPhone))
        errs.phone = "شماره موبایل باید با ۰۹ شروع شود و ۱۱ رقم باشد.";
    } else {
      if (!email.trim()) errs.email = "ایمیل رو وارد کن.";
      else if (!EMAIL_RE.test(email.trim()))
        errs.email = "ایمیل واردشده معتبر نیست.";
    }
    setErrors(errs);
    if (Object.keys(errs).length) return;
    if (phoneSignup) {
      if (!phoneEnabled) {
        setBanner({ tone: "error", text: "ثبت‌نام با شماره موبایل در دسترس نیست." });
        return;
      }
      await sendPhoneCode(true);
      return;
    }
    if (verification === "unavailable") {
      setBanner({
        tone: "error",
        text: "سرویس ثبت‌نام در دسترس نیست. کمی بعد دوباره تلاش کن.",
      });
      return;
    }
    if (!verify) {
      setStep("password");
      return;
    }
    await sendVerifyCode(true);
  };

  const sendVerifyCode = async (first: boolean) => {
    if (busy) return;
    setBusy(true);
    setBanner(null);
    setCodeErr("");
    try {
      await api("auth/email/start", { email: email.trim() });
      setCode("");
      setResendIn(RESEND_SECONDS);
      if (first) setStep("verify");
      else
        setBanner({
          tone: "ok",
          text: "کد تازه به ایمیلت فرستاده شد.",
        });
    } catch (e) {
      if (first) setBanner({ tone: "error", text: (e as Error).message });
      else setCodeErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const sendPhoneCode = async (first: boolean) => {
    if (busy) return;
    setBusy(true);
    setBanner(null);
    setCodeErr("");
    try {
      await api("auth/phone/start", { phone: normalizePhone(phone) });
      setCode("");
      setResendIn(RESEND_SECONDS);
      if (first) setStep("verify");
      else
        setBanner({
          tone: "ok",
          text: "کد تازه به شماره موبایلت پیامک شد.",
        });
    } catch (e) {
      if (first) setBanner({ tone: "error", text: (e as Error).message });
      else setCodeErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const confirmVerify = async (override?: string) => {
    if (busy) return;
    const clean = onlyDigits(override ?? code);
    if (clean.length !== 6) {
      setCodeErr("کد تأیید ۶ رقم است.");
      return;
    }
    setBusy(true);
    setCodeErr("");
    setBanner(null);
    try {
      if (phoneSignup) {
        const res = await api("auth/phone/confirm", {
          phone: normalizePhone(phone),
          code: clean,
        });
        setPhoneProof(res.phoneProof);
      } else {
        const res = await api("auth/email/confirm", {
          email: email.trim(),
          code: clean,
        });
        setEmailProof(res.emailProof);
      }
      setCode("");
      setStep("password");
    } catch (e) {
      setCodeErr((e as Error).message);
      setCode("");
    } finally {
      setBusy(false);
    }
  };

  const chooseMethod = (method: SignupMethod) => {
    if (busy) return;
    methodInteracted.current = true;
    setSignupMethod(method);
    setStep("profile");
    setEmailProof("");
    setPhoneProof("");
    setCode("");
    setCodeErr("");
    setResendIn(0);
    setBanner(null);
    setErrors({});
  };

  const registerSubmit = async () => {
    const errs: Record<string, string> = {};
    if (password.length < PASSWORD_MIN)
      errs.password = "رمز عبور باید حداقل ۸ کاراکتر باشد.";
    if (confirm !== password)
      errs.confirm = "تکرار رمز عبور با رمز عبور یکسان نیست.";
    if (!acceptTerms) errs.terms = "برای ساخت حساب باید قوانین را بپذیری.";
    if (phoneSignup && !phoneProof) {
      setErrors(errs);
      setStep("verify");
      return;
    }
    if (!phoneSignup && verify && !emailProof) {
      setErrors(errs);
      setStep("verify");
      return;
    }
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    setBanner(null);
    try {
      const data = await api("auth/register", {
        name: name.trim(),
        ...(phoneSignup ? { phone: normalizePhone(phone) } : { email: email.trim() }),
        password,
        ...(phoneSignup ? { phoneProof } : verify ? { emailProof } : {}),
        acceptTerms: true,
        marketingOptIn: marketing,
      });
      sessionStorage.setItem(token, data.token);
      location.reload();
    } catch (e) {
      setBanner({ tone: "error", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const startReset = () => {
    if (busy) return;
    setScreen("reset");
    setResetStep("email");
    setResetEmail(email.trim());
    setResetCode("");
    setResetPw("");
    setResetConfirm("");
    setErrors({});
    setBanner(null);
    setCodeErr("");
    setResendIn(0);
    setShowPw(false);
    setShowConfirm(false);
  };

  const cancelReset = () => {
    if (busy) return;
    setScreen("login");
    setResetCode("");
    setResetPw("");
    setResetConfirm("");
    setShowPw(false);
    setShowConfirm(false);
    setResetStep("email");
    setErrors({});
    setBanner(null);
    setResendIn(0);
  };

  const sendResetCode = async (first: boolean) => {
    if (busy) return;
    setBanner(null);
    let contact;
    try { contact = recoveryContact(resetEmail, phoneEnabled); }
    catch (e) {
      if (first) setErrors({resetEmail:(e as Error).message});
      else setBanner({tone:"error",text:(e as Error).message});
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await api("auth/password/forgot", contact);
      setResetCode("");
      setResendIn(RESEND_SECONDS);
      if (first) setResetStep("code");
      else
        setBanner({
          tone: "ok",
          text: "درخواست ثبت شد. در صورت واجد شرایط بودن، کد جدید دریافت می‌کنی.",
        });
    } catch (e) {
      setBanner({ tone: "error", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const submitResetCode = () => {
    const clean = onlyDigits(resetCode);
    if (clean.length !== 6) {
      setErrors({ resetCode: "کد تأیید ۶ رقم است." });
      return;
    }
    setErrors({});
    setBanner(null);
    setResetStep("password");
  };

  const submitResetPassword = async () => {
    const errs: Record<string, string> = {};
    if (resetPw.length < PASSWORD_MIN)
      errs.resetPw = "رمز عبور باید حداقل ۸ کاراکتر باشد.";
    if (resetConfirm !== resetPw)
      errs.resetConfirm = "تکرار رمز عبور با رمز عبور یکسان نیست.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    setBanner(null);
    try {
      await api("auth/password/reset", {
        ...recoveryContact(resetEmail, phoneEnabled),
        code: onlyDigits(resetCode),
        password: resetPw,
      });
      setResetCode("");
      setEmail(resetEmail.trim());
      setPassword("");
      setResetPw("");
      setResetConfirm("");
      setInfo("رمزت با موفقیت عوض شد. حالا وارد شو.");
      setScreen("login");
      setResetStep("email");
      setCodeErr("");
      setErrors({});
      setBanner(null);
      setShowPw(false);
      setShowConfirm(false);
    } catch (e) {
      setBanner({ tone: "error", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const submit = () => {
    if (busy) return;
    if (screen === "login") void submitLogin();
    else if (screen === "signup") {
      if (step === "profile") void profileNext();
      else if (step === "verify") void confirmVerify();
      else void registerSubmit();
    } else if (resetStep === "email") void sendResetCode(true);
    else if (resetStep === "code") submitResetCode();
    else void submitResetPassword();
  };

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    submit();
    requestAnimationFrame(() =>
      form.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus(),
    );
  };

  const goStep = (target: SignupStep) => {
    if (busy || target === step) return;
    if (target === "profile") {
      setStep("profile");
      setBanner(null);
      setErrors({});
    } else if (target === "verify" && needsCode) {
      setStep("verify");
      setBanner(null);
      setErrors({});
    } else if (target === "password" && (!needsCode || emailProof || phoneProof)) {
      setStep("password");
      setBanner(null);
      setErrors({});
    }
  };

  const changeContact = () => {
    if (busy) return;
    setStep("profile");
    setEmailProof("");
    setPhoneProof("");
    setCode("");
    setCodeErr("");
    setResendIn(0);
    setBanner(null);
    setErrors({});
  };

  const editResetCode = () => {
    if (busy) return;
    setResetStep("code");
    setResetPw("");
    setResetConfirm("");
    setShowPw(false);
    setShowConfirm(false);
    setErrors({});
    setBanner(null);
  };

  const changeResetEmail = () => {
    if (busy) return;
    setResetStep("email");
    setResetPw("");
    setResetConfirm("");
    setShowPw(false);
    setShowConfirm(false);
    setResetCode("");
    setResendIn(0);
    setBanner(null);
    setErrors({});
  };

  return (
    <div className="auth-shell" dir="rtl">
      <span className="auth-blob b1" aria-hidden="true" />
      <span className="auth-blob b2" aria-hidden="true" />
      <span className="auth-blob b3" aria-hidden="true" />
      <span className="auth-blob b4" aria-hidden="true" />

      <header className="auth-top">
        <Brand />
        <div className="row">
          <Theme />
          <button className="auth-home" type="button" onClick={onHome}>
            صفحهٔ اصلی
            <ArrowLeftIcon />
          </button>
        </div>
      </header>

      <main className="auth-main" id="content" tabIndex={-1}>
        <div className="auth-box">
          <div className="authMini" aria-hidden="true">
            <img alt="" src="/mentor.webp" />
            <span>
              {screen === "signup"
                ? "شروع مسیر مشاوره"
                : screen === "reset"
                  ? "بازیابی حساب"
                  : "پنل سمپا مشاوره"}
            </span>
          </div>
          <section
            className={
              "auth-pane" +
              (screen === "reset" ? " auth-pane-reset" : "") +
              (screen === "signup" && step === "verify"
                ? " auth-pane-verify"
                : "")
            }
          >
            <h1
              aria-live="polite"
              className={screen !== "login" ? "auth-title-center" : undefined}
            >
              {title}
            </h1>
            {screen === "reset" && (
              <div className="auth-steps">
                <ol aria-label="مراحل بازیابی رمز عبور">
                  {recoverySteps.map(({ id, label, icon: Icon }, i) => (
                    <li key={id} className="auth-step">
                      <button
                        type="button"
                        aria-label={label}
                        aria-current={resetStep === id ? "step" : undefined}
                        className={i < recoveryIndex ? "done" : ""}
                        disabled={busy || i >= recoveryIndex}
                        onClick={
                          id === "email" ? changeResetEmail : editResetCode
                        }
                      >
                        <Icon />
                      </button>
                      <span>{label}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
            {subtitle && <p className="auth-sub">{subtitle}</p>}

            {screen === "signup" && (
              <div className="auth-steps">
                <ol style={{ "--n": steps.length } as CSSProperties}>
                  {steps.map((item) => {
                    const current = step === item.id;
                    const idx = steps.findIndex((s) => s.id === step);
                    const itemIdx = steps.findIndex((s) => s.id === item.id);
                    const done = itemIdx < idx;
                    const canGo =
                      (item.id === "profile" && step !== "profile") ||
                      (item.id === "verify" && needsCode && step === "password") ||
                      (item.id === "password" &&
                        step !== "password" &&
                        Boolean(emailProof || phoneProof));
                    const Icon = item.icon;
                    return (
                      <li key={item.id} className="auth-step">
                        <button
                          type="button"
                          aria-current={current ? "step" : undefined}
                          className={done ? "done" : ""}
                          disabled={current || !canGo || busy}
                          onClick={() => goStep(item.id)}
                          aria-label={item.label}
                        >
                          <Icon />
                        </button>
                        <span>{item.label}</span>
                      </li>
                    );
                  })}
                </ol>
              </div>
            )}

            {banner && (
              <div
                className={"auth-banner" + (banner.tone === "ok" ? " ok" : "")}
                role={banner.tone === "error" ? "alert" : "status"}
              >
                {banner.tone === "error" ? (
                  <DangerCircleIcon />
                ) : (
                  <CheckCircleIcon />
                )}
                <span>{banner.text}</span>
              </div>
            )}

            {screen === "signup" && signupMethod === "email" && verification === "unavailable" && (
              <div className="auth-banner" role="alert">
                <DangerCircleIcon />
                <span>
                  سرویس ثبت‌نام در دسترس نیست.{" "}
                  <button
                    type="button"
                    className="auth-link inline"
                    onClick={() => {
                      setVerification("loading");
                      setVerifyTry((t) => t + 1);
                    }}
                  >
                    تلاش دوباره
                  </button>
                </span>
              </div>
            )}

            {screen === "login" && <Bridge login />}
            <form
              id="auth-form"
              className="auth-form"
              aria-busy={busy}
              noValidate
              onSubmit={onSubmit}
            >
              {screen === "login" && (
                <>
                  <AuthField
                    label="ایمیل یا شماره موبایل"
                    name="email"
                    type="text"
                    icon={<UserIcon />}
                    value={email}
                    onChange={(v) => {
                      setEmail(v);
                      clearField("email");
                    }}
                    error={errors.email}
                    placeholder="name@example.com / 0912…"
                    autoComplete="username"
                    autoFocus
                  />
                  <AuthField
                    label="رمز عبور"
                    name="password"
                    type={showPw ? "text" : "password"}
                    icon={<LockIcon />}
                    value={password}
                    onChange={(v) => {
                      setPassword(v);
                      clearField("password");
                    }}
                    error={errors.password}
                    placeholder="رمز ورود به حساب"
                    autoComplete="current-password"
                    trailing={
                      <EyeButton
                        shown={showPw}
                        toggle={() => setShowPw((v) => !v)}
                      />
                    }
                  />
                  <div className="auth-links">
                    <button
                      type="button"
                      className="auth-link"
                      onClick={startReset}
                    >
                      رمزت رو فراموش کردی؟
                    </button>
                  </div>
                  <button
                    type="submit"
                    className="primary auth-submit"
                    disabled={busy}
                  >
                    {busy ? (
                      <>
                        <span className="auth-spin" aria-hidden="true" />
                        در حال ورود…
                      </>
                    ) : (
                      "ورود به حساب"
                    )}
                  </button>
                </>
              )}

              {screen === "signup" && step === "profile" && (
                <>
                  <AuthField
                    label="نام و نام خانوادگی"
                    name="name"
                    icon={<UserIcon />}
                    value={name}
                    onChange={(v) => {
                      setName(v);
                      clearField("name");
                    }}
                    error={errors.name}
                    placeholder="مثلاً سارا محمدی"
                    autoComplete="name"
                    autoFocus
                  />
                  {(phoneEnabled || phoneSignup) && (
                    <div
                      className="auth-method-switch"
                      role="group"
                      aria-label="روش ثبت‌نام"
                    >
                      <button
                        type="button"
                        aria-pressed={signupMethod === "phone"}
                        disabled={!phoneEnabled}
                        className={signupMethod === "phone" ? "is-active" : ""}
                        onClick={() => chooseMethod("phone")}
                      >
                        <SmartphoneIcon />
                        شماره موبایل
                      </button>
                      <button
                        type="button"
                        aria-pressed={signupMethod === "email"}
                        className={signupMethod === "email" ? "is-active" : ""}
                        onClick={() => chooseMethod("email")}
                      >
                        <LetterIcon />
                        ایمیل
                      </button>
                    </div>
                  )}
                  {phoneSignup ? (
                    <AuthField
                      label="شماره موبایل"
                      name="phone"
                      type="tel"
                      icon={<SmartphoneIcon />}
                      value={phone}
                      onChange={(v) => {
                        methodInteracted.current = true;
                        setPhone(v);
                        if (normalizePhone(v) !== normalizePhone(phone)) {
                          setPhoneProof("");
                          setCode("");
                          setCodeErr("");
                          setResendIn(0);
                        }
                        clearField("phone");
                      }}
                      error={errors.phone}
                      placeholder="0912…"
                      autoComplete="tel"
                      inputMode="numeric"
                      maxLength={20}
                    />
                  ) : (
                    <AuthField
                      label="ایمیل"
                      name="email"
                      type="email"
                      icon={<LetterIcon />}
                      value={email}
                      onChange={(v) => {
                        methodInteracted.current = true;
                        setEmail(v);
                        if (v.trim() !== email.trim()) {
                          setEmailProof("");
                          setCode("");
                          setCodeErr("");
                          setResendIn(0);
                        }
                        clearField("email");
                      }}
                      error={errors.email}
                      placeholder="name@example.com"
                      autoComplete="email"
                      inputMode="email"
                    />
                  )}
                  <button
                    type="submit"
                    className="primary auth-submit"
                    disabled={
                      busy ||
                      (phoneSignup
                        ? !phoneEnabled
                        : verification === "loading" ||
                          verification === "unavailable")
                    }
                  >
                    {busy ? (
                      <>
                        <span className="auth-spin" aria-hidden="true" />
                        کمی صبر کن…
                      </>
                    ) : !phoneSignup && verification === "loading" ? (
                      "در حال بررسی…"
                    ) : phoneSignup ? (
                      "دریافت کد تأیید"
                    ) : (
                      "ادامه"
                    )}
                  </button>
                </>
              )}

              {screen === "signup" && step === "verify" && (
                <>
                  <p className="auth-sub auth-verify-to">
                    کد ۶ رقمی به{" "}
                    {phoneSignup ? (
                      <bdi dir="ltr">{normalizePhone(phone)}</bdi>
                    ) : (
                      <bdi dir="ltr">{email.trim()}</bdi>
                    )}{" "}
                    فرستادیم.
                  </p>
                  <CodeBoxes
                    value={code}
                    onChange={(v) => {
                      setCode(v);
                      setCodeErr("");
                    }}
                    onComplete={(v) => void confirmVerify(v)}
                    invalid={Boolean(codeErr)}
                    autoFocus
                    disabled={busy}
                  />
                  {codeErr && (
                    <p className="auth-err" id="otp-error" role="alert">
                      <DangerCircleIcon />
                      <span>{codeErr}</span>
                    </p>
                  )}
                  <div className="auth-code-meta">
                    <button
                      type="button"
                      className="auth-link"
                      onClick={changeContact}
                      disabled={busy}
                    >
                      {phoneSignup ? <SmartphoneIcon /> : <LetterIcon />}{" "}
                      {phoneSignup ? "تغییر شماره" : "تغییر ایمیل"}
                    </button>
                    <button
                      type="button"
                      className="auth-link"
                      onClick={() =>
                        void (phoneSignup
                          ? sendPhoneCode(false)
                          : sendVerifyCode(false))
                      }
                      disabled={busy || resendIn > 0}
                    >
                      <RefreshIcon />
                      {resendIn > 0
                        ? `ارسال مجدد تا ${mmss(resendIn)}`
                        : "ارسال دوباره کد"}
                    </button>
                  </div>
                  <button
                    type="submit"
                    className="primary auth-submit"
                    disabled={busy || onlyDigits(code).length !== 6}
                  >
                    {busy ? (
                      <>
                        <span className="auth-spin" aria-hidden="true" />
                        در حال بررسی…
                      </>
                    ) : (
                      "تأیید کد و ادامه"
                    )}
                  </button>
                </>
              )}

              {screen === "signup" && step === "password" && (
                <>
                  <AuthField
                    label="رمز عبور"
                    name="password"
                    type={showPw ? "text" : "password"}
                    icon={<LockIcon />}
                    value={password}
                    onChange={(v) => {
                      setPassword(v);
                      clearField("password");
                    }}
                    error={errors.password}
                    placeholder="حداقل ۸ کاراکتر"
                    autoComplete="new-password"
                    autoFocus
                    trailing={
                      <EyeButton
                        shown={showPw}
                        toggle={() => setShowPw((v) => !v)}
                      />
                    }
                  />
                  <PasswordMeter value={password} />
                  <AuthField
                    label="تکرار رمز عبور"
                    name="confirm"
                    type={showConfirm ? "text" : "password"}
                    icon={<LockIcon />}
                    value={confirm}
                    onChange={(v) => {
                      setConfirm(v);
                      clearField("confirm");
                    }}
                    error={errors.confirm}
                    placeholder="تکرار همان رمز"
                    autoComplete="new-password"
                    trailing={
                      <EyeButton
                        shown={showConfirm}
                        toggle={() => setShowConfirm((v) => !v)}
                      />
                    }
                  />
                  <div className="auth-consent-wrap">
                    <label className="auth-consent">
                      <input
                        type="checkbox"
                        checked={acceptTerms}
                        aria-invalid={!!errors.terms || undefined}
                        aria-describedby={
                          errors.terms ? "terms-error" : undefined
                        }
                        onChange={(e) => {
                          setAcceptTerms(e.target.checked);
                          clearField("terms");
                        }}
                      />
                      <span>
                        با{" "}
                        <a href="/terms.html" target="_blank" rel="noopener">
                          شرایط استفاده
                        </a>{" "}
                        و ذخیرهٔ اطلاعات مطابق{" "}
                        <a href="/privacy.html" target="_blank" rel="noopener">
                          سیاست حریم خصوصی
                        </a>{" "}
                        موافقم.
                      </span>
                    </label>
                    {errors.terms && (
                      <p className="auth-err" id="terms-error" role="alert">
                        <DangerCircleIcon />
                        <span>{errors.terms}</span>
                      </p>
                    )}
                    <label className="auth-consent">
                      <input
                        type="checkbox"
                        checked={marketing}
                        onChange={(e) => setMarketing(e.target.checked)}
                      />
                      <span>
                        خبرها و پیشنهادهای سمپا رو برام بفرست (اختیاری)
                      </span>
                    </label>
                  </div>
                  <button
                    type="submit"
                    className="primary auth-submit"
                    disabled={busy}
                  >
                    {busy ? (
                      <>
                        <span className="auth-spin" aria-hidden="true" />
                        در حال ساخت حساب…
                      </>
                    ) : (
                      "ساخت حساب"
                    )}
                  </button>
                </>
              )}

              {screen === "reset" && resetStep === "email" && (
                <>
                  <AuthField
                    label="ایمیل یا شماره موبایل"
                    name="resetEmail"
                    type="text"
                    icon={<LetterIcon />}
                    value={resetEmail}
                    onChange={(v) => {
                      setResetEmail(v);
                      clearField("resetEmail");
                    }}
                    error={errors.resetEmail}
                    placeholder="name@example.com / 0912…"
                    autoComplete="username"
                    inputMode="text"
                    autoFocus
                  />
                  <p><a href="/about.html">به راه تماس ثبت‌شده دسترسی نداری؟ راهنمای پشتیبانی</a></p>
                </>
              )}

              {screen === "reset" && resetStep === "code" && (
                <>
                  <div className="reset-address">
                    <bdi dir="ltr">{resetEmail.trim()}</bdi>
                    <button
                      type="button"
                      className="auth-link"
                      onClick={changeResetEmail}
                      disabled={busy}
                    >
                      تغییر راه تماس
                    </button>
                  </div>
                  <CodeBoxes
                    value={resetCode}
                    onChange={(v) => {
                      setResetCode(v);
                      clearField("resetCode");
                    }}
                    invalid={Boolean(errors.resetCode)}
                    autoFocus
                    disabled={busy}
                  />
                  {errors.resetCode && (
                    <p className="auth-err" id="otp-error" role="alert">
                      <DangerCircleIcon />
                      <span>{errors.resetCode}</span>
                    </p>
                  )}
                  <div className="auth-code-meta">
                    <button
                      type="button"
                      className="auth-link"
                      onClick={() => void sendResetCode(false)}
                      disabled={busy || resendIn > 0}
                    >
                      <RefreshIcon />
                      {resendIn > 0
                        ? `ارسال مجدد تا ${mmss(resendIn)}`
                        : "ارسال دوباره کد"}
                    </button>
                  </div>
                </>
              )}

              {screen === "reset" && resetStep === "password" && (
                <>
                  <AuthField
                    label="رمز تازه"
                    name="resetPw"
                    type={showPw ? "text" : "password"}
                    icon={<LockIcon />}
                    value={resetPw}
                    onChange={(v) => {
                      setResetPw(v);
                      clearField("resetPw");
                    }}
                    error={errors.resetPw}
                    placeholder="حداقل ۸ کاراکتر"
                    autoComplete="new-password"
                    autoFocus
                    trailing={
                      <EyeButton
                        shown={showPw}
                        toggle={() => setShowPw((v) => !v)}
                      />
                    }
                  />
                  <PasswordMeter value={resetPw} />
                  <AuthField
                    label="تکرار رمز تازه"
                    name="resetConfirm"
                    type={showConfirm ? "text" : "password"}
                    icon={<LockIcon />}
                    value={resetConfirm}
                    onChange={(v) => {
                      setResetConfirm(v);
                      clearField("resetConfirm");
                    }}
                    error={errors.resetConfirm}
                    placeholder="تکرار همان رمز"
                    autoComplete="new-password"
                    trailing={
                      <EyeButton
                        shown={showConfirm}
                        toggle={() => setShowConfirm((v) => !v)}
                      />
                    }
                  />
                </>
              )}
              {screen === "reset" && (
                <>
                  {resetStep === "password" && (
                    <button
                      className="auth-link reset-edit"
                      type="button"
                      disabled={busy}
                      onClick={editResetCode}
                    >
                      ویرایش کد بازیابی
                    </button>
                  )}
                  <button
                    type="submit"
                    className="primary auth-submit"
                    disabled={
                      busy ||
                      (resetStep === "code" &&
                        onlyDigits(resetCode).length !== 6)
                    }
                  >
                    {busy && <span className="auth-spin" aria-hidden="true" />}
                    {resetStep === "email"
                      ? busy
                        ? "در حال ارسال…"
                        : "ارسال کد بازیابی"
                      : resetStep === "code"
                        ? "ادامه"
                        : busy
                          ? "در حال تغییر رمز…"
                          : "ثبت رمز جدید"}
                  </button>
                </>
              )}
            </form>

            {screen === "login" && (
              <p className="auth-alt">
                حساب نداری؟{" "}
                <button type="button" onClick={() => switchTo("signup")}>
                  ثبت‌نام کن
                </button>
              </p>
            )}
            {screen === "signup" && (
              <p className="auth-alt">
                قبلاً حساب ساختی؟{" "}
                <button type="button" onClick={() => switchTo("login")}>
                  وارد شو
                </button>
              </p>
            )}
            {screen === "reset" && (
              <p className="auth-alt">
                <button type="button" disabled={busy} onClick={cancelReset}>
                  بازگشت به ورود
                </button>
              </p>
            )}
            <a className="privacyLink" href="/about.html#direct-support" target="_blank" rel="noopener">
              راهنمای ورود و پشتیبانی ↗
            </a>
            {screen === "signup" && step === "password" && (
              <a
                className="privacyLink"
                href="/privacy.html"
                target="_blank"
                rel="noopener"
              >
                حریم خصوصی و نگهداری اطلاعات ↗
              </a>
            )}
          </section>

          <aside className="auth-aside">
            <span className="auth-aside-blob ab1" aria-hidden="true" />
            <span className="auth-aside-blob ab2" aria-hidden="true" />
            <span className="auth-aside-blob ab3" aria-hidden="true" />
            <img
              className="auth-mascot"
              src="/mentor.webp"
              alt=""
              draggable={false}
            />
            <span className="kicker auth-aside-kicker">
              <StarsIcon />
              سمپا مشاوره
            </span>
            <h2>
              مسیرت رو
              <br />
              <span>به سمپا بسپر!</span>
            </h2>
            <p>یک همراه برای برنامه‌ریزی، مطالعه و رسیدن به هدفت.</p>
            <ul className="auth-features">
              <li className="auth-feature">
                <span className="tile tf1">
                  <CalendarIcon />
                </span>
                برنامهٔ هفتگی
              </li>
              <li className="auth-feature">
                <span className="tile tf2">
                  <ChatSquareIcon />
                </span>
                پیگیری روزانه
              </li>
              <li className="auth-feature">
                <span className="tile tf3">
                  <GraphUpIcon />
                </span>
                تحلیل آزمون
              </li>
            </ul>
          </aside>
        </div>
      </main>
    </div>
  );
}
