import { Brand } from "./ui";

const seal = "https://trustseal.enamad.ir/";
const code = "jPnd9ovlThYBfBO2PrDAn176w64iVfCD";
const query = "?id=9400097&Code=" + code;

export function PublicFooter({ showSeal = false }: { showSeal?: boolean }) {
  return (
    <footer className="sp-footer">
      <div className="sp-container">
        <div className="sp-foot-row">
          <div className="sp-foot-brand">
            <Brand />
            <a href="/download.html">دانلود برنامه</a>
            <a href="https://sampanote.ir">سمپا نوت</a>
          </div>
          <nav aria-label="مشاوره">
            <strong>مشاوره</strong>
            <a href="/features.html#how">مراحل شروع</a>
            <a href="/plans.html">مقایسهٔ طرح‌ها</a>
            <a href="/consulting.html">راهنمای مشاوره</a>
          </nav>
          <nav aria-label="پشتیبانی و قوانین">
            <strong>پشتیبانی و قوانین</strong>
            <a href="/about.html">درباره و پشتیبانی</a>
            <a href="/terms.html">شرایط و انصراف</a>
            <a href="/privacy.html">حریم خصوصی</a>
          </nav>
          <a
            className="sp-enamad"
            href={seal + query}
            referrerPolicy="origin"
            target="_blank"
            rel="noopener"
          >
            {showSeal && (
              <img
                loading="lazy"
                referrerPolicy="origin"
                src={seal + "logo.aspx" + query}
                alt="نماد اعتماد الکترونیکی سمپا مشاوره"
                onError={(event) => { event.currentTarget.hidden = true; }}
                {...{ code }}
              />
            )}
            <span>استعلام نشان اعتماد</span>
          </a>
        </div>
        <div className="sp-foot-note">
          <small>
            ©{" "}
            {new Date().toLocaleString("fa-IR", {
              year: "numeric",
              timeZone: "Asia/Tehran",
            })}{" "}
            سمپا مشاوره
          </small>
          <div className="sp-foot-social" role="group" aria-label="شبکه‌های اجتماعی">
            <small>ارتباط با ما</small>
            <a href="https://www.instagram.com/sampastudy/" target="_blank" rel="noopener noreferrer" aria-label="اینستاگرام" title="اینستاگرام">
              <svg width="24" height="24" fill="currentColor" aria-hidden="true"><use href="/social.svg#instagram" /></svg>
            </a>
            <a href="https://t.me/sampastudy" target="_blank" rel="noopener noreferrer" aria-label="تلگرام" title="تلگرام">
              <svg width="24" height="24" fill="currentColor" aria-hidden="true"><use href="/social.svg#telegram" /></svg>
            </a>
            <a href="https://ble.ir/sampastudy" target="_blank" rel="noopener noreferrer" aria-label="بله" title="بله">
              <svg width="24" height="24" fill="currentColor" aria-hidden="true"><use href="/social.svg#bale" /></svg>
            </a>
          </div>
          <a href="#page-top">بازگشت به بالا</a>
        </div>
      </div>
    </footer>
  );
}
