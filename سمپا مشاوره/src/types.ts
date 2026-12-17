import { Plan } from "../plan";
export type Coach = {
  uid: string;
  bio: string;
  name: string;
  capacity: number;
  active: boolean;
  email: string;
};
export type Student = {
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
export type Version = { _id: string; plan: Plan; at: string };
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
  _id: string;
  body: string;
  author: string;
  at: string;
  date?: string;
  paper?: string;
  kind: string;
};
export type RecordData = {
  versions: Version[];
  draft: { rev: number; plan: Plan } | null;
  current: Version | null;
  events: Activity[];
  reports: Report[];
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
