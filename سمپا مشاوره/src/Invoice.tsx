import { inform } from "./Prompt";
import { useState } from "react";
import type { Order } from "./adminData";
export function Invoice({ order: o }: { order: Order }) {
  const [pending, set] = useState(false);
  async function save() {
    set(true);
    try {
      const [{receiptPdf},{savePdf}]=await Promise.all([import("./receiptPdf"),import("./pdfCanvas")]);
      savePdf(await receiptPdf(o),"رسید-سمپا-"+o._id+".pdf");
    } catch {
      await inform("ساخت رسید ممکن نشد. دوباره تلاش کن.");
    } finally {set(false);}
  }
  return <button disabled={pending} onClick={save}>{pending?"در حال ساخت…":"صورتحساب PDF"}</button>;
}
