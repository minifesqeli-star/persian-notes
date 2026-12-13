/* The public landing page (the first screen for visitors who are not signed
   in). App.tsx imports THIS module; the full implementation — with its own
   stylesheet — lives in `./landing-stage1/LandingPage.tsx`. Keeping one
   entry point here means the route never depends on where the page is
   organized internally. */
export { default } from './landing-stage1/LandingPage';
