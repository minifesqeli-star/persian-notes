import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Tx, Row, hash, check } from "./store";
import { seal } from "./evidence";

const fa = (s: unknown) => String(s).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[+d]);
const amount = (n: string) => BigInt(n).toLocaleString("fa-IR");
const units = (n: string) =>
  fa(
    BigInt(n) / 1000000n + "." + String(BigInt(n) % 1000000n).padStart(6, "0"),
  );
const day = (date: Date | string) =>
  new Date(date).toLocaleDateString("fa-IR", { timeZone: "Asia/Tehran" });
let ready = false;
export async function makePdf(
  title: string,
  lines: string[],
  docId: string,
  official = false,
) {
  const { createCanvas, GlobalFonts, loadImage } =
    await import("@napi-rs/canvas");
  const { PDFDocument } = await import("pdf-lib");
  const root = fileURLToPath(new URL("../finance-assets", import.meta.url));
  const assets = existsSync(root) ? root : resolve("native_app/assets");
  if (!ready) {
    check(
      GlobalFonts.registerFromPath(resolve(assets, "Sahel.ttf"), "SamBody") &&
        GlobalFonts.registerFromPath(
          resolve(assets, "Hasti-Heavy.ttf"),
          "SamTitle",
        ),
      "فونت سند پیدا نشد.",
    );
    ready = true;
  }
  const logo = await loadImage(readFileSync(resolve(assets, "brand.svg")));
  const stamp =
    official && process.env.FINANCE_STAMP_PATH
      ? await loadImage(readFileSync(process.env.FINANCE_STAMP_PATH))
      : null;
  const pdf = await PDFDocument.create();
  pdf.setTitle(title);
  pdf.setAuthor("SamPa");
  const canvas = createCanvas(1240, 1754),
    g = canvas.getContext("2d");
  g.direction = "rtl";
  g.textAlign = "right";
  let y = 0,
    num = 0;
  function page() {
    num++;
    g.fillStyle = "white";
    g.fillRect(0, 0, 1240, 1754);
    g.fillStyle = "#f1eafb";
    g.fillRect(56, 52, 1128, 180);
    g.drawImage(logo, 90, 90, 175, 100);
    g.fillStyle = "#552574";
    g.font = "54px SamTitle";
    g.fillText(title, 1130, 140, 820);
    g.font = "26px SamBody";
    g.fillText(
      "سمپا مشاوره   •   " + fa(docId) + "   •   صفحه " + fa(num),
      1130,
      195,
      830,
    );
    y = 300;
  }
  async function finish() {
    const img = await pdf.embedJpg(canvas.toBuffer("image/jpeg", 91));
    pdf
      .addPage([595, 842])
      .drawImage(img, { x: 0, y: 0, width: 595, height: 842 });
  }
  page();
  for (const line of lines) {
    let part = "";
    g.font = "31px SamBody";
    const flush = async () => {
      if (y > 1590) {
        await finish();
        page();
        g.font = "31px SamBody";
      }
      g.fillStyle = "#302039";
      g.fillText(part, 1120, y, 1010);
      y += 54;
      part = "";
    };
    for (const word of line.split(" ")) {
      if (part && g.measureText(part + word).width > 1005) await flush();
      part += word + " ";
    }
    await flush();
    g.fillStyle = "#eee8f3";
    g.fillRect(106, y - 32, 1010, 2);
    y += 12;
  }
  if (official) {
    if (y > 1370) {
      await finish();
      page();
    }
    g.fillStyle = "#552574";
    g.font = "34px SamBody";
    g.fillText("تأیید مدیریت و مهر مجموعه", 1120, y + 44);
    g.fillText("تأیید مشاور", 430, y + 44);
    if (stamp) g.drawImage(stamp, 834, y + 56, 194, 194);
  }
  await finish();
  return Buffer.from(await pdf.save());
}
export async function issue(t: Tx, p: Row, s: Row, stage: "approved" | "paid") {
  const id = hash([s._id, stage]).slice(0, 24),
    value = BigInt(s.value.numerator) * 10n,
    denom = BigInt(s.value.denominator);
  const lines = [
    "شناسه سند   " + id,
    "دوره " +
      fa(p.title) +
      "   •   " +
      day(p.start) +
      " تا " +
      day(new Date(+p.end - 1)),
    "مشاور   " + s.lines[0].identity,
    "مهلت قراردادی تسویه   " + day(p.due),
    ...s.lines.map(
      (l: Row) =>
        day(l.date) +
        "    " +
        l.title +
        "   •   قرارداد " +
        l.contract +
        "   •   " +
        units(l.units) +
        " SCM",
    ),
    "مجموع واحدهای تأییدشده   " + units(s.units) + " SCM",
    "ارزش هر واحد به ریال   " +
      fa(
        value / denom +
          "." +
          String(((value * 10000n) / denom) % 10000n).padStart(4, "0"),
      ) +
      "   (نمایش تا چهار رقم اعشار)",
    "ناخالص   " + amount(s.gross) + " تومان",
    ...s.deductions.map(
      (d: Row) => d.title + "   " + amount(d.amount) + " تومان",
    ),
    "جمع کسورات   " + amount(s.deduction) + " تومان",
    "خالص قابل پرداخت   " + amount(s.due) + " تومان",
    stage === "paid"
      ? "پرداخت بانکی   " + day(s.paidAt) + "   •   پیگیری " + s.receipt
      : s.due === "0"
        ? "مانده پرداخت صفر"
        : "تأیید شده، در انتظار پرداخت",
    "تاریخ صدور   " + day(t.at) + "   •   ساختار مالی ۳۰ / ۵ / ۶۵",
  ];
  const pdf = await makePdf("صورت‌حساب حق‌الزحمه", lines, id, true);
  await t.add("documents", id, {
    period: p._id,
    member: s.member,
    statement: s._id,
    stage,
    digest: hash(pdf.toString("base64")),
    data: seal(id, pdf),
    stamped: !!process.env.FINANCE_STAMP_PATH,
  });
}
