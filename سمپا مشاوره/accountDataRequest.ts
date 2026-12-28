// Account data requests are available to the authenticated owner even before
// a student profile or paid service exists. They are requests, never deletion.
export const accountDataKinds = ["اصلاح اطلاعات حساب", "حذف اطلاعات"] as const;
export type AccountDataKind = (typeof accountDataKinds)[number];
export const isAccountDataRequest = (kind: string): kind is AccountDataKind =>
  accountDataKinds.includes(kind as AccountDataKind);
