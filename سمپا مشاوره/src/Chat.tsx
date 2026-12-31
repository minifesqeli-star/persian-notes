import { askUser } from "./Prompt";
import {
  PaperclipIcon,
  MicrophoneIcon,
  PauseIcon,
  PlayIcon,
  TrashBinTrashIcon,
  CheckIcon,
  SendSquareIcon,
  FileTextIcon,
  DownloadIcon,
} from "@solar-icons/react/bold-duotone";
import { useEffect, useRef, useState } from "react";
import { api, token, fa } from "./ui";
import { Activity, Context } from "./types";
import { attachmentDraftError } from "../attachmentDraft";
import {photoAccept,photoDraftType,isHeif} from "../photoDraft";
import {VOICE_CAPTURE,VOICE_MAX_MS,isVoiceMime,voiceRecorder} from "./voiceRecording";
const headers = () => ({
  Authorization: "Bearer " + sessionStorage.getItem(token),
});
const MAX_RECORD_MS = VOICE_MAX_MS;
const clock = (ms: number) => {
  const total = Math.floor(ms / 1000);
  return (
    String(Math.floor(total / 60)).padStart(2, "0") +
    ":" +
    String(total % 60).padStart(2, "0")
  );
};
export function useCaseLive(student:string,coach:string|undefined,closed:boolean|undefined,reload:()=>Promise<void>) {
  const path = "live/" + student;
  const latestReload=useRef(reload);latestReload.current=reload;
  useEffect(() => {
    if (!coach || closed) return;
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
          if (!document.hidden) await latestReload.current();
        }
      } catch {
        if (!stop.signal.aborted && !document.hidden)
          await latestReload.current().catch(() => {});
      }
      if (!stop.signal.aborted) timer = window.setTimeout(watch, 4000);
    }
    watch();
    const refresh = () => {
      if (!document.hidden) latestReload.current().catch(() => {});
    };
    document.addEventListener("visibilitychange", refresh);
    return () => {
      stop.abort();
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [path,coach,closed]);
}
export function useSeen(ctx:Context,events:Activity[]) {
  const path = "live/" + ctx.s.student;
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
export function Media({ ctx, onAccessoryOpen, mobileStudent, onRecordingChange }: { ctx: Context; onAccessoryOpen?: () => void; mobileStudent?:boolean; onRecordingChange?:(recording:boolean)=>void }) {
  const rec = useRef<{ recorder: MediaRecorder; chunks: Blob[] } | null>(null);
  const startingRef = useRef(false);
  const streamRef = useRef<MediaStream | null>(null);
  const discard = useRef(false);
  const mounted = useRef(true);
  const tick = useRef<number>();
  const autoStop = useRef<number>();
  const activeStart = useRef(0);
  const acc = useRef(0);
  const elapsedRef = useRef(0);
  const [draft, preview] = useState<{ blob: Blob; seconds: number }>();
  const [fileDraft, setFileDraft] = useState<File>();
  const [fileError, setFileError] = useState("");
  const [voiceError,setVoiceError]=useState(""),[mediaUnknown,setMediaUnknown]=useState(false);const attempt=useRef("");
  const voiceNotice=(text:string)=>mobileStudent?setVoiceError(text):ctx.notify(text);
  const [phase, setPhase] = useState<"idle" | "recording" | "paused">("idle");
  const [elapsed, setElapsed] = useState(0);
  const [busy, wait] = useState(false);
  const sendingRef = useRef(false);
  const [mediaStale, markMediaStale] = useState(false);
  const accessoryOpen = !!(mediaStale || mediaUnknown || voiceError || draft || fileError || fileDraft || phase !== "idle");
  useEffect(() => { if (accessoryOpen) onAccessoryOpen?.(); }, [accessoryOpen]);
  useEffect(()=>{if(mobileStudent)onRecordingChange?.(phase!=="idle")},[phase,mobileStudent]);
  function clearTimers() {
    if (tick.current) {
      clearInterval(tick.current);
      tick.current = undefined;
    }
    if (autoStop.current) {
      clearTimeout(autoStop.current);
      autoStop.current = undefined;
    }
  }
  function beginClock() {
    activeStart.current = Date.now();
    tick.current = window.setInterval(() => {
      const ms = acc.current + Date.now() - activeStart.current;
      elapsedRef.current = ms;
      setElapsed(ms);
    }, 200);
  }
  function holdClock() {
    if (tick.current) {
      clearInterval(tick.current);
      tick.current = undefined;
    }
    if (activeStart.current) {
      acc.current += Date.now() - activeStart.current;
      activeStart.current = 0;
    }
    elapsedRef.current = acc.current;
    setElapsed(acc.current);
  }
  function resetClock() {
    acc.current = 0;
    elapsedRef.current = 0;
    setElapsed(0);
  }
  function cleanupMedia() {
    clearTimers();
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    rec.current = null;
  }
  useEffect(
    () => () => {
      mounted.current = false;
      discard.current = true;
      clearTimers();
      const r = rec.current;
      if (r) {
        r.recorder.ondataavailable = null;
        r.recorder.onstop = null;
        r.recorder.onerror = null;
        try {
          if (r.recorder.state !== "inactive") r.recorder.stop();
        } catch {
          // ignore cleanup errors
        }
      }
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      rec.current = null;
    },
    [],
  );
  async function start() {
    setVoiceError("");
    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      voiceNotice("ضبط صدا در این مرورگر ممکن نیست.");
      return;
    }
    if (phase !== "idle" || rec.current || startingRef.current) return;
    startingRef.current = true;
    let stream: MediaStream | undefined;
    try {
      try {
        stream = await navigator.mediaDevices.getUserMedia({audio: VOICE_CAPTURE});
      } catch (e) {
        // Ideal preferences should be safe, but older capture stacks may reject them.
        // Never repeat permission-denied requests.
        if (!(e instanceof TypeError) && (!(e instanceof DOMException) || e.name !== "OverconstrainedError")) throw e;
        stream = await navigator.mediaDevices.getUserMedia({audio:true});
      }
      if (!mounted.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const recorder = voiceRecorder(stream);
      const r = { recorder, chunks: [] as Blob[] };
      streamRef.current = stream;
      rec.current = r;
      discard.current = false;
      recorder.ondataavailable = (e) => {
        if (e.data.size) r.chunks.push(e.data);
      };
      recorder.onerror = () => {
        if (!mounted.current) return;
        discard.current = true;
        voiceNotice("ضبط صدا قطع شد. دوباره تلاش کن.");
        try {
          if (recorder.state !== "inactive") recorder.stop();
        } catch {
          // ignore stop errors
        }
      };
      recorder.onstop = () => {
        holdClock();
        const ms = elapsedRef.current;
        const chunks = r.chunks;
        const type = recorder.mimeType || chunks.find(c=>c.type)?.type || "";
        cleanupMedia();
        if (!mounted.current) return;
        setPhase("idle");
        resetClock();
        if (discard.current) {
          discard.current = false;
          return;
        }
        if (!isVoiceMime(type)) {
          voiceNotice("فرمت ضبط این مرورگر برای ارسال پشتیبانی نمی‌شود.");
          return;
        }
        const blob = new Blob(chunks, { type });
        if (blob.size < 512 || ms < 700) {
          voiceNotice("ضبط خیلی کوتاه بود. دوباره ضبط کن.");
          return;
        }
        preview({ blob, seconds: ms / 1000 });
      };
      acc.current = 0;
      elapsedRef.current = 0;
      setElapsed(0);
      recorder.start(1000);
      setPhase("recording");
      beginClock();
      autoStop.current = window.setTimeout(() => {
        if (rec.current && rec.current.recorder.state !== "inactive")
          rec.current.recorder.stop();
      }, MAX_RECORD_MS);
    } catch (e) {
      stream?.getTracks().forEach((t) => t.stop());
      cleanupMedia();
      if (!mounted.current) return;
      setPhase("idle");
      resetClock();
      const name = e instanceof DOMException ? e.name : "";
      if (name === "NotAllowedError" || name === "SecurityError")
        voiceNotice("اجازهٔ میکروفن داده نشد. از تنظیمات مرورگر اجازه بده.");
      else if (name === "NotFoundError" || name === "DevicesNotFoundError")
        voiceNotice("میکروفنی روی این دستگاه پیدا نشد.");
      else if (name === "NotReadableError")
        voiceNotice("میکروفن در اختیار برنامهٔ دیگری است.");
      else voiceNotice("میکروفن در دسترس نیست.");
    } finally {
      startingRef.current = false;
    }
  }
  function pause() {
    const r = rec.current;
    if (!r || r.recorder.state !== "recording") return;
    try {
      r.recorder.pause();
    } catch {
      return;
    }
    holdClock();
    setPhase("paused");
  }
  function resume() {
    const r = rec.current;
    if (!r || r.recorder.state !== "paused") return;
    try {
      r.recorder.resume();
    } catch {
      return;
    }
    beginClock();
    setPhase("recording");
  }
  function finish() {
    const r = rec.current;
    if (!r) return;
    discard.current = false;
    try {
      if (r.recorder.state !== "inactive") r.recorder.stop();
    } catch {
      cleanupMedia();
      setPhase("idle");
      resetClock();
    }
  }
  function cancel() {
    const r = rec.current;
    if (!r) {
      setPhase("idle");
      resetClock();
      return;
    }
    discard.current = true;
    try {
      if (r.recorder.state !== "inactive") r.recorder.stop();
      else {
        cleanupMedia();
        setPhase("idle");
        resetClock();
      }
    } catch {
      cleanupMedia();
      setPhase("idle");
      resetClock();
    }
  }
  async function send(b: Blob) {
    if (sendingRef.current||mediaUnknown) return false;
    sendingRef.current = true;
    try {
      if (b.size > 5242880) throw Error("حجم فایل بیشتر از ۵ مگابایت است.");
      wait(true);
      const res = await fetch("/api/live/" + ctx.s.student + "/media", {
        method: "POST",
        headers: {
          ...headers(),
          "Content-Type": b.type.split(";")[0] || "application/octet-stream",
          ...(b instanceof File?{"X-Upload-Id":attempt.current,"X-File-Name":encodeURIComponent(b.name)}:{}),
        },
        body: b,
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        if(res.status===400||res.status===413||res.status===415){setFileError(j.error||"ارسال ناموفق بود.");return false;}
        throw Error(j.error || "ارسال ناموفق بود");
      }
      ctx.notify("پیوست ارسال شد.");
      try { await ctx.reload(); markMediaStale(false); }
      catch { markMediaStale(true); }
      return true;
    } catch (e) {
      if(mobileStudent){setMediaUnknown(true);setFileError("ارسال پیوست تأیید نشد. پیش از ارسال مجدد، وضعیت پیام را بررسی کن.")}else ctx.notify((e instanceof Error ? e.message : String(e)) + " پیش از ارسال مجدد، وضعیت پیام را بررسی کن.");
      return false;
    } finally {
      sendingRef.current = false;
      wait(false);
    }
  }
  return (
    <>
      {accessoryOpen && <div className="mediaAccessory">
      {mediaStale && (
        <div className="stack" role="status" aria-busy={busy}>
          <small>ارسال پیوست تأیید شد؛ برای دیدن آن پیام‌ها را به‌روزرسانی کن.</small>
          <button type="button" disabled={busy} onClick={async () => {
            if (sendingRef.current) return;
            sendingRef.current = true;
            wait(true);
            try { await ctx.reload(); markMediaStale(false); }
            catch { ctx.notify("دریافت پیام‌ها هنوز انجام نشد."); }
            finally { sendingRef.current = false; wait(false); }
          }}>به‌روزرسانی</button>
        </div>
      )}
      {draft && (
        <VoicePreview
          clip={draft.blob}
          seconds={draft.seconds}
          busy={busy} blocked={mediaUnknown}
          cancel={() => {preview(undefined);setMediaUnknown(false);setFileError("")}}
          post={async () => {
            if (await send(draft.blob)) preview(undefined);
          }}
        />
      )}
      {voiceError&&<p role="alert" className="attachmentDraftError">{voiceError}</p>}
      {fileError && <p role="alert" className="attachmentDraftError">{fileError}</p>}
      {mediaUnknown&&<button type="button" disabled={busy} onClick={async()=>{if(sendingRef.current)return;sendingRef.current=true;wait(true);try{if(fileDraft){const r=await api("live/"+ctx.s.student+"/media-status/"+attempt.current);if(r.status==="ready"){setFileDraft(undefined);setMediaUnknown(false);setFileError("");try{await ctx.reload()}catch{markMediaStale(true)}}else if(r.status==="missing"||r.status==="pending"){setMediaUnknown(false);setFileError(r.status==="pending"?"پیوست ذخیره شد؛ برای تکمیل ارسال دوباره تأیید کن.":"پیوست ثبت نشده؛ می‌توانی دوباره ارسال کنی.")}else setFileError("نتیجه ارسال هنوز مشخص نیست.")}else{await ctx.reload();setFileError("گفت‌وگو به‌روز شد؛ نتیجهٔ این ضبط هنوز تأیید نشده است.")}}catch{setFileError("بررسی وضعیت پیام انجام نشد.")}finally{sendingRef.current=false;wait(false)}}}>به‌روزرسانی</button>}
      {fileDraft && (
        <FilePreview mobileStudent={mobileStudent} file={fileDraft} busy={busy||mediaUnknown} cancel={() => setFileDraft(undefined)}
          post={async () => { if (await send(fileDraft)) setFileDraft(undefined); }}/>
      )}
      {phase !== "idle" && (
        <section
          className="voiceRecorder"
          role="status"
          aria-live="polite"
          aria-label="ضبط پیام صوتی"
        >
          <span
            className={phase === "paused" ? "recordDot paused" : "recordDot"}
            aria-hidden="true"
          />
          <time dir="ltr" className="recordTime">
            {clock(elapsed)}
          </time>
          {phase === "paused" ? (
            <button
              type="button"
              title="ادامهٔ ضبط"
              aria-label="ادامهٔ ضبط"
              onClick={resume}
            >
              <PlayIcon aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              title="توقف موقت"
              aria-label="توقف موقت"
              onClick={pause}
            >
              <PauseIcon aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            title="حذف ضبط"
            aria-label="حذف ضبط"
            onClick={cancel}
          >
            <TrashBinTrashIcon aria-hidden="true" />
          </button>
          <button
            type="button"
            className="confirm"
            title="پایان ضبط"
            aria-label="پایان ضبط و بررسی"
            onClick={finish}
          >
            {mobileStudent?<span className="mobileRecordStop" aria-hidden="true"/>:<CheckIcon aria-hidden="true" />}
          </button>
        </section>
      )}
      </div>}
      <div className="mediaTools" role="group" aria-label="پیوست">
        <label className="attach" title="ارسال تصویر یا PDF، حداکثر ۵ مگابایت">
          <PaperclipIcon aria-hidden="true" />
          <span className="sr-only">
            ارسال تصویر یا PDF، حداکثر ۵ مگابایت
          </span>
          <input
            disabled={busy || phase !== "idle" || !!draft || !!fileDraft}
            type="file"
            accept={photoAccept}
            onChange={async (e) => {
              const f=e.target.files?.[0];e.target.value="";if(!f)return;setVoiceError("");
              const mime=await photoDraftType(f);const error=attachmentDraftError({size:f.size,type:isHeif(mime)?"image/jpeg":mime});setFileError(error&&(f.size>0&&f.size<=5242880&&!mime)?"فرمت فایل پشتیبانی نمی‌شود. PDF، JPEG، PNG یا HEIC/HEIF انتخاب کن.":error||"");if(!error){attempt.current=crypto.randomUUID();setFileDraft(f.type===mime?f:new File([f],f.name,{type:mime,lastModified:f.lastModified}));}
            }}
          />
        </label>
        {(mobileStudent||typeof MediaRecorder !== "undefined"&&!!navigator.mediaDevices?.getUserMedia) && (
            <button
              type="button"
              className="voiceButton"
              disabled={busy || !!draft || !!fileDraft || phase === "paused"}
              title={phase === "recording" ? "پایان ضبط" : "ضبط صدا"}
              aria-label={phase === "recording" ? "پایان ضبط" : "ضبط صدا"}
              aria-pressed={phase !== "idle"}
              onClick={() =>
                phase === "recording"
                  ? finish()
                  : phase === "idle"
                    ? void start()
                    : resume()
              }
            >
              <MicrophoneIcon aria-hidden="true" />
            </button>
          )}
      </div>
    </>
  );
}
function FilePreview({ file, busy, cancel, post,mobileStudent }: {
  mobileStudent?:boolean; file: File; busy: boolean; cancel: () => void; post: () => Promise<void>;
}) {
  const [url, setUrl] = useState(""),[unavailable,setUnavailable]=useState(false);
  useEffect(() => {
    setUnavailable(false);
    if (!file.type.startsWith("image/")) return;
    const src = URL.createObjectURL(file);
    setUrl(src);
    return () => URL.revokeObjectURL(src);
  }, [file]);
  return <section className="attachmentDraft" aria-label="بررسی پیوست قبل از ارسال">
    {url&&!unavailable&&<img src={url} alt="پیش‌نمایش تصویر انتخاب‌شده" onError={()=>setUnavailable(true)}/>}
    <div className="attachmentDraftInfo">
      <strong dir="auto">{file.name}</strong>
      <small>{file.type === "application/pdf" ? "سند PDF" : isHeif(file.type)?"HEIC/HEIF":"تصویر"} · {fa(Math.max(1, Math.ceil(file.size / 1024)))} کیلوبایت</small>
      {isHeif(file.type)&&unavailable?<small>اصل تصویر محفوظ است؛ پیش‌نمایش در این مرورگر در دسترس نیست.</small>:!mobileStudent?<small>تا تأیید شما فایل ارسال نمی‌شود.</small>:null}
    </div>
    <div className="promptActions">
      <button type="button" disabled={busy} onClick={cancel}>حذف</button>
      <button type="button" className="primary" disabled={busy} onClick={() => void post()}>{busy ? "در حال ارسال…" : "ارسال پیوست"}</button>
    </div>
  </section>;
}
function VoicePreview({
  clip,
  seconds,
  busy,blocked=false,
  cancel,
  post,
}: {
  clip: Blob;
  seconds: number;
  busy: boolean;
  blocked?:boolean;
  cancel: () => void;
  post: () => Promise<void>;
}) {
  const [url, set] = useState("");
  const [sending, setSending] = useState(false);
  useEffect(() => {
    const src = URL.createObjectURL(clip);
    set(src);
    return () => URL.revokeObjectURL(src);
  }, [clip]);
  const active = busy || sending;
  return (
    <section className="voiceReview" aria-label="بررسی پیام صوتی">
      {url ? (
        <audio
          aria-label="پخش پیام ضبط‌شده"
          controls
          preload="metadata"
          src={url}
        />
      ) : (
        <span />
      )}
      <small className="voiceLength">
        {fa(Math.max(1, Math.round(seconds)))} ثانیه
      </small>
      <div className="promptActions">
        <button
          type="button"
          className="icon"
          disabled={active}
          title="حذف ضبط"
          aria-label="حذف ضبط"
          onClick={cancel}
        >
          <TrashBinTrashIcon aria-hidden="true" />
        </button>
        <button
          type="button"
          className="primary"
          disabled={active||blocked}
          title="ارسال صدا"
          aria-label="ارسال صدا"
          onClick={async () => {
            setSending(true);
            try {
              await post();
            } finally {
              setSending(false);
            }
          }}
        >
          {active ? (
            <span aria-hidden="true">…</span>
          ) : (
            <SendSquareIcon aria-hidden="true" />
          )}
        </button>
      </div>
    </section>
  );
}
export function attachmentLabel(mime?: string) {
  if (mime?.startsWith("audio/")) return "پیام صوتی";
  if (mime?.startsWith("image/")) return "تصویر";
  return mime === "application/pdf" ? "سند PDF" : "فایل";
}

export function Attachment({ ctx, e, mobileStudent }: { ctx: Context; e: Activity; mobileStudent?:boolean }) {
  const [url, set] = useState(""),[unavailable,setUnavailable]=useState(false);
  const [busy, setBusy] = useState(false);
  const request = useRef<AbortController | undefined>(undefined);
  const audio=e.mime?.startsWith("audio/");
  const Icon = audio ? MicrophoneIcon : mobileStudent && e.mime==="application/pdf" ? FileTextIcon : PaperclipIcon;
  useEffect(() => () => request.current?.abort(), []);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  async function load() {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    try {
      const r = await fetch("/api/live/" + ctx.s.student + "/media/" + e.media, {
        headers: headers(), signal: controller.signal,
      });
      if (!r.ok) throw Error();
      const blob = await r.blob();
      if (!controller.signal.aborted) set(URL.createObjectURL(blob));
    } catch {
      if (!controller.signal.aborted) ctx.notify("دریافت فایل انجام نشد");
    } finally {
      request.current = undefined;
      setBusy(false);
    }
  }
  return <div className="chatAttachment">
    <span><Icon aria-hidden="true"/>{(e as Activity&{fileName?:string}).fileName||attachmentLabel(e.mime)}</span>
    {!url ? (
      <button type="button" onClick={load} disabled={busy} title={mobileStudent?"دریافت پیوست":undefined} aria-label={mobileStudent?(busy?"در حال دریافت…":"دریافت پیوست"):undefined}>
        {busy ? "در حال دریافت…" : mobileStudent?(audio?<PlayIcon aria-hidden="true"/>:<DownloadIcon aria-hidden="true"/>):"دریافت پیوست"}
      </button>
    ) : e.mime?.startsWith("audio/") ? (
      <audio controls src={url} aria-label="پخش پیام صوتی" />
    ) : (
      <>
        <a download={(e as Activity&{fileName?:string}).fileName||"sampa." + e.mime?.split("/")[1]} href={url} title={mobileStudent?"ذخیره فایل":undefined} aria-label={mobileStudent?"ذخیره فایل":undefined}>{mobileStudent?<DownloadIcon aria-hidden="true"/>:"ذخیره فایل"}</a>
        {e.mime?.startsWith("image/")&&!unavailable&&<img src={url} alt="تصویر پیوست" onError={()=>setUnavailable(true)}/>}
        {unavailable&&<small>پیش‌نمایش در دسترس نیست؛ فایل اصلی را دریافت کن.</small>}
      </>
    )}
  </div>;
}
export function Push() {
  const [status,set]=useState("");
  const [subscribed,setSubscribed]=useState<boolean|null>(null);
  const [busy,setBusy]=useState(false);
  const supported="serviceWorker" in navigator&&"PushManager" in window&&"Notification" in window;
  useEffect(()=>{if(!supported)return;let live=true;navigator.serviceWorker.getRegistration().then(async sw=>{const sub=await sw?.pushManager.getSubscription();if(live)setSubscribed(!!sub);}).catch(()=>{if(live)setSubscribed(null);});return()=>{live=false;};},[supported]);
  if(!supported)return <small>مرورگر از اعلان پشتیبانی نمی‌کند.</small>;
  const denied=Notification.permission==="denied";
  return (
    <>
      <button type="button" disabled={busy||(denied&&!subscribed)}
        onClick={async () => {setBusy(true);set("");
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
                setSubscribed(false);set("غیرفعال شد");
              }
              return;
            }
            const sub = await sw.pushManager.subscribe({
              userVisibleOnly: true,
              applicationServerKey: key,
            });
            try {
              await api("live/push", sub.toJSON());
              setSubscribed(true);set("اعلان‌ها فعال شدند");
            } catch (e) {
              await sub.unsubscribe();
              throw e;
            }
          } catch (e) {
            set(e instanceof Error?e.message:"تغییر اعلان ممکن نشد.");
          } finally {setBusy(false);}
        }}
      >
        {busy?"در حال بررسی…":subscribed?"غیرفعال کردن اعلان دستگاه":"فعال کردن اعلان دستگاه"}
      </button>
      <small role="status">{status||(denied?"اجازهٔ اعلان مسدود است.":subscribed?"اعلان فعال است.":subscribed===false?"اعلان فعال نیست.":"وضعیت اعلان نامشخص است.")}</small>
    </>
  );
}
