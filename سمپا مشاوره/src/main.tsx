import { inform } from "./Prompt";
import { createRoot } from "react-dom/client";
import { lazy, Suspense } from "react";
import {publicPage} from "./publicRoutes";
import { Landing } from "./Landing";
import { token, Preloader } from "./ui";
import "./style.css";
import "./experience.css";
import "./navigation.css";
import "./phone.css";
import "./landing.css";
import "./publicFooter.css";
import "./panelDensity.css";
import "./uxApprovedAccessibility.css";
import "./selectPopup.css";
import { installThemedSelectFallback } from "./selectPopup";
import { Recovery, Utilities } from "./Experience";
for (const key of ["readable", "contrast"])
  document.documentElement.classList.toggle(
    key,
    localStorage.getItem("consult." + key) === "true",
  );
document.documentElement.classList.toggle(
  "dark",
  localStorage.getItem("consult.theme") === "dark",
);

installThemedSelectFallback();

if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker.register("/sw.js").catch(() => {});
if (new URLSearchParams(location.search).has("payment") && !sessionStorage.getItem(token) && !location.hash) {
  history.replaceState(null,"",location.pathname+location.search+"#/login");
}
const page = publicPage(location.pathname);
const Desk = lazy(() => import("./Desk"));
import { finish } from "./Bridge";
finish()
    .catch((e) => inform(e.message))
    .finally(() => {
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
