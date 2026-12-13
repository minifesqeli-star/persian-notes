import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '@/store/AppProvider';

/**
 * Completes a Google sign-in that came back through Google's REDIRECT flow.
 *
 * Why this exists: on iOS/iPadOS Safari (and in any home-screen web app) the
 * Identity Services *popup* is opened as a separate tab where `window.opener`
 * is gone, so the authorization code never reaches this page — the visitor
 * ends up bouncing between Google and the login screen (the «حلقه» bug).
 * `GoogleSignIn` therefore uses `ux_mode: 'redirect'` on those platforms,
 * which navigates the whole page to Google and back to
 * `https://sampanote.ir/?code=…&scope=…&authuser=…`.
 *
 * The code is read exactly once, the query string is stripped FIRST (so a
 * refresh or a back-navigation can never re-exchange a single-use code), and
 * only then is it traded with the server for a session.
 */
export function GoogleRedirectHandler() {
  const { loginWithGoogle } = useApp();
  const navigate = useNavigate();
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;

    const url = new URL(window.location.href);
    const code = url.searchParams.get('code');
    /* GIS adds scope/authuser/prompt on its way back; requiring one of them
       keeps an unrelated `?code=` from being treated as an OAuth response */
    const looksLikeGoogle =
      url.searchParams.has('scope') || url.searchParams.has('authuser') || url.searchParams.has('prompt');
    const error = url.searchParams.get('error');
    /* Google's redirect errors arrive as error + error_subtype; requiring the
       subtype keeps an unrelated ?error= from hijacking the landing page */
    const isGoogleError = Boolean(error) && url.searchParams.has('error_subtype');
    if (!code && !isGoogleError) return;
    if (code && !looksLikeGoogle) return;

    started.current = true;

    /* strip the parameters before doing anything asynchronous */
    for (const key of ['code', 'scope', 'authuser', 'prompt', 'hd', 'state', 'session_state', 'error', 'error_subtype']) {
      url.searchParams.delete(key);
    }
    window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);

    if (!code) {
      /* the visitor cancelled on Google's screen — no message needed, just
         land on the form ready to try again */
      navigate('/login', { replace: true });
      return;
    }

    loginWithGoogle(code)
      .then(() => navigate('/', { replace: true }))
      .catch(() => navigate('/login', { replace: true }));
  }, [loginWithGoogle, navigate]);

  return null;
}
