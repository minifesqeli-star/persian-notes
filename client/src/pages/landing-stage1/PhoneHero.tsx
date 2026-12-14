import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeftIcon, CheckCircleIcon, DocumentTextIcon, LightbulbIcon, MicrophoneIcon, StarsIcon } from '@/components/icons/landing';

/** Compare the same lesson before and after structuring it, without a
 * microphone permission prompt or a request to the AI service. */
function LessonSample() {
  const [note, setNote] = useState(true);
  return (
    <div className="pn-lesson">
      <div className="pn-lesson-caption">
        <span>نمونهٔ درس زیست‌شناسی</span>
        <img src="/brand/noti/noti-hero-mobile.webp" alt="" width="435" height="291" fetchPriority="high" />
      </div>
      <div className="pn-lesson-paper">
        <div className="pn-lesson-switch" role="group" aria-label="مقایسهٔ متن کلاس و جزوه">
          <button type="button" aria-pressed={!note} onClick={() => setNote(false)}>
            <MicrophoneIcon size={18} aria-hidden="true" />متن کلاس
          </button>
          <button type="button" aria-pressed={note} onClick={() => setNote(true)}>
            <DocumentTextIcon size={18} aria-hidden="true" />جزوهٔ منظم
          </button>
        </div>
        <div className="pn-lesson-content" aria-live="polite" aria-atomic="true">
          <div aria-hidden={!note}>
            <h2>چرخهٔ قلب</h2>
            <p>ابتدا دهلیزها و سپس بطن‌ها منقبض می‌شوند. مرحلهٔ بعد، <mark>استراحت عمومی</mark> قلب است.</p>
            <div className="pn-lesson-tip">
              <LightbulbIcon size={19} aria-hidden="true" />
              <span>با ۷۵ ضربان در دقیقه، زمان هر چرخه <strong>۰٫۸ ثانیه</strong> است.</span>
            </div>
          </div>
          <div aria-hidden={note}>
            <h2>صحبت‌های معلم</h2>
            <p>«بچه‌ها، اول دهلیزها منقبض می‌شن، بعد بطن‌ها. بعدش چی؟ استراحت عمومی قلب. حالا اگه قلب تو یه دقیقه ۷۵ بار بزنه، هر چرخه می‌شه ۶۰ تقسیم بر ۷۵، یعنی هشت‌دهم ثانیه.»</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function PhoneHero() {
  return (
    <section className="pn-hero pn-phone-hero" aria-labelledby="pn-mobile-title">
      <div className="pn-hero-grid" aria-hidden="true" />
      <div className="pn-intro">
        <span className="pn-intro-kicker"><StarsIcon size={17} aria-hidden="true" />جزوه‌نویسی فارسی با هوش مصنوعی</span>
        <h1 id="pn-mobile-title">صدای کلاس رو<br /><span>به جزوه تبدیل کن</span></h1>
        <p>صدا یا یادداشت‌هات رو به سمپا نوت بده، جزوه‌ات رو با هم‌کلاسی‌هات ویرایش کن و خروجی PDF بگیر.</p>
        <div className="pn-intro-links">
          <Link to="/signup">شروع رایگان <ArrowLeftIcon size={19} aria-hidden="true" /></Link>
          <a href="#workspace">دیدن ویرایشگر</a>
        </div>
        <div className="pn-intro-trust">
          <span><CheckCircleIcon size={16} aria-hidden="true" />بدون نصب</span>
          <span><CheckCircleIcon size={16} aria-hidden="true" />بدون کارت بانکی</span>
        </div>
        <LessonSample />
      </div>
    </section>
  );
}
