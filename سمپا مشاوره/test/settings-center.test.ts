import {test} from "node:test";
import assert from "node:assert/strict";
import {mobilePrimaryOrder,isSettingsRoute} from "../settingsRoutes";
import {resolveDeskDestination} from "../deskRoute";
import {normalizeNoticePreferences,pushNoticeBody,noticeCategoryForEvent} from "../notificationPreferences";
test("phone main destinations use approved centered order, not invented permissions",()=>{
 assert.deepEqual(mobilePrimaryOrder(["خانه","برنامه","گفت‌وگو","آزمون","پرونده","امور مالی"],false),["آزمون","برنامه","خانه","گفت‌وگو"]);
 assert.deepEqual(mobilePrimaryOrder(["دانش‌آموزان","خانه","برنامه","گفت‌وگو","آزمون","امور مالی"],true),["دانش‌آموزان","خانه","برنامه","گفت‌وگو"]);
 assert.deepEqual(mobilePrimaryOrder(["پرونده","امور مالی"],false),["پرونده","امور مالی"]);
 assert.deepEqual(mobilePrimaryOrder(["خانه","امور مالی"],false),["خانه"]);
});
test("settings routes retain scoped student and cannot bypass a locked subscription",()=>{
 const cases=[{student:"s",coach:"c"}];
 assert.equal(isSettingsRoute("بیشتر"),true);
 assert.equal(isSettingsRoute("تنظیمات جعلی"),false);
 assert.deepEqual(resolveDeskDestination({role:"user",coach:false,cases,requested:{page:"تنظیمات اعلان",sid:"s"}}),{page:"تنظیمات اعلان",sid:"s"});
 assert.deepEqual(resolveDeskDestination({role:"user",coach:false,cases,requested:{page:"تنظیمات اعلان",sid:"s"},subscriptionLocked:true}),{page:"امور مالی",sid:"s"});
 assert.notEqual(resolveDeskDestination({role:"user",coach:false,cases,requested:{page:"بیشتر",sid:"unauthorized"}}).sid,"unauthorized");
});
test("notification preferences default to generic private-safe notices and filter categories",()=>{
 const prefs=normalizeNoticePreferences({messages:false,preview:"true",untrusted:true});
 assert.equal(prefs.preview,false);assert.equal(prefs.study,true);
 assert.equal(pushNoticeBody(prefs,"messages","private"),null);
 assert.doesNotMatch(pushNoticeBody(prefs,"study","private")!,/private/);
 assert.equal(noticeCategoryForEvent("meeting"),"meetings");
 assert.equal(noticeCategoryForEvent("analysis"),"exams");
 assert.equal(noticeCategoryForEvent("message"),"messages");
 assert.equal(pushNoticeBody(normalizeNoticePreferences({renewals:false}),"renewals"),null);
});
test("message preview explicitly requires opt in; bounded text and controls removed",()=>{
 const prefs=normalizeNoticePreferences({preview:true});
 assert.equal(pushNoticeBody(prefs,"messages","abc\n\u202e def"),"abc def");
 assert.equal(Array.from(pushNoticeBody(prefs,"messages","ا".repeat(200))!).length,100);
 assert.doesNotMatch(pushNoticeBody(prefs,"exams","private exam answer")!,/private/);
});

test("only support unlocks under expired subscription, payment return still wins",()=>{const cases=[{student:"s",coach:"c"}]; const input={role:"user",coach:false,cases,subscriptionLocked:true}; assert.equal(isSettingsRoute("پشتیبانی"),true);assert.equal(resolveDeskDestination({...input,requested:{page:"پشتیبانی",sid:"s"}}).page,"پشتیبانی");assert.equal(resolveDeskDestination({...input,requested:{page:"پشتیبانی",sid:"wrong"}}).page,"امور مالی");assert.equal(resolveDeskDestination({...input,requested:{page:"پشتیبانی",sid:"s"},paymentReturn:true}).page,"امور مالی");assert.equal(resolveDeskDestination({...input,requested:{page:"بیشتر",sid:"s"}}).page,"امور مالی");});
