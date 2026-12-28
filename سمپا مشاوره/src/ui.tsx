import { useEffect, useRef, useId, ReactNode, FormEvent, useState } from "react";
import { CloseIcon, SunIcon, MoonIcon } from "@solar-icons/react/bold-duotone";
import { shouldClearSessionOnUnauthorized } from "../sessionResponse";
export const fa = (n: number) => n.toLocaleString("fa-IR");
export const digits = (s: string) =>
  s.replace(/[۰-۹]/g, (c) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(c)));
export const token = "sampa.consult.token";
export async function api(path: string, body?: object, signal?: AbortSignal) {
  const t = sessionStorage.getItem(token);
  const r = await fetch("/api/" + path, {
    signal,
    method: body ? "POST" : "GET",
    headers: {
      ...(t ? { Authorization: "Bearer " + t } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  }).catch(() => {
    throw Error(
      "ارتباط با سرور برقرار نشد. اینترنت را بررسی کن و دوباره تلاش کن.",
    );
  });
  const j = await r.json().catch(() => {
    throw Error("پاسخ سرور قابل خواندن نیست. دوباره تلاش کن.");
  });
  if (!r.ok) {
    if (
      shouldClearSessionOnUnauthorized({status:r.status,path,requestToken:t,currentToken:sessionStorage.getItem(token),aborted:signal?.aborted})
    ) {
      sessionStorage.removeItem(token);
      location.reload();
    }
    throw Error(j.error || "عملیات انجام نشد");
  }
  return j;
}
export function Preloader() {
  return (
    <div
      className="wrap sk-page"
      role="status"
      aria-live="polite"
      aria-label="در حال بارگذاری"
    >
      <span className="sr-only">در حال بارگذاری…</span>
      <div className="sk-head" aria-hidden="true">
        <span className="sk-bar sk-logo" />
        <span className="sk-bar sk-nav" />
        <span className="sk-bar sk-btn" />
      </div>
      <div className="sk-hero" aria-hidden="true">
        <div className="sk-lines">
          <span className="sk-bar sk-title" />
          <span className="sk-bar sk-title short" />
          <span className="sk-bar sk-text" />
          <span className="sk-bar sk-text short" />
          <div className="sk-actions">
            <span className="sk-bar sk-btn" />
            <span className="sk-bar sk-btn" />
          </div>
        </div>
        <span className="sk-bar sk-art" />
      </div>
      <div className="sk-cards" aria-hidden="true">
        <span className="sk-bar sk-card" />
        <span className="sk-bar sk-card" />
        <span className="sk-bar sk-card" />
      </div>
    </div>
  );
}
export function Brand() {
  return (
    <a className="brand" aria-label="سمپا مشاوره" href="/">
      <svg viewBox="0 0 187 105" fill="currentColor">
        <path d="M1 44C1 26 5 18 15 5C20 -2 25 0 24 6L23 31Q22 41 28 41Q40 41 47 35Q51 32 52 37Q53 41 58 41H62L71 24C80 28 93 23 107 41Q126 41 132 35Q136 32 138 37Q139 42 144 41Q148 41 152 36Q156 33 157 38Q159 42 163 41Q168 41 167 33Q167 27 173 29C180 33 186 51 185 60C184 77 165 80 157 71Q142 81 131 69Q120 78 109 68Q97 77 84 75H65Q56 75 55 65C38 81 1 82 1 44" />
        <rect
          x="17"
          y="81"
          rx="2.5"
          width="10"
          height="9"
          fill="var(--accent)"
        />
        <rect x="30" y="87" rx="2" width="10" height="9" />
        <rect x="43" y="93" rx="2" width="10" height="9" />
        <text
          x="185"
          y="96"
          fontSize="18"
          fontWeight="950"
          stroke="currentColor"
          strokeWidth="1.1"
        >
          مشاوره
        </text>
      </svg>
    </a>
  );
}
export function Theme() {
  const [dark, toggle] = useState(
    typeof window !== "undefined" && localStorage.getItem("consult.theme") === "dark",
  );
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("consult.theme", dark ? "dark" : "light");
  }, [dark]);
  return (
    <button
      className="icon"
      aria-label="پوستهٔ تیره"
      aria-pressed={dark}
      title={dark ? "تغییر به حالت روشن" : "تغییر به حالت تیره"}
      onClick={() => toggle(!dark)}
    >
      {dark ? <SunIcon /> : <MoonIcon />}
    </button>
  );
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const el = ref.current!;
    const trigger = document.activeElement;
    el.showModal();
    return () => {
      el.close();
      if (trigger instanceof HTMLElement && trigger.isConnected)
        trigger.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(event) => { event.preventDefault(); close(); }}
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <section className="stack">
        <div className="row split modalTitle">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="icon" onClick={close} aria-label="بستن">
            <CloseIcon />
          </button>
        </div>
        {children}
      </section>
    </dialog>
  );
}
export function Form({
  children,
  save,
  label = "ذخیره",
  icon,
  scrollError = true,
}: {
  children: ReactNode;
  save: (v: Record<string, string>, form: HTMLFormElement) => Promise<unknown>;
  label?: string;
  icon?: ReactNode;
  scrollError?: boolean;
}) {
  const [pending, set] = useState(false),
    [error, err] = useState("");
  const pendingRef = useRef(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pendingRef.current) return;
    pendingRef.current = true;
    const f = e.currentTarget;
    set(true);
    err("");
    try {
      await save(
        Object.fromEntries(new FormData(f)) as Record<string, string>,
        f,
      );
    } catch (x) {
      err((x as Error).message);
    } finally {
      pendingRef.current = false;
      set(false);
    }
  }
  return (
    <form className="stack" aria-busy={pending} onSubmit={submit}>
      {children}
      {error && (
        <small
          role="alert"
          ref={(el) => {
            if (el && scrollError) el.scrollIntoView({ block: "nearest" });
          }}
        >
          {error}
        </small>
      )}
      <button
        disabled={pending}
        className="primary"
        aria-label={icon ? label : undefined}
      >
        {icon ? (
          pending ? (
            <span aria-hidden="true">…</span>
          ) : (
            icon
          )
        ) : pending ? (
          "در حال ارسال…"
        ) : (
          label
        )}
      </button>
    </form>
  );
}
export function Field({
  name,
  label,
  type = "text",
  value = "",
  optional = false,
  max = 140,
  placeholder,
}: {
  name: string;
  label: string;
  type?: string;
  value?: string | number;
  optional?: boolean;
  max?: number;
  placeholder?: string;
}) {
  return (
    <label>
      {label}
      {type === "area" ? (
        <textarea
          name={name}
          placeholder={placeholder}
          defaultValue={value}
          maxLength={2000}
          required={!optional}
        />
      ) : (
        <input
          name={name}
          placeholder={placeholder}
          defaultValue={value}
          type={type}
          required={!optional}
          min={type === "number" ? 0 : undefined}
          minLength={type === "password" ? 8 : undefined}
          maxLength={max}
        />
      )}
    </label>
  );
}
