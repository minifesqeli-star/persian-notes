import qr from "qrcode-generator";
import { PDFDocument } from "pdf-lib";
import { Plan, sessions, times, when } from "../plan";
export async function dailyPdf(p: Plan, mode: number, url: string) {
  const pdf = await PDFDocument.create(),
    mobile = mode === 1,
    mono = mode === 2,
    width = mobile ? 540 : 840,
    height = mobile ? 960 : 1188;
  const ink = mono ? "#111" : "#33203f",
    accent = mono ? "#111" : "#77329e";
  const canvas = document.createElement("canvas");
  canvas.width = width * 2;
  canvas.height = height * 2;
  const g = canvas.getContext("2d")!;
  g.scale(2, 2);
  const code = qr(0, "M");
  code.addData(url);
  code.make();
  const count = code.getModuleCount();
  const mascot = new Image();
  mascot.src = "/mentor.webp";
  await Promise.all([document.fonts.ready, mascot.decode().catch(() => null)]);
  const tasks = sessions(p);
  let y = 0,
    d = 0;
  function text(
    s: string,
    size = 20,
    color = ink,
    bold = false,
    x = width - 36,
  ) {
    g.direction = "rtl";
    g.textAlign = "right";
    g.fillStyle = color;
    g.font = (bold ? "700 " : "") + size + "px Vazir";
    g.fillText(s, x, y, x - 30);
  }
  function begin() {
    g.fillStyle = "#fff";
    g.fillRect(0, 0, width, height);
    y = 50;
    text("سمپا مشاوره   /   " + when(p.startDate, d).caption, 26, accent, true);
    y = 88;
    text(
      [p.meta.student, p.meta.counselor].filter(Boolean).join("  ·  "),
      19,
      ink,
      false,
      width - 105,
    );
    if (!mono && mascot.naturalWidth) g.drawImage(mascot, 22, 12, 76, 76);
    y = 146;
  }
  async function finish() {
    y = height - 67;
    text("مشاهدهٔ برنامه پس از ورود", 17, accent, true);
    y += 29;
    text("my.sampanote.ir", 16);
    g.fillStyle = "#111";
    for (let i = 0; i < count; i++)
      for (let j = 0; j < count; j++)
        if (code.isDark(i, j))
          g.fillRect(32 + 2 * j, height - 94 + i * 2, 2, 2);
    const image = await pdf.embedPng(canvas.toDataURL());
    pdf
      .addPage([width, height])
      .drawImage(image, { x: 0, y: 0, width, height });
  }
  async function line(s: string, bold = false) {
    const size = mobile ? 21 : 20;
    g.font = (bold ? "700 " : "") + size + "px Vazir";
    let row = "";
    for (const char of s + "\n") {
      if (char === "\n" || g.measureText(row + char).width > width - 80) {
        if (y > height - 126) {
          await finish();
          begin();
        }
        text(row, size, bold ? accent : ink, bold);
        y += 36;
        row = "";
      }
      if (char !== "\n") row += char;
    }
  }
  for (d = 0; d < 7 * p.weeksCount; d++) {
    const list = tasks.filter((t) => t.day === d);
    if (!list.length) continue;
    begin();
    for (const t of list) {
      if (y > height - 200) {
        await finish();
        begin();
      }
      await line(
        "□  " +
          "\u2066" +
          times(p, d)[t.part].range +
          "\u2069" +
          "   " +
          t.subject +
          "   " +
          (p.categories.find((c) => c.id === t.categoryId)?.label || ""),
        true,
      );
      await line(
        [
          t.chapter,
          t.topic,
          t.source,
          t.pages && "صفحه " + t.pages,
          t.testsRange && "تست " + t.testsRange,
          !t.testsRange && t.testCount && t.testCount + " تست",
          t.instruction,
          t.exercise,
        ]
          .filter(Boolean)
          .join(" · "),
      );
      g.fillStyle = mono ? "#999" : "#e9e4ed";
      g.fillRect(36, y - 12, width - 72, 1);
      y += 26;
    }
    if (p.meta.notes) await line(p.meta.notes);
    await finish();
  }
  if (!pdf.getPageCount()) throw Error("برنامه خالی است");
  return new Blob([new Uint8Array(await pdf.save())], {
    type: "application/pdf",
  });
}
