import { useEffect, useRef, useState } from 'react';

/**
 * «ادامه با گوگل» — our own button, Google's flow underneath.
 *
 * Two reasons it is not Google's pre-rendered widget:
 *  • the widget is capped at 400px and ships its own radius, border and font,
 *    so beside a full-width 44px button it read as a foreign element;
 *  • the ID-token it returns can only be verified against
 *    www.googleapis.com, which answers 403 from this server's network.
 *
 * So the click runs Google Identity Services (`initCodeClient` +
 * `requestCode`), which hands back a one-time authorization code. That code is
 * worthless without the client secret, which lives only on the server, and the
 * server trades it for the account's ID token over Google's TLS back channel.
 *
 * POPUP vs REDIRECT — this is the part that matters on Apple devices:
 * iOS/iPadOS Safari opens the GIS popup in a separate tab where `window.opener`
 * is unavailable, so the code is never delivered and the visitor bounces
 * between Google and the login page forever. Home-screen (standalone) web apps
 * behave the same way on every platform. Those environments use Google's
 * full-page redirect instead: the browser leaves for Google and returns to
 * `https://sampanote.ir/?code=…`, which <GoogleRedirectHandler> consumes.
 * On regular desktop browsers the popup stays (it is faster and keeps the
 * form state), with an automatic redirect fallback if the popup cannot open.
 *
 * The button keeps Google's required branding (the four-colour G and the
 * «ادامه با گوگل» wording) and the app's own shape, colours and focus ring.
 * If accounts.google.com cannot be reached (it is blocked on some Iranian
 * networks) the component renders nothing rather than a dead control.
 */

type CodeResponse = { code?: string };
type GoogleCodeClient = { requestCode: () => void };
type GoogleOAuth2 = {
  initCodeClient: (options: Record<string, unknown>) => GoogleCodeClient;
};

declare global {
  interface Window {
    google?: { accounts?: { oauth2?: GoogleOAuth2 } };
  }
}

const SCRIPT_SRC = 'https://accounts.google.com/gsi/client';
/* one shared download across mounts */
let loader: Promise<void> | null = null;

function loadGis(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('ssr'));
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (loader) return loader;

  loader = new Promise<void>((resolve, reject) => {
    const ready = () =>
      window.google?.accounts?.oauth2 ? resolve() : reject(new Error('gis-missing'));
    const failed = () => reject(new Error('gis-blocked'));

    const existing = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener('load', ready, { once: true });
      existing.addEventListener('error', failed, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = ready;
    script.onerror = failed;
    document.head.appendChild(script);
  });

  /* a failed load must not poison later attempts (the visitor may be back
     online); only successful loads stay cached */
  loader.catch(() => {
    loader = null;
  });

  return loader;
}

/**
 * The redirect lands on the ORIGIN (that is the URI registered in the Google
 * Cloud console, and the same value the server sends when it exchanges the
 * code). `www` is folded into the canonical host so both spellings agree.
 */
function redirectUri(): string {
  if (typeof window === 'undefined') return '';
  const { hostname, origin } = window.location;
  if (hostname === 'www.sampanote.ir') return 'https://sampanote.ir';
  return origin;
}

/**
 * Environments where the GIS popup cannot hand the code back: iOS/iPadOS
 * Safari and any installed (home-screen) web app.
 *
 * iPadOS 13+ reports a desktop "Macintosh" user agent, so touch support is
 * what tells an iPad apart from a real Mac.
 */
function needsRedirectFlow(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = navigator.userAgent;
  const isIOS = /iPad|iPhone|iPod/.test(ua);
  const isIPadOS = /Macintosh/.test(ua) && 'ontouchend' in document;
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true;
  return isIOS || isIPadOS || isStandalone;
}

/** The four-colour Google mark, at the size the button needs. */
function GoogleGlyph({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={className} focusable="false">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

export function GoogleSignIn({
  clientId,
  onCode,
  disabled,
}: {
  clientId: string;
  onCode: (code: string) => void;
  disabled?: boolean;
}) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  /* the client the click should use: popup normally, redirect on Apple */
  const clientRef = useRef<GoogleCodeClient | null>(null);
  /* keep the latest callback without rebuilding Google's client */
  const onCodeRef = useRef(onCode);
  onCodeRef.current = onCode;

  useEffect(() => {
    let alive = true;

    loadGis()
      .then(() => {
        const oauth2 = window.google?.accounts?.oauth2;
        if (!alive || !oauth2) return;

        const base = {
          client_id: clientId,
          scope: 'openid email profile',
          redirect_uri: redirectUri(),
          callback: (response: CodeResponse) => {
            if (response?.code) onCodeRef.current(response.code);
          },
        };

        if (needsRedirectFlow()) {
          /* popup cannot return a code here — leave the page instead */
          clientRef.current = oauth2.initCodeClient({ ...base, ux_mode: 'redirect' });
          setStatus('ready');
          return;
        }

        clientRef.current = oauth2.initCodeClient({
          ...base,
          ux_mode: 'popup',
          /* a closed/cancelled popup is not an error worth reporting */
          error_callback: (err: { type?: string }) => {
            if (err?.type !== 'popup_failed_to_open') return;
            /* popup blocked by the browser: the redirect flow always works,
               so the tap still signs the visitor in instead of doing nothing */
            const fallback = oauth2.initCodeClient({ ...base, ux_mode: 'redirect' });
            clientRef.current = fallback;
            fallback.requestCode();
          },
        });
        setStatus('ready');
      })
      .catch(() => {
        if (alive) setStatus('unavailable');
      });

    return () => {
      alive = false;
    };
  }, [clientId]);

  if (status === 'unavailable') return null;

  return (
    <button
      type="button"
      onClick={() => clientRef.current?.requestCode()}
      disabled={disabled || status !== 'ready'}
      aria-busy={status === 'loading'}
      className="flex min-h-12 w-full items-center justify-center gap-2.5 rounded-[12px] border border-[#E7E7EC] bg-white px-4 text-sm font-semibold text-[#1D1D1F] transition-colors hover:bg-[#F5F5F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF]/45 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
    >
      <GoogleGlyph className="h-[1.125rem] w-[1.125rem] shrink-0" />
      ادامه با گوگل
    </button>
  );
}
