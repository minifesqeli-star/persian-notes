import {
  ReactNode,
  type MutableRefObject,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import {
  AltArrowLeftIcon,
  Tuning2Icon,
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
  MenuDotsIcon,
  UsersGroupRoundedIcon,
  WidgetIcon,
  WalletIcon,
  CheckCircleIcon,
  EyeIcon,
  MaximizeIcon,
} from "@solar-icons/react/bold-duotone";
import "./plannerDrawer.css";

const wide = "(min-width:820px)";
function listen(resize: () => void) {
  const media = window.matchMedia(wide);
  media.addEventListener("change", resize);
  return () => media.removeEventListener("change", resize);
}

// Planner-owned reference panels and tool descendants share one responsive dock.
// The planner guards transactional descendants against stale draft/target changes.
export function PlannerDrawer({
  title,
  subtitle,
  close,
  back,
  footer,
  pending = false,
  reference = false,
  compact = false,
  confirmDismiss,
  dismissRef,
  children,
}: {
  title: string;
  subtitle?: string;
  close: () => void;
  back?: () => void;
  footer?: ReactNode;
  pending?: boolean;
  reference?: boolean;
  compact?: boolean;
  confirmDismiss?: () => boolean | Promise<boolean>;
  dismissRef?: MutableRefObject<(() => void) | null>;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const wideScreen = useSyncExternalStore(
    listen,
    () => matchMedia(wide).matches,
    () => false,
  );
  const dock = reference && wideScreen;

  const lastTool = useRef<{ id: string; top: number }>();
  const content = useRef<HTMLDivElement>(null);
  const previousTitle = useRef(title);
  const returning = useRef(false);
  const Mark =
    drawerIcons[title] ??
    (title.startsWith("هدف ") ? TargetIcon : PenNewSquareIcon);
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
    delete el.dataset.leaving;
    const body = content.current!;
    if (previousTitle.current !== title) {
      // Restart the short content transition even for consecutive forward steps.
      delete body.dataset.direction;
      if (!matchMedia("(prefers-reduced-motion:reduce)").matches) void body.offsetWidth;
      body.dataset.direction = returning.current ? "back" : "forward";
      previousTitle.current = title;
    }
    const saved = returning.current ? lastTool.current : undefined;
    const previous =
      saved &&
      Array.from(
        body.querySelectorAll<HTMLButtonElement>("[data-tool]:enabled"),
      ).find((b) => b.dataset.tool === saved.id);
    returning.current = false;
    body.scrollTop = previous && saved ? saved.top : 0;
    const target =
      previous ||
      (matchMedia("(pointer:fine)").matches &&
        el.querySelector<HTMLInputElement>(".toolSearch input")) ||
      el.querySelector<HTMLElement>("h2");
    target?.focus({ preventScroll: true });
    if (previous) {
      const row = previous.getBoundingClientRect();
      const bounds = body.getBoundingClientRect();
      if (row.top < bounds.top + 70 || row.bottom > bounds.bottom)
        previous.scrollIntoView({ block: "nearest", behavior: "instant" });
    }
  }, [title]);
  const confirming = useRef(false);
  async function dismiss(action: () => void) {
    const el = ref.current;
    if (!el || leave.current || pending || confirming.current) return;
    confirming.current=true;
    try { if(confirmDismiss && !(await confirmDismiss()))return; }
    finally {confirming.current=false;}
    if(!el.isConnected)return;
    if (matchMedia("(prefers-reduced-motion:reduce)").matches || !el.animate)
      return action();
    const style = getComputedStyle(el);
    const position = style.transform;
    el.dataset.leaving = "";
    // Dock geometry follows the shared CSS progress, not an independent slide.
    // Wait for that transition before unmounting; reduced motion exits above.
    if (dock) {
      const duration = Number.parseFloat(style.getPropertyValue("--dock-motion-ms")) || 280;
      const motion = el.animate([{}, {}], { duration });
      leave.current = motion;
      motion.onfinish = action;
      return;
    }
    const motion = el.animate(
      [
        { transform: position },
        {
          transform:
            getComputedStyle(el).getPropertyValue("--drawer-exit").trim() ||
            "translateX(-104%)",
        },
      ],
      { duration: 185, easing: "cubic-bezier(.4,0,.7,.3)", fill: "forwards" },
    );
    leave.current = motion;
    motion.onfinish = action;
  }
  // The dock toolbar is a second close trigger. Route it through the same
  // dismissal path so the sheet is not removed before its transition ends.
  useLayoutEffect(() => {
    if (!dismissRef) return;
    dismissRef.current = () => { void dismiss(close); };
    return () => { dismissRef.current = null; };
  });
  function escape() {
    if (leave.current || pending) return;
    if (back) {
      returning.current = true;
      back();
    } else dismiss(close);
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
      aria-modal={!dock}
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
        if (item?.dataset.tool && content.current)
          lastTool.current = {
            id: item.dataset.tool,
            top: content.current.scrollTop,
          };
        if (e.target !== ref.current) return;
        const rect = e.currentTarget.getBoundingClientRect();
        if (e.clientX > rect.right || e.clientX < rect.left) dismiss(close);
      }}
    >
      <div className="drawerHead sheetTitle">
        {back ? (
          <button
            className="icon"
            title="بازگشت"
            aria-label="بازگشت"
            disabled={pending}
            onClick={escape}
          >
            <AltArrowRightIcon />
          </button>
        ) : (
          <span className="drawerMark" aria-hidden="true">
            <Mark />
          </span>
        )}
        <div>
          <h2 tabIndex={-1}>{title}</h2>
          {subtitle && <small>{subtitle}</small>}
        </div>
        <button
          className="icon"
          aria-label="بستن"
          disabled={pending}
          title={back ? "بستن" : "بستن (Esc)"}
          onClick={() => dismiss(close)}
        >
          <CloseIcon />
        </button>
      </div>
      <div
        key={title}
        ref={content}
        className={compact ? "sheetBody" : "drawerContent stack"}
      >
        {children}
      </div>
      {footer && <div className="drawerFoot">{footer}</div>}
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
      ["دستیار برنامه‌ساز", "پیشنهاد و بازبینی برنامه", StarsIcon],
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
const drawerIcons: Record<string, typeof WidgetIcon> = {
  ...Object.fromEntries(
    groups.flatMap((group) => group.rows.map(([name, , Icon]) => [name, Icon])),
  ),
  "استخراج اعضا": WalletIcon,
  "ابزارهای مالی": WalletIcon,
  "سهم من از اشتراک": WalletIcon,
  "عملیات گروهی": UsersGroupRoundedIcon,
  "خروجی اکسل": FileDownloadIcon,
  "ثبت گزارش": ClipboardCheckIcon,
  "ویرایش گزارش": ClipboardPenIcon,
  "بررسی پاسخ‌ها": ListCheckIcon,
  ابزارها: WidgetIcon,
  دانش‌آموزان: UsersGroupRoundedIcon,
  "انتخاب روز": CalendarIcon,
  "فیلتر و مرتب‌سازی": Tuning2Icon,
  "انتشار برنامه": CheckCircleIcon,
  "عملیات بیشتر": MenuDotsIcon,
  "گزینه‌های برنامه": MenuDotsIcon,
};

export const normalizeSearch = (text: string) =>
  text
    .toLowerCase()
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/[\s‌]/g, "");

export function DrawerSearch({
  label,
  placeholder,
  query,
  search,
}: {
  label: string;
  placeholder: string;
  query: string;
  search: (value: string) => void;
}) {
  const field = useRef<HTMLInputElement>(null);
  function update(value: string) {
    const body = field.current?.closest(".drawerContent,.sheetBody");
    if (body) body.scrollTop = 0;
    search(value);
  }
  return (
    <div className="toolSearch">
      <MagnifierIcon aria-hidden="true" />
      <input
        ref={field}
        type="search"
        autoComplete="off"
        aria-label={label}
        placeholder={placeholder}
        value={query}
        onChange={(e) => update(e.target.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Escape" && query) {
            e.preventDefault();
            e.stopPropagation();
            update("");
          } else if (e.key === "Enter" || e.key === "ArrowDown") {
            e.preventDefault();
            const first = e.currentTarget
              .closest("dialog")
              ?.querySelector<HTMLButtonElement>("button[data-tool]:enabled");
            if (e.key === "Enter") first?.click();
            else
              (
                first ??
                e.currentTarget
                  .closest("dialog")
                  ?.querySelector<HTMLInputElement>(
                    "input:is([type=checkbox],[type=radio]):enabled",
                  )
              )?.focus();
          }
        }}
      />
      {query && (
        <button
          type="button"
          className="clearSearch"
          aria-label="پاک کردن جست‌وجو"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            update("");
            field.current?.focus();
          }}
        >
          <CloseIcon aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
export function SearchEmpty({
  children,
  reset,
}: {
  children: ReactNode;
  reset: () => void;
}) {
  return (
    <div className="searchEmpty" role="status">
      <MagnifierIcon aria-hidden="true" />
      <p>{children}</p>
      <button onClick={reset}>پاک کردن فیلتر</button>
    </div>
  );
}

export function ToolIndex({
  parts,
  query,
  search,
  choose,
  blocked,
  mobile=false,
}: {
  mobile?:boolean;
  parts: boolean;
  query: string;
  search: (value: string) => void;
  choose: (id: string) => void;
  blocked: boolean;
}) {
  const term = normalizeSearch(query);
  const [scope,setScope]=useState(0);
  const mobileGroups = [
    {heading:"ساخت و ویرایش",rows:[2,5,0,3,4,6,1].map(i=>groups[0].rows[i])},
    {heading:"بازبینی",rows:groups[2].rows},
    groups[1],
    {heading:"تنظیمات برنامه",rows:[...groups[3].rows,["نمای دانش‌آموز","پیش‌نمایش خروجی",EyeIcon],["گزینه‌های برنامه","پیش‌نمایش، تمرکز و تنظیمات",MaximizeIcon]] as const},
  ];
  const matches = (mobile?mobileGroups:groups).map(({ heading, rows },i) => ({
    show:!mobile||!!term||scope===i,
    heading,
    rows: rows.filter(
      ([title, desc, , kind]) =>
        (kind === "parts"
          ? parts || !!term
          : kind === "empty"
            ? !parts
            : true) && normalizeSearch(heading + title + desc).includes(term),
    ),
  }));
  return (
    <>
      <DrawerSearch
        label="جست‌وجوی ابزارها"
        placeholder="جست‌وجوی ابزارها…"
        query={query}
        search={search}
      />
      {mobile&&!term&&<div className="p3ToolScope" role="group" aria-label="گروه ابزارها">{mobileGroups.map((g,i)=><button type="button" key={g.heading} aria-pressed={i===scope} onClick={()=>setScope(i)}>{g.heading}</button>)}</div>}
      {matches.map(
        ({ heading, rows,show }) =>
          show&&rows.length > 0 && (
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
        <SearchEmpty reset={() => search("")}>
          ابزاری با این نام پیدا نشد.
        </SearchEmpty>
      )}
    </>
  );
}
