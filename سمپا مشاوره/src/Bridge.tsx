import { askUser, inform } from "./Prompt";
import { useState, useEffect } from "react";
import { api, token } from "./ui";
export function Bridge({ login = false }: { login?: boolean }) {
  const [status, set] = useState<{ enabled: boolean; linked?: boolean }>();
  useEffect(() => {
    api(login ? "bridge" : "bridge/status")
      .then(set)
      .catch(() => {});
  }, []);
  if (!status?.enabled && !status?.linked) return null;
  return (
    <div className="row">
      {status.enabled && (
        <button
          type="button"
          onClick={() => {
            const state = crypto.randomUUID();
            sessionStorage.setItem(
              "consult.bridge",
              JSON.stringify({ state, login }),
            );
            location.assign("https://sampanote.ir/consult-link#state=" + state);
          }}
        >
          {login
            ? "ورود با حساب متصل سمپا نوت"
            : status.linked
              ? "به‌روزرسانی اتصال سمپا نوت"
              : "اتصال حساب سمپا نوت"}
        </button>
      )}
      {status.linked && (
        <button
          type="button"
          onClick={async () => {
            if (
              await askUser(
                "قطع اتصال سمپا نوت",
                "اتصال به حساب سمپا نوت و نشست‌های فعلی لغو می‌شن.",
                "قطع اتصال",
              )
            )
              try {
                await api("bridge/unlink", {});
                sessionStorage.removeItem(token);
                location.replace("/");
              } catch (e) {
                await inform(String(e));
              }
          }}
        >
          قطع اتصال
        </button>
      )}
    </div>
  );
}
export async function finish() {
  const proof = new URLSearchParams(location.hash.slice(1)).get("proof");
  if (!proof) return;
  history.replaceState(null, "", "/");
  const pending = sessionStorage.getItem("consult.bridge");
  sessionStorage.removeItem("consult.bridge");
  if (!pending) throw Error("درخواست اتصال پیدا نشد");
  const { state, login } = JSON.parse(pending);
  if (
    !login &&
    !(await askUser(
      "اتصال حساب",
      "اجازهٔ ورود با این حساب سمپا نوت رو می‌دی؟",
      "اتصال حساب",
    ))
  )
    return;
  const r = await api(login ? "bridge/login" : "bridge/link", { proof, state });
  if (r.token) sessionStorage.setItem(token, r.token);
}
