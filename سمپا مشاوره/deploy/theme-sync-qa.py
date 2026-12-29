"""Read-only built UI theme path, including real browser cross-tab storage events."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from urllib.parse import urlparse,unquote
import mimetypes,os,sys
ROOT=Path(sys.argv[1] if len(sys.argv)>1 else 'dist').resolve()
ORIGIN='https://sampa-theme-fixture.invalid'
def dark(p,expected):
 p.wait_for_function("(expected)=>document.documentElement.classList.contains('dark')===expected",arg=expected)
 assert p.evaluate("document.documentElement.classList.contains('dark')")==expected
def pref(p,value):
 assert p.evaluate("localStorage.getItem('consult.theme')")==value
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('PLAYWRIGHT_CHROMIUM_PATH','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--single-process','--no-zygote','--disable-gpu','--disable-software-rasterizer','--use-gl=disabled','--disable-vulkan','--disable-gpu-compositing'])
 c=b.new_context(viewport={'width':390,'height':844},color_scheme='light',service_workers='block',has_touch=True,is_mobile=True)
 errors=[]
 def route(r):
  u=urlparse(r.request.url)
  if u.scheme+'://'+u.netloc!=ORIGIN or r.request.method!='GET':return r.abort()
  if u.path.startswith('/api/'):
   return r.fulfill(json={'phoneVerification':True,'emailVerification':True,'consultDeferredName':True} if u.path=='/api/auth/features' else {})
  f=(ROOT/(unquote(u.path.lstrip('/')) or 'index.html')).resolve()
  if ROOT not in f.parents or not f.is_file():return r.fulfill(status=404,body='not found')
  return r.fulfill(content_type=mimetypes.guess_type(f)[0] or 'application/octet-stream',body=f.read_bytes())
 c.route('**/*',route)
 a=c.new_page();a.set_viewport_size({'width':820,'height':900});a.on('pageerror',lambda e: errors.append(str(e)))
 a.goto(ORIGIN+'/#/login'); t=a.locator('.av-theme');t.wait_for()
 dark(a,False)
 assert t.evaluate("e=>getComputedStyle(e).webkitTapHighlightColor")=='rgba(0, 0, 0, 0)'
 t.press('Tab');t.focus()
 assert t.evaluate("e=>getComputedStyle(e).outlineStyle")!='none'
 t.click();dark(a,True);pref(a,'dark')
 r=c.new_page();r.on('pageerror',lambda e:errors.append(str(e)));r.goto(ORIGIN+'/terms.html')
 read=r.locator('[data-reading-theme]');read.wait_for();dark(r,True)
 assert read.evaluate("e=>getComputedStyle(e).webkitTapHighlightColor")=='rgba(0, 0, 0, 0)'
 read.click();dark(r,False);pref(r,'light');dark(a,False)
 assert t.get_attribute('aria-label')=='پوستهٔ تیره'
 a.reload();t.wait_for();dark(a,False);pref(a,'light')
 t.click();dark(a,True);dark(r,True)
 a.evaluate("localStorage.setItem('consult.theme','system');window.dispatchEvent(new Event('sampa-preference-change'))")
 dark(a,False);dark(r,False);pref(r,'system')
 r.emulate_media(color_scheme='dark');dark(r,True);pref(r,'system')
 a.emulate_media(color_scheme='dark');dark(a,True);pref(a,'system')
 a.reload();t.wait_for();dark(a,True);pref(a,'system')
 r.emulate_media(color_scheme='light');dark(r,False);pref(r,'system')
 r.reload();read.wait_for();dark(r,False);pref(r,'system')
 # Android WebView may report dark because the app host is dark, even when OS is light.
 a.emulate_media(color_scheme='dark')
 a.evaluate("sessionStorage.setItem('sampa.native.system-dark','false');window.dispatchEvent(new Event('sampa-native-system-theme'))")
 dark(a,False);pref(a,'system')
 a.reload();t.wait_for();dark(a,False);pref(a,'system')
 a.evaluate("sessionStorage.setItem('sampa.native.system-dark','true');window.dispatchEvent(new Event('sampa-native-system-theme'))")
 dark(a,True);pref(a,'system')
 r.emulate_media(color_scheme='dark')
 r.evaluate("sessionStorage.setItem('sampa.native.system-dark','false');window.dispatchEvent(new Event('sampa-native-system-theme'))")
 dark(r,False);pref(r,'system')
 r.reload();read.wait_for();dark(r,False);pref(r,'system')
 assert not errors,errors
 c.close();b.close()
print('Theme sync: auth, reading, cross-tab, reload, system mode all passed')
