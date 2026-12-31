import { panelPath } from "./appPath";
import { inform } from "./Prompt";
import { createRoot } from "react-dom/client";
import { lazy, Suspense } from "react";
import {publicPage} from "./publicRoutes";
import { Landing } from "./Landing";
import { api, token, Preloader } from "./ui";
import {beginPanelStartup} from "../panelReadCache";
import "./style.css";
import "./experience.css";
import "./navigation.css";
import "./phone.css";
import "./landing.css";
import "./download.css";
import "./publicFooter.css";
import "./panelDensity.css";
import "./uxApprovedAccessibility.css";
import "./selectPopup.css";
import { installThemedSelectFallback } from "./selectPopup";
import { Recovery, Utilities } from "./Experience";
import {installPreferences} from "./preferences";
installPreferences();

installThemedSelectFallback();

if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker.register("/sw.js").catch(() => {});
const query = new URLSearchParams(location.search);
const signedIn = !!sessionStorage.getItem(token);
const legacy = /^#\/(login|signup|panel)$/.exec(location.hash)?.[1];
if (legacy || location.pathname === "/app/" ||
    (location.pathname === "/" && (query.has("payment") || query.has("purchase-v2")))) {
  const mode = legacy === "signup" ? "signup" : "login";
  const target = signedIn ? panelPath(location.search) : "/app/" + mode + "/" + location.search;
  // Explicit legacy sign-in/sign-up bookmarks already specify the form.
  const entryState = legacy === "login" || legacy === "signup"
    ? { ...history.state, sampaAuthIntent: "legacy" }
    : history.state;
  history.replaceState(entryState, "", target);
}
const page = publicPage(location.pathname);
const Desk = lazy(() => import("./Desk"));
import { finish } from "./Bridge";
finish()
    .catch((e) => inform(e.message))
    .finally(() => {
      const current=sessionStorage.getItem(token);
      if(page==="home"&&current)beginPanelStartup(current,signal=>api("auth/me",undefined,signal),signal=>api("desk",undefined,signal));
      createRoot(document.getElementById("root")!).render(
        <Recovery>
          <Utilities />
          {page==="home"&&sessionStorage.getItem(token) ? (
            <Suspense fallback={<Preloader />}>
              <Desk />
            </Suspense>
          ) : (
            <Landing page={page} />
          )}
        </Recovery>,
      );
    });
