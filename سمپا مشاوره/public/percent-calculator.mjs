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
    const inputs=[...form.querySelectorAll(".examPercentFields input")];
    const percentOutput=form.querySelector("[data-percent]");
    const totalOutput=form.querySelector("[data-total]");
    const clear=()=>{
      result.textContent="";error.hidden=true;error.textContent="";
      percentOutput.textContent="—٪";totalOutput.textContent="—";
      for(const field of inputs){field.removeAttribute("aria-invalid");field.removeAttribute("aria-describedby");}
    };
    function run() {
      clear();
      const values=inputs.map(field=>digits(field.value)||"0");
      const invalid=inputs.filter((field,i)=>!/^\d{1,5}$/.test(values[i])||Number(values[i])>10000);
      if(invalid.length){
        for(const field of invalid){field.setAttribute("aria-invalid","true");field.setAttribute("aria-describedby","exam-percent-error");}
        error.textContent="تعداد پاسخ‌ها باید عدد صحیح صفر تا ۱۰٬۰۰۰ باشد.";
        error.hidden=false;invalid[0].focus();return;
      }
      try {
        const d=calculateExamPercent(...values);
        percentOutput.textContent=d.percent.toLocaleString("fa-IR")+"٪";
        totalOutput.textContent=d.total.toLocaleString("fa-IR");
        result.textContent="درصد آزمون: "+percentOutput.textContent+" · مجموع سؤال‌ها: "+totalOutput.textContent;
      } catch (e) { error.textContent=e.message; error.hidden=false; }
    }
    form.addEventListener("submit",e=>{e.preventDefault();run()});
    form.addEventListener("input",clear);
    form.addEventListener("reset",clear);
  }
}
