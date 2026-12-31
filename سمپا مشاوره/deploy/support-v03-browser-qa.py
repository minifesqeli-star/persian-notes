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
CASE=json.loads((OUT/"case-fixture.json").read_text()) if (OUT/"case-fixture.json").is_file() else {"current":None,"versions":[],"draft":None,"events":[],"reports":[],"templates":[],"planStatus":"waiting"}
QUESTION="وقتی دانلود PDF برنامه رو می‌زنم، فایل دانلود نمی‌شه."
ANSWER="سلام! برنامه رو باز کن و دوباره روی دانلود PDF بزن."
def head(page,title=None):
 arrow=page.locator(".desk > header .sampa-page-back")
 arrow.wait_for()
 assert arrow.count()==1
 if title:assert page.locator(".sampa-page-title").inner_text()==title
 geo=page.evaluate("""() => {let h=document.querySelector('.desk > header'),a=h.querySelector('.sampa-page-back'),t=h.querySelector('.sampa-page-title'),r=a.getBoundingClientRect(),tr=t.getBoundingClientRect(),hr=h.getBoundingClientRect(),c=getComputedStyle(a);let controls=[...h.querySelectorAll(':scope > .row:not(.brandLine) > :is(.icon,.account)')].filter(e=>e.getClientRects().length).map(e=>e.getBoundingClientRect());return {width:r.width,height:r.height,right:r.right,edge:hr.right,titleRight:tr.right,arrowLeft:r.left,center:r.top+r.height/2,controlCenters:controls.map(x=>x.top+x.height/2),titleLeft:tr.left,controlsRight:Math.max(0,...controls.map(x=>x.right)),background:c.backgroundColor,border:c.borderTopWidth,shadow:c.boxShadow,radius:c.borderRadius,overflow:document.documentElement.scrollWidth>innerWidth+1}}""")
 assert geo["width"]>=44 and geo["height"]>=44 and abs(geo["right"]-geo["edge"])<20,geo
 assert geo["titleRight"]<=geo["arrowLeft"]+1 and geo["titleLeft"]>=geo["controlsRight"]-1,geo
 assert all(abs(n-geo["center"])<2 for n in geo["controlCenters"]),geo
 assert geo["background"]=="rgba(0, 0, 0, 0)" and geo["border"]=="0px" and geo["shadow"]=="none" and geo["radius"]=="0px",geo
 assert not geo["overflow"],geo
 # State transitions can restore focus to the prior field after the new title mounts.
 # Wait for the settled frame, then verify actual keyboard reachability (not an
 # assumed one-step round trip through every contextual control).
 page.evaluate("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
 arrow.focus()
 owns_focus="document.activeElement===document.querySelector('.sampa-page-back')"
 assert page.evaluate(owns_focus)
 page.keyboard.press("Tab")
 for _ in range(30):
  if page.evaluate(owns_focus):break
  page.keyboard.press("Shift+Tab")
 assert page.evaluate(owns_focus),page.evaluate("document.activeElement?.outerHTML.slice(0,400)")
 assert page.evaluate("getComputedStyle(document.activeElement).outlineStyle")!="none"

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
   if path.startswith('/api/study/'):return out(CASE["current"] if "/history/" in path else CASE)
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
 if width>767:
  page.locator('aside button[aria-label="پشتیبانی"]').click()
  page.locator(".support03-back").wait_for()
  assert page.locator(".desk > header .brand").is_visible()
  assert page.locator(".sampa-page-back").count()==0
  page.locator(".support03-back").click()
  page.locator('.settingsCenterRow[data-route="پشتیبانی"]').wait_for()
  assert errors==[] and unknown==[],(name,errors,unknown)
  ctx.close();print("PASS",name);return name
 if large:page.add_style_tag(content="html{font-size:200%!important}")
 if locked:
  assert page.locator(".phoneCapsuleNav").count()==0
  page.locator(".lockedSupportEntry button").click()
 else:
  page.locator('.phoneCapsuleNav [data-route="بیشتر"]').click()
  page.locator('.settingsCenterRow[data-route="پشتیبانی"] .settingsCenterValue').wait_for()
  page.locator('.settingsCenterRow[data-route="پشتیبانی"]').click()
 def geo(stage):
  head(page,{"list":"پشتیبانی","new":"سؤال جدید","detail":"دانلود برنامه PDF"}.get(stage))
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
 page.locator(".sampa-page-back").click()
 page.get_by_role("button",name="سؤال جدید",exact=True).click()
 page.locator("#support03-question").fill(QUESTION)
 page.locator(".sampa-page-back").click()
 page.get_by_role("dialog").get_by_role("button",name="انصراف",exact=True).click()
 assert page.locator("#support03-question").input_value()==QUESTION
 page.get_by_label(re.compile("اجازه پاسخ از تلگرام مدیریت")).check()
 geo("new")
 page.get_by_role("button",name="ارسال به پشتیبانی").click()
 page.get_by_text("خطای نمونه برای آزمون تکرار").wait_for()
 page.get_by_role("button",name="ارسال به پشتیبانی").click()
 page.locator(".support03-detail").wait_for()
 page.get_by_role("textbox",name="پاسخ",exact=True).fill("هنوز برطرف نشده.")
 page.get_by_role("button",name="ارسال پاسخ",exact=True).click()
 page.get_by_text("هنوز برطرف نشده.",exact=True).wait_for()
 page.locator(".sampa-page-back").click()
 page.locator("section.support03.support03-list").wait_for()
 page.locator(".sampa-page-back").click()
 if locked:
  page.locator(".lockedSupportEntry button").wait_for()
  assert page.locator(".phoneCapsuleNav").count()==0
 else:
  page.locator('.settingsCenterRow[data-route="پشتیبانی"]').wait_for()
  assert page.locator(".sampa-page-back").count()==0
  for route,title in [("ظاهر و دسترسی‌پذیری","ظاهر و دسترسی‌پذیری"),("اعلان‌ها","اعلان‌ها"),("حریم خصوصی","حریم خصوصی")]:
   page.get_by_role("button",name=route,exact=True).click()
   head(page,title)
   if route=="حریم خصوصی":
    for request in ["درخواست اصلاح اطلاعات","درخواست حذف اطلاعات"]:
     page.get_by_role("button",name=request,exact=True).click()
     head(page,request);page.locator(".sampa-page-back").click();head(page,title)
   page.locator(".sampa-page-back").click()
   page.locator('.settingsCenterRow[data-route="پشتیبانی"]').wait_for()
  assert page.locator(".sampa-page-back").count()==0
  # The underlying route is preserved while settings is open. Changing tabs must
  # clear stale back registrations; the real nav drives every journey.
  nav=page.locator(".phoneCapsuleNav")
  if CASE["current"] and not large:
   if coach:
    nav.locator('[data-route="دانش‌آموزان"]').click()
    page.locator("button.profileLink").first.click()
    head(page,"پرونده دانش‌آموز")
    for title in ["گزارش مطالعه","عملکرد درس‌ها","مشخصات و ظرفیت","نسخه‌های برنامه","پیگیری فعالیت‌ها"]:
     page.locator('.cc-linkrow[data-cc-focus="'+title+'"]').click();head(page,title)
     if title=="نسخه‌های برنامه":
      page.locator(".cc-content[data-view=history] button").filter(has_text="برنامهٔ هفتگی نمونه").first.click()
      head(page,"نسخه برنامه");page.locator(".sampa-page-back").click();head(page,title)
     page.locator(".sampa-page-back").click();head(page,"پرونده دانش‌آموز")
    page.locator(".sampa-page-back").click();page.locator("button.profileLink").first.wait_for()
    assert page.locator(".sampa-page-back").count()==0
   else:
    nav.locator('[data-route="برنامه"]').click()
    page.get_by_role("button",name="مشاهدهٔ برنامه").click();head(page,"برنامهٔ هفتگی نمونه")
    page.locator(".sampa-page-back").click();page.get_by_role("button",name="مشاهدهٔ برنامه").wait_for()
    assert page.locator(".sampa-page-back").count()==0
    if width<=480:
     nav.locator('[data-route="خانه"]').click()
     page.get_by_role("tab",name="گزارش و روند").click()
     for title,header in [("گزارش‌ها","گزارش مطالعه"),("پیگیری فعالیت‌ها","پیگیری فعالیت‌ها"),("عملکرد درس‌ها","عملکرد درس‌ها"),("تاریخچه برنامه","تاریخچه برنامه")]:
      page.locator(".phoneHubLinks").get_by_role("button",name=title,exact=True).click();head(page,header)
      if title=="تاریخچه برنامه":
       page.locator(".mh-version-list button").first.click();head(page,"جزئیات نسخه")
       page.locator(".sampa-page-back").click();head(page,header)
      page.locator(".sampa-page-back").click();page.locator(".phoneHubLinks").wait_for()
     nav.locator('[data-route="آزمون"]').click()
     page.get_by_role("button",name="پاسخ‌نامه",exact=True).click();head(page,"ثبت پاسخ‌نامه")
     page.locator(".sampa-page-back").click();page.locator(".studentExamResults").wait_for()
   nav.locator('[data-route="گفت‌وگو"]').click()
   page.get_by_role("button",name="فایل‌ها",exact=True).click();head(page,"فایل‌ها")
   page.locator(".sampa-page-back").click()
   page.get_by_role("button",name="جست‌وجو",exact=True).click();head(page,"جست‌وجو")
   page.locator(".sampa-page-back").click()
   page.get_by_role("button",name="جست‌وجو",exact=True).wait_for()
   assert page.locator(".sampa-page-back").count()==0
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
 head(p)
 p.locator('.support03-admin .support03-item').first.click()
 # The list preview contains the same exact text while the asynchronous detail GET is pending.
 # Wait for the actual detail thread, not the matching list preview.
 thread=p.locator(".support03-admin .support03-thread")
 thread.get_by_text(tech,exact=True).wait_for()
 head(p,"مشکل فنی")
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
 p.locator(".sampa-page-back").click()
 p.locator(".support03-admin .support03-item").first.wait_for()
 head(p)
 p.locator(".sampa-page-back").click()
 p.locator(".adminToolList").wait_for()
 assert p.locator(".sampa-page-back").count()==0
 p.screenshot(path=str(OUT/(name+".png")),animations="disabled",full_page=True)
 assert errors==[],errors
 assert unknown==[],unknown
 ctx.close();print("PASS",name);return name

with sync_playwright() as pw:
 import traceback
 browser=pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH","/usr/bin/chromium"),args=["--no-sandbox","--disable-dev-shm-usage"])
 scenarios=[lambda:run(browser,390,False),lambda:run(browser,320,True,coach=True),lambda:run(browser,547,False),lambda:run(browser,767,False),lambda:run(browser,390,True,locked=True),lambda:run(browser,320,False,large=True),lambda:run(browser,1366,False),lambda:run_admin(browser)]
 results=[];failures=[]
 for i,scenario in enumerate(scenarios):
  try:results.append(scenario())
  except Exception:
   error=traceback.format_exc();failures.append({"scenario":i,"trace":error});print(error)
   for ctx in list(browser.contexts):
    for p in ctx.pages:
     try:p.screenshot(path=str(OUT/f"failure-{i}.png"),animations="disabled",full_page=True)
     except Exception:pass
    ctx.close()
 browser.close()
 (OUT/"report.json").write_text(json.dumps({"passed":results,"failures":failures}))
 assert not failures,f"{len(failures)} real browser journeys failed"
