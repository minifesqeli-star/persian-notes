import type { RecordData } from "./src/types";

/** Display only observed service records; a calendar entry is not proof of a completed call. */
export function serviceDeliveryEvidence(
  data: Pick<RecordData, "current" | "planStatus" | "events">,
  coach: string,
  now = Date.now(),
) {
  const valid = (date: string | undefined) => typeof date === "string" && Number.isFinite(Date.parse(date));
  const owned = data.events.filter(e => coach && e.author === coach);
  const meetings = owned.filter(e => e.kind === "meeting" && valid(e.date))
    .sort((a,b) => Date.parse(a.date!)-Date.parse(b.date!));
  const upcoming = meetings.find(e => Date.parse(e.date!) >= now);
  const past = meetings.filter(e=>Date.parse(e.date!) < now).at(-1);
  const analysis = owned.filter(e=>e.kind === "analysis" && valid(e.at) && Date.parse(e.at)<=now)
    .sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))[0];
  const publishedAt = valid(data.current?.at) && Date.parse(data.current!.at)<=now ? data.current!.at : null;
  return {
    publishedAt,
    planStatus: data.planStatus ?? (publishedAt ? "published" : "waiting"),
    upcomingMeetingAt: upcoming?.date ?? null,
    previousScheduledMeetingAt: past?.date ?? null,
    latestAnalysisAt: analysis?.at ?? null,
  };
}
