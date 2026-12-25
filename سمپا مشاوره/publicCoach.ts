export type PublicCoach = {
  uid: string;
  name: string;
  bio: string;
};

// The coach's displayed name is public, but login identifiers are not.
// Keep this projection shared by the API and the page so an older server
// response cannot accidentally render an email address as a coach's name.
export function readPublicCoaches(raw: unknown): PublicCoach[] {
  if (!Array.isArray(raw)) throw new Error("Invalid coaches response");
  const result: PublicCoach[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const { uid, name, bio } = item as Record<string, unknown>;
    if (
      typeof uid !== "string" ||
      !/^[0-9a-f]{24}$/.test(uid) ||
      seen.has(uid) ||
      typeof name !== "string" ||
      !name.trim() ||
      name.includes("@")
    ) continue;
    seen.add(uid);
    result.push({ uid, name: name.trim(), bio: typeof bio === "string" ? bio : "" });
  }
  return result;
}
