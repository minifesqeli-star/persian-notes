import {useMobilePageBack} from "./MobilePageBack";
import FinanceConsole from "./FinanceConsole";
import { useEffect, useRef, useState } from "react";
import {
  WalletIcon,
  ChartSquareIcon,
  AltArrowLeftIcon,
  AltArrowRightIcon,
  AltArrowDownIcon,
  Tuning2Icon,
  MenuDotsIcon,
  DownloadIcon,
  RefreshIcon,
  ClockCircleIcon,
  Book2Icon,
  CalendarIcon,
  ClipboardCheckIcon,
  ShieldCheckIcon,
  GraphUpIcon,
  SettingsIcon,
  MagnifierIcon,
} from "@solar-icons/react/bold-duotone";
import type { Student } from "./types";
import { type AdminData, type Order, csv, date, tiers } from "./adminData";
import {
  awaiting,
  requested,
  available,
  paid,
  summarize,
  filterOrders,
  settlementState,
} from "./financeModel";
import { PlannerDrawer } from "./PlannerDrawer";
import { Office } from "./Office";
import { Finance } from "./Finance";
import { api, fa, Form } from "./ui";
import Economy, {
  type Data,
  useEconomy,
  economySections,
  Simulation,
  money,
  fixed,
  state,
} from "./Economy";
import "./financeHub.css";
import "./coachFinanceMobile.css";
import { usePhoneLayout } from "./preferences";
import { CoinDonut } from "./CoinDonut";
import { SCMMarket } from "./SCMMarket";
import { SCMSettlement } from "./SCMSettlement";
import { useMarket } from "./useMarket";

type RoleProps = {
  openProfile?: () => void;
  back?: () => void;
  economy: boolean;
  students: Student[];
};
type AdminOptions = {
  refresh: () => Promise<void>;
  busy: boolean;
  data: AdminData;
  initialQuery: string;
  mobileLayout?: boolean;
  settlements: boolean;
  onOrder: (order: Order) => void;
  onOffer: () => void;
};
type CoachOptions = { refresh: () => Promise<void>; busy: boolean };
type HubProps = RoleProps & {
  owner?: string;
  orders: Order[];
  admin?: AdminOptions;
  coach?: CoachOptions;
};

export function CoachFinance({
  owner,
  openProfile,
  back,
  economy,
  students,
  coach,
}: RoleProps & { coach: boolean; owner: string }) {
  const [rows, set] = useState<Order[]>([]),
    [busy, wait] = useState(coach),
    [error, fail] = useState("");
  const serial = useRef(0);
  async function refresh() {
    const n = ++serial.current;
    wait(true);
    fail("");
    try {
      const next: Order[] = [];
      let cursor: string | undefined;
      do {
        const page = await api(
          "billing/earnings" +
            (cursor ? "?before=" + encodeURIComponent(cursor) : ""),
        );
        if (serial.current !== n) return;
        next.push(...page.orders);
        cursor = page.next;
      } while (cursor);
      set(next.sort((a, b) => Date.parse(b.at) - Date.parse(a.at)));
    } catch (e) {
      if (serial.current === n) fail((e as Error).message);
    } finally {
      if (serial.current === n) wait(false);
    }
  }
  useEffect(() => {
    if (coach) void refresh();
    return () => {
      serial.current++;
    };
  }, [coach]);
  useMobilePageBack({title:"امور مالی",onBack:()=>back?.(),enabled:!!(coach&&back&&(error||(busy&&!rows.length))),priority:10});
  if (coach && error)
    return (
      <div role="alert" className="panel stack">
        {error}
        <button onClick={refresh}>تلاش مجدد</button>
      </div>
    );
  if (coach && busy && !rows.length)
    return <p role="status">دریافت سوابق درآمد…</p>;
  return (
    <FinanceHub
      owner={owner}
      openProfile={openProfile}
      back={back}
      orders={rows}
      economy={economy}
      students={students}
      coach={coach ? { refresh, busy } : undefined}
    />
  );
}

const overview = "خلاصه",
  transactions = "تراکنش‌ها",
  settlements = "تسویه‌ها",
  office = "فروش و هزینه‌ها",
  offers = "تعرفه‌ها",
  subscription = "اشتراک من";
const asMoney = (value: number) => fa(value) + " تومان";
const toolIcons: Record<string, typeof WalletIcon> = {
  "گزارش دوره": ChartSquareIcon,
  شبیه‌ساز: GraphUpIcon,
  صورت‌حساب: ClipboardCheckIcon,
  نرخ‌نامه: Book2Icon,
  دوره‌ها: CalendarIcon,
  حسابرسی: ShieldCheckIcon,
  فعالیت‌ها: ClockCircleIcon,
  [offers]: SettingsIcon,
};
function exportOrders(
  orders: Order[],
  student: (id: string) => string,
  coach: (id: string) => string,
) {
  const rows = csv([
    [
      "تاریخ",
      "شماره سفارش",
      "دانش‌آموز",
      "مشاور",
      "طرح",
      "مبلغ تومان",
      "سهم مشاور تومان",
      "وضعیت",
      "رسید",
    ],
    ...orders.map((o) => [
      date(o.at),
      o.number,
      student(o.student),
      coach(o.coach),
      (o.kind==="upgrade"?"ارتقا به ":"")+tiers[o.tier],
      o.amount,
      o.paid ? o.payout : 0,
      settlementState(o),
      o.receipt || "",
    ]),
  ]);
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([rows], { type: "text/csv;charset=utf-8" }),
  );
  link.download = "sampa-finance.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 3000);
}
function CoachFinanceHeading({title,onBack,priority,refreshLabel,busy,refresh}:{title:string;onBack:()=>void;priority:number;refreshLabel:string;busy:boolean;refresh:()=>unknown}){
  const shared=useMobilePageBack({title,onBack,priority});
  return <div className="cfHeading" style={shared?{justifyContent:"flex-end"}:undefined}>{!shared&&<><button type="button" aria-label="بازگشت" onClick={onBack}><AltArrowRightIcon/></button><h2>{title}</h2></>}<button type="button" aria-label={refreshLabel} disabled={busy} onClick={refresh}><RefreshIcon/></button></div>;
}
export function FinanceHub({
  owner,
  openProfile,
  back,
  economy,
  orders,
  students,
  admin,
  coach,
}: HubProps) {
  const phone=usePhoneLayout(767), mobile=!!coach&&phone;
  const adminMobile=!!admin?.mobileLayout;
  const account = coach ?? admin;
  const personal = !account;
  const { data: d, load, error, busy } = useEconomy(economy, orders);
  const refreshMarket = () => load(d?.period);
  const live = useMarket(
    d?.scm ? d.marketRevision : undefined,
    d?.marketAsOf,
    refreshMarket,
  );
  const primary = personal
    ? [
        subscription,
        "گزارش دوره",
        ...(d?.scm?.wallet && d.scm.v ? [settlements] : []),
      ]
    : [overview, transactions, settlements];
  const [page, go] = useState(
    personal
      ? subscription
      : admin?.initialQuery
        ? transactions
        : admin?.settlements
          ? settlements
          : overview,
  );
  const [menu, show] = useState(false),
    [filter, setFilter] = useState(admin?.settlements ? "تسویه‌نشده" : ""),
    [days, period] = useState(0),
    [q, search] = useState(admin?.initialQuery || ""),
    [limit, more] = useState(20);
  const [receipt, details] = useState<Order>(),
    [review, reviewCash] = useState(false),
    [sent, sentCash] = useState(false),
    [notice, notify] = useState("");
  const economic = d ? economySections(d) : [];
  const extra = [
    ...(admin ? [offers, office] : []),
    ...economic.filter((t) => !primary.includes(t)),
    ...(admin && !economic.includes("شبیه‌ساز") ? ["شبیه‌ساز"] : []),
  ];
  const root = useRef<HTMLElement>(null);
  const names = new Map(students.map((s) => [s.student, s.name]));
  const staff = new Map(admin?.data.coaches.map((c) => [c.uid, c.name]));
  const student = (id: string) => names.get(id) || "پروندهٔ قبلی";
  const counselor = (id: string) => staff.get(id) || "بدون مشاور";
  const summary = summarize(orders);
  const settlement = page === settlements;
  const [cash, selectCash] = useState(!!admin?.settlements);
  const [filters, showFilters] = useState(false);
  const hasWallet = !!(d?.scm?.wallet && d.scm.v);
  const exchange = hasWallet&&(mobile?page==="تبدیل SCM":settlement&&(personal||!cash));
  useEffect(()=>{if(!mobile&&page==="تبدیل SCM")go(settlements);else if(!mobile&&page==="گردش کیف پول")go("کیف پول");else if(!mobile&&page==="ابزارهای مالی")go(overview);},[mobile,page]);
  const ledger =
    !personal && (page === transactions || (settlement && !exchange));
  const view = ledger
    ? filterOrders(orders, {
        status: filter,
        days,
        query: q,
        student,
        coach: counselor,
        settlement,
      })
    : [];
  const results = summarize(view);
  const isTool = economic.includes(page);
  const periodTool = isTool && page !== "شبیه‌ساز";
  const refresh = periodTool ? () => load(d?.period) : account?.refresh;
  const refreshLabel = periodTool ? "به‌روزرسانی دوره" : "به‌روزرسانی مالی";
  const direct = primary.includes(page);
  const noTools = !extra.length;
  function change(name: string, status = "") {
    show(false);
    if (name === offers) {
      admin?.onOffer();
      return;
    }
    if (page !== name || status) {
      selectCash(mobile||!!status);
      showFilters(false);
      search("");
      period(0);
      setFilter(status);
      more(20);
    }
    details(undefined); reviewCash(false); sentCash(false);
    go(name);
    if (root.current && root.current.getBoundingClientRect().top < 0)
      root.current.scrollIntoView({ block: "start" });
  }
  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => notify(""), 4500);
    return () => window.clearTimeout(t);
  }, [notice]);
  const showOrder = (o: Order) => {if(admin) admin.onOrder(o); else { details(o); reviewCash(false); sentCash(false); }};
  const sectionLink = (name: string) => {
    const text = toolStatus[name];
    const Icon = toolIcons[name] || WalletIcon;
    return (
      <button
        type="button"
        aria-label={name}
        className="finLink"
        key={name}
        onClick={() => change(name)}
      >
        <Icon />
        <span>{name}</span>
        {text && <span className="finInfo">{text}</span>}
        <AltArrowLeftIcon />
      </button>
    );
  };
  const rows = (list: Order[]) =>
    list.map((o) => (
      <button
        type="button"
        key={o._id}
        className="finOrder"
        onClick={() => showOrder(o)}
      >
        <span className="finWho">
          <b>{student(o.student)}</b>
          <small>
            {date(o.at)} · {o.kind==="upgrade"?"ارتقا به ":""}{tiers[o.tier]}
          </small>
        </span>
        {admin && <span className="finCoach">{counselor(o.coach)}</span>}
        <span className="finAmount">
          <b>{asMoney(admin && !settlement ? o.amount : o.payout)}</b>
          {admin && !settlement && o.paid && (
            <small>سهم مشاور {asMoney(o.payout)}</small>
          )}
        </span>
        <span
          className="finState"
          data-kind={
            o.paymentState==="duplicate-review"?"waiting":awaiting(o)
              ? o.requested
                ? "waiting"
                : "available"
              : o.paid
                ? "done"
                : "unpaid"
          }
        >
          {mobile&&awaiting(o)?o.requested?"در انتظار":"قابل تسویه":settlementState(o)}
        </span>
        <AltArrowLeftIcon aria-hidden />
      </button>
    ));
  const myStatement =
    d?.statements.find((s: Data) => s.member === d.uid) ||
    d?.estimates.find((s: Data) => s.member === d.uid);
  const currentPeriod = d?.periods.find((p: Data) => p._id === d.period);
  const toolStatus: Record<string, string | undefined> = {
    "کیف پول":
      d?.scm?.wallet && d.scm.v
        ? fixed(d.scm.wallet.active) + " SCM"
        : undefined,
    فعالیت‌ها: d?.tasks.length ? fa(d.tasks.length) + " مورد" : undefined,
    صورت‌حساب:
      !admin && myStatement
        ? (myStatement._id ? "مانده " : "برآورد ") +
          money(myStatement.remaining) +
          " تومان"
        : undefined,
    "گزارش دوره": d?.status ? state(d.status) : undefined,
  };
  if(d?.finance2)return <FinanceConsole d={d} load={load} busy={busy} mobileCoach={mobile} back={back} adminData={admin?.data}/>;
  const heading=(title:string, onBack:()=>void,priority=10)=><CoachFinanceHeading title={title} onBack={onBack} priority={priority} refreshLabel={refreshLabel} busy={!!(account?.busy||busy)} refresh={refresh??refreshMarket}/>;
  if(mobile&&economy&&!d)return <section className="cfMobile">{heading("امور مالی",()=>back?.())}{error?<p role="alert">{error}<button onClick={()=>load()}>بارگذاری دوباره</button></p>:<p role="status">در حال دریافت امور مالی…</p>}</section>;
  const wallet = <><SCMMarket d={d} live={live} failed={!!error} busy={busy||(economy&&!d)} settle={()=>change(mobile?"تبدیل SCM":settlements)} coachSummary/><>{d?.scm?.distribution?<CoinDonut d={d} admin={false} busy={busy} load={load} coachSummary/>:d?.scm?.v?<p role="status">هنوز دادهٔ سهم اعضا ثبت نشده است.</p>:null}</></>;
  const hero=(label:string, amount:number, foot?:React.ReactNode)=><div className="cfMoney"><small>{label}</small><strong>{fa(amount)} <span>تومان</span></strong>{foot&&<footer>{foot}</footer>}</div>;
  const recent=(title:string,list:Order[]) => <section className="cfSection"><h3>{title}</h3>{list.length?rows(list):<div className="cfEmpty"><img src="/finance-empty-history.webp" alt=""/><b>تراکنشی ثبت نشده</b></div>}</section>;
  if(mobile&&receipt&&coach){const close=()=>{details(undefined);reviewCash(false);sentCash(false);}; const successful=sent||!!receipt.requested; return <section className="cfMobile" aria-label="جزئیات تراکنش">{heading(sent?"درخواست تسویه":review?"بررسی درخواست":"جزئیات تراکنش",review&&!sent?()=>reviewCash(false):close,review||sent?30:20)}{hero(review||sent?"مبلغ درخواست":"سهم شما",receipt.payout,<b>{successful?requested:settlementState(receipt)}</b>)}{sent?<><p role="status" className="cfNotice">درخواست ثبت شد؛ در انتظار بررسی تسویه.</p><button className="primary" onClick={()=>change(settlements)}>مشاهده تسویه‌ها</button></>:<><section className="cfFacts"><h3>{review?"جزئیات درخواست":"اطلاعات خرید"}</h3>{[["دانش‌آموز",student(receipt.student)],["طرح",tiers[receipt.tier]],["تاریخ خرید",date(receipt.at)],["مبلغ اشتراک",asMoney(receipt.amount)],["سهم مشاور",asMoney(receipt.payout)],...(receipt.requested?[["درخواست",date(receipt.requested)]]:[]),...(receipt.settled?[["پرداخت",date(receipt.settled)]]:[]),...(receipt.receipt?[["شماره رسید",receipt.receipt]]:[])].map(([label,value])=><div key={label}><span>{label}</span><b>{value}</b></div>)}</section>{awaiting(receipt)&&!receipt.requested&&!review&&<button className="primary" onClick={()=>reviewCash(true)}>درخواست تسویه</button>}{review&&awaiting(receipt)&&!receipt.requested&&<><Form label="تأیید و ثبت درخواست" save={async()=>{await api("service/settlement",{order:receipt._id}); sentCash(true); await coach.refresh();}}><p className="cfNotice">ثبت درخواست به معنی واریز نیست.</p></Form><button onClick={()=>reviewCash(false)}>بازگشت و بررسی</button></>}</>}</section>}

  return (
    <section
      className={"finHub"+(mobile?" cfMobile":"")}
      data-view={coach ? "coach" : admin ? "admin" : undefined}
      ref={root}
      aria-label={
        admin ? "امور مالی مجموعه" : coach ? "امور مالی مشاور" : "امور مالی من"
      }
    >
      {mobile&&heading(primary.includes(page)?"امور مالی":page,()=>primary.includes(page)?back?.():["گردش کیف پول","تبدیل SCM"].includes(page)?change("کیف پول"):change(overview),primary.includes(page)?10:["گردش کیف پول","تبدیل SCM"].includes(page)?30:20)}
      {(!mobile||primary.includes(page))&&<div className="finTop">
        <nav aria-label="بخش‌های امور مالی">
          {primary.map((t) => (
            <button
              key={t}
              aria-current={page === t ? "page" : undefined}
              onClick={() => change(t)}
            >
              {t}
            </button>
          ))}
          {!noTools && (
            <button
              className="finMenuButton"
              aria-haspopup="dialog"
              aria-expanded={menu}
              aria-current={!direct ? "page" : undefined}
              onClick={() => show(true)}
            >
              <MenuDotsIcon />
              ابزارها
            </button>
          )}
        </nav>
        {refresh && (
          <button
            aria-label={refreshLabel}
            className="finReload"
            title={refreshLabel}
            disabled={account?.busy || busy}
            onClick={refresh}
          >
            <RefreshIcon />
          </button>
        )}
      </div>}
      {notice && (
        <p role="status" className="finSuccess">
          {notice}
        </p>
      )}
      {error && (
        <div role="alert" className="finError">
          {error}
          <button onClick={() => load()}>بارگذاری دوباره</button>
        </div>
      )}
      {d?.halt && (
        <p role="alert" className="finError">
          مغایرت مالی ثبت شده است. عملیات دوره و خزانه تا بررسی متوقف است.
        </p>
      )}
      {mobile&&page===overview&&<div className="cfOverview">{hero("سهم قابل تسویه",summary.available,<><span>مانده تسویه‌نشده</span><b>{asMoney(summary.due)}</b></>)}<div className="cfBalance">{[["قابل تسویه",summary.available],["در انتظار",summary.pending],["تسویه‌شده",summary.settled]].map(([label,n])=><div key={label}><i/><small>{label}</small><b>{fa(n as number)}</b></div>)}</div>{d?.scm&&<section className="cfSection"><h3>کیف پول SCM</h3><button className="finLink" onClick={()=>change("کیف پول")}><span className="cfLinkIcon"><GraphUpIcon/></span><span className="cfLinkMain"><b>{hasWallet?fixed(d.scm.wallet.active)+" SCM":"کیف پول SCM"}</b>{d.scm.v&&!d.scm.price&&<small>نرخ خزانه مشخص نشده</small>}</span><AltArrowLeftIcon/></button></section>}{summary.available>0||summary.requests>0?<section className="cfSection"><h3>درخواست‌های تسویه</h3><button className="finLink" onClick={()=>change(settlements)}><span className="cfLinkIcon"><ClipboardCheckIcon/></span><span className="cfLinkMain"><b>{summary.available>0?fa(orders.filter(o=>awaiting(o)&&!o.requested).length)+" سهم قابل درخواست":fa(summary.requests)+" درخواست در انتظار"}</b><small>{asMoney(summary.available||summary.pending)}</small></span><AltArrowLeftIcon/></button></section>:null}{extra.length>0&&<section className="cfSection"><h3>ابزارهای مالی</h3><button className="finLink" onClick={()=>change("ابزارهای مالی")}><span className="cfLinkIcon"><MenuDotsIcon/></span><span className="cfLinkMain">ابزارها و گزارش دوره</span><AltArrowLeftIcon/></button></section>}</div>}
      {mobile&&page==="کیف پول"&&<>{wallet}{hasWallet&&<button className="finLink" onClick={()=>change("گردش کیف پول")}>گردش و عملکرد کیف پول<AltArrowLeftIcon/></button>}</>}
      {mobile&&page==="ابزارهای مالی"&&<section className="cfSection">{extra.filter(t=>t!=="کیف پول").map(sectionLink)}</section>}
      {mobile&&page==="گردش کیف پول"&&d&&<Economy d={d} tab="کیف پول" pick={t=>change(t===settlements?"تبدیل SCM":t)} load={load}/>}
      {page === overview && !mobile && (
        <div className={coach ? "finCoachOverview" : "finOverviewContents"}>
          {adminMobile&&summary.due>0&&<button type="button" className="finQueue adminUnsettledEntry" onClick={()=>change(settlements,"تسویه‌نشده")}><WalletIcon aria-hidden="true"/><span>سهم تسویه‌نشده</span><b>{asMoney(summary.due)}</b><AltArrowLeftIcon aria-hidden="true"/></button>}
          <SCMMarket
            d={d}
            live={live}
            failed={!!error}
            busy={busy || (economy && !d)}
            settle={() => change(settlements)}
            coachSummary={!!(coach || admin)}
          />
          {d?.scm?.distribution ? (
            <CoinDonut d={d} admin={!!admin} busy={busy} load={load} coachSummary={!!(coach || admin)} />
          ) : (coach || admin) && d?.scm?.v ? (
            <section className="finFold scmBlock scmCoachExpanded" aria-label="سهم استخراج اعضا">
              <h3>سهم استخراج اعضا</h3>
              <p role="status" className="scmShareEmpty">هنوز دادهٔ سهم اعضا ثبت نشده است.</p>
            </section>
          ) : null}
          <details
            className="finFold finIncome"
            open={!economy || (!!d && !d.scm?.v)}
          >
            <summary>
              <WalletIcon aria-hidden />
              <span>{admin ? adminMobile?"فروش ثبت‌شدهٔ اشتراک‌ها":"فروش اشتراک‌ها" : "سهم قابل تسویه"}</span>
              <b>{asMoney(admin ? summary.income : summary.available)}</b>
              <AltArrowDownIcon aria-hidden />
            </summary>
            <div className="finBreak">
              {adminMobile&&<small className="adminLedgerScope">همهٔ سفارش‌های دریافت‌شده در دفتر اشتراک‌ها</small>}
              {admin ? (
                <>
                  <div>
                    <span>سهم مجموعه پیش از هزینه‌ها</span>
                    <b>{asMoney(summary.net)}</b>
                  </div>
                  <div>
                    <span>سهم مشاوران</span>
                    <b>{asMoney(summary.payout)}</b>
                  </div>
                </>
              ) : (
                <div>
                  <span>کل سهم من</span>
                  <b>{asMoney(summary.payout)}</b>
                </div>
              )}
              <div>
                <span>تسویه‌شده</span>
                <b>{asMoney(summary.settled)}</b>
              </div>
              {!(adminMobile)&&<button onClick={() => change(settlements, "تسویه‌نشده")}>
                <span>
                  تسویه‌نشده <AltArrowLeftIcon />
                </span>
                <b>{asMoney(summary.due)}</b>
              </button>}
              {adminMobile&&!summary.due&&<div><span>تسویه‌نشده</span><b>{asMoney(summary.due)}</b></div>}
              {!admin && summary.available > 0 && (
                <button onClick={() => change(settlements, available)}>
                  درخواست تسویهٔ نقدی <AltArrowLeftIcon />
                </button>
              )}
            </div>
          </details>
          {summary.requests > 0 && (
            <button
              className="finQueue"
              onClick={() => change(settlements, requested)}
            >
              <ClockCircleIcon aria-hidden />
              <span>{fa(summary.requests)} درخواست در انتظار</span>
              <b>{asMoney(summary.pending)}</b>
              <AltArrowLeftIcon aria-hidden />
            </button>
          )}
        </div>
      )}
      {settlement && hasWallet && !personal && !mobile && (
        <div className="finMethods" role="group" aria-label="نوع تسویه">
          <button aria-pressed={exchange} onClick={() => selectCash(false)}>
            سمپا کوین
          </button>
          <button aria-pressed={!exchange} onClick={() => selectCash(true)}>
            سهم اشتراک
          </button>
        </div>
      )}
      {exchange && d && (
        <SCMSettlement d={d} live={live} reload={refreshMarket} />
      )}
      {mobile&&settlement&&<>{hero("قابل تسویه",summary.available)}{recent("قابل درخواست",view.filter(o=>awaiting(o)&&!o.requested).slice(0,limit))}{recent("در انتظار و انجام‌شده",view.filter(o=>!awaiting(o)||!!o.requested).slice(0,limit))}{limit<view.length&&<button className="finNext" onClick={()=>more(limit+20)}>نمایش بیشتر</button>}</>}
      {ledger && !(mobile&&settlement) && (
        <div className="finBlock">
          <div className="finTitle">
            <h3>
              {settlement ? "سوابق تسویه" : admin ? "تراکنش‌ها" : "سوابق درآمد"}{" "}
              <small>({fa(view.length)})</small>
            </h3>
            {admin && (
              <button
                aria-label="دریافت CSV"
                disabled={!view.length}
                onClick={() => exportOrders(view, student, counselor)}
              >
                <DownloadIcon />
                CSV
              </button>
            )}
          </div>
          <div className="finFilters">
            <label>
              <MagnifierIcon />
              <input
                type="search"
                aria-label="جست‌وجو در سوابق مالی"
                value={q}
                placeholder={
                  admin ? "نام، طرح یا کد پیگیری" : "نام دانش‌آموز یا طرح"
                }
                onChange={(e) => {
                  search(e.target.value);
                  more(20);
                }}
              />
            </label>
            <button
              type="button"
              className="finFilterToggle"
              aria-expanded={filters}
              aria-label={mobile?"بازه مالی":"فیلترهای تراکنش"}
              title="فیلترها"
              data-set={!!(days || filter)}
              onClick={() => showFilters(!filters)}
            >
              <Tuning2Icon aria-hidden />
            </button>
            {(filters||mobile) && (
              <>
                <select
                  value={filter}
                  aria-label="وضعیت تراکنش"
                  onChange={(e) => {
                    setFilter(e.target.value);
                    more(20);
                  }}
                >
                  <option value="">همهٔ وضعیت‌ها</option>
                  {[
                    "تسویه‌نشده",
                    requested,
                    available,
                    paid,
                    ...(!settlement
                      ? [
                          "رایگان",
                          ...(admin
                            ? ["در انتظار پرداخت", "در حال بررسی", "ناموفق"]
                            : []),
                        ]
                      : []),
                  ].map((t) => (
                    <option key={t} value={t}>{mobile?t===requested?"در انتظار":t===available?"قابل تسویه":t:t}</option>
                  ))}
                </select>
                <select
                  hidden={mobile&&!filters}
                  value={days}
                  aria-label="بازه مالی"
                  onChange={(e) => {
                    period(+e.target.value);
                    more(20);
                  }}
                >
                  <option value={0}>کل دوره</option>
                  {[7, 30, 90].map((t) => (
                    <option key={t} value={t}>
                      {fa(t)} روز اخیر
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>
          <div className="finCaption">
            <span>
              {admin && !settlement ? "وصولی" :mobile?"جمع سهم":"کل سهم"}{" "}
              <b>
                {asMoney(
                  admin && !settlement ? results.income : results.payout,
                )}
              </b>
            </span>
            <span>{mobile?fa(view.length)+" تراکنش":<>تسویه‌نشده <b>{asMoney(results.due)}</b></>}</span>
            {(q || days > 0 || filter) && (
              <button
                aria-label="حذف فیلترها"
                onClick={() => {
                  search("");
                  setFilter("");
                  period(0);
                  more(20);
                }}
              >
                {filter || days
                  ? [filter, days ? fa(days) + " روز" : ""]
                      .filter(Boolean)
                      .join(" · ") + " ×"
                  : "پاک کردن"}
              </button>
            )}
          </div>
          {view.length ? (
            rows(view.slice(0, limit))
          ) : (
            <div className="finEmpty">{mobile&&<img src="/finance-empty-history.webp" alt=""/>}سابقه‌ای با این مشخصات پیدا نشد.</div>
          )}
          {limit < view.length && (
            <button className="finNext" onClick={() => more(limit + 20)}>
              نمایش بیشتر
            </button>
          )}
        </div>
      )}
      {page === subscription && owner && (
        <Finance owner={owner} openProfile={openProfile} />
      )}
      {(!direct || isTool)&&!(mobile&&["کیف پول","تبدیل SCM","گردش کیف پول","ابزارهای مالی"].includes(page)) ? (
        <div className="finTool">
          <div className="finTitle">
            <h3>{page}</h3>
            {periodTool && currentPeriod && (
              <div className="finPeriod">
                <select
                  aria-label="دورهٔ مالی"
                  disabled={busy}
                  value={d!.period}
                  onChange={(e) => load(e.target.value)}
                >
                  {d!.periods.map((p: Data) => (
                    <option key={p._id} value={p._id}>
                      {p.title} · {state(p.status)}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
          {page === office && admin ? (
            <Office data={admin.data} tab={3} />
          ) : isTool && d ? (
            <Economy
              key={page + ":" + d.period}
              d={d}
              tab={page}
              pick={change}
              load={load}
            />
          ) : page === "شبیه‌ساز" && admin ? (
            <div className="eco">
              <div className="ecoContent">
                <Simulation admin />
              </div>
            </div>
          ) : busy ? (
            <p role="status">بارگذاری اطلاعات…</p>
          ) : null}
        </div>
      ) : null}
      {menu && (
        <PlannerDrawer
          title="ابزارهای مالی"
          subtitle={currentPeriod?.title}
          compact
          close={() => show(false)}
        >
          <div className="finTools" data-view={coach ? "coach" : undefined}>
            {admin && (
              <>
                <h3>اشتراک‌ها</h3>
                {sectionLink(offers)}
                {sectionLink(office)}
              </>
            )}
            {economic.length > 0 && (
              <>
                <h3>دوره و فعالیت‌ها</h3>
                {economic
                  .filter(
                    (t) =>
                      !primary.includes(t) &&
                      !["کیف پول", "خزانه", "حسابرسی", "شبیه‌ساز"].includes(t),
                  )
                  .map((t) => sectionLink(t))}
              </>
            )}
            {extra.some((t) =>
              ["کیف پول", "خزانه", "حسابرسی", "شبیه‌ساز"].includes(t),
            ) && (
              <>
                <h3>دارایی و گزارش‌ها</h3>
                {extra
                  .filter((t) =>
                    ["کیف پول", "خزانه", "حسابرسی", "شبیه‌ساز"].includes(t),
                  )
                  .map((t) => sectionLink(t))}
              </>
            )}
          </div>
        </PlannerDrawer>
      )}
      {receipt && coach && !mobile && (
        <PlannerDrawer
          compact
          title="سهم من از اشتراک"
          subtitle={student(receipt.student)}
          close={() => details(undefined)}
        >
          <div className="finBreak finCoachReceipt">
            <div>
              <span>طرح</span>
              <b>{tiers[receipt.tier]}</b>
            </div>
            <div>
              <span>تاریخ خرید</span>
              <b>{date(receipt.at)}</b>
            </div>
            <div>
              <span>مبلغ اشتراک</span>
              <b>{asMoney(receipt.amount)}</b>
            </div>
            <div>
              <span>سهم من</span>
              <b>{asMoney(receipt.payout)}</b>
            </div>
            <div>
              <span>وضعیت</span>
              <b>{settlementState(receipt)}</b>
            </div>
            {receipt.requested && (
              <div>
                <span>درخواست</span>
                <b>{date(receipt.requested)}</b>
              </div>
            )}
            {receipt.settled && (
              <div>
                <span>پرداخت</span>
                <b>{date(receipt.settled)}</b>
              </div>
            )}
            {receipt.receipt && (
              <div>
                <span>شماره رسید</span>
                <b>{receipt.receipt}</b>
              </div>
            )}
          </div>
          {awaiting(receipt) && !receipt.requested && (
            <Form
              label="درخواست تسویه"
              save={async () => {
                await api("service/settlement", { order: receipt._id });
                details(undefined);
                notify("درخواست تسویه ثبت شد.");
                await coach.refresh();
              }}
            >
              <p>درخواست پرداخت سهم این اشتراک برای مدیر ارسال می‌شود.</p>
            </Form>
          )}
        </PlannerDrawer>
      )}
    </section>
  );
}
