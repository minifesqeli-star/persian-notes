import json,csv,shutil,statistics
from pathlib import Path
src=Path("downloaded");out=Path("bundle");out.mkdir()
for name in ("cases.json","fixtures.json","summary.json"):shutil.copy(src/name,out/name)
data=json.loads((out/"cases.json").read_text());fixtures=json.loads((out/"fixtures.json").read_text());s=data["summary"];r=data["cases"]
assert s["product"]=="97b7599c6f7a90fae79b6e19a068b4357072eea6"
assert len(r)==len(fixtures["manifest"])==600 and len({x["inputHash"] for x in r})==600
assert all(x["id"]==m["id"] and x["inputHash"]==m["inputHash"] for x,m in zip(r,fixtures["manifest"]))
assert s["violations"]==s["errors"]==s["quality"]==0
def csvfile(name,header,rows):
 with (out/name).open("w",encoding="utf-8-sig",newline="") as f:
  w=csv.writer(f);w.writerow(header);w.writerows(rows)
csvfile("plan-overview.csv",["ID","Scope","Grade","Field","Level","Goal","Scenario","Capacity minutes","New tasks","New tests","Days used","Unplaced","Checks","Elapsed ms"],[[x["id"],x["scope"]["kind"],x["profile"]["grade"],x["profile"]["field"],x["profile"]["level"],x["profile"]["goal"],x["scenario"],x["capacity"],len(x["result"]["items"]),sum(d["newTests"] for d in x["daily"]),sum(d["added"]>0 for d in x["daily"]),len(x["result"]["unplaced"]),len(x["checks"]),round(x["elapsed"],2)] for x in r])
csvfile("daily.csv",["ID","Day","Total minutes","Total tests","New tasks","New tests"],[[x["id"],d["day"],d["minutes"],d["tests"],d["added"],d["newTests"]] for x in r for d in x["daily"]])
def planrows(x):
 for item,e in zip(x["result"]["items"],x["result"]["evidence"]):
  d,p=map(int,item["key"].split("_"));c=x["result"]["plan"]["cells"][item["key"]]
  yield [x["id"],d,p,item["subject"],item["topic"],item["duration"],item["tests"],c.get("fixed",""),c.get("categoryId",""),e["source"]["kind"],e["source"]["ref"],e.get("effort",{}).get("ref","")]
csvfile("all-new-parts.csv",["ID","Day","Part","Subject","Topic","Minutes","Tests","Fixed start","Category","Source kind","Source ref","Effort ref"],[v for x in r for v in planrows(x)])
compact=[{"id":x["id"],"scope":x["scope"]["kind"],"grade":x["profile"]["grade"],"field":x["profile"]["field"],"level":x["profile"]["level"],"goal":x["profile"]["goal"],"scenario":x["scenario"],"capacity":x["capacity"],"daily":x["daily"],"checks":len(x["checks"]),"elapsed":round(x["elapsed"],2),"parts":[v[1:] for v in planrows(x)],"unplaced":x["result"]["unplaced"],"warnings":x["result"]["warnings"]} for x in r]
html=r'''<!doctype html><meta charset="utf-8"><html dir="rtl" lang="fa"><meta name="viewport" content="width=device-width,initial-scale=1"><title>آزمون ۶۰۰ برنامه سمپا</title><style>
*{box-sizing:border-box}body{margin:0;background:#f6f1f8;color:#281137;font:15px/1.8 Tahoma,Arial,sans-serif}main{max-width:1250px;margin:auto;padding:20px}h1{font-size:clamp(22px,4vw,36px)}.intro{background:#281137;color:#fff8ff;padding:22px;border-radius:20px}.metrics{display:flex;flex-wrap:wrap;gap:14px}.metrics b{display:block;color:#ddfa77}.grid{display:grid;grid-template-columns: minmax(240px,1fr) minmax(0,2fr);gap:20px;margin-top:20px}.panel{background:white;border:1px solid #e5d9ec;border-radius:16px;padding:15px;min-width:0}.filters{display:flex;flex-wrap:wrap;gap:8px}input,select,button{font:inherit;color:inherit;border:1px solid #d5c9e0;background:#fff;border-radius:10px;padding:8px}input{width:100%}button{cursor:pointer;text-align:right}.list{max-height:680px;overflow:auto;display:grid;gap:8px;margin-top:10px}.list button:hover,.list button:focus-visible{border-color:#8e2c72}.active{background:#f1e4f5!important;border-color:#8e2c72!important}.day{padding:10px;border-bottom:1px solid #ddd7e5}.row{display:grid;grid-template-columns:1fr auto;gap:10px;padding:11px 0;border-bottom:1px dashed #e1d7e8}.row strong{display:block}.row small{color:#625369;display:block}.badge{display:inline-block;background:#f0e2f5;border-radius:10px;padding:4px 8px;align-self:start;white-space:nowrap}.muted{color:#625369;font-size:13px}.warn{background:#fff5da;padding:12px;border-radius:10px;margin-top:12px}summary{cursor:pointer;font-weight:bold}code{direction:ltr;unicode-bidi:isolate;overflow-wrap:anywhere}@media(max-width:800px){.grid{grid-template-columns:1fr}.list{max-height:300px}main{padding:10px}}
</style><main><div class="intro"><h1>۶۰۰ برنامه آزمایشی موتور داخلی سمپا</h1><p>نتایج اجرای واقعی نسخه 97b7599، فقط با پرونده‌های ساختگی. این آزمون، اثبات اثربخشی آموزشی در دانش‌آموزان واقعی نیست.</p><div class="metrics"><div><b>۵۴۰</b>پیش‌نویس واقعی</div><div><b>۶۰</b>عمداً بدون ظرفیت</div><div><b>۸۱٬۲۰۵</b>کنترل مستقل</div><div><b>۰</b>نقض، خطا یا هشدار کیفیت</div></div></div>
<div class="grid"><section class="panel"><div class="filters"><input id="query" placeholder="جستجو بر اساس شناسه، رشته یا سطح"><select id="scope"><option value="">همه محدوده‌ها</option><option value="week">هفته</option><option value="day">روز</option><option value="part">تک‌پارت</option></select><select id="level"><option value="">همه سطح‌ها</option><option value="weak">ضعیف</option><option value="average">متوسط</option><option value="strong">قوی</option></select></div><p id="count" class="muted"></p><div class="list" id="list"></div></section><section id="detail" class="panel"><p>یک پرونده را انتخاب کنید.</p></section></div></main><script>
const data=DATA_PLACEHOLDER;const fa={week:"هفته",day:"روز",part:"تک‌پارت",weak:"ضعیف",average:"متوسط",strong:"قوی",experimental:"تجربی",math:"ریاضی",humanities:"انسانی",konkur:"کنکور",finals:"نهایی",balanced:"ترکیبی",ordinary:"عادی",unavailable:"بدون ظرفیت", "low-capacity":"ظرفیت کم","volume-witness":"شاهد حجم","canonical-part":"شاهد بسته کامل"};
const days=["شنبه","یکشنبه","دوشنبه","سه‌شنبه","چهارشنبه","پنجشنبه","جمعه"],$=id=>document.getElementById(id),fmt=n=>Number(n).toLocaleString("fa-IR");
function add(el,tag,text,cls){const x=document.createElement(tag);x.textContent=text;if(cls)x.className=cls;el.append(x);return x}
let chosen="";function draw(){const q=$("query").value.trim().toLowerCase(),scope=$("scope").value,level=$("level").value;const filtered=data.filter(x=>(!scope||x.scope===scope)&&(!level||x.level===level)&&(!q||[x.id,fa[x.scope],fa[x.field],fa[x.level],fa[x.goal],fa[x.scenario],x.grade].join(" ").toLowerCase().includes(q)));$("count").textContent=fmt(filtered.length)+" پرونده";$("list").replaceChildren();for(const x of filtered){const b=add($("list"),"button",x.id+" · "+fa[x.field]+" "+fmt(x.grade)+" · "+fa[x.level]+" · "+fa[x.goal]+ " · "+fmt(x.parts.length)+" پارت",x.id===chosen?"active":"");b.type="button";b.onclick=()=>{chosen=x.id;draw();show(x)}}}
function show(x){const el=$("detail");el.replaceChildren();add(el,"h2",x.id+" — "+fa[x.scope]);add(el,"p",fa[x.field]+" "+fmt(x.grade)+" · "+fa[x.level]+" · "+fa[x.goal]+" · "+fa[x.scenario]+" · ظرفیت روزانه "+fmt(x.capacity)+" دقیقه","muted");add(el,"p","پارت‌های جدید "+fmt(x.parts.length)+" · کنترل‌های مستقل "+fmt(x.checks)+" · زمان موتور "+fmt(x.elapsed)+" میلی‌ثانیه");
for(const d of x.daily){if(!d.added&&!d.minutes)continue;const block=add(el,"div","","day");add(block,"h3",days[d.day]+" · "+fmt(d.minutes)+" دقیقه · "+fmt(d.tests)+" تست");for(const p of x.parts.filter(p=>p[0]===d.day)){const row=add(block,"div","","row"),left=add(row,"div","");add(left,"strong",p[2]+" | "+p[3]);add(left,"small","پارت "+fmt(p[1]+1)+(p[6]?" · شروع "+p[6]:"")+" · "+p[9]);if(p[10])add(left,"small",p[10]);add(row,"span",fmt(p[4])+" د · "+fmt(p[5])+" تست","badge")}}
if(x.warnings.length||x.unplaced.length){const b=add(el,"details","","warn");add(b,"summary","دلایل و موارد قرار نگرفته ("+fmt(x.unplaced.length)+")");for(const w of x.warnings)add(b,"p",w);for(const u of x.unplaced)add(b,"p",u.subject+" · "+u.topic+" : "+u.reason)}
if(!x.parts.length)add(el,"p","در این پرونده ظرفیت عمداً بسته بود؛ برنامه جدید ساخته نشد.","warn")}
for(const id of ["query","scope","level"])$(id).addEventListener("input",draw);draw();show(data[0]);</script></html>'''
(out/"index.html").write_text(html.replace("DATA_PLACEHOLDER",json.dumps(compact,ensure_ascii=False,separators=(",",":")).replace("<","\\u003c")),encoding="utf-8")
(out/"راهنمای-گزارش.md").write_text("""# گزارش نسخه فعلی برنامه‌ساز سمپا

نسخه دقیق کد: 97b7599c6f7a90fae79b6e19a068b4357072eea6
آزمون کیفیت: GitHub Actions 52107422186 (۵۶۸ از ۵۶۸؛ مرورگر واقعی تستی).
آزمون مستقل موتور: 52107788352.

۲۰۰ پرونده هفته، ۲۰۰ روز، ۲۰۰ تک‌پارت. در هر گروه ۱۸۰ پیش‌نویس واقعی و ۲۰ ورودی عمداً بدون ظرفیت؛ هیچ اطلاعات دانش‌آموز واقعی استفاده نشده.
۸۱٬۲۰۵ کنترل مستقل؛ صفر نقض، خطا و هشدار کیفیت. ۴۸ شاهد مستقل حداقل حجم (۲۴ هفتگی در هر هفت روز و ۲۴ روزانه) و ۴۰ بسته رسمی سیاست حجمی داخلی (۴۵ زیست/۱۵۰ دقیقه، ۳۰ فیزیک/۱۲۰ دقیقه، ۳۵ شیمی/۱۵۰ دقیقه، ۳۰ ریاضی/۱۵۰ دقیقه) کامل شدند.
در برنامه‌های هفتگی ۷۰٬۵۹۵ تست جدید، روزانه ۱۰٬۴۴۵ و تک‌پارت ۲٬۳۲۵ تولید شد. این حجم صرفاً برآورد برنامه است؛ بانک تست واقعی یا عملکرد واقعی ثبت نشده.

فایل index.html گزارش قابل جستجوی تمام ۶۰۰ پرونده است؛ all-new-parts.csv هر پارت، daily.csv حجم روزانه، plan-overview.csv خلاصه پرونده، cases.json خروجی کامل و fixture.json (نام واقعی fixtures.json) ورودی/هش ثبت شده را دارد.

این آزمون از موتور جدید adaptivePlan استفاده می‌کند و مستقیماً با ارزیابی قبلی studyDraft مرحله D قابل مقایسه نیست. زمان‌های برآوردی سیاست سمپا به معنی استاندارد علمی قطعی یا اثبات افزایش رتبه، و فهرست محلی مباحث به معنی تایید کامل چاپ جاری کتاب یا پوشش آزمون نیست. هیچ مدل خارجی، داده واقعی یا انتشار خودکار انجام نشد.
""",encoding="utf-8")
print("PACKAGE VERIFIED",len(r),len(compact),s["checks"])
