import {useAndroidRelease} from "./androidReleaseState";
import { Fragment, useState } from "react";
import {
  AltArrowDownIcon,
  BatteryFullIcon,
  CheckCircleIcon,
  CodeScanIcon,
  DownloadIcon,
  WiFiHighIcon,
} from "@solar-icons/react/bold-duotone";
import { LinkArrow } from "./LinkArrow";
import { usePreferences } from "./preferences";
import {
  detectDevice,
  installWebApp,
  useWebInstall,
  type Device,
} from "./webInstall";
import links from "./downloadLinks.json";

const devices = [
  ["android", "اندروید"],
  ["windows", "ویندوز"],
  ["ios", "iOS"],
] as const;

function DeviceIcon({ device }: { device: Device }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <use href={"/platforms.svg#" + device} />
    </svg>
  );
}

// Student WebView from 0.2.8+10 (cc65b5c), rendered with synthetic study data.
function AppArtwork({ compact = false }: { compact?: boolean }) {
  const { dark } = usePreferences();
  const loading = compact ? "lazy" : "eager";
  return (
    <div className="dl-art">
      <div className="dl-orbit" aria-hidden="true" />
      <div className="dl-device">
        <img
          className="dl-mascot"
          src="/mascot.webp"
          width="720"
          height="460"
          loading={loading}
          alt=""
          aria-hidden="true"
        />
        <div className="dl-screen">
          <div className="dl-status" aria-hidden="true">
            <span>۹:۴۱</span>
            <i />
            <span>
              <WiFiHighIcon />
              <BatteryFullIcon />
            </span>
          </div>
          <img
            src={dark ? "/panel-028-dark.webp" : "/panel-028-light.webp"}
            width="720"
            height="1472"
            loading={loading}
            alt="مسیر امروز در برنامهٔ سمپا، با نمودار پیشرفت و فعالیت‌های درسی"
          />
        </div>
      </div>
      {!compact && (
        <figure className="dl-qr">
          <img
            width="148"
            height="148"
            src="/download-qr.svg"
            alt="کد QR صفحه دانلود سمپا مشاوره"
          />
          <figcaption>
            <CodeScanIcon aria-hidden="true" />
            اسکن با موبایل
          </figcaption>
        </figure>
      )}
    </div>
  );
}

export function DownloadBanner() {
  return (
    <section
      className="dl-banner sp-container"
      aria-labelledby="download-heading"
      id="download"
    >
      <div className="dl-copy">
        <h2 id="download-heading">
          <a href="/download.html">
            دانلود برنامهٔ سمپا مشاوره <LinkArrow />
          </a>
        </h2>
        <div className="dl-links">
          {devices.map(([key, label]) => (
            <a
              key={key}
              href={"/download.html?platform=" + key}
              aria-label={"دانلود برنامه برای " + label}
            >
              <DeviceIcon device={key} />
              {label}
            </a>
          ))}
        </div>
      </div>
      <AppArtwork compact />
    </section>
  );
}

const channels = {
  android: "دانلود مستقیم APK",
  windows: "دانلود مستقیم ویندوز",
  myket: "مایکت",
  bazaar: "بازار",
};

function Channel({ name }: { name: keyof typeof channels }) {
  const {state}=useAndroidRelease(name==="android");
  const href=name==="android"?(state.status==="ready"?state.release.downloadPath:""):links[name];
  const content = (
    <>
      <span>{channels[name]}{name==="android"&&state.status==="ready"&&<> · <bdi>{state.release.version}</bdi></>}</span>
      {href ? <DownloadIcon aria-hidden="true" /> : <small>{name==="android"&&state.status==="loading"?"در حال بررسی":"به‌زودی"}</small>}
    </>
  );
  return href ? (
    <a className="dl-channel" href={href}>
      {content}
    </a>
  ) : (
    <div className="dl-channel">{content}</div>
  );
}

function WebOption({
  device,
  current,
}: {
  device: Device;
  current: Device | null;
}) {
  const install = useWebInstall();
  const here = device === current || (device === "windows" && !current);
  const installed = here && install === "installed";
  const canPrompt =
    device !== "ios" && here && (install === "ready" || install === "waiting");
  return (
    <div className="dl-web">
      <div className="dl-actions">
        <a className="sp-btn sp-btn-primary" href="/app/login/">
          ورود به نسخهٔ وب <LinkArrow />
        </a>
        {canPrompt && (
          <button
            type="button"
            className="sp-btn sp-btn-secondary"
            onClick={installWebApp}
            disabled={install === "waiting"}
          >
            <DownloadIcon aria-hidden="true" />
            نصب نسخهٔ وب
          </button>
        )}
        {installed && (
          <span role="status">
            <CheckCircleIcon aria-hidden="true" />
            نسخهٔ وب نصب شده
          </span>
        )}
      </div>
      {!installed && !canPrompt && (
        <details className="dl-guide" open={device === "ios"}>
          <summary>
            {device === "ios" ? "نصب روی آیفون و آیپد" : "راهنمای نصب نسخهٔ وب"}
            <AltArrowDownIcon aria-hidden="true" />
          </summary>
          {device === "ios" ? (
            <ol>
              <li>در Safari، «اشتراک‌گذاری» را بزن.</li>
              <li>
                <bdi>Add to Home Screen</bdi> را انتخاب کن.
              </li>
              <li>
                اگر <bdi>Open as Web App</bdi> را می‌بینی، روشنش کن.
              </li>
              <li>
                <bdi>Add</bdi> را بزن.
              </li>
            </ol>
          ) : device === "android" ? (
            <ol>
              <li>این صفحه را در Chrome باز کن و منوی سه‌نقطه را بزن.</li>
              <li>«افزودن به صفحهٔ اصلی» و سپس «نصب» را انتخاب کن.</li>
            </ol>
          ) : (
            <ul>
              <li>
                <bdi>Chrome</bdi> — از منوی سه‌نقطه، «ذخیره و اشتراک‌گذاری» و
                سپس «نصب صفحه به‌عنوان برنامه» را بزن.
              </li>
              <li>
                <bdi>Edge</bdi> — در منوی سه‌نقطه، از بخش «برنامه‌ها» گزینهٔ «نصب
                این سایت به‌عنوان برنامه» را بزن.
              </li>
            </ul>
          )}
        </details>
      )}
    </div>
  );
}

export function DownloadPage() {
  const localDevice =
    typeof window === "undefined"
      ? null
      : detectDevice(navigator.userAgent, navigator.maxTouchPoints);
  const [selected, setSelected] = useState<Device>(() => {
    const requested =
      typeof window !== "undefined" &&
      new URLSearchParams(location.search).get("platform");
    return (
      devices.find(([key]) => key === requested)?.[0] ??
      localDevice ??
      "android"
    );
  });
  const choose = (key: Device) => {
    setSelected(key);
    const url = new URL(location.href);
    url.searchParams.set("platform", key);
    history.replaceState(history.state, "", url);
  };

  return (
    <section className="dl-page sp-container" aria-labelledby="download-title">
      <div className="dl-copy">
        <h1 id="download-title">
          دانلود برنامهٔ <span className="sp-hero-mark">سمپا مشاوره</span>
        </h1>
        <fieldset className="dl-picker" aria-label="سیستم‌عامل">
          {devices.map(([key, label]) => (
            <Fragment key={key}>
              <input
                type="radio"
                name="platform"
                id={"dl-" + key}
                checked={selected === key}
                onChange={() => choose(key)}
                aria-controls={"dl-view-" + key}
              />
              <label htmlFor={"dl-" + key}>
                <DeviceIcon device={key} />
                {label}
              </label>
            </Fragment>
          ))}
          {devices.map(([key]) => (
            <div key={key} className="dl-view" id={"dl-view-" + key}>
              <WebOption device={key} current={localDevice} />
              {key !== "ios" && (
                <div className="dl-sources">
                  <Channel name={key} />
                  {key === "android" && (
                    <>
                      <Channel name="myket" />
                      <Channel name="bazaar" />
                    </>
                  )}
                </div>
              )}
            </div>
          ))}
        </fieldset>
      </div>
      <AppArtwork />
    </section>
  );
}
