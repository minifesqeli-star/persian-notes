import type {ReportLineageVersion,ReportOrigin} from "./reportAnalytics";
import type {StudentIntake} from "../studentIntake";
import { Plan } from "../plan";
import type { CoachServiceState } from "../coachServiceState";
import type { CoachProfileDraft, ApprovedCoachProfile } from "../coachPublicProfile";
export type Coach = {
  publicEligible?: boolean;
  publicProfileDraft?: CoachProfileDraft;
  publicProfile?: ApprovedCoachProfile;
  limited?: boolean;
  commission?: number | null;
  uid: string;
  bio: string;
  name: string;
  capacity: number;
  active: boolean;
  email: string;
};
export const ratings = [
  "شروع نکرده‌ام",
  "نیاز به تمرین",
  "متوسط",
  "خوب",
  "مسلط",
] as const;
export type SubjectReview = {
  subject: string;
  rating: (typeof ratings)[number] | "";
  strong: string;
  weak: string;
};
export type Student = {
  intake?: StudentIntake;
  studyCapacity?: Record<string,number|null>;
  avatarPath?:string;
  coachAvatarPath?:string;
  coachName?:string;
  serviceState?: CoachServiceState;
  dailyMinutes?: number;
  subjects?: SubjectReview[];
  books?: string;
  courses?: string;
  exams?: string;
  examResult?: string;
  closed?: boolean;
  ai?: boolean;
  school?: string;
  average?: string;
  weekly?: number;
  name: string;
  grade: string;
  goal: string;
  student: string;
  coach: string;
  level: string;
  availability: string;
  resources: string;
  preferred: string;
};
export type Version = {
  reason?: string;
  changes?: string[];
  inherited?: Record<string, string>;
  _id: string;
  plan: Plan;
  at: string;
};
export type Report = {
  recorded?: string;
  correct?: number | null;
  wrong?: number | null;
  mastery?: number;
  focus?: number;
  reason?: string;
  key: string;
  version: string;
  note: string;
  done: boolean;
  tests: number;
  minutes: number;
  at: string;
  subject: string;
  topic: string;
};
export type Activity = {
  media?: string;
  mime?: string;
  seen?: string;
  pinned?: boolean;
  reply?: string;
  _id: string;
  body: string;
  author: string;
  at: string;
  date?: string;
  paper?: string;
  kind: string;
};
export type RecordData = {
  planStatus?: "waiting" | "writing" | "scheduled" | "published";
  noteEdits?: number | null;
  noteSync?: string;
  expires?: string;
  versions: Version[];
  draft: { due?: string; rev: number; plan: Plan } | null;
  current: Version | null;
  events: Activity[];
  reports: Report[];
  reportLineage?: ReportLineageVersion[];
  reportOrigins?: ReportOrigin[];
  templates: { _id: string; title: string }[];
};
export type Context = {
  coach: boolean;
  s: Student;
  data: RecordData;
  name: string;
  base: string;
  reload: () => Promise<void>;
  notify: (msg: string) => void;
};
