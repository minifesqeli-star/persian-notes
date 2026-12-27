import json,mimetypes
from pathlib import Path
from urllib.parse import urlparse,unquote
from playwright.sync_api import sync_playwright
ROOT=Path.cwd()/"dist"
OUT=Path("build/avatar-settings-qa");OUT.mkdir(parents=True,exist_ok=True)
ORIGIN="https://avatar-settings-fixture.invalid"
record=json.loads(Path("deploy/avatar-settings-fixture.json").read_text())
student={"student":"fixture-student","coach":"fixture-coach","name":"دانش‌آموز نمونه","grade":"دوازدهم تجربی","goal":"کنکور","level":"متوسط","availability":"عصر","resources":"منابع نمونه","preferred":"","weekly":21,"dailyMinutes":180,"serviceState":"active"}
coach={"uid":"fixture-coach","name":"مشاور نمونه","bio":"نمونه","capacity":10,"active":True,"email":"advisor@example.invalid"}
results=[]
def geometry(p):
 return p.evaluate("""() => { const menu=document.querySelector('.accountMenu'),field=menu.querySelector('.accountAvatarPreference'),label=field.querySelector('span'),select=field.querySelector('select'),r=document.createRange();r.selectNodeContents(label);const f=field.getBoundingClientRect(), l=label.getBoundingClientRect(),s=select.getBoundingClientRect(),m=menu.getBoundingClientRect();return {field:f.toJSON(),label:l.toJSON(),select:s.toJSON(),menu:m.toJSON(),lines:[...r.getClientRects()].filter(a=>a.width>0).map(a=>a.toJSON()),display:getComputedStyle(field).display,wordBreak:getComputedStyle(label).wordBreak,overflow:menu.scrollWidth>menu.clientWidth+1,documentOverflow:document.documentElement.scrollWidth>innerWidth+1};}""")
with sync_playwright() as pw:
 browser=pw.chromium.launch(headless=True,args=["--no-sandbox","--disable-dev-shm-usage"])
 for label,w,h,role,dark,readable,custom in [
 ("compact",320,720,"coach",False,False,False),("phone",390,844,"student",False,False,False),
 ("reported-width",407,785,"coach",False,False,False),("phone-dark",390,844,"coach",True,False,False),
 ("large-text",320,720,"student",True,True,False),("tablet",768,1024,"coach",False,False,False),
 ("tablet-dark",1024,768,"student",True,False,False),("desktop",1366,900,"coach",False,False,False),
 ("custom-portrait",390,844,"coach",False,False,True)]:
  ctx=browser.new_context(viewport={"width":w,"height":h},has_touch=w<=1024,is_mobile=w<=1024,service_workers="block",reduced_motion="reduce")
  uid="fixture-coach" if role=="coach" else "fixture-student";who="example@example.invalid"
  avatar={"enabled":True,"preference":"boy","path":"/avatars/clay-boy-01.webp"}
  current_coach={**coach,**({"publicProfile":{"photoPath":"/coaches/fixture.png"}} if custom else {})}
  ctx.add_init_script(f"sessionStorage.setItem('sampa.consult.token','fixture-only');localStorage.setItem('consult.theme','{'dark' if dark else 'light'}');localStorage.setItem('consult.readable','{'true' if readable else 'false'}');")
  errors=[];writes=[]
  def route(r):
   u=urlparse(r.request.url)
   if u.scheme+"://"+u.netloc!=ORIGIN: return r.abort()
   path=u.path
   def respond(v): r.fulfill(json=v)
   if path.startswith("/api/"):
    if path=="/api/account-avatar" and r.request.method=="POST":
     pref=r.request.post_data_json["preference"];writes.append(pref);avatar.update({"preference":pref,"path":f"/avatars/clay-{pref}-01.webp" if pref!="none" else None});return respond(avatar)
    if r.request.method!="GET": return respond({"ok":True})
    if path=="/api/auth/me": return respond({"user":{"id":uid,"name":who,"role":"coach" if role=="coach" else "user"}})
    if path=="/api/desk": return respond({"coach":current_coach if role=="coach" else None,"economy":False,"cases":[student],"avatar":avatar})
    if path.startswith("/api/study/"): return respond(record)
    if path.endswith("/watch"): return r.fulfill(status=200,content_type="text/event-stream",body="")
    if path.startswith("/api/exams/"): return respond({"results":[],"files":[],"level":1})
    if path.startswith("/api/advisor/"): return respond({"eligible":False,"consented":False})
    if path=="/api/bridge/status": return respond({"enabled":False,"linked":False})
    return respond([])
   f=ROOT/("index.html" if path=="/" else unquote(path.lstrip("/")))
   if not f.is_file():return r.fulfill(status=404,body="not found")
   return r.fulfill(status=200,content_type=mimetypes.guess_type(str(f))[0] or "application/octet-stream",body=f.read_bytes())
  ctx.route("**/*",route)
  p=ctx.new_page();p.on("pageerror",lambda e:errors.append(str(e)))
  p.goto(ORIGIN+"/#/panel");p.locator("main#content").wait_for();p.evaluate("document.fonts.ready")
  p.locator(".desk > header .account").click();menu=p.locator(".accountMenu");menu.wait_for()
  field=menu.locator(".accountAvatarPreference")
  if custom:
   assert field.count()==0 and menu.get_by_role("combobox",name="ظاهر آواتار").count()==0
  else:
   field.wait_for();p.wait_for_timeout(100)
   g=geometry(p);print(label,json.dumps(g,ensure_ascii=False),flush=True)
   assert g["display"]=="grid" and g["wordBreak"]=="normal" and not g["overflow"] and not g["documentOverflow"],(label,g)
   assert len(g["lines"])==1 and g["lines"][0]["width"]>45,(label,"label wraps or collapses",g)
   assert g["select"]["y"]>=g["label"]["bottom"]+3 and g["select"]["height"]>=44 and g["select"]["width"]>=g["field"]["width"]-27,(label,g)
   assert g["field"]["height"]<=145 and g["select"]["right"]<=g["field"]["right"]+1,(label,g)
   selector=field.locator("select");assert selector.input_value()=="boy"
   selector.select_option("girl");p.wait_for_function("() => document.querySelector('.accountAvatarPreference select')?.value==='girl'")
   p.wait_for_function("() => document.querySelector('.accountMenu .accountInfo img')?.getAttribute('src')?.includes('clay-girl-01.webp')")
   assert writes==["girl"],(label,writes)
   p.screenshot(path=str(OUT/(label+"-saved.png")),animations="disabled")
   selector.select_option("none");p.wait_for_function("() => document.querySelector('.accountAvatarPreference select')?.value==='none'")
   assert writes==["girl","none"],(label,writes)
   assert len(geometry(p)["lines"])==1
  p.screenshot(path=str(OUT/(label+".png")),animations="disabled")
  assert menu.get_by_text("نوشته‌های درشت‌تر",exact=True).is_visible()
  assert not errors,(label,errors)
  p.keyboard.press("Escape");assert not menu.is_visible()
  results.append({"name":label,"width":w,"dark":dark,"custom":custom,"writes":writes,"errors":errors})
  ctx.close()
 browser.close()
(OUT/"results.json").write_text(json.dumps(results,ensure_ascii=False,indent=2))
print("PASS",len(results),flush=True)
