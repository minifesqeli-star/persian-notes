import { useEffect, useRef, useState } from "react";
import {
  WalletIcon,
  ChartSquareIcon,
  AltArrowLeftIcon,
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
import { CoinDonut } from "./CoinDonut";
import { SCMMarket } from "./SCMMarket";
import { SCMSettlement } from "./SCMSettlement";
import { useMarket } from "./useMarket";

type RoleProps = { economy: boolean; students: Student[] };
type AdminOptions = {
  data: AdminData;
  initialQuery: string;
  settlements: boolean;
  onOrder: (order: Order) => void;
  onOffer: () => void;
};
type CoachOptions = { refresh: () => Promise<void>; busy: boolean };
type HubProps = RoleProps & {
  orders: Order[];
  admin?: AdminOptions;
  coach?: CoachOptions;
};

export function CoachFinance({
  economy,
  students,
  coach,
}: RoleProps & { coach: boolean }) {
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
      tiers[o.tier],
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
export function FinanceHub({
  economy,
  orders,
  students,
  admin,
  coach,
}: HubProps) {
  const personal = !coach && !admin;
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
  const ledger = !personal && (page === transactions || settlement);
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
  const direct = primary.includes(page);
  const noTools = !extra.length;
  function change(name: string, status = "") {
    show(false);
    if (name === offers) {
      admin?.onOffer();
      return;
    }
    if (page !== name || status) {
      search("");
      period(0);
      setFilter(status);
      more(20);
    }
    go(name);
    if (root.current && root.current.getBoundingClientRect().top < 0)
      root.current.scrollIntoView({ block: "start" });
  }
  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => notify(""), 4500);
    return () => window.clearTimeout(t);
  }, [notice]);
  const showOrder = (o: Order) => (admin ? admin.onOrder(o) : details(o));
  const sectionLink = (name: string, text?: string) => {
    const Icon = toolIcons[name] || WalletIcon;
    return (
      <button
        type="button"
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
            {date(o.at)} · {tiers[o.tier]}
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
            awaiting(o)
              ? o.requested
                ? "waiting"
                : "available"
              : o.paid
                ? "done"
                : "unpaid"
          }
        >
          {settlementState(o)}
        </span>
        <AltArrowLeftIcon aria-hidden />
      </button>
    ));
  const myStatement =
    d?.statements.find((s: Data) => s.member === d.uid) ||
    d?.estimates.find((s: Data) => s.member === d.uid);
  const currentPeriod = d?.periods.find((p: Data) => p._id === d.period);
  const summaryTools = d
    ? (admin
        ? ["گزارش دوره", "صورت‌حساب", "خزانه"]
        : ["صورت‌حساب", "فعالیت‌ها", "کیف پول"]
      ).filter((t) => economic.includes(t))
    : [];
  return (
    <section
      className="finHub"
      ref={root}
      aria-label={
        admin ? "امور مالی مجموعه" : coach ? "امور مالی مشاور" : "امور مالی من"
      }
    >
      <div className="finTop">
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
        {coach && (
          <button
            aria-label="به‌روزرسانی مالی"
            className="finReload"
            disabled={coach.busy || busy}
            onClick={coach.refresh}
          >
            <RefreshIcon />
          </button>
        )}
      </div>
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
      {page === overview && (
        <>
          <div className="finSummary">
            <SCMMarket
              d={d}
              live={live}
              failed={!!error}
              busy={busy}
              settle={() => change(settlements)}
            />
            <div className="finIncome">
              <div className="finTitle">
                <h3>
                  {admin ? "فروش اشتراک‌ها" : "درآمد از اشتراک‌ها"}{" "}
                  <small>تومان</small>
                </h3>
                <button
                  onClick={() =>
                    change(
                      admin ? transactions : settlements,
                      admin
                        ? ""
                        : summary.available
                          ? available
                          : summary.pending
                            ? requested
                            : "",
                    )
                  }
                >
                  {admin
                    ? "مشاهدهٔ تراکنش‌ها"
                    : summary.available
                      ? "درخواست تسویهٔ نقدی"
                      : "پیگیری تسویه"}{" "}
                  <AltArrowLeftIcon />
                </button>
              </div>
              <div className="finBreak">
                <div>
                  <span>{admin ? "فروش وصول‌شده" : "قابل درخواست"}</span>
                  <b>{fa(admin ? summary.income : summary.available)}</b>
                </div>
                {admin ? (
                  <>
                    <div>
                      <span>سهم مجموعه قبل از هزینه‌ها</span>
                      <b>{fa(summary.net)}</b>
                    </div>
                    <div>
                      <span>سهم مشاوران</span>
                      <b>{fa(summary.payout)}</b>
                    </div>
                  </>
                ) : (
                  <div>
                    <span>کل سهم من</span>
                    <b>{fa(summary.payout)}</b>
                  </div>
                )}
                <div>
                  <span>تسویه‌شده</span>
                  <b>{fa(summary.settled)}</b>
                </div>
                <button onClick={() => change(settlements, "تسویه‌نشده")}>
                  <span>
                    تسویه‌نشده <AltArrowLeftIcon />
                  </span>
                  <b>{fa(summary.due)}</b>
                </button>
              </div>
            </div>
          </div>
          {summary.requests > 0 && (
            <button
              className="finQueue"
              onClick={() => change(settlements, requested)}
            >
              <ClockCircleIcon />
              <span>{fa(summary.requests)} درخواست تسویه در انتظار واریز</span>
              <b>{asMoney(summary.pending)}</b>
              <AltArrowLeftIcon />
            </button>
          )}
          <CoinDonut
            d={d}
            admin={!!admin}
            busy={busy}
            error={!!error}
            load={load}
          />
          {summaryTools.length > 0 && (
            <div className="finBlock">
              <div className="finTitle">
                <h3>{admin ? "حقوق و خزانه" : "فعالیت و حق‌الزحمه"}</h3>
                <small>{currentPeriod?.title || "بدون دورهٔ فعال"}</small>
              </div>
              <div className="finQuick">
                {summaryTools.map((t) =>
                  sectionLink(
                    t,
                    t === "کیف پول"
                      ? fixed(d!.scm.wallet.active) + " SCM"
                      : t === "فعالیت‌ها"
                        ? fa(d!.tasks.length) + " مورد"
                        : t === "صورت‌حساب" && !admin && myStatement
                          ? (myStatement._id ? "مانده " : "برآورد ") +
                            money(myStatement.remaining) +
                            " تومان"
                          : t === "گزارش دوره" && d!.status
                            ? state(d!.status)
                            : undefined,
                  ),
                )}
              </div>
            </div>
          )}
          <div className="finBlock">
            <div className="finTitle">
              <h3>{admin ? "تراکنش‌های اخیر" : "آخرین درآمدها"}</h3>
              {orders.length > 0 && (
                <button onClick={() => change(transactions)}>
                  مشاهدهٔ همه <AltArrowLeftIcon />
                </button>
              )}
            </div>
            {orders.length ? (
              rows(orders.slice(0, 5))
            ) : (
              <p className="finEmpty">
                {admin
                  ? "هنوز سفارشی ثبت نشده است."
                  : "پس از پرداخت دانش‌آموز، سهم تو از هر اشتراک اینجا نمایش داده می‌شود."}
              </p>
            )}
          </div>
        </>
      )}
      {settlement && d?.scm?.wallet && d.scm.v && (
        <SCMSettlement d={d} live={live} reload={refreshMarket} />
      )}
      {ledger && (
        <div className="finBlock">
          <div className="finTitle">
            <h3>
              {settlement
                ? "تسویهٔ سهم اشتراک‌ها"
                : admin
                  ? "دفتر تراکنش‌ها"
                  : "سوابق درآمد"}{" "}
              <small>({fa(view.length)})</small>
            </h3>
            {admin && (
              <button
                disabled={!view.length}
                onClick={() => exportOrders(view, student, counselor)}
              >
                <DownloadIcon />
                دریافت CSV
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
                  ? ["رایگان", ...(admin ? ["در انتظار پرداخت"] : [])]
                  : []),
              ].map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            <select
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
          </div>
          <div className="finCaption">
            <span>
              {admin && !settlement ? "وصولی" : "کل سهم"}{" "}
              <b>
                {asMoney(
                  admin && !settlement ? results.income : results.payout,
                )}
              </b>
            </span>
            <span>
              تسویه‌نشده <b>{asMoney(results.due)}</b>
            </span>
            {(q || days > 0 || filter) && (
              <button
                onClick={() => {
                  search("");
                  setFilter("");
                  period(0);
                  more(20);
                }}
              >
                حذف فیلترها
              </button>
            )}
          </div>
          {view.length ? (
            rows(view.slice(0, limit))
          ) : (
            <p className="finEmpty">سابقه‌ای با این مشخصات پیدا نشد.</p>
          )}
          {limit < view.length && (
            <button className="finNext" onClick={() => more(limit + 20)}>
              نمایش بیشتر
            </button>
          )}
        </div>
      )}
      {page === subscription && <Finance />}
      {!direct || isTool ? (
        <div className="finTool">
          <div className="finTitle">
            <h3>{page}</h3>
            {isTool && page !== "شبیه‌ساز" && (
              <div className="finPeriod">
                {currentPeriod && (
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
                )}
                <button
                  aria-label="به‌روزرسانی دوره"
                  disabled={busy}
                  onClick={() => load(d!.period)}
                >
                  <RefreshIcon />
                </button>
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
          subtitle={admin ? "مدیریت مجموعه" : coach ? "پنل مشاور" : "حساب من"}
          compact
          close={() => show(false)}
        >
          <div className="finTools">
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
      {receipt && coach && (
        <PlannerDrawer
          compact
          title="سهم من از اشتراک"
          subtitle={student(receipt.student)}
          close={() => details(undefined)}
        >
          <div className="finBreak">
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
