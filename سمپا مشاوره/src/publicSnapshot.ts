// Read-only fallbacks live only in this response, never in browser storage.
type DirectoryEntry = {
  name: string;
  fields?: string;
  education?: string;
  uid?: string;
};

export function publicSnapshot(key: "offers"): unknown[];
export function publicSnapshot(key: "roster"): DirectoryEntry[];
export function publicSnapshot(key: "offers" | "roster") {
  if (typeof document === "undefined") return [];
  const text = document.getElementById("public-" + key)?.textContent;
  if (!text) return [];
  try {
    const rows = JSON.parse(text);
    if (!Array.isArray(rows)) return [];
    if (key === "offers") return rows; // Validated by finishPublicOffers.
    return rows.filter(
      (row) =>
        typeof row?.name === "string" &&
        (row.fields == null || typeof row.fields === "string") &&
        (row.education == null || typeof row.education === "string") &&
        (row.uid == null ||
          (typeof row.uid === "string" && /^[0-9a-f]{24}$/.test(row.uid))),
    );
  } catch {
    return [];
  }
}
