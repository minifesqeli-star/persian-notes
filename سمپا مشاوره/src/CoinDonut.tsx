import { useState } from "react";
import {
  AltArrowLeftIcon,
  AltArrowDownIcon,
} from "@solar-icons/react/bold-duotone";
import type { Distribution } from "../economy/distribution";
import { shareLabel } from "../economy/distribution";
import { fixed, type Data } from "./Economy";
import { PlannerDrawer, DrawerSearch, normalizeSearch } from "./PlannerDrawer";
import { fa } from "./ui";
import "./coinDonut.css";

type Slice = { id: string; label: string; amount: bigint };
const group = "rest";
const tones = ["#843eaa", "#c29cda", "#4c2b62", "#deef86", "#99859f"];
function describe(item: Slice, total: bigint, unit: string) {
  return (
    item.label +
    "، " +
    fixed(item.amount.toString()) +
    " " +
    unit +
    "، " +
    shareLabel(item.amount, total)
  );
}
function Ring({
  slices,
  total,
  selected,
  choose,
  headcount,
}: {
  slices: Slice[];
  total: bigint;
  selected?: Slice;
  choose?: (value: string) => void;
  headcount: boolean;
}) {
  const format = (v: bigint) => (headcount ? fa(Number(v)) : fixed(String(v)));
  const unit = headcount ? "نفر" : "SCM";
  let offset = 0;
  const label = selected?.label || (headcount ? "سایر اعضا" : "کل استخراج");
  const amount = format(selected?.amount ?? total);
  const chart = (
    <svg viewBox="0 0 220 220" aria-hidden="true">
      <circle
        cx="110"
        cy="110"
        r="90"
        fill="none"
        stroke="var(--soft)"
        strokeWidth="22"
      />
      <g
        transform="rotate(-90 110 110)"
        fill="none"
        pointerEvents="visibleStroke"
      >
        {slices.map(({ id, amount, label }, i) => {
          if (!amount || !total) return null;
          const size = Number((amount * 100000000n) / total) / 1000000;
          const gap = amount === total ? 0 : Math.min(size / 12, 0.64);
          const start = offset + gap / 2;
          offset += size;
          return (
            <circle
              key={id}
              cx="110"
              cy="110"
              r="90"
              pathLength="100"
              stroke={tones[i]}
              strokeWidth={selected?.id === id ? 28 : 22}
              strokeDasharray={String(size - gap) + " 100"}
              strokeDashoffset={-start}
              onClick={choose && (() => choose(id))}
            >
              <title>
                {label} · {format(amount)} {unit}
              </title>
            </circle>
          );
        })}
      </g>
    </svg>
  );
  if (!choose)
    return (
      <span className="scmMini" aria-hidden>
        {chart}
      </span>
    );
  return (
    <div className="scmRing">
      {chart}
      <div className="scmCenter" aria-live="polite" aria-atomic="true">
        <span>{label}</span>
        <b className={amount.length > 10 ? "scmLong" : ""} dir="ltr">
          {amount}
        </b>
        <small>{unit}</small>
      </div>
      {selected && (
        <button
          className="scmReset"
          onClick={() => choose(selected.id)}
          aria-label="بازگشت به مجموع"
          title="بازگشت به مجموع"
        />
      )}
    </div>
  );
}

function MemberList({
  items,
  total,
  close,
  select,
}: {
  items: Slice[];
  total: bigint;
  close: () => void;
  select: (id: string) => void;
}) {
  const [query, search] = useState("");
  const [limit, more] = useState(20);
  const rows = items.filter((item) =>
    normalizeSearch(item.label).includes(normalizeSearch(query)),
  );
  return (
    <PlannerDrawer
      title="استخراج اعضا"
      subtitle={fa(items.length) + " عضو · " + fixed(String(total)) + " SCM"}
      compact
      close={close}
    >
      <DrawerSearch
        label="جست‌وجوی عضو"
        placeholder="نام عضو"
        query={query}
        search={(value) => {
          search(value);
          more(20);
        }}
      />
      <div className="scmDirectory">
        {rows.slice(0, limit).map((item) => (
          <button
            type="button"
            className="scmEntry"
            key={item.id}
            data-tool={item.id}
            onClick={() => select(item.id)}
          >
            <span>{item.label}</span>
            <bdi>{fixed(String(item.amount))} SCM</bdi>
            <small>{shareLabel(item.amount, total)}</small>
          </button>
        ))}
        {!rows.length && <p role="status">عضوی با این نام پیدا نشد.</p>}
        {rows.length > limit && (
          <button className="scmMore" onClick={() => more(limit + 20)}>
            نمایش بیشتر
          </button>
        )}
      </div>
    </PlannerDrawer>
  );
}

function Comparison({
  data,
  names,
  admin,
  preview,
}: {
  data: Distribution;
  names: Map<string, string>;
  preview?: boolean;
  admin: boolean;
}) {
  const [picked, pick] = useState("");
  const [directory, show] = useState(false);
  const detailed = !!data.rows && admin;
  const headcount = data.total === null;
  const own = BigInt(data.mine);
  const total = BigInt(data.total ?? data.members - 1);
  const behind = data.members - 1 - data.ahead - data.tied;
  const items = detailed
    ? data.rows!.map(({ member, amount }, i) => ({
        id: member,
        label: names.get(member) || "عضو پیشین " + fa(i + 1),
        amount: BigInt(amount),
      }))
    : [];
  let slices: Slice[];
  if (detailed) {
    slices = items.slice(0, 5);
    if (items.length > 5) {
      // Keep at most five segments, even when a smaller contributor is selected.
      const target = items.find((row) => row.id === picked);
      slices = items.slice(0, 4);
      if (target && !slices.includes(target)) slices[3] = target;
      slices.push({
        id: group,
        label: "سایر اعضا",
        amount: total - slices.reduce((sum, row) => sum + row.amount, 0n),
      });
    }
  } else if (headcount) {
    slices = [
      { id: "ahead", label: "بیشتر از من", amount: BigInt(data.ahead) },
      { id: "tied", label: "برابر با من", amount: BigInt(data.tied) },
      { id: "behind", label: "کمتر از من", amount: BigInt(behind) },
    ];
  } else {
    slices = [
      { id: "mine", label: "استخراج من", amount: own },
      { id: group, label: "سایر اعضا", amount: total - own },
    ];
  }
  if (preview)
    return <Ring slices={slices} total={total} headcount={headcount} />;
  const selected = slices.find((item) => item.id === picked);
  const choose = (id: string) => {
    if (detailed && id === group) return show(true);
    pick(id === picked ? "" : id);
  };
  return (
    <>
      <div className="scmChart">
        <Ring
          slices={slices}
          total={total}
          selected={selected}
          choose={choose}
          headcount={headcount}
        />
        <div className="scmLegend">
          {detailed ? (
            <div className="scmMeta">
              <span>
                {fa(data.active)} عضو فعال از {fa(data.members)} نفر
              </span>
              {items.length > 5 && (
                <button className="scmMore" onClick={() => show(true)}>
                  همهٔ اعضا <AltArrowLeftIcon />
                </button>
              )}
            </div>
          ) : (
            <div className="scmMeta">
              <b>
                {own
                  ? "رتبهٔ من " + fa(data.ahead + 1) + " از " + fa(data.members)
                  : "هنوز استخراج نداشته‌ام"}
              </b>
              {headcount && <bdi>{fixed(data.mine)} SCM</bdi>}
            </div>
          )}
          {slices.map((item, i) => (
            <button
              type="button"
              className="scmEntry"
              key={item.id}
              aria-label={
                headcount
                  ? item.label + "، " + fa(Number(item.amount)) + " نفر"
                  : describe(item, total, "SCM")
              }
              aria-pressed={
                detailed && item.id === group ? undefined : picked === item.id
              }
              aria-haspopup={
                detailed && item.id === group ? "dialog" : undefined
              }
              onClick={() => choose(item.id)}
            >
              <span>
                <i style={{ background: tones[i] }} />
                {item.label}
              </span>
              <bdi>
                {headcount
                  ? fa(Number(item.amount)) + " نفر"
                  : fixed(String(item.amount)) + " SCM"}
              </bdi>
              <small>{shareLabel(item.amount, total)}</small>
            </button>
          ))}
          {!detailed && !headcount && (
            <p className="scmHint">
              بیشتر از من {fa(data.ahead)} نفر · برابر {fa(data.tied)} · کمتر{" "}
              {fa(behind)}
            </p>
          )}
          {headcount && (
            <p className="scmHint">مقایسه بر اساس تعداد افراد است.</p>
          )}
        </div>
      </div>
      {directory && (
        <MemberList
          items={items}
          total={total}
          close={() => show(false)}
          select={(id) => {
            pick(id);
            show(false);
          }}
        />
      )}
    </>
  );
}

export function CoinDonut({
  d,
  admin,
  busy,
  load,
  coachSummary = false,
}: {
  d: Data;
  admin: boolean;
  busy: boolean;
  load: (period: string) => Promise<void>;
  coachSummary?: boolean;
}) {
  const [byPeriod, scope] = useState(false);
  const report = d.scm.distribution;
  const current = byPeriod && report.period;
  const selected: Distribution = current || report.all;
  const names = new Map<string, string>(
    admin ? d.people.map((p: Data) => [p._id, p.name]) : [],
  );
  const overall = admin && selected.total !== null;
  const amount = overall ? selected.total! : selected.mine;
  const content = (
    <>
      <div className="finTitle">
        <h3>{coachSummary ? "سهم استخراج اعضا" : "سهم اعضا"}</h3>
        {report.period && (
          <select
            aria-label="بازهٔ استخراج"
            disabled={busy}
            value={current ? d.period : ""}
            onChange={async (e) => {
              const id = e.target.value;
              if (id && id !== d.period) await load(id);
              scope(!!id);
            }}
          >
            <option value="">از ابتدا</option>
            {d.periods.map((p: Data) => (
              <option key={p._id} value={p._id}>
                {p.title}
              </option>
            ))}
          </select>
        )}
      </div>
      {selected.active ? (
        <Comparison
          key={current ? d.period : "all"}
          admin={admin}
          names={names}
          data={selected}
        />
      ) : (
        <p role="status" className={coachSummary ? "scmShareEmpty" : undefined}>هنوز استخراجی ثبت نشده است.</p>
      )}
    </>
  );
  if (coachSummary)
    return (
      <section className="finFold scmBlock scmCoachExpanded" aria-label="سهم استخراج اعضا" aria-busy={busy}>
        {content}
      </section>
    );
  return (
    <details className="finFold scmBlock" aria-busy={busy}>
      <summary>
        <Comparison data={selected} names={names} admin={admin} preview />
        <span>
          {overall ? "کل استخراج" : "استخراج من"}
          {current ? (
            <small>
              {d.periods.find((p: Data) => p._id === d.period)?.title}
            </small>
          ) : !overall && BigInt(amount) > 0n ? (
            <small>
              رتبهٔ {fa(selected.ahead + 1)} از {fa(selected.members)}
            </small>
          ) : null}
        </span>
        <bdi>{fixed(amount)} SCM</bdi>
        <AltArrowDownIcon aria-hidden />
      </summary>
      {content}
    </details>
  );
}
