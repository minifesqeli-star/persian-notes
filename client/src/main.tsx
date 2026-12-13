import { track } from './utils/analytics';
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { IconProvider } from '@/components/icons/provider';
import './index.css';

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
