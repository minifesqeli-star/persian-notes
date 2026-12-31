export const settingsRoutes=["بیشتر","تنظیمات حساب","تنظیمات ظاهر","تنظیمات اعلان","به‌روزرسانی","تنظیمات حریم خصوصی","راهنما و پشتیبانی","پشتیبانی","درخواست اصلاح اطلاعات","درخواست حذف اطلاعات"] as const;
export type SettingsRoute=typeof settingsRoutes[number];
export const isSettingsRoute=(page:unknown):page is SettingsRoute=>typeof page==="string"&&(settingsRoutes as readonly string[]).includes(page);
export function mobilePrimaryOrder(names:readonly string[],coach:boolean):string[]{
 const order=coach?["دانش‌آموزان","خانه","برنامه","گفت‌وگو"]:["آزمون","برنامه","خانه","گفت‌وگو"];
 const allowed=order.filter(n=>names.includes(n));
 return allowed.length?allowed:names.slice(0,4);
}
