import { AdminFactor } from '@/components/auth/AdminFactor';
import { lazy, Suspense, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppProvider, useApp } from '@/store/AppProvider';
import { StoreProvider } from '@/store/StoreProvider';
/* The signed-in shell (sidebar, icon set, toaster wiring) is only needed once
   a user is authenticated. Keeping it out of the entry chunk means the public
   landing page never downloads the app shell. */
const AppLayout = lazy(() =>
  import('@/components/layout/AppLayout').then((m) => ({ default: m.AppLayout })),
);
import { Toaster } from '@/components/ui';
import { legacyGuideTarget } from '@/wiki/articles';
import { RouteMeta } from '@/components/seo/RouteMeta';
/* finishes the Google redirect sign-in (iOS/iPadOS) when Google returns
   the one-time code to the site origin */
import { GoogleRedirectHandler } from '@/components/auth/GoogleRedirectHandler';

/* Route-level code splitting: the dashboard, avatar/landing bundle and — most
   importantly — the Tiptap editor are not parsed until the user actually opens
   them. Every page is still the exact same component; only its load timing
   changes. */
const LandingPage = lazy(() => import('@/pages/LandingPage'));
const LoginPage = lazy(() => import('@/pages/LoginPage'));
const DashboardPage = lazy(() => import('@/pages/DashboardPage'));
const NotesListPage = lazy(() =>
  import('@/pages/NotesListPage').then((m) => ({ default: m.NotesListPage })),
);
const SubjectsPage = lazy(() =>
  import('@/pages/SubjectsPage').then((m) => ({ default: m.SubjectsPage })),
);
const TemplatesPage = lazy(() => import('@/pages/TemplatesPage'));
const SettingsPage = lazy(() => import('@/pages/SettingsPage'));
const SearchPage = lazy(() => import('@/pages/SearchPage'));
const EditorPage = lazy(() => import('@/pages/EditorPage'));
const GroupsPage = lazy(() =>
  import('@/pages/GroupsPage').then((m) => ({ default: m.GroupsPage })),
);
const GroupDetailPage = lazy(() =>
  import('@/pages/GroupDetailPage').then((m) => ({ default: m.GroupDetailPage })),
);
const JoinGroupPage = lazy(() =>
  import('@/pages/JoinGroupPage').then((m) => ({ default: m.JoinGroupPage })),
);
const HelpPage = lazy(() =>
  import('@/pages/HelpPage').then((m) => ({ default: m.HelpPage })),
);
const ConsultBridge = lazy(() => import("@/pages/ConsultBridge"));
const AINotesPage = lazy(() => import('@/pages/AiNotesPage'));
const AdminPage = lazy(() =>
  import('@/pages/AdminPage').then((m) => ({ default: m.AdminPage })),
);
const SubscriptionPage = lazy(() => import('@/pages/SubscriptionPage'));
const StoreLayout = lazy(() => import('@/pages/store/StoreLayout'));
const StorefrontPage = lazy(() => import('@/pages/store/StorefrontPage'));
const StoreAITabPage = lazy(() => import('@/pages/store/AITabPage'));
const StoreBundlesTabPage = lazy(() => import('@/pages/store/BundlesTabPage'));
const StoreTemplatesTabPage = lazy(() => import('@/pages/store/TemplatesTabPage'));
const StoreBlocksTabPage = lazy(() => import('@/pages/store/BlocksTabPage'));
const StoreIconsTabPage = lazy(() => import('@/pages/store/IconsTabPage'));
const StorePurchasesPage = lazy(() => import('@/pages/store/MyPurchasesPage'));

/** A tiny, layout-safe fallback. Kept inside the route (not around <Routes>)
 *  so AppLayout stays mounted when a page chunk is fetched. */
function RouteFallback() {
  return (
    <div className="flex min-h-[45vh] items-center justify-center" role="status" aria-live="polite">
      <span className="h-7 w-7 animate-spin rounded-full border-2 border-ink-200 border-t-accent-500 dark:border-ink-700 dark:border-t-accent-400" />
      <span className="sr-only">در حال بارگذاری…</span>
    </div>
  );
}

function LazyRoute({ children }: { children: ReactNode }) {
  return <Suspense fallback={<RouteFallback />}>{children}</Suspense>;
}

function AppShell({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<RouteFallback />}>
      <AppLayout>{children}</AppLayout>
    </Suspense>
  );
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, authReady } = useApp();
  if (!authReady) return <p className="py-16 text-center text-ink-500">در حال بارگذاری…</p>;
  if (!user) return <Navigate to="/login" replace />;
  return <AppShell>{children}</AppShell>;
}

/** Admin gate — a soft guard only (the server re-checks every /api/admin
 *  call); non-admins are sent home instead of seeing a dead page. */
function RequireAdmin({ children }: { children: ReactNode }) {
  const { user, authReady } = useApp();
  if (!authReady) return <p className="py-16 text-center text-ink-500">در حال بارگذاری…</p>;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'admin') return <Navigate to="/" replace />;
  return <AppShell><AdminFactor key={user.id}>{children}</AdminFactor></AppShell>;
}

/** First screen: visitors get the public landing page, signed-in users get
 *  the dashboard. Both live on "/" so the marketing page is the site's front
 *  door without becoming a second app shell. */
function RootRoute() {
  const { user, authReady } = useApp();
  if (!authReady) return <p className="py-16 text-center text-ink-500">در حال بارگذاری…</p>;
  if (!user) {
    return (
      <LazyRoute>
        <LandingPage />
      </LazyRoute>
    );
  }
  return (
    <AppShell>
      <LazyRoute>
        <DashboardPage />
      </LazyRoute>
    </AppShell>
  );
}

function SettingsRoute() {
  const { pathname, search, hash } = useLocation();
  const target = legacyGuideTarget(pathname, new URLSearchParams(search));
  if (target) return <Navigate to={target + hash} replace />;
  return <RequireAuth><LazyRoute><SettingsPage /></LazyRoute></RequireAuth>;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/consult-link" element={<LazyRoute><ConsultBridge /></LazyRoute>} />
      <Route path="/login" element={<LazyRoute><LoginPage /></LazyRoute>} />
      <Route path="/signup" element={<LazyRoute><LoginPage initialMode="register" /></LazyRoute>} />
      <Route path="/help" element={<LazyRoute><HelpPage /></LazyRoute>} />
      <Route path="/help/:articleId" element={<LazyRoute><HelpPage /></LazyRoute>} />
      <Route path="/" element={<RootRoute />} />
      <Route path="/notes" element={<RequireAuth><LazyRoute><NotesListPage mode="all" /></LazyRoute></RequireAuth>} />
      <Route path="/favorites" element={<RequireAuth><LazyRoute><NotesListPage mode="favorite" /></LazyRoute></RequireAuth>} />
      <Route path="/trash" element={<RequireAuth><LazyRoute><NotesListPage mode="trash" /></LazyRoute></RequireAuth>} />
      <Route path="/recent" element={<RequireAuth><LazyRoute><NotesListPage mode="all" /></LazyRoute></RequireAuth>} />
      <Route path="/subjects" element={<RequireAuth><LazyRoute><SubjectsPage /></LazyRoute></RequireAuth>} />
      <Route path="/templates" element={<RequireAuth><LazyRoute><TemplatesPage /></LazyRoute></RequireAuth>} />
      {/* ساخت جزوه با هوش مصنوعی — generates a draft only; the note is created
          after the user's explicit approval on this page */}
      <Route path="/ai-notes" element={<RequireAuth><LazyRoute><AINotesPage /></LazyRoute></RequireAuth>} />
      <Route path="/settings" element={<SettingsRoute />} />
      <Route path="/subscription" element={<RequireAuth><LazyRoute><SubscriptionPage /></LazyRoute></RequireAuth>} />
      {/* فروشگاه — یک پوسته با پنج تب اختصاصی و کتابخانهٔ خریدها */}
      <Route path="/store" element={<RequireAuth><LazyRoute><StoreLayout /></LazyRoute></RequireAuth>}>
        <Route index element={<LazyRoute><StorefrontPage /></LazyRoute>} />
        <Route path="ai" element={<LazyRoute><StoreAITabPage /></LazyRoute>} />
        <Route path="bundles" element={<LazyRoute><StoreBundlesTabPage /></LazyRoute>} />
        <Route path="templates" element={<LazyRoute><StoreTemplatesTabPage /></LazyRoute>} />
        <Route path="blocks" element={<LazyRoute><StoreBlocksTabPage /></LazyRoute>} />
        <Route path="icons" element={<LazyRoute><StoreIconsTabPage /></LazyRoute>} />
        <Route path="purchases" element={<LazyRoute><StorePurchasesPage /></LazyRoute>} />
      </Route>
      <Route path="/search" element={<RequireAuth><LazyRoute><SearchPage /></LazyRoute></RequireAuth>} />
      <Route path="/admin" element={<RequireAdmin><LazyRoute><AdminPage /></LazyRoute></RequireAdmin>} />
      <Route path="/editor/:id" element={<RequireAuth><LazyRoute><EditorPage /></LazyRoute></RequireAuth>} />
      <Route path="/groups" element={<RequireAuth><LazyRoute><GroupsPage /></LazyRoute></RequireAuth>} />
      {/* لینک دعوت — declared as its own path so it never collides with
          the parametric /groups/:groupId */}
      <Route path="/groups/join/:token" element={<RequireAuth><LazyRoute><JoinGroupPage /></LazyRoute></RequireAuth>} />
      <Route path="/groups/:groupId" element={<RequireAuth><LazyRoute><GroupDetailPage /></LazyRoute></RequireAuth>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <StoreProvider>
          <RouteMeta />
          <GoogleRedirectHandler />
          <AppRoutes />
          <Toaster />
        </StoreProvider>
      </BrowserRouter>
    </AppProvider>
  );
}
