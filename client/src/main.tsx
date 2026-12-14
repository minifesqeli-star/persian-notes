import { track } from './utils/analytics';
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { IconProvider } from '@/components/icons/provider';
import './index.css';
import './dropdowns.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <IconProvider>
      <App />
    </IconProvider>
  </React.StrictMode>
);

/* GA4 conversion: every "شروع رایگان / ساخت حساب" link on the landing page is
   a navigation to /signup, so one delegated listener covers all of them. */
document.addEventListener(
  'click',
  (event) => {
    const target = event.target as Element | null;
    if (target?.closest?.('a[href="/signup"], a[href^="/signup?"]')) {
      track('cta_click', { cta: 'signup' });
    }
  },
  { passive: true },
);

// Safari keeps the layout viewport tall while the keyboard covers the bottom.
// Leave pinch zoom and browsers that already resize the layout viewport alone.
if (window.visualViewport) {
  const viewport = window.visualViewport;
  const syncVisibleHeight = () => {
    const root = document.documentElement;
    const covered = window.innerHeight - viewport.height;
    if (viewport.scale === 1 && covered > 90) {
      root.style.setProperty('--pn-visible-height', viewport.height + 'px');
      root.style.setProperty('--pn-visible-top', viewport.offsetTop + 'px');
    } else {
      root.style.removeProperty('--pn-visible-height');
      root.style.removeProperty('--pn-visible-top');
    }
  };
  syncVisibleHeight();
  viewport.addEventListener('resize', syncVisibleHeight);
  viewport.addEventListener('scroll', syncVisibleHeight);
}
