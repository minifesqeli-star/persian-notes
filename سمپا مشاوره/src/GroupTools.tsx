import "./rosterTools.css";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  DrawerSearch,
  PlannerDrawer,
  SearchEmpty,
  normalizeSearch,
} from "./PlannerDrawer";
import {
  AltArrowLeftIcon,
  UsersGroupRoundedIcon,
  FileDownloadIcon,
  CheckCircleIcon,
  CalendarIcon,
  ChatSquareIcon,
  ClipboardCheckIcon,
  WidgetIcon,
} from "@solar-icons/react/bold-duotone";
import type { Person } from "./rosterModel";
import { studentDisplay } from "../studentDisplay";
import { api, fa } from "./ui";
const actions = [
  {
    id: "template",
    title: "ساخت پیش‌نویس",
    hint: "از قالب ذخیره‌شده؛ پیش‌نویس‌های قبلی حفظ می‌شوند.",
    Icon: CalendarIcon,
  },
  {
    id: "message",
    title: "ارسال پیام",
    hint: "در گفت‌وگوی خصوصی هر نفر.",
    Icon: ChatSquareIcon,
  },
  {
    id: "exam",
    title: "تخصیص آزمون",
    hint: "نیازمند اشتراک جامع.",
    Icon: ClipboardCheckIcon,
  },
  {
    id: "tag",
    title: "تغییر برچسب",
    hint: "جایگزینی یا حذف برچسب خصوصی.",
    Icon: WidgetIcon,
  },
];

export async function excel(name: string, rows: (string | number)[][]) {
  const write = (await import("write-excel-file/browser")).default;
  await write(
    rows.map((r, i) =>
      r.map((value) => ({
        value,
        align: "right" as const,
        wrap: true,
        backgroundColor: !i ? "#33203F" : i % 2 ? "#FFFFFF" : "#F5F0FA",
        textColor: !i ? "#FFFFFF" : "#33203F",
        fontWeight: i ? undefined : ("bold" as const),
      })),
    ),
    {
      columns: rows[0].map(() => ({ width: 24 })),
      stickyRowsCount: 1,
      rightToLeft: true,
    },
  ).toFile(name + ".xlsx");
}
type Option = { _id: string; title: string; kind: string };
type Action = (typeof actions)[number];
type Panel = "group" | "excel";

export function GroupTools({
  people,
  load,
  toolbar,
  limited,
  compact = false,
  lead,
  context,
}: {
  people: Person[];
  load: () => Promise<void>;
  toolbar: ReactNode;
  limited: boolean;
  compact?: boolean;
  lead?: ReactNode;
  context?: ReactNode;
}) {
  const [panel, open] = useState<Panel>();
  const [status, say] = useState("");
  const actionButtons=(["group","excel"] as const).map(key=>{
    const group=key==="group", title=group?"گروهی":"اکسل", prefix=group?"عملیات ":"خروجی ",Icon=group?UsersGroupRoundedIcon:FileDownloadIcon;
    return <button key={key} aria-label={prefix+title} aria-haspopup="dialog" disabled={!people.length||group&&limited} onClick={()=>{say("");open(key)}}><Icon/><span><span className="wideAction">{prefix}</span>{title}</span></button>;
  });
  return (
    <div className="toolsGroup">
      {compact ? <>
        <div className="rosterPrimaryActions">{lead}{actionButtons}</div>
        {context}
        <div className="rosterBar">{toolbar}</div>
      </> : <div className="rosterBar">
        {toolbar}
        <div className="rosterActions">{actionButtons}</div>
      </div>}
      <div role="status" className="rosterStatus">
        {status}
      </div>
      {panel && (
        <RosterDrawer
          panel={panel}
          people={people}
          compact={compact}
          limited={limited}
          close={() => open(undefined)}
          finish={(message) => {
            say(message);
            open(undefined);
            if (panel === "group")
              void load().catch(() =>
                say(message + " • دریافت فهرست تازه ممکن نشد."),
              );
          }}
        />
      )}
    </div>
  );
}

const columns = ["نام", "پایه", "هدف", "برچسب", "فعالیت باز", "پیگیری"];
const limit = 500;

function RosterDrawer({
  panel,
  people,
  compact,
  limited,
  close,
  finish,
}: {
  panel: Panel;
  people: Person[];
  compact: boolean;
  limited: boolean;
  close: () => void;
  finish: (message: string) => void;
}) {
  const exporting = panel === "excel";
  const [screen, go] = useState<
    "group" | "excel" | "people" | "compose" | "review"
  >(panel);
  const [action, choose] = useState<Action>(actions[0]);
  const [selected, select] = useState(() =>
    exporting ? people.map(({ s }) => s.student) : [],
  );
  const [savedSelection, remember] = useState(selected);
  const [fields, setFields] = useState(columns);
  const [value, write] = useState("");
  const [remove, setRemove] = useState(false);
  const [option, pick] = useState<Option>();
  const [pending, busy] = useState(false);
  const [error, fail] = useState("");
  const [search, filter] = useState("");
  const submitting = useRef(false);
  const ids = new Set(selected);
  const recipients = people.filter(({ s }) => ids.has(s.student));
  const changed = recipients.length !== selected.length;
  const count = fa(recipients.length) + " نفر";
  const title = remove ? "حذف برچسب" : action.title;
  const needsOption = action.id === "template" || action.id === "exam";
  const ready = needsOption ? !!option : remove || !!value.trim();
  const blocked=changed||!selected.length||!exporting&&(limited||selected.length>limit);
  function move(to: typeof screen) {
    fail("");
    go(to);
  }
  async function submit() {
    if (submitting.current || blocked || !(exporting?fields.length:ready)) return;
    submitting.current=true;
    busy(true);
    fail("");
    try {
      if (exporting) {
        const included=(_:unknown,i:number)=>fields.includes(columns[i]);
        await excel("دانش‌آموزان", [
          columns.filter(included),
          ...recipients.map(({ s, p, flags }) => {
            const row = [
              s.name,
              s.grade,
              s.goal,
              p?.tag || "",
              p?.pending ?? "",
              flags.join("، "),
            ];
            return row.filter(included);
          }),
        ]);
        finish("فایل اکسل برای " + count + " آماده شد.");
      } else {
        const { count: n } = await api("groups", {
          kind: action.id,
          students: selected,
          value: remove ? "" : (option?._id ?? value.trim()),
        });
        const result =
          action.id === "message"
            ? "پیام ارسال شد"
            : action.id === "exam"
              ? "آزمون اختصاص یافت"
              : action.id === "template"
                ? "پیش‌نویس ساخته شد"
                : remove
                  ? "برچسب حذف شد"
                  : "برچسب ثبت شد";
        finish(
          "برای " +
            fa(n) +
            " نفر " +
            result +
            "." +
            (action.id === "template" && n < selected.length
              ? " " + fa(selected.length - n) + " پیش‌نویس قبلی حفظ شد."
              : ""),
        );
      }
    } catch (e) {
      fail((e as Error).message);
    } finally {
      submitting.current=false;
      busy(false);
    }
  }
  const peopleStep = screen === "people";
  const review = screen === "review";
  const messageReview=compact&&review&&action.id==="message";
  const heading = {
    group: "عملیات گروهی",
    excel: "خروجی اکسل",
    people: "انتخاب دانش‌آموزان",
    compose: action.title,
    review: "بازبینی نهایی",
  }[screen];
  const subtitle = {
    group: fa(people.length) + " نفر در فهرست فعلی",
    excel: "دانش‌آموزان من · XLSX",
    people: exporting ? "خروجی اکسل" : action.title + " · ۱ از ۳",
    compose: count + " · ۲ از ۳",
    review: title + " · ۳ از ۳",
  }[screen];
  const next = peopleStep
    ? exporting
      ? "تأیید انتخاب"
      : "ادامه"
    : screen === "compose"
      ? "بازبینی"
      : exporting
        ? "دانلود اکسل"
        : "تأیید و " + title;
  return (
    <PlannerDrawer
      title={heading}
      subtitle={subtitle}
      compact={compact}
      close={close}
      pending={pending}
      back={
        screen === panel
          ? undefined
          : () => {
              if (exporting) select(savedSelection);
              move(peopleStep ? panel : review ? "compose" : "people");
            }
      }
      footer={
        screen !== "group" && (
          <>
            {!exporting && limited && <small role="alert">سطح دسترسی محدود است.</small>}
            {(error || changed) && (
              <small role="alert">
                {changed
                  ? "فهرست تغییر کرده. انتخاب افراد را به‌روز کن."
                  : error}
              </small>
            )}
            {changed && (
              <button
                onClick={() => {
                  select(recipients.map((r) => r.s.student));
                  move("people");
                }}
              >
                به‌روزرسانی انتخاب
              </button>
            )}
            <div className="rosterContinue">
              <span role="status" className={messageReview?"sr-only":undefined}>
                {screen === "excel" ? fa(fields.length) + " ستون" : count}
              </span>
              <button
                className="primary"
                disabled={
                  pending ||
                  blocked ||
                  (screen === "excel" && !fields.length) ||
                  (!exporting && !peopleStep && !ready)
                }
                onClick={() => {
                  if (peopleStep) move(exporting ? "excel" : "compose");
                  else if (screen === "compose") move("review");
                  else void submit();
                }}
              >
                {pending ? (exporting ? "ساخت فایل…" : "در حال ثبت…") : messageReview ? "ارسال پیام به "+count : next}
                {!pending &&
                  (screen === "excel" ? (
                    <FileDownloadIcon />
                  ) : review ? (
                    <CheckCircleIcon />
                  ) : (
                    <AltArrowLeftIcon />
                  ))}
              </button>
            </div>
          </>
        )
      }
    >
      {screen === "group" && (
        <div className="toolGroup rosterChoices">
          {actions.map((a) => (
            <button
              key={a.id}
              data-tool={a.id}
              onClick={() => {
                if (action.id !== a.id) {
                  write("");
                  setRemove(false);
                  pick(undefined);
                  filter("");
                  select([]);
                }
                choose(a);
                move("people");
              }}
            >
              <a.Icon />
              <span>
                {a.title}
                <small>{a.hint}</small>
              </span>
              <AltArrowLeftIcon />
            </button>
          ))}
        </div>
      )}
      {peopleStep && (
        <PeoplePicker
          people={people}
          mode={exporting ? "excel" : action.id}
          ids={ids}
          select={select}
          search={search}
          filter={filter}
        />
      )}
      {screen === "excel" && (
        <>
          <button
            className="rosterEdit"
            onClick={() => {
              remember(selected);
              filter("");
              move("people");
            }}
          >
            <UsersGroupRoundedIcon />
            <span>
              دانش‌آموزان
              <small>
                {recipients.length === people.length
                  ? "همهٔ فهرست فعلی · " + count
                  : count + " از " + fa(people.length) + " نفر"}
              </small>
            </span>
            ویرایش
            <AltArrowLeftIcon />
          </button>
          <div className="toolGroup rosterFields">
            <h3>ستون‌های فایل</h3>
            {columns.map((col) => (
              <label key={col}>
                {col}
                <input
                  type="checkbox"
                  checked={fields.includes(col)}
                  onChange={(e) =>
                    setFields(
                      e.target.checked
                        ? [...fields, col]
                        : fields.filter((c) => c !== col),
                    )
                  }
                />
              </label>
            ))}
            {!fields.length && (
              <small role="alert">حداقل یک ستون انتخاب کن.</small>
            )}
          </div>
        </>
      )}
      {screen === "compose" &&
        (needsOption ? (
          <OptionPicker mode={action.id} option={option} pick={pick} />
        ) : (
          <div className="rosterCompose">
            {action.id === "message" ? (
              <label>
                متن پیام
                <textarea
                  rows={6}
                  value={value}
                  onChange={(e) => write(e.target.value)}
                  maxLength={2000}
                  placeholder="پیامت را بنویس…"
                />
                <small>{fa(value.length)} از ۲٬۰۰۰</small>
              </label>
            ) : (
              <>
                <label>
                  برچسب خصوصی
                  <input
                    disabled={remove}
                    value={value}
                    maxLength={40}
                    onChange={(e) => write(e.target.value)}
                    placeholder="مثلاً مرور هفتگی"
                  />
                </label>
                <label className="rosterRemove">
                  <input
                    type="checkbox"
                    checked={remove}
                    onChange={(e) => setRemove(e.target.checked)}
                  />
                  حذف برچسب فعلی
                </label>
              </>
            )}
            <small>{action.hint}</small>
          </div>
        ))}
      {review && (
        <>
          <div className="rosterReview">
            <div>
              <b>{title}</b>
              <button onClick={() => move("compose")}>ویرایش</button>
            </div>
            <p>
              {remove
                ? "برچسب فعلی این افراد پاک می‌شود."
                : option?.title || value.trim()}
            </p>
            {!remove && <small>{action.hint}</small>}
          </div>
          <div className="rosterReview">
            <div>
              <b>دانش‌آموزان</b>
              <button onClick={() => move("people")}>ویرایش افراد</button>
            </div>
            {recipients.map(({ s }) => (
              <div className="rosterRecipient" key={s.student}>
                <span>{s.name}</span>
                <small>{studentDisplay(s).grade} · <bdi dir="ltr">{studentDisplay(s).reference}</bdi></small>
              </div>
            ))}
          </div>
        </>
      )}
    </PlannerDrawer>
  );
}

function PeoplePicker({
  people,
  mode,
  ids,
  select,
  search,
  filter,
}: {
  people: Person[];
  mode: string;
  ids: Set<string>;
  select: (value: string[]) => void;
  search: string;
  filter: (s: string) => void;
}) {
  const term = normalizeSearch(search);
  const priority = ({ p, flags }: Person) =>
    flags.length +
    ((mode === "template" &&
      (p?.remaining === null || (p?.remaining ?? 9) < 3)) ||
    (mode === "message" && p?.unanswered)
      ? 20
      : 0);
  const matches = people.filter(({ s, p }) =>
    normalizeSearch([studentDisplay(s).label, s.goal, p?.tag].join(" ")).includes(term),
  );
  if (mode !== "excel")
    matches.sort(
      (a, b) =>
        priority(b) - priority(a) || a.s.name.localeCompare(b.s.name, "fa"),
    );
  const all = new Set([...ids, ...matches.map(({ s }) => s.student)]);
  const cap = mode !== "excel";
  const over = cap && all.size > limit;
  return (
    <>
      <DrawerSearch
        label="جست‌وجوی دانش‌آموز"
        placeholder="نام، پایه، شناسه، هدف یا برچسب…"
        query={search}
        search={filter}
      />
      <div className="rosterPickBar">
        <small>{fa(ids.size)} نفر انتخاب‌شده</small>
        <button
          disabled={over || all.size === ids.size}
          onClick={() => select([...all])}
        >
          {term ? "انتخاب نتایج" : "انتخاب همه"} ({fa(matches.length)})
        </button>
        <button disabled={!ids.size} onClick={() => select([])}>
          لغو همه
        </button>
      </div>
      {over && <small>در هر نوبت تا {fa(limit)} نفر انتخاب کن.</small>}
      {!matches.length && (
        <SearchEmpty reset={() => filter("")}>دانش‌آموزی پیدا نشد.</SearchEmpty>
      )}
      <div className="rosterPeople">
        {matches.map(({ s, p, flags }) => {
          const checked = ids.has(s.student);
          return (
            <label key={s.student}>
              <span className="studentInitial" aria-hidden="true">
                {s.name[0]}
              </span>
              <span>
                <b>{s.name}</b>
                <small>
                  {studentDisplay(s).grade} · <bdi dir="ltr">{studentDisplay(s).reference}</bdi>
                  {[s.goal,p?.tag].filter(Boolean).map(v=>" · "+v).join("")}
                </small>
                {mode !== "excel" && (
                  <small>
                    {[p?.remaining === null ? "بدون برنامه" : "", ...flags]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                )}
              </span>
              <input
                type="checkbox"
                checked={checked}
                disabled={!checked && cap && ids.size >= limit}
                onChange={() =>
                  select(
                    checked
                      ? [...ids].filter((id) => id !== s.student)
                      : [...ids, s.student],
                  )
                }
              />
            </label>
          );
        })}
      </div>
    </>
  );
}

function OptionPicker({
  mode,
  option,
  pick,
}: {
  mode: string;
  option?: Option;
  pick: (v?: Option) => void;
}) {
  const [items, set] = useState<Option[]>(),
    [error, fail] = useState(""),
    [attempt, retry] = useState(0),
    [query, filter] = useState("");
  const template = mode === "template";
  const noun = template ? "قالب" : "آزمون";
  useEffect(() => {
    let active = true;
    pick(undefined);
    api(template ? "groups" : "catalog")
      .then((r: Option[]) => {
        if (!active) return;
        const list = r.filter((o) => template || o.kind === "آزمون");
        set(list);
        pick(list.find((o) => o._id === option?._id));
      })
      .catch((e) => {
        if (active) fail(e.message);
      });
    return () => {
      active = false;
    };
  }, [template, attempt]);
  if (error)
    return (
      <>
        <small role="alert">{error}</small>
        <button
          onClick={() => {
            fail("");
            retry(attempt + 1);
          }}
        >
          تلاش دوباره
        </button>
      </>
    );
  if (!items) return <p role="status">دریافت فهرست…</p>;
  if (!items.length)
    return (
      <p role="status">
        {template
          ? "ابتدا در برنامه‌ساز یک قالب ذخیره کن."
          : "هنوز آزمونی در بانک آزمون منتشر نشده."}
      </p>
    );
  const matches = items.filter((o) =>
    normalizeSearch(o.title).includes(normalizeSearch(query)),
  );
  return (
    <>
      <DrawerSearch
        label={"جست‌وجوی " + noun}
        placeholder={"جست‌وجوی " + noun + "…"}
        query={query}
        search={filter}
      />
      <div className="rosterFields" role="group" aria-label={"انتخاب " + noun}>
        {matches.map((o) => (
          <label key={o._id}>
            {o.title}
            <input
              type="radio"
              name="option"
              checked={o._id === option?._id}
              onChange={() => pick(o)}
            />
          </label>
        ))}
        {!matches.length && (
          <SearchEmpty reset={() => filter("")}>نتیجه‌ای پیدا نشد.</SearchEmpty>
        )}
      </div>
    </>
  );
}
