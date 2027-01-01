import {useAndroidUpdate,AndroidUpdatePrompt} from "./AndroidUpdate";
import "./mobilePageBack.css";
import {StudentLayoutProvider,useStudentLayout} from "./StudentAdaptive";
import "./studentAdaptive.css";
import {DesktopJump} from "./DesktopJump";
import "./desktopShell.css";

import {MobileBackProvider, MobileBackScope, MobileBackSlot, useMobilePageBack} from "./MobilePageBack";
import { panelPath } from "./appPath";
import {NativeAccountNotices} from "./NativeAccountNotices";
import {askUser} from "./Prompt";
import {SettingsCenter} from "./SettingsCenter";
import {isSettingsRoute} from "../settingsRoutes";
import {useDesktopStudentWindow,usePhoneLayout} from "./preferences";
import "./accountSettings.css";
import {createLatestRequestGate} from "../latestRequestGate";
import {PanelReadCache,readPanelIdentity,takePanelStartup} from "../panelReadCache";
import type {AvatarInfo} from "../avatarKit";
import {ClayAvatar} from "./ClayAvatar";
import type { Picker } from "./PhonePlanner";
import { QuickReport } from "./MobileReport";
import { MobileHistory } from "./MobileHomeDetails";
import { ReportDesk } from "./ReportDesk";
import { studentHomeState } from "../studentHomeState";
import { studentDisplay } from "../studentDisplay";
import { resolveDeskDestination, normalizeAdminSection, selectDeskCase } from "../deskRoute";
import { serviceDeliveryEvidence } from "../serviceDeliveryEvidence";
import { Exports,PlanFormatPicker,usePlanCompactLayout } from "./Exports";
import {analyticsMetricRows} from "./reportAnalytics";
import { reportFor } from "../revisions";
import { PlannerDrawer } from "./PlannerDrawer";

import { Account, PageIntro, Feedback, useTitle } from "./Experience";
import {
  HomeSmileIcon,
  PaperclipIcon,
  PinIcon,
  LockKeyholeIcon,
  MagnifierIcon,
  CloseIcon,
  WalletIcon,
  UserRoundedIcon,
  ClipboardCheckIcon,
  CalendarDateIcon,
  FireIcon,
  ChartSquareIcon,
  CheckCircleIcon,
  BookBookmarkIcon,
  SendSquareIcon,
  AltArrowDownIcon,
  AltArrowLeftIcon,
  CheckIcon,
  CheckReadIcon,
  ChatSquareReplayIcon,
  AltArrowRightIcon,
  FileTextIcon,HistoryIcon,QuestionCircleIcon,MenuDotsIcon,TuningIcon,
} from "@solar-icons/react/bold-duotone";
import { metrics } from "./Progress";
import { normalize } from "./adminData";
import { Countdown } from "./Countdown";
import { Profile, StudyDetails, dailyLabel } from "./Profile";
import {StudentIntake} from "./StudentIntake";
import { useCaseLive, useSeen, Attachment, attachmentLabel, Media } from "./Chat";
import { useChatScroll } from "./useChatScroll";
import { DailyTrack } from "./DailyTrack";
import { ReportFields, useClock } from "./Focus";
import { reportCountsText } from "./studentReportCounts";
import "./studentApprovedUx.css";
import { saveReportAndRefresh } from "./reportSaveState";
import { Roster } from "./Roster";
import "./workspace.css";
import { PdfButton } from "./PdfButton";
import { StudentPlan } from "./StudentPlan";
import "./coach.css";
import "./coachFlow.css";
import "./planDelivery.css";
import { MobileNav } from "./MobileNav";
import { Alerts, usePulse } from "./Insights";
import { Exams } from "./Exams";
import { Finance } from "./Finance";
import {PurchaseFirstFinance} from "./PurchaseFirstFinance";
import {EligibleCoachChoice,AssignedCompletion} from "./PurchaseJourney";
import {readPurchaseMode} from "./purchaseFirstState";
import "./purchaseFirst.css";
import { lazy, Suspense, useEffect, useState, useRef, useMemo, Fragment } from "react";
import {
  CalendarIcon,
  ChatSquareIcon,
  Book2Icon,
  UsersGroupRoundedIcon,
  StarsIcon,
  ShieldCheckIcon,
  ClockCircleIcon,
} from "@solar-icons/react/bold-duotone";
import { api, token, fa, Brand, Theme, Form, Field, Preloader } from "./ui";
import { Student, Context, Coach, RecordData, Version } from "./types";
import { tasksFor, times, when } from "../plan";
import "./panels.css";
import "./conversationWorkspace.css";
import "./studentMobileConversation.css";
import { conversationFeed, reportId, type Room, type MessageFilter } from "./conversationFeed";
import type {ExamPlanHandoff} from "../examPlanHandoff";
import ChatSessions from "./ChatSessions";
const Admin=lazy(()=>import("./Admin").then(m=>({default:m.Admin})));
const loadPlanner=()=>import("./Planner");
const Planner=lazy(()=>loadPlanner().then(m=>({default:m.Planner})));
const CoachCaseMobile=lazy(()=>import("./CoachCaseMobile"));
const CoachFinance = lazy(() =>
  import("./FinanceHub").then(({ CoachFinance }) => ({
    default: CoachFinance,
  })),
);
type Identity = { id: string; name: string; role: string };
type Overview = { economy?: boolean; coach: Coach | null; cases: Student[]; purchaseV2?:unknown; serviceEndsAt?:number|null; avatar?:AvatarInfo };
const setupPending=(mode:ReturnType<typeof readPurchaseMode>)=>mode?.view?.state==="profile-pending"||mode?.view?.state==="advisor-pending";
const expiredService=(endsAt:number|null|undefined,now:number)=>!(typeof endsAt==="number"&&endsAt>now);
const stamp = (time: string) =>
  new Date(time).toLocaleString("fa-IR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Asia/Tehran",
  });
const timeOnly = (time: string) =>
  new Date(time).toLocaleTimeString("fa-IR", {
    timeStyle: "short",
    timeZone: "Asia/Tehran",
  });
export default function Desk() {return <DeskContent/>}
function DeskContent() {
  const [user, login] = useState<Identity>(),
    [info, desk] = useState<Overview>(),
    [sid, select] = useState(""),
    [requestedPage, go] = useState("خانه"),
    [clock,setClock]=useState(Date.now),
    [legacySetup,setLegacySetup]=useState(false),
    [homeVisit, revisitHome] = useState(0),
    [fromRoster,setFromRoster]=useState(false),
    [error, fail] = useState(""),
    [notice, notify] = useState(""),
    [revision, refresh] = useState(0);
  const [completion,setCompletion]=useState<{orderId:string;name:string}>();
  const update=useAndroidUpdate(!!user&&!!info);
  const currentSession=sessionStorage.getItem(token);
  const readScope=JSON.stringify([user?.id,user?.role,info?.coach?.uid,sid,revision]);
  const caseReads=useMemo(()=>new PanelReadCache(()=>!!currentSession&&sessionStorage.getItem(token)===currentSession),[currentSession,readScope]);
  useEffect(()=>()=>caseReads.invalidate(),[caseReads]);
  const overviewRequests=useRef(createLatestRequestGate());
  useEffect(()=>()=>overviewRequests.current.invalidate(),[]);

  const completionRef=useRef(completion);completionRef.current=completion;
  const modeForGate=readPurchaseMode(info?.purchaseV2);
  const paidSetup=setupPending(modeForGate);
  const focusedIntake=paidSetup&&!!modeForGate?.view?.grade;
  const student=!!user&&!!info&&!info.coach&&user.role!=="admin";
  const lockedStudent=student&&!paidSetup&&expiredService(info?.serviceEndsAt,clock);
  const allowSupport=requestedPage==="پشتیبانی"&&user?.role!=="admin";
  const allowUpdate=requestedPage==="به‌روزرسانی"&&user?.role==="admin";
  const page=allowUpdate?"به‌روزرسانی":allowSupport?"پشتیبانی":lockedStudent?"امور مالی":paidSetup&&requestedPage!=="امور مالی"?"پرونده":requestedPage;
  const currentPage=useRef(page);currentPage.current=page;
  const profileExit=useRef<(()=>Promise<boolean>)|undefined>(),profileNavPending=useRef(false);
  const phone=usePhoneLayout(),compactStudentWindow=usePhoneLayout(767);
  const wideStudent=student&&!compactStudentWindow;
  const desktopWindow=useDesktopStudentWindow();
  const desktopWanted=wideStudent&&desktopWindow;
  const [desktopReady,setDesktopReady]=useState(false);
  useEffect(()=>{if(!desktopWanted||desktopReady)return;let active=true;import("./studentDesktop.css").then(()=>{if(active)setDesktopReady(true)}).catch(()=>{});return()=>{active=false}},[desktopWanted,desktopReady]);
  const desktopStudent=desktopWanted&&desktopReady;
  const settingsOpen=isSettingsRoute(page);
  const underlyingPage=useRef("خانه");
  if(!settingsOpen)underlyingPage.current=page;
  const workspacePage=settingsOpen?(lockedStudent?"امور مالی":paidSetup?"پرونده":underlyingPage.current):page;
  useEffect(()=>{if(workspacePage!=="پرونده")setCompletion(undefined);},[workspacePage]);
  // Expiry is enforced even on an already-open panel; focus/visibility and a
  // periodic server read also pick up confirmed payments, refunds and renewals.
  useEffect(()=>{
    if(!student)return;
    const sync=()=>{setClock(Date.now());if(!document.hidden)api("student-access").then(a=>a.endsAt!==info?.serviceEndsAt?load():undefined).catch(()=>{});};
    const timer=window.setInterval(sync,15000);
    const delay=(info?.serviceEndsAt??0)-Date.now();
    const expiry=delay>0?setTimeout(sync,Math.min(2147483647,delay+1)):undefined;
    window.addEventListener("focus",sync);document.addEventListener("visibilitychange",sync);
    return()=>{clearInterval(timer);clearTimeout(expiry);window.removeEventListener("focus",sync);document.removeEventListener("visibilitychange",sync);};
  },[student,info?.serviceEndsAt]);
  // Older history entries and report notifications open the reports tab of Home.
  function afterProfileExit(action:()=>void,cancel?:()=>void){
    const guard=profileExit.current;
    if(page!=="پرونده"||!guard){action();return;}
    if(profileNavPending.current)return;
    profileNavPending.current=true;
    void guard().then(ok=>{if(ok)action();else cancel?.();}).finally(()=>{profileNavPending.current=false;});
  }
  function navigate(destination: string) {
    const next=()=>{setFromRoster(false);if (destination === "خانه" && page === destination)revisitHome((n) => n + 1);go(destination);};
    if(destination!=="پرونده")afterProfileExit(next);else next();
  }
  const navPage = settingsOpen?"بیشتر":page === "گزارش‌ها" ? "خانه" : page;
  const displayName =
    page==="پشتیبانی"?"پشتیبانی":info?.coach && page === "برنامه"
      ? "برنامه‌ساز"
      : info?.coach && navPage === "خانه"
        ? "پروندهٔ دانش‌آموز"
        : navPage;
  useTitle(displayName);
  useEffect(() => {
    if (!info || !user) return;
    const state = { desk: user.id, page, sid };
    const previous = history.state;
    if (previous?.desk !== user.id || location.pathname + location.hash !== panelPath())
      history.replaceState(state, "", panelPath());
    else if (previous.page !== page || previous.sid !== sid)
      history.pushState(state, "", panelPath());
    const back = (e: PopStateEvent) => {
      if (e.state?.desk === user.id) {
        const destination=resolveDeskDestination({role:user.role,coach:!!info.coach,cases:info.cases,requested:e.state,subscriptionLocked:lockedStudent});
        const next=()=>{select(destination.sid);go(destination.page);};
        if(destination.page!=="پرونده")afterProfileExit(next,()=>history.pushState({desk:user.id,page,sid},"",panelPath()));else next();
      }
    };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, [user?.id, info, page, sid,lockedStudent]);
  useEffect(() => {
    if (!user) return;
    const id = requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: "instant" });
      document.getElementById(settingsOpen?"settings-content":"content")?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(id);
  }, [user?.id, page, sid, homeVisit]);
  const load = async () => {
    const pageAtStart=currentPage.current;
    const requestedToken=sessionStorage.getItem(token);
    const generation=overviewRequests.current.begin();
    const pair = await (takePanelStartup<{user:Identity},Overview>(requestedToken)??readPanelIdentity(
      ()=>api("auth/me"),()=>api("desk") as Promise<Overview>)).catch(error=>{
        if(requestedToken===sessionStorage.getItem(token)&&overviewRequests.current.isCurrent(generation))throw error;
        return undefined;
      });
    if(!pair)return;
    const [{user},overview]=pair;
    if(!requestedToken||sessionStorage.getItem(token)!==requestedToken||!overviewRequests.current.isCurrent(generation))return;
    login(user);
    for (const key of [
      "sampa.signupName",
      "sampa.signupPhone",
      "sampa.checkoutDraft",
    ])
      sessionStorage.removeItem(key);
    const query=new URLSearchParams(location.search);
    const requested=info ? {page,sid} : history.state?.desk===user.id ? history.state : undefined;
    const mode=readPurchaseMode(overview.purchaseV2);
    const destination=resolveDeskDestination({
      role:user.role,coach:!!overview.coach,cases:overview.cases,requested,
      subscriptionLocked:!overview.coach&&user.role!=="admin"&&!setupPending(mode)&&expiredService(overview.serviceEndsAt,Date.now()),
      paymentReturn:!info&&query.has("payment"),
      planRequest:!info&&query.has("plan"),
      offerSelected:!info&&!!sessionStorage.getItem("sampa.selectedOffer"),
    });
    if(!overview.coach&&user.role!=="admin"&&setupPending(mode)){
      if(!info&&(query.has("payment")||query.has("purchase-v2")||!requested&&sessionStorage.getItem("sampa.selectedOffer")))destination.page="امور مالی";
      else if(destination.page!=="امور مالی"&&destination.page!=="پشتیبانی")destination.page="پرونده";
    }
    if(currentPage.current==="پرونده"&&completionRef.current?.orderId===mode?.view?.orderId&&mode?.view?.state==="active")destination.page="پرونده";
    if(!info||currentPage.current===pageAtStart){select(destination.sid);go(destination.page);}
    if (!info) history.replaceState({desk:user.id,...destination,
      ...(destination.page==="مدیریت" ? {section:normalizeAdminSection(requested?.section)} : {}),
    },"", panelPath(query.has("payment") ? "?" + new URLSearchParams({payment:query.get("payment")||""}) : ""));
    setClock(Date.now());
    desk(overview);
    refresh((v) => v + 1);
    fail("");
  };
  useEffect(() => {
    load().catch((e) => fail(e.message));
  }, []);
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => notify(""), 3800);
      return () => clearTimeout(t);
    }
  }, [notice]);
  const pulseState = usePulse(lockedStudent||focusedIntake?undefined:user?.id, revision);
  const pulse = pulseState.rows;
  async function logout() {
    try {
      if ("serviceWorker" in navigator)
        try {
          const sub = await (
            await navigator.serviceWorker.getRegistration()
          )?.pushManager?.getSubscription();
          if (sub) {
            await api("live/push", { remove: true, endpoint: sub.endpoint });
            await sub.unsubscribe();
          }
        } catch {}
      await api("auth/logout", {});
    } finally {
      sessionStorage.removeItem(token);
      sessionStorage.removeItem("preferred");
      sessionStorage.removeItem("sampa.selectedOffer");
      sessionStorage.removeItem("sampa.grade");
      sessionStorage.removeItem("sampa.purchaseGrade");
      sessionStorage.removeItem("sampa.purchaseField");
      sessionStorage.removeItem("sampa.paymentDraft");
      location.href = "/";
    }
  }
  if (!user || !info)
    return error ? (
      <div className="wrap">
        <Feedback
          title="پنل بارگذاری نشد"
          body={error}
          onClick={() => load().catch((e) => fail(e.message))}
        />
        <button onClick={logout}>بازگشت به ورود</button>
      </div>
    ) : (
      <Preloader />
    );
  const coach = !!info.coach,
    s = selectDeskCase(info.cases,coach,sid);
  const updateAvatar=(avatar:AvatarInfo)=>desk(current=>current?{...current,avatar,cases:current.cases.map(record=>record.student===user.id?{...record,avatarPath:avatar.path}:record)}:current);
  const purchaseMode=student?modeForGate:undefined;
  const declaredV2=!coach&&user.role!=="admin"&&info.purchaseV2!==undefined;
  const v2= purchaseMode?.mode==="v2"?purchaseMode:undefined;
  const v2Invalid=declaredV2&&!purchaseMode;
  const v2ServiceActive=v2?.view?.state==="active"&&!!s?.coach&&!s.closed;
  const serviceNav=!lockedStudent&&((!v2&&!v2Invalid)||v2ServiceActive);
  if (user.role === "admin" && (page === "مدیریت"||page==="به‌روزرسانی"))
    return (
      <MobileBackProvider><div className="wrap desk adminDesk">
        <header>
          <MobileBackSlot><Brand /></MobileBackSlot>
          <div className="row">
            <Theme />
            <Account
              name={user.name}
              avatar={info.avatar} onAvatarChange={updateAvatar} customPhoto={info.coach?.publicProfile?.photoPath}
              role="مدیر مجموعه"
              page={page}
              logout={logout}
              openUpdates={update.installed.kind!=="web"?()=>navigate("به‌روزرسانی"):undefined}
              switchPanel={() =>
                go(
                  info.coach
                    ? "دانش‌آموزان"
                    : info.cases.length
                      ? "خانه"
                      : "پرونده",
                )
              }
            />
          </div>
        </header>
        <main id="content" tabIndex={-1} aria-label="مدیریت">
          {page==="به‌روزرسانی"?<SettingsCenter update={update} key={user.id} page="به‌روزرسانی" go={()=>go("مدیریت")} name={user.name} accountName={user.name} role="مدیر" coach={false} allowed={[]} onAvatarChange={updateAvatar} logout={logout} previousPage="مدیریت" uid={user.id}/>:<Suspense fallback={<Preloader/>}><Admin economy={!!info.economy} /></Suspense>}
        </main>
        <AndroidUpdatePrompt info={update} enabled={page==="مدیریت"}/>
      </div></MobileBackProvider>
    );
  const items = [
    ...(s&&serviceNav ? [["خانه", coach ? UserRoundedIcon : HomeSmileIcon]] : []),
    ...(s && s.coach && !s.closed&&serviceNav
      ? [
          ["برنامه", CalendarIcon],
          ["گفت‌وگو", ChatSquareIcon],
          ["آزمون", StarsIcon],
        ]
      : []),
    ...(!lockedStudent?[[coach ? "دانش‌آموزان" : "پرونده", UsersGroupRoundedIcon]]:[]),
    ["امور مالی", WalletIcon],
    ...(user.role === "admin" ? [["مدیریت", ShieldCheckIcon]] : []),
  ] as [string, typeof Book2Icon][];
  if (coach)
    items.unshift(
      ...items.splice(
        items.findIndex(([n]) => n === "دانش‌آموزان"),
        1,
      ),
    );
  const pick = (id: string) => {
    setFromRoster(true);
    select(id);
    go("خانه");
  };
  const desktopShell=(desktopStudent||coach&&desktopWindow)&&!lockedStudent&&!focusedIntake;
  const navLabel=(t:string)=>coach&&t==="خانه"?"پروندهٔ دانش‌آموز":coach&&t==="برنامه"?"برنامه‌ساز":t;
  const shortcuts=desktopShell?items.map(([t,Icon])=>({label:navLabel(t),Icon,open:()=>navigate(t)})):[];
  if(desktopShell&&user.role!=="admin"){
    if(desktopStudent&&s&&serviceNav)shortcuts.push({label:"گزارش‌ها",Icon:ChartSquareIcon,open:()=>navigate("گزارش‌ها")});
    shortcuts.push({label:"پشتیبانی",Icon:QuestionCircleIcon,open:()=>navigate("پشتیبانی")});
    if(desktopStudent)for(const label of ["بیشتر","تنظیمات حساب","تنظیمات ظاهر","تنظیمات اعلان","تنظیمات حریم خصوصی"])
      shortcuts.push({label,Icon:TuningIcon,open:()=>navigate(label)});
  }
  return (
    <StudentLayoutProvider student={student} wide={wideStudent} desktop={desktopStudent}><MobileBackProvider expanded={wideStudent}><div className={"wrap desk " + (coach ? "mentorDesk" : lockedStudent||focusedIntake ? "subscriptionLocked" : "")+(wideStudent?" studentAdaptive":"")+(desktopStudent?" studentDesktop":"")+(desktopShell?" desktopShell":"")} data-student-route={wideStudent?page:undefined}>
      <header>
        <MobileBackSlot><div className="row brandLine">
          <Brand />
          {page!=="پشتیبانی"&&<span>{displayName}</span>}
        </div></MobileBackSlot>
        {desktopShell&&<DesktopJump links={shortcuts} students={coach?info.cases:undefined} pick={pick}/>}
        <div className="row">
          {!lockedStudent&&!focusedIntake&&<Alerts
            key={user.id}
            rows={pulse}
            coach={coach}
            status={pulseState.status}
            retry={pulseState.retry}
            visit={(id, p) => {
              if(id){select(id);refresh(v=>v+1);}
              go(p);
            }}
          />}
          <Theme />
          <Account
            name={user.name}
            avatar={info.avatar} onAvatarChange={updateAvatar} customPhoto={info.coach?.publicProfile?.photoPath}
            publicName={info.coach?.name}
            role={
              coach ? "مشاور" : user.role === "admin" ? "مدیر" : "دانش‌آموز"
            }
            page={displayName}
            openUpdates={update.installed.kind!=="web"&&!phone?()=>navigate("به‌روزرسانی"):undefined}
            openSettings={(phone||wideStudent)&&!lockedStudent&&!focusedIntake?()=>navigate("تنظیمات حساب"):undefined}
            logout={logout}
          />
        </div>
      </header>
      {!lockedStudent&&!focusedIntake&&!wideStudent && <MobileNav items={items} page={navPage} go={navigate} />}
      <div className="body">
        {!lockedStudent&&!focusedIntake && <aside aria-label="منوی پنل" style={settingsOpen&&!wideStudent?{display:"none"}:undefined}>
          <small className="navLabel">{coach ? "پنل مشاور" : "پنل شخصی"}</small>
          {coach &&
            s &&
            page !== "دانش‌آموزان" &&
            page !== "برنامه" &&
            page !== "امور مالی" && (
              <label className="navStudent">
                <span className="navStudentAvatar" aria-hidden="true">
                  <ClayAvatar path={s.avatarPath} name={s.name} fallback={<UserRoundedIcon/>}/>
                </span>
                <span className="navStudentInfo" aria-hidden="true">
                  <strong>{s.name}</strong>
                  <small>{studentDisplay(s).grade} · <bdi>{studentDisplay(s).reference}</bdi></small>
                </span>
                <AltArrowDownIcon aria-hidden="true" />
                <select
                  title={studentDisplay(s).label}
                  aria-label="دانش‌آموز"
                  value={s.student}
                  onChange={(e) => pick(e.target.value)}
                >
                  {info.cases.map((st) => (
                    <option key={st.student} value={st.student}>
                      {studentDisplay(st).label}
                    </option>
                  ))}
                </select>
              </label>
            )}
          {items.map(([t, Icon]) => {
            const label=navLabel(t);
            return <button
              key={t}
              onClick={() => navigate(t)}
              className={navPage === t ? "active" : ""}
              aria-current={navPage === t ? "page" : undefined}
              aria-label={label}
              title={label}
            >
              <Icon aria-hidden="true" />
              <span className="deskNavText">{label}</span>
            </button>;
          })}
          {user.role!=="admin"&&<button type="button" aria-label="پشتیبانی" aria-current={wideStudent&&page==="پشتیبانی"?"page":undefined} onClick={()=>navigate("پشتیبانی")}><QuestionCircleIcon aria-hidden="true"/><span className="deskNavText">پشتیبانی</span></button>}
          {wideStudent&&<button type="button" aria-label="بیشتر" aria-current={settingsOpen&&page!=="پشتیبانی"?"page":undefined} onClick={()=>navigate("بیشتر")}><TuningIcon aria-hidden="true"/><span className="deskNavText">بیشتر</span></button>}
        </aside>}
        <main id="content" tabIndex={-1} aria-label={displayName} style={settingsOpen?{display:"none"}:undefined}>
          <MobileBackScope enabled={!settingsOpen}>
          <h1 className="sr-only">{displayName}</h1>
          {(lockedStudent||focusedIntake)&&<div className="lockedSupportEntry"><button type="button" onClick={()=>navigate("پشتیبانی")}><QuestionCircleIcon aria-hidden="true"/> پشتیبانی</button></div>}
          {focusedIntake&&page==="پرونده"&&<div className="intakeReceiptRow"><button type="button" className="intakeReceiptLink" onClick={()=>navigate("امور مالی")}><WalletIcon aria-hidden="true"/> رسید خرید</button></div>}
          {info.coach?.limited && (
            <small>سطح محدود • انتشار برنامه و عملیات گروهی غیرفعال است.</small>
          )}
          {error && <p role="alert">{error}</p>}
          {v2Invalid ? <Feedback title="وضعیت خرید قابل تأیید نیست" body="برای بررسی دوباره تلاش کن." onClick={()=>load().catch(e=>fail(e.message))}/> : workspacePage === "امور مالی" ? (
            coach || info.economy ? (
              <Suspense
                fallback={<p role="status">در حال دریافت امور مالی…</p>}
              >
                <CoachFinance
                  owner={user.id}
                  openProfile={() => go("پرونده")}
                  back={()=>navigate("بیشتر")}
                  coach={coach}
                  students={info.cases}
                  economy={!!info.economy}
                />
              </Suspense>
            ) : (
              v2?<PurchaseFirstFinance mode={v2} onRefresh={load} go={go}/>:lockedStudent&&legacySetup?<><button type="button" onClick={()=>setLegacySetup(false)}>انتخاب اشتراک</button><Profile s={s} completingPurchase saved={async()=>{await load();setLegacySetup(false);}}/></>:<Finance key={lockedStudent?0:1} owner={user.id} openProfile={()=>setLegacySetup(true)} />
            )
          ) : workspacePage === "دانش‌آموزان" || (coach && !s) ? (
            <Roster
              plan={(id) => {
                select(id);
                go("برنامه");
              }}
              pulse={pulse}
              uid={user.id}
              limited={!!info.coach?.limited}
              students={info.cases}
              pick={pick}
              load={load}
            />
          ) : completion&&workspacePage==="پرونده"&&v2?.view?.orderId===completion.orderId&&["advisor-pending","active"].includes(v2.view.state) ? (
            <AssignedCompletion name={completion.name} enter={async()=>{await load();setCompletion(undefined);if(currentPage.current==="پرونده")go("خانه");}}/>
          ) : v2&&!v2ServiceActive ? (
            v2.view?.state==="profile-pending"&&v2.view.field&&v2.view.orderId?(v2.view.grade?<StudentIntake key={v2.view.orderId} view={v2.view} student={s} accountName={user.name} saved={async()=>{await load();go("پرونده");}}/>:<Profile key={v2.view.orderId} s={s} purchaseField={v2.view.field} completingPurchase saved={async()=>{const r=readPurchaseMode(await api("purchase-v2/profile/complete",{orderId:v2.view!.orderId}));if(r?.view?.state!=="advisor-pending")throw Error("تکمیل پرونده هنوز تأیید نشده است.");await load();go("پرونده");}}/>):
            v2.view?.state==="advisor-pending"?<EligibleCoachChoice key={v2.view.orderId} mode={v2} assigned={(orderId,name)=>setCompletion({orderId,name})}/>:
            v2.view?.state==="active"?<Feedback title="تخصیص مشاور در پنل هنوز همگام نشده است" body="اعتبار پرداخت و شروع خدمت تنها پس از تأیید سرور نمایش داده می‌شود." onClick={()=>load().catch(e=>fail(e.message))}/>:<Feedback title="وضعیت خرید نیاز به بررسی دارد" body="وضعیت اشتراک را در امور مالی بررسی کن." onClick={()=>go("امور مالی")}/>
          ) : workspacePage === "پرونده" || !s ? (
            <Profile
              s={s}
              purchaseField={v2ServiceActive?v2?.view?.field:undefined}
              intakeView={v2ServiceActive?v2?.view??undefined:undefined}
              refreshProfile={load}
              accountAvatarPath={info.avatar?.path}
              registerExit={guard=>{profileExit.current=guard;}}
              saved={async () => {
                await load();
                sessionStorage.removeItem("sampa.grade");
                go(
                  sessionStorage.getItem("sampa.selectedOffer")
                    ? "امور مالی"
                    : "خانه",
                );
              }}
            />
          ) : (
            <Case
              students={info.cases}
              switchStudent={select}
              key={JSON.stringify([user.id,user.role,s.student,s.coach,s.closed,coach])}
              caseReads={caseReads}
              {...{ s, coach, page:workspacePage, go, notify, revision, homeVisit,fromRoster }}
              name={user.name}
            />
          )}
          {(lockedStudent||focusedIntake)&&<NativeAccountNotices/>}
          </MobileBackScope>
        </main>
        {settingsOpen&&isSettingsRoute(page)&&<main className={"settingsCenterMain"+(page==="پشتیبانی"?" support03-main":"")} id="settings-content" tabIndex={-1} aria-label="تنظیمات سراسری">
          <h1 className="sr-only">تنظیمات سراسری</h1>
          <SettingsCenter update={update} key={user.id} restricted={lockedStudent||paidSetup} returnPage={lockedStudent?"امور مالی":paidSetup?"پرونده":"بیشتر"} page={page} go={navigate} name={coach?(info.coach?.name||user.name):(s?.name||user.name)} accountName={user.name} role={coach?"مشاور":"دانش‌آموز"} grade={coach?undefined:s?.grade} coach={coach} selectedStudent={coach?s?.name:undefined} allowed={items.map(([name])=>name)} avatar={info.avatar} customPhoto={info.coach?.publicProfile?.photoPath} onAvatarChange={updateAvatar} logout={logout} previousPage={workspacePage} uid={user.id}/>
        </main>}

      </div>
      <AndroidUpdatePrompt info={update} enabled={!settingsOpen&&!focusedIntake}/>
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
    </div></MobileBackProvider></StudentLayoutProvider>
  );
}
type Props = Picker &
  Pick<Context, "coach" | "s" | "notify" | "name"> & {
    page: string;
    go: (p: string) => void;
    revision: number;
    homeVisit: number;
    fromRoster?:boolean;
    caseReads:PanelReadCache;
  };
function Case(props: Props) {
  const layout=useStudentLayout(),phone=usePhoneLayout();
  const phoneStudent = (phone||layout.student) && !props.coach;
  const compact=usePlanCompactLayout(),compactPlan=(compact||layout.student)&&!props.coach;
  const { coach, s, page, go, notify, revision } = props,
    base = "study/" + s.student;
  const [data, set] = useState<RecordData | undefined>(()=>props.caseReads.peek<RecordData>(base)),
    [error, fail] = useState(""),
    [history, show] = useState<Version>(),
    [historyLoading, loadingHistory] = useState(false),[examHandoff,setExamHandoff]=useState<ExamPlanHandoff>();
  // This component is keyed by student. Drafts never leave the active case.
  const [drafts,setDrafts] = useState<Record<string,string>>({});
  const [entry,enter] = useState<Room>("all");
  const [target, setTarget] = useState<string>();
  const [examSelection, selectExam] = useState<string>();
  useEffect(() => {
    if (page !== "گفت‌وگو") { enter("all"); setTarget(undefined); }
  }, [page]);
  const chat = (room: Room, id?: string) => {
    enter(room);
    setTarget(id);
    go("گفت‌وگو");
  };
  function prepareExamMessage(text: string) {
    const key = coach ? "analysis" : "exam";
    const draft = [drafts[key], text].filter(Boolean).join("\n\n");
    if (draft.length > 2000) {
      notify("متن و پیش‌نویس فعلی بیشتر از ۲۰۰۰ نویسه است. ابتدا متن را کوتاه کن.");
      return;
    }
    setDrafts(current => ({ ...current, [key]: draft }));
    chat("exam");
  }
  const historyRequests=useRef(createLatestRequestGate());
  const requests=useRef(createLatestRequestGate());
  const reload = async (force=true) => {
    const generation=requests.current.begin();
    try{
      const latest=await props.caseReads.read<RecordData>(base,()=>api(base),force);
      if(requests.current.isCurrent(generation)){set(latest);fail("");}
    }catch(error){if(requests.current.isCurrent(generation))throw error;}
  };
  useEffect(() => {
    show(undefined);
    loadingHistory(false);
    reload(false).catch((e) => fail(e.message));
    return ()=>{requests.current.invalidate();historyRequests.current.invalidate();};
  }, [page, revision,props.caseReads]);
  useEffect(()=>{if(page!=="برنامه")setExamHandoff(undefined)},[page]);
  useCaseLive(s.student,s.coach,s.closed,reload);
  // The next common tab is warmed only after actual authorized case data is
  // present; idle scheduling avoids competing with the initial home render.
  const prefetchScope=useRef<PanelReadCache>();
  useEffect(()=>{
    if(!data||!s.coach||s.closed||document.hidden||page!=="خانه"||prefetchScope.current===props.caseReads)return;
    const path="exams/"+s.student;
    const attempt=()=>{
      prefetchScope.current=props.caseReads;
      void props.caseReads.read(path,()=>api(path)).catch(()=>{});
      if(coach)void loadPlanner().catch(()=>{});
    };
    if(typeof window.requestIdleCallback==="function"){
      const id=window.requestIdleCallback(attempt,{timeout:1200});
      return ()=>window.cancelIdleCallback(id);
    }
    const timer=window.setTimeout(attempt,300);
    return ()=>window.clearTimeout(timer);
  },[data,s.coach,s.closed,s.student,page,props.caseReads,coach]);

  if(coach&&compact&&(page==="خانه"||page==="گزارش‌ها"))return <Suspense fallback={<div role="status" aria-label="در حال بارگذاری پرونده"/>}><CoachCaseMobile key={page+props.homeVisit} {...props} switchStudent={id=>{props.switchStudent(id);go("خانه")}} base={base} data={data} error={error} reload={reload} startOnReports={page==="گزارش‌ها"} openPlan={()=>go("برنامه")} openExam={()=>go("آزمون")} openChat={room=>chat(room||"all")} openReportChat={report=>chat("all",reportId(report))} openRoster={()=>go("دانش‌آموزان")} retry={()=>reload().catch(e=>fail(e.message))}/></Suspense>;
  if(compactPlan&&page==="برنامه"&&error)return <section className="student-plan sp-load-error" role="alert"><div className="sp-empty"><span><QuestionCircleIcon aria-hidden="true"/></span><h2>برنامه بارگذاری نشد</h2><button className="primary" onClick={()=>reload().catch(e=>fail(e.message))}>تلاش دوباره</button></div></section>;
  if(compactPlan&&page==="برنامه"&&!data)return <section className="student-plan sp-loading" role="status" aria-label="در حال بارگذاری"><i/><i/><i/></section>;
  if (error)
    return (
      <Feedback
        title="پرونده بارگذاری نشد"
        body={error}
        onClick={() => reload().catch((e) => fail(e.message))}
      />
    );
  if (!data)
    return (
      <div
        className="panel stack sk-panel"
        role="status"
        aria-label="در حال بارگذاری"
      >
        <span className="sk-bar sk-title" />
        <span className="sk-bar sk-text" />
        <span className="sk-bar sk-text short" />
        <span className="sk-bar sk-card" />
      </div>
    );
  if (s.closed)
    return (
      <Feedback
        title="پرونده بایگانی شده"
        action={coach ? "دانش‌آموزان" : "مشاهدهٔ پرونده"}
        onClick={() => go(coach ? "دانش‌آموزان" : "پرونده")}
      />
    );
  if (!s.coach)
    return (
      <Feedback
        title={s.name + "، درخواستت ثبت شد"}
        body="بعد از تعیین مشاور، برنامه و گفت‌وگو اینجا فعال می‌شن."
        action="بررسی وضعیت"
        onClick={() => location.reload()}
      />
    );
  const ctx = { ...props, base, data, reload };
  if (page === "برنامه" && coach)
    return (
      <Suspense fallback={<Preloader/>}><Planner
        {...ctx}
        examHandoff={examHandoff?.student===s.student?examHandoff:undefined}
        discardExamHandoff={()=>setExamHandoff(undefined)}
        studentView={(plan) => (
          <Timeline {...ctx} version={{ plan, _id: "preview", at: "" }} />
        )}
      /></Suspense>
    );
  if (page === "آزمون")
    return <Exams key={s.student} ctx={ctx} caseReads={props.caseReads} prepareMessage={prepareExamMessage} selected={examSelection} selectResult={selectExam} onChat={() => chat("exam")}
      onPlan={coach ? v => { if (v.student===s.student) {setExamHandoff(v);go("برنامه");} } : undefined} />;
  if (page === "گفت‌وگو")
    return <Conversation {...ctx} entry={entry} target={target} drafts={drafts} setDrafts={setDrafts} openExam={() => go("آزمون")} />;
  if (page === "برنامه" && compactPlan) return <StudentPlan key={data.current?._id||"waiting"} data={data} services={<ServiceEvidence data={data} coachId={s.coach} phone/>} openToday={()=>go("خانه")}/>;
  if (page === "برنامه") return (
    <div className="panel studentDeliveryPage">
      <PlanDelivery data={data} />
      <ServiceEvidence data={data} coachId={s.coach} />
    </div>
  );
  const next = data.events
    .filter((e) => e.kind === "meeting" && Date.parse(e.date!) > Date.now())
    .sort((a, b) => a.date!.localeCompare(b.date!))[0];
  const latest = data.events.find(
    (e) => ["message", "exam", "analysis"].includes(e.kind),
  );
  const homeState = studentHomeState(data);
  const dayExtras = phoneStudent ? <>
    {(next||latest)&&<section className="phoneHomeFollow"><h2>پیگیری مشاور</h2>
      {next&&<button onClick={()=>chat("meeting")}><CalendarDateIcon aria-hidden="true"/><span><b>{next.body||"جلسه بعدی"}</b><small>{stamp(next.date!)}</small></span><AltArrowLeftIcon aria-hidden="true"/></button>}
      {latest&&<button onClick={()=>chat(latest.kind==="message"?"all":"exam")}><ChatSquareIcon aria-hidden="true"/><span><b>آخرین پیام</b><small>{latest.body.slice(0,90)}</small></span><AltArrowLeftIcon aria-hidden="true"/></button>}
    </section>}
    <Countdown caseReads={props.caseReads} open={()=>go("آزمون")}/>
  </> : <>
    {next && <button onClick={() => chat("meeting")}>جلسه بعدی • {stamp(next.date!)} • {next.body}</button>}
    {latest && <button className="row split" onClick={() => chat(latest.kind === "message" ? "all" : "exam")}>
      آخرین پیام • {latest.body.slice(0, 90)}<small>{stamp(latest.at)}</small>
    </button>}
    {!coach && <Countdown caseReads={props.caseReads} open={() => go("آزمون")} />}
    {coach && (
      <details className="panel coachCaseDetails">
          <summary>مشخصات و محدودیت‌ها</summary>
          {s.intake?<p>{s.grade} · {s.goal}</p>:<p>{s.school} • معدل {s.average || "ثبت نشده"} • هدف روزانه {dailyLabel(s)}</p>}
          <StudyDetails data={s} />
          <p>اشتراک • {data.expires ? stamp(data.expires) : "بدون اشتراک مالی فعال"}</p>
          {data.noteEdits != null && <p>سمپا نوت • {fa(data.noteEdits)} جزوه به‌روزشده در هفت روز منتهی به {stamp(data.noteSync!)}</p>}
          {!s.intake&&<p>زمان آزاد • {s.availability}</p>}
      </details>
    )}
  </>;
  return (
    <div className="stack studyHome">
      <ReportDesk
        ctx={ctx}
        key={page + props.homeVisit}
        startOnReports={page === "گزارش‌ها"}
        discuss={report => chat("all", reportId(report))}
        dayExtras={dayExtras}
        openPlan={()=>go("برنامه")}
        phoneHistory={back=><MobileHistory ctx={ctx} back={back} openPlan={()=>go("برنامه")} render={version=><Timeline {...ctx} key={version._id} version={version} archive/>}/>}
        header={(openToday, section) => {
          const sectionCopy = {
            reports: { title: "گزارش‌های مطالعه", body: "زمان مطالعه و عملکرد ثبت‌شده‌ات" },
            follow: { title: "پیگیری برنامه", body: "فعالیت‌های انجام‌شده و باقی‌مانده" },
            subjects: { title: "عملکرد در درس‌ها", body: "روند مطالعه و تست‌زنی به تفکیک درس" },
            history: { title: "تاریخچهٔ برنامه", body: "برنامه‌های منتشرشده در دوره‌های قبلی" },
          } as const;
          const copy = section !== "day" ? sectionCopy[section] : null;
          return (
          <div className="band welcome studentCover">
            <div>
              <h2>
                {copy ? copy.title : coach ? (
                  <>
                    پروندهٔ دانش‌آموز
                  </>
                ) : (
                  <>
                    سلام <bdi title={s.name}>{s.name.trim().split(/\s+/)[0] || s.name}</bdi>!
                  </>
                )}
              </h2>
              <p>
                {coach ? <bdi>{s.name}</bdi> : copy ? copy.body : [s.grade, s.goal].filter(Boolean).join(" • ")}
              </p>
              {coach && !copy && <p>{[s.grade,s.goal].filter(Boolean).join(" • ")}</p>}
              {!copy && !coach && !("count" in homeState) && <p className="dayCaption" role="status">{homeState.status}</p>}
              {!copy && <button onClick={() => coach || homeState.target === "plan" ? go("برنامه") : openToday()}>
                {coach ? "طراحی برنامه" : homeState.action}
                <AltArrowLeftIcon aria-hidden="true" />
              </button>}
            </div>
            <img src="/mentor.webp" alt="" />
          </div>
          );
        }}
        highlights={(openTab) => <Highlights ctx={ctx} openTab={openTab} />}
        track={(task,desktopExtras) => (
          <Timeline
            key={data.current?._id}
            {...ctx}
            version={data.current}
            track={task ?? "today"}
            phoneHome={phoneStudent && !task}
            desktopExtras={desktopExtras}
            openPlan={()=>go("برنامه")}
          />
        )}
      >
        {data.versions.length > 0 && (
          <label className="archiveVersionSelect">
            نسخهٔ برنامه
            <select
              aria-label="تاریخچه برنامه"
              disabled={historyLoading}
              value={history?._id || data.current?._id || ""}
              onChange={async (e) => {
                const id = e.target.value;
                const request = historyRequests.current.begin();
                if (id === data.current?._id) {show(undefined);return;}
                loadingHistory(true);
                try {
                  const receipt = await api(base + "/history/" + id);
                  if(historyRequests.current.isCurrent(request)) show(receipt);
                } catch (e) {
                  if(historyRequests.current.isCurrent(request)) notify("دریافت نسخهٔ برنامه انجام نشد.");
                } finally {
                  if(historyRequests.current.isCurrent(request)) loadingHistory(false);
                }
              }}
            >
              {data.versions.map((v) => (
                <option key={v._id} value={v._id}>
                  {v.plan.meta.title || "برنامهٔ مطالعه"} • {stamp(v.at)}
                </option>
              ))}
            </select>
          </label>
        )}
        {historyLoading && <small role="status">در حال دریافت نسخه…</small>}
        <Timeline {...ctx} key={history?._id || data.current?._id} version={history || data.current} archive />
      </ReportDesk>
    </div>
  );
}
function Highlights({
  ctx,
  openTab,
}: {
  ctx: Context;
  openTab: (tab: "follow" | "subjects") => void;
}) {
  const { reports, current } = ctx.data,
    m = metrics(analyticsMetricRows(ctx.data)),
    total = current
      ? tasksFor(current.plan).filter((t) => t.categoryId !== "rest")
      : [];
  const done = total.filter(
    (t) => current && reportFor(reports, current, t.key)?.done,
  ).length;
  const entries = [
    {
      label: "مطالعهٔ ثبت‌شدهٔ ۷ روز",
      short: "مطالعهٔ ۷ روز",
      value:
        m.reportedWeek === 0 ? "—" : m.week >= 60
          ? fa(Math.floor(m.week / 60)) + " س " + fa(m.week % 60) + " د"
          : fa(m.week) + " دقیقه",
      icon: ClockCircleIcon,
    },
    { label: "تداوم مطالعه", short:"تداوم مطالعه", value: m.reportedWeek ? fa(m.streak) + " روز" : "—", icon: FireIcon },
    {
      label: "فعالیت‌های تکمیل‌شدهٔ برنامه",
      short: "پیشرفت برنامه",
      value: total.length
        ? fa(done) + " از " + fa(total.length)
        : "—",
      icon: ChartSquareIcon,
    },
  ];
  return (
    <div className="studyStats">
      {entries.map(({ label, short, value, icon: Icon }, index) => (
        <button
          key={label}
          onClick={() => openTab(index === 2 ? "follow" : "subjects")}
          aria-label={label + " · " + value}
          title={index === 2 ? "پیگیری فعالیت‌ها" : "عملکرد مطالعه"}
        >
          <span className="symbol">
            <Icon />
          </span>
          <span>
            <b>{value}</b>
            <small>{short}</small>
          </span>
          <AltArrowLeftIcon />
        </button>
      ))}
    </div>
  );
}
function ServiceEvidence({ data, coachId,phone }: { data: RecordData; coachId: string;phone?:boolean }) {
  const evidence = serviceDeliveryEvidence(data, coachId);
  const date = (value: string) => new Date(value).toLocaleString("fa-IR", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Tehran",
  });
  if(phone)return <section className="sp-service" aria-label="سوابق خدمات"><h2>سوابق خدمات</h2>{([[CalendarDateIcon,"جلسهٔ بعدی ثبت‌شده",evidence.upcomingMeetingAt],[FileTextIcon,"آخرین تحلیل ثبت‌شدهٔ مشاور",evidence.latestAnalysisAt],[HistoryIcon,"آخرین زمان جلسهٔ گذشته",evidence.previousScheduledMeetingAt]] as const).map(([Icon,label,value],i)=>i===2&&!value?null:<div className="sp-service-row" key={i}><Icon aria-hidden="true"/><span><b>{label}</b><small>{value?date(value):"ثبت نشده"}</small>{i===2&&<small>برگزاری جلسه تأیید نشده است.</small>}</span></div>)}<a className="sp-action" href="/about.html"><QuestionCircleIcon aria-hidden="true"/><span>پیگیری پشتیبانی</span><AltArrowLeftIcon aria-hidden="true"/></a></section>;
  return (
    <section className="serviceHistory" aria-label="شواهد تحویل خدمت">
      <h3>سوابق خدمات</h3>
      <p>سوابق ثبت‌شده، تأیید انجام تعهدات قراردادی نیست.</p>
      <div className="row split"><b>جلسهٔ بعدی ثبت‌شده</b><span>{evidence.upcomingMeetingAt ? date(evidence.upcomingMeetingAt) : "زمانی ثبت نشده"}</span></div>
      {evidence.previousScheduledMeetingAt && <small>آخرین زمان جلسهٔ گذشته: {date(evidence.previousScheduledMeetingAt)}؛ برگزار شدن جلسه از ثبت زمان به تنهایی مشخص نیست.</small>}
      <div className="row split"><b>آخرین تحلیل ثبت‌شدهٔ مشاور</b><span>{evidence.latestAnalysisAt ? date(evidence.latestAnalysisAt) : "در سوابق موجود ثبت نشده"}</span></div>
      <a href="/about.html">گزارش مشکل در دریافت خدمات یا پیگیری پشتیبانی</a>
    </section>
  );
}

function PlanDelivery({ data }: { data: RecordData }) {
  const { current, planStatus } = data;
  const p = current?.plan;
  const pending = planStatus === "writing" || planStatus === "scheduled";
  const status =
    planStatus === "scheduled"
      ? p
        ? "انتشار نسخهٔ بعدی زمان‌بندی شده"
        : "انتشار برنامه زمان‌بندی شده"
      : planStatus === "writing"
        ? p
          ? "مشاور در حال نوشتن نسخهٔ بعدی است"
          : "مشاور در حال نوشتن برنامه است"
        : p
          ? "برنامه آمادهٔ دانلود است"
          : "هنوز برنامه‌ای منتشر نشده";
  return (
    <section className="panel planDelivery" aria-label="دریافت برنامه">
      <div className="deliveryState" role="status">
        {p && !pending ? <CheckCircleIcon /> : <CalendarDateIcon />}
        {status}
      </div>
      {p && current ? (
        <>
          <h2>{p.meta.title || "برنامهٔ مطالعه"}</h2>
          <p>
            {when(p.startDate).caption} تا{" "}
            {when(p.startDate, p.weeksCount * 7 - 1).caption}
          </p>
          <small>
            آخرین انتشار در{" "}
            <time dateTime={current.at}>
              {new Date(current.at).toLocaleString("fa-IR", {
                dateStyle: "medium",
                timeStyle: "short",
                timeZone: "Asia/Tehran",
              })}
            </time>
          </small>
          <div className="deliveryFiles">
            <PdfButton plan={p} />
            <details className="deliveryFormats">
              <summary>دانلود با فرمت‌های دیگر</summary>
              <Exports p={p} downloadsOnly />
            </details>
          </div>
        </>
      ) : (
        <p>فایل برنامه بعد از انتشار اینجا قرار می‌گیرد.</p>
      )}
    </section>
  );
}

function Timeline({
  version,
  archive,
  track,
  data,
  coach,
  reload,
  base,
  notify,
  phoneHome=false,openPlan,desktopExtras,
}: Context & {
  phoneHome?:boolean;openPlan?:()=>void;desktopExtras?:React.ReactNode;
  version: Version | null;
  archive?: boolean;
  track?: "today" | ReturnType<typeof tasksFor>[number];
}) {
  const p = version?.plan;
  const [key, edit] = useState("");
  const [stale, markStale] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const refreshingRef = useRef(false);
  const timer = useClock(base);
  const studentLayout=useStudentLayout(),reportPhone=usePhoneLayout();
  const mobileReport = (reportPhone||studentLayout.student)&&!coach&&!archive;
  const compactExports=usePlanCompactLayout()&&!coach&&archive;

  if (!p || !version)
    return phoneHome ? <section className="phoneHomeWaiting"><img src="/mentor-waiting.webp" alt="" width="136" height="136"/><h2>{studentHomeState(data).status}</h2><button onClick={openPlan}><CalendarDateIcon aria-hidden="true"/> برنامه‌های من</button></section> : archive ? <div className="homeQuietEmpty" role="status"><CalendarDateIcon aria-hidden="true"/><p>هنوز نسخه‌ای از برنامه منتشر نشده.</p></div> : (
      <Feedback
        title="هنوز برنامه‌ای منتشر نشده"
        body={
          coach
            ? "برای ساخت اولین برنامه، وارد برنامه‌ساز شو."
            : "بعد از انتشار برنامه، فعالیت‌های امروز را اینجا می‌بینی."
        }
      />
    );
  const report = (k: string) => reportFor(data.reports, version, k);
  const r = report(key);
  type Activity = ReturnType<typeof tasksFor>[number];
  const actions = (t: Activity) => {
    const r = report(t.key);
    return (
      !coach &&
      !archive && (
        <div className="lessonActions">
          {t.categoryId !== "rest" &&
            !r?.done &&
            timer.control(version._id + t.key)}
          <button disabled={stale} aria-haspopup="dialog" onClick={() => edit(t.key)}>
            <ClipboardCheckIcon />
            {r ? "ویرایش گزارش" : "ثبت گزارش"}
          </button>
        </div>
      )
    );
  };
  const extras = (t: Activity, omitReport=false) => {
    const r = report(t.key);
    return (
      <>
        {t.attachment && (
          <a href={t.attachment} target="_blank" rel="noopener noreferrer">
            فایل یا تدریس · {new URL(t.attachment).hostname} ↗
          </a>
        )}
        {t.exercise && <p>تمرین جزوه · {t.exercise}</p>}
        {(t.noteUrl || (!coach && t.categoryId !== "rest")) && (
          <details className="lessonNotes">
            <summary>{phoneHome&&<Book2Icon aria-hidden="true"/>}{phoneHome?"جزوه‌ها":"جزوه‌های این فعالیت"}</summary>
            {phoneHome&&t.part>=0&&!t.floating&&<small>بازه برنامه‌ریزی‌شده: <bdi dir="ltr">{times(version.plan,t.day)[t.part].range.replace(/[0-9]/g,n=>fa(+n))}</bdi></small>}
            {t.noteUrl && (
              <a href={t.noteUrl} target="_blank" rel="noopener noreferrer">
                باز کردن جزوه در سمپا نوت ↗
              </a>
            )}
            {!coach && t.categoryId !== "rest" && (
              <a
                href={
                  "https://sampanote.ir/ai-notes#consult-topic=" +
                  encodeURIComponent(t.subject + " • " + t.topic)
                }
                target="_blank"
                rel="noopener noreferrer"
              >
                ساخت جزوه با این عنوان ↗
              </a>
            )}
          </details>
        )}
        {r && !omitReport && (
          <p>
            {r.done ? "تکمیل شد" : "ناتمام"} • {fa(r.minutes)} دقیقه •{" "}
            {fa(r.tests)} تست{" "}
            {reportCountsText(r, fa) && " • " + reportCountsText(r, fa)}{" "}
            {r.mastery ? " • تسلط " + fa(r.mastery) + "/۵" : ""}{" "}
            {r.focus ? " • تمرکز " + fa(r.focus) + "/۵" : ""} {r.reason}{" "}
            {r.note}
          </p>
        )}
      </>
    );
  };
  const activity = key && tasksFor(p).find((t) => t.key === key);
  const editor = activity && (mobileReport ? <QuickReport key={version._id+activity.key} activity={activity} version={version} ctx={{data,base,reload,notify}} minutes={timer.minutes(version._id+key)} close={()=>edit("")} reset={()=>timer.reset(version._id+key)} saved={outcome=>{markStale(outcome==="stale");edit("")}}/> : (
    <PlannerDrawer
      title={r ? "ویرایش گزارش" : "ثبت گزارش"}
      subtitle={activity.subject + " · " + when(p.startDate, activity.day).caption}
      close={() => edit("")}
    >
      <Form
        label={r ? "ذخیرهٔ تغییرات" : "ثبت گزارش"}
        save={async (v) => {
          const outcome = await saveReportAndRefresh(
            () => api(base + "/report", {
              key,
              version: version._id,
              minutes: +v.minutes,
              tests: +v.tests,
              note: v.note,
              correct: v.correct ? +v.correct : null,
              wrong: v.wrong ? +v.wrong : null,
              mastery: +v.mastery,
              focus: +v.focus,
              reason: v.done ? "" : v.reason,
              done: !!v.done,
            }),
            () => timer.reset(version._id + key),
            reload,
          );
          markStale(outcome === "stale");
          edit("");
          notify("گزارش ثبت شد.");
        }}
      >
        <ReportFields
          r={r}
          topic={activity.topic}
          minutes={timer.minutes(version._id + key)}
        />
      </Form>
    </PlannerDrawer>
  ));
  if (!archive) {
    const staleNotice = stale && (
      <div className="panel stack" role="status" aria-busy={refreshing}>
        <strong>گزارش ثبت شد؛ نمایش اطلاعات هنوز به‌روز نیست.</strong>
        <small>برای دیدن نتیجه، اطلاعات را دوباره دریافت کن؛ نیازی به ارسال مجدد نیست.</small>
        <button type="button" disabled={refreshing} onClick={async () => {
          if (refreshingRef.current) return;
          refreshingRef.current = true;
          setRefreshing(true);
          try { await reload(); markStale(false); }
          catch { notify("دریافت اطلاعات هنوز ممکن نیست."); }
          finally { refreshingRef.current = false; setRefreshing(false); }
        }}>{refreshing ? "در حال دریافت…" : "به‌روزرسانی گزارش‌ها"}</button>
      </div>
    );
    const detail = (t: Activity) => {
      const rest = t.categoryId === "rest";
      const r = report(t.key);
      const counts=r&&(r.correct!=null||r.wrong!=null)?reportCountsText(r,fa):"";
      return (
        <div className="trackDetail lesson">
          <small>
            {(typeof track === "object" || (phoneHome&&rest)) && t.part >= 0 && (
              <bdi dir={t.floating ? "rtl" : "ltr"}>
                {times(p, t.day)[t.part].range.replace(/[0-9]/g, (n) => fa(+n))}
              </bdi>
            )}
            {[
              typeof track === "object" && t.tests > 0 && fa(t.tests) + " تست",
              t.grade,
              t.chapter,
              t.source,
              t.pages && "صفحه " + t.pages,
              t.testsRange && "تست " + t.testsRange,
              t.priority,
              t.difficulty,
              !rest && p.categories.find((c) => c.id === t.categoryId)?.label,
              !phoneHome && t.duration > 0 && fa(t.duration) + " دقیقه",
            ]
              .filter(Boolean)
              .join(" · ")}
          </small>
          {t.instruction && <p>{t.instruction}</p>}
          {phoneHome&&r&&<div className="phoneActual">{!studentLayout.desktop&&<><span>{fa(r.minutes)} دقیقه انجام‌شده</span><span>{fa(r.tests)} تست انجام‌شده</span></>}{(counts||r.mastery||r.focus||r.reason||r.note)&&<small>{[counts,r.mastery&&"تسلط "+fa(r.mastery)+"/۵",r.focus&&"تمرکز "+fa(r.focus)+"/۵",r.reason,r.note].filter(Boolean).join(" · ")}</small>}</div>}
          {actions(t)}
          {extras(t,phoneHome)}
          {coach && !r && !rest && (
            <small>هنوز گزارشی برای این فعالیت ثبت نشده.</small>
          )}
        </div>
      );
    };
    if (typeof track === "object")
      return (
        <>
          {staleNotice}
          {detail(track)}
          {editor}
        </>
      );
    const path = (
      <DailyTrack
        version={version}
        reports={data.reports}
        key={version._id}
        standalone={!track}
        coach={coach}
        detail={detail}
        clockSlot={timer.slot}
        phoneHome={phoneHome}
        desktopExtras={desktopExtras}
        openPlan={openPlan}
      />
    );
    return (
      <>
        {staleNotice}
        {track ? (
          path
        ) : (
          <div className={"studentPlan studyHome" + (coach ? " desk" : "")}>
            {path}
          </div>
        )}
        {editor}
      </>
    );
  }
  const tasks = tasksFor(p);
  const active = tasks.filter((t) => t.categoryId !== "rest");
  const done = active.filter((t) => report(t.key)?.done).length;
  {
    const days = [...new Set(tasks.map(t => t.day))];
    return (
      <section className={"archiveOverview"+(compactExports?" archive-compact":"")}>
        <div className="archiveSummary">
          <div className="archiveSummaryTitle">
            <h3>{p.meta.title || "برنامهٔ مطالعه"}</h3>
            <small>{when(p.startDate).caption} تا {when(p.startDate, p.weeksCount*7-1).caption}</small>
          </div>
          <div className="archiveProgress">
            <div className="row split"><small>{fa(done)} از {fa(active.length)} فعالیت انجام شده</small><strong>{active.length ? fa(Math.round(done*100/active.length))+"٪" : "—"}</strong></div>
            <progress aria-label="پیشرفت کل برنامه" value={done} max={Math.max(1,active.length)}/>
          </div>
          <div className="archiveFileActions">
            <PdfButton plan={p}/>
            {compactExports?<PlanFormatPicker p={p} copyLink/>:<details className="archiveExports"><summary>خروجی‌های دیگر</summary><Exports p={p} inline={<></>}/></details>}
          </div>
        </div>
        {(version.reason || !!version.changes?.length || p.meta.notes) && (
          <details className="archiveNotes">
            <summary>یادداشت و تغییرات برنامه</summary>
            {version.reason && <p>{version.reason}</p>}
            {p.meta.notes && <p>{p.meta.notes}</p>}
            {version.changes?.map(k=> {
              const [d,i] = k.split("_").map(Number);
              return <p key={k}>{when(p.startDate,d).caption} · {k.includes("_g") ? "هدف روزانه" : "فعالیت "+fa(i+1)+" · "+(p.cells[k]?.subject || "حذف شده")}</p>;
            })}
          </details>
        )}
        <div className="archiveDays">
          <h3>فعالیت‌های برنامه</h3>
          {!days.length && <div className="homeQuietEmpty" role="status"><CalendarDateIcon aria-hidden="true"/><p>برای این نسخه فعالیتی ثبت نشده.</p></div>}
          {days.map(day=>{
            const dayTasks=tasks.filter(t=>t.day===day);
            const dayActive=dayTasks.filter(t=>t.categoryId!=="rest");
            const completed=dayActive.filter(t=>report(t.key)?.done).length;
            return <details className="archiveDay" key={day}>
              <summary>
                <span className="archiveDayIcon"><CalendarDateIcon aria-hidden="true"/></span>
                <span className="archiveDayTitle"><b>{when(p.startDate,day).caption}</b><small>{fa(dayTasks.length)} فعالیت</small></span>
                <span className="archiveDayCount"><b>{fa(completed)} از {fa(dayActive.length)}</b><small>انجام شده</small></span>
              </summary>
              <div className="archiveDayActivities">
                {dayTasks.map(t=>{
                  const r=report(t.key);
                  return <article className="archiveActivity" key={t.key}>
                    <span className={"archiveActivityIcon"+(r?.done?" completed":"")}>{r?.done?<CheckCircleIcon aria-hidden="true"/>:<BookBookmarkIcon aria-hidden="true"/>}</span>
                    <div className="archiveActivityBody">
                      <div className="archiveActivityTitle"><b>{t.part<0?t.topic:t.subject||"فعالیت"}</b><small><bdi>{(t.part<0?"هدف روزانه":times(p,t.day)[t.part].range).replace(/[0-9]/g,n=>fa(+n))}</bdi></small></div>
                      {t.part>=0 && t.topic && <p>{t.topic}</p>}
                      <small>{[t.grade,t.chapter,t.source,t.pages&&"صفحه "+t.pages,t.testsRange&&"تست "+t.testsRange,t.priority,t.difficulty,p.categories.find(c=>c.id===t.categoryId)?.label,t.testCount&&fa(t.tests)+" تست"].filter(Boolean).join(" · ")}</small>
                      {t.instruction&&<p>{t.instruction}</p>}
                      {extras(t)}
                    </div>
                  </article>;
                })}
              </div>
            </details>;
          })}
        </div>
      </section>
    );
  }
}
function Conversation(ctx: Context & Picker & {
  entry: Room;
  target?: string;
  drafts: Record<string,string>;
  setDrafts: (update: (current: Record<string,string>) => Record<string,string>) => void;
  openExam: () => void;
}) {
  const { coach, base, data, reload, drafts, setDrafts } = ctx;
  const phone=usePhoneLayout();
  // Conversation uses the compact student workspace on wide phones too.
  // Leave the shared phone/layout boundary alone for every other route.
  const [compactChat,setCompactChat]=useState(()=>typeof window!=="undefined"&&matchMedia("(max-width:767px)").matches);
  useEffect(()=>{const media=matchMedia("(max-width:767px)"),sync=()=>setCompactChat(media.matches);media.addEventListener("change",sync);sync();return()=>media.removeEventListener("change",sync)},[]);
  const studentLayout=useStudentLayout();
  const mobileChat = phone||compactChat||studentLayout.student;
  const mobileCoach=coach&&mobileChat;
  const conversationName=coach?ctx.s.name:ctx.s.coachName?.trim()||"مشاور";
  const [channel, switchTo] = useState<Room>(ctx.entry);
  const [filter, setFilter] = useState<MessageFilter>("");
  const kind = coach && channel === "private" ? "private"
    : channel === "exam" ? (coach ? "analysis" : "exam") : "message";
  const body = drafts[kind] || "";
  const write = (value: string) => setDrafts(current => ({...current, [kind]: value}));
  const kinds: Record<string, string> = {
    message: "پیام",
    private: "یادداشت خصوصی مشاور",
    meeting: "جلسه",
    report: "یادداشت گزارش",
    exam: "نتیجه آزمون",
    analysis: "تحلیل مشاور",
  };
  const [query, search] = useState(""),
    [reply, respond] = useState("");
  const [messageStale, markMessageStale] = useState(false);
  const [sendUnknown,setSendUnknown]=useState(false),[sendPending,setSendPending]=useState(false);
  const attempted=useRef<{kind:string;body:string;reply?:string;ids:Set<string>} | undefined>(undefined);
  const [messageRefreshing, setMessageRefreshing] = useState(false);
  const messageRefreshingRef = useRef(false);
  const [finding, find] = useState(false);
  const [picker,setPicker]=useState(false);
  const pickerButton=useRef<HTMLButtonElement>(null);
  const focusedMobile = mobileChat && !studentLayout.wide && (!!filter || finding);
  const list = useMemo(
    () => conversationFeed(data, ctx.s.student, channel, coach, filter),
    [data, ctx.s.student, channel, coach, filter],
  );
  const pins = useMemo(() => data.events.filter(e => e.kind === "message" && e.pinned)
    .sort((a,b) => Date.parse(b.at) - Date.parse(a.at)), [data.events]);
  const [pinIndex, setPinIndex] = useState(0);
  const pin = pins.length ? pins[pinIndex % pins.length] : undefined;
  const searchInput = useRef<HTMLInputElement>(null);
  const conversationRef=useRef<HTMLDivElement>(null);
  const [recording,setRecording]=useState(false);
  const searchToggle = useRef<HTMLButtonElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const cannedReplies = useRef<HTMLDetailsElement>(null);
  const excerpt = (id: string) =>
    data.events
      .find((e) => e._id === id && ["message", "analysis", "exam", "meeting"].includes(e.kind))
      ?.body.slice(0, 90) || "پیام قبلی";
  const filtered = useMemo(() => {
    const term = normalize(query.trim());
    return term ? list.filter(e => {
      const label = e.media ? attachmentLabel(e.mime) : "";
      const date = e.kind === "meeting" && e.date ? stamp(e.date) : "";
      return normalize([e.body, label, date].join(" ")).includes(term);
    }) : list;
  }, [list, query]);
  useSeen(ctx, filtered.filter(e => e.kind !== "report" && e.kind !== "private"));
  const scroll = useChatScroll(
    channel !== "meeting", mobileChat && finding ? "mobile-search-"+channel : (filter || channel) + (query.trim() ? ":search" : ""),
    list.map(e=>e._id), filtered.map(e=>e._id),
  );
  const focusComposer = () => requestAnimationFrame(() => composer.current?.focus({ preventScroll: true }));
  useEffect(() => {
    if (finding) searchInput.current?.focus({ preventScroll: true });
  }, [finding]);
  const changeQuery = (value: string) => { scroll.remember(); search(value); };
  const dayLabel = (s: string) =>
    new Date(s).toLocaleDateString("fa-IR-u-ca-persian", {
      timeZone: "Asia/Tehran",
      day: "numeric",
      month: "long",
      weekday: "long",
    });
  const modes: [Room,string][] = [
    ["all","گفت‌وگو"], ["meeting","جلسه‌ها"], ["exam","آزمون"],
  ];
  if (coach) modes.push(["private", "خصوصی"]);
  const [sessionVisited, visitSessions] = useState(channel === "meeting");
  const changeChannel = (id: Room, nextFilter: MessageFilter = "") => {
    setPicker(false);
    if (id === "meeting") visitSessions(true);
    scroll.remember();
    if (id !== channel) respond("");
    switchTo(id);
    if(id!=="all")setRecording(false);
    setFilter(nextFilter);
    search("");
    find(false);
  };
  const locate = (id: string) => {
    changeChannel(channel==="private"?"private":"all");
    requestAnimationFrame(() => {
      const row = Array.from(scroll.log.current?.querySelectorAll<HTMLElement>("[data-chat-id]") || [])
        .find(node => node.dataset.chatId === id);
      if (!row) return ctx.notify("پیام در فهرست اخیر نیست.");
      row.focus({preventScroll:true});
      row.scrollIntoView({block:"center"});
    });
  };
  useEffect(() => {
    if (ctx.target) locate(ctx.target);
  }, [ctx.target]);
  const closeFocused = () => {
    const tool = finding ? "جست‌وجو" : filter === "pinned" ? "سنجاق‌ها" : "فایل‌ها";
    changeChannel(channel);
    requestAnimationFrame(() => conversationRef.current?.querySelector<HTMLButtonElement>('.chatTool[aria-label="'+tool+'"]')?.focus({preventScroll:true}));
  };
  const sharedChatBack=useMobilePageBack(finding?"جست‌وجو":filter==="media"?"فایل‌ها":"سنجاق‌ها",closeFocused,focusedMobile,30,false,finding?"بستن جست‌وجو":"بازگشت به گفت‌وگو");
  const replyTo = (id: string) => {
    changeChannel(channel === "exam" ? "exam" : "all");
    respond(id);
    focusComposer();
  };
  const displayMessage=(value:string)=>{
    const term=focusedMobile&&finding?query.trim():"";
    const i=term?value.indexOf(term):-1;
    return i<0?value:<>{value.slice(0,i)}<mark>{value.slice(i,i+term.length)}</mark>{value.slice(i+term.length)}</>;
  };
  const checkUnknown=async()=>{if(messageRefreshingRef.current)return;messageRefreshingRef.current=true;setMessageRefreshing(true);try{await reload()}catch{ctx.notify("دریافت پیام‌ها هنوز انجام نشد.")}finally{messageRefreshingRef.current=false;setMessageRefreshing(false)}};
  useEffect(()=>{const a=attempted.current;if(!sendUnknown||!a)return;const found=data.events.some(e=>!a.ids.has(e._id)&&e.kind===a.kind&&e.body===a.body&&e.author===(coach?ctx.s.coach:ctx.s.student)&&(e.reply||undefined)===a.reply);if(found){setDrafts(current=>current[a.kind]===a.body?{...current,[a.kind]:""}:current);attempted.current=undefined;setSendUnknown(false);respond("");}},[data,sendUnknown]);
  const emptyArt=filter==="pinned"?"pins":filter==="media"?"files":channel==="exam"?"exam":"messages";
  const threadContents = (<>
        {channel === "private" && !query && (
          <div className="notebookTitle">
            <LockKeyholeIcon aria-hidden="true"/>
            <div>
              <h4>دفتر یادداشت خصوصی</h4>
              <small>{list.length ? fa(list.length) + " یادداشت" : "نکته‌ای برای پیگیری این پرونده بنویس."}</small>
            </div>
          </div>
        )}
        {mobileChat&&focusedMobile&&finding&&!query.trim()?null:filtered.length === 0 && (channel !== "private" || query) && (
          mobileChat?(query.trim()?<div className="mobileChatEmptySearch" role="status"><p>پیامی پیدا نشد.</p><button type="button" onClick={()=>changeQuery("")}>پاک کردن جست‌وجو</button></div>:<div className="mobileChatTrueEmpty"><img alt="" src={"/chat-empty-"+emptyArt+".webp"}/><b>{filter==="pinned"?"هنوز پیامی سنجاق نشده":filter==="media"?"فایلی ارسال نشده":channel==="exam"?"گفت‌وگوی آزمون هنوز شروع نشده":"هنوز گفت‌وگویی شروع نشده"}</b></div>):<Feedback
            title={
              query
                ? "پیامی پیدا نشد"
                : filter === "pinned" ? "هنوز پیامی سنجاق نشده"
                : filter === "media" ? "فایلی ارسال نشده"
                : channel === "exam" ? "گفت‌وگوی آزمون"
                : "هنوز پیامی ثبت نشده"
            }
            body={
              query
                ? "واژهٔ کوتاه‌تری را امتحان کن."
                : filter === "pinned" ? "پیام‌های سنجاق‌شده را اینجا می‌بینی."
                  : filter === "media" ? "پیوست‌های گفت‌وگو اینجا جمع می‌شوند."
                  : "گفت‌وگو را از پایین صفحه ادامه بده."
            }
          />
        )}
        {(mobileChat&&finding&&!query.trim()?[]:filtered).map((e, i) => (
          <Fragment key={e._id}>
            {!focusedMobile && (!i || dayLabel(filtered[i - 1].at) !== dayLabel(e.at)) && (
                <small className="chatDay">{dayLabel(e.at)}</small>
              )}
            <article
              className={
                "panel bubbleMsg " +
                (e.author === (coach ? ctx.s.coach : ctx.s.student)
                  ? "own "
                  : "") +
                (e.pinned ? "pinned " : "") +
                e.kind
              }
              key={e._id}
              data-chat-id={e._id} tabIndex={-1}
            >
              <b>
                {e.pinned ? "سنجاق‌شده · " : ""}
                {e.kind === "message"
                  ? coach ? (e.author === ctx.s.coach ? "من" : "دانش‌آموز") : (e.author === ctx.s.student ? "من" : "مشاور")
                  : e.kind === "meeting"
                    ? "جلسهٔ ثبت‌شده"
                    : kinds[e.kind] + " • " + (e.author === ctx.s.student ? "دانش‌آموز" : "مشاور")}
              </b>{" "}
              <small className="chatTime">{focusedMobile&&dayLabel(e.at)+" · "}{e.kind==="meeting" ? (e.date ? stamp(e.date) : "زمان ثبت نشده") : timeOnly(e.date || e.at)}</small>
              {e.reply && <blockquote><button type="button" onClick={()=>locate(e.reply!)}>{excerpt(e.reply)}</button></blockquote>}
              {e.kind === "private" ? <NoteText body={e.body} /> :
                !(e.media && ["فایل پیوست", "پیام صوتی"].includes(e.body)) && <p>{displayMessage(e.body)}</p>}
              {e.media && <Attachment e={e} ctx={ctx} mobileStudent={mobileChat} />}
              {(filter||focusedMobile) && <button className="chatSource" onClick={()=>locate(e._id)}>رفتن به پیام</button>}
              {!focusedMobile && channel==="all" && e.kind==="meeting" && <button className="chatSource" onClick={()=>changeChannel("meeting")}>دیدن جلسه‌ها</button>}
              {!focusedMobile && channel==="all" && (e.kind==="analysis" || e.kind==="exam") &&
                <button className="chatSource" onClick={()=>changeChannel("exam")}>گفت‌وگوی آزمون</button>}
              {!focusedMobile && ["message", "exam", "analysis", "meeting"].includes(e.kind) && (
                <div className="row">
                  {mobileCoach&&e.kind==="message"?<details className="chatActionMenu" onKeyDown={ev=>{if(ev.key==="Escape"){ev.currentTarget.open=false;ev.currentTarget.querySelector("summary")?.focus();}}}>
                    <summary aria-label="عملیات پیام"><MenuDotsIcon aria-hidden="true"/></summary><div>
                    <button type="button" onClick={ev=>{ev.currentTarget.closest("details")!.open=false;replyTo(e._id);}}>پاسخ</button>
                    <button type="button" onClick={ev=>{ev.currentTarget.closest("details")!.open=false;api("live/"+ctx.s.student+"/pin",{key:e._id,pinned:!e.pinned}).then(reload).catch(e=>ctx.notify(e.message));}}>{e.pinned?"لغو سنجاق":"سنجاق"}</button></div>
                  </details>:<button
                    onClick={() => replyTo(e._id)}
                    aria-label={mobileChat?"پاسخ":undefined}
                    className={mobileChat?"mobileMessageReply":undefined}
                  >
                    {mobileChat?<ChatSquareReplayIcon aria-hidden="true"/>:"پاسخ"}
                  </button>}
                  {coach && !mobileCoach && e.kind === "message" ? (
                    <button
                      onClick={() =>
                        api("live/" + ctx.s.student + "/pin", {
                          key: e._id,
                          pinned: !e.pinned,
                        })
                          .then(reload)
                          .catch((e) => ctx.notify(e.message))
                      }
                    >
                      {e.pinned ? "لغو سنجاق" : "سنجاق"}
                    </button>
                  ) : (
                    null
                  )}
                  {e.author === (coach ? ctx.s.coach : ctx.s.student) && (
                    <span
                      className={"seenMark" + (e.seen ? " read" : "")}
                      role="img"
                      title={e.seen ? "خوانده شده" : "ارسال شده"}
                      aria-label={e.seen ? "خوانده شده" : "ارسال شده"}
                    >
                      {e.seen ? (
                        <CheckReadIcon aria-hidden="true" />
                      ) : (
                        <CheckIcon aria-hidden="true" />
                      )}
                    </span>
                  )}
                </div>
              )}
            </article>
          </Fragment>
        ))}
  </>);
  const threadNotices = (<>
      {scroll.away && (
        <button type="button" className="newMessages" onClick={scroll.jumpToBottom}>
          پیام‌های جدید ↓
        </button>
      )}
      {mobileChat&&sendPending&&<div className="chatRefreshNotice" role="status">در حال ارسال پیام…</div>}
      {mobileChat&&sendUnknown&&<div className="chatRefreshNotice chatUnknownNotice" role="alert"><p>ارسال پیام تأیید نشد. پیش از ارسال مجدد، وضعیت گفت‌وگو را بررسی کن.</p><button type="button" disabled={messageRefreshing} onClick={checkUnknown}>به‌روزرسانی گفت‌وگو</button><button type="button" disabled={messageRefreshing} onClick={async()=>{if(await askUser("کنار گذاشتن پیش‌نویس","نتیجه ارسال هنوز تأیید نشده است. متن پیش‌نویس پاک می‌شود.","پاک کردن پیش‌نویس")){if(attempted.current){const a=attempted.current;setDrafts(current=>current[a.kind]===a.body?{...current,[a.kind]:""}:current)}attempted.current=undefined;setSendUnknown(false)}}}>کنار گذاشتن پیش‌نویس</button></div>}
      {messageStale && (
        <div className="panel stack chatRefreshNotice" role="status" aria-busy={messageRefreshing}>
          <strong>ارسال تأیید شد؛ نمایش پیام‌ها هنوز به‌روز نیست.</strong>
          <small>پیام را دوباره نفرست. برای دیدن آن، گفت‌وگو را به‌روزرسانی کن.</small>
          <button type="button" disabled={messageRefreshing} onClick={async () => {
            if (messageRefreshingRef.current) return;
            messageRefreshingRef.current = true;
            setMessageRefreshing(true);
            try { await reload(); markMessageStale(false); }
            catch { ctx.notify("دریافت پیام‌ها هنوز انجام نشد."); }
            finally { messageRefreshingRef.current = false; setMessageRefreshing(false); }
          }}>{messageRefreshing ? "در حال دریافت…" : "به‌روزرسانی گفت‌وگو"}</button>
        </div>
      )}
  </>);
  return (
    <div ref={conversationRef} data-room={channel} className={"coachFlow conversation" + (coach ? " coachConversation" : " studentConversation")+(mobileChat?" studentMobileConversation":"")+(focusedMobile?" mobileChatFocused":"")+(studentLayout.desktop&&!coach?" desktopChat":"")}>
          {focusedMobile ? <div className="mobileChatFocusHead">
            {!sharedChatBack&&<button type="button" className="chatTool mobileChatBack" aria-label={finding?"بستن جست‌وجو":"بازگشت به گفت‌وگو"} onClick={closeFocused}><AltArrowRightIcon aria-hidden="true"/></button>}
            {finding?<input ref={searchInput} className="chatSearch" type="search" dir="rtl" aria-label={channel==="meeting"?"جست‌وجو در جلسه‌ها":channel==="private"?"جست‌وجو در یادداشت‌ها":"جست‌وجو در پیام‌ها"} placeholder="جست‌وجو…" value={query} onChange={e=>changeQuery(e.target.value)} onKeyDown={e=>{if(e.key==="Escape"){e.preventDefault();closeFocused();}}}/>:!sharedChatBack?<h3>{filter==="media"?"فایل‌ها":"سنجاق‌ها"}</h3>:null}
            {!finding&&<small role="status">{fa(filtered.length)} {filter==="media"?"فایل":"پیام"}</small>}
          </div> : <div className="flowHead">
            {finding ? (
              <input ref={searchInput} className="chatSearch" type="search" dir="rtl"
                aria-label={channel === "meeting" ? "جست‌وجو در جلسه‌ها" : channel === "private" ? "جست‌وجو در یادداشت‌ها" : "جست‌وجو در پیام‌ها"}
                placeholder={channel === "private" ? "جست‌وجو در یادداشت‌ها" : "جست‌وجو در همین بخش"}
                value={query} onChange={e=>changeQuery(e.target.value)}
                onKeyDown={e=>{if(e.key==="Escape"){e.preventDefault();scroll.remember();search("");find(false);requestAnimationFrame(()=>searchToggle.current?.focus({preventScroll:true}));}}}/>
            ) : <div className="row">
              <span className="chatAvatar">
                <ClayAvatar path={coach?ctx.s.avatarPath:ctx.s.coachAvatarPath} name={conversationName}/>
              </span>
              <div>
                {mobileCoach?<button type="button" ref={pickerButton} className="chatIdentity" aria-label="انتخاب دانش‌آموز" aria-expanded={picker} onClick={()=>setPicker(!picker)}><h3>{ctx.s.name}</h3><AltArrowDownIcon aria-hidden="true"/></button>:<h3 title={conversationName}>{conversationName}</h3>}
                {coach && channel === "private" && <small>فقط برای مشاور</small>}
              </div>
            </div>}
            {!finding && channel === "all" && ([
              ["pinned", "سنجاق‌ها", PinIcon], ["media", "فایل‌ها", PaperclipIcon],
            ] as const).map(([id,title,Icon]) => (
              <button type="button" className="chatTool" key={id} title={title} aria-label={title}
                aria-pressed={filter===id} onClick={()=>changeChannel("all",filter===id ? "" : id)}>
                <Icon aria-hidden="true"/>{studentLayout.desktop&&!coach&&<span>{title}</span>}
              </button>
            ))}
            <button type="button" className="chatTool" ref={searchToggle} aria-expanded={finding}
              aria-label={finding ? "بستن جست‌وجو" : "جست‌وجو"} title={finding ? "بستن جست‌وجو" : "جست‌وجو"}
              onClick={()=>{setPicker(false);scroll.remember();find(!finding);search("");}}>
              {finding ? <CloseIcon/> : <MagnifierIcon/>}{studentLayout.desktop&&!coach&&<span>{finding?"بستن":"جست‌وجو"}</span>}
            </button>
          </div>}
          {mobileCoach&&picker&&!focusedMobile&&<div className="chatCasePicker" role="group" aria-label="دانش‌آموزان" onKeyDown={e=>{if(e.key==="Escape"){setPicker(false);pickerButton.current?.focus();}}}><b>انتخاب دانش‌آموز</b>{ctx.students.map(st=><button type="button" key={st.student} aria-current={st.student===ctx.s.student} onClick={async()=>{if(st.student!==ctx.s.student){if(recording||sendPending||sendUnknown||conversationRef.current?.querySelector(".mediaAccessory")){ctx.notify("ابتدا وضعیت پیام فعلی را مشخص کن.");return;}if((Object.values(drafts).some(x=>x.trim())||conversationRef.current?.querySelector<HTMLTextAreaElement>(".sessionForm textarea")?.value.trim())&&!await askUser("تغییر دانش‌آموز","پیش‌نویس این پرونده پاک می‌شود.","تغییر دانش‌آموز"))return;ctx.switchStudent(st.student);}setPicker(false);pickerButton.current?.focus();}}><span><strong>{st.name}</strong><small>{studentDisplay(st).grade} · <bdi>{studentDisplay(st).reference}</bdi></small></span>{st.student===ctx.s.student&&<small>انتخاب‌شده</small>}</button>)}</div>}
          {!focusedMobile && <nav className="flowNav" aria-label="فیلتر پیام‌ها">
            {modes.map(([id,title])=>
              <button type="button" key={id} aria-pressed={id===channel} onClick={()=>changeChannel(id)}>
                {id==="private" && <LockKeyholeIcon aria-hidden="true"/>}{title}
              </button>
            )}
          </nav>}
      {focusedMobile&&finding&&query.trim()&&filtered.length>0&&<small className="mobileChatResultCount" role="status">{fa(filtered.length)} {channel==="meeting"?"جلسه":"پیام"}</small>}
      {channel === "all" && !filter && !focusedMobile && pin && (
        <div className="pinnedPreview">
          <button type="button" onClick={() => mobileChat?changeChannel("all","pinned"):locate(pin._id)} title={mobileChat?"نمایش سنجاق‌ها":"رفتن به پیام سنجاق‌شده"}>
            <PinIcon aria-hidden="true"/>
            <span><strong>{mobileChat?"سنجاق‌شده":"پیام سنجاق‌شده"}</strong><span>{pin.media ? attachmentLabel(pin.mime) : pin.body}</span></span>{mobileChat&&<AltArrowLeftIcon aria-hidden="true"/>}
          </button>
          {pins.length > 1 && <button type="button" aria-label="سنجاق بعدی"
            onClick={() => setPinIndex(i => (i + 1) % pins.length)}>
            {fa(pinIndex % pins.length + 1)} از {fa(pins.length)} <AltArrowDownIcon aria-hidden="true"/>
          </button>}
        </div>
      )}
      {filter && !focusedMobile && <button className="chatFilter" onClick={()=>changeChannel("all")}>
        <CloseIcon aria-hidden="true"/>{filter==="media" ? "فایل‌ها" : "سنجاق‌ها"} · {fa(filtered.length)}
        <small>نمایش همه</small>
      </button>}
      {channel==="exam" && !focusedMobile && <button className="chatFilter" onClick={ctx.openExam}>
        <ClipboardCheckIcon/>کارنامه و تحلیل آزمون <AltArrowLeftIcon/>
      </button>}
      {sessionVisited && <Suspense fallback={channel === "meeting" ? <div role="status">در حال بارگذاری جلسه‌ها…</div> : null}>
        <ChatSessions key={ctx.s.student} ctx={ctx} events={channel==="meeting" ? filtered : data.events.filter(e=>e.kind==="meeting")}
          query={channel==="meeting" ? query : ""} visible={channel==="meeting"} reply={replyTo} mobileStudent={mobileChat}
          resetSearch={() => { search(""); find(false); }} />
      </Suspense>}
      {channel !== "meeting" && (
        <div className="chatThreadFrame">
      <div
        className="thread stack"
        ref={scroll.log}
        role="log"
        aria-label={channel === "private" ? "یادداشت‌های خصوصی" : "پیام‌ها"}
        onScroll={scroll.onScroll}
      >
          <div className="chatItems" key={filter||channel} ref={scroll.content}>{threadContents}</div>
      </div>
          {threadNotices}
        </div>
      )}
      {channel !== "meeting" && (
        <article
          className={"panel compose " + (kind === "private" ? "private" : "")}
          data-compose-kind={kind}
          hidden={focusedMobile&&!recording}
        >
          {kind === "private" && !body && (
            <div className="notePrompts" role="group" aria-label="شروع یادداشت">
              {["پیگیری بعدی", "نکتهٔ جلسه", "هدف هفته"].map(title =>
                <button key={title} type="button" onClick={() => { write(title + "\n"); focusComposer(); }}>{title}</button>
              )}
            </div>
          )}
          <Form
            key={kind}
            scrollError={false} disabled={mobileChat&&(sendPending||sendUnknown)}
            label={
              kind === "private"
                ? "ذخیرهٔ یادداشت"
                : kind === "analysis" ? "ارسال تحلیل" : "ارسال"
            }
            icon={kind === "message" || mobileChat&&kind!=="private" ? <SendSquareIcon /> : undefined}
            save={async (v) => {
              if (!v.body.trim()) throw Error("متن را وارد کن");
              if(mobileChat&&sendUnknown)return;
              const payload={kind,body:v.body,reply:kind!=="private"&&reply?reply:undefined};
              if(mobileChat){attempted.current={...payload,ids:new Set(data.events.map(e=>e._id))};setSendPending(true)}
              try{await api(base+"/event",payload)}catch(e){if(!mobileChat||((e as {status?:number}).status||0)>=400&&((e as {status?:number}).status||0)<500){attempted.current=undefined;throw e;}setSendUnknown(true);return}finally{setSendPending(false)}
              attempted.current=undefined;
              scroll.remember();
              ctx.notify(
                kind === "private" ? "یادداشت خصوصی ذخیره شد" : "ارسال شد",
              );
              if (filter) setFilter("");
              if (query) { search(""); find(false); }
              respond("");
              setDrafts(current => current[kind] === v.body ? {...current, [kind]: ""} : current);
              try { await reload(); markMessageStale(false); }
              catch { markMessageStale(true); }
            }}
          >
            <div className="composeTop">
              {kind !== "private" && reply && (
                <button type="button" className="chatReplyChip" aria-label={mobileChat ? "لغو پاسخ به " + excerpt(reply) : undefined} onClick={() => { respond(""); if(mobileChat) focusComposer(); }}>
                  <span aria-hidden="true" className={mobileChat ? "studentReplyCancel" : undefined}>{mobileChat ? "لغو" : "×"}</span> <span>پاسخ به {excerpt(reply)}</span>
                </button>
              )}
              {coach && kind === "message" && (
                <details ref={cannedReplies} className="canned" onToggle={event=>{if(event.currentTarget.open && event.currentTarget.closest("form")?.querySelector(".mediaAccessory"))event.currentTarget.open=false;}}>
                  <summary>پاسخ‌های آماده</summary>
                  <div className="row">
                    {[
                      "گزارشت رو دیدم، خسته نباشی!",
                      "لطفاً گزارش امروز رو تکمیل کن.",
                      "برای جلسه چه ساعتی آزادی؟",
                    ].map((x) => (
                      <button
                        type="button"
                        key={x}
                        onClick={async (e) => {
                          const details=e.currentTarget.closest("details")!;
                          if(body.trim()&&body!==x&&!await askUser("جایگزینی پیش‌نویس","متن فعلی با پاسخ آماده جایگزین می‌شود.","جایگزینی"))return;
                          write(x);
                          details.open = false;
                          focusComposer();
                        }}
                      >
                        {x}
                      </button>
                    ))}
                  </div>
                </details>
              )}
              {kind === "private" && (
                <small><LockKeyholeIcon aria-hidden="true"/> فقط برای شما · {fa(body.length)} از ۲۰۰۰</small>
              )}
            </div>
            <label>
              <span className="sr-only">{kinds[kind]}</span>
              <textarea
                placeholder={
                  kind === "message" ? "پیامت رو بنویس…"
                    : kind === "private" ? "نکته‌ای برای پیگیری بعدی…"
                    : coach ? "تحلیل آزمون را بنویس…" : "نتیجه یا سؤال آزمون…"
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.ctrlKey || e.metaKey))
                    e.currentTarget.form?.requestSubmit();
                }}
                rows={kind==="message"||mobileChat?1:2}
                id="composer"
                ref={composer}
                dir="rtl"
                className={kind === "analysis" ? "analysisText" : undefined}
                name="body"
                value={body}
                onChange={(e) => write(e.target.value)}
                required
                maxLength={2000}
              />
            </label>
            {kind === "message" && <Media key={ctx.s.student} ctx={ctx} mobileStudent={mobileChat} onRecordingChange={setRecording} onAccessoryOpen={()=>{if(cannedReplies.current)cannedReplies.current.open=false;}} />}
          </Form>
        </article>
      )}
    </div>
  );
}

function NoteText({body}: {body: string}) {
  const [title, ...lines] = body.split("\n");
  const content = lines.join("\n").trim();
  if (!content || !title.trim() || title.length > 70) return <p>{body}</p>;
  return <details className="noteText" open>
    <summary>{title}</summary>
    <p>{content}</p>
  </details>;
}
