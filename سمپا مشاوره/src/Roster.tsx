import { useRef, useState, useMemo } from "react";
import {ClayAvatar} from "./ClayAvatar";
import {
  AltArrowLeftIcon,
  CalendarDateIcon,
  CalendarMarkIcon,
  ClockCircleIcon,
  CloseIcon,
  LinkIcon,
  MagnifierIcon,
  RefreshIcon,
  Tuning2Icon,
  UsersGroupRoundedIcon,
  ListCheckIcon,
} from "@solar-icons/react/bold-duotone";
import { PlannerDrawer, normalizeSearch } from "./PlannerDrawer";
import { GroupTools } from "./GroupTools";
import {
  categories,
  orders,
  rosterGroups,
  filteredRoster,
  issuesList,
  initialFilters,
  type Filters,
  type Person,
} from "./rosterModel";
import type { Student } from "./types";
import { coachServiceLabels, isWorkingCoachCase } from "../coachServiceState";
import { studentDisplay } from "../studentDisplay";
import type { Pulse } from "./Insights";
import { fa } from "./ui";
import { inform } from "./Prompt";
import "./roster.css";

const zone = { timeZone: "Asia/Tehran" };
const date = new Intl.DateTimeFormat("fa-IR", {
  ...zone,
  day: "numeric",
  month: "long",
});
const time = new Intl.DateTimeFormat("fa-IR", { ...zone, timeStyle: "short" });
const full = new Intl.DateTimeFormat("fa-IR", {
  ...zone,
  dateStyle: "short",
  timeStyle: "short",
});
const localDay = new Intl.DateTimeFormat("sv-SE", zone);
function activityTime(stamp: string) {
  const at = new Date(stamp);
  if (Number.isNaN(at.getTime())) return "ثبت نشده";
  const same = localDay.format(at) === localDay.format(new Date());
  return (
    <time dateTime={stamp} title={full.format(at)}>
      {same ? "امروز" : date.format(at)}، {time.format(at)}
    </time>
  );
}

export function Roster({
  plan,
  pulse,
  uid,
  limited,
  students,
  pick,
  load,
}: {
  plan: (id: string) => void;
  pulse: Pulse[];
  uid: string;
  limited: boolean;
  students: Student[];
  pick: (id: string) => void;
  load: () => Promise<void>;
}) {
  const [query, search] = useState(""),
    [category, choose] = useState(0),
    [filters, apply] = useState(initialFilters);
  const [copied, mark] = useState(false),
    [invite, setInvite] = useState(""),
    [busy, refreshing] = useState(false);
  const [editing, edit] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const filterButton = useRef<HTMLButtonElement>(null);
  const categoryButtons = useRef<Array<HTMLButtonElement | null>>([]);

  const groups = useMemo(
    () => rosterGroups(students, pulse),
    [students, pulse],
  );
  const marks = [
    UsersGroupRoundedIcon,
    CalendarDateIcon,
    ListCheckIcon,
    CalendarMarkIcon,
    ClockCircleIcon,
  ];
  const nameCount = useMemo(() => {const counts = new Map<string, number>(); for (const s of students) counts.set(s.name,(counts.get(s.name) || 0)+1); return counts;}, [students]);
  const term = normalizeSearch(query);
  const matches = groups[category].filter(({ s, p }) =>
    normalizeSearch([studentDisplay(s).label, s.goal, p?.tag].join(" ")).includes(term),
  );
  const visible = filteredRoster(matches, filters);
  const sorted = filters.order !== initialFilters.order;
  const filtering = !!filters.issue || sorted;
  function reset() {
    search("");
    choose(0);
    apply(initialFilters);
  }
  function clearSearch() {
    search("");
    input.current?.focus({ preventScroll: true });
  }
  function exitSearch() {
    if (query) { clearSearch(); return; }
    input.current?.blur();
    filterButton.current?.focus({ preventScroll: true });
  }
  return (
    <section className="roster" data-category={category} aria-label="فهرست دانش‌آموزان">
      <div className="rosterHero studentCover">
        <div>
          <h2>دانش‌آموزان من</h2>
          <small className="dayCaption"><CalendarDateIcon aria-hidden="true"/> {new Date().toLocaleDateString("fa-IR",{...zone,dateStyle:"full"})}</small>
          <button
            onClick={async () => {
              const link = location.origin + "/?coach=" + uid;
              try {
                await navigator.clipboard.writeText(link);
                mark(true);
                setTimeout(() => mark(false), 2500);
              } catch {
                setInvite(link);
              }
            }}
          >
            <LinkIcon aria-hidden="true" />
            {copied ? "لینک کپی شد" : "دعوت دانش‌آموز"}
          </button>
          <span className="sr-only" role="status">{copied ? "لینک دعوت کپی شد" : ""}</span>
        </div>
        <img src="/mentor.webp" alt="" />
      </div>
      {invite && (
        <label className="inviteAddress">
          لینک دعوت دانش‌آموز را کپی کن
          <input
            type="url"
            readOnly
            dir="ltr"
            value={invite}
            onClick={(e) => e.currentTarget.select()}
            onFocus={(e) => e.currentTarget.select()}
          />
        </label>
      )}
      <div
        className="rosterFilters"
        role="group"
        aria-label="وضعیت دانش‌آموزان"
      >
        {categories.map((name, i) => (
          <button
            key={name}
            ref={(node) => { categoryButtons.current[i] = node; }}
            onClick={() => choose(i)}
            onKeyDown={(event) => {
              const next = event.key === "ArrowLeft" ? (i + 1) % categories.length
                : event.key === "ArrowRight" ? (i + categories.length - 1) % categories.length
                : event.key === "Home" ? 0 : event.key === "End" ? categories.length - 1 : -1;
              if (next >= 0) { event.preventDefault(); choose(next); categoryButtons.current[next]?.focus(); }
            }}
            aria-pressed={i === category}
            aria-label={i === 0 ? "پرونده‌های جاری" : name}
          >
            {(() => { const Icon = marks[i]; return <Icon aria-hidden="true" />; })()}
            <span className="rosterTabFull">{i === 0 ? "پرونده‌های جاری" : name}</span><span className="rosterTabShort" aria-hidden="true">{["جاری","برنامه‌ریزی","فعالیت باز","جلسه‌ها","سوابق"][i]}</span>
            <b>{fa(groups[i].length)}</b>
          </button>
        ))}
      </div>
      <div className="rosterBody">
        <span className="sr-only" role="status">
          {fa(visible.length)} دانش‌آموز در فهرست
        </span>
        <GroupTools
          people={visible.filter(({ s }) => isWorkingCoachCase(s.serviceState))}
          {...{ load, limited }}
          toolbar={
            <>
              <div className="rosterSearch" data-filled={!!query || undefined}>
                <div className="lookup">
                  <MagnifierIcon aria-hidden="true" />
                  <input
                    ref={input}
                    type="search"
                    dir="rtl"
                    aria-label="جست‌وجوی دانش‌آموز"
                    placeholder="جست‌وجو…"
                    value={query}
                    onChange={(e) => search(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") {
                        e.preventDefault();
                        exitSearch();
                      } else if (e.key === "Enter") input.current?.blur();
                    }}
                  />
                  <button
                    aria-label="پاک کردن جست‌وجو"
                    className="exitSearch"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={clearSearch}
                  >
                    <CloseIcon />
                  </button>
                </div>
              </div>
              <button
                ref={filterButton}
                className="rosterFilterButton"
                title="فیلتر و مرتب‌سازی"
                aria-label="فیلتر و مرتب‌سازی"
                aria-haspopup="dialog"
                aria-pressed={filtering}
                onClick={() => edit(true)}
              >
                <Tuning2Icon />
              </button>
              <button
                className="refreshRoster"
                disabled={busy}
                title="به‌روزرسانی"
                aria-label="به‌روزرسانی"
                onClick={async () => {
                  refreshing(true);
                  try {
                    await load();
                  } catch {
                    inform("به‌روزرسانی انجام نشد.");
                  } finally {
                    refreshing(false);
                  }
                }}
              >
                <RefreshIcon />
              </button>
            </>
          }
        />
        {(filtering || query) && (
          <div className="appliedFilters">
            {!!filters.issue && (
              <button
                onClick={() => apply({ ...filters, issue: "" })}
                aria-label={"حذف فیلتر " + filters.issue}
              >
                {filters.issue}
                <CloseIcon />
              </button>
            )}
            {sorted && (
              <button
                onClick={() =>
                  apply({ ...filters, order: initialFilters.order })
                }
                aria-label="حذف مرتب‌سازی"
              >
                {filters.order}
                <CloseIcon />
              </button>
            )}
            <small aria-live="polite">{fa(visible.length)} نتیجه</small>
          </div>
        )}
        {!visible.length && (
          <div className="emptyResults" role="status">
            <p>
              {students.length
                ? "دانش‌آموزی با این مشخصات پیدا نشد."
                : "پس از تخصیص مدیر، پرونده‌ها اینجا دیده می‌شن."}
            </p>
            {!!(query || filtering || category) && (
              <button onClick={reset}>پاک کردن فیلترها</button>
            )}
          </div>
        )}
        {!!visible.length && (
          <div className="rosterColumns" data-history={category === 4 || undefined} aria-hidden="true">
            <span>دانش‌آموز</span>
            <span>{category === 4 ? "وضعیت پرونده" : "وضعیت برنامه"}</span>
            {category !== 4 && <span>گزارش و جلسه</span>}
          </div>
        )}
        {visible.map(({ s, p, flags }) => {
          const working = isWorkingCoachCase(s.serviceState);
          const remaining = p?.remaining;
          const needs =
            remaining === null || (remaining !== undefined && remaining <= 2);
          const percent = p?.scheduled
            ? Math.round((100 * (p.scheduled - p.pending)) / p.scheduled)
            : undefined;
          const lastActivity = p?.meeting || p?.latest;
          const periodUnknown = s.serviceState === undefined;
          const duplicate = (nameCount.get(s.name) || 0) > 1;
          const programLabel = remaining === undefined ? "برنامه نامشخص" : remaining === null ? "بدون برنامه" : remaining <= 0 ? "پایان برنامه" : fa(remaining) + " روز تا پایان برنامه";
          const mobileStatus = periodUnknown ? "دوره نامشخص" : category === 2 ? fa(p?.pending || 0) + " فعالیت باز" : remaining !== undefined && remaining !== null && remaining > 0 ? fa(remaining) + " روز مانده" : programLabel;
          if (!working) return (
            <article className="pupil pupilArchive" data-duplicate={duplicate || undefined} key={s.student}>
              <div className="profileLink">
                <span className="pupilIdentity"><i aria-hidden="true"><ClayAvatar path={s.avatarPath} name={s.name}/></i><span><strong>{s.name}</strong><small className="pupilMeta"><span>{studentDisplay(s).grade}</span><span className="pupilMetaSeparator" aria-hidden="true">·</span><bdi className="pupilReference" title="شناسه دانش‌آموز">{studentDisplay(s).reference}</bdi></small><small className="pupilMobileDetail">{coachServiceLabels[s.serviceState!]}</small></span></span>
                <span className="pupilStatus"><strong>{coachServiceLabels[s.serviceState!]}</strong></span>
              </div>
            </article>
          );
          return (
            <article className="pupil" data-duplicate={duplicate || undefined} key={s.student}>
              <button
                className="profileLink"
                onClick={() => pick(s.student)}
                title={"پروندهٔ " + s.name}
                aria-label={"مشاهدهٔ پروندهٔ " + studentDisplay(s).label + "، " + programLabel + (flags.length ? "، " + flags.join("، ") : "")}
              >
                <span className="pupilIdentity">
                  <i
                    aria-hidden="true"
                    data-meter={percent !== undefined || undefined}
                    style={
                      percent !== undefined
                        ? {
                            background:
                              "conic-gradient(var(--accent) " +
                              percent +
                              "%, var(--line) 0)",
                          }
                        : undefined
                    }
                  >
                    <span><ClayAvatar path={s.avatarPath} name={s.name}/></span>
                  </i>
                  <span>
                    <span className="pupilName">
                      <strong>{s.name}</strong>
                      {flags.length>0&&<span className="pupilMobileSignal" title={flags.join("، ")} aria-hidden="true">{fa(flags.length)}</span>}
                      {flags.length > 0 && (
                        <span className="pupilFlags">{flags.join(" · ")}</span>
                      )}
                    </span>
                    <small className="pupilMeta">
                      <span>{studentDisplay(s).grade}</span><span className="pupilExtraMeta">{[s.goal,p?.tag].filter(Boolean).map(v=>" · "+v).join("")}</span><span className="pupilMetaSeparator" aria-hidden="true">·</span><bdi className="pupilReference" title="شناسه دانش‌آموز">{studentDisplay(s).reference}</bdi>
                    </small>
                    <small className="pupilMobileDetail" title={periodUnknown ? "وضعیت دوره مشخص نیست" : category===3 ? "جلسهٔ بعدی" : programLabel}>{category===3&&p?.meeting ? activityTime(p.meeting) : mobileStatus}</small>
                  </span>
                </span>
                <span className="pupilStatus" data-needs={needs || undefined}>
                  <strong>
                    {programLabel}
                  </strong>
                  {percent !== undefined && (
                    <span className="sr-only">
                      پیشرفت تا امروز {fa(percent)} درصد
                    </span>
                  )}
                  {!!p?.pending && <small>{fa(p.pending)} فعالیت باز</small>}
                  {!periodUnknown && percent === 100 && <small>تا امروز کامل</small>}
                  {periodUnknown && <small className="pupilServiceUnknown" title="وضعیت دوره این پرونده مشخص نیست">دوره نامشخص</small>}
                </span>
                <span
                  className="pupilTime"
                  data-meeting={!!p?.meeting || undefined}
                >
                  <small>
                    {p?.meeting ? <CalendarMarkIcon /> : <ClockCircleIcon />}
                    <span>{p?.meeting ? "جلسهٔ بعدی" : "آخرین گزارش"}</span>
                  </small>
                  {lastActivity ? activityTime(lastActivity) : p ? "بدون گزارش" : "گزارش نامشخص"}
                </span>
              </button>
              <button
                className="pupilPlan"
                aria-label={"برنامه‌ساز برای " + studentDisplay(s).label}
                title="برنامه‌ساز"
                onClick={() => plan(s.student)}
              >
                <CalendarDateIcon />
                <span>برنامه‌ساز</span>
                <AltArrowLeftIcon />
              </button>
            </article>
          );
        })}
      </div>
      {editing && (
        <RosterFilters
          matches={matches}
          applied={filters}
          close={() => edit(false)}
          save={(v) => {
            apply(v);
            edit(false);
          }}
        />
      )}
    </section>
  );
}

function RosterFilters({
  matches,
  applied,
  save,
  close,
}: {
  matches: Person[];
  applied: Filters;
  save: (filters: Filters) => void;
  close: () => void;
}) {
  const [draft, set] = useState(applied);
  const count = filteredRoster(matches, draft).length;
  return (
    <PlannerDrawer
      title="فیلتر و مرتب‌سازی"
      close={close}
      footer={
        <div className="rosterContinue">
          <button className="resetRoster" onClick={() => set(initialFilters)}>
            پاک کردن
          </button>
          <button className="primary" onClick={() => save(draft)}>
            نمایش {fa(count)} نفر
          </button>
        </div>
      }
    >
      <div
        className="toolGroup rosterFields"
        role="group"
        aria-label="نیاز به پیگیری"
      >
        <h3>نیاز به پیگیری</h3>
        {["", ...issuesList].map((label) => {
          const total = label
            ? matches.filter((r) => r.flags.includes(label)).length
            : matches.length;
          return (
            <label key={label}>
              {label || "همه"} <small>{fa(total)}</small>
              <input
                type="radio"
                name="issue"
                checked={draft.issue === label}
                onChange={() => set({ ...draft, issue: label })}
              />
            </label>
          );
        })}
      </div>
      <div
        className="toolGroup rosterFields"
        role="group"
        aria-label="مرتب‌سازی"
      >
        <h3>مرتب‌سازی</h3>
        {orders.map((order) => (
          <label key={order}>
            {order}
            <input
              type="radio"
              name="order"
              checked={draft.order === order}
              onChange={() => set({ ...draft, order })}
            />
          </label>
        ))}
      </div>
    </PlannerDrawer>
  );
}
