import { coachServiceLabels, type CoachServiceState } from "./coachServiceState";

/** Display-only reference derived from an opaque record ID, not a credential.
 * Backend operations always use their original, scoped record identifier. */
export function studentDisplayReference(id: string) {
  let a = 2166136261;
  let b = 2246822519;
  for (let i=0;i<id.length;i++) {
    a = Math.imul(a ^ id.charCodeAt(i), 16777619);
    b = Math.imul(b ^ id.charCodeAt(i), 3266489917);
  }
  return ((a>>>0).toString(36).padStart(7,"0") + (b>>>0).toString(36).padStart(7,"0")).slice(2,7)
    + "-" + (b>>>0).toString(36).padStart(7,"0").slice(-3);
}
export function studentDisplay(s: {student:string;name:string;grade?:string;serviceState?:CoachServiceState}) {
  const reference=studentDisplayReference(s.student);
  const grade=s.grade?.trim() || "پایه/رشته ثبت نشده";
  const state=s.serviceState ? coachServiceLabels[s.serviceState] : "وضعیت دوره نامشخص";
  return { reference, grade, state, detail: grade+" · "+reference+" · "+state, label:s.name+" · "+grade+" · "+reference+" · "+state };
}
