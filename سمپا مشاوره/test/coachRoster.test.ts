import {test} from "node:test";
import assert from "node:assert/strict";
import {confirmedCoachRoster,coachServiceFields,coachMatchesGrade,coachFieldText} from "../coachRoster";
test("Armin alone is humanities; all four colleagues cover math and experimental",()=>{
  assert.deepEqual(confirmedCoachRoster("آرمین کهندل")?.fields,["انسانی"]);
  for(const name of ["پرهام حاجی آقا","سینا پیرزاد","مهدیس مالکی","سارا اصولی"])
    assert.deepEqual(coachServiceFields(name),["ریاضی","تجربی"]);
  assert.equal(confirmedCoachRoster("آرمین") ,undefined);
  assert.equal(confirmedCoachRoster("آرمین کهندل دیگری"),undefined);
  assert.equal(coachFieldText(["ریاضی","تجربی"]),"ریاضی‌فیزیک، تجربی");
});
test("wrong student field is excluded, unknown names rely on reviewed fields",()=>{
  assert.equal(coachMatchesGrade(coachServiceFields("آرمین کهندل"),"یازدهم ریاضی"),false);
  assert.equal(coachMatchesGrade(coachServiceFields("آرمین کهندل"),"دوازدهم انسانی"),true);
  assert.equal(coachMatchesGrade(coachServiceFields("مهدیس مالکی"),"یازدهم تجربی"),true);
  assert.equal(coachMatchesGrade(coachServiceFields("مهدیس مالکی"),"دهم انسانی"),false);
  assert.deepEqual(coachServiceFields("مشاور دیگری",["تجربی"]),["تجربی"]);
});
test("confirmed educational details retain the four exact declared ranks without inventing scope",()=>{
 for(const [name,rank] of [["سینا پیرزاد",597],["پرهام حاجی آقا",1186],["مهدیس مالکی",589],["سارا اصولی",386]] as const){
  const entry=confirmedCoachRoster(name);
  assert.equal(entry?.education,name==="سارا اصولی"?"دانشجوی دندان‌پزشکی دانشگاه علوم پزشکی ارومیه":"دانشجوی دندان‌پزشکی ارومیه");
  assert.equal(entry?.declaredRank,rank);
 }
 assert.equal(confirmedCoachRoster("آرمین کهندل")?.declaredRank,undefined);
});
