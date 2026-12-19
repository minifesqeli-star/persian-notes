import {
  ReactNode,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import {
  AltArrowLeftIcon,
  AltArrowRightIcon,
  CloseIcon,
  MagnifierIcon,
  FileUserIcon,
  ClipboardCheckIcon,
  CalendarIcon,
  GraphUpIcon,
  HistoryIcon,
  BookIcon,
  LayersIcon,
  ClockCircleIcon,
  TargetIcon,
  StarsIcon,
  FileDownloadIcon,
  ListCheckIcon,
  SettingsIcon,
  ClipboardPenIcon,
  FileCodeIcon,
  PenNewSquareIcon,
} from "@solar-icons/react/bold-duotone";
import "./plannerDrawer.css";

const wide = "(min-width:1120px)";
function listen(resize: () => void) {
  const media = window.matchMedia(wide);
  media.addEventListener("change", resize);
  return () => media.removeEventListener("change", resize);
}

// Only reference panels can stay open while the plan changes. Transactional
// forms operate on one selection and must not silently switch their target.
export function PlannerDrawer({
  title,
  subtitle,
  close,
  back,
  reference = false,
  compact = false,
  children,
}: {
  title: string;
  subtitle?: string;
  close: () => void;
  back?: () => void;
  reference?: boolean;
  compact?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const wideScreen = useSyncExternalStore(
    listen,
    () => matchMedia(wide).matches,
    () => false,
  );
  const dock = reference && wideScreen;

  const lastTool = useRef("");
  const leave = useRef<Animation>();
  useLayoutEffect(() => {
    const trigger = document.activeElement;
    // showModal can reset the selection of a textarea on focus restoration.
    const caret =
      trigger instanceof HTMLTextAreaElement
        ? {
            value: trigger.value,
            start: trigger.selectionStart,
            end: trigger.selectionEnd,
            direction: trigger.selectionDirection,
          }
        : undefined;
    return () => {
      leave.current?.cancel();

      const inside = ref.current?.contains(document.activeElement);
      queueMicrotask(() => {
        if (
          (inside ||
            document.activeElement === document.body ||
            document.activeElement === trigger) &&
          trigger instanceof HTMLElement &&
          trigger.isConnected &&
          !document.querySelector("dialog:modal")
        ) {
          if (document.activeElement !== trigger)
            trigger.focus({ preventScroll: true });
          if (
            inside &&
            caret &&
            trigger instanceof HTMLTextAreaElement &&
            trigger.value === caret.value
          )
            trigger.setSelectionRange(caret.start, caret.end, caret.direction);
        }
      });
    };
  }, []);
  useLayoutEffect(() => {
    const el = ref.current!;
    if (dock) el.show();
    else el.showModal();
    return () => el.close();
  }, [dock]);
  useLayoutEffect(() => {
    const el = ref.current!;
    leave.current?.cancel();
    leave.current = undefined;
    el.scrollTop = 0;
    const previous = Array.from(
      el.querySelectorAll<HTMLButtonElement>("[data-tool]"),
    ).find((b) => b.dataset.tool === lastTool.current);
    const target =
      previous ||
      (matchMedia("(pointer:fine)").matches &&
        el.querySelector<HTMLInputElement>(".toolSearch input")) ||
      el.querySelector<HTMLElement>("h2");
    target?.focus({ preventScroll: true });
    previous?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }, [title]);
  function dismiss(action: () => void) {
    const el = ref.current;
    if (!el || leave.current) return;
    if (matchMedia("(prefers-reduced-motion:reduce)").matches || !el.animate)
      return action();
    const motion = el.animate(
      [{ transform: "translateX(0)" }, { transform: "translateX(-104%)" }],
      { duration: 160, easing: "ease-in", fill: "forwards" },
    );
    leave.current = motion;
    motion.onfinish = action;
  }
  function escape() {
    if (back) back();
    else dismiss(close);
  }
  useLayoutEffect(() => {
    // Native dialogs handle Escape on narrow screens. A dock also needs
    // Escape while typing in the editor, without closing another dialog.
    if (!dock) return;
    function key(e: KeyboardEvent) {
      if (
        e.key !== "Escape" ||
        e.isComposing ||
        e.defaultPrevented ||
        document.querySelector("dialog:modal,.deskMenu,.moreLinks")
      )
        return;
      if (
        e.target instanceof HTMLInputElement &&
        e.target.type === "search" &&
        e.target.value
      )
        return;
      escape();
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  return createPortal(
    <dialog
      dir="rtl"
      aria-label={title}
      ref={ref}
      className={"planDrawer" + (compact ? " phoneSheet" : " workDrawer")}
      data-dock={dock || undefined}
      onKeyDown={(e) => {
        if (e.key === "Escape" && !dock) e.stopPropagation();
        if (
          e.nativeEvent.isComposing ||
          !(e.target instanceof HTMLButtonElement) ||
          !e.target.dataset.tool ||
          !["ArrowDown", "ArrowUp"].includes(e.key)
        )
          return;
        e.preventDefault();
        const buttons = Array.from(
          e.currentTarget.querySelectorAll<HTMLButtonElement>(
            "[data-tool]:enabled",
          ),
        );
        const next = buttons.indexOf(e.target) + (e.key === "ArrowUp" ? -1 : 1);
        if (next < 0)
          e.currentTarget
            .querySelector<HTMLInputElement>(".toolSearch input")
            ?.focus();
        else buttons[next]?.focus();
      }}
      onCancel={(e) => {
        e.preventDefault();
        escape();
      }}
      onClick={(e) => {
        const item = (e.target as HTMLElement).closest<HTMLElement>(
          "[data-tool]",
        );
        if (item) lastTool.current = item.dataset.tool || "";
        if (e.target !== ref.current) return;
        const rect = e.currentTarget.getBoundingClientRect();
        if (e.clientX > rect.right || e.clientX < rect.left) dismiss(close);
      }}
    >
      <div className="drawerHead sheetTitle">
        {back && (
          <button
            className="icon"
            title="بازگشت"
            aria-label="بازگشت"
            onClick={back}
          >
            <AltArrowRightIcon />
          </button>
        )}
        <div>
          <h2 tabIndex={-1}>{title}</h2>
          {subtitle && <small>{subtitle}</small>}
        </div>
        <button
          className="icon"
          aria-label="بستن"
          title="بستن (Esc)"
          onClick={() => dismiss(close)}
        >
          <CloseIcon />
        </button>
      </div>
      <div
        key={title}
        className={compact ? "sheetBody" : "drawerContent stack"}
      >
        {children}
      </div>
    </dialog>,
    document.body,
  );
}

const groups = [
  {
    heading: "برنامه‌ریزی",
    rows: [
      ["قالب‌ها", "ذخیره یا استفاده از برنامه‌های آماده", LayersIcon],
      [
        "انتخاب پارت‌بندی",
        "تعیین تعداد و مدت پارت‌های روزانه",
        CalendarIcon,
        "empty",
      ],
      [
        "نوشتن گروهی روز",
        "تبدیل چند خط به پارت‌های روز انتخابی",
        ClipboardPenIcon,
        "parts",
      ],
      ["توزیع مطالعه", "هدف حجمی و مسیر تا آزمون", TargetIcon, "parts"],
      [
        "مرورهای مرتبط",
        "زمان‌بندی مرورهای در انتظار",
        ClockCircleIcon,
        "parts",
      ],
      ["دستیار برنامه‌ساز", "پیشنهاد و بازبینی برنامه", StarsIcon, "parts"],
      [
        "ویرایش گروهی",
        "تغییر چند پارت یا جست‌وجو و جایگزینی",
        PenNewSquareIcon,
        "parts",
      ],
    ],
  },
  {
    heading: "دانش‌آموز",
    rows: [
      ["تحلیل و عملکرد", "گزارش‌ها، آزمون‌ها و نقاط ضعف", GraphUpIcon],
      ["پرونده", "هدف مطالعه و سطح درس‌ها", FileUserIcon],
      ["منابع", "کتاب‌های دانش‌آموز و بانک مباحث", BookIcon],
    ],
  },
  {
    heading: "بازبینی و خروجی",
    rows: [
      [
        "کنترل برنامه",
        "بررسی تداخل‌ها و مقایسه با گزارش‌ها",
        ClipboardCheckIcon,
        "parts",
      ],
      ["حجم مطالعه", "سهم درس‌ها و ظرفیت هفتگی", ClockCircleIcon, "parts"],
      ["تاریخچه", "مقایسه نسخه‌ها و جبران کارهای ناتمام", HistoryIcon],
      ["دریافت خروجی", "PDF، لینک برنامه و تقویم", FileDownloadIcon],
    ],
  },
  {
    heading: "تنظیمات",
    rows: [
      ["تنظیم برنامه", "تاریخ، ساعت، استراحت و پارت‌بندی", SettingsIcon],
      ["فعالیت‌ها", "افزودن و حذف دسته‌بندی", ListCheckIcon],
      ["مدیریت داده‌ها", "ورود و خروج JSON یا پاک کردن برنامه", FileCodeIcon],
    ],
  },
] as const;
const normalize = (text: string) =>
  text
    .toLowerCase()
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[\s‌]/g, "");
export function ToolIndex({
  parts,
  query,
  search,
  choose,
  blocked,
}: {
  parts: boolean;
  query: string;
  search: (value: string) => void;
  choose: (id: string) => void;
  blocked: boolean;
}) {
  const term = normalize(query);
  const matches = groups.map(({ heading, rows }) => ({
    heading,
    rows: rows.filter(
      ([title, desc, , kind]) =>
        (kind === "parts"
          ? parts || !!term
          : kind === "empty"
            ? !parts
            : true) && normalize(heading + title + desc).includes(term),
    ),
  }));
  return (
    <>
      <div className="toolSearch">
        <MagnifierIcon />
        <input
          type="search"
          aria-label="جست‌وجوی ابزارها"
          placeholder="جست‌وجوی ابزارها…"
          value={query}
          onChange={(e) => search(e.target.value)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Enter" || e.key === "ArrowDown") {
              e.preventDefault();
              const first = e.currentTarget
                .closest("dialog")
                ?.querySelector<HTMLButtonElement>("button[data-tool]:enabled");
              if (e.key === "Enter") first?.click();
              else first?.focus();
            }
          }}
        />
      </div>
      {matches.map(
        ({ heading, rows }) =>
          rows.length > 0 && (
            <div className="toolGroup" key={heading}>
              <h3>{heading}</h3>
              {rows.map(([title, hint, Icon, kind]) => {
                const needsParts = kind === "parts" && !parts;
                const disabled = blocked && title === "نوشتن گروهی روز";
                return (
                  <button
                    key={title}
                    data-tool={title}
                    disabled={disabled}
                    onClick={() =>
                      choose(needsParts ? "انتخاب پارت‌بندی" : title)
                    }
                  >
                    <Icon aria-hidden="true" />
                    <span>
                      <strong>{title}</strong>
                      <small>
                        {disabled
                          ? "روز انتخاب‌شده تعطیل است"
                          : needsParts
                            ? "ابتدا پارت‌بندی را فعال کن"
                            : hint}
                      </small>
                    </span>
                    <AltArrowLeftIcon aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          ),
      )}
      {!matches.some((g) => g.rows.length) && (
        <div role="status">
          <p>ابزاری با این نام پیدا نشد.</p>
          <button onClick={() => search("")}>نمایش همهٔ ابزارها</button>
        </div>
      )}
    </>
  );
}
