import { LinkArrow } from "./LinkArrow";
import { PublicFooter } from "./PublicFooter";
import { lazy, Suspense, useEffect, useState, type ComponentType } from "react";
import { HamburgerMenuIcon } from "@solar-icons/react/bold-duotone";
import { Brand, Theme, api } from "./ui";
import { useTitle } from "./Experience";
import AuthPage from "./AuthPage";
import { useDisclosure } from "./Navigation";
import { readPublicCoaches } from "../publicCoach";
import {
  legacyTarget,
  publicSections,
  homeSearch,
  sectionKeys,
  type PublicPage,
} from "./publicRoutes";
import type { DetailsProps } from "./PublicDetails";
import { StudyHero } from "./StudyHero";
import { HomeOverview } from "./HomeOverview";
import { DownloadBanner } from "./Download";
import { LandingPlans } from "./LandingPlans";

const PublicDetails = lazy(() => import("./PublicDetails"));
type AuthMode = "" | "login" | "signup";
const authFromHash = (): AuthMode =>
  typeof location === "undefined"
    ? ""
    : location.hash === "#/signup" || location.pathname === "/app/signup/"
      ? "signup"
      : location.hash === "#/login" || location.pathname === "/app/login/"
        ? "login"
        : "";

export function Landing({
  page = "home",
  Details = PublicDetails,
}: {
  page?: PublicPage;
  Details?: ComponentType<DetailsProps>;
}) {
  const [menu, toggle] = useState(false);
  const [auth, setAuth] = useState<AuthMode>(authFromHash);
  const [purchaseFirst, setPurchaseFirst] = useState<boolean>();
  const disclosure = useDisclosure(menu, () => toggle(false));
  const home = page === "home";
  const plansLink = "/plans.html";
  const navLinks = [
    { href: plansLink, label: "طرح‌ها" },
    ...sectionKeys.map((key) => ({
      href: "/" + key + ".html",
      label: publicSections[key].label,
    })),
    { href: "/guides.html", label: "مجله" },
  ];

  useTitle(
    auth === "login"
      ? "ورود"
      : auth === "signup"
        ? "ثبت‌نام"
        : page === "home"
          ? homeSearch.title
          : publicSections[page].title,
  );

  useEffect(() => {
    // Fragment navigation can emit both popstate and hashchange.
    let redirecting: string | undefined;
    const sync = () => {
      const moved = home && legacyTarget(location.hash, location.search);
      if (moved) {
        if (redirecting === moved) return;
        redirecting = moved;
        location.replace(moved);
        return;
      }
      redirecting = undefined;
      setAuth(authFromHash());
      toggle(false);
    };
    sync();
    window.addEventListener("hashchange", sync);
    window.addEventListener("popstate", sync);
    return () => {
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("popstate", sync);
    };
  }, [home]);

  useEffect(() => {
    // Restore in-page destinations when React replaces the prerendered home.
    if (home && !auth && ["#plans", "#week-heading"].includes(location.hash)) {
      document.getElementById(location.hash.slice(1))?.scrollIntoView();
    }
  }, [home, auth]);

  useEffect(() => {
    if (page === "student-panel" || page === "download") return;
    const controller = new AbortController();
    api("purchase-v2/public", undefined, controller.signal)
      .then((result) => {
        if (
          !controller.signal.aborted &&
          typeof result?.available === "boolean"
        )
          setPurchaseFirst(result.available);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [page]);

  useEffect(() => {
    const preferred = new URLSearchParams(location.search).get("coach");
    if (!preferred || !home) return;
    const controller = new AbortController();
    api("coaches", undefined, controller.signal)
      .then((rows) => {
        if (
          !controller.signal.aborted &&
          readPublicCoaches(rows).some((c) => c.uid === preferred)
        ) {
          sessionStorage.setItem("preferred", preferred);
          if (location.pathname !== "/app/signup/") showAuth("signup");
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [home]);

  function showAuth(mode: "login" | "signup") {
    toggle(false);
    setAuth(mode);
    if (location.hash !== "#/" + mode) history.pushState(null, "", "#/" + mode);
    window.scrollTo(0, 0);
  }
  if (auth)
    return (
      <AuthPage
        key={auth}
        mode={auth}
        onSwitch={(signup) => {
          const mode = signup ? "signup" : "login";
          setAuth(mode);
          history.replaceState(null, "", location.pathname.startsWith("/app/") ? "/app/"+mode+"/"+location.search : "#/" + mode);
        }}
        onHome={() => {
          if (location.pathname.startsWith("/app/")) { location.assign("/"); return; }
          setAuth("");
          history.pushState(null, "", location.pathname + location.search);
          window.scrollTo(0, 0);
        }}
      />
    );

  return (
    <div
      id="page-top"
      className={"sp-root " + (home ? "sp-home" : "sp-detail")}
    >
      <header id="site-header" className="sp-header">
        <div className="sp-container sp-header-inner">
          <Brand />
          <nav className="sp-nav" aria-label="منوی اصلی">
            {navLinks.map(({ href, label }) => (
              <a
                key={href}
                href={href}
                aria-current={
                  href === "/" + page + ".html" ? "page" : undefined
                }
              >
                {label}
              </a>
            ))}
          </nav>
          <div className="sp-header-actions">
            <Theme />
            <a className="sp-header-login" href="/app/login/">
              ورود به پنل
            </a>
            <button
              type="button"
              className="sp-menu-btn"
              aria-label="منوی اصلی"
              {...disclosure.button}
              onClick={() => toggle(!menu)}
            >
              <HamburgerMenuIcon />
            </button>
          </div>
        </div>
      </header>
      {menu && (
        <>
          <div
            className="sp-drawer-backdrop"
            aria-hidden="true"
            onClick={() => toggle(false)}
          />
          <div
            {...disclosure.panel}
            className="sp-drawer"
            role="navigation"
            aria-label="منوی موبایل"
          >
            {navLinks
              .concat({ href: "/about.html", label: "پشتیبانی" })
              .map(({ href, label }) => (
                <a
                  key={href}
                  href={href}
                  onClick={() => toggle(false)}
                  aria-current={
                    href === "/" + page + ".html" ? "page" : undefined
                  }
                >
                  {label}
                  <LinkArrow />
                </a>
              ))}
            <div className="sp-drawer-ctas">
              <a
                className="sp-btn sp-btn-secondary sp-btn-sm"
                href="/plans.html"
              >
                مقایسهٔ طرح‌ها
              </a>
              <a
                className="sp-btn sp-btn-primary sp-btn-sm"
                href="/app/signup/"
                onClick={() => toggle(false)}
              >
                ثبت‌نام
              </a>
            </div>
          </div>
        </>
      )}
      <main id="content" tabIndex={-1}>
        {page === "home" ? (
          <>
            <StudyHero />
            <LandingPlans
              purchaseFirst={purchaseFirst === true}
              showAuth={showAuth}
            />
            <DownloadBanner />
            <HomeOverview purchaseFirst={purchaseFirst} />
          </>
        ) : (
          <>
            <Suspense
              fallback={
                <p role="status" className="sp-wait">
                  در حال بارگذاری…
                </p>
              }
            >
              <Details page={page} purchaseFirst={purchaseFirst} />
            </Suspense>
            <div className="sp-more">
              <a className="sp-btn sp-btn-primary" href="/#plans">
                مشاهدهٔ طرح‌ها و قیمت‌ها <LinkArrow />
              </a>
            </div>
          </>
        )}
      </main>
      <PublicFooter showSeal />
    </div>
  );
}
