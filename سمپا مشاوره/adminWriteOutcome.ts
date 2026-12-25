/** A confirmed write must not be repeated just because reading its new state failed. */
export async function finishAdminWrite(
  write: () => Promise<unknown>,
  close: () => void,
  refresh: () => Promise<boolean>,
): Promise<"confirmed" | "stale"> {
  try {
    await write();
  } catch (e) {
    const detail = e instanceof Error ? e.message : "نتیجهٔ ثبت نامشخص است.";
    throw Error(detail + " پیش از تکرار عملیات، وضعیت ثبت را بررسی کنید.");
  }
  close();
  try {
    return await refresh() ? "confirmed" : "stale";
  } catch {
    return "stale";
  }
}
