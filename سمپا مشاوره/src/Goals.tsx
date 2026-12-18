import { useRef, useState, useLayoutEffect } from "react";
import { Plan, when, serial, saturday } from "../plan";
import {
  insertGoals,
  moveGoal,
  copyGoals,
  duplicateWeek,
  rows,
} from "../goalEditing";
import { fa } from "./ui";
import {
  AltArrowRightIcon,
  AltArrowLeftIcon,
  MenuDotsIcon,
  AddCircleIcon,
  CopyIcon,
  ArrowUpIcon,
  ArrowDownIcon,
} from "@solar-icons/react/bold-duotone";
const months =
  "فروردین اردیبهشت خرداد تیر مرداد شهریور مهر آبان آذر دی بهمن اسفند".split(
    " ",
  );
export function stamp(v: ReturnType<typeof when>) {
  return fa(v.day) + " " + months[v.month - 1];
}
export function Goals({
  p,
  day,
  select,
  change,
  start,
  settings,
}: {
  p: Plan;
  day: number;
  select: (d: number) => void;
  change: (f: (x: Plan) => void) => boolean;
  start: () => void;
  settings: () => void;
}) {
  const base = day >= 7 ? 7 : 0,
    days = Array.from({ length: 7 }, (_, i) => base + i),
    date = (i: number) => when(p.startDate, i);
  const [menu, show] = useState(""),
    [drop, mark] = useState<number>();
  const drag = useRef<{ d: number; id: string }>();
  const root = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (CSS.supports("field-sizing", "content")) return;
    root.current?.querySelectorAll("textarea").forEach((el) => {
      el.style.height = "auto";
      el.style.height = el.scrollHeight + 2 + "px";
    });
  }, [p, base]);
  function jump(d: number, index = 0) {
    select(d);
    show("");
    requestAnimationFrame(() => {
      const el = document.getElementById("goalDay" + d);
      el?.scrollIntoView({ block: "nearest" });
      el?.querySelectorAll("textarea")[index]?.focus({ preventScroll: true });
    });
  }
  function transfer(d: number, id: string, t: number, before?: string) {
    if (!change((x) => moveGoal(x, d, id, t, before))) return;
    show("");
    select(t);
    requestAnimationFrame(() =>
      document
        .querySelector<HTMLTextAreaElement>('[data-goal="' + id + '"]')
        ?.focus(),
    );
  }
  const destinations = (d: number) =>
    Array.from({ length: p.weeksCount * 7 }, (_, t) => t)
      .filter((t) => t !== d && !p.blocked.includes(t))
      .map((t) => (
        <option key={t} value={t}>
          {date(t).caption}
        </option>
      ));
  function status(d: number) {
    if (p.blocked.includes(d)) return "تعطیل";
    const n = p.goals?.[d]?.filter((g) => g.text.trim()).length || 0;
    const parts = p.parts.filter((_, j) => p.cells[d + "_" + j]).length;
    return (
      [n && fa(n) + " هدف", parts && fa(parts) + " پارت"]
        .filter(Boolean)
        .join("، ") || "خالی"
    );
  }
  return (
    <section
      ref={root}
      className="goalDesk"
      aria-label="اهداف روزانه"
      onKeyDown={(e) => {
        if (e.key === "Escape") show("");
      }}
    >
      <div className="weekTools">
        <div>
          <button
            title="انتقال برنامه به هفته قبل"
            aria-label="انتقال برنامه به هفته قبل"
            onClick={() =>
              change((x) => {
                x.startDate = saturday(date(-7));
              })
            }
          >
            <AltArrowRightIcon />
          </button>
          <button title="تنظیم تاریخ شروع" onClick={settings}>
            {stamp(date(base))} تا {stamp(date(base + 6))}
          </button>
          <button
            title="انتقال برنامه به هفته بعد"
            aria-label="انتقال برنامه به هفته بعد"
            onClick={() =>
              change((x) => {
                x.startDate = saturday(date(7));
              })
            }
          >
            <AltArrowLeftIcon />
          </button>
        </div>
        <div>
          <button aria-pressed={!base} onClick={() => jump(0)}>
            هفته اول
          </button>
          <button
            aria-pressed={!!base}
            onClick={() => {
              if (p.weeksCount === 1)
                change((x) => {
                  x.weeksCount = 2;
                });
              jump(7);
            }}
          >
            {p.weeksCount === 1 ? "＋ " : ""}هفته دوم
          </button>
        </div>
        {serial(p.startDate) !== serial(saturday(p.startDate)) && (
          <button
            onClick={() =>
              change((x) => {
                x.startDate = saturday(x.startDate);
              })
            }
          >
            شروع از شنبه
          </button>
        )}
      </div>
      <div className="weekRail">
        {days.map((d) => (
          <button
            key={d}
            title={status(d)}
            aria-label={date(d).caption + "، " + status(d)}
            aria-pressed={day === d}
            onClick={() => jump(d)}
          >
            <span>{date(d).caption.split(" ")[0]}</span>
            <b>{fa(date(d).day)}</b>
            <small>{status(d)}</small>
          </button>
        ))}
      </div>
      <div className="goalHeading">
        <h3>اهداف روزانه</h3>
        <button onClick={start}>
          {p.parts.length ? "ویرایش پارت‌ها" : "＋ افزودن پارت‌بندی"}
        </button>
      </div>
      <p className="goalHelp">
        هر خط یک هدف است. با Enter هدف بعدی را بنویس یا چند خط را یک‌جا بچسبان.
      </p>
      {days.map((d) => {
        const list = p.goals?.[d] || [],
          blocked = p.blocked.includes(d),
          label = date(d).caption;
        return (
          <div
            key={d}
            id={"goalDay" + d}
            className={
              "planDay" +
              (d === day ? " chosen" : "") +
              (d === drop ? " dropping" : "")
            }
            onDragOver={(e) => {
              if (drag.current && !blocked) {
                e.preventDefault();
                mark(d);
              }
            }}
            onDrop={(e) => {
              if (!drag.current || blocked) return;
              e.preventDefault();
              const { d: from, id } = drag.current;
              transfer(
                from,
                id,
                d,
                (e.target as HTMLElement).closest<HTMLElement>("[data-row]")
                  ?.dataset.row,
              );
              drag.current = undefined;
              mark(undefined);
            }}
          >
            <button
              className="dayLabel"
              aria-pressed={d === day}
              onClick={() => jump(d)}
            >
              <strong>{label.split(" ")[0]}</strong>
              <small>{stamp(date(d))}</small>
            </button>
            {blocked ? (
              <button
                onClick={() =>
                  change((x) => {
                    x.blocked = x.blocked.filter((t) => t !== d);
                  })
                }
              >
                تعطیل · فعال کن
              </button>
            ) : (
              <div className="goalStack">
                {(list.length ? list : [{ id: "", text: "" }]).map(
                  ({ id, text }, i) => {
                    const tag = d + "-" + id,
                      expanded = menu === tag;
                    return (
                      <div key={i} data-row={id} className="goalBlock">
                        <div className="goalEntry">
                          <textarea
                            rows={1}
                            id={i === 0 ? "goals-" + d : undefined}
                            data-goal={id}
                            aria-label={"هدف " + fa(i + 1) + " " + label}
                            placeholder="افزودن هدف جدید…"
                            value={text}
                            onFocus={() => {
                              select(d);
                              show("");
                            }}
                            onKeyDown={(e) => {
                              if (e.nativeEvent.isComposing) return;
                              if (e.key === "Enter" && !e.shiftKey) {
                                e.preventDefault();
                                if (!text.trim()) return;
                                change((x) => insertGoals(x, d, [""], i + 1));
                                jump(d, i + 1);
                              }
                              if (e.key === "Backspace" && !text && i > 0) {
                                e.preventDefault();
                                change((x) => {
                                  rows(x, d).splice(i, 1);
                                });
                                jump(d, i - 1);
                              }
                            }}
                            onChange={(e) => {
                              const lines = e.target.value.split("\n");
                              change((x) => {
                                const a = rows(x, d);
                                if (!a[i]) insertGoals(x, d, [""]);
                                if (lines[0].length > 300)
                                  throw Error("برای هر هدف تا ۳۰۰ نویسه بنویس");
                                a[i].text = lines[0];
                                if (lines.length > 1)
                                  insertGoals(x, d, lines.slice(1), i + 1);
                              });
                              if (lines.length > 1)
                                jump(d, i + lines.length - 1);
                            }}
                          />
                          {id && (
                            <button
                              draggable
                              onDragStart={(e) => {
                                drag.current = { d, id };
                                e.dataTransfer.setData(
                                  "application/x-sampa",
                                  id,
                                );
                                e.dataTransfer.effectAllowed = "move";
                              }}
                              onDragEnd={() => {
                                drag.current = undefined;
                                mark(undefined);
                              }}
                              aria-expanded={expanded}
                              title="عملیات هدف یا کشیدن برای جابه‌جایی"
                              aria-label={
                                "عملیات هدف " + fa(i + 1) + " " + label
                              }
                              onClick={() => {
                                select(d);
                                show(expanded ? "" : tag);
                              }}
                            >
                              <MenuDotsIcon />
                            </button>
                          )}
                        </div>
                        {expanded && id && (
                          <div className="goalActions">
                            <button
                              disabled={!i}
                              title="بالا"
                              aria-label="بالا"
                              onClick={() => transfer(d, id, d, list[i - 1].id)}
                            >
                              <ArrowUpIcon />
                            </button>
                            <button
                              disabled={i === list.length - 1}
                              title="پایین"
                              aria-label="پایین"
                              onClick={() =>
                                transfer(d, id, d, list[i + 2]?.id)
                              }
                            >
                              <ArrowDownIcon />
                            </button>
                            <button
                              onClick={() => {
                                change((x) => insertGoals(x, d, [text], i + 1));
                                jump(d, i + 1);
                              }}
                            >
                              <CopyIcon />
                              تکثیر
                            </button>
                            <select
                              aria-label="انتقال هدف به روز"
                              value=""
                              onChange={(e) => transfer(d, id, +e.target.value)}
                            >
                              <option disabled value="">
                                انتقال به…
                              </option>
                              {destinations(d)}
                            </select>
                            <button
                              onClick={() => {
                                change((x) => {
                                  rows(x, d).splice(i, 1);
                                });
                                jump(d, Math.max(i - 1, 0));
                              }}
                            >
                              حذف
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  },
                )}
                {!!list.length && list.at(-1)?.text.trim() && (
                  <button
                    className="addGoal"
                    onClick={() => {
                      change((x) => insertGoals(x, d, [""]));
                      jump(d, list.length);
                    }}
                  >
                    <AddCircleIcon />
                    هدف جدید
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}
      <div className="goalActions dayActions">
        <b>{date(day).caption}</b>
        <select
          value=""
          aria-label="کپی اهداف روز"
          disabled={
            p.blocked.includes(day) ||
            !p.goals?.[day]?.some((g) => g.text.trim())
          }
          onChange={(e) => {
            const t = +e.target.value;
            if (change((x) => copyGoals(x, day, t))) jump(t);
          }}
        >
          <option value="" disabled>
            کپی اهداف به…
          </option>
          {destinations(day)}
        </select>
        <button
          onClick={() =>
            change((x) => {
              x.blocked = x.blocked.includes(day)
                ? x.blocked.filter((t) => t !== day)
                : [...x.blocked, day];
            })
          }
        >
          {p.blocked.includes(day) ? "فعال کردن" : "تعطیل کردن"}
        </button>
        <button
          onClick={() => {
            if (change(duplicateWeek)) jump(7);
          }}
        >
          کپی هفته اول به دوم
        </button>
      </div>
    </section>
  );
}
