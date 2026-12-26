/** Synthetic local-only report example. No network, DB or credentials. */
import { score } from "../academic";
import { cell, blank, today, when } from "../plan";
import { analyzeSaieExam } from "../api/saie/exam";
import { buildSaieStudentProfile } from "../api/saie/student";
const asOf=new Date("2026-12-27T12:00:00Z");
const answers=[...Array(12).fill(1),...Array(4).fill(2),...Array(4).fill(0)];
const result={_id:"synthetic-exam",title:"کارنامه نمونه مصنوعی",source:"سایر",at:"2026-12-24T11:00:00Z",examDate:"2026-12-24",scoringRule:"four-choice-negative-third-v1",...score(answers.map((_,i)=>({subject:i<10?"زیست‌شناسی":"شیمی",topic:i<10?"موضوع نمونه الف":"موضوع نمونه ب",answer:1,difficulty:"نامشخص" as const})),answers)};
const plan=blank("دانش‌آموز مصنوعی","دوازدهم تجربی","مشاور مصنوعی");plan.weeksCount=1;plan.startDate=when(today(asOf),-7);
plan.parts=[{id:"sample-1",duration:45},{id:"sample-2",duration:30}];
plan.cells["0_0"]=cell.parse({subject:"زیست‌شناسی",topic:"موضوع نمونه الف",categoryId:"review_book",testCount:10});
plan.cells["0_1"]=cell.parse({subject:"شیمی",topic:"موضوع نمونه ب",categoryId:"edu_test",testCount:15});
plan.cells["2_0"]=cell.parse({subject:"ریاضی",topic:"موضوع نمونه ج",categoryId:"textbook"});
const report={version:"synthetic-version",key:"0_0",subject:"زیست‌شناسی",topic:"موضوع نمونه الف",at:"2026-12-22T11:00:00Z",done:true,minutes:45,tests:10,correct:8,wrong:2,note:""};
const second={...report,key:"0_1",subject:"شیمی",topic:"موضوع نمونه ب",done:false,minutes:15,tests:4,correct:null,wrong:null};
const exam=analyzeSaieExam({result});
const student=buildSaieStudentProfile({asOf,profile:{grade:"دوازدهم تجربی",dailyMinutes:180,weekly:21},versions:[{_id:"synthetic-version",plan,at:"2026-12-19T11:00:00Z"}],reports:[report,second],exams:[result]});
console.log(JSON.stringify({synthetic:true,warning:"نمونه مصنوعی؛ نه کارنامه و نه مشخصات دانش‌آموز واقعی",exam,student},null,2));
