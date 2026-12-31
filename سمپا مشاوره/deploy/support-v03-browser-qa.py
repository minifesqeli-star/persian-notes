"""Offline Chromium checks against the actual built authenticated panel. Synthetic fixtures only."""
import json, mimetypes, os, re, sys, uuid
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
ROOT=Path(sys.argv[1] if len(sys.argv)>1 else 'dist').resolve()
OUT=Path(os.environ.get('SUPPORT_QA_OUT','build/support-v03-qa'))
OUT.mkdir(parents=True,exist_ok=True)
ORIGIN="https://support-fixture.invalid"
STAMP=datetime.now(timezone.utc).isoformat()
STUDENT={"student":"111111111111111111111111","coach":"222222222222222222222222","name":"دانش‌آموز نمونه","grade":"دوازدهم تجربی","goal":"کنکور","level":"متوسط","availability":"عصر","resources":"نمونه","preferred":"","weekly":21,"dailyMinutes":180,"serviceState":"active"}
CASE={"current":None,"versions":[],"draft":None,"events":[],"reports":[],"templates":[],"planStatus":"waiting"}
QUESTION="وقتی دانلود PDF برنامه رو می‌زنم، فایل دانلود نمی‌شه."
ANSWER="سلام! برنامه رو باز کن و دوباره روی دانلود PDF بزن."
def run(browser,width,dark,coach=False,locked=False,large=False):
 name=f'{width}-{"dark" if dark else "light"}-{"coach" if coach else "student"}-{"locked" if locked else "active"}-{"large" if large else "normal"}'
 ctx=browser.new_context(viewport={"width":width,"height":844},has_touch=width<=767,reduced_motion="reduce",service_workers="block")
 ctx.add_init_script(f"sessionStorage.setItem('sampa.consult.token','synthetic-only');localStorage.setItem('consult.theme','{'dark' if dark else 'light'}');globalThis.__name=function(fn){{return fn}};")
 page=ctx.new_page()
 errors=[];unknown=[];calls=[];page.on("pageerror",lambda e: errors.append(str(e)))
 old_id=str(uuid.uuid4()); new_id=str(uuid.uuid4())
 def ticket(id,subject,status,messages,unread=0):
  return {"id":id,"category":"technical","subject":subject,"status":status,"createdAt":STAMP,"updatedAt":STAMP,"version":len(messages),"readVersion":len(messages)-unread,"unreadCount":unread,"preview":messages[-1]["text"],"lastDirection":messages[-1]["direction"],"messages":messages}
 def message(text,direction,version):return {"id":str(uuid.uuid4()),"direction":direction,"text":text,"at":STAMP,"version":version}
 rows=[ticket(old_id,"دانلود برنامه PDF","waiting",[message(QUESTION,"user",1),message(ANSWER,"support",2)],1)]
 idem={};fail_once=True
 def route(r):
  nonlocal fail_once
  u=urlparse(r.request.url)
  if u.scheme+"://"+u.netloc!=ORIGIN:return r.abort()
  def out(v,status=200):return r.fulfill(status=status,content_type="application/json",body=json.dumps(v,ensure_ascii=False))
  path=u.path;method=r.request.method
  if path.startswith('/api/'):
   if path=="/api/auth/me":return out({"user":{"id":STUDENT["coach"] if coach else STUDENT["student"],"name":"مشاور نمونه" if coach else STUDENT["name"],"role":"user"}})
   if path=="/api/desk":return out({"coach":{"uid":STUDENT["coach"],"name":"مشاور نمونه","active":True} if coach else None,"cases":[STUDENT],"economy":False,"serviceEndsAt":None if locked else 9999999999999,"avatar":{"enabled":True,"path":"/avatars/clay-boy-01.webp","preference":"boy"}})
   if path=="/api/student-access":return out({"endsAt":None if locked else 9999999999999})
   if path.endswith('/watch'):return r.fulfill(status=200,content_type="text/event-stream",body="")
   if path.startswith('/api/study/'):return out(CASE)
   if path in ["/api/catalog","/api/pulse","/api/service","/api/coaches"]:return out([])
   if path=="/api/billing":return out({"offers":[],"orders":[],"level":0,"on":True})
   if path.startswith("/api/advisor/"):return out({"eligible":False,"available":False})
   if path.startswith("/api/exams/"):return out({"results":[],"files":[],"level":1})
   if path=="/api/bridge/status":return out({"enabled":False,"linked":False})
   if path=="/api/native-push/status":return out({"enabled":False})
   if path=="/api/native-push/announcements":return out({"rows":[]})
   if path=="/api/account-notifications":return out({"messages":True,"study":True,"meetings":True,"exams":True,"renewals":True,"preview":False})
   if path=="/api/support-v03/status":return out({"available":True,"telegramRelayAvailable":True})
   base="/api/support-v03/tickets"
   if path==base and method=="GET":return out({"tickets":[{k:v for k,v in x.items() if k!="messages"} for x in rows],"nextCursor":None,"unreadTotal":sum(x["unreadCount"] for x in rows)})
   if path==base and method=="POST":
    body=r.request.post_data_json;calls.append(body)
    assert body["category"]=="technical" and body["text"]==QUESTION and body["telegramConsent"] is True
    assert re.fullmatch(r"[a-f0-9]{32}",body["requestId"])
    if fail_once:fail_once=False;return out({"error":"خطای نمونه برای آزمون تکرار"},503)
    assert calls[-1]==calls[-2],"retry must preserve exact idempotency key"
    t=ticket(new_id,"مشکل فنی","open",[message(QUESTION,"user",1)])
    rows.insert(0,t);return out({"ticket":t,"replayed":False})
   if path.startswith(base+"/"):
    pieces=path.removeprefix(base+"/").split("/")
    item=next((x for x in rows if x["id"]==pieces[0]),None)
    if not item:return out({"error":"not found"},404)
    if method=="GET":return out({"ticket":item})
    b=r.request.post_data_json
    if pieces[-1]=="read":
     assert b["throughVersion"]==item["version"]
     item["unreadCount"]=0;item["readVersion"]=item["version"];return out({"ticket":item})
    if pieces[-1]=="followup":
     assert b["text"]=="هنوز برطرف نشده." and b["telegramConsent"] is False
     item["messages"].append(message(b["text"],"user",item["version"]+1));item["version"]+=1;item["status"]="open";return out({"ticket":item})
   unknown.append(path);return out([])
  if method!="GET":return r.abort()
  f=(ROOT/("index.html" if path=="/" else path.lstrip("/"))).resolve()
  if not f.is_relative_to(ROOT) or not f.is_file():return r.fulfill(status=404,body="not found")
  return r.fulfill(status=200,content_type=mimetypes.guess_type(str(f))[0] or "application/octet-stream",body=f.read_bytes())
 ctx.route("**/*",route)
 page.goto(ORIGIN+"/#/panel");page.locator("main#content").wait_for()
 if large:page.add_style_tag(content="html{font-size:200%!important}")
 if locked:
  assert page.locator(".phoneCapsuleNav").count()==0
  page.locator(".lockedSupportEntry button").click()
 else:
  page.locator('.phoneCapsuleNav [data-route="بیشتر"]').click()
  page.locator('.settingsCenterRow[data-route="پشتیبانی"] .settingsCenterValue').wait_for()
  page.locator('.settingsCenterRow[data-route="پشتیبانی"]').click()
 def geo(stage):
  result=page.evaluate("""() => ({overflow:document.documentElement.scrollWidth>innerWidth+1,visibleWorkspace:!!document.querySelector("#content")?.getClientRects().length,targets:[...document.querySelectorAll(".support03 button")].filter(e=>e.getClientRects().length).map(e=>({w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height}))})""")
  assert not result["overflow"],(name,stage,result)
  assert not result["visibleWorkspace"],(name,stage,result)
  assert all(t["h"]>=43.5 and t["w"]>=43.5 for t in result["targets"]),(name,stage,result)
  page.screenshot(path=str(OUT/(name+"-"+stage+".png")),animations="disabled",full_page=True)
 page.locator(".support03-list .support03-item").first.wait_for()
 geo("list")
 page.get_by_role("button",name="پاسخ داده‌شده",exact=True).click()
 page.locator(".support03-item").first.click()
 page.get_by_text(ANSWER,exact=True).wait_for()
 geo("detail")
 page.locator(".support03-back").click()
 page.get_by_role("button",name="سؤال جدید",exact=True).click()
 page.locator("#support03-question").fill(QUESTION)
 page.get_by_label(re.compile("اجازه پاسخ از تلگرام مدیریت")).check()
 geo("new")
 page.get_by_role("button",name="ارسال به پشتیبانی").click()
 page.get_by_text("خطای نمونه برای آزمون تکرار").wait_for()
 page.get_by_role("button",name="ارسال به پشتیبانی").click()
 page.locator(".support03-detail").wait_for()
 page.get_by_role("textbox",name="پاسخ",exact=True).fill("هنوز برطرف نشده.")
 page.get_by_role("button",name="ارسال پاسخ",exact=True).click()
 page.get_by_text("هنوز برطرف نشده.",exact=True).wait_for()
 page.locator(".support03-back").click()
 page.locator("section.support03.support03-list").wait_for()
 page.locator(".support03-back").click()
 if locked:
  page.locator(".lockedSupportEntry button").wait_for()
  assert page.locator(".phoneCapsuleNav").count()==0
 else:page.locator('.settingsCenterRow[data-route="پشتیبانی"]').wait_for()
 assert errors==[],(name,errors)
 assert unknown==[],(name,unknown)
 ctx.close()
 print("PASS",name)
 return name
def run_admin(browser):
 name="390-admin-exact-approval"
 ctx=browser.new_context(viewport={"width":390,"height":844},has_touch=True,reduced_motion="reduce",service_workers="block")
 ctx.add_init_script("sessionStorage.setItem('sampa.consult.token','synthetic-only');globalThis.__name=function(fn){return fn};")
 p=ctx.new_page(); errors=[];unknown=[];calls=[];p.on("pageerror",lambda e: errors.append(str(e)))
 tid=str(uuid.uuid4());eid=str(uuid.uuid4());other=str(uuid.uuid4())
 review_token="9999999999999."+"a"*64
 approved=False
 tech="یک ابزار عادی در رابط آزمایشی درست نمایش داده نمی‌شود."
 def item():
  return {"id":tid,"category":"technical","subject":"مشکل فنی","status":"open","createdAt":STAMP,"updatedAt":STAMP,"version":2,"readVersion":0,"unreadCount":0,"preview":tech,"lastDirection":"user","role":"student","messages":[{"id":eid,"direction":"user","text":tech,"at":STAMP,"version":1,"telegramApproval":{"eligible":True,"approved":approved,"autoAllowed":False,"bound":True,"canApprove":not approved,**({} if approved else {"reviewToken":review_token})}},{"id":other,"direction":"user","text":"پیام نمونه بدون مجوز","at":STAMP,"version":2,"telegramApproval":{"eligible":False,"approved":False,"autoAllowed":False,"bound":True,"canApprove":False}}]}
 def route(r):
  nonlocal approved
  u=urlparse(r.request.url)
  if u.scheme+"://"+u.netloc!=ORIGIN:return r.abort()
  def out(v,status=200):return r.fulfill(status=status,content_type="application/json",body=json.dumps(v,ensure_ascii=False))
  path=u.path;method=r.request.method
  if path.startswith("/api/"):
   if path=="/api/auth/me":return out({"user":{"id":"333333333333333333333333","name":"مدیر نمونه","role":"admin"}})
   if path=="/api/desk":return out({"economy":False,"cases":[],"coach":None})
   if path=="/api/auth/admin-session":return out({"verified":True,"configured":True,"remaining":300})
   if path=="/api/admin/overview":return out({"coaches":[],"cases":[],"registeredAccounts":[],"publishedPlanCases":0})
   if path=="/api/admin/finance":return out({"orders":[],"offers":[]})
   if path=="/api/admin/insights":return out([0,0,0,0,0,0,0])
   if path=="/api/admin/office":return out({"costs":[],"coupons":[],"logs":[],"tickets":[],"plans":[],"reviews":[],"times":{},"monthly":[],"expenses":[]})
   if path=="/api/pulse":return out([])
   base="/api/admin/support-v03/tickets"
   if path==base:return out({"tickets":[{k:v for k,v in item().items() if k!="messages"}],"nextCursor":None})
   if path==base+"/"+tid and method=="GET":return out({"ticket":item()})
   if path==base+"/"+tid+"/telegram-approve" and method=="POST":
    b=r.request.post_data_json;calls.append(b)
    assert b=={"eventId":eid,"expectedVersion":2,"reviewToken":review_token,"confirm":True},b
    approved=True;return out({"ticket":item(),"replayed":False})
   unknown.append(path);return out([])
  if method!="GET":return r.abort()
  f=(ROOT/("index.html" if path=="/" else path.lstrip("/"))).resolve()
  if not f.is_relative_to(ROOT) or not f.is_file():return r.fulfill(status=404,body="not found")
  return r.fulfill(status=200,content_type=mimetypes.guess_type(str(f))[0] or "application/octet-stream",body=f.read_bytes())
 ctx.route("**/*",route)
 p.goto(ORIGIN+"/#/panel");p.locator(".adminDesk .admin").wait_for()
 p.locator('.adminCapsule button[aria-label="ابزارهای مدیریت"]').click()
 p.locator('.adminToolList button[data-tool="support"]').click()
 p.locator('.support03-admin .support03-item').first.click()
 # The list preview contains the same exact text while the asynchronous detail GET is pending.
 # Wait for the actual detail thread, not the matching list preview.
 thread=p.locator(".support03-admin .support03-thread")
 thread.get_by_text(tech,exact=True).wait_for()
 assert thread.locator("article").count()==2
 button=thread.get_by_role("button",name="فعال کردن پاسخ از تلگرام",exact=True)
 button.wait_for(state="visible")
 assert button.count()==1
 assert button.locator("xpath=..").get_by_text(tech,exact=True).count()==1
 assert thread.locator("article").filter(has_text="پیام نمونه بدون مجوز").get_by_role("button",name="فعال کردن پاسخ از تلگرام",exact=True).count()==0
 button.click();p.get_by_role("dialog").get_by_role("button",name="انصراف",exact=True).click();assert calls==[]
 button.click();p.get_by_role("dialog").get_by_role("button",name="تأیید",exact=True).click()
 p.get_by_text("امکان پاسخ به همین اعلان فعال شد.",exact=True).wait_for()
 assert button.count()==0 and len(calls)==1
 assert p.get_by_text("پاسخ از تلگرام مجاز است.",exact=True).is_visible()
 assert not p.evaluate("document.documentElement.scrollWidth>innerWidth+1")
 p.screenshot(path=str(OUT/(name+".png")),animations="disabled",full_page=True)
 assert errors==[],errors
 assert unknown==[],unknown
 ctx.close();print("PASS",name);return name

with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH","/usr/bin/chromium"),args=["--no-sandbox","--disable-dev-shm-usage"])
 results=[run(browser,390,False),run(browser,320,True,coach=True),run(browser,767,False),run(browser,390,True,locked=True),run(browser,320,False,large=True),run_admin(browser)]
 browser.close()
 (OUT/"report.json").write_text(json.dumps(results))
