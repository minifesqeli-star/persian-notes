import { createRoot } from "react-dom/client";
import { lazy, Suspense } from "react";
import { Landing } from "./Landing";
import { token, Preloader } from "./ui";
import "./style.css";
if (
  import.meta.env.PROD &&
  "serviceWorker" in navigator &&
  !document.querySelector('script[src="/demo.js"]')
)
  navigator.serviceWorker.register("/sw.js").catch(() => {});
const Desk = lazy(() => import("./Desk"));
import { finish } from "./Bridge";
finish()
  .catch((e) => alert(e.message))
  .finally(() => {
    createRoot(document.getElementById("root")!).render(
      sessionStorage.getItem(token) ? (
        <Suspense fallback={<Preloader />}>
          <Desk />
        </Suspense>
      ) : (
        <Landing />
      ),
    );
  });
