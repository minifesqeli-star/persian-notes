import { inform } from "./Prompt";
import { useState } from "react";
import { Order, tiers, date, paymentReferences } from "./adminData";
import { fa } from "./ui";
export function Invoice({ order: o }: { order: Order }) {
  const [pending, set] = useState(false);
  async function save() {
    set(true);
    try {
      const { PDFDocument } = await import("pdf-lib");
      await document.fonts.ready;
      const page = document.createElement("canvas");
      page.width = 1240;
      page.height = 1754;
      const g = page.getContext("2d")!;
      g.scale(2, 2);
      const rect = (y: number, h: number, bg: string) => {
        g.fillStyle = bg;
        g.beginPath();
        g.roundRect(35, y, 550, h, 16);
        g.fill();
      };
      const text = (
        v: string,
        x: number,
        y: number,
        size = 16,
        color = "#33203f",
        left = false,
      ) => {
        g.fillStyle = color;
        g.textAlign = left ? "left" : "right";
        g.direction = "rtl";
        g.font = "bold " + size + "px Vazir, Tahoma";
        g.fillText(v, x, y, 480);
      };
      g.fillStyle = "#faf9fc";
      g.fillRect(0, 0, 620, 877);
      rect(35, 145, "#33203f");
      text("سمپا مشاوره", 555, 86, 26, "#dcfa69");
      text("صورتحساب خدمات مشاوره", 555, 143, 22, "white");
      text(date(o.at), 65, 143, 15, "white", true);
      rect(200, 340, "white");
      const rows = [
        ["شناسهٔ رسید", o._id],
        ["طرح", (o.kind==="upgrade"?"ارتقا به ":"")+tiers[o.tier]],
        ["وضعیت", o.upgradeState==="review"?"پرداخت در انتظار بررسی":o.amount ? "پرداخت‌شده" : "هدیهٔ مجموعه"],
        ["اعتبار تا", o.until ? date(o.until) : "—"],
        ["کد تخفیف", o.coupon || "—"],
        ...paymentReferences(o),
      ];
      rows.forEach(([label, value], i) => {
        const y = 245 + i * Math.floor(258 / (rows.length - 1));
        text(label, 555, y, 15, "#70647a");
        text(value, 65, y, 15, "#33203f", true);
      });
      rect(560, 76, "#ede3f7");
      text("مبلغ پرداختی", 555, 606);
      text(fa(o.amount) + " تومان", 65, 606, 20, "#733391", true);
      text(
        "این رسید برای پیگیری خرید است و صورتحساب رسمی مالیاتی نیست.",
        555,
        715,
        14,
        "#70647a",
      );
      text("sampastudy.ir", 65, 795, 16, "#733391", true);
      const pdf = await PDFDocument.create();
      pdf.setTitle("سمپا مشاوره • " + o._id);
      const img = await pdf.embedPng(page.toDataURL());
      pdf.addPage([620, 877]).drawImage(img, { width: 620, height: 877 });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([new Uint8Array(await pdf.save())], {
          type: "application/pdf",
        }),
      );
      a.download = "Sampa-" + o._id + ".pdf";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    } catch {
      await inform("ساخت رسید ممکن نشد. دوباره تلاش کن.");
    } finally {
      set(false);
    }
  }
  return (
    <button disabled={pending} onClick={save}>
      {pending ? "در حال ساخت…" : "صورتحساب PDF"}
    </button>
  );
}
