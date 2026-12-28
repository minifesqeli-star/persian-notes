/** A confirmed report write and a subsequent view refresh are distinct operations. */
export async function saveReportAndRefresh(
  write: () => Promise<unknown>,
  afterWrite: () => void,
  refresh: () => Promise<unknown>,
): Promise<"fresh" | "stale"> {
  await write();
  afterWrite();
  try {
    await refresh();
    return "fresh";
  } catch {
    return "stale";
  }
}
