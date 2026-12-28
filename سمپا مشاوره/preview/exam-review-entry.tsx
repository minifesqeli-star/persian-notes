import {createRoot} from "react-dom/client";
import {ExamEvidencePanel} from "../src/Exams";
import {score,type Result} from "../academic";
import "../src/style.css";
import "./exam-review-preview.css";
const q=(topic:string)=>({subject:"درس نمونه",topic,answer:1,difficulty:"متوسط" as const});
const result=(id:string,title:string,topics:string[],answers:number[],scoringRule="four-choice-negative-third-v1"):Result=>({_id:id,title,at:"2026-12-25T00:00:00.000Z",source:"آزمون مصنوعی",...score(topics.map(q),answers),scoringRule});
const results=[
 result("latest","کارنامه جدید نمونه",["مبحث جدید","مبحث جدید","مبحث جدید","مبحث جدید","مبحث جدید"],[1,2,1,1,0]),
 result("previous","کارنامه پیشین نمونه",["مبحث قبلی","مبحث قبلی","مبحث قبلی","مبحث قبلی","مبحث قبلی","مبحث کم نمونه","مبحث درست"],[1,1,2,1,0,0,1]),
 result("unsupported","کارنامه با قاعده نامشخص",["مبحث نامشخص"],[1],"unknown-rule"),
];
createRoot(document.getElementById("root")!).render(<main className="qa-exam-shell" dir="rtl">
 <div className="panel"><h1>تحلیل کارنامه سمپا</h1><p>مؤلفه واقعی پنل مشاور؛ سه کارنامه کاملاً مصنوعی و هیچ تحلیل بیرونی.</p></div>
 <ExamEvidencePanel results={results} coach/>
</main>);
