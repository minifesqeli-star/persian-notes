import test from "node:test";
import assert from "node:assert/strict";
import {resolveDeskDestination,normalizeAdminSection,selectDeskCase} from "../deskRoute";
const assigned={student:"fixture-1",coach:"fixture-coach"};
test("default route and history are role and roster scoped",()=>{
  assert.equal(resolveDeskDestination({role:"admin",coach:false,cases:[]}).page,"مدیریت");
  assert.equal(resolveDeskDestination({role:"user",coach:true,cases:[assigned]}).page,"دانش‌آموزان");
  assert.equal(resolveDeskDestination({role:"user",coach:false,cases:[]}).page,"پرونده");
  assert.deepEqual(resolveDeskDestination({role:"user",coach:false,cases:[assigned],requested:{page:"مدیریت",sid:assigned.student}}),{page:"خانه",sid:assigned.student});
  assert.equal(resolveDeskDestination({role:"user",coach:true,cases:[assigned],requested:{page:"برنامه",sid:"unassigned"}}).page,"دانش‌آموزان");
});
test("valid history survives a selected offer and explicit payment return has priority",()=>{
  const base={role:"user",coach:false,cases:[assigned],requested:{page:"گفت‌وگو",sid:assigned.student},offerSelected:true};
  assert.equal(resolveDeskDestination(base).page,"گفت‌وگو");
  assert.equal(resolveDeskDestination({...base,paymentReturn:true}).page,"امور مالی");
  assert.equal(resolveDeskDestination({role:"user",coach:false,cases:[{...assigned,closed:true}],planRequest:true}).page,"خانه");
});
test("admin can restore an authorized personal pane and malformed page falls back",()=>{
  assert.equal(resolveDeskDestination({role:"admin",coach:true,cases:[assigned],requested:{page:"دانش‌آموزان"}}).page,"دانش‌آموزان");
  assert.equal(resolveDeskDestination({role:"admin",coach:false,cases:[],requested:{page:"unexpected"}}).page,"مدیریت");
});

test("admin subsection history is bounded",()=>{assert.equal(normalizeAdminSection(4),4);assert.equal(normalizeAdminSection(500),0);assert.equal(normalizeAdminSection("3"),0);});

test("coach defaults to an active assigned case instead of an inactive first record",()=>{
  const limited={...assigned,serviceState:"limited" as const};
  const active={student:"fixture-2",coach:assigned.coach,serviceState:"active" as const};
  assert.equal(selectDeskCase([limited,active],true)?.student,active.student);
  assert.equal(selectDeskCase([limited,active],true,limited.student)?.student,limited.student);
  assert.equal(resolveDeskDestination({role:"user",coach:true,cases:[limited,active],requested:{page:"برنامه"}}).sid,active.student);
  assert.equal(selectDeskCase([limited,active],false)?.student,limited.student);
});

test("subscription lock takes priority over history, deep links and selected offers, not staff",()=>{
 const input={role:"user",coach:false,cases:[assigned],subscriptionLocked:true};
 for(const page of ["خانه","برنامه","گفت‌وگو","آزمون","پرونده","گزارش‌ها"])assert.equal(resolveDeskDestination({...input,requested:{page,sid:assigned.student},planRequest:true}).page,"امور مالی");
 assert.equal(resolveDeskDestination({...input,cases:[]}).page,"امور مالی");
 assert.equal(resolveDeskDestination({...input,coach:true}).page,"دانش‌آموزان");
 assert.equal(resolveDeskDestination({...input,role:"admin"}).page,"مدیریت");
});
