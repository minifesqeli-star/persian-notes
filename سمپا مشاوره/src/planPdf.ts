import { PDFDocument, PageSizes } from "pdf-lib";
import qr from "qrcode-generator";
import { Plan, tasksFor, when, times } from "../plan";
const fa = (s: string) => s.replace(/\d/g, (c) => "۰۱۲۳۴۵۶۷۸۹"[+c]);
export function printDays(p: Plan) {
  const list = tasksFor(p);
  return Array.from({ length: p.weeksCount * 7 }, (_, d) => {
    const day = when(p.startDate, d);
    const tasks = list.filter((t) => t.day === d);
    const entries = tasks.map((t) =>
      t.part < 0
        ? "□  " + t.topic
        : [
            "□  ⁦" + times(p, d)[t.part].range + "⁩",
            t.subject,
            t.grade,
            t.chapter,
            t.topic,
            p.categories.find((c) => c.id === t.categoryId)?.label,
            t.source,
            t.pages && "صفحه " + t.pages,
            t.testsRange
              ? "تست " + t.testsRange
              : t.testCount && t.testCount + " تست",
            t.priority,
            t.instruction,
            t.exercise,
          ]
            .filter(Boolean)
            .join("  ·  "),
    );
    const busy = p.busy
      .filter((b) => b.day === d)
      .map((b) => (b.kind || "کلاس") + " ⁦" + b.start + " – " + b.end + "⁩");
    return {
      day,
      entries: p.blocked.includes(d) ? ["تعطیل"] : [...entries, ...busy],
      minutes: tasks.reduce(
        (a, t) => a + (t.categoryId === "rest" ? 0 : t.duration),
        0,
      ),
    };
  });
}
export async function planPdf(
  p: Plan,
  onProgress: (i: number) => void,
  mode = -1,
) {
  onProgress(1);
  const pdf = await PDFDocument.create();
  pdf.setTitle(p.meta.title + " | سمپا مشاوره");
  const days = printDays(p),
    mono = mode === 2,
    portrait = mode === 0 || mode === 1 || p.weeksCount === 1,
    cols = p.weeksCount === 2 && !portrait ? 2 : 1;
  const width = portrait ? 1684 : 2380,
    height = portrait ? 2380 : 1684;
  const canvas = document.createElement("canvas");
  canvas.width = width * 1.5;
  canvas.height = height * 1.5;
  const g = canvas.getContext("2d", { alpha: false })!;
  g.scale(1.5, 1.5);
  g.textAlign = "right";
  g.textBaseline = "middle";
  g.direction = "rtl";
  const mascot = new Image();
  mascot.src = "/mentor.webp";
  await Promise.all([
    document.fonts.load("700 24px Vazir"),
    document.fonts.load("400 24px Vazir"),
    mascot.decode().catch(() => null),
  ]);
  const ink = mono ? "#111" : "#32203f",
    purple = mono ? "#222" : "#77329e",
    pale = mono ? "#f5f5f5" : "#f5effa",
    white = "#fff";
  function box(x: number, y: number, w: number, h: number, bg: string, r = 0) {
    g.fillStyle = bg;
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.fill();
  }
  function font(size: number, bold = false) {
    g.font = (bold ? "700 " : "400 ") + size + "px Vazir,sans-serif";
  }
  function text(
    s: string,
    x: number,
    y: number,
    size: number,
    color = ink,
    bold = false,
    max = width - 96,
  ) {
    font(size, bold);
    g.fillStyle = color;
    g.fillText(fa(s), x, y, max);
  }
  const colW = (width - 96 - (cols - 1) * 32) / cols,
    dates = cols === 2 ? 156 : 195,
    available = colW - dates - 54;
  function wrap(s: string, w: number, size: number) {
    font(size);
    const lines: string[] = [];
    for (const paragraph of fa(s).split("\n")) {
      let row = "";
      for (const word of paragraph.split(/\s+/)) {
        if (row && g.measureText(row + " " + word).width > w) {
          lines.push(row);
          row = "";
        }
        if (g.measureText(word).width > w) {
          for (const ch of word) {
            if (g.measureText(row + ch).width > w) {
              lines.push(row);
              row = "";
            }
            row += ch;
          }
        } else row += (row ? " " : "") + word;
      }
      if (row) lines.push(row);
    }
    return lines;
  }
  function layout(size: number) {
    const line = Math.ceil(size * (size < 20 ? 1.32 : 1.5));
    const notes = wrap(p.meta.notes, width - 130, size);
    const space = height - 324 - (notes.length ? notes.length * line + 42 : 0);
    const columns = Array.from({ length: cols }, (_, i) =>
      days
        .slice((i * days.length) / cols, ((i + 1) * days.length) / cols)
        .map((d) => {
          const choices = [1, 2, 3, 4]
            .filter(
              (n) =>
                n === 1 ||
                (n <= d.entries.length && available / n >= size * 12),
            )
            .map((n) => {
              const w = (available - (n - 1) * 18) / n;
              const blocks = d.entries.map((e) => wrap(e, w, size));
              const chunks = Array.from({ length: n }, () => [] as string[]);
              let col = 0,
                remaining = blocks.reduce((a, b) => a + b.length, 0);
              for (const block of blocks) {
                if (
                  col < n - 1 &&
                  chunks[col].length &&
                  chunks[col].length + block.length >
                    Math.ceil(remaining / (n - col))
                ) {
                  remaining -= chunks[col].length;
                  col++;
                }
                chunks[col].push(...block);
              }
              return {
                chunks,
                w,
                rows: Math.max(...chunks.map((c) => c.length)),
              };
            });
          const { chunks, w, rows } = choices.sort(
            (a, b) => a.rows - b.rows,
          )[0];
          return {
            ...d,
            chunks,
            w,
            rows,
            h: Math.max(
              cols === 1 && p.weeksCount === 2 ? 95 : 125,
              rows * line + 18,
            ),
          };
        }),
    );
    const heights = columns.map((col) => col.reduce((a, r) => a + r.h, 0));
    return {
      size,
      columns,
      line,
      space,
      notes,
      heights,
      ok: heights.every((h) => h <= space),
    };
  }
  let sheet = layout(mode === 1 ? 38 : cols === 2 ? 27 : 33);
  while (!sheet.ok && sheet.size > 15) sheet = layout(sheet.size - 1);
  if (!sheet.ok)
    throw Error(
      "متن برای یک برگ A3 بیش از حد طولانی است. توضیحات را کوتاه کن یا هر هفته را جداگانه بگیر.",
    );
  const { columns, line, space, notes, heights, size } = sheet;
  box(0, 0, width, height, white);
  box(48, 38, width - 96, 164, mono ? pale : ink, 26);
  const fg = mono ? ink : white;
  text(p.meta.title, width - 86, 91, 43, fg, true, width - 645);
  text(
    [
      p.meta.student,
      p.meta.grade,
      p.meta.counselor && "مشاور " + p.meta.counselor,
    ]
      .filter(Boolean)
      .join("   ·   "),
    width - 86,
    151,
    27,
    fg,
    false,
    width - 645,
  );
  if (!mono && mascot.naturalWidth) g.drawImage(mascot, 68, 46, 148, 148);
  text("سمپا مشاوره", 480, 96, 39, mono ? ink : "#dcfa69", true);
  text(
    days[0].day.caption + " تا " + days.at(-1)!.day.caption,
    480,
    151,
    23,
    fg,
  );
  columns.forEach((col, i) => {
    const x = width - 48 - (i + 1) * colW - i * 32;
    let y = 226;
    const pad = (space - heights[i]) / col.length;
    col.forEach((r, j) => {
      const h = r.h + pad;
      box(x, y, colW, h - 6, j % 2 ? white : mono ? "#fafafa" : "#fbf8fd", 15);
      box(x + colW - dates, y, dates, h - 6, pale, 14);
      const mid = y + (h - 6) / 2,
        right = x + colW - 20;
      text(
        r.day.caption.split(" ")[0],
        right,
        mid - (r.minutes ? 30 : 17),
        26,
        purple,
        true,
        dates - 32,
      );
      text(
        "⁦" + r.day.month + "/" + r.day.day + "⁩",
        right,
        mid + (r.minutes ? 3 : 18),
        23,
      );
      if (r.minutes) text(r.minutes + " دقیقه", right, mid + 34, 19, purple);
      r.chunks.forEach((lines, column) => {
        const rightEdge = right - dates - column * (r.w + 18);
        if (column) box(rightEdge + 9, y + 8, 1, h - 22, "#ded5e4");
        lines.forEach((s, n) =>
          text(
            s,
            rightEdge,
            mid + (n - (r.rows - 1) / 2) * line,
            size,
            ink,
            false,
            r.w,
          ),
        );
      });
      if (!r.rows) box(x + 30, mid + 10, available, 1, "#e3dfe6");
      y += h;
    });
  });
  if (notes.length) {
    box(48, 226 + space, width - 96, notes.length * line + 24, pale, 14);
    notes.forEach((s, i) =>
      text(s, width - 68, 238 + space + line * (i + 0.5), size),
    );
  }
  const code = qr(0, "M");
  code.addData("https://my.sampanote.ir/?plan=1#/login");
  code.make();
  const n = code.getModuleCount();
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++)
      if (code.isDark(i, j)) box(55 + 2 * j, height - 83 + 2 * i, 2, 2, "#111");
  text("برنامهٔ آنلاین  ·  my.sampanote.ir", 495, height - 50, 22, purple, true);
  text("یادداشت", width - 58, height - 50, 22, purple, true);
  box(535, height - 39, width - 730, 2, "#ded5e4");
  const large = size < 23 || p.weeksCount === 2;
  const [w, h] = large ? PageSizes.A3 : PageSizes.A4;
  const page = pdf.addPage(portrait ? [w, h] : [h, w]);
  const img = await pdf.embedPng(canvas.toDataURL());
  page.drawImage(img, { ...page.getSize(), x: 0, y: 0 });
  canvas.width = 0;
  return new Blob([new Uint8Array(await pdf.save())], {
    type: "application/pdf",
  });
}
