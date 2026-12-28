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

export function reportId(report: Pick<RecordData["reports"][number], "version" | "key">) {
  return "report:" + report.version + ":" + report.key;
}

// Replies created from the shared timeline were saved as ordinary messages.
// Follow the chain independently of the order in which the API delivered it.
function examDiscussion(events: Activity[]) {
  const members = new Set<string>();
  const children = new Map<string, string[]>();
  for (const event of events) {
    if (event.kind === "analysis" || event.kind === "exam") members.add(event._id);
    if (event.kind === "message" && event.reply) {
      const replies = children.get(event.reply) ?? [];
      replies.push(event._id);
      children.set(event.reply, replies);
    }
  }
  for (const id of members) {
    for (const child of children.get(id) ?? []) members.add(child);
  }
  return members;
}

export function conversationFeed(
  data: Pick<RecordData, "events" | "reports">,
  student: string,
  room: Room,
  coach: boolean,
  filter: MessageFilter = "",
) {
  const discussion = room === "exam" ? examDiscussion(data.events) : null;
  const events = data.events.filter(e =>
    (discussion ? discussion.has(e._id) : visible(e.kind, room, coach)) &&
    (!filter || (e.kind === "message" && !!e[filter])));
  // Shared study notes are read-only context. Their composite IDs must
  // never go to the server as seen, pinned or replied-to event IDs.
  if (room === "all" && !filter) {
    for (const r of data.reports) {
      if (!r.note?.trim() || !r.at) continue;
      events.push({
        _id: reportId(r),
        author: student,
        kind: "report",
        at: r.at,
        body: [r.subject, r.topic, r.note].filter(Boolean).join(" · "),
      });
    }
  }
  return events.sort((a,b) => Date.parse(a.at) - Date.parse(b.at));
}
