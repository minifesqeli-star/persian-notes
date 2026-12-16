import { createRoot } from "react-dom/client";
import { lazy, Suspense } from "react";
import { Landing } from "./Landing";
import { token, Preloader } from "./ui";
import "./style.css";
const Desk = lazy(() => import("./Desk"));
createRoot(document.getElementById("root")!).render(
  sessionStorage.getItem(token) ? (
    <Suspense fallback={<Preloader />}>
      <Desk />
    </Suspense>
  ) : (
    <Landing />
  ),
);
