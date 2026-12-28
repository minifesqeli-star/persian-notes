export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;
const supported = new Set(["image/png", "image/jpeg", "application/pdf"]);
/** Browser-side feedback only; server remains responsible for validating bytes. */
export function attachmentDraftError(file: { size: number; type: string }): string | undefined {
  if (!Number.isSafeInteger(file.size) || file.size <= 0) return "فایل خالی یا نامعتبر است.";
  if (file.size > MAX_ATTACHMENT_BYTES) return "حجم فایل بیشتر از ۵ مگابایت است.";
  if (!supported.has(file.type)) return "فقط تصویر PNG یا JPEG و سند PDF قابل ارسال است.";
}
