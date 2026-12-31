import {useMobilePageBack} from "./MobilePageBack";
import {SupportAdminInbox} from "./SupportInbox";
import {NativeAnnouncementsAdmin} from "./NativeAnnouncements";
import { confirmedCoachRoster, coachServiceFields, coachFieldText } from "../coachRoster";
import { TaskPage } from "./Navigation";
import { RefreshIcon, ClockCircleIcon, Tuning2Icon, HomeSmileIcon, MenuDotsIcon, BellIcon, ClipboardCheckIcon, AltArrowRightIcon } from "@solar-icons/react/bold-duotone";
import { Invoice } from "./Invoice";
import { useEffect, useRef, useState } from "react";
import {
  GraphUpIcon,
  UsersGroupRoundedIcon,
  Book2Icon,
  WalletIcon,
  PenIcon,
  ArrowLeftIcon,
  ShieldCheckIcon,
} from "@solar-icons/react/bold-duotone";
import { api, fa, digits, Field, Form } from "./ui";
import { lazy, Suspense } from "react";
const FinanceHub = lazy(() =>
  import("./FinanceHub").then(({ FinanceHub }) => ({ default: FinanceHub })),
);
import { Office } from "./Office";
import { Library } from "./Exams";
import { Student, Coach } from "./types";
import {
  AdminData,
  AdminStudent,
  Order,
  Tier,
  tiers,
  totals,
  date,
  orderState,
  paymentReferences,
  normalize,
} from "./adminData";
import {
  deriveLifecycle,
  lifecycleLabels,
  type LifecycleStatus,
  followUpLifecycleStatuses,
} from "../studentLifecycle";
import { summarizeRegisteredCapacity } from "../registeredCapacity";
import { enrollmentSnapshot } from "../enrollmentSnapshot";
import { repeatPositivePurchases } from "../serviceMilestoneSnapshot";
import { normalizeAdminSection } from "../deskRoute";
import { COACH_FIELDS } from "../coachPublicProfile";
import { publicCoachProfileHref } from "../publicCoach";
import { finishAdminWrite } from "../adminWriteOutcome";
import { askUser } from "./Prompt";
import { emptyRosterFilters, matchesRosterFilters } from "../adminRosterFilters";
import { savedOfferPricing } from "../api/launchPricing";
import "./admin.css";
import "./adminMobile.css";
import {AdminActivity} from "./AdminActivity";
import { AdminPurchaseReview } from "./AdminPurchaseReview";
const SaieKnowledgeAdmin=lazy(()=>import("./SaieKnowledgeAdmin").then(m=>({default:m.SaieKnowledgeAdmin})));
const tabs = [
  "نمای کلی",
  "دانش‌آموزان",
  "مشاوران",
  "امور مالی",
  "منابع و آزمون‌ها",
];
const icons = [
  GraphUpIcon,
  UsersGroupRoundedIcon,
  ShieldCheckIcon,
  WalletIcon,
  Book2Icon,
];
const names = Object.keys(tiers) as Tier[];
const money = (n: number) => fa(n) + " تومان";

type LifecycleRow = {
  student: string;
  name: string;
  profile?: AdminStudent;
  registeredAt?: string;
  lifecycle: ReturnType<typeof deriveLifecycle<Order>>;
};

type Action =
  | { kind: "student" | "grant"; s: Student }
  | { kind: "coach"; c?: Coach }
  | { kind: "order"; o: Order }
  | { kind: "offer" };
async function fetchAdmin() {
  const [info, ledger, stats] = await Promise.all([
    api("admin/overview"),
    api("admin/finance"),
    api("admin/insights"),
  ]);
  let before = ledger.next;
  const orders: Order[] = ledger.orders;
  while (before) {
    const page = await api("admin/finance?before=" + before);
    orders.push(...page.orders);
    before = page.next;
  }
  return {
    ...info,
    orders: orders.sort((a, b) => Date.parse(b.at) - Date.parse(a.at)),
    offers: ledger.offers,
    stats,
  } as AdminData;
}
export function Admin({ economy }: { economy: boolean }) {
  const [data, set] = useState<AdminData>(),
    [message, notify] = useState(""),
    [error, fail] = useState(""),
    [saveNotice, setSaveNotice] = useState(""),
    [gate, ask] = useState(false),
    [busy, wait] = useState(false);
  const timer = useRef<number>();
  async function load(): Promise<boolean> {
    wait(true);
    fail("");
    ask(false);
    try {
      const f = await api("auth/admin-session");
      if (!f.verified) {
        set(undefined);
        if (!f.configured) fail("کلید تأیید مدیر روی سرور تنظیم نشده است.");
        else ask(true);
        return false;
      }
      window.clearTimeout(timer.current);
      if (typeof f.remaining === "number")
        timer.current = window.setTimeout(() => {
          set(undefined);
          ask(true);
        }, f.remaining * 1000);
      set(await fetchAdmin());
      setSaveNotice("");
      return true;
    } catch (e) {
      set(undefined);
      fail((e as Error).message);
      return false;
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    load();
    return () => window.clearTimeout(timer.current);
  }, []);
  useEffect(() => {
    if (message) {
      const t = setTimeout(() => notify(""), 3400);
      return () => clearTimeout(t);
    }
  }, [message]);
  if (!data)
    return (
      <section className="panel stack adminLogin">
        <h2>مدیریت سمپا مشاوره</h2>
        {saveNotice && <p role="status">{saveNotice}</p>}
        {gate ? (
          <Form
            label="تأیید"
            save={async (v) => {
              await api("auth/admin-session", { code: digits(v.code) });
              await load();
            }}
          >
            <Field name="code" label="کد دومرحله‌ای" max={6} />
          </Form>
        ) : error ? (
          <>
            <p role="alert">{error}</p>
            <button onClick={load}>تلاش مجدد</button>
          </>
        ) : (
          <p role="status">دریافت اطلاعات…</p>
        )}
      </section>
    );
  return (
    <>
      <Console
        economy={economy}
        data={data}
        busy={busy}
        reload={load}
        notify={notify}
        setSaveNotice={setSaveNotice}
      />
      {saveNotice && <p role="status" className="panel">{saveNotice}</p>}
      {message && (
        <div role="status" className="toast">
          {message}
        </div>
      )}
    </>
  );
}
function Console({
  economy,
  data,
  busy,
  reload,
  notify,
  setSaveNotice,
}: {
  economy: boolean;
  data: AdminData;
  busy: boolean;
  reload: () => Promise<boolean>;
  setSaveNotice: (msg: string) => void;
  notify: (msg: string) => void;
}) {
  const { cases, coaches, orders, offers, stats } = data;
  const [mobile,setMobile]=useState(()=>matchMedia("(max-width:767px)").matches);
  useEffect(()=>{const q=matchMedia("(max-width:767px)"),sync=()=>setMobile(q.matches);q.addEventListener("change",sync);return()=>q.removeEventListener("change",sync)},[]);
  const [tool,setTool]=useState("");
  const toolBackRef=useRef<HTMLButtonElement>(null),lastTool=useRef("");
  useEffect(()=>{if(tool){lastTool.current=tool;const frame=requestAnimationFrame(()=>{(toolBackRef.current||document.querySelector<HTMLButtonElement>(".sampa-page-back"))?.focus({preventScroll:true});});return()=>cancelAnimationFrame(frame);}else if(lastTool.current){const previous=lastTool.current;lastTool.current="";document.querySelector<HTMLElement>(`.adminToolList button[data-tool="${previous}"]`)?.focus({preventScroll:true});}},[tool]);
  const [desktopActivity,setDesktopActivity]=useState(false);
  const tools=[{id:"activity",label:"فعالیت‌های مجموعه",hint:"",Icon:ClockCircleIcon},{id:"support",label:"درخواست‌های پشتیبانی",hint:"سوابق مدیریت",Icon:ClipboardCheckIcon},{id:"announcements",label:"اطلاعیه‌ها",hint:"",Icon:BellIcon},{id:"library",label:"منابع و بانک آزمون",hint:"",Icon:Book2Icon},{id:"knowledge",label:"پایگاه دانش",hint:"نسخه‌ها و بازبینی",Icon:ShieldCheckIcon},{id:"template",label:"قالب برنامه‌ساز",hint:"",Icon:PenIcon}];
  const [tab, go] = useState<number>(() => normalizeAdminSection(history.state?.section)),
    [filter, setFilter] = useState(""),
    [rosterFilters, setRosterFilters] = useState(emptyRosterFilters),
    [rosterFilterOpen,setRosterFilterOpen] = useState(false),
    [q, search] = useState(""),
    [action, edit] = useState<Action>(),
    [tier, plan] = useState<Tier>("base"),
    [limit, more] = useState(20);
  const coach = new Map(coaches.map((c) => [c.uid, c]));
  const who = (id: string) => coach.get(id)?.name || "بدون مشاور";
  const count = (c: Coach) => cases.filter((s) => s.coach === c.uid).length;
  const free = (c: Coach) =>
    c.active ? Math.max(0, c.capacity - count(c)) : 0;
  const enabled = coaches.filter((c) => c.active);
  const registeredCapacity = summarizeRegisteredCapacity(coaches, cases);
  const activeCoachIds = new Set(enabled.map((c) => c.uid));
  const now = Date.now();
  const ordersByStudent = new Map<string, Order[]>();
  for (const order of orders) {
    const group = ordersByStudent.get(order.student);
    if (group) group.push(order);
    else ordersByStudent.set(order.student, [order]);
  }
  const caseIds = new Set(cases.map((s) => s.student));
  const accountRows = (data.registeredAccounts || []).filter((account) => !caseIds.has(account.student));
  const lifecycleRows: LifecycleRow[] = [
    ...cases.map((profile) => ({
      student: profile.student,
      name: profile.name,
      profile,
      registeredAt: profile.registeredAt,
      lifecycle: deriveLifecycle(
        profile, !!profile.accountBlocked, ordersByStudent.get(profile.student) || [],
        activeCoachIds, now,
      ),
    })),
    ...accountRows.map((account) => ({
      student: account.student,
      name: account.name,
      registeredAt: account.registeredAt,
      lifecycle: deriveLifecycle(
        undefined, account.blocked, ordersByStudent.get(account.student) || [],
        activeCoachIds, now,
      ),
    })),
  ];
  const student = new Map(lifecycleRows.map((row) => [row.student, row]));
  const selectedLifecycle=action?.kind==="student"?student.get(action.s.student)?.lifecycle:undefined;
  const enrollment = enrollmentSnapshot(lifecycleRows, orders);
  const intake = lifecycleRows.filter((row) => followUpLifecycleStatuses.has(row.lifecycle.status));
  const price = offers.find((p) => p.tier === tier);
  const savedPrice = savedOfferPricing(price);
  const matches = (...parts: string[]) =>
    normalize(parts.join(" ")).includes(normalize(q));
  const renew = new Set(
    lifecycleRows
      .filter((row) => {
        const at = row.lifecycle.billing.lastExpiry;
        return at !== null && at > now && at <= now + 7 * 86400000;
      })
      .map((row) => row.student),
  );
  const roster = lifecycleRows.filter(
    (row) =>
      matches(row.name, row.profile?.grade || "", who(row.profile?.coach || ""), row.student) &&
      matchesRosterFilters({
        status: row.lifecycle.status, billing: row.lifecycle.billing.status,
        coach: row.profile?.coach, grade: row.profile?.grade,
        registeredAt: row.registeredAt, nearRenewal: renew.has(row.student),
      }, {...rosterFilters,status:filter}, now),
  );
  const gradeOptions = [...new Set(lifecycleRows.map(r=>r.profile?.grade).filter((g):g is string=>!!g))].sort();
  const billingOptions = [
    ["active-paid","اشتراک فعال پرداخت‌شده"], ["active-grant","اشتراک فعال رایگان"],
    ["pending","در انتظار پرداخت"], ["expired","پایان‌یافته"], ["none","بدون اشتراک"], ["review","نیازمند بررسی"]
  ];
  const verifiedFields=(c:Coach)=>coachFieldText(coachServiceFields(c.name,c.publicProfile?.fields));
  const staff = coaches.filter(
    (c) =>
      matches(c.name, c.email, c.bio, mobile?verifiedFields(c):"") &&
      (!filter ||
        (filter === "فعال"
          ? c.active
          : filter === "غیرفعال"
            ? !c.active
            : c.publicEligible === true && free(c) > 0)),
  );
  const sum = totals(orders);
  const income = names.map(
    (t) => totals(orders.filter((o) => o.tier === t)).income,
  );
  const slices = income.map((v) => (sum.income ? (100 * v) / sum.income : 0));
  const nav = (i: number, f = "", push = true) => {
    if (push && i !== tab)
      history.pushState({ ...history.state, section: i, adminTool:"" }, "");
    go(i);
    setTool("");
    if(mobile&&i!==tab)window.scrollTo({top:0,behavior:"instant"});
    search("");
    setFilter(i === 1 && coach.has(f) ? "" : f);
    setRosterFilters({...emptyRosterFilters,coach:i === 1 && coach.has(f) ? f : ""});
    setRosterFilterOpen(false);
    more(20);
    edit(undefined);
  };
  function openTool(id:string){history.pushState({...history.state,section:4,adminTool:id},"");setTool(id);window.scrollTo({top:0,behavior:"instant"});}
  function backTool(){if(history.state?.adminTool===tool)history.back();else setTool("");}
  useEffect(() => {
    const back = (e: PopStateEvent) => {
      if (e.state?.page === "مدیریت") {nav(normalizeAdminSection(e.state.section), "", false);if(e.state.section===4&&tools.some(t=>t.id===e.state.adminTool))setTool(e.state.adminTool);}
    };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, [tab,mobile]);
  useEffect(() => {
    const button = document.querySelector<HTMLElement>(
      ".adminTabs button[aria-current]",
    );
    if (button && button.getBoundingClientRect().top < 0)
      button.scrollIntoView({ block: "start" });
  }, [tab]);
  const close = () => edit(undefined);
  const writeInFlight = useRef(false);
  async function save(path: string, v: object) {
    if (writeInFlight.current) throw Error("در حال ثبت تغییر قبلی هستیم.");
    writeInFlight.current = true;
    try {
      const result = await finishAdminWrite(
        () => api("admin/" + path, v),
        close,
        reload,
      );
      if (result === "stale") {
        setSaveNotice("تغییر ثبت شد، اما دریافت وضعیت جدید ممکن نبود. فقط اطلاعات را دوباره دریافت کنید؛ عملیات را تکرار نکنید.");
      } else {
        notify("تغییر ثبت شد.");
      }
    } finally {
      writeInFlight.current = false;
    }
  }
  const rosterHasFilters=!!(q||filter||Object.values(rosterFilters).some(Boolean));
  const activeRosterFilters=(filter?1:0)+Object.entries(rosterFilters).filter(([key,value])=>key!=="status"&&!!value).length;
  const shortLifecycle:Record<LifecycleStatus,string>={registered:"ثبت‌نام‌شده","payment-pending":"پرداخت تأییدنشده","paid-profile-pending":"پرونده ناقص","profile-incomplete":"پرونده ناقص","subscribed-awaiting-counselor":"منتظر مشاور","profile-awaiting-counselor":"منتظر مشاور","assigned-no-subscription":"بدون اشتراک فعال",active:"فعال",expired:"پایان اشتراک",review:"نیازمند بررسی",blocked:"مسدود",archived:"بایگانی"};
  function people(rows: LifecycleRow[]) {
    return rows.map((row) => {
      const profile = row.profile;
      const { billing, status } = row.lifecycle;
      const current = billing.current;
      const billingLabel = current
        ? tiers[current.tier] + " تا " + date(current.until!) +
          (billing.status === "active-grant" ? " · رایگان" : "")
        : billing.status === "pending" ? "پرداخت تأیید نشده"
          : billing.status === "expired" ? "اعتبار پایان یافته"
            : billing.status === "review" ? "اعتبار نیازمند بررسی"
              : "بدون اشتراک فعال";
      const content = (
        <>
          <span className="person adminStudentIdentity">
            <i>{row.name.slice(0, 1)}</i>
            <span>
              <b>{row.name}</b>
              <small>{profile ? profile.grade || "پایه ثبت نشده" : "حساب بدون پرونده"}</small>
              {!profile && row.registeredAt && <small>ثبت‌نام {date(row.registeredAt)}</small>}
            </span>
          </span>
          <span className="adminStudentCoach">
            {!profile ? "هنوز پرونده‌ای ثبت نشده"
              : profile.coach ? who(profile.coach)
                : profile.preferred ? "درخواست " + who(profile.preferred)
                  : "بدون مشاور"}
          </span>
          <span className="adminStudentBilling">{billingLabel}</span>
          <span className={"chip adminStudentStatus " + (status === "active" ? "ok" : status === "registered" || status === "archived" ? "" : "warn")}>
            <span className="adminStatusFull">{lifecycleLabels[status]}</span><span className="adminStatusShort" aria-hidden="true">{shortLifecycle[status]}</span>
          </span>
        </>
      );
      // Account-only rows have no case and must not expose assignment/grant actions.
      if (!profile) return (
        <div className="record adminStudentRecord is-account-only" key={row.student}>
          {content}
          <span aria-hidden="true" />
        </div>
      );
      return (
        <button className="record adminStudentRecord" key={row.student} onClick={() => edit({ kind: "student", s: profile })}>
          {content}
          <ArrowLeftIcon />
        </button>
      );
    });
  }
  const filters =
    tab === 1
      ? ["همهٔ پیگیری‌ها", ...Object.values(lifecycleLabels), "نزدیک تمدید"]
      : tab === 2
        ? ["فعال", "غیرفعال", "دارای ظرفیت اسمی"]
        : [];
  const n = tab === 1 ? roster.length : staff.length;
  const metrics = [
    ["حساب و پرونده", lifecycleRows.length],
    ["مشاور فعالِ قابل معرفی", registeredCapacity.eligibleRecordedCoaches],
    ["نیازمند پیگیری", intake.length],
    ["سهم تسویه‌نشده", sum.due],
  ] as const;
  const rosterToolbar=(<><div className="adminRosterToolbar">
                  <input type="search" aria-label="جست‌وجو" placeholder={mobile?"جست‌وجوی دانش‌آموز…":"جست‌وجو…"} value={q} onChange={e=>{search(e.target.value);more(20);}}/>
                  <button type="button" aria-label="فیلترهای دانش‌آموزان" title="فیلترها" aria-expanded={rosterFilterOpen} aria-describedby={mobile&&activeRosterFilters?"adminRosterFilterBadge":undefined} aria-controls="adminRosterFilterPanel" onClick={()=>setRosterFilterOpen(v=>!v)}><Tuning2Icon aria-hidden="true"/>{mobile&&activeRosterFilters>0&&<span id="adminRosterFilterBadge" className="adminFilterBadge" aria-label={fa(activeRosterFilters)+" فیلتر فعال"}>{fa(activeRosterFilters)}</span>}</button>
                </div><div className="filters adminAdvancedRoster" id="adminRosterFilterPanel" hidden={!rosterFilterOpen}>
                  <select aria-label="فیلتر وضعیت" value={filter} onChange={e=>{setFilter(e.target.value);more(20);}}><option value="">همهٔ وضعیت‌ها</option>{filters.map(f=><option key={f}>{f}</option>)}</select>
                  <select aria-label="فیلتر مشاور" value={rosterFilters.coach} onChange={e=>{setRosterFilters(f=>({...f,coach:e.target.value})); more(20);}}><option value="">همهٔ مشاوران</option><option value="unassigned">بدون مشاور</option>{coaches.map(c=><option key={c.uid} value={c.uid}>{c.name}</option>)}</select>
                  <select aria-label="فیلتر پایه و رشته" value={rosterFilters.grade} onChange={e=>{setRosterFilters(f=>({...f,grade:e.target.value}));more(20);}}><option value="">همهٔ پایه‌ها و رشته‌ها</option><option value="unknown">ثبت نشده</option>{gradeOptions.map(g=><option key={g} value={g}>{g}</option>)}</select>
                  <select aria-label="فیلتر وضعیت پرداخت" value={rosterFilters.billing} onChange={e=>{setRosterFilters(f=>({...f,billing:e.target.value}));more(20);}}><option value="">همهٔ وضعیت‌های پرداخت</option>{billingOptions.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select>
                  <select aria-label="فیلتر تاریخ ثبت حساب" value={rosterFilters.registered} onChange={e=>{setRosterFilters(f=>({...f,registered:e.target.value}));more(20);}}><option value="">همهٔ تاریخ‌ها</option><option value="7">۷ روز اخیر</option><option value="30">۳۰ روز اخیر</option><option value="unknown">تاریخ نامشخص</option></select>
                </div></>);
  const coachSearch=(<div className="adminCoachSearch"><input type="search" aria-label="جست‌وجو" placeholder="جست‌وجوی مشاور…" value={q} onChange={e=>{search(e.target.value);more(20);}}/>{mobile&&<button type="button" className="primary" aria-label="افزودن مشاور" onClick={()=>edit({kind:"coach"})}>افزودن</button>}</div>);
  const followUpSection=(
<section className={"panel"+(mobile?" adminWorkQueue":"")}>
                <div className="row split">
                  <h2>{mobile?"نیازمند پیگیری":"حساب‌ها و پرونده‌های نیازمند پیگیری"}{mobile&&<span className="adminWorkCount">{fa(intake.length)}</span>}</h2>
                  {(!mobile||intake.length>0)&&<button className="ghost" aria-label={mobile?"همهٔ پیگیری‌ها":undefined} onClick={() => mobile?nav(1,"همهٔ پیگیری‌ها"):nav(1)}>
                    {mobile?"همه":"همهٔ دانش‌آموزان"} <ArrowLeftIcon />
                  </button>}
                </div>
                {intake.length ? (
                  people(intake.slice(0, mobile?2:5))
                ) : (
                  <p>{mobile?"پرونده‌ای نیازمند پیگیری نیست.":"مورد نیازمند پیگیری در این گروه‌بندی دیده نشد."}</p>
                )}
              </section>
  );
  const sharedToolBack=useMobilePageBack(tools.find(t=>t.id===tool)?.label||"ابزارهای مدیریت",backTool,mobile&&tab===4&&!!tool,10,false,"بازگشت به ابزارها");
  return (
    <div className="admin stack" data-section={tab}>
      {mobile&&tab===3&&<div className="adminHero adminMobileTitle"><h1>امور مالی</h1></div>}
      {tab === 3 ? (!mobile&&
        <h1 className="sr-only" aria-live="polite">
          مدیریت مجموعه · {tabs[tab]}
        </h1>
      ) : !sharedToolBack&&(
        <div className="row split adminHero">
          <div>
            <h1>
              {tab===0?"مدیریت مجموعه":mobile&&tab===4?(tools.find(x=>x.id===tool)?.label||"ابزارهای مدیریت"):tabs[tab]}
              <span className="sr-only" aria-live="polite">
                {" "}
                • {tabs[tab]}
              </span>
            </h1>
            {(!mobile||tab===0)&&<small>
              {new Date().toLocaleDateString("fa-IR", {
                dateStyle: "full",
                timeZone: "Asia/Tehran",
              })}
            </small>}
          </div>
          {(!mobile||tab!==4||!tool)&&<button onClick={reload} disabled={busy} aria-label="به‌روزرسانی اطلاعات" className="adminRefresh">
            <RefreshIcon aria-hidden="true"/>
            <span>{busy ? "در حال دریافت…" : "به‌روزرسانی"}</span>
          </button>}
        </div>
      )}
      <div className="adminTabs" role="navigation" aria-label="بخش‌های مدیریت">
        {tabs.map((t, i) => {
          const Icon = icons[i];
          return (
            <button
              key={t}
              aria-current={tab === i ? "page" : undefined}
              aria-label={t}
              onClick={() => nav(i)}
            >
              <Icon aria-hidden="true"/>
              <span className="adminTabFull">{t}</span><span className="adminTabShort" aria-hidden="true">{i===4?"منابع":t}</span>
            </button>
          );
        })}
      </div>
      {mobile&&<nav className="adminCapsule" aria-label="ناوبری مدیریت" style={{"--nav-index":[1,2,0,3,4].indexOf(tab)} as React.CSSProperties}>{[1,2,0,3,4].map(i=>{const Icon=i===0?HomeSmileIcon:i===4?MenuDotsIcon:icons[i];return <button key={i} type="button" aria-current={tab===i?"page":undefined} aria-label={i===4?"ابزارهای مدیریت":tabs[i]} onClick={()=>{if(i===4&&i===tab&&tool)backTool();else if(i!==tab)nav(i);}}><span><Icon aria-hidden="true"/></span><small>{["خانه","دانش‌آموز","مشاوران","مالی","ابزارها"][i]}</small></button>})}</nav>}
      {tab===4&&mobile&&(!tool?<section className="adminToolList" aria-label="ابزارهای مدیریت">{[{title:"مدیریت و ارتباطات",ids:["activity","support","announcements"]},{title:"منابع و آموزش",ids:["library","knowledge","template"]}].map(group=><section className="adminToolGroup" key={group.title}><h2>{group.title}</h2>{tools.filter(t=>group.ids.includes(t.id)).map(({id,label,hint,Icon})=><button type="button" key={id} data-tool={id} onClick={()=>openTool(id)}><span className="adminToolSymbol"><Icon aria-hidden="true"/></span><span><b>{label}</b>{hint&&<small>{hint}</small>}</span><ArrowLeftIcon aria-hidden="true"/></button>)}</section>)}</section>:!sharedToolBack&&<button ref={toolBackRef} className="adminToolBack ghost" onClick={backTool}><AltArrowRightIcon aria-hidden="true"/> بازگشت به ابزارها</button>)}
      {tab===4&&(!mobile||tool==="activity")&&<>{mobile?<AdminActivity actors={[...lifecycleRows.map(r=>({id:r.student,name:r.name,role:"student"})),...coaches.map(c=>({id:c.uid,name:c.name,role:"coach"}))]}/>:<details className="panel" onToggle={e=>setDesktopActivity(e.currentTarget.open)}><summary>فعالیت‌های مجموعه</summary>{desktopActivity&&<AdminActivity actors={[...lifecycleRows.map(r=>({id:r.student,name:r.name,role:"student"})),...coaches.map(c=>({id:c.uid,name:c.name,role:"coach"}))]}/>}</details>}</>}
      {tab === 4 && (!mobile||tool==="announcements") && <NativeAnnouncementsAdmin standalone={mobile}/>}
      {tab===4&&mobile&&tool==="support"&&<><SupportAdminInbox/><Office data={data} tab={0} standalone compactSupport/></>}
      {tab===4&&!mobile&&<><SupportAdminInbox/><Office data={data} tab={tab} compactSupport={mobile}/></>}
      {tab === 3 ? (
        <Suspense fallback={<p role="status">در حال دریافت امور مالی…</p>}>
          <FinanceHub
            key={filter + "-" + q}
            economy={economy}
            orders={orders}
            students={cases}
            admin={{
              data,
              refresh: async () => { await reload(); },
              busy,
              initialQuery: q,
              mobileLayout:mobile,
              settlements: filter === "settlements",
              onOrder: (o) => edit({ kind: "order", o }),
              onOffer: () => edit({ kind: "offer" }),
            }}
          />
        </Suspense>
      ) : tab === 4 ? (
        <>
          {(!mobile||tool==="knowledge")&&<Suspense fallback={<small role="status">در حال آماده‌سازی پایگاه دانش…</small>}><SaieKnowledgeAdmin standalone={mobile}/></Suspense>}
          {(!mobile||tool==="library")&&<Library admin />}
          {(!mobile||tool==="template")&&<details className="panel" open={mobile||undefined}>
            <summary>افزودن قالب سازمانی</summary>
            <Form
              label="انتشار برای همه مشاوران"
              save={async (v, f) => {
                const file = new FormData(f).get("plan") as File;
                if (file.size > 900000) throw Error("حجم زیاد است");
                await api("admin/template", {
                  title: v.title,
                  plan: JSON.parse(await file.text()),
                });
                f.reset();
                notify("قالب به ابزارهای برنامه‌ساز اضافه شد.");
              }}
            >
              <Field name="title" label="عنوان" />
              <label>
                فایل JSON برنامه‌ساز بدون محتوای شخصی
                <input required type="file" name="plan" accept=".json" />
              </label>
            </Form>
          </details>}
        </>
      ) : (
        <>
          {mobile&&tab===0&&followUpSection}
          {tab === 0 ? (
            <div className="metrics adminOverviewMetrics">
              {metrics.map(([label, value], i) => mobile&&i===2?null:(
                <button
                  className="statLink"
                  key={label}
                  onClick={() => {
                    if (i === 0) nav(1);
                    else if (i === 1) nav(2, "فعال");
                    else if (i === 2) nav(1, "همهٔ پیگیری‌ها");
                    else nav(3, "settlements");
                  }}
                >
                  <div className="row split">
                    <small>{label}</small>
                    <span className="symbol">
                      {i === 0 ? (
                        <UsersGroupRoundedIcon />
                      ) : i === 1 ? (
                        <ShieldCheckIcon />
                      ) : i === 2 ? (
                        <ClockCircleIcon />
                      ) : (
                        <WalletIcon />
                      )}
                    </span>
                  </div>
                  <b>
                    {fa(value)} {i === 3 && <small>تومان</small>}
                  </b>
                </button>
              ))}
            </div>
          ) : null}
          {tab === 0 ? (
            <>
              {mobile&&<button className="adminActivityEntry" onClick={()=>{nav(4);openTool("activity");}}><span className="adminToolSymbol"><ClockCircleIcon aria-hidden="true"/></span><span><b>فعالیت‌های اخیر</b></span><ArrowLeftIcon aria-hidden="true"/></button>}
              <section className="panel adminOverviewFoldGroup" aria-label="پیگیری و وضعیت عضویت">
              <Office data={data} tab={tab} compactSupport={mobile}/>
              <details className="panel stack">
                <summary>وضعیت عضویت تا شروع خدمت</summary>
                <small className="adminDensityNote">نمای لحظه‌ای حساب‌ها و پرونده‌ها؛ نه نرخ تبدیل دوره یا کمپین.</small>
                <dl className="adminDensityList">
                {([
                  ["حساب و پرونده متمایز", enrollment.accountsAndCases],
                  ["سابقه پرداخت مثبت تأییدشده", enrollment.everPaid],
                  ["پرونده تکمیل‌شده", enrollment.completeProfiles],
                  ["خرید معتبر · پرونده ناقص", enrollment.waitingProfile],
                  ["پرونده آماده · منتظر مشاور", enrollment.waitingCoach],
                  ["خدمت فعال پرداخت‌شده", enrollment.activePaidService],
                  ["خدمت فعال با اعتبار رایگان", enrollment.activeGrantedService],
                ] as const).map(([label, count]) => (
                  <div key={label}><dt>{label}</dt><dd>{fa(count)}</dd></div>
                ))}</dl>
                <small className="adminDensityNote">دادهٔ متصل‌نشده: اولین برنامه، منشأ جذب و نرخ تمدید.</small>
              </details>
              </section>
              <div className="adminPair">
                <article className="panel stack">
                  <div className="row split">
                    <h2>درآمد به تفکیک طرح</h2>
                    <button className="ghost" onClick={() => nav(3)}>
                      امور مالی <ArrowLeftIcon />
                    </button>
                  </div>
                  <div className="incomeSplit">
                    <div
                      className="incomeRing"
                      style={{
                        background: sum.income
                          ? "conic-gradient(var(--tier1) 0 " +
                            slices[0] +
                            "%, var(--tier2) 0 " +
                            (slices[0] + slices[1]) +
                            "%, var(--tier3) 0)"
                          : "var(--line)",
                      }}
                    >
                      <span>
                        <b>
                          {fa(
                            orders.filter((o) => o.paid && o.amount > 0 && o.kind!=="upgrade" && o.paymentState!=="duplicate-review").length,
                          )}
                        </b>
                        خرید
                      </span>
                    </div>
                    <div>
                      <strong>{money(sum.income)}</strong>
                      <small>درآمد کل دوره</small>
                      {names.map((t, i) => (
                        <div className="tierLegend" key={t}>
                          <span>
                            <i
                              aria-hidden="true"
                              style={{
                                background: "var(--tier" + (i + 1) + ")",
                              }}
                            />
                            {tiers[t]}
                          </span>
                          <b>{money(income[i])}</b>
                        </div>
                      ))}
                    </div>
                  </div>
                  <button onClick={() => nav(3, "settlements")}>
                    پیگیری تسویه‌ها <ArrowLeftIcon />
                  </button>
                </article>
                <article className="panel stack">
                  <div className="row split">
                    <h2>ظرفیت مشاوران</h2>
                    <button className="ghost" onClick={() => nav(2)}>
                      همه <ArrowLeftIcon />
                    </button>
                  </div>
                  <dl className="adminDensityStats adminCapacitySummary">
                    <div><dt>جای خالی اسمی (قابل معرفی)</dt><dd>{fa(registeredCapacity.nominalRemaining)}</dd></div>
                    {registeredCapacity.unverifiedActiveCoaches > 0 && <div><dt>حساب فعال نیازمند بررسی</dt><dd>{fa(registeredCapacity.unverifiedActiveCoaches)}</dd></div>}
                  </dl>
                  <small className="adminDensityNote">ظرفیت فروش نیست؛ رشته، سقف خدمت و رزرو معتبر باید تأیید شوند.</small>
                  {enabled.slice(0, 4).map((c) => (
                    <button
                      key={c.uid}
                      className="row split coachRow"
                      onClick={() => nav(1, c.uid)}
                    >
                      <span>{c.name}</span>
                      <progress
                        aria-label={"ظرفیت " + c.name}
                        max={c.capacity}
                        value={count(c)}
                      />
                      <small>
                        {fa(count(c))} از {fa(c.capacity)}
                      </small>
                    </button>
                  ))}
                  <button onClick={() => edit({ kind: "coach" })}>
                    افزودن مشاور
                  </button>
                </article>
              </div>
              {!mobile&&followUpSection}
              <section className="panel">
                <h2>شواهد مسیر خدمت تا امروز</h2>
                <dl className="adminDensityStats">
                  <div><dt>پرونده با سابقهٔ برنامه منتشرشده</dt><dd>{typeof data.publishedPlanCases==="number" ? fa(data.publishedPlanCases) : "داده در دسترس نیست"}</dd></div>
                  <div><dt>حساب دارای حداقل دو خرید مثبت تأییدشده</dt><dd>{fa(repeatPositivePurchases(lifecycleRows.map(r=>r.student),orders,Date.now()))}</dd></div>
                </dl>
                <small className="adminDensityNote">شمارش سابقه، نه تبدیل یا تمدید قطعی؛ ارتباط زمانی اولین برنامه و علت خرید دوم سنجیده نشده.</small>
              </section>
              <div className="panel">
                <h2>عملکرد ۳۰ روز گذشته</h2>
                <dl className="adminDensityStats adminPeriodStats">
                  {stats.map((v,i)=><div key={i}><dt>{["برنامه","آزمون","گزارش","درآمد (تومان)","سهم مشاوران","درخواست دستیار","توکن"][i]}</dt><dd>{fa(v)}</dd></div>)}
                </dl>
              </div>
            </>
          ) : (
            <>
              <section className={"panel stack"+(tab===1?" adminStudents":" adminCoaches")}>
                {!mobile&&<div className="row split">
                  <h2>
                    {tabs[tab]} <span role="status">{fa(n)} مورد</span>
                  </h2>
                  {tab === 2 && (
                    <button
                      className="primary"
                      onClick={() => edit({ kind: "coach" })}
                    >
                      افزودن مشاور
                    </button>
                  )}
                </div>}
                {mobile&&(tab===1?rosterToolbar:coachSearch)}
                {tab===1&&!mobile&&<><AdminPurchaseReview/><small className="adminDensityNote">حساب‌ها و اشتراک‌های مسیر قبلی؛ سفارش‌های مسیر جدید در «خرید و شروع خدمت».</small></>}
                {tab === 1 && data.registeredAccounts === undefined && (
                  <p role="status">فهرست حساب‌های بدون پرونده فعلاً در دسترس نیست.</p>
                )}
                {tab === 1 && data.registeredAccounts !== undefined && (
                  <div className="adminLifecycleCounts adminQuickRoster" aria-label="گروه‌های حساب و پرونده">
                    {([{label:"همه",value:"",count:lifecycleRows.length},{label:"ثبت‌نام",value:lifecycleLabels.registered,count:lifecycleRows.filter(row=>row.lifecycle.status==="registered").length},{label:"منتظر مشاور",value:lifecycleLabels["subscribed-awaiting-counselor"],count:lifecycleRows.filter(row=>row.lifecycle.status==="subscribed-awaiting-counselor").length},{label:"فعال",value:lifecycleLabels.active,count:lifecycleRows.filter(row=>row.lifecycle.status==="active").length}]).map(group=><button type="button" key={group.label} aria-label={group.value||"همه حساب‌ها و پرونده‌ها"} aria-pressed={filter===group.value} onClick={()=>{if(!mobile){setRosterFilters(emptyRosterFilters);search("");}setFilter(group.value);more(20);}}><b>{fa(group.count)}</b><span>{group.label}</span></button>)}
                  </div>
                )}
                {tab===1?(!mobile&&rosterToolbar) :<>
                  <div className="adminQuickRoster adminCoachFilters" aria-label="وضعیت مشاوران">
                    {([{label:"همه",value:"",count:coaches.length},{label:"فعال",value:"فعال",count:coaches.filter(c=>c.active).length},{label:"غیرفعال",value:"غیرفعال",count:coaches.filter(c=>!c.active).length},{label:"ظرفیت اسمی",value:"دارای ظرفیت اسمی",count:coaches.filter(c=>c.publicEligible===true&&free(c)>0).length}]).map(group=><button type="button" key={group.label} aria-label={group.value||"همه مشاوران"} aria-pressed={filter===group.value} onClick={()=>{setFilter(group.value);if(!mobile)search("");more(20);}}><b>{fa(group.count)}</b><span>{group.label}</span></button>)}
                  </div>
                  {!mobile&&coachSearch}
                </>}
                {tab===1&&mobile&&<AdminPurchaseReview compact/>}
                <div className={"adminRosterResult"+(mobile&&!(tab===1?rosterHasFilters:!!(q||filter))?" sr-only":"")}><small role="status">{fa(n)} نتیجه</small>{(tab===1?rosterHasFilters:!!(q||filter))&&<button type="button" className="ghost" onClick={()=>{search("");setFilter("");setRosterFilters(emptyRosterFilters);more(20);}}>پاک کردن فیلترها</button>}</div>
                {!n ? (
                  <p>با این ترکیب فیلترها موردی پیدا نشد؛ فیلترها را پاک یا تغییر بده.</p>
                ) : (
                  <div>
                    {tab === 1
                      ? people(roster.slice(0, limit))
                      : staff.slice(0, limit).map((c) => (
                          <button
                            className="record adminCoachRecord"
                            aria-label={"ویرایش مشاور "+c.name}
                            key={c.uid}
                            onClick={() => edit({ kind: "coach", c })}
                          >
                            <span className="adminCoachIdentity">
                              <b>{c.name}</b>
                              <small dir="ltr" className="adminCoachEmail">{c.email}</small>
                              {mobile&&verifiedFields(c)&&<small className="adminCoachFields">{verifiedFields(c)}</small>}
                            </span>
                            <span className="adminCoachBio">{c.bio}</span>
                            <span className="adminCoachCapacity">
                              <span>{Number.isFinite(c.capacity)&&c.capacity>0?(mobile?"ظرفیت اسمی · ":"")+fa(count(c))+" از "+fa(c.capacity)+" دانش‌آموز": "ظرفیت نامشخص"}</span>
                              {Number.isFinite(c.capacity)&&c.capacity>0&&<progress aria-label={"ظرفیت ثبت‌شده "+c.name} value={Math.min(count(c),c.capacity)} max={c.capacity}/>}
                            </span>
                            <span className={"chip adminCoachState "+(c.active?(c.publicEligible?"ok":"warn"):"")}>
                              {c.active?(c.publicEligible?"فعال · قابل معرفی":"فعال · نیازمند بررسی"):"غیرفعال"}
                            </span>
                            <PenIcon />
                          </button>
                        ))}
                  </div>
                )}
                {limit < n && (
                  <button onClick={() => more(limit + 20)}>نمایش بیشتر</button>
                )}
              </section>
              {(tab===1||tab===2)&&<Office data={data} tab={tab} compactSupport={mobile}/>}
            </>
          )}
        </>
      )}
      {action?.kind === "student" && (
        <TaskPage title={action.s.name} close={close}>
          {mobile?<dl className="adminStudentDetailFacts"><div><dt>وضعیت پرونده</dt><dd>{selectedLifecycle?lifecycleLabels[selectedLifecycle.status]:"نامشخص"}</dd></div><div><dt>پایه و رشته</dt><dd>{action.s.grade||"ثبت نشده"}</dd></div><div><dt>مشاور فعلی</dt><dd>{who(action.s.coach)}</dd></div><div><dt>اعتبار اشتراک در دفتر فعلی</dt><dd>{billingOptions.find(([id])=>id===selectedLifecycle?.billing.status)?.[1]||"نامشخص"}{selectedLifecycle?.billing.current&&<small>{tiers[selectedLifecycle.billing.current.tier]} تا {date(selectedLifecycle.billing.current.until!)}</small>}</dd></div></dl>:<p>{action.s.grade} • مشاور فعلی {who(action.s.coach)}</p>}
          <small className="adminStudentId">شناسهٔ پرونده <bdi>{action.s.student}</bdi></small>
          {mobile&&<h3 className="adminActionHeading">تخصیص مشاور</h3>}
          <Form
            label="ذخیرهٔ تخصیص"
            save={(v) =>
              save("assign", {
                student: action.s.student,
                coach: v.coach,
                expected: action.s.coach,
                closed: !!v.closed,
              })
            }
          >
            <label>
              مشاور
              <select name="coach" defaultValue={action.s.coach}>
                <option value="">بدون مشاور</option>
                {coaches
                  .filter((c) => c.active || c.uid === action.s.coach)
                  .map((c) => (
                    <option
                      key={c.uid}
                      disabled={!free(c) && c.uid !== action.s.coach}
                      value={c.uid}
                    >
                      {c.name} • {fa(free(c))} جای خالی ثبت‌شده
                    </option>
                  ))}
              </select>
            </label>
            {mobile&&action.s.coach&&<small>با تغییر مشاور، دسترسی مشاور قبلی قطع می‌شود و سابقهٔ خصوصی او منتقل نمی‌شود.</small>}
            <label className={"row"+(mobile?" adminArchiveChoice":"")}>
              <input
                type="checkbox"
                name="closed"
                defaultChecked={action.s.closed}
              />{" "}
              بایگانی پروندهٔ بدون مشاور
            </label>
            {!mobile&&action.s.coach && (
              <small>
                با تغییر مشاور، دسترسی مشاور قبلی قطع می‌شود و سابقهٔ خصوصی او
                منتقل نمی‌شود.
              </small>
            )}
          </Form>
          {mobile&&<h3 className="adminActionHeading">امور اشتراک</h3>}
          {action.s.coach && (
            <button className={mobile?"adminDetailLink":""} onClick={() => edit({ kind: "grant", s: action.s })}>
              اعطای اشتراک رایگان {mobile&&<ArrowLeftIcon aria-hidden="true"/>}
            </button>
          )}
          {mobile&&<details className="adminStudentHistory"><summary>سوابق دفتر اشتراک‌های قبلی</summary>{(ordersByStudent.get(action.s.student)||[]).length?(ordersByStudent.get(action.s.student)||[]).map(o=><button type="button" className="adminHistoryOrder" key={o._id} onClick={()=>edit({kind:"order",o})}><span><b>{tiers[o.tier]}</b><small>{date(o.at)} · {orderState(o)}</small></span><span>{money(o.amount)}</span><ArrowLeftIcon aria-hidden="true"/></button>):<small>سفارشی در این دفتر ثبت نشده است.</small>}</details>}
          <button className={mobile?"adminDetailLink":""}
            onClick={() => {
              nav(3);
              search(action.s.student);
            }}
          >
            {mobile?"امور مالی مجموعه":"سوابق مالی"} {mobile&&<ArrowLeftIcon aria-hidden="true"/>}
          </button>
        </TaskPage>
      )}
      {action?.kind === "grant" && (
        <TaskPage title={"اشتراک رایگان • " + action.s.name} close={close}>
          <Form
            label="تأیید فعال‌سازی"
            save={(v) =>
              save("finance/grant", {
                student: action.s.student,
                tier: v.tier,
                days: +v.days,
              })
            }
          >
            <label>
              طرح
              <select name="tier">
                {names.map((t) => (
                  <option key={t} value={t}>
                    {tiers[t]}
                  </option>
                ))}
              </select>
            </label>
            <Field name="days" label="روز" type="number" value={30} />
          </Form>
        </TaskPage>
      )}
      {action?.kind === "coach" && (
        <TaskPage title={action.c?.name || "افزودن مشاور"} close={close}>
          <Form
            label="ذخیرهٔ مشاور"
            save={(v) =>
              save("coach", {
                email: action.c?.email || v.email,
                bio: v.bio,
                capacity: +v.capacity,
                active: !!v.active,
                limited: !!v.limited,
                commission: v.commission ? +v.commission : null,
              })
            }
          >
            {action.c ? (
              <small>{action.c.email}</small>
            ) : (
              <Field name="email" label="ایمیل حساب ثبت‌شده" type="email" />
            )}
            <label className="row">
              <input
                type="checkbox"
                name="limited"
                defaultChecked={action.c?.limited}
              />{" "}
              محدودیت انتشار برنامه و عملیات گروهی
            </label>
            <Field
              name="commission"
              type="number"
              optional
              label="درصد سهم اختصاصی (خالی برای تعرفهٔ عادی)"
              value={action.c?.commission ?? ""}
            />
            <Field name="bio" label="معرفی عمومی" value={action.c?.bio} />
            <Field
              name="capacity"
              type="number"
              label="ظرفیت دانش‌آموز"
              value={action.c?.capacity ?? 20}
            />
            <label className="row">
              <input
                type="checkbox"
                name="active"
                defaultChecked={action.c?.active ?? true}
              />
              فعال و قابل نمایش در سایت
            </label>
          </Form>
          {action.c && (
            <>
              <div className="panel stack">
                <h3>پروفایل عمومی مشاور</h3>
                <small>{action.c.publicProfile?"پروفایل بازبینی‌شده در فهرست مشاوران فعال قابل نمایش است.":"جزئیات عمومی هنوز تأیید نشده است."} ثبت پروفایل به معنی تأیید ظرفیت فروش نیست.</small>
                {action.c.publicEligible===true&&publicCoachProfileHref(action.c)&&<a className="btn" target="_blank" rel="noopener" href={publicCoachProfileHref(action.c)}>مشاهده پروفایل عمومی <ArrowLeftIcon aria-hidden="true"/></a>}
                <Form label="ذخیرهٔ پروفایل عمومی" save={v=>save("coach-public-profile",{
                  uid:action.c!.uid,action:v.action,confirmed:!!v.confirmed,
                  draft:{fields:COACH_FIELDS.filter((_,i)=>!!v["field"+i]),education:v.education,rank:v.rank?+v.rank:undefined,rankContext:v.rankContext,followUp:v.followUp,photoPath:v.photoPath||undefined},
                })}>
                  <fieldset>
                    <legend>رشته‌های دارای تخصص</legend>
                    {COACH_FIELDS.map((field,i)=><label className="row" key={field}>
                      <input type="checkbox" name={"field"+i} defaultChecked={(confirmedCoachRoster(action.c!.name)?.fields??(action.c!.publicProfileDraft??action.c!.publicProfile)?.fields)?.includes(field)} />{field}
                    </label>)}
                  </fieldset>
                  <Field name="education" label="تحصیلات (در صورت بازبینی)" optional value={(action.c.publicProfileDraft??action.c.publicProfile)?.education||confirmedCoachRoster(action.c.name)?.education}/>
                  <Field name="rank" label="رتبه (اختیاری و فقط مستند)" type="number" optional value={(action.c.publicProfileDraft??action.c.publicProfile)?.rank??""}/>
                  {confirmedCoachRoster(action.c.name)?.declaredRank!==undefined&&!(action.c.publicProfileDraft??action.c.publicProfile)?.rank&&<small>رتبهٔ اعلام‌شده توسط مدیریت: {fa(confirmedCoachRoster(action.c.name)!.declaredRank!)}. پیش از درج رتبه، سال و دامنهٔ آن را ثبت و بررسی کن.</small>}
                  <Field name="rankContext" label="سال، رشته یا دامنهٔ رتبه" optional value={(action.c.publicProfileDraft??action.c.publicProfile)?.rankContext}/>
                  <Field name="followUp" label="معرفی و شیوهٔ مشاوره" type="area" optional value={(action.c.publicProfileDraft??action.c.publicProfile)?.followUp}/>
                  <Field name="photoPath" label="مسیر عکس تأییدشده (اختیاری)" optional value={confirmedCoachRoster(action.c.name)?.photoPath??(action.c.publicProfileDraft??action.c.publicProfile)?.photoPath}/>
                  <small>فقط عکس دارای رضایت انتشار و مسیر محلی مانند /coaches/approved-photo.webp؛ از لینک بیرونی استفاده نکن.</small>
                  <label>نوع ذخیره<select name="action"><option value="draft">پیش‌نویس خصوصی مدیریت</option><option value="publish">انتشار اطلاعات بازبینی‌شده</option></select></label>
                  <label className="row"><input type="checkbox" name="confirmed"/>من مدارک و رضایت انتشار این اطلاعات عمومی را بررسی کرده‌ام.</label>
                </Form>
                {action.c.publicProfile && <button type="button" onClick={async()=>{
                  if(await askUser("لغو انتشار پروفایل","جزئیات بازبینی‌شده از فهرست عمومی برداشته می‌شود؛ پیش‌نویس باقی می‌ماند.","لغو انتشار")) {
                    try { await save("coach-public-profile",{uid:action.c!.uid,action:"withdraw",confirmed:true}); }
                    catch(e) { notify((e as Error).message); }
                  }
                }}>لغو انتشار جزئیات عمومی</button>}
              </div>
              <button onClick={() => nav(1, action.c!.uid)}>دانش‌آموزان این مشاور</button>
            </>
          )}
        </TaskPage>
      )}
      {action?.kind === "offer" && (
        <TaskPage title="تعرفهٔ طرح‌ها" close={close}>
          <label>
            طرح
            <select value={tier} onChange={(e) => plan(e.target.value as Tier)}>
              {names.map((t) => (
                <option key={t} value={t}>
                  {tiers[t]}
                </option>
              ))}
            </select>
          </label>
          <section className="panel stack" aria-label="تعرفه ذخیره‌شده">
            <b>تعرفهٔ ذخیره‌شده</b>
            <span>
              تعرفهٔ پایهٔ تمدید: {savedPrice.regular == null ? "تعریف نشده" : money(savedPrice.regular)}
              {savedPrice.status === "disabled" && " (غیرفعال برای خرید)"}
            </span>
            <span>تعرفهٔ ماه اول: {savedPrice.first == null ? "فعال نیست" : money(savedPrice.first)}</span>
            <small>تعرفهٔ ماه اول فقط برای اولین خرید یکجا و طرح ۳۰روزه با مبلغ تمدید منطبق معتبر است؛ تخفیف‌های دیگر جداگانه بررسی می‌شوند.</small>
            <small>تغییر مبلغ یا مدت ممکن است قیمت ماه اول را غیرفعال کند. اینجا مدل فعلی پرداخت درصدی نمایش داده می‌شود، نه محاسبهٔ SCM.</small>
          </section>
          <Form
            key={tier}
            save={(v) =>
              save("finance/offer", {
                tier,
                amount: +v.amount,
                share: +v.share,
                days: +v.days,
                enabled: !!v.enabled,
              })
            }
          >
            <Field
              name="amount"
              type="number"
              label="مبلغ پایهٔ تمدید به تومان"
              value={price?.amount}
            />
            <Field
              name="share"
              type="number"
              label="درصد سهم مشاور (مدل موجود)"
              value={price?.share}
            />
            <Field
              name="days"
              type="number"
              label="تعداد روز"
              value={price?.days ?? 30}
            />
            <label className="row">
              <input
                type="checkbox"
                name="enabled"
                defaultChecked={price?.enabled}
              />
              فعال برای خرید
            </label>
          </Form>
        </TaskPage>
      )}
      {action?.kind === "order" && (
        <TaskPage title="جزئیات تراکنش" close={close}>
          <b>
            {student.get(action.o.student)?.name} • {action.o.kind==="upgrade"?"ارتقا به ":""}{tiers[action.o.tier]}
          </b>
          <span>
            {date(action.o.at)} • {money(action.o.amount)}
          </span>
          <span>
            مشاور {who(action.o.coach)} •{" "}
            {money(action.o.paid ? action.o.payout : 0)}
          </span>
          <small>شمارهٔ سفارش {action.o.number}</small>
          {action.o.requested && (
            <small>تاریخ درخواست تسویه {date(action.o.requested)}</small>
          )}
          {action.o.paid && <Invoice order={action.o} />}
          {paymentReferences(action.o).map(([label, value]) => (
            <small key={label}>
              {label} <bdi>{value}</bdi>
            </small>
          ))}
          {action.o.ref && !paymentReferences(action.o).length && (
            <small>کد پیگیری {action.o.ref}</small>
          )}
          {action.o.paid && action.o.payout > 0 && !action.o.settled ? (
            <Form
              label="ثبت تسویه"
              save={(v) =>
                save("finance/settle", {
                  order: action.o._id,
                  receipt: v.receipt,
                })
              }
            >
              <Field label="شماره رسید واریز" name="receipt" />
              <label className="row">
                <input required type="checkbox" />
                واریز را انجام داده‌ام. فقط رسید ثبت می‌شود.
              </label>
            </Form>
          ) : (
            <p>
              {orderState(action.o)}{" "}
              {action.o.settled && date(action.o.settled)} {action.o.receipt}
            </p>
          )}
        </TaskPage>
      )}
    </div>
  );
}
