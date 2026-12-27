import type { Activity, RecordData } from "./types";

export type Room = "all" | "exam" | "meeting" | "private";
export type MessageFilter = "" | "media" | "pinned";

// Allow only shared event types in the common timeline. In particular,
// an analysis draft is never a sent message, even in a coach's search.
function visible(kind: string, room: Room, coach: boolean) {
  switch (kind) {
    case "message":
      return room === "all";
    case "meeting":
      return room === "meeting" || room === "all";
    case "exam":
    case "analysis":
      return room === "exam" || room === "all";
    case "private":
      return coach && room === "private";
    default:
      return false;
  }
}

export function conversationFeed(
  data: Pick<RecordData, "events" | "reports">,
  student: string,
  room: Room,
  coach: boolean,
  filter: MessageFilter = "",
) {
  const events = data.events.filter(e => visible(e.kind, room, coach) &&
    (!filter || (e.kind === "message" && !!e[filter])));
  // Shared study notes are read-only context. Their composite IDs must
  // never go to the server as seen, pinned or replied-to event IDs.
  if (room === "all" && !filter) {
    for (const r of data.reports) {
      if (!r.note?.trim() || !r.at) continue;
      events.push({
        _id: "report:" + r.version + ":" + r.key,
        author: student,
        kind: "report",
        at: r.at,
        body: [r.subject, r.topic, r.note].filter(Boolean).join(" · "),
      });
    }
  }
  return events.sort((a,b) => Date.parse(a.at) - Date.parse(b.at));
}
