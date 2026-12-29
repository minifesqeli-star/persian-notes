import { useRef, useState, useMemo } from "react";
import {usePhoneLayout} from "./preferences";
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
import { isWorkingCoachCase } from "../coachServiceState";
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
  const compact = usePhoneLayout(767);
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
  const inviteButton = (<button className="rosterInvite"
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
            <span aria-live="polite">{copied ? "لینک کپی شد" : compact ? "دعوت" : "دعوت دانش‌آموز"}</span>
          </button>);
  const inviteAddress = (invite && (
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
      ));
  const categoryControl = (<div
        className="rosterFilters"
        role="group"
        aria-label="وضعیت دانش‌آموزان"
      >
        {categories.map((name, i) => {const Icon=marks[i];return (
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
            <Icon aria-hidden="true" />
            <span className="rosterTabFull">{i === 0 ? "پرونده‌های جاری" : name}</span><span className="rosterTabShort" aria-hidden="true">{["جاری","برنامه","فعالیت باز","جلسه‌ها","سوابق"][i]}</span>
            <b>{fa(groups[i].length)}</b>
          </button>
        )})}
      </div>);
  const refresh = async()=> { refreshing(true);try {await load();}catch {inform("به‌روزرسانی انجام نشد.");}finally {refreshing(false);} };
  const refreshButton=<button className="refreshRoster" disabled={busy} title="به‌روزرسانی" aria-label="به‌روزرسانی" onClick={refresh}><RefreshIcon aria-hidden="true"/>{compact&&"به‌روزرسانی"}</button>;
  return (
    <section className="roster" data-compact={compact || undefined} aria-label="فهرست دانش‌آموزان">
      {!compact && <div className="rosterHero studentCover">
        <div><h2>دانش‌آموزان من</h2><small className="dayCaption"><CalendarDateIcon aria-hidden="true"/> {new Date().toLocaleDateString("fa-IR",{...zone,dateStyle:"full"})}</small>{inviteButton}</div>
        <img src="/mentor.webp" alt="" />
      </div>}
      {!compact && <>{inviteAddress}{categoryControl}</>}
      <div className="rosterBody">
        <GroupTools
          people={visible.filter(({ s }) => isWorkingCoachCase(s.serviceState))}
          {...{ load, limited, compact }}
          lead={compact ? inviteButton : undefined}
          context={compact ? <>{inviteAddress}{categoryControl}</> : undefined}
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
                    placeholder={compact?"نام، پایه یا شناسه":"جست‌وجو…"}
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
                aria-label="فیلتر و مرتب‌سازی"
                aria-haspopup="dialog"
                aria-pressed={filtering}
                onClick={() => edit(true)}
              >
                <Tuning2Icon aria-hidden="true" />
                {compact && <span>فیلتر</span>}
              </button>
              {!compact && refreshButton}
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
        <div className={compact?"rosterResultBar":"sr-only"}><small role="status">{fa(visible.length)} پرونده</small>{compact&&refreshButton}</div>
        <div className="rosterResults">
        {!visible.length && (
          <div className="emptyResults" role="status">
            {compact && <img src={students.length ? "/mentor-empty-follow.webp" : "/mentor-waiting.webp"} alt="" loading="lazy" width="120" height="120"/>}
            <p>{students.length ? compact?"نتیجه‌ای پیدا نشد":"دانش‌آموزی با این مشخصات پیدا نشد." : "پس از تخصیص مدیر، پرونده‌ها اینجا دیده می‌شن."}</p>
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
          const percent = working && p?.scheduled
            ? Math.max(0,Math.min(100,Math.round((100 * (p.scheduled - p.pending)) / p.scheduled)))
            : undefined;
          const lastActivity = p?.meeting || p?.latest;
          const periodUnknown = s.serviceState === undefined;
          const duplicate = (nameCount.get(s.name) || 0) > 1;
          const programLabel = remaining === undefined ? "برنامه نامشخص" : remaining === null ? "بدون برنامه" : remaining <= 0 ? "پایان برنامه" : fa(remaining) + " روز تا پایان برنامه";
          const mobileStatus = periodUnknown ? "دوره نامشخص" : category === 2 ? fa(p!.pending) + " فعالیت باز" : remaining !== undefined && remaining !== null && remaining > 0 ? fa(remaining) + " روز مانده" : programLabel;
          const display=studentDisplay(s);
          const identity = (<span className="pupilIdentity">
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
                      {working&&flags.length > 0 && (
                        <span className="pupilFlags">{flags.join(" · ")}</span>
                      )}
                    </span>
                    <small className="pupilMeta">
                      <span>{display.grade}</span><span className="pupilExtraMeta">{working&&[s.goal,p?.tag].filter(Boolean).map(v=>" · "+v).join("")}</span><span className="pupilMetaSeparator" aria-hidden="true">·</span><bdi className="pupilReference" title="شناسه دانش‌آموز">{display.reference}</bdi>
                    </small>
                    <small className="pupilMobileDetail" title={working?periodUnknown?"وضعیت دوره مشخص نیست":category===3?"جلسهٔ بعدی":programLabel:undefined}>{!working?display.state:category===3&&p?.meeting ? activityTime(p.meeting) : mobileStatus}</small>
                  </span>
                </span>);
          if (!working) return (
            <article className="pupil pupilArchive" data-duplicate={duplicate || undefined} key={s.student}>
              <div className="profileLink">{identity}<span className="pupilStatus"><strong>{display.state}</strong></span></div>
            </article>
          );
          return (
            <article className="pupil" data-duplicate={duplicate || undefined} data-needs={needs || undefined} key={s.student}>
              <button
                className="profileLink"
                onClick={() => pick(s.student)}
                title={"پروندهٔ " + s.name}
                aria-label={"مشاهدهٔ پروندهٔ " + display.label + "، " + programLabel + (flags.length ? "، " + flags.join("، ") : "")}
              >
                {identity}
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
                  {periodUnknown && <small className="pupilServiceUnknown">دوره نامشخص</small>}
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
                aria-label={"برنامه‌ساز برای " + display.label}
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
      </div>
      {editing && (
        <RosterFilters
          matches={matches}
          compact={compact}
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
  compact,
  applied,
  save,
  close,
}: {
  matches: Person[];
  compact: boolean;
  applied: Filters;
  save: (filters: Filters) => void;
  close: () => void;
}) {
  const [draft, set] = useState(applied);
  const count = filteredRoster(matches, draft).length;
  return (
    <PlannerDrawer
      title="فیلتر و مرتب‌سازی"
      compact={compact}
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
      {([["issue","نیاز به پیگیری",["",...issuesList]],["order","مرتب‌سازی",orders]] as const).map(([field,title,choices])=>(
        <div key={field} className="toolGroup rosterFields rosterFilterGrid" role="group" aria-label={title}>
          <h3>{title}</h3>
          {choices.map(label=>(
            <label key={label}>
              <span>{label||"همه"} {field==="issue"&&<small>{fa(label?matches.filter(r=>r.flags.includes(label)).length:matches.length)}</small>}</span>
              <input type="radio" name={field} checked={draft[field]===label} onChange={()=>set({...draft,[field]:label} as Filters)}/>
            </label>
          ))}
        </div>
      ))}
    </PlannerDrawer>
  );
}
