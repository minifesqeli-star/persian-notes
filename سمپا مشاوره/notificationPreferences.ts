export const noticeCategories=["messages","study","meetings","exams","renewals","announcements"] as const;
export type NoticeCategory=typeof noticeCategories[number];
export type NoticePreferenceKey=NoticeCategory|"preview";
export type NoticePreferences=Record<NoticePreferenceKey,boolean>;
export const defaultNoticePreferences:NoticePreferences={messages:true,study:true,meetings:true,exams:true,renewals:true,announcements:false,preview:false};
export function normalizeNoticePreferences(value:unknown):NoticePreferences{
 const out={...defaultNoticePreferences};
 if(value&&typeof value==="object")for(const key of [...noticeCategories,"preview"] as const){const v=(value as Record<string,unknown>)[key];if(typeof v==="boolean")out[key]=v;}
 return out;
}
export function noticeCategoryForEvent(kind:string):NoticeCategory{
 return kind==="message"?"messages":kind==="meeting"?"meetings":kind==="exam"||kind==="analysis"?"exams":"study";
}
const generic="رویداد تازه‌ای داری. پنل را بررسی کن.";
export function pushNoticeBody(preferences:NoticePreferences,category?:NoticeCategory,preview?:string):string|null{
 if(category&&!preferences[category])return null;
 if(category==="messages"&&preferences.preview&&preview?.trim()){
  const clean=preview.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g," ").replace(/\s+/g," ").trim();
  if(clean)return Array.from(clean).slice(0,100).join("");
 }
 return generic;
}
