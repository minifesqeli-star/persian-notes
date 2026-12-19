import { askUser } from "./Prompt";
import {
  PaperclipIcon,
  MicrophoneIcon,
} from "@solar-icons/react/bold-duotone";
import { useEffect, useRef, useState } from "react";
import { api, token } from "./ui";
import { Activity, Context } from "./types";
const headers = () => ({
  Authorization: "Bearer " + sessionStorage.getItem(token),
});
export function useLive(ctx: Context, events: Activity[]) {
  const path = "live/" + ctx.s.student;
  useEffect(() => {
    const stop = new AbortController();
    let timer: number;
    async function watch() {
      try {
        const r = await fetch("/api/" + path + "/watch", {
          headers: headers(),
          signal: stop.signal,
        });
        if (
          !r.ok ||
          !r.headers.get("content-type")?.startsWith("text/event-stream")
        )
          throw Error();
        const reader = r.body!.getReader();
        while (!stop.signal.aborted && !(await reader.read()).done) {
          if (!document.hidden) await ctx.reload();
        }
      } catch {
        if (!stop.signal.aborted && !document.hidden)
          await ctx.reload().catch(() => {});
      }
      if (!stop.signal.aborted) timer = window.setTimeout(watch, 4000);
    }
    watch();
    const refresh = () => {
      if (!document.hidden) ctx.reload().catch(() => {});
    };
    document.addEventListener("visibilitychange", refresh);
    return () => {
      stop.abort();
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [path]);
  const unseen = events
    .filter(
      (e) => !e.seen && e.author === (ctx.coach ? ctx.s.student : ctx.s.coach),
    )
    .map((e) => e._id);
  useEffect(() => {
    if (!document.hidden && unseen.length)
      api(path + "/seen", { ids: unseen }).catch(() => {});
  }, [path, unseen.join()]);
}
export function Media({ ctx }: { ctx: Context }) {
  const ref = useRef<MediaRecorder | null>(null),
    [draft, preview] = useState<Blob>(),
    [recording, set] = useState(false),
    [busy, wait] = useState(false);
  useEffect(
    () => () => {
      const r = ref.current;
      if (r) {
        r.ondataavailable = null;
        r.stream.getTracks().forEach((t) => t.stop());
      }
    },
    [],
  );
  async function send(b: Blob) {
    try {
      if (b.size > 5242880) throw Error("حداکثر ۵ مگابایت");
      wait(true);
      const res = await fetch("/api/live/" + ctx.s.student + "/media", {
        method: "POST",
        headers: { ...headers(), "Content-Type": b.type.split(";")[0] },
        body: b,
      });
      if (!res.ok) throw Error((await res.json()).error || "ارسال ناموفق بود");
      await ctx.reload();
    } catch (e) {
      ctx.notify(String(e));
    } finally {
      wait(false);
    }
  }
  return (
    <>
      {draft && (
        <VoicePreview
          clip={draft}
          cancel={() => preview(undefined)}
          post={() => {
            preview(undefined);
            void send(draft);
          }}
        />
      )}
      <div className="mediaTools" role="group" aria-label="پیوست">
        <label className="attach" title="ارسال تصویر یا PDF، حداکثر ۵ مگابایت">
          <PaperclipIcon aria-hidden="true" />
          <span className="sr-only">
            ارسال تصویر یا PDF، حداکثر ۵ مگابایت
          </span>
          <input
            disabled={busy || recording}
            type="file"
            accept="image/png,image/jpeg,application/pdf"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) send(f);
              e.target.value = "";
            }}
          />
        </label>
        {typeof MediaRecorder !== "undefined" && (
          <button
            type="button"
            className="record"
            disabled={busy}
            title={recording ? "پایان ضبط" : "ضبط صدا"}
            aria-label={recording ? "پایان ضبط" : "ضبط صدا"}
            aria-pressed={recording}
            onClick={async () => {
            if (recording) {
              ref.current?.stop();
              return;
            }
            let stream: MediaStream | undefined;
            try {
              stream = await navigator.mediaDevices.getUserMedia({
                audio: true,
              });
              const r = new MediaRecorder(stream);
              ref.current = r;
              r.ondataavailable = (e) => {
                if (e.data.size) preview(e.data);
                else ctx.notify("صدایی ضبط نشد. دوباره تلاش کن.");
              };
              r.onstop = () => {
                r.stream.getTracks().forEach((t) => t.stop());
                set(false);
              };
              r.start();
              set(true);
              setTimeout(() => {
                if (r.state === "recording") r.stop();
              }, 120000);
            } catch {
              stream?.getTracks().forEach((t) => t.stop());
              ctx.notify("میکروفن در دسترس نیست.");
            }
          }}
          >
            <MicrophoneIcon aria-hidden="true" />
            <span className="sr-only">
              {recording ? "پایان ضبط" : "ضبط صدا"}
            </span>
          </button>
        )}
      </div>
    </>
  );
}
function VoicePreview({
  clip,
  cancel,
  post,
}: {
  clip: Blob;
  cancel: () => void;
  post: () => void;
}) {
  const [url, set] = useState("");
  useEffect(() => {
    const src = URL.createObjectURL(clip);
    set(src);
    return () => URL.revokeObjectURL(src);
  }, [clip]);
  return (
    <section className="voiceReview stack" aria-label="بررسی پیام صوتی">
      <b>بررسی پیام صوتی</b>
      {url && <audio aria-label="پخش پیام ضبط‌شده" controls src={url} />}
      <div className="promptActions">
        <button type="button" onClick={cancel}>
          حذف ضبط
        </button>
        <button type="button" className="primary" onClick={post}>
          ارسال صدا
        </button>
      </div>
    </section>
  );
}
export function Attachment({ ctx, e }: { ctx: Context; e: Activity }) {
  const [url, set] = useState("");
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  return !url ? (
    <button
      onClick={async () => {
        try {
          const r = await fetch(
            "/api/live/" + ctx.s.student + "/media/" + e.media,
            { headers: headers() },
          );
          if (!r.ok) throw Error();
          set(URL.createObjectURL(await r.blob()));
        } catch {
          ctx.notify("دریافت فایل انجام نشد");
        }
      }}
    >
      دریافت پیوست
    </button>
  ) : e.mime?.startsWith("audio") ? (
    <audio controls src={url} style={{ maxWidth: "100%" }} />
  ) : (
    <a download={"sampa." + e.mime?.split("/")[1]} href={url}>
      ذخیره فایل
    </a>
  );
}
export function Push() {
  const [status, set] = useState("");
  if (!("serviceWorker" in navigator) || !("PushManager" in window))
    return null;
  return (
    <>
      <button
        onClick={async () => {
          try {
            const { key } = await api("live/push");
            if (!key) throw Error("ارسال اعلان روی سرور فعال نیست.");
            if (!(await navigator.serviceWorker.getRegistration()))
              throw Error("برای فعال‌سازی، نسخهٔ نصب‌پذیر را باز کن.");
            const sw = await navigator.serviceWorker.ready;
            const old = await sw.pushManager.getSubscription();
            if (old) {
              if (
                await askUser(
                  "غیرفعال کردن اعلان‌ها",
                  "دیگه اعلان‌های سمپا رو روی این دستگاه دریافت نمی‌کنی.",
                  "غیرفعال کردن",
                )
              ) {
                await api("live/push", {
                  remove: true,
                  endpoint: old.endpoint,
                });
                await old.unsubscribe();
                set("غیرفعال شد");
              }
              return;
            }
            const sub = await sw.pushManager.subscribe({
              userVisibleOnly: true,
              applicationServerKey: key,
            });
            try {
              await api("live/push", sub.toJSON());
              set("اعلان‌ها فعال شدند");
            } catch (e) {
              await sub.unsubscribe();
              throw e;
            }
          } catch (e) {
            set(String(e));
          }
        }}
      >
        اعلان این دستگاه
      </button>
      <small>{status}</small>
    </>
  );
}
