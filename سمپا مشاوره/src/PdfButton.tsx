import { useState } from "react";
import { DownloadIcon } from "@solar-icons/react/bold-duotone";
import { Plan, dayString } from "../plan";
export function PdfButton({ plan }: { plan: Plan }) {
  const [page, set] = useState(0),
    [error, fail] = useState("");
  async function download() {
    set(1);
    fail("");
    try {
      const { planPdf } = await import("./planPdf");
      const file = await planPdf(plan, set);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(file);
      a.download =
        "سمپا-" +
        (plan.meta.student || "برنامه").replace(/[/\\:*?"<>|]/g, "-") +
        "-" +
        dayString(plan.startDate).replaceAll("/", "-") +
        ".pdf";
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    } catch (e) {
      fail(e instanceof Error ? e.message : "دانلود PDF انجام نشد.");
    } finally {
      set(0);
    }
  }
  return (
    <>
      <button disabled={!!page} onClick={download}>
        <DownloadIcon />
        {page ? "ساخت صفحهٔ " + page.toLocaleString("fa-IR") : "دانلود PDF"}
      </button>
      {error && <small role="alert">{error}</small>}
    </>
  );
}
