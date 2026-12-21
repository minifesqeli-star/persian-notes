import { useEffect, useRef, useState, ReactNode } from "react";
import {
  WalletIcon,
  AltArrowLeftIcon,
  RefreshIcon,
  CheckCircleIcon,
} from "@solar-icons/react/bold-duotone";
import { api, digits } from "./ui";
import { PlannerDrawer } from "./PlannerDrawer";
import "./economy.css";

export type Data = Record<string, any>;
export type Field = [
  name: string,
  label: string,
  type?: string | string[][],
  initial?: string,
];
export type Action = {
  title: string;
  op: string;
  fields?: Field[];
  prepare?: (values: Record<string, string>) => Data;
  context?: string;
  preview?: string;
};
export type Open = (a: Action) => void;
export const money = (x: unknown) =>
  x == null ? "—" : BigInt(String(x)).toLocaleString("fa-IR");
export function fixed(x: string | undefined) {
  if (x == null) return "—";
  const v = String(x).padStart(7, "0"),
    f = v.slice(-6).replace(/0+$/, "");
  return (
    money(v.slice(0, -6)) +
    (f ? "٫" + f.replace(/\d/g, (c) => "۰۱۲۳۴۵۶۷۸۹"[+c]) : "")
  );
}
export const dt = (s: string) =>
  new Date(s).toLocaleDateString("fa-IR", { timeZone: "Asia/Tehran" });
const status: Record<string, string> = {
  open: "باز",
  review: "بازبینی",
  locked: "قفل‌شده",
  approved: "تأییدشده",
  payable: "قابل پرداخت",
  partial: "تسویهٔ جزئی",
  settled: "تسویه‌شده",
  pending: "نیازمند تصویب",
  draft: "پیش‌نویس",
  assigned: "واگذار شده",
  inProgress: "در حال انجام",
  submitted: "ارسال‌شده",
  underReview: "در بررسی",
  rejected: "رد شده",
  verified: "بررسی‌شده",
  paid: "پرداخت شده",
  resolved: "پاسخ داده شد",
  proposed: "پیشنهادی",
  published: "منتشرشده",
  waiting: "در انتظار",
  reserved: "رزروشده",
  failed: "ناموفق",
  processing: "در حال پرداخت",
  recycled: "بازخرید شد",
  completed: "انجام شد",
  cancelled: "لغو شد",
};
export const state = (v: string) => status[v] || v;
export function Line({
  title,
  sub,
  value,
  children,
}: {
  title: ReactNode;
  sub?: ReactNode;
  value?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="ecoLine">
      <div>
        <b>{title}</b>
        {sub && <small>{sub}</small>}
      </div>
      <strong>{value}</strong>
      {children && <div className="ecoActions">{children}</div>}
    </div>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return <p className="ecoEmpty">{children}</p>;
}
export const labels: Record<string, string> = {
  gross: "فروش ناخالص",
  collected: "وصول نقدی",
  recognized: "درآمد شناسایی‌شده",
  deferred: "درآمد انتقالی",
  receivables: "طلب از خریدار",
  expenses: "هزینهٔ جاری",
  obligations: "تعهدات",
  contracts: "از جمله سهم قراردادی مشاور",
  refundLiability: "از جمله بازگشت وجه",
  reimbursements: "بازپرداخت اعضا",
  operatingReserve: "ذخیرهٔ عملیاتی",
  deficit: "کسری",
  surplus: "ماندهٔ قابل توزیع",
  payroll: "حق‌الزحمهٔ اعضا",
  unallocated: "تخصیص نیافته",
  management: "سهم مدیریت",
  manager: "نقدی مدیریت",
  reserve: "سهم پشتوانه",
  activity: "حق‌الزحمهٔ فعالیت",
  reimbursement: "بازپرداخت هزینه",
  previous: "ماندهٔ دوره‌های قبل",
  deductions: "کسورات",
  paid: "پرداخت نقدی",
  remaining: "ماندهٔ این دوره",
  outstanding: "ماندهٔ پرداخت اعضا",
  converted: "تبدیل به سکه",
  held: "در انتظار تبدیل",
  due: "جمع این دوره",
};
const unit: Record<string, string> = {
  hour: "ساعت",
  item: "مورد",
  question: "سؤال",
  pending: "واحد تأیید نشده",
};
const date = (v: string) => new Date(v + ":00+03:30").toISOString();
const receipt: Field = ["receipt", "مرجع انتقال بانکی انجام‌شده"];
const amount: Field = ["amount", "مبلغ به تومان", "number"];
const evidence: Field = ["evidence", "شناسه یا نشانی مدرک"];
const units = [
  ["item", "هر مورد"],
  ["hour", "هر ساعت"],
  ["question", "هر سؤال"],
];
export function Dialog({
  action: a,
  close,
  refresh,
}: {
  action: Action;
  close: () => void;
  refresh: () => Promise<void>;
}) {
  const [draft, set] = useState<{
      input: Data;
      reason: string;
      rows: string[][];
      nonce: string;
      quote?: Data;
    }>(),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const fields = a.fields || [];
  const waiting = useRef(false);
  async function save() {
    if (!draft || waiting.current) return;
    waiting.current = true;
    wait(true);
    fail("");
    try {
      await api("economy/" + a.op, {
        input: draft.quote
          ? { ...draft.input, quote: draft.quote.quote }
          : draft.input,
        reason: draft.reason,
        nonce: draft.nonce,
      });
      close();
      await refresh();
    } catch (e) {
      fail(String(e));
    } finally {
      wait(false);
      waiting.current = false;
    }
  }
  return (
    <PlannerDrawer
      compact
      title={draft ? "تأیید نهایی" : a.title}
      subtitle={a.context}
      close={close}
      pending={busy}
      back={
        draft && !busy
          ? () => {
              set(undefined);
              fail("");
            }
          : undefined
      }
    >
      <div className="ecoForm" dir="rtl">
        <form
          hidden={!!draft}
          onSubmit={async (e) => {
            e.preventDefault();
            fail("");
            wait(true);
            try {
              const f = new FormData(e.currentTarget),
                v: Record<string, string> = {},
                rows: string[][] = [];
              for (const [name, title, kind] of fields) {
                const value = String(f.get(name) || "").trim();
                v[name] = kind === "number" ? digits(value) : value;
                rows.push([
                  title,
                  Array.isArray(kind)
                    ? kind.find((row) => row[0] === value)?.[1] || value
                    : value,
                ]);
              }
              const input = a.prepare ? a.prepare(v) : v;
              const quote = a.preview
                ? await api("economy/" + a.preview, input)
                : undefined;
              set({
                input,
                reason: String(f.get("reason")),
                rows,
                nonce: crypto.randomUUID(),
                quote,
              });
            } catch (e) {
              fail(String(e));
            } finally {
              wait(false);
            }
          }}
        >
          {a.context && <p>{a.context}</p>}
          {fields.map(([name, title, kind, init]) => (
            <label key={name}>
              {title}
              {Array.isArray(kind) ? (
                <select name={name} defaultValue={init ?? ""} required>
                  <option disabled value="">
                    انتخاب کنید
                  </option>
                  {kind.map(([id, text]) => (
                    <option key={id} value={id}>
                      {text}
                    </option>
                  ))}
                </select>
              ) : kind === "text" ? (
                <textarea name={name} required defaultValue={init} />
              ) : (
                <input
                  name={name}
                  required
                  type={kind === "date" ? "datetime-local" : "text"}
                  placeholder={kind === "date" ? "به وقت تهران" : undefined}
                  inputMode={kind === "number" ? "numeric" : undefined}
                  defaultValue={init}
                />
              )}
            </label>
          ))}
          <label>
            دلیل ثبت
            <input name="reason" minLength={3} maxLength={240} required />
          </label>
          <button className="primary" disabled={busy}>
            مرور جزئیات <AltArrowLeftIcon />
          </button>
        </form>
        {draft && (
          <div className="ecoConfirm">
            <h3>{a.title}</h3>
            {a.context && <p>{a.context}</p>}
            {draft.rows.map(([k, v]) => (
              <Line key={k} title={k} value={v} />
            ))}
            {draft.quote && (
              <>
                <Line
                  title="مبلغ قابل انجام به تومان"
                  value={money(draft.quote.amount)}
                />
                <Line title="تعداد SCM" value={fixed(draft.quote.tokens)} />
              </>
            )}
            <Line title="دلیل" value={draft.reason} />
            <button className="primary" disabled={busy} onClick={save}>
              <CheckCircleIcon />
              {busy ? "در حال ثبت…" : "تأیید و ثبت"}
            </button>
          </div>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
    </PlannerDrawer>
  );
}
export default function Economy() {
  const [data, set] = useState<Data>(),
    [tab, pick] = useState("نمای کلی"),
    [action, open] = useState<Action>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [filter, search] = useState("");
  const serial = useRef(0);
  async function load(period?: string) {
    const n = ++serial.current;
    wait(true);
    fail("");
    try {
      const d = await api(
        "economy" + (period ? "?period=" + encodeURIComponent(period) : ""),
      );
      if (n === serial.current) set(d);
    } catch (e) {
      if (n === serial.current) fail(String(e));
    } finally {
      if (n === serial.current) wait(false);
    }
  }
  useEffect(() => {
    void load();
    return () => {
      serial.current++;
    };
  }, []);
  if (!data)
    return (
      <section className="panel">
        {error || "در حال دریافت اطلاعات اقتصادی…"}
        {error && <button onClick={() => load()}>تلاش مجدد</button>}
      </section>
    );
  const d = data,
    can = (p: string) => d.perms.includes(p),
    period = d.period,
    uid = d.uid;
  const people = d.people.map((m: Data) => [m._id, m.name]) as string[][];
  const who = (m: string) =>
    people.find((x) => x[0] === m)?.[1] || (m === uid ? "من" : m);
  const section = (name: string) => tab === name;
  const tabs = [
    "نمای کلی",
    ...(d.flags.v1 ? ["فعالیت‌ها", "هزینه‌ها", "صورت‌حساب", "نرخ‌نامه"] : []),
    ...(can("read") && d.flags.v1 ? ["دوره‌ها"] : []),
    ...(d.scm?.wallet ? ["کیف پول"] : []),
    ...(d.scm ? ["خزانه"] : []),
    ...(can("audit") || can("reconcile") ? ["حسابرسی"] : []),
    ...(can("simulate") ? ["شبیه‌ساز"] : []),
  ];
  const button = (
    title: string,
    op: string,
    id: string,
    context: string,
    fields: Field[] = [],
  ) => (
    <button
      onClick={() =>
        open({ title, op, fields, context, prepare: (v) => ({ id, ...v }) })
      }
    >
      {title}
    </button>
  );
  const summary = d.summary,
    rateList = d.rates as Data[];
  const selected = d.periods.find((p: Data) => p._id === period);
  const self = d.statements.find((s: Data) => s.member === uid),
    estimate = d.estimates.find((s: Data) => s.member === uid);
  const book = (r: Data) =>
    open({
      title: "پیشنهاد نسخهٔ نرخ‌نامه",
      op: "rate.propose",
      context: r.code + " · " + r.title,
      fields: [
        ["cp", "امتیاز واحد", "number", r.cp],
        ["unit", "واحد مصوب", units, r.unit === "pending" ? "" : r.unit],
        ["rule", "شرط تأیید"],
        ["exclusion", "قاعدهٔ منع هم‌پوشانی"],
        ["effective", "شروع اعتبار به وقت تهران", "date"],
      ],
      prepare: ({ effective, ...v }) => ({
        changes: [{ ...v, code: r.code }],
        effective: date(effective),
      }),
    });
  const stats = (s: Data, keys: string[]) =>
    keys.map((k) => <Line key={k} title={labels[k]} value={money(s[k])} />);
  const task = () =>
    open({
      title: "کار جدید",
      op: "task.create",
      fields: [
        ["title", "عنوان"],
        ["description", "شرح کار", "text"],
        ["output", "شناسهٔ یکتای خروجی یا تیکت"],
        [
          "code",
          "نوع فعالیت",
          rateList
            .filter(
              (r) =>
                r.unit !== "pending" &&
                !/^(C0[4-7]|C09|C1[0146]|A08|A09|A10)$/.test(r.code),
            )
            .map((r) => [r.code, r.code + " · " + r.title]),
        ],
        ["quantity", "تعداد (کار ساعتی ۱)", "number", "1"],
        ["estimated", "زمان تخمینی به دقیقه", "number"],
        ["due", "موعد تحویل به وقت تهران", "date"],
        ...(can("assign")
          ? ([
              ["member", "عضو اصلی", people],
              ["other", "همکار", [["none", "بدون همکار"], ...people], "none"],
              ["part", "سهم همکار از ۱۰٬۰۰۰", "number", "0"],
            ] as Field[])
          : []),
      ],
      prepare: ({
        member = uid,
        other,
        part,
        quantity,
        estimated,
        due,
        ...v
      }) => ({
        ...v,
        period,
        quantity: +quantity,
        estimated: +estimated,
        due: date(due),
        shares:
          other && other !== "none"
            ? { [member]: 10000 - Number(part), [other]: Number(part) }
            : { [member]: 10000 },
      }),
    });
  function activity(code: string) {
    const src =
        code === "C07"
          ? "reports"
          : code === "C14" || code === "C16"
            ? "results"
            : "versions",
      call = ["C09", "C10", "C11"].includes(code);
    const cases = d.sources.cases || [],
      records = call ? cases : d.sources[src] || [];
    const options = records.map((s: Data) => [
      s._id,
      call
        ? s.name
        : [
            cases.find((c: Data) => c.student === s.student)?.name,
            s.topic || s.title || s.plan?.meta.title,
            dt(s.at),
            s._id.slice(-5),
          ]
            .filter(Boolean)
            .join(" · "),
    ]);
    open({
      title: rateList.find((x) => x.code === code)?.title,
      op: "activity.record",
      fields: [
        ["source", call ? "دانش‌آموز" : "سند مربوط", options],
        ["analysis", "شرح بررسی تخصصی", "text"],
        ...((call
          ? [
              ["at", "زمان تماس به وقت تهران", "date"],
              ["actual", "مدت واقعی به دقیقه", "number"],
              evidence,
            ]
          : code === "C16"
            ? [["question", "شمارهٔ سؤال غلط یا نزده", "number"]]
            : []) as Field[]),
      ],
      prepare: ({ source, at, actual, question, ...v }) => ({
        ...v,
        period,
        code,
        source,
        student: records.find((s: Data) => s._id === source).student,
        ...(call ? { at: date(at), actual: +actual } : {}),
        ...(question ? { question: +question } : {}),
      }),
    });
  }
  const claim = (refund = false) =>
    open({
      title: refund ? "تعهد بازگشت وجه" : "ثبت هزینه",
      op: "cost.create",
      fields: [
        ["title", "عنوان"],
        amount,
        ["document", "شناسهٔ یکتای سند"],
        evidence,
        ["date", "زمان پرداخت یا تعهد به وقت تهران", "date"],
        ...((refund
          ? [["order", "شماره سفارش"]]
          : [
              [
                "category",
                "دسته",
                [
                  ["server", "سرور"],
                  ["domain", "دامنه"],
                  ["software", "مجوز نرم‌افزار"],
                  ["advertising", "تبلیغات"],
                  ["printing", "چاپ"],
                  ["infrastructure", "زیرساخت"],
                  ["operations", "عملیاتی"],
                  ["tax", "مالیات و حقوقی"],
                  ["other", "سایر"],
                ],
              ],
              [
                "kind",
                "پرداخت‌کننده",
                [
                  ["reimbursement", "از حساب شخصی"],
                  ...(can("money")
                    ? [
                        ["expense", "از حساب مجموعه"],
                        ["obligation", "تعهد پرداخت‌نشده"],
                      ]
                    : []),
                ],
              ],
            ]) as Field[]),
      ],
      prepare: (v) => ({
        ...v,
        date: date(v.date),
        period,
        ...(refund ? { category: "refund", kind: "obligation" } : {}),
      }),
    });
  return (
    <section className="eco" dir="rtl" aria-busy={busy}>
      <header className="ecoHead">
        <div>
          <WalletIcon />
          <h2>اقتصاد سمپا</h2>
        </div>
        <div>
          {!!selected && (
            <select
              disabled={busy}
              aria-label="دورهٔ مالی"
              value={period}
              onChange={(e) => load(e.target.value)}
            >
              {d.periods.map((p: Data) => (
                <option key={p._id} value={p._id}>
                  {p.title} · {state(p.status)}
                </option>
              ))}
            </select>
          )}
          <button
            disabled={busy}
            aria-label="به‌روزرسانی"
            onClick={() => load(period)}
          >
            <RefreshIcon />
          </button>
        </div>
      </header>
      <div className="ecoPicker">
        <select
          aria-label="بخش اقتصادی"
          value={tab}
          onChange={(e) => pick(e.target.value)}
        >
          {tabs.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </div>
      <nav className="ecoTabs" aria-label="اقتصاد">
        {tabs.map((name) => (
          <button
            key={name}
            aria-pressed={section(name)}
            onClick={(e) => {
              pick(name);
              e.currentTarget.scrollIntoView({
                block: "nearest",
                inline: "nearest",
              });
            }}
          >
            {name}
          </button>
        ))}
      </nav>
      <div className="ecoContent">
        {error && <p role="alert">{error}</p>}
        {d.halt && (
          <p role="alert">
            مغایرت مالی ثبت شده است. عملیات تا بررسی متوقف است.
          </p>
        )}
        {section("نمای کلی") && (
          <>
            {summary ? (
              <>
                <div className="ecoLead">
                  <small>
                    {["open", "review"].includes(d.status)
                      ? "برآورد ماندهٔ قابل توزیع"
                      : "ماندهٔ قطعی دوره"}
                  </small>
                  <h2>
                    {money(summary.surplus)} <small>تومان</small>
                  </h2>
                  <p>{money(summary.pending)} فعالیت در انتظار بررسی</p>
                  <div className="ecoFlow">
                    <i />
                    <i />
                  </div>
                  <div className="ecoSplit">
                    <b>۷۰٪ اعضا · {money(summary.payroll)}</b>
                    <b>۳۰٪ مدیریت · {money(summary.management)}</b>
                  </div>
                </div>
                {summary.deficit !== "0" && (
                  <p role="alert">کسری دوره {money(summary.deficit)} تومان</p>
                )}
                <details open>
                  <summary>جریان درآمد و تعهدات · تومان</summary>
                  {stats(summary, [
                    "gross",
                    "collected",
                    "recognized",
                    "deferred",
                    "receivables",
                    "expenses",
                    "obligations",
                    "contracts",
                    "refundLiability",
                    "reimbursements",
                    "operatingReserve",
                  ])}
                  <button onClick={() => pick("هزینه‌ها")}>اسناد هزینه</button>
                </details>
                <details>
                  <summary>منشأ درآمد · {money(d.sales.length)} سفارش</summary>
                  {d.sales.map((r: Data) => (
                    <details key={r.order}>
                      <summary>
                        {dt(r.start)} · {money(r.recognized)} تومان درآمد ·{" "}
                        {money(r.days)} روز خدمت
                      </summary>
                      <p>
                        سفارش {r.order} · {r.tier} · مبلغ خرید {money(r.price)}{" "}
                        تومان
                      </p>
                      {stats(r, [
                        "gross",
                        "collected",
                        "recognized",
                        "deferred",
                      ])}
                      <Line
                        title="تعهد قرارداد مشاور"
                        value={money(r.contract)}
                      />
                      {r.pricing?.list != null ? (
                        <Line
                          title="تعرفهٔ کامل زمان خرید"
                          value={money(r.pricing.list)}
                          sub={money(r.pricing.discount) + "٪ تخفیف"}
                        />
                      ) : (
                        <small>
                          سفارش قدیمی · مبلغ ثبت‌شدهٔ خرید ملاک فروش است.
                        </small>
                      )}
                    </details>
                  ))}
                </details>
                <details>
                  <summary>تخصیص مانده</summary>
                  {stats(summary, [
                    "payroll",
                    "unallocated",
                    "manager",
                    "reserve",
                  ])}
                  <button onClick={() => pick("صورت‌حساب")}>سهم هر عضو</button>
                </details>
                {d.settlement && (
                  <details open>
                    <summary>
                      وضعیت تسویه · {money(d.settlement.settled)} از{" "}
                      {money(d.settlement.count)} صورت‌حساب
                    </summary>
                    {stats(d.settlement, ["paid", "converted", "outstanding"])}
                    <button onClick={() => pick("صورت‌حساب")}>
                      مشاهدهٔ پرداخت‌ها
                    </button>
                  </details>
                )}
              </>
            ) : self || estimate ? (
              <div className="ecoLead">
                <small>{self ? "ماندهٔ قطعی دوره" : "برآورد این دوره"}</small>
                <h2>{money((self || estimate).remaining)} تومان</h2>
                <p>
                  {fixed((self || estimate).approvedMicroCP)} امتیاز تأییدشده
                </p>
                <button onClick={() => pick("صورت‌حساب")}>
                  مشاهدهٔ صورت‌حساب
                </button>
              </div>
            ) : (
              <Empty>
                {period
                  ? "هنوز صورت‌حسابی منتشر نشده."
                  : "هنوز دوره‌ای ثبت نشده است."}
              </Empty>
            )}
            <h3>اعلان‌های من</h3>
            {!d.notices.length && <Empty>اعلان تازه‌ای نداری.</Empty>}
            {d.notices.map((n: Data) => (
              <Line key={n._id} title={eventName(n.event)} sub={dt(n.at)} />
            ))}
          </>
        )}
        {section("فعالیت‌ها") && (
          <>
            {d.status === "open" && d.flags.contribution && (
              <div className="ecoActions">
                <button className="primary" onClick={task}>
                  ثبت کار
                </button>
                {can("assign") &&
                  button("همگام‌سازی", "activity.sync", period, selected.title)}
                {can("assign") && (
                  <button
                    onClick={() =>
                      open({
                        title: "انتساب پیش از خرید",
                        op: "acquisition.attribute",
                        fields: [
                          ["student", "شناسهٔ دانش‌آموز"],
                          ["member", "عضو جذب‌کننده", people],
                          evidence,
                        ],
                      })
                    }
                  >
                    انتساب جذب
                  </button>
                )}
                {can("advise") && (
                  <select
                    aria-label="ثبت فعالیت مشاوره"
                    value=""
                    onChange={(e) => activity(e.target.value)}
                  >
                    <option value="" disabled>
                      ثبت بررسی یا تماس
                    </option>
                    {rateList
                      .filter(
                        (r) =>
                          r.unit !== "pending" &&
                          [
                            "C05",
                            "C06",
                            "C07",
                            "C09",
                            "C10",
                            "C11",
                            "C14",
                            "C16",
                          ].includes(r.code),
                      )
                      .map((r) => (
                        <option key={r.code} value={r.code}>
                          {r.title}
                        </option>
                      ))}
                  </select>
                )}
              </div>
            )}
            {!d.tasks.length && <Empty>فعالیتی برای این دوره ثبت نشده.</Empty>}
            {d.tasks.map((t: Data) => (
              <details key={t._id}>
                <summary>
                  {t.title || t.rate.title} · {state(t.status)} ·{" "}
                  {fixed(t.microCP)} CP
                </summary>
                <p>{t.description || t.analysis || t.event}</p>
                <p>
                  {t.code} · {money(t.rate.cp)} امتیاز برای هر{" "}
                  {unit[t.rate.unit]} · {t.evidence} {t.deliverable}
                </p>
                {t.participants.map((m: string) => (
                  <Line
                    key={m}
                    title={who(m)}
                    value={fixed(t.allocated?.[m]) + " CP"}
                  />
                ))}
                {t.history.map((h: Data) => (
                  <small key={h.at}>
                    {dt(h.at)} · {state(h.status)} · {h.reason}
                    <br />
                  </small>
                ))}
                {(d.status === "open" ||
                  (d.status === "review" &&
                    ["submitted", "underReview"].includes(t.status))) && (
                  <div className="ecoActions">
                    {can("assign") &&
                      t.status === "draft" &&
                      button("واگذاری", "task.assign", t._id, t.title)}
                    {t.participants.includes(uid) &&
                      t.status === "assigned" &&
                      button("شروع", "task.start", t._id, t.title)}
                    {t.participants.includes(uid) &&
                      t.status === "inProgress" &&
                      button("تحویل", "task.submit", t._id, t.title, [
                        evidence,
                        ["deliverable", "خروجی کار"],
                        ["actual", "دقیقهٔ واقعی", "number"],
                      ])}
                    {can("review") &&
                      t.by !== uid &&
                      !t.participants.includes(uid) &&
                      (t.status === "submitted" ? (
                        button("شروع بررسی", "task.review", t._id, t.rate.title)
                      ) : t.status === "underReview" ? (
                        <>
                          {button("تأیید", "task.approve", t._id, t.rate.title)}
                          {button("رد", "task.reject", t._id, t.rate.title)}
                        </>
                      ) : null)}
                  </div>
                )}
              </details>
            ))}
          </>
        )}
        {section("هزینه‌ها") && (
          <>
            {d.status === "open" && (
              <div className="ecoActions">
                <button onClick={() => claim()}>ثبت هزینه یا مطالبه</button>
                {can("money") && (
                  <button onClick={() => claim(true)}>بازگشت وجه</button>
                )}
              </div>
            )}
            {!d.costs.length && <Empty>سند هزینه‌ای در این دوره نیست.</Empty>}
            {d.costs.map((c: Data) => (
              <Line
                key={c._id}
                title={c.title + " · " + state(c.status)}
                sub={dt(c.date) + " · " + c.document + " · " + c.evidence}
                value={money(c.amount) + " تومان"}
              >
                {c.status === "draft" &&
                  c.by === uid &&
                  button("ارسال", "cost.submit", c._id, c.title)}
                {can("expense") &&
                  c.by !== uid &&
                  ["submitted", "verified"].includes(c.status) && (
                    <>
                      {c.status === "submitted"
                        ? button("بررسی", "cost.verify", c._id, c.title)
                        : button("تصویب", "cost.approve", c._id, c.title)}
                      {button("رد", "cost.reject", c._id, c.title)}
                    </>
                  )}
                {c.status === "payable" &&
                  !c.member &&
                  c.approver !== uid &&
                  can("pay") &&
                  button("تأیید واریز", "cost.pay", c._id, c.title, [receipt])}
              </Line>
            ))}
          </>
        )}
        {section("صورت‌حساب") && (
          <>
            {!(d.statements.length + d.estimates.length) && (
              <Empty>هنوز صورت‌حسابی منتشر نشده.</Empty>
            )}
            {[...d.estimates, ...d.statements].map((s: Data) => (
              <details key={s.member} open={s.member === uid}>
                <summary>
                  {who(s.member)} · {state(s.status || "برآورد")} ·{" "}
                  {money(s.remaining)} تومان
                </summary>
                <p>
                  {fixed(s.approvedMicroCP)} CP · ارزش هر امتیاز{" "}
                  {money(s.cpPrice?.value)} تومان
                </p>
                {stats(s, [
                  "activity",
                  "management",
                  "reimbursement",
                  "deductions",
                  "previous",
                  "due",
                  "paid",
                  "converted",
                  "held",
                  "remaining",
                ])}
                {s.activities.map((a: Data) => (
                  <small key={a.id}>
                    {a.code} · {state(a.status)} · {fixed(a.microCP)} CP
                    <br />
                  </small>
                ))}
                {d.payments
                  .filter((a: Data) => a.statement === s._id)
                  .map((a: Data) => (
                    <Line
                      key={a._id}
                      title={a.reversal ? "برگشت پرداخت" : "واریز"}
                      sub={a.receipt}
                      value={money(a.amount)}
                    >
                      {d.canSettle &&
                        s.member !== uid &&
                        s.held === "0" &&
                        a._id === s.lastPayment &&
                        button(
                          "ثبت برگشت مستند",
                          "payment.reverse",
                          a._id,
                          a.receipt,
                          [receipt],
                        )}
                    </Line>
                  ))}
                <div className="ecoActions">
                  {s._id &&
                    s.member === uid &&
                    button("اعتراض", "dispute.open", s._id, selected.title, [
                      ["text", "متن اعتراض", "text"],
                    ])}
                  {d.canSettle &&
                    s.availableCash !== "0" &&
                    s.member !== uid &&
                    ["payable", "partial"].includes(s.status) &&
                    button(
                      "ثبت واریز انجام‌شده",
                      "payment.record",
                      s._id,
                      who(s.member) +
                        " · " +
                        money(s.availableCash) +
                        " تومان · " +
                        s._id,
                      [amount, receipt],
                    )}
                </div>
              </details>
            ))}
            {d.disputes.map((r: Data) => (
              <Line
                key={r._id}
                title={r.text}
                sub={r.response || state(r.status)}
              >
                {can("approve") &&
                  r.status === "open" &&
                  button("پاسخ", "dispute.resolve", r._id, r.text)}
              </Line>
            ))}
          </>
        )}
        {section("نرخ‌نامه") && (
          <>
            {!d.published && (
              <p>نرخ‌های پیشنهادی تا تصویب مستقل فعال نمی‌شوند.</p>
            )}
            {d.books.map((b: Data) => (
              <details key={b._id}>
                <summary>
                  {state(b.status)} · {dt(b.effective)} · {b.reason}
                </summary>
                {b.rates.map((r: Data) => (
                  <Line
                    key={r.code}
                    title={r.code + " · " + r.title}
                    sub={r.rule + " " + r.exclusion}
                    value={r.cp + " / " + unit[r.unit]}
                  />
                ))}
                {b.status === "proposed" &&
                  b.by !== uid &&
                  button("انتشار نسخه", "rate.publish", b._id, b.reason)}
              </details>
            ))}
            <input
              aria-label="جست‌وجوی نرخ"
              placeholder="نام یا کد فعالیت"
              value={filter}
              onChange={(e) => search(e.target.value)}
            />
            {rateList
              .filter((r) =>
                (r.code + r.title).toLowerCase().includes(filter.toLowerCase()),
              )
              .map((r) => (
                <Line
                  key={r.code}
                  title={r.code + " · " + r.title}
                  sub={unit[r.unit]}
                  value={money(r.cp) + " CP"}
                >
                  {can("rates") && (
                    <button className="ecoRate" onClick={() => book(r)}>
                      پیشنهاد
                    </button>
                  )}
                </Line>
              ))}
          </>
        )}
        {section("دوره‌ها") && (
          <>
            <div className="ecoActions">
              {can("policy") && (
                <button
                  onClick={() =>
                    open({
                      title: "پیشنهاد سیاست",
                      op: "policy.propose",
                      fields: [
                        ["manager", "دریافت‌کنندهٔ سهم مدیریت", people],
                        [
                          "reserveBps",
                          "سهم پشتوانه از ۱۰٬۰۰۰ (تا ۳۰۰۰)",
                          "number",
                        ],
                        ["refundDays", "مهلت بازگشت وجه به روز", "number"],
                        [
                          "calls",
                          "ضابطهٔ تماس",
                          [
                            ["pending", "در انتظار مصوبه"],
                            ["actualWithEvidence", "مدت واقعی با مدرک"],
                          ],
                        ],
                        ["mandate", "مرجع مصوبه"],
                      ],
                      context:
                        "شناسایی روزانهٔ درآمد، کسر کامل تعهد قرارداد قبلی در دورهٔ وصول",
                      prepare: (v) => ({
                        ...v,
                        recognition: "elapsedDays",
                        commission: "deductContractualPayout",
                        refundDays: +v.refundDays,
                      }),
                    })
                  }
                >
                  سیاست جدید
                </button>
              )}
              {can("lock") && (
                <button
                  onClick={() =>
                    open({
                      title: "دورهٔ جدید",
                      op: "period.open",
                      fields: [
                        ["title", "عنوان دوره"],
                        ["start", "شروع به وقت تهران", "date"],
                        ["end", "پایان غیرشامل به وقت تهران", "date"],
                        [
                          "operatingReserve",
                          "ذخیرهٔ عملیاتی به تومان",
                          "number",
                        ],
                      ],
                      prepare: (v) => ({
                        ...v,
                        start: date(v.start),
                        end: date(v.end),
                      }),
                    })
                  }
                >
                  ایجاد دوره
                </button>
              )}
              {selected &&
                [
                  ["open", "review", "lock", "بستن ثبت و بازبینی"],
                  ["review", "lock", "lock", "قفل دوره"],
                  ["locked", "approve", "approve", "تصویب مستقل"],
                  ["approved", "payable", "money", "انتشار صورت‌حساب"],
                  ["payable", "settle", "money", "اتمام تسویه"],
                ]
                  .filter(
                    ([s, op, r]) =>
                      s === d.status &&
                      can(r) &&
                      (op !== "approve" || d.canApprove) &&
                      (op !== "settle" || d.canClose),
                  )
                  .map(([, op, , title]) => (
                    <span key={op}>
                      {button(title, "period." + op, period, selected.title)}
                    </span>
                  ))}
            </div>
            {d.policy.map((p: Data) => (
              <Line
                key={p._id}
                title={state(p.status) + " · " + p.mandate}
                sub={
                  who(p.manager) +
                  " · پشتوانه " +
                  p.reserveBps +
                  " از ده هزار · بازگشت " +
                  p.refundDays +
                  " روز · " +
                  p.calls
                }
              >
                {can("policy") &&
                  p.status === "proposed" &&
                  p.by !== uid &&
                  button("تصویب سیاست", "policy.publish", p._id, p.mandate)}
              </Line>
            ))}
            {d.periods.map((p: Data) => (
              <Line
                key={p._id}
                title={p.title}
                value={state(p.status)}
                sub={dt(p.start) + " تا " + dt(p.end)}
              />
            ))}
          </>
        )}
        {d.scm && (section("خزانه") || section("کیف پول")) && (
          <CoinDesk personal={section("کیف پول")} d={d} open={open} />
        )}
        {section("شبیه‌ساز") && <Simulation />}
        {section("حسابرسی") && (
          <>
            {can("reconcile") && (
              <div className="ecoActions">
                <button
                  onClick={() =>
                    open({ title: "تطبیق دفترها", op: "reconcile" })
                  }
                >
                  اجرای تطبیق
                </button>
                {d.halt &&
                  button(
                    "بررسی مجدد و رفع توقف",
                    "reconcile.clear",
                    d.incident,
                    "پس از ثبت مستندات بررسی مستقل",
                  )}
              </div>
            )}
            {d.checks.map((r: Data) => (
              <Line
                key={r._id}
                title={r.ok ? "تطبیق موفق" : "مغایرت"}
                sub={
                  r.issues.join(" · ") ||
                  dt(r.at) +
                    (r.bankPending
                      ? " · " +
                        money(r.bankPending) +
                        " سند بانکی در انتظار ثبت"
                      : "")
                }
                value={money(r.lines) + " ردیف"}
              />
            ))}
            <details>
              <summary>دفتر روزنامهٔ دوره</summary>
              {d.journal.map((j: Data) => (
                <Line
                  key={j._id}
                  title={j.debit + " ← " + j.credit}
                  sub={j.ref}
                  value={money(j.amount) + " " + j.asset}
                />
              ))}
            </details>
            {d.audit.map((a: Data) => (
              <Line
                key={a._id}
                title={a.op}
                sub={who(a.by) + " · " + a.reason}
                value={dt(a.at)}
              />
            ))}
          </>
        )}
      </div>
      {action && (
        <Dialog
          action={action}
          close={() => open(undefined)}
          refresh={() => load(action.op === "period.open" ? undefined : period)}
        />
      )}
    </section>
  );
}
function eventName(e: string) {
  return (
    (
      {
        "task.approved": "فعالیت تأیید شد",
        "task.rejected": "فعالیت رد شد",
        "cost.approved": "هزینه تأیید شد",
        "payment.record": "پرداخت ثبت شد",
        "payment.reverse": "پرداخت برگشت خورد",
        "payroll.published": "صورت‌حساب منتشر شد",
        "dispute.resolved": "اعتراض پاسخ گرفت",
        "scm.converted": "تبدیل انجام شد",
        "scm.requested": "درخواست بازخرید",
        "scm.paid": "بازخرید پرداخت شد",
        "scm.reserve": "پشتوانه تأیید شد",
        "reconcile.failed": "مغایرت مالی ثبت شد",
      } as Record<string, string>
    )[e] || e
  );
}
const eventTitle: Record<string, string> = {
  genesis: "راه‌اندازی خزانه",
  reserve: "تزریق پشتوانه",
  conversion: "تبدیل حق‌الزحمه",
  redemption: "بازخرید",
};
function HistoryChart({ prices }: { prices: Data[] }) {
  const [days, range] = useState(30),
    [key, show] = useState("price");
  const history = prices
    .filter(
      (r) =>
        (!days || Date.parse(r.at) >= Date.now() - days * 86400000) &&
        (key !== "price" || r.price),
    )
    .reverse();
  const displayValues = history.map((r) =>
    key === "price" ? r.price.value : r.cash,
  );
  const values = displayValues.map(Number);
  const peak = Math.max(1, ...values);
  const start = Date.parse(history[0]?.at),
    span = Date.parse(history.at(-1)?.at) - start;
  const points = values.map((v, i) => [
    span ? 6 + ((Date.parse(history[i].at) - start) * 588) / span : 300,
    132 - (120 * v) / peak,
  ]);
  return (
    <div className="ecoChart">
      <div className="ecoActions">
        <select
          aria-label="شاخص نمودار"
          value={key}
          onChange={(e) => show(e.target.value)}
        >
          <option value="price">ارزش بازخرید</option>
          <option value="cash">پشتوانهٔ نقدی</option>
        </select>
        <select
          aria-label="بازه نمودار"
          value={days}
          onChange={(e) => range(+e.target.value)}
        >
          {[7, 30, 90, 365, 0].map((n) => (
            <option key={n} value={n}>
              {n === 365 ? "یک سال" : n ? money(n) + " روز" : "همه"}
            </option>
          ))}
        </select>
      </div>
      {!values.length ? (
        <Empty>برای این بازه سابقه‌ای وجود ندارد.</Empty>
      ) : (
        <>
          <svg
            viewBox="0 0 600 145"
            role="img"
            aria-label="روند مقادیر تأییدشده، شرح زیر نمودار"
          >
            <path d="M6 132H594M6 72H594M6 12H594" stroke="var(--line)" />
            <polyline
              strokeWidth="3"
              stroke="var(--accent)"
              fill="none"
              points={points.map((p) => p.join(",")).join(" ")}
            />
            {points.map(([x, y], i) => (
              <circle
                key={i}
                cx={x}
                cy={y}
                r={i === points.length - 1 || points.length < 20 ? 5 : 1}
                fill="var(--action)"
              >
                <title>
                  {dt(history[i].at) +
                    " · " +
                    money(displayValues[i]) +
                    " تومان"}
                </title>
              </circle>
            ))}
          </svg>
          <div className="ecoSplit">
            <small>
              {dt(history[0].at)} · {money(displayValues[0])}
            </small>
            <small>
              {dt(history.at(-1)!.at)} · {money(displayValues.at(-1))} تومان
            </small>
          </div>
        </>
      )}
      <details>
        <summary>سوابق تغییر ارزش</summary>
        {history
          .slice()
          .reverse()
          .map((r) => (
            <Line
              key={r._id}
              title={dt(r.at) + " · " + eventTitle[r.kind]}
              sub={
                "پشتوانه " +
                money(r.cash) +
                " · آزادسازی " +
                fixed(r.released) +
                " · بازخرید " +
                fixed(r.redeemed)
              }
              value={money(r.price?.value) + " تومان"}
            />
          ))}
      </details>
    </div>
  );
}
function CoinDesk({
  d,
  open,
  personal,
}: {
  d: Data;
  open: Open;
  personal: boolean;
}) {
  const can = (s: string) => d.perms.includes(s);
  const {
    v,
    wallet: w,
    requests,
    prices,
    price,
    configured,
    free,
    committed,
  } = d.scm;
  const statement = d.statements.find((s: Data) => s.member === d.uid);
  const action = (
    title: string,
    op: string,
    id: string,
    context: string,
    fields: Field[] = [],
  ) => (
    <button
      onClick={() =>
        open({
          title,
          op: "scm." + op,
          fields,
          context,
          prepare: (fields) => ({ id, ...fields }),
        })
      }
    >
      {title}
    </button>
  );
  const percent: Field = ["percent", "درصد تبدیل از ماندهٔ حق‌الزحمه", "number"];
  const consent: Field = [
    "consent",
    "رضایت عضو",
    [["yes", "با اختیار خودم درخواست را ثبت می‌کنم"]],
  ];
  const percentValue = (s: string) => {
    if (!/^\d{1,3}(\.\d{1,2})?$/.test(s) || Number(s) > 100)
      throw Error("درصد بین صفر و صد با دو رقم اعشار لازم است.");
    const [n, f = ""] = s.split(".");
    return String(BigInt(n) * 100n + BigInt(f.padEnd(2, "0")));
  };
  const pending = personal
    ? requests.filter((r: Data) => r.member === d.uid)
    : requests;
  return (
    <>
      {!configured && (
        <p role="status">
          عملیات خزانه تا تکمیل مصوبات و مجوز مالک غیرفعال است.
        </p>
      )}
      {!v ? (
        <>
          <Empty>خزانه هنوز راه‌اندازی نشده. هیچ سکه‌ای صادر نشده است.</Empty>
          {configured &&
            can("policy") &&
            !personal &&
            !requests.some((r: Data) => r.kind === "genesis") && (
              <button
                onClick={() =>
                  open({
                    title: "پیشنهاد راه‌اندازی",
                    op: "scm.genesisPropose",
                    context:
                      "فقط پس از مجوز صریح مالک. عرضهٔ ثابت ۱۰٬۰۰۰ SCM به‌طور کامل فریز می‌شود.",
                  })
                }
              >
                پیشنهاد راه‌اندازی خزانه
              </button>
            )}
        </>
      ) : personal ? (
        <>
          <div className="ecoLead">
            <small>موجودی فعال من</small>
            <h2>{fixed(w.active)} SCM</h2>
            <p>ارزش قابل بازخرید · {money(w.value)} تومان</p>
            <div className="ecoActions">
              {d.flags.conversion &&
                configured &&
                statement &&
                ["partial", "payable"].includes(statement.status) && (
                  <button
                    className="primary"
                    onClick={() =>
                      open({
                        title: "تبدیل اختیاری حق‌الزحمه",
                        op: "scm.conversion",
                        preview: "quote/conversion",
                        context:
                          "مطالبات هزینه و سهم مدیریت نقدی می‌مانند. این درخواست فقط برای همین دوره است.",
                        fields: [
                          [
                            "percent",
                            percent[1],
                            "number",
                            String(Number(w.percent) / 100),
                          ],
                          consent,
                        ],
                        prepare: (v) => ({
                          id: statement._id,
                          percent: percentValue(v.percent),
                          consent: v.consent === "yes",
                        }),
                      })
                    }
                  >
                    تبدیل اختیاری
                  </button>
                )}
              {d.flags.redemption && configured && w.active !== "0" && (
                <button
                  onClick={() =>
                    open({
                      title: "درخواست بازخرید",
                      op: "scm.redemption",
                      preview: "quote/redemption",
                      context:
                        "موجودی درخواستی تا تأیید واریز یا لغو قفل می‌شود. در صورت تغییر نرخ، درخواست تازه لازم است.",
                      fields: [
                        ["tokens", "تعداد SCM تا شش رقم اعشار", "number"],
                        consent,
                      ],
                      prepare: (v) => {
                        if (!/^\d{1,5}(\.\d{1,6})?$/.test(v.tokens))
                          throw Error("تعداد سکه معتبر نیست.");
                        const [n, f = ""] = v.tokens.split(".");
                        return {
                          tokens: String(
                            BigInt(n) * 1000000n + BigInt(f.padEnd(6, "0")),
                          ),
                          consent: v.consent === "yes",
                        };
                      },
                    })
                  }
                >
                  بازخرید
                </button>
              )}
            </div>
          </div>
          <Line title="قفل بازخرید" value={fixed(w.locked) + " SCM"} />
          <Line title="دریافت‌شده" value={fixed(w.received) + " SCM"} />
          <Line title="بازخریدشده" value={fixed(w.redeemed) + " SCM"} />
          <Line title="بهای تمام‌شدهٔ موجودی" value={money(w.cost) + " تومان"} />
          <Line
            title="تغییر ارزش تحقق‌نیافته"
            sub="این مبلغ دریافتی نقدی نیست."
            value={money(w.change)}
          />
          <Line title="تغییر ارزش تحقق‌یافته" value={money(w.realized)} />
          <Line
            title="ماندهٔ حق‌الزحمهٔ نقدی دوره"
            sub="پس از کسر درخواست‌های باز"
            value={money(statement?.cashActivity)}
          />
          {configured && d.flags.conversion && (
            <Line
              title="پیشنهاد تبدیل"
              sub="درصد ذخیره‌شده هیچ پرداختی را خودکار تبدیل نمی‌کند."
              value={Number(w.percent) / 100 + "٪"}
            >
              <button
                onClick={() =>
                  open({
                    title: "ترجیح تبدیل",
                    op: "scm.preference",
                    fields: [percent, consent],
                    prepare: (v) => ({
                      percent: percentValue(v.percent),
                      consent: v.consent === "yes",
                    }),
                  })
                }
              >
                تغییر درصد
              </button>
            </Line>
          )}
          <details>
            <summary>گردش کیف پول</summary>
            {w.transactions.map((j: Data) => (
              <Line
                key={j._id}
                title={dt(j.at)}
                sub={j.op + " · " + j.ref}
                value={fixed(j.amount) + " SCM"}
              />
            ))}
          </details>
        </>
      ) : (
        <>
          <div className="ecoLead">
            <small>ارزش بازخرید یک SCM</small>
            <h2>{price ? money(price.value) + " تومان" : "هنوز تعریف نشده"}</h2>
            <p>
              {d.scm.check === true
                ? "آخرین تطبیق موفق"
                : d.scm.check === false
                  ? "مغایرت ثبت شد"
                  : "هنوز تطبیق انجام نشده"}{" "}
              {d.scm.checkedAt && dt(d.scm.checkedAt)}
            </p>
          </div>
          <div className="ecoCycle">
            {[
              ["frozen", "فریز"],
              ["reserved", "رزرو"],
              ["active", "فعال"],
              ["locked", "قفل بازخرید"],
            ].map(([k, name]) => (
              <div key={k}>
                <small>{name}</small>
                <strong>{fixed(v[k])}</strong>
              </div>
            ))}
          </div>
          <Line title="کل عرضه" value={fixed(d.scm.total) + " SCM"} />
          <Line title="پشتوانهٔ تأییدشده" value={money(v.cash) + " تومان"} />
          <Line title="ذخیرهٔ تخصیص‌نیافته" value={money(v.unallocated)} />
          <Line title="پرداخت در جریان" value={money(committed)} />
          <Line title="پشتوانهٔ آزاد" value={money(free)} />
          {d.scm.flow && (
            <details>
              <summary>پوشش و گردش پشتوانه</summary>
              <Line
                title="پوشش تعهدات بازخرید"
                value={
                  d.scm.flow.coverage == null
                    ? "بدون تعهد"
                    : money(d.scm.flow.coverage) + "٪"
                }
              />
              <Line
                title="تعهد بازخرید در دفتر"
                value={money(d.scm.flow.liability) + " تومان"}
              />
              <Line
                title="درخواست بازخرید در انتظار"
                value={money(d.scm.flow.pending)}
              />
              <Line
                title="کل واریز به حساب پشتوانه"
                value={money(d.scm.flow.deposits) + " تومان"}
              />
              <Line
                title="کل برداشت از حساب پشتوانه"
                value={money(d.scm.flow.outflows) + " تومان"}
              />
            </details>
          )}
          {can("reserve") &&
            configured &&
            d.flags.reserve &&
            d.summary?.reserve !== "0" &&
            ["payable", "partial", "settled"].includes(d.status) &&
            action(
              "درخواست انتقال سهم دوره",
              "reserve",
              d.period,
              money(d.summary.reserve) + " تومان از سهم مدیریت",
            )}
        </>
      )}
      {v && <HistoryChart prices={prices} />}
      <h3>درخواست‌ها</h3>
      {!pending.length && <Empty>درخواستی ثبت نشده است.</Empty>}
      {pending.map((r: Data) => {
        const info =
          eventTitle[r.kind] +
          " · " +
          (r.amount ? money(r.amount) + " تومان" : "۱۰٬۰۰۰ SCM") +
          (r.tokens ? " · " + fixed(r.tokens) + " SCM" : "");
        return (
          <Line
            key={r._id}
            title={info}
            sub={
              dt(r.at) +
              " · " +
              r._id +
              (r.member && !personal
                ? " · " +
                  (d.people.find((p: Data) => p._id === r.member)?.name ||
                    r.member)
                : "")
            }
            value={state(r.status)}
          >
            {r.kind === "genesis" ? (
              configured &&
              !v &&
              can("policy") &&
              r.by !== d.uid &&
              action(
                "تصویب راه‌اندازی",
                "genesisApprove",
                r._id,
                info + " · " + r.policy.ownerApproval,
              )
            ) : (
              <>
                {configured &&
                  ["proposed", "reserved", "locked", "approved"].includes(
                    r.status,
                  ) && (
                    <>
                      {can("scmApprove") &&
                        d.uid !== r.by &&
                        (r.status === "approved"
                          ? action("شروع انتقال", "process", r._id, info)
                          : action("تأیید مستقل", "approve", r._id, info))}
                      {(r.by === d.uid || can("scmApprove")) &&
                        action("لغو درخواست", "cancel", r._id, info)}
                    </>
                  )}
                {configured &&
                  r.status === "processing" &&
                  can("pay") &&
                  r.member !== d.uid && (
                    <>
                      {r.approvedBy !== d.uid &&
                        action("تأیید انتقال قطعی", "confirm", r._id, info, [
                          amount,
                          receipt,
                          evidence,
                        ])}
                      {action("ثبت شکست انتقال", "fail", r._id, info)}
                    </>
                  )}
              </>
            )}
          </Line>
        );
      })}
    </>
  );
}
const scenarioNames = ["محافظه‌کارانه", "متعادل", "رشد"];
const scenarios = ["conservative", "balanced", "growth"];
const assumptions: Record<string, [string, string, string?, string?]> = {
  advisors: ["تعداد مشاور", "5"],
  students: ["دانش‌آموز هر مشاور", "12"],
  base: ["سهم پایه", "5000"],
  smart: ["سهم آزمون", "3000"],
  all: ["سهم نزدیک", "2000"],
  basePrice: ["قیمت پایه", "890000"],
  smartPrice: ["قیمت آزمون", "1790000"],
  allPrice: ["قیمت نزدیک", "2690000"],
  fixed: ["هزینه ثابت", "5000000", "10000000", "5000000"],
  variable: ["هزینه هر دانش‌آموز", "50000"],
  claims: ["مطالبات اعضا", "0"],
  obligations: ["تعهدات", "0"],
  operating: ["ذخیره عملیاتی", "0"],
  technical: ["امتیاز فنی", "160"],
  content: ["امتیاز محتوا", "80"],
  consulting: ["امتیاز مشاوره", "160"],
  acquisition: ["امتیاز جذب", "60"],
  active: ["سکه فعال به میکرو", "1000000000"],
  frozen: ["سکه فریز به میکرو", "9000000000"],
  cash: ["پشتوانه اولیه", "1000000"],
  initial: ["فرض قیمت راه‌اندازی", "1000"],
  reserveRate: ["سهم پشتوانه", "1000", "0", "1500"],
  conversion: ["نرخ تبدیل", "500", "0", "1000"],
  redemption: ["نرخ بازخرید", "500", "8000", "200"],
  growth: ["رشد ماهانه", "0", "-1000", "1000"],
};
function Simulation() {
  const [results, set] = useState<Data[]>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  return (
    <>
      <h3>شبیه‌سازی · Simulation</h3>
      <p>
        این اعداد فقط فرض سناریو هستند. هر ماه معادل ۳۰ روز خدمت کامل است. مبالغ
        به تومان و سهم‌ها از ۱۰٬۰۰۰ وارد می‌شوند. هر SCM یک میلیون میکرو است.
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          fail("");
          wait(true);
          const f = new FormData(e.currentTarget);
          try {
            const inputs = scenarios.map((name, i) => {
              const values = Object.fromEntries(
                Object.keys(assumptions).map((k) => [
                  k,
                  digits(String(f.get(i + k))).replace("−", "-"),
                ]),
              );
              const {
                base,
                smart,
                all,
                basePrice,
                smartPrice,
                allPrice,
                ...rest
              } = values;
              return {
                name,
                ...rest,
                mix: [base, smart, all],
                prices: [basePrice, smartPrice, allPrice],
                months: Number(digits(String(f.get("months")))),
              };
            });
            const r = await api("economy/simulation", inputs);
            set(r.scenarios);
          } catch (e) {
            fail(String(e));
          } finally {
            wait(false);
          }
        }}
      >
        <label>
          تعداد ماه‌ها
          <input name="months" defaultValue="12" inputMode="numeric" required />
        </label>
        {scenarios.map((name, i) => (
          <details key={name}>
            <summary>فرض‌های سناریوی {scenarioNames[i]}</summary>
            <div className="ecoAssumptions">
              {Object.entries(assumptions).map(
                ([k, [title, value, low, high]]) => (
                  <label key={k}>
                    {title}
                    <input
                      dir="ltr"
                      name={i + k}
                      defaultValue={
                        i === 0
                          ? (low ?? value)
                          : i === 2
                            ? (high ?? value)
                            : value
                      }
                      required
                    />
                  </label>
                ),
              )}
            </div>
          </details>
        ))}
        <button className="primary" disabled={busy}>
          مقایسهٔ سه سناریو
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      {results && (
        <>
          <h3>نتیجهٔ شبیه‌سازی</h3>
          {results.map((scenario, i) => {
            const end = scenario.months.at(-1);
            return (
              <details key={scenario.name}>
                <summary>
                  {scenarioNames[i]} · ماندهٔ ماه آخر {money(end.surplus)} تومان
                </summary>
                {scenario.months.map((m: Data) => (
                  <details key={m.month}>
                    <summary>
                      ماه {money(m.month)} · {money(m.recognized)} تومان
                    </summary>
                    {Object.entries({
                      gross: labels.gross,
                      recognized: labels.recognized,
                      surplus: labels.surplus,
                      compensation: "حق‌الزحمهٔ اعضا",
                      memberCash: "سهم نقدی اعضا",
                      manager: labels.manager,
                      cash: "پشتوانهٔ نقدی",
                      reserve: "تزریق پشتوانه",
                      redemption: "بازخرید",
                      liquidity: "نیاز نقدی عملیات",
                      cashDeficit: "کسری نقدینگی",
                    }).map(([k, title]) => (
                      <Line key={k} title={title} value={money(m[k])} />
                    ))}
                    <Line title="ارزش هر CP" value={money(m.cpPrice?.value)} />
                    <Line title="ارزش هر SCM" value={money(m.price?.value)} />
                    <Line
                      title="مجموع کیف‌ها"
                      value={fixed(m.wallet) + " SCM"}
                    />
                    <Line
                      title="آزادسازی"
                      value={fixed(m.release.tokens) + " SCM"}
                    />
                    <Line title="فریز" value={fixed(m.frozen) + " SCM"} />
                    <Line
                      title="پوشش بازخرید"
                      value={m.coverage ? money(m.coverage) + "٪" : "—"}
                    />
                  </details>
                ))}
              </details>
            );
          })}
        </>
      )}
    </>
  );
}
