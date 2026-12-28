import {useEffect,useRef,useState,type ReactNode} from "react";
import {
 AltArrowLeftIcon,AltArrowRightIcon,UserRoundedIcon,WalletIcon,StarsIcon,
 PaletteIcon,BellIcon,ShieldCheckIcon,QuestionCircleIcon,LogoutIcon,
 SunIcon,MoonIcon,MonitorIcon,DocumentTextIcon,PenNewSquareIcon,
 TrashBinTrashIcon,UserCircleIcon,SmartphoneIcon,RefreshIcon,LockKeyholeIcon,
} from "@solar-icons/react/bold-duotone";
import type {AvatarInfo} from "../avatarKit";
import {type SettingsRoute} from "../settingsRoutes";
import {normalizeNoticePreferences,type NoticePreferences,type NoticePreferenceKey} from "../notificationPreferences";
import {ClayAvatar} from "./ClayAvatar";
import {api,Form,Field} from "./ui";
import {usePreferences,setThemePreference,setAccessibility,type ThemePreference} from "./preferences";
import {Push} from "./Chat";
import {askUser} from "./Prompt";
import {helpText} from "./Experience";
import {ticketReference} from "./ticketStatus";
import "./settingsCenter.css";
type Icon=typeof UserRoundedIcon;
type Props={page:SettingsRoute;go:(page:string)=>void;name:string;accountName:string;role:string;grade?:string;coach:boolean;selectedStudent?:string;allowed:readonly string[];avatar?:AvatarInfo;customPhoto?:string;onAvatarChange:(avatar:AvatarInfo)=>void;logout:()=>void;previousPage:string;uid:string;};
function Row({icon:Icon,label,value,go,danger=false,href,route}:{icon:Icon;label:string;value?:string;go?:()=>void;danger?:boolean;href?:string;route?:string}){
 const content=<><span className="settingsCenterIcon"><Icon aria-hidden="true"/></span><strong>{label}</strong>{value&&<small className="settingsCenterValue">{value}</small>}<AltArrowLeftIcon aria-hidden="true" className="settingsCenterChevron"/></>;
 const cls="settingsCenterRow"+(danger?" settingsDanger":"");
 return href?<a className={cls} href={href} target="_blank" rel="noopener noreferrer">{content}</a>:<button className={cls} type="button" data-route={route} onClick={go}>{content}</button>;
}
function Group({title,children}:{title:string;children:ReactNode}){return <section className="settingsCenterGroup" aria-label={title}><h3>{title}</h3><div className="settingsCenterRows">{children}</div></section>}
function Switch({label,checked,change,disabled=false}:{label:string;checked:boolean;change:(v:boolean)=>void;disabled?:boolean}){
 return <label className="settingsCenterSwitch"><span>{label}</span><input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={e=>change(e.target.checked)}/><span className="settingsSwitchVisual" aria-hidden="true"/></label>;
}
function Appearance(){
 const {theme,readable,contrast}=usePreferences();
 const modes:[ThemePreference,string,Icon][]=[["light","روشن",SunIcon],["dark","تیره",MoonIcon],["system","سیستم",MonitorIcon]];
 return <><Group title="پوسته"><div className="settingsThemes" role="radiogroup" aria-label="انتخاب پوسته">{modes.map(([key,label,Icon])=><label className="settingsThemeChoice" key={key}><input type="radio" name="theme" value={key} checked={theme===key} onChange={()=>setThemePreference(key)}/><span className={"settingsThemePreview "+key}><i/><i/><i/></span><span><Icon aria-hidden="true"/>{label}</span></label>)}</div></Group>
 <Group title="دسترسی‌پذیری"><Switch label="نوشته‌های درشت‌تر" checked={readable} change={v=>setAccessibility("readable",v)}/><Switch label="کنتراست بیشتر" checked={contrast} change={v=>setAccessibility("contrast",v)}/><div className="settingsCenterValueRow"><span>کاهش حرکت</span><small>پیروی از دستگاه</small></div></Group></>;
}
const labels:[NoticePreferenceKey,string][]=[["messages","پیام‌ها"],["study","برنامه و گزارش‌ها"],["meetings","جلسه‌ها و یادآوری‌ها"],["exams","آزمون‌ها"],["renewals","اشتراک و تمدید"]];
function Notifications({uid}:{uid:string}){
 const [prefs,setPrefs]=useState<NoticePreferences>(),[busy,setBusy]=useState(false),[error,setError]=useState(""),[attempt,retry]=useState(0);
 const mounted=useRef(true);
 useEffect(()=>{mounted.current=true;const c=new AbortController();setPrefs(undefined);setError("");api("account-notifications",undefined,c.signal).then(v=>{if(!c.signal.aborted)setPrefs(normalizeNoticePreferences(v));}).catch(e=>{if(!c.signal.aborted)setError(e.message)});return()=>{mounted.current=false;c.abort();}},[uid,attempt]);
 async function save(key:NoticePreferenceKey,value:boolean){if(busy||!prefs)return;setBusy(true);setError("");try{const result=await api("account-notifications",{key,value});if(mounted.current)setPrefs(normalizeNoticePreferences(result));}catch(e){if(mounted.current)setError(e instanceof Error?e.message:"ذخیره نشد.");}finally{if(mounted.current)setBusy(false);}}
 return <><section className="settingsDevice"><SmartphoneIcon aria-hidden="true"/><div><h3>اعلان این دستگاه</h3><Push/></div></section>
 <Group title="دسته‌های اعلان دستگاه">{prefs?labels.map(([key,label])=><Switch key={key} label={label} checked={prefs[key]} disabled={busy} change={value=>void save(key,value)}/>):!error?<p role="status">در حال دریافت تنظیمات…</p>:null}</Group>
 {prefs&&<Group title="نمایش اعلان"><Switch label="نمایش متن پیام در اعلان" checked={prefs.preview} disabled={busy} change={value=>void save("preview",value)}/><small className="settingsPrivacyHint">در صورت فعال‌سازی، متن پیام مستقیم در اعلان همه دستگاه‌ها دیده می‌شود.</small></Group>}
 {busy&&<small role="status">در حال ذخیره…</small>}{error&&<div className="settingsError" role="alert"><span>{error}</span><button type="button" onClick={()=>retry(x=>x+1)}><RefreshIcon aria-hidden="true"/> تلاش دوباره</button></div>}</>;
}
function Request({kind}:{kind:"اصلاح اطلاعات حساب"|"حذف اطلاعات"}){
 const [notice,setNotice]=useState("");
 const sent=useRef(false);
 return <section className="settingsRequest"><p>درخواست برای بررسی به مدیریت ارسال می‌شود؛ به معنی {kind==="حذف اطلاعات"?"حذف":"اصلاح"} فوری اطلاعات نیست.</p>
 {notice?<p role="status">{notice}</p>:<Form label="ثبت درخواست" save={async(v,form)=>{if(sent.current)return;const result=await api("service/request",{kind,reason:v.reason});sent.current=true;const ref=ticketReference(result?.reference);setNotice(ref?"درخواست ثبت شد. شماره پیگیری: "+ref:"درخواست ثبت شد.");form.reset();}}><Field name="reason" label="توضیح کوتاه؛ رمز یا مدارک حساس نفرست" type="area"/></Form>}
 <a href="/about.html#direct-support" target="_blank" rel="noopener noreferrer">پیگیری از پشتیبانی</a></section>;
}
export function SettingsCenter(p:Props){
 const {page,go,name,accountName,role,grade,coach,selectedStudent,allowed,avatar,customPhoto,onAvatarChange,logout,previousPage,uid}=p;
 const [avatarSaving,setAvatarSaving]=useState(false),[avatarError,failAvatar]=useState("");
 const idCard=<button type="button" className="settingsIdentity" onClick={()=>go("تنظیمات حساب")}><span className="settingsAvatar"><ClayAvatar path={customPhoto||avatar?.path} name={name} fallback={<UserRoundedIcon/>}/></span><span className="settingsIdentityText"><strong><bdi>{name}</bdi></strong><small>{role}{grade?" · "+grade:""}</small></span><AltArrowLeftIcon aria-hidden="true"/></button>;
 const goTo=(route:string)=>()=>go(route);
 const openLogout=async()=>{if(await askUser("از حساب خارج می‌شوی؟","پیش از خروج مطمئن شو تغییراتت ذخیره شده‌اند.","خروج"))logout();};
 const heading=page==="تنظیمات حساب"?"حساب کاربری":page==="تنظیمات ظاهر"?"ظاهر و دسترسی‌پذیری":page==="تنظیمات اعلان"?"اعلان‌ها":page==="تنظیمات حریم خصوصی"?"حریم خصوصی":page;
 return <section className="settingsCenter" aria-label="تنظیمات سراسری">
 {page==="بیشتر"?<>
 {idCard}
 <Group title={coach?"خدمات و ابزارها":"خدمات من"}>
 {coach?allowed.includes("آزمون")&&<Row icon={StarsIcon} label="آزمون دانش‌آموز" route="آزمون" value={selectedStudent} go={goTo("آزمون")}/>:allowed.includes("پرونده")&&<Row icon={UserRoundedIcon} label="پرونده تحصیلی" route="پرونده" go={goTo("پرونده")}/>}
 {allowed.includes("امور مالی")&&<Row icon={WalletIcon} label={coach?"امور مالی":"اشتراک و پرداخت"} route="امور مالی" go={goTo("امور مالی")}/>}
 </Group>
 <Group title="تنظیمات"><Row icon={PaletteIcon} label="ظاهر و دسترسی‌پذیری" go={goTo("تنظیمات ظاهر")}/><Row icon={BellIcon} label="اعلان‌ها" go={goTo("تنظیمات اعلان")}/><Row icon={ShieldCheckIcon} label="حریم خصوصی" go={goTo("تنظیمات حریم خصوصی")}/></Group>
 <Group title="پشتیبانی"><Row icon={QuestionCircleIcon} label="راهنما و پشتیبانی" go={goTo("راهنما و پشتیبانی")}/></Group>
 <div className="settingsExit"><Row icon={LogoutIcon} label="خروج از حساب" go={()=>void openLogout()} danger/></div>
 </>:<>
 <div className="settingsCenterHeading"><h2>{heading}</h2><button type="button" aria-label="بازگشت به تنظیمات" onClick={()=>go(page==="درخواست اصلاح اطلاعات"||page==="درخواست حذف اطلاعات"?"تنظیمات حریم خصوصی":"بیشتر")}><AltArrowRightIcon aria-hidden="true"/></button></div>
 {page==="تنظیمات حساب"&&<><div className="settingsIdentity settingsIdentityStatic"><span className="settingsAvatar"><ClayAvatar path={customPhoto||avatar?.path} name={name} fallback={<UserRoundedIcon/>}/></span><span className="settingsIdentityText"><strong><bdi>{name}</bdi></strong><small>{role}</small></span></div>
 <Group title="مشخصات حساب"><div className="settingsCenterValueRow"><span>نام حساب</span><bdi>{accountName}</bdi></div>{!coach&&allowed.includes("پرونده")&&<Row icon={UserRoundedIcon} label="پرونده تحصیلی" route="پرونده" go={goTo("پرونده")}/>}
 {avatar?.enabled&&!customPhoto&&<label className="settingsCenterChoice"><span>ظاهر آواتار</span><select aria-label="ظاهر آواتار" value={avatar.preference} disabled={avatarSaving} onChange={async e=>{if(avatarSaving)return;setAvatarSaving(true);failAvatar("");try{onAvatarChange(await api("account-avatar",{preference:e.target.value}));}catch(error){failAvatar(error instanceof Error?error.message:"ذخیره نشد.");}finally{setAvatarSaving(false);}}}><option value="none">بدون انتخاب</option><option value="girl">دخترانه</option><option value="boy">پسرانه</option></select></label>}
 {avatarError&&<small role="alert">{avatarError}</small>}</Group>
 <Group title="دسترسی به حساب"><Row icon={LockKeyholeIcon} label="بازیابی رمز عبور" href="/#/login"/><Row icon={ShieldCheckIcon} label="حریم خصوصی" go={goTo("تنظیمات حریم خصوصی")}/></Group></>}
 {page==="تنظیمات ظاهر"&&<Appearance/>}
 {page==="تنظیمات اعلان"&&<Notifications uid={uid}/>}
 {page==="تنظیمات حریم خصوصی"&&<><Group title="اطلاعات و حریم خصوصی"><Row icon={ShieldCheckIcon} label="سیاست حریم خصوصی" href="/privacy.html"/><Row icon={PenNewSquareIcon} label="درخواست اصلاح اطلاعات" go={goTo("درخواست اصلاح اطلاعات")}/><Row icon={TrashBinTrashIcon} label="درخواست حذف اطلاعات" go={goTo("درخواست حذف اطلاعات")}/></Group><Group title="شرایط خدمات"><Row icon={DocumentTextIcon} label="شرایط استفاده و انصراف" href="/terms.html"/></Group></>}
 {page==="درخواست اصلاح اطلاعات"&&<Request key={page} kind="اصلاح اطلاعات حساب"/>}
 {page==="درخواست حذف اطلاعات"&&<Request key={page} kind="حذف اطلاعات"/>}
 {page==="راهنما و پشتیبانی"&&<Group title="راهنما"><details className="settingsHelp"><summary><QuestionCircleIcon aria-hidden="true"/> راهنمای {previousPage}<AltArrowLeftIcon aria-hidden="true"/></summary><p>{helpText[previousPage]||"از منوی پنل بخش مورد نظر را انتخاب کن."}</p></details><Row icon={UserCircleIcon} label="تماس با پشتیبانی" href="/about.html#direct-support"/><Row icon={DocumentTextIcon} label="شرایط استفاده و انصراف" href="/terms.html"/></Group>}
 </>}</section>;
}
