import {useMobilePageBack} from "./MobilePageBack";
import { useEffect, useState, type ReactNode } from "react";
import {
  WalletIcon,
  ChartSquareIcon,
  Book2Icon,
  ShieldCheckIcon,
  DownloadIcon,
  RefreshIcon,
  AltArrowRightIcon,
  AltArrowLeftIcon,
  ClipboardCheckIcon,
} from "@solar-icons/react/bold-duotone";
import Economy, { fixed, type Data, state } from "./Economy";
import { token } from "./ui";
import {
  FinanceAction,
  faNum,
  money2 as cash,
  type Field,
  type Options,
  type Action,
} from "./FinanceAction";
import "./financeConsole.css";
import {Office} from "./Office";
import type {AdminData} from "./adminData";

const overview = "نمای کلی",
  sales = "تراکنش‌ها",
  costs = "هزینه‌ها",
  personal = "صورت‌حساب‌ها",
  settle = "تسویه مشاوران",
  tax = "مالیات",
  scm = "گردش SCM",
  contract = "قراردادها",
  profit = "سود و زیان",
  periods = "دوره‌های مالی",
  exportsTab = "خروجی حسابداری",
  audit = "حسابرسی",
  management = "خزانه مدیریت",
  operations = "خزانه عملیات",
  advisors = "خزانه مشاوران",
  tasks = "فعالیت‌ها",
  rates = "نرخ‌نامه",
  coupons = "کدهای تخفیف";
const stages: Data = {
  open: "باز",
  review: "بررسی",
  calculation: "محاسبه شده",
  approved: "تأیید شده",
  pending: "در انتظار پرداخت",
  settled: "تسویه شده",
  closed: "بسته",
  submitted: "ارسال شده",
  rejected: "رد شده",
  accepted: "پذیرفته",
  active: "فعال",
  expired: "منقضی",
  terminated: "خاتمه یافته",
  resolved: "پاسخ داده شده",
  matched: "تطبیق شده",
  mismatch: "مغایرت",
  failed: "ناموفق",
  "duplicate-review": "بررسی برداشت تکراری",
  "refund-pending": "درخواست استرداد",
  refunded: "مسترد شده",
  ready: "آماده پرداخت",
  undetermined: "تأیید نشده",
  exempt: "معاف",
  liable: "مشمول",
};
const titles: Data = {
  gross: "فروش ناخالص",
  collected: "دریافتی",
  discount: "تخفیف",
  refunds: "استرداد",
  corrections: "اصلاحات فروش",
  netSales: "فروش بدون ارزش افزوده",
  net: "درآمد قابل تخصیص",
  management: "مدیریت · ۳۰٪",
  operations: "عملیات · ۵٪",
  advisors: "مشاوران · ۶۵٪",
  credit: "اعتبار خرید",
  vat: "ارزش افزوده فروش",
  vatDue: "خالص ارزش افزوده",
  reserve: "تغییر ذخیره",
  fees: "کارمزد درگاه",
  expenses: "هزینه‌های واقعی",
  profit: "سود پیش از مالیات بر درآمد",
  deductible: "هزینه مستند پذیرفته",
  compensation: "حق‌الزحمه ناخالص",
  unallocated: "تخصیص نیافته",
  carry: "انتقال از دوره قبل",
  budget: "بودجه تسویه",
  taxReserve: "مانده ذخیره",
  incomePayable: "مالیات قطعی پرداختنی",
  withholding: "کسورات مشاوران",
  incomeTaxExpense: "کسری ذخیره",
  assessment: "مالیات قطعی",
  withdraw: "برداشت مدیریت",
  refund: "بازگشت وجه",
  taxPaid: "پرداخت قانونی",
  deduction: "کسورات",
  correction: "سند اصلاحی",
  release: "انتقال بودجه",
  gateway: "درگاه",
  bank: "بانک",
  sale: "فروش",
};
const categories: Options = [
  ["server", "سرور و زیرساخت"],
  ["domain", "دامنه"],
  ["software", "توسعه و نرم‌افزار"],
  ["apps", "اپلیکیشن‌ها"],
  ["gateway", "درگاه پرداخت"],
  ["sms", "پیامک"],
  ["advertising", "تبلیغات"],
  ["content", "محتوا"],
  ["legal", "حقوقی و حسابداری"],
  ["other", "سایر"],
];
const periodFlow: Data = {
  open: ["review", "پایان ماه و بررسی", "lock"],
  review: ["calculate", "محاسبه حق‌الزحمه", "lock"],
  calculation: ["approve", "تأیید و صدور سند", "approve"],
  approved: ["publish", "ثبت در دفتر و اعلام پرداختنی", "money"],
  pending: ["settle", "تکمیل تسویه", "money"],
  settled: ["close", "بستن و قفل دوره", "approve"],
};
const amount: Field = ["amount", "مبلغ به تومان", "digits"],
  evidence: Field = ["evidence", "شناسه مستند تأییدشده"],
  bank: Field[] = [
    ["date", "زمان تراکنش به وقت ایران", "date"],
    ["receipt", "شماره پیگیری بانکی"],
  ],
  taxState: Field = [
    "tax",
    "وضعیت مالیاتی",
    [
      ["pending", "در بررسی"],
      ["accepted", "پذیرفته"],
      ["rejected", "رد شده"],
    ],
  ],
  attachment: Field = ["file", "پیوست PDF یا تصویر", "file"],
  direction: Field = [
    "direction",
    "نوع اصلاح",
    [
      ["increase", "افزایش"],
      ["decrease", "کاهش"],
    ],
  ];
const date = (v: any) =>
  v
    ? new Date(v).toLocaleDateString("fa-IR", { timeZone: "Asia/Tehran" })
    : "—";
const status = (v: string) => stages[v] ?? state(v);
const coin = (v: any) => fixed(v) + " SCM";
const value = (v: any) => (v ? cash(v.value) + " / SCM" : "محاسبه نشده");
function Row({
  title,
  small,
  children,
  amount,
}: {
  title: ReactNode;
  small?: ReactNode;
  children?: ReactNode;
  amount?: ReactNode;
}) {
  return (
    <article className="f2row">
      <div>
        <strong>{title}</strong>
        {small && <small>{small}</small>}
      </div>
      {amount != null && <b>{amount}</b>}
      {children && <div className="f2buttons">{children}</div>}
    </article>
  );
}
function figures(x: Data | undefined, keys: string[]) {
  return x ? (
    <div className="f2grid">
      {keys.map((k) => (
        <div key={k}>
          <small>{titles[k]}</small>
          <b>{cash(x[k])}</b>
        </div>
      ))}
    </div>
  ) : null;
}
export default function FinanceConsole({
  d,
  load,
  busy,
  mobileCoach=false,
  back,
  adminData,
}: {
  d: Data;
  load: (period?: string) => Promise<void>;
  busy: boolean;
  mobileCoach?: boolean;
  back?:()=>void;
  adminData?:AdminData;
}) {
  const can = (k: string) => d.perms.includes(k),
    admin = can("read");
  const mobile=mobileCoach&&!admin;
  const [tab, pick] = useState(overview),
    [action, open] = useState<Action>(),
    [notice, say] = useState(""),
    [scope, setScope] = useState("month"),
    [statementId, setStatementId] = useState<string>();
  const p = d.period,
    period = { period: p },
    selected = d.periods.find((x: Data) => x._id === p),
    summary = d.summary,
    ledger = d.ledger ?? {},
    current = d.version === 2,
    mutable = current && ["open", "review"].includes(d.status),
    draft = mutable || d.status === "calculation",
    x = d.personal;
  const people: Options = d.people.map((m: Data) => [m._id, m.name]),
    member: Field = ["member", "مشاور", people],
    who = (id: string) =>
      people.find((m) => m[0] === id)?.[1] ?? (id === d.uid ? "من" : id);
  const section = admin
    ? [
        overview,
        sales,
        ...(adminData?[coupons]:[]),
        costs,
        management,
        operations,
        advisors,
        tax,
        settle,
        scm,
        contract,
        profit,
        periods,
        exportsTab,
        ...(can("audit") || can("reconcile") ? [audit] : []),
        tasks,
        rates,
      ]
    : [overview, personal, scm, contract, tasks, rates];
  const controls = (
    right: string,
    op: string,
    title: string,
    fields: Field[] = [],
    preset: Data = period,
    context?: string,
  ) =>
    can(right) ? (
      <button
        onClick={() => {
          say("");
          open({ op, title, fields, preset, context });
        }}
      >
        {title}
      </button>
    ) : null;
  async function done(op: string) {
    open(undefined);
    say(
      op === "mismatch"
        ? "مغایرت ثبت شد. واریز به دفتر نرفت."
        : op === "halt"
          ? "مغایرت ثبت شد. عملیات متوقف است."
          : "ثبت شد.",
    );
    await load(op === "open" ? undefined : p);
  }
  async function file(path: string, name: string) {
    try {
      const r = await fetch("/api/economy/v2/" + path, {
        headers: { Authorization: "Bearer " + sessionStorage.getItem(token) },
      });
      if (!r.ok) throw Error("دریافت سند انجام نشد.");
      const b = await r.blob(),
        a = document.createElement("a");
      a.download =
        "SamPa-" +
        name +
        "." +
        ({
          "application/pdf": "pdf",
          "image/png": "png",
          "image/jpeg": "jpg",
          "application/json": "json",
        }[b.type] ?? "csv");
      a.href = URL.createObjectURL(b);
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    } catch (e) {
      say((e as Error).message);
    }
  }
  const doc = (kind: string, id: string, name: string) => (
    <button onClick={() => file("file/" + kind + "/" + id, id)}>
      <DownloadIcon />
      {name}
    </button>
  );
  const policy = d.policies?.[0] ?? d.scenario ?? {};
  const rules: Field[] = [
    ["year", "سال عملکرد شمسی", "digits", policy.year],
    ["stage", "مرحله مشمولیت", "text", policy.stage],
    ["effective", "شروع نسخه به وقت ایران", "date"],
    [
      "status",
      "وضعیت قانونی",
      [
        ["undetermined", "در انتظار تأیید"],
        ["exempt", "معاف"],
        ["liable", "تأیید مشمولیت"],
      ],
      policy.status,
    ],
    ["vatStart", "شروع مشمولیت در صورت تأیید", "optionalDate"],
    ["vatBps", "نرخ ارزش افزوده به صدم درصد", "digits", policy.vatBps],
    [
      "pricing",
      "قیمت",
      [
        ["inclusive", "شامل مالیات"],
        ["exclusive", "افزودن به قیمت پایه"],
      ],
      policy.pricing,
    ],
    ["exemption", "معافیت سالانه به تومان", "digits", policy.exemption],
    [
      "brackets",
      "هر خط، سقف تجمعی به تومان و نرخ به صدم درصد با فاصله. برای آخرین سقف از - استفاده کن.",
      "bands",
      policy.brackets
        ?.map((b: Data) => (b.until ?? "-") + " " + b.bps)
        .join("\n"),
    ],
    evidence,
  ];
  const list = (items: Data[] | undefined, row: (item: Data) => ReactNode) =>
    items?.length ? (
      items.map(row)
    ) : (
      <p className="f2empty">رکوردی برای نمایش وجود ندارد.</p>
    );
  const history = (kinds: string[]) =>
    list(
      d.adjustments?.filter((a: Data) => kinds.includes(a.kind)),
      (a) => (
        <Row
          key={a._id}
          title={titles[a.kind]}
          amount={cash(a.signed ?? a.amount)}
          small={[
            a.reason,
            a.evidence,
            a.receipt,
            a.original,
            a.order,
            a.kind === "assessment"
              ? "آزادسازی " + cash(a.release) + " · کسری " + cash(a.shortfall)
              : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        />
      ),
    );
  const metrics = scope === "month" ? summary : d.report?.[scope];
  const scopePick = (
    <div className="f2buttons">
      {[
        ["month", "ماه"],
        ["quarter", "فصل"],
        ["annual", "سال"],
      ].map(([key, title]) => (
        <button
          key={key}
          aria-pressed={scope === key}
          onClick={() => setScope(key)}
        >
          {title}
        </button>
      ))}
    </div>
  );
  const next = periodFlow[d.status];
  const tally = (k: string) =>
    d.statements
      .filter((s: Data) => s.period === p)
      .reduce((a: bigint, s: Data) => a + BigInt(s[k]), 0n);
  const myPeriod = (id: string) =>
    faNum(d.periods.find((q: Data) => q._id === id)?.title);
  const totals = (
    <>
      <Row title="پرداخت شده" amount={cash(tally("paid"))} />
      <Row
        title="مانده مشاوران"
        amount={cash(tally("remaining"))}
        small={"سررسید " + date(d.due)}
      />
    </>
  );
  const tools="ابزارهای مالی";
  useEffect(()=>{if(!mobile&&tab===tools)pick(overview);},[mobile,tab]);
  const switchTab = (v: string) => {
    setStatementId(undefined);
    pick(v);
    say("");
  };
  const myStatement=d.statements.find((s:Data)=>s.period===p);
  const heroAmount=(v:any)=><>{cash(v).replace(" تومان","")}{v!=null&&<span> تومان</span>}</>;
  const detail=mobile&&tab===personal?d.statements.find((s:Data)=>s._id===statementId):undefined;
  const mobileTitle=detail?"صورت‌حساب":tab===overview?"امور مالی":tab;
  const mobileBack=()=>detail?setStatementId(undefined):tab===overview?back?.():[contract,rates].includes(tab)?switchTab(tools):switchTab(overview);
  const sharedBack=useMobilePageBack({title:mobileTitle,onBack:mobileBack,enabled:mobile,priority:detail||[contract,rates].includes(tab)?30:tab===overview?10:20});
  return (
    <section className={"f2"+(mobile?" cfMobile":"")+(detail?" cfStatementDetail":"")}  dir="rtl" aria-label="امور مالی">
      {mobile&&<div className="cfHeading" style={sharedBack?{justifyContent:"flex-end"}:undefined}>{!sharedBack&&<><button aria-label="بازگشت" onClick={mobileBack}><AltArrowRightIcon/></button><h2>{mobileTitle}</h2></>}<button aria-label="به‌روزرسانی" disabled={busy} onClick={()=>load(p)}><RefreshIcon/></button></div>}
      <header className="f2head">
        <div>
          <WalletIcon />
          <h2>{admin ? "امور مالی مجموعه" : "امور مالی من"}</h2>
        </div>
        <div>
          {p && (
            <select
              aria-label="دوره مالی"
              disabled={mobile&&busy}
              value={p}
              onChange={(e) => {
                open(undefined);
                setStatementId(undefined);
                say("");
                void load(e.target.value);
              }}
            >
              {d.periods.map((v: Data) => (
                <option key={v._id} value={v._id}>
                  {faNum(v.title)}{!mobile&&" · "+status(v.status)}
                </option>
              ))}
            </select>
          )}
          {mobile&&p&&<span className="cfPeriodStatus">{status(d.status)}</span>}
          <button
            aria-label="به‌روزرسانی"
            disabled={busy}
            onClick={() => load(p)}
          >
            <RefreshIcon />
          </button>
        </div>
      </header>
      <div className="f2layout">
        {admin&&<div className="adminFinancePicker"><label>بخش مالی<select aria-label="انتخاب بخش مالی" value={tab} onChange={e=>switchTab(e.target.value)}>{[["نمای کلی",[overview]],["فروش و تسویه",[sales,costs,settle,coupons]],["خزانه‌ها",[management,operations,advisors,scm]],["گزارش و مدیریت",[tax,contract,profit,periods,exportsTab,audit,tasks,rates]]].map(([label,entries])=><optgroup key={String(label)} label={String(label)}>{(entries as string[]).filter(s=>section.includes(s)).map(s=><option key={s}>{s}</option>)}</optgroup>)}</select></label></div>}
        <nav aria-label="بخش‌های مالی">
          {section.map((s, i) => {
            const Icon =
              i === 0
                ? ChartSquareIcon
                : s === audit
                  ? ShieldCheckIcon
                  : i < 7
                    ? WalletIcon
                    : Book2Icon;
            return (
              <button
                key={s}
                onClick={() => switchTab(s)}
                aria-current={tab === s ? "page" : undefined}
              >
                <Icon />
                {s}
              </button>
            );
          })}
        </nav>
        <div className="f2body">
          {d.halt && <p role="alert">به علت مغایرت، عملیات مالی متوقف است.</p>}
          {notice && <p role="status">{notice}</p>}
          {p && !current && (
            <p>دورهٔ آرشیوی · مبالغ و ساختار قبلی حفظ شده‌اند.</p>
          )}
          {tab !== overview && !mobile && <h3>{tab}</h3>}
          {tab===coupons&&admin&&adminData&&<Office data={adminData} tab={3} couponsOnly/>}
          {tab===overview&&mobile&&<><div className="cfMoney"><small>{myStatement?"مانده صورت‌حساب":draft?"برآورد دوره":"حق‌الزحمه من"}</small><strong>{heroAmount(myStatement?.remaining??x.estimate)}</strong><footer><span className="cfPeriodStatus">{status(d.status)}</span><button onClick={()=>{switchTab(personal);setStatementId(myStatement?._id)}}>مشاهده صورت‌حساب</button></footer></div><section className="cfSection"><h3>پیگیری مالی</h3>{[personal,tasks].map(t=><button className="finLink" key={t} onClick={()=>switchTab(t)}><span className="cfLinkIcon">{t===personal?<Book2Icon/>:<ClipboardCheckIcon/>}</span><span className="cfLinkMain">{t}<small>{t===personal?faNum(selected?.title):faNum(d.tasks?.length)+" فعالیت این دوره"}</small></span><AltArrowLeftIcon/></button>)}</section><section className="cfSection"><h3>گردش SCM</h3><div className="cfMetrics">{[["واحد ثبت‌شده",x.units],["در انتظار",x.pending],["نگه‌داشته",x.held],["برگشتی",x.returned]].map(([k,v])=><div key={k}><small>{k}</small><b>{coin(v)}</b></div>)}</div><button className="finLink" onClick={()=>switchTab(scm)}>جزئیات گردش SCM<AltArrowLeftIcon/></button></section><section className="cfSection"><h3>سایر ابزارها</h3><button className="finLink" onClick={()=>switchTab(tools)}>قراردادها و نرخ‌نامه<AltArrowLeftIcon/></button></section></>}
          {mobile&&tab===tools&&<section className="cfSection">{[contract,rates,tasks].map(t=><button key={t} className="finLink" onClick={()=>switchTab(t)}>{t}<AltArrowLeftIcon/></button>)}</section>}
          {tab === overview && !mobile && (
            <>
              <div className={"f2hero " + (draft ? "isEstimate" : "")}>
                <small>
                  {!p
                    ? "هنوز دوره‌ای باز نشده"
                    : (draft ? "برآورد دوره" : "وضعیت دوره") +
                      " · " +
                      status(d.status)}
                </small>
                <h3>{admin ? "درآمد قابل تخصیص" : "حق‌الزحمه من"}</h3>
                <strong>
                  {cash(
                    admin
                      ? summary?.net
                      : (x.estimate ??
                          d.statements.find((s: Data) => s.period === p)?.due),
                  )}
                </strong>
                <span>
                  {draft ? "ارزش تخمینی" : "ارزش قطعی"} ·{" "}
                  {value(admin ? summary?.value : x.value)}
                </span>
                {admin && summary && (
                  <>
                    <div className="f2split">
                      <i />
                      <i />
                      <i />
                    </div>
                    <div className="f2shares">
                      <span>۳۰٪ مدیریت</span>
                      <span>۵٪ عملیات</span>
                      <span>۶۵٪ مشاوران</span>
                    </div>
                  </>
                )}
              </div>
              {admin ? (
                <>
                  {adminData&&<button type="button" onClick={()=>switchTab(coupons)}>ساخت کد یک‌بارمصرف ۱۰۰٪</button>}
                  {figures(summary, [
                    "gross",
                    "netSales",
                    "management",
                    "operations",
                    "advisors",
                    "vatDue",
                    "reserve",
                    "profit",
                  ])}
                  {current && totals}
                  <button onClick={() => switchTab(periods)}>
                    مدیریت دوره‌ها
                  </button>
                </>
              ) : (
                <>
                  <Row title="موجودی عملکرد" amount={coin(x.balance)} />
                  <Row title="تأییدشده دوره" amount={coin(x.units)} />
                  <Row title="منتظر بررسی" amount={coin(x.pending)} />
                  <Row title="فریز شده" amount={coin(x.held)} />
                  <button onClick={() => switchTab(personal)}>
                    صورت‌حساب‌های من
                  </button>
                </>
              )}
            </>
          )}
          {tab === sales && (
            <>
              {figures(summary, [
                "gross",
                "discount",
                "collected",
                "refunds",
                "netSales",
                "vat",
              ])}
              <div className="f2buttons">
                {controls(
                  "policy",
                  "tariff",
                  "تغییر تعرفه",
                  [
                    [
                      "tier",
                      "طرح",
                      [
                        ["base", "همراه پایه"],
                        ["smart", "همراه آزمون"],
                        ["all", "همراه نزدیک"],
                      ],
                    ],
                    ["amount", "قیمت پایه به تومان", "number"],
                    ["days", "روز", "number", "30"],
                    [
                      "enabled",
                      "وضعیت",
                      [
                        ["true", "فعال"],
                        ["false", "غیرفعال"],
                      ],
                    ],
                  ],
                  {},
                  "قیمت پیش از اعمال مالیات افزوده ثبت می‌شود. تغییر تعرفه می‌تواند تخفیف ماه اول را غیرفعال کند.",
                )}
                {mutable &&
                  controls("pay", "refund", "ثبت استرداد", [
                    ["order", "شناسه سفارش"],
                    amount,
                    ...bank,
                    evidence,
                  ])}
                {mutable &&
                  controls("reconcile", "reconcile", "ورود رسید بانکی", [
                    ["order", "شناسه سفارش"],
                    ["reference", "مرجع تأیید درگاه"],
                    ["fee", "کارمزد", "digits"],
                    ["settled", "تسویه اعلامی درگاه", "digits"],
                    ["amount", "واریزی واقعی بانک", "digits"],
                    ...bank,
                    evidence,
                    taxState,
                  ])}
              </div>
              <details>
                <summary>تعرفه‌های ثبت‌شده پیش از مالیات افزوده</summary>
                {list(d.offers, (r) => (
                  <Row
                    key={r.tier}
                    title={
                      (
                        {
                          base: "همراه پایه",
                          smart: "همراه آزمون",
                          all: "همراه نزدیک",
                        } as Data
                      )[r.tier] ?? r.tier
                    }
                    small={
                      faNum(r.days) +
                      " روز · " +
                      (r.enabled ? "فعال" : "غیرفعال")
                    }
                    amount={cash(r.amount)}
                  />
                ))}
              </details>
              {list(d.sales, (r) => (
                <Row
                  key={r.order}
                  title={r.order}
                  small={[
                    date(r.paidAt),
                    r.provider,
                    r.reference,
                    r.track,
                    r.bankRef,
                    "قیمت " + cash(r.list),
                    "تخفیف " + cash(r.discount),
                    "پایه " + cash(r.base),
                    "ارزش افزوده " + cash(r.vat),
                    "سیاست " + r.policy,
                    "استرداد " + cash(r.refunded),
                    r.receipt
                      ? "واریزی " +
                        cash(r.settled) +
                        " · کارمزد " +
                        cash(r.fee) +
                        " · پیگیری " +
                        r.receipt
                      : "در انتظار تطبیق",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  amount={cash(r.total)}
                >
                  {mutable &&
                    !r.receipt &&
                    controls(
                      "reconcile",
                      "reconcile",
                      "تطبیق واریز",
                      [
                        ["fee", "کارمزد", "digits"],
                        ["settled", "تسویه درگاه", "digits"],
                        ["amount", "واریزی بانک", "digits"],
                        ...bank,
                        evidence,
                        taxState,
                      ],
                      { period: p, order: r.order, reference: r.reference },
                      r.order,
                    )}
                </Row>
              ))}
              <details>
                <summary>رسیدهای تطبیق</summary>
                {list(d.matches, (r) => (
                  <Row
                    key={r._id}
                    title={status(r.status) + " · " + r.order}
                    small={
                      r.receipt +
                      " · کارمزد " +
                      cash(r.reportedFee) +
                      " · اختلاف درگاه " +
                      cash(r.delta) +
                      " · اختلاف بانک " +
                      cash(r.bankDelta)
                    }
                    amount={cash(r.amount)}
                  />
                ))}
              </details>
              <details>
                <summary>سفارش‌های باز، ناموفق و در بررسی</summary>
                {list(d.issues, (r) => (
                  <Row
                    key={r.number}
                    title={status(r.paymentState)}
                    small={r.number}
                    amount={cash(r.amount)}
                  />
                ))}
              </details>
            </>
          )}
          {tab === costs && (
            <>
              {mutable &&
                controls("money", "expense", "ثبت هزینه مستند", [
                  ["title", "عنوان"],
                  ["category", "دسته", categories],
                  amount,
                  ["inputVat", "ارزش افزوده داخل مبلغ", "digits", "0"],
                  ["payer", "پرداخت‌کننده"],
                  ["supplier", "تأمین‌کننده"],
                  ["invoice", "شماره فاکتور"],
                  ...bank,
                  attachment,
                ])}
              {list(d.costs, (c) => (
                <Row
                  key={c._id}
                  title={c.title + " · " + status(c.status)}
                  small={[
                    c.invoice,
                    c.supplier,
                    date(c.date),
                    "وضعیت مالیاتی " +
                      (c.tax === "pending" ? "در بررسی" : status(c.tax)),
                  ].join(" · ")}
                  amount={cash(c.amount)}
                >
                  {c.attachment && doc("attachments", c.attachment, "مستند")}
                  {mutable && c.status === "submitted" && (
                    <>
                      {controls(
                        "expense",
                        "accept",
                        "تأیید هزینه",
                        [taxState],
                        { id: c._id },
                      )}
                      {controls("expense", "reject", "رد هزینه", [], {
                        id: c._id,
                      })}
                    </>
                  )}
                  {mutable &&
                    c.status === "approved" &&
                    c.tax === "pending" &&
                    controls("expense", "classify", "تعیین پذیرش", [taxState], {
                      id: c._id,
                    })}
                </Row>
              ))}
            </>
          )}

          {[management, operations, advisors].includes(tab) && (
            <>
              <small>حساب داخلی دفتر کل · مانده از دوره‌های ثبت شده</small>
              {tab === management && (
                <>
                  <Row
                    title="قابل برداشت"
                    amount={cash(ledger.management ?? 0)}
                  />
                  {figures(summary, ["management"])}
                  {mutable &&
                    controls(
                      "pay",
                      "withdraw",
                      "ثبت برداشت",
                      [amount, ...bank, evidence],
                      { period: p, account: "management" },
                    )}
                  {history(["withdraw"])}
                </>
              )}
              {tab === operations && (
                <>
                  <Row
                    title="مانده عملیات"
                    amount={cash(ledger.operations ?? 0)}
                  />
                  {figures(summary, [
                    "operations",
                    "expenses",
                    "fees",
                    "deductible",
                  ])}
                  <button onClick={() => switchTab(costs)}>
                    هزینه‌ها و مستندات
                  </button>
                </>
              )}
              {tab === advisors && (
                <>
                  <Row
                    title="مانده تخصیص نیافته"
                    amount={cash(ledger.advisors ?? 0)}
                  />
                  {figures(summary, [
                    "advisors",
                    "carry",
                    "budget",
                    "unallocated",
                  ])}
                  {totals}
                  {mutable &&
                    controls("approve", "release", "انتقال مانده دوره بسته", [
                      ["original", "شناسه دوره مبنا"],
                      amount,
                      evidence,
                    ])}
                  {history(["release"])}
                </>
              )}
            </>
          )}
          {tab === tax && (
            <>
              <p>
                {d.taxpayer.kind} · {d.taxpayer.activity} · اینتاکد{" "}
                {faNum(d.taxpayer.intacode)}
              </p>
              <small>
                سناریوی ۱۴۰۵ فقط برای برآورد است. تا تأیید مشمولیت و تاریخ شروع،
                مبلغی بابت ارزش افزوده اضافه نمی‌شود.
              </small>
              {figures(
                {
                  ...ledger,
                  vat: summary?.vat,
                  credit: summary?.credit,
                  vatDue: summary?.vatDue,
                },
                [
                  "vat",
                  "credit",
                  "vatDue",
                  "taxReserve",
                  "incomePayable",
                  "withholding",
                ],
              )}
              <Row
                title="برآورد مالیات بر درآمد سال"
                small={
                  "مبنای مشمول " +
                  cash(d.report?.tax?.taxable) +
                  " · حق‌الزحمه مصوب " +
                  cash(d.report?.approved)
                }
                amount={
                  d.report?.tax?.estimate == null
                    ? "نیازمند تعیین سیاست"
                    : cash(d.report.tax.estimate)
                }
              />
              <div className="f2buttons">
                {controls(
                  "simulate",
                  "estimate",
                  "شبیه‌سازی مالیات",
                  [
                    ...rules.filter(
                      ([key]) =>
                        ![
                          "status",
                          "effective",
                          "vatStart",
                          "evidence",
                          "stage",
                        ].includes(key),
                    ),
                    ["list", "قیمت اصلی", "digits"],
                    ["base", "پس از تخفیف", "digits"],
                    ["sales", "فروش سال بدون مالیات", "digits"],
                    ["cost", "هزینه مستند", "digits"],
                    ["compensation", "حق‌الزحمه مصوب", "digits"],
                  ],
                  {
                    status: "undetermined",
                    effective: new Date().toISOString(),
                    vatStart: null,
                    evidence: "شبیه‌سازی داخلی",
                    stage: "آزمایشی",
                  },
                  "فقط برآورد فرض مشمولیت، بدون تغییر سیاست یا مبلغ سفارش",
                )}
                {controls(
                  "policy",
                  "tax",
                  "ثبت نسخه مقررات",
                  rules,
                  {},
                  "تنها پس از تأیید قانونی، وضعیت مشمول را انتخاب کنید. نرخ‌ها به صدم درصد هستند. ۱۰۰۰ یعنی ۱۰٪.",
                )}
                {mutable && (
                  <>
                    {controls("approve", "reserve", "تعدیل ذخیره", [
                      ["year", "سال عملکرد", "digits"],
                      amount,
                      direction,
                      evidence,
                    ])}
                    {controls(
                      "approve",
                      "assessment",
                      "ثبت مالیات قطعی",
                      [
                        ["year", "سال عملکرد پایان یافته", "digits"],
                        amount,
                        evidence,
                      ],
                      period,
                      "مازاد ذخیره به درآمد قابل تخصیص این دوره برمی‌گردد.",
                    )}
                    {controls("pay", "taxPaid", "ثبت پرداخت", [
                      [
                        "account",
                        "حساب",
                        [
                          ["vat", "ارزش افزوده"],
                          ["incomePayable", "مالیات قطعی"],
                          ["withholding", "کسورات"],
                        ],
                      ],
                      amount,
                      ...bank,
                      evidence,
                    ])}
                  </>
                )}
              </div>
              <details>
                <summary>نسخه‌های مقررات</summary>
                {list(d.policies, (r) => (
                  <Row
                    key={r._id}
                    title={faNum(r.year) + " · " + status(r.status)}
                    small={
                      date(r.effective) + " · " + r.evidence + " · " + r._id
                    }
                    amount={"معافیت " + cash(r.exemption)}
                  />
                ))}
              </details>
              {history(["reserve", "assessment", "taxPaid"])}
            </>
          )}
          {(tab === settle || tab === personal) && (
            <>
              {admin && current && totals}
              {mutable &&
                controls("money", "deduction", "ثبت کسورات مشاور", [
                  member,
                  ["title", "مبنای قانونی"],
                  amount,
                  evidence,
                ])}
              {admin &&
                current &&
                d.adjustments
                  .filter(
                    (a: Data) =>
                      a.kind === "deduction" &&
                      !d.adjustments.some(
                        (x: Data) =>
                          x.original === a._id && x.kind === "reverseDeduction",
                      ),
                  )
                  .map((a: Data) => (
                    <Row
                      key={a._id}
                      title={who(a.member) + " · " + a.title}
                      small={a.evidence}
                      amount={cash(a.amount)}
                    >
                      {mutable &&
                        controls(
                          "approve",
                          "reverseDeduction",
                          "برگشت کسورات",
                          [evidence],
                          { period: p, original: a._id },
                        )}
                    </Row>
                  ))}
              {mobile&&!detail&&<section className="cfSection">{d.statements.length?d.statements.map((s:Data)=><button className="finLink" key={s._id} onClick={()=>setStatementId(s._id)}><span>{myPeriod(s.period)}<small>{status(s.status)}</small></span><b>{cash(s.remaining)}</b><AltArrowLeftIcon/></button>):<div className="cfEmpty"><img src="/mentor-empty-history.webp" alt=""/><b>صورت‌حسابی ثبت نشده</b></div>}</section>}
              {detail&&<><div className="cfMoney"><small>مانده پرداخت‌نشده</small><strong>{heroAmount(detail.remaining)}</strong><footer>{status(detail.status)}</footer></div><section className="cfFacts"><h3>محاسبه صورت‌حساب</h3>{[["مبلغ ناخالص",cash(detail.gross)],["کسورات",cash(detail.deduction)],["مبلغ پرداخت‌شده",cash(detail.paid)],["مانده",cash(detail.remaining)],["واحد ثبت‌شده",coin(detail.units)]].map(([label,val])=><div key={label}><span>{label}</span><b>{val}</b></div>)}</section></>}
              {(!mobile||detail)&&list(
                d.statements.filter((s: Data) => detail?s._id===detail._id:!admin || s.period === p),
                (s) => (
                  <Row
                    key={s._id}
                    title={
                      detail?undefined:who(s.member) +
                      " · " +
                      myPeriod(s.period) +
                      " · " +
                      status(s.status)
                    }
                    amount={detail?undefined:cash(mobile?s.remaining:s.due)}
                    small={detail?undefined:[
                      s.version === 2
                        ? "ناخالص " +
                          cash(s.gross) +
                          " · کسورات " +
                          cash(s.deduction) +
                          " · " +
                          coin(s.units)
                        : "آرشیو",
                      (mobile?"پرداخت شده "+cash(s.paid):undefined),
                      s.receipt,
                      s.paidAt && date(s.paidAt),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  >
                    {admin && (
                      <details>
                        <summary>شناسه صورت‌حساب</summary>
                        <bdi dir="ltr">{s._id}</bdi>
                      </details>
                    )}
                    {s.status === "pending" &&
                      controls(
                        "pay",
                        "pay",
                        "ثبت پرداخت بانکی",
                        [["receipt", "شماره پیگیری سند تسویه تأییدشده"]],
                        { id: s._id },
                        who(s.member) +
                          " · " +
                          cash(s.remaining) +
                          " · ابتدا سند مستقل بانک را وارد کنید.",
                      )}
                    {d.documents
                      .filter((r: Data) => r.statement === s._id)
                      .map((r: Data) => (
                        <span key={r._id}>
                          {doc(
                            "documents",
                            r._id,
                            r.stage === "paid" ? "رسید PDF" : "صورت‌حساب PDF",
                          )}
                        </span>
                      ))}
                    {!admin &&
                      s.version === 2 &&
                      controls(
                        "member",
                        "dispute",
                        "درخواست بررسی",
                        [["text", "شرح درخواست"]],
                        { id: s._id },
                        mobile?myPeriod(s.period)+" · "+cash(s.remaining):undefined,
                      )}
                  </Row>
                ),
              )}
              <h4>درخواست‌های بررسی</h4>
              {list(d.disputes, (r) => (
                <Row
                  key={r._id}
                  title={r.text}
                  small={r.response ?? status(r.status)}
                >
                  {r.status === "open" &&
                    controls(
                      "approve",
                      "resolve",
                      "ثبت پاسخ",
                      [],
                      { id: r._id },
                      "پاسخ به مشاور را در قسمت دلیل ثبت کنید.",
                    )}
                </Row>
              ))}
            </>
          )}
          {tab === scm && (
            <>
              <small>
                SCM واحد داخلی سنجش عملکرد است. فقط واحدهای تأییدشده همین دوره
                در تسویه اثر دارند.
              </small>
              {admin ? (
                <>
                  <Row title="در گردش" amount={coin(d.vault?.circulation)} />
                  <Row title="فریز شده خزانه" amount={coin(d.vault?.frozen)} />
                  <Row
                    title="واجد شرایط این دوره"
                    amount={coin(summary?.units)}
                  />
                </>
              ) : (
                <>
                  <Row title="موجودی فعلی" amount={coin(x.balance)} />
                  <Row
                    title="واحدهای بازگشته به خزانه"
                    amount={coin(x.returned)}
                  />
                  <Row title="در انتظار بررسی" amount={coin(x.pending)} />
                </>
              )}
              <Row
                title={draft ? "ارزش تخمینی" : "ارزش قطعی"}
                amount={value(admin ? summary?.value : x.value)}
              />
              {list(d.tasks, (r) => (
                <Row
                  key={r._id}
                  title={r.rate.title}
                  small={
                    r.code +
                    " · " +
                    date(r.performed) +
                    " · " +
                    (r.frozen ? "فریز" : status(r.status))
                  }
                  amount={coin(
                    String(
                      Object.values(r.scm ?? {}).reduce<bigint>(
                        (a, n) => a + BigInt(String(n)),
                        0n,
                      ),
                    ),
                  )}
                >
                  {mutable &&
                    ["draft", "assigned", "inProgress"].includes(r.status) &&
                    controls(
                      "review",
                      "exclude",
                      "رد فعالیت ناتمام",
                      [],
                      { id: r._id },
                      r.rate.title,
                    )}
                  {mutable &&
                    r.status === "approved" &&
                    controls(
                      "review",
                      "hold",
                      r.frozen ? "رفع فریز" : "فریز فعالیت",
                      [],
                      { id: r._id, frozen: !r.frozen },
                    )}
                </Row>
              ))}
            </>
          )}
          {tab === contract && (
            <>
              {controls(
                "money",
                "contract",
                "قرارداد جدید",
                [
                  member,
                  ["identity", "نام و نام خانوادگی"],
                  ["nationalId", "کد ملی", "digits"],
                  ["number", "شماره قرارداد"],
                  [
                    "previous",
                    "قرارداد پیشین در صورت تمدید",
                    d.contracts.map((c: Data) => [
                      c._id,
                      c.identity + " · " + c.number,
                    ]),
                  ],
                  ["start", "شروع", "date"],
                  ["end", "پایان", "date"],
                  [
                    "book",
                    "نسخه نرخ‌نامه",
                    d.books
                      .filter((r: Data) => r.status === "published")
                      .map((r: Data) => [
                        r._id,
                        date(r.effective) + " · " + r._id.slice(0, 8),
                      ]),
                  ],
                  ["iban", "شماره شبا با IR"],
                  ["account", "شماره حساب", "digits"],
                  ["insurance", "وضعیت بیمه"],
                  ["deduction", "کسورات قانونی"],
                  ["deadline", "شرایط مهلت تسویه"],
                  attachment,
                ],
                {},
                "ساختار ۳۰ / ۵ / ۶۵ · فایل امضا شده را پیوست کنید.",
              )}
              {list(d.contracts, (c) => (
                <Row
                  key={c._id}
                  title={c.identity + " · " + c.number}
                  small={[
                    status(c.status),
                    date(c.start) + " تا " + date(c.end),
                    c.masked,
                    c.deadline,
                    c.insurance,
                    c.deduction,
                    c.renewedAt ? "تمدید " + date(c.renewedAt) : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                >
                  {doc("attachments", c.attachment, "قرارداد امضا شده")}
                  {can("pay") && doc("contracts", c._id, "اطلاعات بانکی")}
                  {c.status === "active" &&
                    controls(
                      "money",
                      "terminate",
                      "خاتمه همکاری",
                      [["end", "زمان خاتمه", "date"]],
                      { id: c._id },
                    )}
                </Row>
              ))}
            </>
          )}
          {tab === periods && (
            <>
              {next &&
                current &&
                controls(
                  next[2],
                  next[0],
                  next[1],
                  [],
                  period,
                  faNum(selected?.title) +
                    " · " +
                    status(d.status) +
                    " · " +
                    cash(summary?.net),
                )}
              {(!p || d.status === "closed" || !current) &&
                controls(
                  "lock",
                  "open",
                  "افتتاح ماه مالی",
                  [
                    ["year", "سال شمسی", "number"],
                    ["month", "ماه شمسی ۱ تا ۱۲", "number"],
                    ["due", "مهلت تسویه طبق قرارداد", "date"],
                    ["refundDays", "مهلت استرداد به روز", "number"],
                    [
                      "calls",
                      "تماس‌ها",
                      [
                        ["pending", "در انتظار تصویب"],
                        ["actualWithEvidence", "زمان واقعی با مستندات"],
                      ],
                    ],
                  ],
                  {},
                )}
              {mutable &&
                controls("approve", "correction", "سند اصلاحی دوره بسته", [
                  [
                    "original",
                    "دوره مبنا",
                    d.periods
                      .filter((r: Data) => r.status === "closed")
                      .map((r: Data) => [r._id, faNum(r.title)]),
                  ],
                  direction,
                  amount,
                  ["vat", "بخش ارزش افزوده", "digits", "0"],
                  evidence,
                ])}
              {list(d.periods, (q) => (
                <Row
                  key={q._id}
                  title={faNum(q.title) + " · " + status(q.status)}
                  small={q._id}
                >
                  <button onClick={() => load(q._id)}>انتخاب دوره</button>
                </Row>
              ))}
              {history(["correction"])}
            </>
          )}
          {tab === profit && (
            <>
              {scopePick}
              {figures(metrics, [
                "gross",
                "discount",
                "refunds",
                "corrections",
                "netSales",
                "expenses",
                "compensation",
                "profit",
              ])}
            </>
          )}
          {tab === exportsTab && current && (
            <>
              {scopePick}
              <p>گزارش داخلی برای حسابدار · ارقام دوره‌های باز موقت هستند.</p>
              <div className="f2buttons">
                {["pdf", "csv"].map((f) => (
                  <button
                    key={f}
                    onClick={() =>
                      file(
                        "report?period=" +
                          p +
                          "&scope=" +
                          (scope === "annual" ? "year" : scope) +
                          "&format=" +
                          f,
                        scope + "-" + p,
                      )
                    }
                  >
                    <DownloadIcon />
                    {f.toUpperCase()}
                  </button>
                ))}
              </div>
            </>
          )}
          {tab === audit && (
            <>
              {controls(
                "reconcile",
                "reconcileBooks",
                "کنترل توازن دفتر کل",
                [],
                {},
              )}
              {d.halt &&
                d.incident &&
                controls(
                  "reconcile",
                  "clearAudit",
                  "بررسی دوباره و رفع توقف",
                  [],
                  { id: d.incident },
                )}
              {d.checks?.length > 0 && (
                <details>
                  <summary>نتایج کنترل توازن</summary>
                  {list(d.checks, (c) => (
                    <Row
                      key={c._id}
                      title={date(c.at) + " · " + (c.ok ? "تراز" : "مغایرت")}
                      small={
                        c.issues.join(" · ") ||
                        "رسید بانکی در انتظار " + faNum(c.bankPending)
                      }
                    />
                  ))}
                </details>
              )}
              <details>
                <summary>دفتر روزنامه</summary>
                {list(d.journal, (j) => (
                  <Row
                    key={j._id}
                    title={
                      (titles[j.debit] ?? j.debit) +
                      " ← " +
                      (titles[j.credit] ?? j.credit)
                    }
                    small={j.reason + " · " + j.ref}
                    amount={
                      j.asset === "TOMAN" ? cash(j.amount) : coin(j.amount)
                    }
                  />
                ))}
              </details>
              {list(d.audit, (r) => (
                <Row
                  key={r._id}
                  title={r.op + " · " + who(r.by)}
                  small={date(r.at) + " · " + r.reason + " · " + r._id}
                />
              ))}
            </>
          )}
          {(tab === tasks || tab === rates) && (
            <Economy
              key={tab + p}
              tab={tab}
              pick={switchTab}
              d={d}
              load={load}
            />
          )}
        </div>
      </div>
      {action && (
        <FinanceAction a={action} close={() => open(undefined)} done={done} mobileReview={mobile&&action.op==="dispute"} />
      )}
    </section>
  );
}
