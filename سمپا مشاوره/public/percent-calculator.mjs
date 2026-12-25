// Local arithmetic only: no backend, tracking, cookies, or storage.
const digits = (value) => String(value).trim().replace(/[۰-۹]/g,c => String("۰۱۲۳۴۵۶۷۸۹".indexOf(c))).replace(/[٠-٩]/g,c => String("٠١٢٣٤٥٦٧٨٩".indexOf(c)));
export function calculateExamPercent(correctRaw, wrongRaw, blankRaw) {
  const values = [correctRaw,wrongRaw,blankRaw].map(digits);
  if (!values.every(v => /^\d{1,5}$/.test(v) && Number(v)<=10000)) throw Error("هر سه تعداد باید عدد صحیح صفر تا ۱۰٬۰۰۰ باشند.");
  const [correct,wrong,blank]=values.map(Number);
  const total=correct+wrong+blank;
  if (!total) throw Error("مجموع سؤال‌ها باید بیشتر از صفر باشد.");
  const percent=Math.round(((correct-wrong/3)/total)*1000)/10;
  return {correct,wrong,blank,total,percent};
}
if (typeof document !== "undefined") {
  const form=document.querySelector("#exam-percent-tool");
  if (form) {
    const result=form.querySelector("[data-result]");
    const error=form.querySelector("[data-error]");
    function run() {
      error.hidden=true;
      result.textContent="";
      try {
        const d=calculateExamPercent(form.querySelector("#correct-count").value,
          form.querySelector("#wrong-count").value,form.querySelector("#blank-count").value);
        result.textContent="درصد: "+d.percent.toLocaleString("fa-IR")+"٪ · مجموع سؤال‌ها: "+d.total.toLocaleString("fa-IR");
      } catch (e) { error.textContent=e.message; error.hidden=false; }
    }
    form.querySelector("[data-calculate]").addEventListener("click",run);
    form.addEventListener("submit",e=>{e.preventDefault();run()});
    form.addEventListener("input",()=>{result.textContent="";error.hidden=true});
    form.addEventListener("reset",()=>{result.textContent="";error.hidden=true});
  }
}
