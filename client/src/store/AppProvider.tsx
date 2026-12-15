import { track } from '../utils/analytics';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { getToken, sessionChanged, setToken, setUnauthorizedHandler, api } from '@/api/client';
import { authApi, subjectsApi, tagsApi, templatesApi, settingsApi } from '@/api/endpoints';
import type { AppSettings, Subject, Tag, Template, User } from '@/types';
import { DEFAULT_BORDER_SETTINGS, type EduBlocksSettings } from '@/types';
import { resolveEduBlocks, DEFAULT_EDU_BLOCKS } from '@/utils/eduBlocks';
import { useTheme } from '@/hooks/useTheme';
import { DEFAULT_UI_FONT, resolveUiFont } from '@/theme/fonts';
import {
  DEFAULT_UI_BORDER_STYLE,
  DEFAULT_UI_FONT_SIZE,
  DEFAULT_UI_RADIUS,
  resolveUiBorderStyle,
  resolveUiFontSize,
  resolveUiRadius,
} from '@/theme/uiCustomization';

export interface Toast {
  id: number;
  kind: 'success' | 'error' | 'info' | 'warning';
  message: string;
  /** a stable identity for dedupe — repeated identical toasts (e.g. a
   *  failing autosave firing on every debounce tick) collapse into one */
  dedupeKey?: string;
}

interface AppState {
  user: User | null;
  authReady: boolean;
  login: (email: string, password: string) => Promise<void>;
  /** returns the created user so the signup wizard can see whether the
   *  address still needs its verification code before it navigates on */
  register: (
    name: string,
    email: string,
    password: string,
    username?: string,
    emailProof?: string,
    consent?: { acceptTerms: boolean; marketingOptIn: boolean },
  ) => Promise<User>;
  /** password recovery: the server mints a token for THIS device, so finishing
   *  the reset leaves the user signed in on the device they used */
  resetPassword: (email: string, code: string, password: string) => Promise<void>;
  /** Google sign-in: `code` is Google's one-time authorization code; the
   *  server trades it for the account identity before a session exists */
  loginWithGoogle: (code: string) => Promise<void>;
  sendEmailCode: () => Promise<void>;
  verifyEmail: (code: string) => Promise<void>;
  logout: () => void;
  subjects: Subject[];
  tags: Tag[];
  templates: Template[];
  settings: AppSettings | null;
  reloadSubjects: () => Promise<void>;
  reloadTags: () => Promise<void>;
  reloadTemplates: () => Promise<void>;
  saveSettings: (patch: Partial<AppSettings>) => Promise<void>;
  saveEduBlocks: (edu: EduBlocksSettings) => Promise<void>;
  toasts: Toast[];
  toast: (message: string, kind?: Toast['kind'], dedupeKey?: string) => void;
  dismissToast: (id: number) => void;
  updateMe: (patch: { name?: string; avatar?: string | null; username?: string | null; currentPassword?: string; password?: string }) => Promise<User>;
  online: boolean;
}

const Ctx = createContext<AppState | null>(null);

export function useApp(): AppState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'system',
  /* the first of the seven appearance palettes (src/theme/palettes.ts) */
  palette: 'ocean-blue',
  editor: { fontSize: 16, lineHeight: 2, fontFamily: 'Sahel' },
  export: {
    margin: 20,
    fontSize: 13,
    lineHeight: 1.9,
    showPageNumbers: true,
    showHeader: true,
    showFooter: true,
    headerText: '',
    footerText: '',
    showCover: false,
  },
  ai: { autoVersionBeforeAI: true },
  border: DEFAULT_BORDER_SETTINGS,
  notifications: {
    position: 'bottom-left',
    prefs: {
      collabJoined: true,
      collabEdited: false,
      collabLeft: false,
      docMajorChange: true,
      docShare: true,
      docAccessChange: true,
      systemSave: false,
      systemError: true,
      systemWarning: true,
      systemUpdate: true,
    },
  },
  avatarPreset: 'auto',
  /* site feel (تنظیمات → ظاهر و تجربه): the shipped defaults are EXACTLY the
     old look — Sahel, 16px root, solid borders and the 8px radius scale */
  ui: {
    fontFamily: DEFAULT_UI_FONT,
    fontSize: DEFAULT_UI_FONT_SIZE,
    borderStyle: DEFAULT_UI_BORDER_STYLE,
    radius: DEFAULT_UI_RADIUS,
  },
};

let toastSeq = 1;
let lastToastKey = '';
let lastToastAt = 0;

/** Normalize the loaded settings: merge defaults AND migrate the legacy
 *  'minimal' | 'tinted' eduBlocks string to the full customization object. */
function normalizeSettings(raw: Partial<AppSettings> | null | undefined): AppSettings {
  const merged: AppSettings = {
    ...DEFAULT_SETTINGS,
    ...(raw ?? {}),
    /* palette is validated against the registry at render time (unknown ids
       fall back to the default), so any stale/foreign value is safe */
    palette: raw?.palette ?? DEFAULT_SETTINGS.palette,
    editor: { ...DEFAULT_SETTINGS.editor, ...(raw?.editor ?? {}) },
    export: { ...DEFAULT_SETTINGS.export, ...(raw?.export ?? {}) },
    ai: { ...DEFAULT_SETTINGS.ai, ...(raw?.ai ?? {}) },
    border: { ...DEFAULT_BORDER_SETTINGS, ...(raw?.border ?? {}) },
    notifications: {
      position: raw?.notifications?.position ?? DEFAULT_SETTINGS.notifications.position,
      prefs: { ...DEFAULT_SETTINGS.notifications.prefs, ...(raw?.notifications?.prefs ?? {}) },
    },
    avatarPreset: raw?.avatarPreset ?? 'auto',
    /* settings docs created before the ui block existed get every field
       filled; unknown/legacy values degrade to the shipped defaults */
    ui: {
      fontFamily: resolveUiFont(raw?.ui?.fontFamily),
      fontSize: resolveUiFontSize(raw?.ui?.fontSize),
      borderStyle: resolveUiBorderStyle(raw?.ui?.borderStyle),
      radius: resolveUiRadius(raw?.ui?.radius),
    },
  };
  const edu = resolveEduBlocks(merged.editor.eduBlocks);
  merged.editor.eduBlocks = edu ?? { ...DEFAULT_EDU_BLOCKS };
  return merged;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  /* A visitor with no stored session is already "auth ready": there is nothing
     to verify, so the public landing page renders on the FIRST pass instead of
     showing a loader until an effect flips this. That also keeps the first
     client render identical to the prerendered HTML (hydration). A stored
     session still waits for /api/auth/me. */
  // Unmount private views on external logout/account switch. Do not call
  // logout here: the current browser session may already belong to someone else.
  const [sessionEnded, setSessionEnded] = useState(false);
  useEffect(() => {
    const check = () => { if (sessionChanged()) setSessionEnded(true); };
    window.addEventListener('storage', check);
    window.addEventListener('pageshow', check);
    document.addEventListener('visibilitychange', check);
    check();
    return () => {
      window.removeEventListener('storage', check);
      window.removeEventListener('pageshow', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);
  const [authReady, setAuthReady] = useState(() => !getToken());
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [online, setOnline] = useState(true);

  /* theme + appearance palette: applied to <html> (class + --pn-* tokens)
     and re-applied live whenever the user changes them in تنظیمات */
  useTheme(settings?.theme, settings?.palette, settings?.ui);

  const toast = useCallback((message: string, kind: Toast['kind'] = 'info', dedupeKey?: string) => {
    /* duplicate suppression: identical content within 1.5 s collapses into
       one toast instead of stacking a storm (existing toast keeps its own
       timer — no restart trickery) */
    const key = dedupeKey ?? `${kind}|${message}`;
    const now = Date.now();
    if (key === lastToastKey && now - lastToastAt < 1500) return;
    lastToastKey = key;
    lastToastAt = now;
    const id = toastSeq++;
    setToasts((t) => {
      const next = [...t, { id, kind, message, dedupeKey: key }];
      /* max 4 visible — older toasts drop off instead of covering the page */
      return next.slice(-4);
    });
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'error' ? 7000 : 3500);
  }, []);

  const dismissToast = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  const loadUserData = useCallback(async () => {
    const [s, t, tp, st] = await Promise.all([
      subjectsApi.list(),
      tagsApi.list(),
      templatesApi.list(),
      settingsApi.get(),
    ]);
    setSubjects(s.subjects);
    setTags(t.tags);
    setTemplates(tp.templates);
    setSettings(normalizeSettings(st.settings));
  }, []);

  useEffect(() => {
    (async () => {
      if (getToken()) {
        try {
          const { user: me } = await authApi.me();
          setUser(me);
          await loadUserData();
        } catch {
          setToken(null);
        }
      }
      setAuthReady(true);
    })();
  }, [loadUserData]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setToken(null);
      setUser(null);
      /* a dead session must also drop the previous user's private data —
         the RequireAuth redirect re-mounts these stores for the next login */
      setSubjects([]);
      setTags([]);
      setTemplates([]);
      setSettings(null);
    });
  }, []);

  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('pn:online', up);
    window.addEventListener('pn:offline', down);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('pn:online', up);
      window.removeEventListener('pn:offline', down);
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const { token, user: u } = await authApi.login(email, password);
      setToken(token);
      setUser(u);
      await loadUserData();
      toast('خوش آمدید!', 'success');
    },
    [loadUserData, toast]
  );

  const register = useCallback(
    async (
      name: string,
      email: string,
      password: string,
      username?: string,
      emailProof?: string,
      consent?: { acceptTerms: boolean; marketingOptIn: boolean },
    ) => {
      const { token, user: u } = await authApi.register(name, email, password, username, emailProof, consent);
      setToken(token);
      setUser(u);
      await loadUserData();
      toast('حساب شما ساخته شد. خوش آمدید!', 'success');
      // GA4 conversion: registration finished successfully (no PII in params).
      track('sign_up', { method: 'email' });
      return u;
    },
    [loadUserData, toast]
  );

  const loginWithGoogle = useCallback(
    async (code: string) => {
      const { token, user: u } = await authApi.loginWithGoogle(code);
      setToken(token);
      setUser(u);
      await loadUserData();
      toast('خوش آمدید!', 'success');
    },
    [loadUserData, toast]
  );

  const resetPassword = useCallback(
    async (email: string, code: string, password: string) => {
      const { token, user: u } = await authApi.resetPassword(email, code, password);
      setToken(token);
      setUser(u);
      await loadUserData();
      toast('رمز عبور تغییر کرد و وارد شدید.', 'success');
    },
    [loadUserData, toast]
  );

  /* email verification: the server owns the code and the throttle, these only
     relay calls and store the freshly confirmed user */
  const sendEmailCode = useCallback(async () => {
    await authApi.sendVerifyEmail();
  }, []);

  const verifyEmail = useCallback(async (code: string) => {
    const { user: u } = await authApi.verifyEmail(code);
    setUser(u);
  }, []);

  const logout = useCallback(() => {
    /* invalidate the session SERVER-side first (tokenVersion bump kills the
       token even if a copy was stolen) — then clear ALL private client state
       so nothing of this user leaks into the next login (§7) */
    void authApi.logout().catch(() => { /* offline/already-dead: still clear */ });
    setToken(null);
    setUser(null);
    setSubjects([]);
    setTags([]);
    setTemplates([]);
    setSettings(null);
    setToasts([]); // the next user must not see this session's notifications
  }, []);

  /* profile / security changes flow through ONE channel: the server is the
     source of truth, the returned user replaces the store, and a fresh token
     (issued on password change) keeps THIS session alive while older ones die */
  const updateMe = useCallback(async (patch: { name?: string; avatar?: string | null; currentPassword?: string; password?: string }) => {
    const res = await authApi.updateMe(patch);
    if ('token' in res && res.token) setToken(res.token);
    setUser(res.user);
    return res.user;
  }, []);

  const reloadSubjects = useCallback(async () => setSubjects((await subjectsApi.list()).subjects), []);
  const reloadTags = useCallback(async () => setTags((await tagsApi.list()).tags), []);
  const reloadTemplates = useCallback(async () => setTemplates((await templatesApi.list()).templates), []);

  const saveSettings = useCallback(async (patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        ...patch,
        editor: { ...prev.editor, ...(patch.editor ?? {}) },
        export: { ...prev.export, ...(patch.export ?? {}) },
        ai: { ...prev.ai, ...(patch.ai ?? {}) },
        border: { ...prev.border, ...(patch.border ?? {}) },
        /* nested object: a one-field patch (font size / radius / border
           style) must not wipe the other site-feel choices */
        ui: { ...prev.ui, ...(patch.ui ?? {}) },
      };
    });
    await api('/settings', { method: 'PUT', body: patch });
  }, []);

  /** Replace the eduBlocks customization object wholesale (deep object —
   *  the shallow merge in saveSettings would keep stale family keys). */
  const saveEduBlocks = useCallback(async (edu: EduBlocksSettings) => {
    await saveSettings({ editor: { eduBlocks: edu } } as Partial<AppSettings>);
  }, [saveSettings]);

  const value = useMemo<AppState>(
    () => ({
      user,
      authReady,
      login,
      register,
      resetPassword,
      loginWithGoogle,
      sendEmailCode,
      verifyEmail,
      logout,
      updateMe,
      subjects,
      tags,
      templates,
      settings,
      reloadSubjects,
      reloadTags,
      reloadTemplates,
      saveSettings,
      saveEduBlocks,
      toasts,
      toast,
      dismissToast,
      online,
    }),
    [
      user, authReady, login, register, resetPassword, loginWithGoogle, sendEmailCode, verifyEmail, logout, updateMe, subjects, tags, templates, settings,
      reloadSubjects, reloadTags, reloadTemplates, saveSettings, saveEduBlocks, toasts, toast, dismissToast, online,
    ]
  );

  if (sessionEnded) {
    return (
      <main dir="rtl" className="grid min-h-screen place-content-center gap-4 p-6 text-center">
        <h1 className="text-xl font-bold" role="status">نشست این برگه تغییر کرده است</h1>
        <p>برای حفظ حریم خصوصی، جزوه‌ها در این برگه بسته شدند.</p>
        <a className="btn-primary mx-auto rounded-xl px-5 py-3 underline" href="/">بازگشت به سمپا نوت</a>
      </main>
    );
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
