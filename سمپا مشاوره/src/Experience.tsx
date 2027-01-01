import {usePreferences,setAccessibility} from "./preferences";
import { Component, ReactNode, useEffect, useRef, useState } from "react";
import {
  AltArrowDownIcon,
  AltArrowRightIcon,
  AltArrowLeftIcon,
  SettingsIcon,
  PenNewSquareIcon,
  Book2Icon,
  ClockCircleIcon,
  LogoutIcon,
  QuestionCircleIcon,
  ShieldCheckIcon,
  UserRoundedIcon,
  StarsIcon,
  ArrowUpIcon,
  RefreshIcon,
} from "@solar-icons/react/bold-duotone";
import { useDisclosure } from "./Navigation";
import { watchPhoneKeyboard } from "./phoneViewport";
import { api, Field, Form } from "./ui";
import { ticketReference } from "./ticketStatus";
import type {AvatarInfo} from "../avatarKit";
import {ClayAvatar} from "./ClayAvatar";

export function useTitle(title: string) {
  useEffect(() => {
    const old = document.title;
    document.title = title + " | سمپا مشاوره";
    return () => {
      document.title = old;
    };
  }, [title]);
}
export function Feedback({
  title,
  body,
  action = "تلاش دوباره",
  onClick,
}: {
  title: string;
  body?: string;
  action?: string;
  onClick?: () => void;
}) {
  return (
    <section
      className="feedback panel"
      role={onClick && action === "تلاش دوباره" ? "alert" : "status"}
    >
      <span className="symbol">
        {onClick ? <RefreshIcon /> : <Book2Icon />}
      </span>
      <div>
        <h3>{title}</h3>
        {body && <p>{body}</p>}
      </div>
      {onClick && <button onClick={onClick}>{action}</button>}
    </section>
  );
}
export class Recovery extends Component<
  { children: ReactNode },
  { error: boolean }
> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  render() {
    return this.state.error ? (
      <main className="wrap">
        <Feedback
          title="نمایش صفحه ممکن نشد"
          body="پیش از بارگذاری دوباره، اتصال اینترنت را بررسی کن."
          action="بارگذاری دوباره"
          onClick={() => location.reload()}
        />
      </main>
    ) : (
      this.props.children
    );
  }
}
export function Utilities() {
  useEffect(watchPhoneKeyboard, []);
  const [online, set] = useState(navigator.onLine),
    [top, show] = useState(false);
  useEffect(() => {
    const sync = () => set(navigator.onLine);
    const scroll = () =>
      show(scrollY > 850 && !!document.querySelector(".landing"));
    window.addEventListener("offline", sync);
    window.addEventListener("online", sync);
    window.addEventListener("scroll", scroll, { passive: true });
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
      window.removeEventListener("scroll", scroll);
    };
  }, []);
  return (
    <>
      <a
        className="skip"
        href="#content"
        onClick={(e) => {
          e.preventDefault();
          (document.getElementById("settings-content") ?? document.getElementById("content"))?.focus();
        }}
      >
        رفتن به محتوای اصلی
      </a>
      {!online && (
        <div className="offline" role="alert">
          اتصال قطع شده. تا تأیید ذخیره، صفحه را نبند.
        </div>
      )}
      {top && (
        <button
          className="toTop"
          aria-label="بازگشت به بالای صفحه"
          onClick={() => {
            window.scrollTo({ top: 0 });
            document
              .querySelector<HTMLElement>("header a")
              ?.focus({ preventScroll: true });
          }}
        >
          <ArrowUpIcon />
        </button>
      )}
    </>
  );
}
export const helpText: Record<string, string> = {
  دانش‌آموزان:
    "نام، پایه یا برچسب را جست‌وجو کن. با انتخاب نام، پرونده باز می‌شود. برای ارسال پیام به چند نفر از عملیات گروهی استفاده کن.",
  برنامه‌ساز:
    "در نمای اهداف روزانه روی تاریخ بزن و روز را از پنل سمت چپ انتخاب کن. پیش‌نویس خودکار ذخیره می‌شود و فقط پس از انتشار برای دانش‌آموز دیده می‌شود.",
  خانه: "در «مسیر روز» فعالیت‌های امروز را ثبت کن. برای ویرایش گزارش روزهای قبل به «پیگیری» برو. برنامهٔ کامل را از بخش «برنامه» دانلود کن.",
  برنامه:
    "اینجا وضعیت نگارش و فایل‌های برنامه را می‌بینی. برای پیگیری فعالیت‌های روزانه به خانه برو.",
  آزمون:
    "از بانک آزمون یک آزمون انتخاب کن یا پاسخ‌نامه و کلید را وارد کن تا درصد و موارد نیازمند مرور مشخص شود.",
  "پروندهٔ دانش‌آموز":
    "در «مسیر روز» پیشرفت امروز دانش‌آموز را ببین. برای بررسی فعالیت‌های روزهای دیگر، در «پیگیری» روی فعالیت موردنظر بزن.",
  گفت‌وگو:
    "برای پاسخ به یک پیام از دکمهٔ پاسخ استفاده کن. دریافت پیام‌های تازه به اینترنت نیاز دارد.",
  مدیریت:
    "درخواست‌های باز را از نمای کلی بررسی کن. برای تخصیص، دانش‌آموز را انتخاب کن و ظرفیت مشاور را بررسی کن.",
  پرونده:
    "هدف و ساعت‌های آزاد را مشخص کن. از همین‌جا می‌توانی پرونده‌ات را به‌روز کنی یا درخواستت را برای مدیر بفرستی.",
  "امور مالی":
    "روی هر پرداخت موفق، امکان دریافت صورتحساب وجود دارد. اگر پرداختی تأیید نشد، قبل از پرداخت مجدد سابقه را بررسی کن.",
};
export function Account({
  name,
  role,
  page,
  logout,
  switchPanel,
  publicName,
  avatar,onAvatarChange,customPhoto,openSettings,openUpdates,
}: {
  name: string;
  role: string;
  page: string;
  publicName?: string;
  avatar?:AvatarInfo;
  onAvatarChange?:(avatar:AvatarInfo)=>void;
  customPhoto?:string;
  logout: () => void;
  switchPanel?: () => void;
  openSettings?:()=>void;
  openUpdates?:()=>void;
}) {
  const displayName = publicName?.trim() || name;
  const accountName = name.trim() !== displayName.trim() ? name : undefined;
  const [view, set] = useState("");
  const [avatarSaving,setAvatarSaving]=useState(false),[avatarError,setAvatarError]=useState("");
  const picture=customPhoto||avatar?.path;
  const [dataRequestNotice, setDataRequestNotice] = useState("");
  const menu = useDisclosure(!!view, () => set(""));
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if(view) heading.current?.focus({preventScroll:true}); },[view]);
  const {readable:large,contrast}=usePreferences();
  return (
    <>
      <button
        className="account"
        title="حساب و تنظیمات"
        {...(openSettings?{}:menu.button)}
        onClick={() => {if(openSettings){set("");openSettings();}else set(view ? "" : "حساب و تنظیمات");}}
      >
        <span aria-hidden="true" className="avatar">
          <ClayAvatar path={picture} name={displayName} fallback={<UserRoundedIcon/>}/>
        </span>
        <span className="identity">
          {displayName}
          <small>{role}</small>
        </span>
        <span className="sr-only">حساب و تنظیمات</span>
        <AltArrowDownIcon />
      </button>
      {view && (
        <div
          {...menu.panel}
          role="region"
          aria-label={view}
          className="panel stack deskMenu accountMenu"
        >
          <header className="accountHeading">
            {view !== "حساب و تنظیمات" && <button type="button" className="accountBack" aria-label="بازگشت به تنظیمات" onClick={()=>set("حساب و تنظیمات")}><AltArrowRightIcon aria-hidden="true"/></button>}
            <h3 ref={heading} tabIndex={-1}>{view}</h3>
          </header>
          {view === "خروج از حساب" ? (
            <>
              <p className="accountNotice">
                پیش از خروج مطمئن شو تغییراتت ذخیره شده. برای دسترسی دوباره به
                پنل باید وارد حسابت بشی.
              </p>
              <div className="pair accountExitActions">
                <button onClick={() => set("حساب و تنظیمات")}>انصراف</button>
                <button className="primary" onClick={logout}>
                  خروج
                </button>
              </div>
            </>
          ) : view === "درخواست اطلاعات من" ? (
            <section className="stack" aria-label="درخواست اصلاح یا حذف اطلاعات">
              <p>درخواست به مدیریت ثبت می‌شود، اما ثبت درخواست به معنی اصلاح یا حذف فوری اطلاعات نیست. رسیدگی طبق سیاست مصوب انجام می‌شود.</p>
              <Form label="ثبت درخواست بررسی" save={async (v, form) => {
                const result = await api("service/request", { kind:v.kind, reason:v.reason });
                const reference = ticketReference(result?.reference);
                setDataRequestNotice(reference ? "درخواست ثبت شد. شماره پیگیری: " + reference : "درخواست ثبت شد.");
                form.reset();
              }}>
                <label>نوع درخواست<select name="kind"><option>اصلاح اطلاعات حساب</option><option>حذف اطلاعات</option></select></label>
                <Field name="reason" label="توضیح کوتاه درخواست؛ رمز یا مدارک حساس نفرست" type="area" />
              </Form>
              {dataRequestNotice && <p role="status">{dataRequestNotice}</p>}
              <a href="/about.html#direct-support" target="_blank" rel="noopener">پیگیری مستقل از پشتیبانی</a>
            </section>
          ) : (
            <>
              <div className="accountInfo">
                <span className="avatar" aria-hidden="true"><ClayAvatar path={picture} name="" fallback={<UserRoundedIcon/>}/></span>
                <div className="accountIdentity">
                  <strong title={displayName}><bdi>{displayName}</bdi></strong>
                  {accountName && <small className="accountSecondary" title={accountName}><bdi>{accountName}</bdi></small>}
                  <span className="accountRole">{role}</span>
                </div>
              </div>
              {openUpdates&&<button className="accountAction" onClick={()=>{set("");openUpdates()}}><SettingsIcon aria-hidden="true"/><span>به‌روزرسانی</span><AltArrowLeftIcon aria-hidden="true"/></button>}
              {switchPanel && <button className="accountAction" onClick={()=>{set("");switchPanel();}}><UserRoundedIcon aria-hidden="true"/><span>پنل شخصی</span><AltArrowLeftIcon aria-hidden="true"/></button>}
              {avatar?.enabled&&!customPhoto&&onAvatarChange&&<>
                <label className="accountAvatarPreference" title="اختیاری؛ تصویر پیش‌فرض در پنل و گفت‌وگو نمایش داده می‌شود.">
                  <span>ظاهر آواتار</span>
                  <select aria-label="ظاهر آواتار" value={avatar.preference} disabled={avatarSaving} onChange={async event=>{
                    if(avatarSaving)return;
                    setAvatarSaving(true);setAvatarError("");
                    try {onAvatarChange(await api("account-avatar",{preference:event.target.value}));}
                    catch(error){setAvatarError(error instanceof Error?error.message:"ذخیره نشد.");}
                    finally{setAvatarSaving(false);}
                  }}>
                    <option value="none">بدون انتخاب</option>
                    <option value="girl">دخترانه</option>
                    <option value="boy">پسرانه</option>
                  </select>
                </label>
                {avatarError&&<small role="alert">{avatarError}</small>}
              </>}
              <section className="accountGroup" aria-label="دسترسی‌پذیری">
                <h4><SettingsIcon aria-hidden="true"/> دسترسی‌پذیری</h4>
                <label className="aSwitch"><span>نوشته‌های درشت‌تر</span><input type="checkbox" checked={large} onChange={()=>setAccessibility("readable",!large)}/></label>
                <label className="aSwitch"><span>کنتراست بیشتر</span><input type="checkbox" checked={contrast} onChange={()=>setAccessibility("contrast",!contrast)}/></label>
              </section>
              <section className="accountGroup" aria-label="حریم خصوصی و راهنما">
                <h4><ShieldCheckIcon aria-hidden="true"/> حریم خصوصی و راهنما</h4>
                <details className="helpBox"><summary className="accountAction"><QuestionCircleIcon aria-hidden="true"/><span>راهنمای {page}</span><AltArrowDownIcon aria-hidden="true"/></summary><p>{helpText[page] || "از منوی پنل بخش مورد نظر را انتخاب کن."}</p></details>
                <a className="accountAction legal" target="_blank" rel="noopener" href="/privacy.html"><ShieldCheckIcon aria-hidden="true"/><span>حریم خصوصی</span><AltArrowLeftIcon aria-hidden="true"/></a>
                <button className="accountAction" type="button" onClick={()=>{setDataRequestNotice("");set("درخواست اطلاعات من");}}><PenNewSquareIcon aria-hidden="true"/><span>درخواست اصلاح یا حذف اطلاعات من</span><AltArrowLeftIcon aria-hidden="true"/></button>
              </section>
              <button className="accountAction signOut" onClick={()=>set("خروج از حساب")}><LogoutIcon aria-hidden="true"/><span>خروج از حساب</span></button>
            </>
          )}
        </div>
      )}
    </>
  );
}
export function PageIntro({
  title,
  hint,
  icon: Icon = StarsIcon,
}: {
  title: string;
  hint: string;
  icon?: typeof ClockCircleIcon;
}) {
  return (
    <div className="pageIntro">
      <span className="symbol">
        <Icon />
      </span>
      <div>
        <h2>{title}</h2>
        <p>{hint}</p>
      </div>
    </div>
  );
}
