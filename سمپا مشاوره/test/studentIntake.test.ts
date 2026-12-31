import {test} from "node:test";
import assert from "node:assert/strict";
import {chooseChallenge,chooseExam,normalizeIntakeExams,displayIntakeExams,retainLegacyIntakeExams,emptyIntake,intakeError,intakeProjection,intakeSubjects,type StudentIntake} from "../studentIntake";
import {confirmedIntake,intakeDraftSchema} from "../api/studentIntake";
const fixture=(field:"experimental"|"math"|"humanities"):StudentIntake=>({...emptyIntake(),firstName:"نام",lastName:"نمونه",goal:"کنکور و نهایی",levels:Object.fromEntries(intakeSubjects[field].map(s=>[s,"متوسط"])),capacity:[0,120,240,60,360,0,480],fixed:"yes",blocks:[{title:"مدرسه",days:[1,2],start:"07:30",end:"14:00"}],exam:["ماز"],actualMinutes:100,actualTests:40,challenges:["تمرکز","مرور"]});
test("only field-specific courses, explicit unknown supported, no arbitrary course or overall level guesses",()=>{
 for(const field of ["experimental","math","humanities"] as const){
  const d=fixture(field);d.levels[intakeSubjects[field][0]]="نامشخص";
  assert.equal(intakeError(d,field,1),undefined);
  const x=confirmedIntake(d,field,"یازدهم");
  assert.deepEqual(x.subjects.map(s=>s.subject),intakeSubjects[field]);assert.equal(x.subjects[0].rating,"");
  assert.deepEqual(Object.values(x.studyCapacity),d.capacity);assert.equal(x.weekly,21);
  assert.throws(()=>confirmedIntake({...d,levels:{...d.levels,extra:"قوی"}},field,"یازدهم"));
 }
});
test("all seven capacities required, real zero permitted, overlapping fixed commitments rejected",()=>{
 const d=fixture("math");
 assert.equal(intakeError(d,"math",3),undefined);
 assert.ok(intakeError({...d,capacity:[null,...d.capacity.slice(1)]},"math",3));
 assert.ok(intakeError({...d,blocks:[...d.blocks,{title:"کلاس",days:[1],start:"09:00",end:"12:00"}]},"math",4));
 assert.ok(intakeError({...d,fixed:"yes",blocks:[]},"math",4));
 assert.ok(intakeError({...d,capacity:[0,1300,0,0,0,0,0]},"math",4));
});
test("multi-select challenge 'none' is mutually exclusive; optional metrics omitted for finals goal",()=>{
 let selected=chooseChallenge(["تمرکز"],"استمرار");
 assert.deepEqual(selected,["تمرکز","استمرار"]);
 selected=chooseChallenge(selected,"موردی ندارم");assert.deepEqual(selected,["موردی ندارم"]);
 assert.deepEqual(chooseChallenge(selected,"مرور"),["مرور"]);
 assert.ok(intakeError({...fixture("math"),challenges:["موردی ندارم","تمرکز"]},"math",2));
 const d=fixture("math");d.goal="امتحانات نهایی";assert.equal(intakeProjection(d,"math","دوازدهم").intake.actualTests,null);
 assert.equal(intakeDraftSchema.safeParse(emptyIntake()).success,true);
 assert.throws(()=>confirmedIntake(emptyIntake(),"math","دوازدهم"));
});

test("exam multiselect accepts only known providers, with explicit none exclusive",()=>{
 assert.deepEqual(emptyIntake().exam,[]);
 assert.deepEqual(chooseExam(chooseExam(["ماز"],"قلم‌چی"),"سایر"),["ماز","قلم‌چی","سایر"]);
 assert.deepEqual(chooseExam(["ماز","قلم‌چی"],"شرکت نمی‌کنم"),["شرکت نمی‌کنم"]);
 assert.deepEqual(chooseExam(["شرکت نمی‌کنم"],"ماز"),["ماز"]);
 assert.deepEqual(chooseExam(["ماز"],"ماز"),[]);
 const d=fixture("math");
 const exams=["ماز","قلم‌چی","سایر"] as const;
 const projected=confirmedIntake({...d,exam:[...exams]},"math","یازدهم");
 assert.deepEqual(projected.intake.exam,exams);
 assert.equal(projected.exams,"ماز، قلم‌چی، سایر");
 for(const bad of [["ماز","ماز"],["ماز","شرکت نمی‌کنم"],["unknown"],[{}],null,{exam:["ماز"]}]){
  assert.equal(intakeDraftSchema.safeParse({...d,exam:bad}).success,false);
 }
 assert.equal(intakeDraftSchema.safeParse({...d,exam:[]}).success,true);
 assert.throws(()=>confirmedIntake({...d,exam:[]},"math","یازدهم"),/PROFILE_EVIDENCE_REQUIRED/);
 assert.equal(confirmedIntake({...d,exam:["شرکت نمی‌کنم"]},"math","یازدهم").exams,"شرکت نمی‌کنم");
});
test("legacy scalars normalize; old clients retain already-selected multiple providers",()=>{
 const d=fixture("experimental");
 assert.deepEqual(normalizeIntakeExams("ماز"),["ماز"]);
 assert.deepEqual(normalizeIntakeExams(""),[]);
 assert.equal(displayIntakeExams("قلم‌چی"),"قلم‌چی");
 assert.deepEqual(intakeDraftSchema.parse({...d,exam:"ماز"}).exam,["ماز"]);
 assert.deepEqual(intakeDraftSchema.parse({...d,exam:""}).exam,[]);
 assert.deepEqual(confirmedIntake({...d,exam:"ماز"},"experimental","دوازدهم").intake.exam,["ماز"]);
 assert.equal(confirmedIntake({...d,exam:"شرکت نمی‌کنم"},"experimental","دوازدهم").exams,"شرکت نمی‌کنم");
 assert.deepEqual(retainLegacyIntakeExams(["ماز"],["ماز","قلم‌چی"],true),["ماز","قلم‌چی"]);
 assert.deepEqual(retainLegacyIntakeExams([],["ماز","قلم‌چی"],true),["ماز","قلم‌چی"]);
 assert.deepEqual(retainLegacyIntakeExams(["سایر"],["ماز","قلم‌چی"],true),["ماز","قلم‌چی","سایر"]);
 assert.deepEqual(retainLegacyIntakeExams(["شرکت نمی‌کنم"],["ماز","قلم‌چی"],true),["شرکت نمی‌کنم"]);
 assert.deepEqual(retainLegacyIntakeExams(["ماز"],["ماز","قلم‌چی"],false),["ماز"]);
});
