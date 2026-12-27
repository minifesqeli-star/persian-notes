import json,csv,zipfile,os,statistics,collections,shutil
from pathlib import Path
src=Path("downloaded")
dest=Path("bundle");dest.mkdir(exist_ok=True)
def load(p): return json.loads(p.read_text(encoding="utf-8"))
def find(base,name):
    hits=list((src/base).rglob(name))
    if len(hits)!=1: raise RuntimeError(f"{base}/{name}: {hits}")
    return hits[0]
def copy_tree(directory,sub):
    shutil.copytree(src/directory,dest/sub,dirs_exist_ok=True)
dense=load(find("dense","cases.json"));smoke=load(find("smoke","cases.json"))
ds,ss=dense["summary"],smoke["summary"];D,S=dense["cases"],smoke["cases"]
final=os.environ["FINAL_PRODUCT_SHA"]
assert ds["productCommit"]==ss["productCommit"]==final
assert len(D)==len(S)==600
for rows,folder in [(D,"dense"),(S,"smoke")]:
    m=load(find(folder,"fixture-manifest.json"))["fixtures"]
    assert len(m)==600 and len({x["id"] for x in rows})==600
    assert all(x["id"]==y["id"] and x["inputHash"]==y["inputHash"] for x,y in zip(rows,m))
event=load(find("extensions","event-summary.json"));school=load(find("extensions","school-summary.json"));deadline=load(find("extensions","deadline-summary.json"))
assert event["productCommit"]==school["productCommit"]==deadline["productCommit"]==final
copy_tree("dense","01-برنامه‌های-متراکم")
copy_tree("smoke","02-آزمون‌های-مرزی")
copy_tree("extensions","03-آزمون-و-مدرسه")
def compare(rows,previous):
    p=load(find(previous,"cases.json"))
    old=p["cases"];oldmap={r["id"]:r for r in old};current={r["id"]:r for r in rows}
    return {"previousCommit":p["summary"]["productCommit"],"sameIds":len(set(oldmap)&set(current)),"sameInputHash":sum(oldmap[k]["inputHash"]==current[k]["inputHash"] for k in set(oldmap)&set(current)),"sameOutputHash":sum(oldmap[k]["outputHash"]==current[k]["outputHash"] for k in set(oldmap)&set(current)),"previousStatus":p["summary"]["status"],"previousQuality":p["summary"].get("quality"),"previousFlagCases":[{"id":r["id"],"flags":r["evaluation"].get("qualityFlags",[]),"daily":r["evaluation"].get("daily",[])} for r in old if r["evaluation"].get("qualityFlags")],"currentFlagCases":[{"id":r["id"],"flags":r["evaluation"].get("qualityFlags",[]),"daily":r["evaluation"].get("daily",[])} for r in rows if r["evaluation"].get("qualityFlags")]}
comparison={}
for label,rows in [("prior-smoke",S),("prior-dense",D),("baseline-smoke",S),("baseline-dense",D)]:
    if (src/label).exists():
        comparison[label]=compare(rows,label)
        assert comparison[label]["sameIds"]==600
        # Provenance: if input differences occur, report them, do not erase them.
        (dest/("خلاصه-مقایسه-"+label+".json")).write_text(json.dumps(comparison[label],ensure_ascii=False,indent=2),encoding="utf-8")
def writecsv(name,header,rows):
    with (dest/name).open("w",encoding="utf-8-sig",newline="") as f:
        w=csv.writer(f);w.writerow(header);w.writerows(rows)
writecsv("حجم-روزانه.csv",["شناسه پرونده","محدوده","پایه","رشته","سطح","هدف","روز","ظرفیت","دقیقه کل","دقیقه جدید","تست کل","تست جدید","هدف حجمی قابل اعمال","حداقل هدف آزمایشی","وضعیت","هشدار کیفیت"],[
 [x["id"],x["scope"]["kind"],x["profile"]["grade"],x["profile"]["field"],x["profile"]["level"],x["profile"]["goal"],d["day"],d["capacity"],d["minutes"],d["newMinutes"],d["tests"],d["newTests"],d["targetEligible"],{"weak":40,"medium":75,"strong":120}[x["profile"]["level"]],x["evaluation"]["status"]," | ".join(x["evaluation"].get("qualityFlags",[]))]
 for x in D for d in x["evaluation"].get("daily",[])])
W=[x for x in D if x["scope"]["kind"]=="week"]
writecsv("مرور-هفتگی.csv",["شناسه پرونده","رشته","پایه","سطح","هدف","تعداد درخواست","تست در موجودی","دقیقه غیرتستی درخواست","روزهای دارای پیشنهاد","دقیقه جدید","تست جدید","تعداد کار جا‌نگرفته","تست جا‌نگرفته","وضعیت","هشدار کیفیت"],[
 [x["id"],x["profile"]["field"],x["profile"]["grade"],x["profile"]["level"],x["profile"]["goal"],len(x["input"]["requests"]),sum(r["maxTests"] for r in x["input"]["requests"]),sum(r["studyMinutes"] for r in x["input"]["requests"]),len(x["evaluation"].get("daysAdded",[])),x["evaluation"]["minutes"],x["evaluation"]["tests"],x["evaluation"]["unplaced"],sum(r["tests"] for r in (x.get("result") or {}).get("unplaced",[])),x["evaluation"]["status"]," | ".join(x["evaluation"].get("qualityFlags",[]))] for x in W])
part=[x for x in D if x["scope"]["kind"]=="part" and x["scenario"]=="ordinary-dense"]
packet=[x for x in part if x["input"]["requests"][0]["maxTests"]>0]
fullpack=sum(x["evaluation"]["tests"]==x["input"]["requests"][0]["maxTests"] for x in packet)
denseW=[x for x in W if x["scenario"] in ("ordinary-dense","target-volume-witness")]
lowStock=[x["id"] for x in denseW if len(x["evaluation"].get("daysAdded",[]))<5 and (x.get("result") or {}).get("unplaced")]
rules=lambda r:sum(len(v) for x in r for v in x["evaluation"]["checks"].values())
extra={"fullPartPackets":{"eligible":len(packet),"complete":fullpack},"denseWeekly":{"cases":len(denseW),"atLeast5Days":sum(len(x["evaluation"].get("daysAdded",[]))>=5 for x in denseW),"under5WithUnplacedStock":lowStock,"medianTests":statistics.median(x["evaluation"]["tests"] for x in denseW),"medianMinutes":statistics.median(x["evaluation"]["minutes"] for x in denseW),"maxWeeklyTests":max(x["evaluation"]["tests"] for x in W)},"hardRuleChecks":{"dense":rules(D),"smoke":rules(S)}}
(dest/"خلاصه-تکمیلی.json").write_text(json.dumps(extra,ensure_ascii=False,indent=2),encoding="utf-8")
def status(s):
    t=s["status"]
    return f'کامل معتبر: {t["COMPLETE_VALID"]}، جزئی معتبر: {t["PARTIAL_VALID"]}، ناممکنِ مورد انتظار: {t["EXPECTED_INFEASIBLE"]}، نقض/خطا: {t["FAIL"]}/{t["ERROR"]}'
q=ds["quality"]
lines=["# گزارش آزمون تخصصی موتور برنامه‌ساز سمپا", "",f"نسخه دقیق محصول: `{final}`", "",
"این بسته داده ساختگی و اجرای واقعی موتور را شامل می‌شود. هیچ داده دانش‌آموز واقعی استفاده نشده و این آزمایش، اثبات افزایش رتبه یا یادگیری در عمل نیست.", "",
"## ۶۰۰ پرونده متراکم اصلی", "",status(ds),"",f"۲۰۰ هفتگی، ۲۰۰ روزانه، ۲۰۰ تک‌پارت. {ds['totals']['added']} پارت جدید، {ds['totals']['minutes']} دقیقه جدید، {ds['totals']['tests']} تست جدید و {ds['totals']['unplaced']} مورد جا‌نگرفته.", "",
f"شاهدهای حجمِ مستقل: {q['targetWitnessCases']} مورد؛ بدون هشدار کیفیت {q['targetWitnessNoFlags']} مورد. هشدار کیفیت با نقض قطعی ظرفیت متفاوت است.", "",
f"برنامه‌های هفتگی متراکم مشمول: {len(denseW)}؛ حداقل ۵ روز دارای پیشنهاد: {extra['denseWeekly']['atLeast5Days']}؛ کمتر از ۵ روز همراه با موجودی باقی‌مانده: {len(lowStock)}. میانه تست هفتگی جدید {extra['denseWeekly']['medianTests']}، میانه دقیقه جدید {extra['denseWeekly']['medianMinutes']}.", "",
f"تک‌پارت‌های تستی استاندارد مستقل: {fullpack}/{len(packet)} بسته کامل.", "",
f"کنترل‌های مستقل قواعد سخت: {rules(D)}؛ زمان اجرای موتور مجموعاً {ds['runtime']['totalMs']/1000:.1f} ثانیه روی شاردهای جدا، نه زمان تجربه کاربری یا HTTP.", "",
"### هدف تست روزانه برآوردشده", "", "| سطح | روزهای دارای هدف | روزهای رسیده به حداقل | میانگین تست جدید | حداکثر |","|---|---:|---:|---:|---:|"]
for l,v in q["targetDailyByLevel"].items():
    lines.append(f"| { {'weak':'ضعیف','medium':'متوسط','strong':'قوی'}[l] } | {v['eligible']} | {v['reached']} | {v['averageTests']:.1f} | {v['maxTests']} |")
lines += ["","هدف حجمی نرم است. همه روزهای واجد هدف الزاماً ظرفیت یا موجودی لازم برای تحقق آن ندارند. موارد دارای شاهد مستقل محاسبه‌شده جداگانه بررسی شده‌اند.","","## پیوست آزمون مرزی ۶۰۰ برنامه","",status(ss),f"کنترل‌های مستقل: {rules(S)}.", "", "## آزمون‌های تکمیلی", "",f"رویداد و آزمون: {event['passed']}/{event['total']}. تداخل مدرسه و ساعت: {school['passed']}/{school['total']}. موعد موجودی تست: {deadline['passed']}/{deadline['total']}.", "", "## مقایسه نسخه‌ها",""]
for k,v in comparison.items():
    lines.append(f"- {k}: تطابق شناسه {v['sameIds']}/600، ورودی {v['sameInputHash']}/600، خروجی {v['sameOutputHash']}/600.")
lines += ["","## راهنمای استفاده","","- در پوشه 01 فایل index.html را باز کنید؛ جستجو و فیلتر وضعیت برای هر ۶۰۰ برنامه فعال است.","- cases.json همه ورودی‌ها، برنامه خروجی، دلایل و کنترل‌ها را دارد؛ cases.csv خلاصه هر پرونده است.","- fixture-manifest.json هش ورودی‌های ازپیش‌ثبت‌شده پیش از اجرای موتور را دارد.","- فایل‌های حجم روزانه و مرور هفتگی، محاسبات مستقل از خروجی خام هستند.","- پوشه 02 پیوست ۶۰۰ آزمون مرزی؛ پوشه 03 آزمون‌های اختصاصی رویداد و مدرسه.","","مدت‌های تست طبق سیاست آموزشی سمپا و منابع مصنوعی تأییدشده در آزمایش در نظر گرفته شده‌اند؛ استاندارد علمی قطعی برای همه دانش‌آموزان نیستند. منابع کتاب‌شناختی بررسی‌شده موقت‌اند و تأیید کامل و مستقل موضوعات چاپ جاری نیستند. تغییر ظرفیت براساس ویژگی‌های شخصیتی یا تشخیص پزشکی انجام نشده است.","","نتیجه کامل معتبر بیانگر تخصیص همه موجودی صریح همان پرونده است؛ نتیجه جزئی معتبر یعنی محدودیت‌ها رعایت شده‌اند اما بخشی از درخواست باقی مانده است. این دو یکی نیستند."]
(dest/"راهنمای-گزارش.md").write_text("\n".join(lines),encoding="utf-8")
zip_path=Path("Sampa-Study-600-Final.zip")
with zipfile.ZipFile(zip_path,"w",compression=zipfile.ZIP_DEFLATED,compresslevel=6) as z:
    for f in dest.rglob("*"):
        if f.is_file(): z.write(f,f.relative_to(dest))
print(json.dumps({"zipBytes":zip_path.stat().st_size,"final":final,"dense":ds["status"],"quality":q,"extra":extra,"comparison":{k:{kk:vv for kk,vv in v.items() if not kk.endswith("FlagCases")} for k,v in comparison.items()}},ensure_ascii=False))
