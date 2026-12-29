import { LinkArrow } from "./LinkArrow";
import { Book2Icon } from "@solar-icons/react/bold-duotone";

export function StudyHero() {
  return (
    <section className="sp-intro" aria-labelledby="study-title">
      <div className="sp-intro-layout sp-container">
        <div className="sp-intro-copy">
          <span className="sp-intro-audience">
            <Book2Icon aria-hidden="true" />
            برای دانش‌آموزان دهم تا دوازدهم
          </span>
          <h1 id="study-title">
            مشاوره و برنامه‌ریزی <span className="sp-hero-mark">کنکور</span>
          </h1>
          <p>
            با مشاور اختصاصی، برنامهٔ هفتگی متناسب با وقتت بگیر و با پیگیری
            روزانه و تحلیل آزمون پیشرفت کن.
          </p>
          <div className="sp-intro-actions">
            <a className="sp-btn sp-btn-primary" href="#plans">
              مشاهدهٔ طرح‌ها <LinkArrow direction="down" />
            </a>
            <a className="sp-home-link" href="#week-heading">
              سمپا چطور کار می‌کند؟ <LinkArrow />
            </a>
          </div>
        </div>
        <div className="sp-intro-art">
          <span className="sp-intro-accents" />
          <img
            src="/study-hero-titles-980.webp"
            srcSet="/study-hero-titles-560.webp 560w, /study-hero-titles-980.webp 980w, /study-hero-titles-1484.webp 1484w"
            sizes="(max-width: 760px) min(69vw, 310px), (max-width: 1140px) 39vw, 430px"
            width="980"
            height="700"
            {...{ fetchpriority: "high" }}
            alt="شخصیت سمپا در حال علامت زدن برنامه هفتگی کنار کتاب‌های درسی"
          />
        </div>
      </div>
    </section>
  );
}
