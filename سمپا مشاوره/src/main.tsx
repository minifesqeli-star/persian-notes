import { inform } from "./Prompt";
import { createRoot } from "react-dom/client";
import { lazy, Suspense } from "react";
import { Landing } from "./Landing";
import { token, Preloader } from "./ui";
import "./style.css";
import "./experience.css";
import "./navigation.css";
import "./phone.css";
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

if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker.register("/sw.js").catch(() => {});
const Desk = lazy(() => import("./Desk"));
import { finish } from "./Bridge";
if (location.pathname === "/sample.html") {
  import("./Sample").then(({ SamplePage }) =>
    createRoot(document.getElementById("root")!).render(<SamplePage />),
  );
} else
  finish()
    .catch((e) => inform(e.message))
    .finally(() => {
      createRoot(document.getElementById("root")!).render(
        <Recovery>
          <Utilities />
          {sessionStorage.getItem(token) ? (
            <Suspense fallback={<Preloader />}>
              <Desk />
            </Suspense>
          ) : (
            <Landing />
          )}
        </Recovery>,
      );
    });
