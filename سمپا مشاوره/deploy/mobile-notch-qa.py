import os,json,mimetypes
from pathlib import Path
from urllib.parse import urlparse,unquote
from playwright.sync_api import sync_playwright
ROOT=Path.cwd()/"dist"
OUT=Path("build/mobile-notch-qa");OUT.mkdir(exist_ok=True)
ORIGIN="https://notch-fixture.invalid"
record=json.loads(Path("deploy/notch-fixture.json").read_text())
student={"student":"fixture-student","coach":"fixture-coach","name":"دانش‌آموز نمونه","grade":"دوازدهم تجربی","goal":"کنکور","level":"متوسط","availability":"عصر","resources":"منابع نمونه","preferred":"","weekly":21,"dailyMinutes":180,"serviceState":"active"}
coach={"uid":"fixture-coach","name":"مشاور نمونه","bio":"نمونه","capacity":10,"active":True,"email":"fixture@example.invalid"}
results=[]
def geometry(p):
 return p.evaluate("""() => { const n=document.querySelector('.mobile-tabs'),a=document.querySelector('.body>aside'),b=n.querySelector(':scope>button[aria-current]'), icon=b?.querySelector('.mobileTabIcon'),r=n.getBoundingClientRect(), br=b?.getBoundingClientRect(),ir=icon?.getBoundingClientRect(),main=document.querySelector('main').getBoundingClientRect();const s=getComputedStyle(n),pseudo=getComputedStyle(n,'::before');return {nav:r.toJSON(),active:br?.toJSON(),icon:ir?.toJSON(),display:s.display,mask:pseudo.maskImage,notch:s.getPropertyValue('--nav-notch-x'),activeBackground:icon&&getComputedStyle(icon).backgroundColor,asideButtons:[...a.querySelectorAll(':scope>button')].filter(e=>e.getBoundingClientRect().width>0).length,main:main.toJSON(),overflow:document.documentElement.scrollWidth>innerWidth+1,visibleButtons:[...n.querySelectorAll(':scope>button')].map(e=>({label:e.textContent,width:e.getBoundingClientRect().width,height:e.getBoundingClientRect().height})),picker:!!a.querySelector('.navStudent')&&a.querySelector('.navStudent').getBoundingClientRect().width>0};}""")
with sync_playwright() as pw:
 browser=pw.chromium.launch(headless=True,args=["--no-sandbox","--disable-dev-shm-usage"])
 for label,w,h,role,dark,touch in [
  ("phone",390,844,"student",False,True),("compact",320,720,"student",True,True),
  ("tablet",820,1180,"student",False,True),("tablet-1024",1024,768,"student",True,True),
  ("tablet-large",1366,1024,"student",False,True),("laptop",1366,900,"student",False,False),
  ("coach-phone",390,844,"coach",False,True),("coach-768",768,1024,"coach",True,True),
  ("coach-tablet",1024,768,"coach",False,False),("coach-desktop",1366,900,"coach",True,False),
  ("phone-landscape",844,390,"student",False,True),("unassigned",390,844,"waiting",False,True)]:
  ctx=browser.new_context(viewport={"width":w,"height":h},has_touch=touch,is_mobile=touch,device_scale_factor=1,service_workers="block",reduced_motion="reduce")
  uid="fixture-coach" if role=="coach" else "fixture-student"
  ctx.add_init_script(f"sessionStorage.setItem('sampa.consult.token','fixture-only');localStorage.setItem('consult.theme','{'dark' if dark else 'light'}');")
  errors=[];unknown=[]
  def route(r):
   u=urlparse(r.request.url)
   if u.scheme+"://"+u.netloc!=ORIGIN: return r.abort()
   path=u.path
   def respond(v): r.fulfill(json=v)
   if path.startswith("/api/"):
    if r.request.method!="GET": return respond({"ok":True})
    if path=="/api/auth/me": return respond({"user":{"id":uid,"name":"مشاور نمونه" if role=="coach" else "دانش‌آموز نمونه","role":"coach" if role=="coach" else "user"}})
    if path=="/api/desk": return respond({"coach":coach if role=="coach" else None,"economy":False,"cases":[] if role=="waiting" else [student]})
    if path.startswith("/api/study/"): return respond(record)
    if path.endswith("/watch"): return r.fulfill(status=200,content_type="text/event-stream",body="")
    if path.startswith("/api/exams/"): return respond({"results":[],"files":[],"level":1})
    if path.startswith("/api/advisor/"): return respond({"eligible":False,"consented":False})
    if "pulse" in path or path=="/api/catalog": return respond([])
    if path=="/api/bridge/status": return respond({"enabled":False,"linked":False})
    if path=="/api/coaches": return respond([])
    unknown.append(path);return respond([])
   f=ROOT/("index.html" if path=="/" else unquote(path.lstrip("/")))
   if not f.is_file():return r.fulfill(status=404,body="not found")
   return r.fulfill(status=200,content_type=mimetypes.guess_type(str(f))[0] or "application/octet-stream",body=f.read_bytes())
  ctx.route("**/*",route)
  p=ctx.new_page();p.on("pageerror",lambda e:errors.append(str(e)))
  p.goto(ORIGIN+"/#/panel");p.locator("main#content").wait_for();p.evaluate("document.fonts.ready");p.wait_for_timeout(300)
  if role=="coach":
   p.locator(".roster .profileLink").first.click();p.locator(".studyHome .reportDesk").wait_for()
  g=geometry(p);compact=w<=1119 or touch and w<=1366
  print(label,"initial",json.dumps(g,ensure_ascii=False),flush=True)
  assert (g["display"]!="none")==compact,(label,g)
  assert not g["overflow"],(label,"overflow")
  nav=p.locator(".mobile-tabs")
  if compact:
   assert g["asideButtons"]==0,(label,g)
   assert abs(g["nav"]["bottom"]-h)<12 and "radial-gradient" in g["mask"],(label,g)
   assert all(b["height"]>=44 and b["width"]>=44 for b in g["visibleButtons"]),(label,g)
   assert g["activeBackground"]!="rgba(0, 0, 0, 0)",(label,g)
   assert abs(g["icon"]["x"]+g["icon"]["width"]/2-g["active"]["x"]-g["active"]["width"]/2)<1,(label,g)
   assert g["icon"]["y"]<g["nav"]["y"]+7,(label,g)
   if role=="coach": assert g["picker"],(label,"picker hidden")
  else: assert g["asideButtons"]>0,(label,g)
  p.screenshot(path=str(OUT/(label+"-home.png")),animations="disabled")
  if role!="waiting":
   menu=nav if compact else p.locator(".body aside")
   menu.get_by_role("button",name="گفت‌وگو",exact=True).click();p.locator(".conversation").wait_for()
   if compact:
    g=geometry(p)
    form=p.locator(".conversation .compose form").bounding_box()
    assert form and form["y"]+form["height"]<=g["nav"]["y"]+1,(label,"composer covered",form,g)
    more=nav.get_by_role("button",name="بیشتر",exact=True)
    more.click();nav.locator(".moreLinks").wait_for();p.screenshot(path=str(OUT/(label+"-more.png")),animations="disabled")
    p.keyboard.press("Escape");assert not nav.locator(".moreLinks").is_visible()
    more.click();nav.locator(".moreLinks").wait_for()
    target="آزمون" if role=="coach" else "پرونده"
    nav.locator(".moreLinks").get_by_role("button",name=target,exact=True).click()
    p.wait_for_function("(target) => document.querySelector('main#content')?.getAttribute('aria-label')===target",arg=target)
    assert more.get_attribute("aria-current")=="page",(label,"more selection not active")
    assert not nav.locator(".moreLinks").is_visible()
    nav.get_by_role("button",name="گفت‌وگو",exact=True).click();p.locator(".conversation").wait_for()
    # Check the CSS state in one synchronous task: a preceding route remount
    # can otherwise legitimately reset data-keyboard before Playwright's next call.
    assert p.evaluate("""() => {const root=document.documentElement,n=document.querySelector('.mobile-tabs');root.setAttribute('data-keyboard','');const hidden=getComputedStyle(n).display==='none';root.removeAttribute('data-keyboard');return hidden&&getComputedStyle(n).display!=='none';}"""),(label,"keyboard CSS state")
   p.screenshot(path=str(OUT/(label+"-chat.png")),animations="disabled")
   if role=="coach":
    menu.get_by_role("button",name="برنامه" if compact else "برنامه‌ساز",exact=True).click();p.locator(".planStudio").wait_for()
    p.wait_for_timeout(300)
    p.screenshot(path=str(OUT/(label+"-planner.png")),animations="disabled")
    if compact:
     g=geometry(p);assert g["asideButtons"]==0 and not g["overflow"],(label,g)
     p.locator(".planStudio").get_by_role("button",name="ابزارها",exact=True).click();p.locator("dialog.planDrawer[open]").wait_for()
     p.wait_for_timeout(400);d=p.locator("dialog.planDrawer[open]").bounding_box();g=geometry(p)
     print(label,"drawer",d,g["nav"],flush=True)
     if w>=820: assert g["nav"]["x"]>=d["x"]+d["width"]-1,(label,"dock covers nav",d,g)
     p.screenshot(path=str(OUT/(label+"-drawer.png")),animations="disabled")
     p.locator("dialog.planDrawer[open]").get_by_role("button",name="بستن",exact=True).click()
  assert not errors,(label,errors)
  results.append({"name":label,"width":w,"height":h,"compact":compact,"errors":errors,"unknown":unknown})
  ctx.close()
 browser.close()
(OUT/"results.json").write_text(json.dumps(results,ensure_ascii=False,indent=2))
print("PASS",len(results),flush=True)
