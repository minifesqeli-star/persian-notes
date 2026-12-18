import { PDFDocument, PageSizes } from "pdf-lib";
import { Plan, dayString, when, sessions, times, conflicts } from "../plan";
const W = 1400,
  H = 990,
  ink = "#32203f",
  purple = "#8042a1",
  gray = "#62566f",
  lime = "#dbf875",
  paper = "#ffffff";
const fa = (s: string | number) =>
  String(s).replace(/[0-9]/g, (v) => "۰۱۲۳۴۵۶۷۸۹"[+v]);
const colors = [
  ["#efe7fa", "#7940a0"],
  ["#e3f5ef", "#197958"],
  ["#e7f1ff", "#2267af"],
  ["#fff2d9", "#905113"],
  ["#fbe7f0", "#a73969"],
  ["#e8f5fb", "#146984"],
];
const period = (min: number) =>
  min >= 60
    ? Math.floor(min / 60) +
      " ساعت" +
      (min % 60 ? " و " + (min % 60) + " دقیقه" : "")
    : min + " دقیقه";
export function gridPages(p: Plan) {
  const slices = Math.ceil(p.parts.length / 7),
    size = Math.ceil(p.parts.length / slices);
  return Array.from({ length: p.weeksCount * slices }, (_, i) => ({
    week: Math.floor(i / slices),
    from: (i % slices) * size,
    to: Math.min(p.parts.length, ((i % slices) + 1) * size),
  }));
}
export async function planPdf(p: Plan, onProgress: (i: number) => void) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(p.meta.title + " | سمپا مشاوره");
  pdf.setCreator("Sampa Consulting");
  const mascot = new Image();
  mascot.src = "/mentor.webp";
  await Promise.all([
    document.fonts.load("700 18px Vazir"),
    document.fonts.load("400 18px Vazir"),
    mascot.decode().catch(() => null),
  ]);
  const canvas = document.createElement("canvas");
  canvas.width = W * 2;
  canvas.height = H * 2;
  const g = canvas.getContext("2d", { alpha: false })!;
  g.scale(2, 2);
  const slots = times(p),
    all = sessions(p),
    subjects = [...new Set(all.map((t) => t.subject))];
  let page = 0;
  const extra: string[] = [];
  const font = (size: number, bold = false) => {
    g.font = (bold ? "700 " : "400 ") + size + "px Vazir, sans-serif";
  };
  function box(
    x: number,
    y: number,
    w: number,
    h: number,
    bg: string,
    r = 10,
    stroke = "",
  ) {
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.fillStyle = bg;
    g.fill();
    if (stroke) {
      g.strokeStyle = stroke;
      g.lineWidth = 1.2;
      g.stroke();
    }
  }
  function label(
    value: string | number,
    x: number,
    y: number,
    size: number,
    color = ink,
    bold = false,
    align: CanvasTextAlign = "right",
    dir: CanvasDirection = "rtl",
  ) {
    font(size, bold);
    g.fillStyle = color;
    g.textAlign = align;
    g.direction = dir;
    g.textBaseline = "middle";
    g.fillText(fa(value), x, y);
  }
  function fit(value: string, width: number, size: number, bold = false) {
    font(size, bold);
    return g.measureText(fa(value)).width <= width;
  }
  function crop(value: string, width: number, size: number, bold = false) {
    if (fit(value, width, size, bold)) return value;
    const chars = Array.from(value);
    while (chars.length && !fit(chars.join("") + "…", width, size, bold))
      chars.pop();
    return chars.join("") + "…";
  }
  function lines(value: string, width: number, size: number) {
    const result: string[] = [];
    for (const para of value.split("\n")) {
      let line = "";
      for (const token of para.split(/\s+/)) {
        const joined = line ? line + " " + token : token;
        if (fit(joined, width, size)) {
          line = joined;
          continue;
        }
        if (line) result.push(line);
        line = "";
        for (const c of token) {
          if (!fit(line + c, width, size)) {
            result.push(line);
            line = "";
          }
          line += c;
        }
      }
      result.push(line);
    }
    return result;
  }
  const title = p.meta.title || "برنامهٔ مطالعاتی";
  const info = [
    p.meta.student,
    p.meta.grade,
    p.meta.counselor ? "مشاور " + p.meta.counselor : "",
  ]
    .filter(Boolean)
    .join("     •     ");
  if (!fit(title, 660, 30, true) || !fit(info, 660, 18))
    extra.push(title, info);
  function header(section: string, subtitle: string) {
    page++;
    onProgress(page);
    box(0, 0, W, H, paper, 0);
    box(35, 30, 1330, 124, ink, 24);
    box(1343, 62, 5, 60, lime, 2);
    label(crop(title, 660, 30, true), 1320, 74, 30, paper, true);
    label(crop(info, 660, 18), 1320, 119, 18, "#eadff5");
    if (mascot.naturalWidth) g.drawImage(mascot, 49, 33, 125, 125);
    label("سمپا مشاوره", 324, 82, 24, lime, true);
    label("my.sampanote.ir", 324, 116, 16, "#efe6fa", false, "right", "ltr");
    box(357, 55, 1, 74, "#6c5379", 0);
    label(section, 615, 78, 22, lime, true);
    label(subtitle, 615, 117, 17, paper);
  }
  async function finish() {
    box(36, 931, 1328, 1, "#e1dae8", 0);
    label(
      "سمپا مشاوره     /     برنامه‌ریزی و پیگیری مطالعه",
      1360,
      956,
      15,
      gray,
    );
    label("صفحهٔ " + page, 45, 956, 16, purple, true, "left");
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (b) =>
          b ? resolve(b) : reject(new Error("ساخت تصویر صفحه ناموفق بود.")),
        "image/jpeg",
        0.955,
      ),
    );
    const img = await pdf.embedJpg(await blob.arrayBuffer());
    const [h, w] = PageSizes.A4;
    pdf.addPage([w, h]).drawImage(img, { x: 0, y: 0, width: w, height: h });
  }
  const notes = lines(p.meta.notes, 1090, 17);
  if (notes.length > 1) extra.push("توصیه‌های مشاور", p.meta.notes);
  for (const { week, from, to } of gridPages(p)) {
    const base = week * 7,
      tasks = all.filter(
        (t) => t.day >= base && t.day < base + 7 && t.categoryId !== "rest",
      );
    const long = extra.length;
    const start = when(p.startDate, base),
      end = when(p.startDate, base + 6);
    header(
      "هفتهٔ " +
        (week ? "دوم" : "اول") +
        "   •   پارت " +
        (from + 1) +
        (to > from + 1 ? " تا " + to : ""),
      dayString(start) + "   تا   " + dayString(end),
    );
    label("هدف این هفته", 1355, 188, 19, ink, true);
    label(
      tasks.length +
        " پارت مطالعه    /    " +
        period(tasks.reduce((a, t) => a + t.duration, 0)) +
        "    /    " +
        tasks.reduce((a, t) => a + t.tests, 0) +
        " تست",
      1185,
      188,
      18,
      purple,
      true,
    );
    box(245, 179, 17, 17, paper, 5, "#968aa4");
    label("پس از انجام، تیک بزن.", 225, 188, 16, gray);
    const gap = 6,
      width = 1193 / (to - from),
      row = 81;
    box(1235, 215, 130, 62, "#ede5f5", 12);
    label("روز و تاریخ", 1300, 245, 18, purple, true, "center");
    for (let j = from; j < to; j++) {
      const x = 1235 - (j - from + 1) * width;
      box(x, 215, width - gap, 62, "#f1edf6", 12);
      label(
        "پارت " + (j + 1),
        x + (width - gap) / 2,
        233,
        17,
        ink,
        true,
        "center",
      );
      label(
        slots[j].range,
        x + (width - gap) / 2,
        260,
        16,
        gray,
        false,
        "center",
        "ltr",
      );
    }
    for (let i = 0; i < 7; i++) {
      const y = 284 + i * row,
        d = base + i,
        day = when(p.startDate, d),
        holiday = p.blocked.includes(d);
      box(1235, y, 130, row - gap, holiday ? "#f4f3f5" : "#f6f2fa", 12);
      label(day.caption.split(" ")[0], 1300, y + 23, 18, ink, true, "center");
      label(
        day.month + "/" + day.day,
        1300,
        y + 52,
        17,
        gray,
        false,
        "center",
        "ltr",
      );
      if (holiday) {
        box(42, y, 1187, row - gap, "#f9f8fa");
        label("روز تعطیل", 630, y + 36, 17, gray, true, "center");
        continue;
      }
      for (let j = from; j < to; j++) {
        const x = 1235 - (j - from + 1) * width,
          w = width - gap,
          right = x + w - 12,
          c = p.cells[d + "_" + j];
        if (!c || !(c.subject || c.topic || c.categoryId)) {
          box(x, y, w, row - gap, i % 2 ? "#faf9fb" : "#fcfbfd", 11, "#ebe7ef");
          if (conflicts(p, d, j))
            label("کلاس", x + w / 2, y + 36, 16, gray, false, "center");
          continue;
        }
        const [bg, fg] =
          colors[subjects.indexOf(c.subject) % colors.length] || colors[0];
        const activity =
          p.categories.find((a) => a.id === c.categoryId)?.label || "";
        const subject = c.subject || activity || "مطالعه";
        const meta = [
          times(p, d)[j].range !== slots[j].range ? times(p, d)[j].range : "",
          c.source,
          c.pages,
          c.testsRange,
          c.instruction,
          c.exercise,
          c.subject ? activity : "",
          c.testCount
            ? c.testCount + (/تست/.test(c.testCount) ? "" : " تست")
            : "",
        ]
          .filter(Boolean)
          .join(" • ");
        box(x, y, w, row - gap, bg, 11);
        box(x + 10, y + 10, 15, 15, paper, 4, fg);
        const head = crop(subject, w - 46, 17, true),
          middle = crop(c.topic, w - 24, 16),
          bottom = crop(meta, w - 24, 14);
        const full =
          head !== subject ||
          middle !== c.topic ||
          bottom !== meta ||
          /[\r\n]/.test(subject + c.topic + meta);
        if (full)
          extra.push(
            day.caption +
              "، پارت " +
              (j + 1) +
              "   /   " +
              [subject, c.topic, meta].filter(Boolean).join(" • "),
          );
        label(head, right, y + 17, 17, fg, true);
        label(middle, right, y + 40, 16);
        label(bottom, right, y + 62, 14, gray);
      }
    }
    box(35, 858, 1330, 58, "#f5f0fa", 13);
    label("یادداشت مشاور", 1340, 886, 17, purple, true);
    const footer =
      notes.length > 1
        ? "متن کامل توصیه‌ها را در پیوست بخوان."
        : notes[0] || "";
    label(crop(footer, extra.length > long ? 785 : 1090, 17), 1170, 886, 17);
    if (extra.length > long) {
      if (!fit(footer, 785, 17)) extra.push(footer);
      label("ادامهٔ جزئیات در پیوست", 59, 886, 16, purple, true, "left");
    }
    await finish();
  }
  const busy =
    p.busy?.filter(
      (b) => b.day < 7 * p.weeksCount && !p.blocked.includes(b.day),
    ) || [];
  if (busy.length)
    extra.push(
      "زمان کلاس‌ها",
      ...busy.map(
        (b) =>
          when(p.startDate, b.day).caption +
          "   •   " +
          b.start +
          " تا " +
          b.end,
      ),
    );
  if (extra.length) {
    let y = 990;
    for (const entry of extra) {
      for (const line of lines(entry, 1230, 20)) {
        if (y > 890) {
          if (y !== 990) await finish();
          header("پیوست برنامه", "توضیحات و زمان کلاس‌ها");
          y = 200;
        }
        label(line, 1335, y, 20);
        y += 34;
      }
      y += 13;
    }
    await finish();
  }
  canvas.width = 0;
  const bytes = await pdf.save();
  return new Blob([new Uint8Array(bytes)], { type: "application/pdf" });
}
