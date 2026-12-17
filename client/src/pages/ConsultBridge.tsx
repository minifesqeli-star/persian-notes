import { useState } from "react";
import { api } from "@/api/client";
import { useApp } from "@/store/AppProvider";
export default function ConsultBridge() {
  const { user, authReady } = useApp();
  const [share, set] = useState(false),
    [error, fail] = useState("");
  const state = new URLSearchParams(location.hash.slice(1)).get("state");
  if (!authReady) return null;
  return (
    <main className="mx-auto max-w-lg p-8 text-right" dir="rtl">
      <h1 className="mb-6 text-2xl font-bold">ورود به سمپا مشاوره</h1>
      {!user ? (
        <>
          <p>ابتدا وارد سمپا نوت شو و دوباره از پنل مشاوره اتصال را شروع کن.</p>
          <a href="/login">ورود به سمپا نوت</a>
        </>
      ) : (
        <>
          <p>
            {user.name}، فقط اگر خودت درخواست داده‌ای ادامه بده. شناسه حساب و
            اعتبار طرح ترکیبی به سمپا مشاوره منتقل می‌شود. حساب متصل می‌تواند
            برای ورود به پنل مشاوره استفاده شود.
          </p>
          <label className="my-6 block">
            <input
              type="checkbox"
              checked={share}
              onChange={(e) => set(e.target.checked)}
            />{" "}
            نمایش تعداد جزوه‌های به‌روزشده در هفت روز اخیر به مشاور فعلی، بدون
            عنوان و متن
          </label>
          <button
            className="rounded-xl bg-purple-700 px-5 py-3 text-white"
            onClick={async () => {
              try {
                const { proof } = await api<{ proof: string }>(
                  "/consult-proof",
                  { method: "POST", body: { state, share } },
                );
                location.replace(
                  "https://my.sampanote.ir/#proof=" + encodeURIComponent(proof),
                );
              } catch (e) {
                fail(String(e));
              }
            }}
          >
            تأیید و بازگشت
          </button>
          <p role="alert">{error}</p>
        </>
      )}
    </main>
  );
}
