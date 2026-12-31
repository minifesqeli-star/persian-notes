import {writeFileSync,mkdirSync} from "node:fs";
import {newWeek,today,cell} from "../plan";
const plan=newWeek("دانش‌آموز نمونه","دوازدهم تجربی","مشاور نمونه");
plan.startDate=today();plan.meta.title="برنامهٔ هفتگی نمونه";plan.parts=[{id:"fixture-a",duration:45}];
plan.cells["0_0"]=cell.parse({subject:"زیست‌شناسی",topic:"مرور مبحث نمونه",categoryId:"study",testCount:10});
const now=new Date().toISOString();
const current={_id:"fixture-v",plan,at:now};
const value={current,versions:[current],draft:null,events:[],reports:[],templates:[],planStatus:"published"};
mkdirSync("build/support-v03-qa",{recursive:true});writeFileSync("build/support-v03-qa/case-fixture.json",JSON.stringify(value));
