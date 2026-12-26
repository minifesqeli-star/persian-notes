import { followUpLifecycleStatuses, lifecycleLabels, type LifecycleStatus } from "./studentLifecycle";

export type RosterFilters = {
  status: string;
  coach: string;
  grade: string;
  billing: string;
  registered: string;
};
export const emptyRosterFilters: RosterFilters = {status:"",coach:"",grade:"",billing:"",registered:""};

export function matchesRosterFilters(row: {
  status: LifecycleStatus; billing: string; coach?: string; grade?: string;
  registeredAt?: string; nearRenewal: boolean;
}, filters: RosterFilters, now: number) {
  if (filters.status && (filters.status === "نزدیک تمدید" ? !row.nearRenewal : filters.status === "همهٔ پیگیری‌ها" ? !followUpLifecycleStatuses.has(row.status) : lifecycleLabels[row.status] !== filters.status)) return false;
  if (filters.coach && (filters.coach === "unassigned" ? !!row.coach : row.coach !== filters.coach)) return false;
  if (filters.grade && (filters.grade === "unknown" ? !!row.grade : row.grade !== filters.grade)) return false;
  if (filters.billing && row.billing !== filters.billing) return false;
  if (filters.registered) {
    const at = Date.parse(row.registeredAt || "");
    if (filters.registered === "unknown") return !Number.isFinite(at);
    const days = Number(filters.registered);
    if (!Number.isFinite(at) || ![7,30].includes(days) || at > now || at < now-days*86400000) return false;
  }
  return true;
}
