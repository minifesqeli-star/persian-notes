"""Actual built application, isolated synthetic events, all routes intercepted."""
from pathlib import Path
from datetime import datetime,timezone,timedelta
from playwright.sync_api import sync_playwright
import json,mimetypes,os,re,sys,time
ROOT=Path(sys.argv[1] if len(sys.argv)>1 else 'dist').resolve()
OUT=Path(os.environ.get('CHAT07_QA_OUT','../../qa')).resolve()
OUT.mkdir(parents=True,exist_ok=True)
ORIGIN='https://mobile-chat-fixture.invalid'
NOW=datetime.now(timezone.utc)
iso=lambda m=0:(NOW+timedelta(minutes=m)).isoformat()
coach={'uid':'fixture-coach','name':'مشاور نمونه','email':'coach@example.invalid','bio':'','active':True,'capacity':12}
student={'student':'fixture-student','coach':coach['uid'],'name':'آریا نمونه','grade':'دوازدهم تجربی','goal':'کنکور','level':'متوسط','availability':'عصر','resources':'نمونه','preferred':'','weekly':21,'dailyMinutes':180,'serviceState':'active','coachAvatarPath':'/avatars/clay-boy-01.webp','coachName':'آرمین نمونه با نام خانوادگی بلند'}
def event(id,kind,author,body,m,**other):return dict(_id=id,kind=kind,author=author,body=body,at=iso(m),seen=iso(),**other)
def data():
 return [
 event('private','private',coach['uid'],'خصوصی نباید دیده شود',-300),
 event('draft','analysisDraft',coach['uid'],'پیش‌نویس نباید دیده شود',-300),
 event('meeting-past','meeting',coach['uid'],'بررسی آزمون ماز',-20000,date=iso(-10000)),
 event('meeting-next','meeting',coach['uid'],'پیگیری برنامه هفتگی',-1000,date=iso(1200)),
 event('exam-result','exam',student['student'],'نتیجه آزمون امروز رو ثبت کردم.',-700),
 event('exam-analysis','analysis',coach['uid'],'تست‌های نشان‌دار رو مرور کن.',-650),
 *[event('msg'+str(n),'message',coach['uid'] if n%2==0 else student['student'],'پیام نمونه '+str(n),-600+n) for n in range(10)],
 event('pin','message',coach['uid'],'قبل از آزمون، مرور ژنتیک رو در اولویت بذار.',-60,pinned=True),
 event('hello','message',coach['uid'],'سلام! مرور ژنتیک و تست‌های غلطت رو کامل کن.',-20),
 event('reply','message',student['student'],'سلام، حتماً. ۲۰ تا تست از این بخش مونده.',-18),
 event('audio','message',coach['uid'],'پیام صوتی',-15,media='fixture-audio',mime='audio/webm'),
 event('file','message',coach['uid'],'فایل پیوست',-14,media='fixture-file',mime='application/pdf'),
 event('last','message',student['student'],'ممنون، نتیجه رو همین‌جا می‌فرستم.',-13)]
results=[]; state={}
def capture(p,name):p.screenshot(path=str(OUT/(name+'.png')),animations='disabled')
def geometry(p):
 return p.evaluate("""()=>{let ch=document.querySelector('.conversation'),thread=ch.querySelector('.thread'),compose=ch.querySelector('.compose'),vis=e=>!!e&&e.getClientRects().length&&getComputedStyle(e).display!=='none',r=e=>e?.getBoundingClientRect()?.toJSON(),nav=document.querySelector('.mobile-tabs');let controls=[...ch.querySelectorAll('button:not(:disabled), .attach, a[href], input[type=search]')].filter(e=>vis(e));return {overflow:document.documentElement.scrollWidth>innerWidth+1,clipped:controls.filter(e=>{let b=r(e);return b.width<43||b.height<43||b.x<-.5||b.right>innerWidth+1}).map(e=>[e.getAttribute('aria-label')||e.innerText,r(e)]),nav:r(nav),compose:vis(compose)?r(compose):null,thread:r(thread),input:r(ch.querySelector('#composer')),media:r(ch.querySelector('.mediaTools')),send:r(compose?.querySelector('button.primary')),head:r(ch.querySelector('.flowHead')),scroll:thread?.scrollTop,body:document.body.scrollHeight}}""")
def assert_geo(p,label,strict=True):
 g=geometry(p)
 assert not g['overflow'],(label,g)
 if strict:assert not g['clipped'],(label,g['clipped'])
 if strict and g['compose'] and g['nav'] and g['nav']['height']>0:assert g['compose']['bottom']<=g['nav']['top']+3,(label,g)
 results.append(dict(stage=label,**g))
 return g
def same_line(g):
 return max(abs(g['input']['y']-g['media']['y']),abs(g['input']['y']-g['send']['y']))<=3
def run(pw,width,theme='light',large=False,role='student',interactive=False,empty=False,shared=None):
 events=shared if shared is not None else ([] if empty else data()); actor=coach['uid'] if role=='coach' else student['student']
 br=pw.chromium.launch(executable_path=os.environ.get('PLAYWRIGHT_CHROMIUM_PATH','/tmp/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--single-process','--no-zygote','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream'])
 ctx=br.new_context(viewport={'width':width,'height':844 if width<500 else 900},service_workers='block',permissions=['microphone'],reduced_motion='reduce',accept_downloads=True)
 ctx.add_init_script(f"sessionStorage.setItem('sampa.consult.token','synthetic-only');localStorage.setItem('consult.theme','{theme}');")
 p=ctx.new_page();errors=[];unknown=[];mutations=[];flag={'mode':'normal'}
 p.on('pageerror',lambda e: errors.append(str(e)))
 def handle(route):
  req=route.request; u=req.url
  if not u.startswith(ORIGIN+'/'):route.abort();return
  path=u[len(ORIGIN):].split('?')[0]; method=req.method
  def j(v,status=200):route.fulfill(status=status,json=v)
  if path.startswith('/api/'):
   if method!='GET':
    if path.endswith('/seen'):return j({'ok':True})
    if path==f"/api/study/{student['student']}/event":
     b=req.post_data_json; mutations.append(b.copy())
     if flag['mode']=='reject':return j({'error':'رد آزمایشی'},409)
     if role=='student' and b['kind'] not in ['message','exam']:return j({'error':'unauthorized'},403)
     events.append(event('sent'+str(len(events)),b['kind'],actor,b['body'],len(events),reply=b.get('reply')))
     if flag['mode']=='stale-after-write':flag['mode']='stale'
     return j({'ok':True})
    if path==f"/api/live/{student['student']}/media":
     ct=req.headers.get('content-type','');mutations.append({'media':ct,'bytes':len(req.post_data_buffer or b'')})
     events.append(event('upload'+str(len(events)),'message',actor,'فایل پیوست',len(events),media='fixture-file',mime=ct))
     return j({'ok':True})
    unknown.append(method+' '+path);return j({'error':'unknown'},403)
   if path=='/api/auth/me':return j({'user':{'id':actor,'name':student['name'] if role=='student' else coach['name'],'role':'user'}})
   if path=='/api/student-access':return j({'endsAt':int((NOW+timedelta(days=2)).timestamp()*1000)})
   if path=='/api/desk':return j({'coach':None if role=='student' else coach,'cases':[({k:v for k,v in student.items() if k!='coachName'} if empty and role=='student' else student)],'economy':False,'serviceEndsAt':int((NOW+timedelta(days=2)).timestamp()*1000)})
   if path==f"/api/study/{student['student']}":
    if flag['mode']=='stale' and len(mutations)>0:return j({'error':'دریافت ناموفق'},503)
    return j(dict(current=None,versions=[],draft=None,events=events,reports=[],templates=[],planStatus='waiting'))
   if path.endswith('/watch'):return route.fulfill(status=200,content_type='text/event-stream',body='')
   if path.endswith('/media/fixture-file'):return route.fulfill(status=200,content_type='application/pdf',body='%PDF-1.4 fixture')
   if path.endswith('/media/fixture-audio'):return route.fulfill(status=200,content_type='audio/webm',body=b'fixture') # transport only; recorder tested separately
   if path in ['/api/pulse','/api/catalog','/api/live/push']:return j([])
   if path.startswith('/api/exams/'):return j({'results':[]})
   unknown.append(path);return j({})
  from urllib.parse import unquote
  file=(ROOT/(unquote(path.lstrip('/')) or 'index.html')).resolve()
  if ROOT not in file.parents or not file.is_file():return route.fulfill(status=404,body='not found')
  route.fulfill(status=200,content_type=mimetypes.guess_type(file)[0] or 'application/octet-stream',body=file.read_bytes())
 ctx.route('**/*',handle);p.goto(ORIGIN+'/#/panel',wait_until='load')
 p.locator('main#content').wait_for()
 p.get_by_role('button',name='گفت‌وگو',exact=True).first.click()
 c=p.locator('.conversation');c.wait_for();p.evaluate('document.fonts.ready')
 if large:p.add_style_tag(content='html{font-size:200%!important}')
 prefix=f"{role}-{width}-{theme}"+('-large' if large else '')+('-empty' if empty else '')
 p.wait_for_timeout(150)
 if role=='student':
  title=c.locator('.flowHead h3')
  assert title.inner_text()==('مشاور' if empty else student['coachName']),(role,width,title.inner_text())
  assert title.get_attribute('title')==('مشاور' if empty else student['coachName'])
  assert c.locator('.bubbleMsg.private,.bubbleMsg.analysisDraft').count()==0
  assert c.get_by_text('خصوصی نباید دیده شود').count()==0
  if shared is not None:assert c.get_by_text('پاسخ واقعی مشاور',exact=True).count()==1
  assert c.get_by_text('پیش‌نویس نباید دیده شود').count()==0
 if width<=480:
  assert c.locator('.flowNav button').count()==(3 if role=='student' else 4)
 capture(p,prefix+'-chat')
 g=assert_geo(p,prefix+'-chat',not large and role=='student' and width<=480)
 if role=='student' and width<=480 and not large: assert same_line(g),(prefix,g)
 if role=='coach' or width>480:
  assert 'studentMobileConversation' not in c.get_attribute('class')
  if role=='coach' and interactive:
   c.locator('#composer').fill('پاسخ واقعی مشاور');c.get_by_role('button',name='ارسال',exact=True).click();p.wait_for_timeout(300)
   assert any(m.get('body')=='پاسخ واقعی مشاور' for m in mutations)
   c.locator('.flowNav').get_by_role('button',name='خصوصی').click();assert c.locator('.bubbleMsg.private').count()==1
  assert not errors and not unknown,(prefix,errors,unknown)
  br.close();return
 if empty:
  assert 'هنوز پیامی ثبت نشده' in c.locator('.thread').inner_text()
  br.close();return
 inp=c.locator('#composer')
 def anchor():
  return c.locator('.thread').evaluate("""e=>{let b=e.getBoundingClientRect();const n=[...e.querySelectorAll('[data-chat-id]')].find(x=>x.getBoundingClientRect().bottom>b.top+1);return {id:n?.dataset.chatId,offset:n?.getBoundingClientRect().top-b.top}}""")
 c.locator('.thread').evaluate('e=>e.scrollTop=Math.floor((e.scrollHeight-e.clientHeight)*.28)');p.wait_for_timeout(200)
 saved=anchor()
 inp.fill('پیش‌نویس حفظ شود')
 c.get_by_role('button',name='فایل‌ها',exact=True).click();c.locator('.mobileChatFocusHead').wait_for()
 assert inp.is_hidden();assert inp.input_value()=='پیش‌نویس حفظ شود'
 capture(p,prefix+'-files');assert_geo(p,prefix+'-files',not large)
 c.get_by_role('button',name='دریافت پیوست').last.click();c.get_by_role('link',name='ذخیره فایل').wait_for()
 c.get_by_role('button',name='بازگشت به گفت‌وگو').click();assert inp.is_visible()
 assert inp.input_value()=='پیش‌نویس حفظ شود'
 p.wait_for_timeout(200);restored=anchor();assert saved['id']==restored['id'] and abs(saved['offset']-restored['offset'])<=5,(saved,restored)
 c.get_by_role('button',name='سنجاق‌ها',exact=True).click();capture(p,prefix+'-pins');assert_geo(p,prefix+'-pins',not large)
 c.get_by_role('button',name='رفتن به پیام').click();p.wait_for_function("document.activeElement?.dataset.chatId==='pin'")
 p.wait_for_timeout(200);saved=anchor()
 c.get_by_role('button',name='جست‌وجو',exact=True).click();search=c.get_by_role('searchbox');search.fill('ژنتیک')
 capture(p,prefix+'-search');assert_geo(p,prefix+'-search',not large)
 assert c.locator('.bubbleMsg').count()==2
 search.press('Escape');assert inp.input_value()=='پیش‌نویس حفظ شود';p.wait_for_timeout(200);restored=anchor();assert saved['id']==restored['id'] and abs(saved['offset']-restored['offset'])<=5,(saved,restored)
 c.locator('[data-chat-id=last]').get_by_role('button',name='پاسخ').click()
 c.locator('.chatReplyChip').wait_for();capture(p,prefix+'-reply');assert_geo(p,prefix+'-reply',not large)
 c.locator('.chatReplyChip').click()
 c.locator('.flowNav').get_by_role('button',name='جلسه‌ها').click();sessions=c.locator('.chatSessions');sessions.wait_for()
 assert not sessions.locator('form').count();assert sessions.locator('.sessionRow.upcoming').count()==1
 capture(p,prefix+'-session');assert_geo(p,prefix+'-session',not large)
 sessions.locator('.sessionRow.upcoming .discussSession').click();c.locator('.chatReplyChip').wait_for();c.locator('.chatReplyChip').click()
 c.locator('.flowNav').get_by_role('button',name='آزمون').click();assert c.locator('[data-chat-id=exam-analysis]').count()==1
 capture(p,prefix+'-exam');assert_geo(p,prefix+'-exam',not large)
 assert c.locator('.mediaTools').count()==0 # media transport is shared-message-only
 c.locator('.flowNav').get_by_role('button',name='گفت‌وگو').click();assert inp.input_value()=='پیش‌نویس حفظ شود'
 if interactive:
  inp.fill('پیام واقعی دانش‌آموز');c.locator('form').evaluate('f=>{f.requestSubmit();f.requestSubmit()}');p.wait_for_timeout(400);assert len([m for m in mutations if m.get('body')=='پیام واقعی دانش‌آموز'])==1
  assert c.get_by_text('پیام واقعی دانش‌آموز',exact=True).count()==1
  flag['mode']='stale-after-write';inp.fill('ارسال تأییدشده');c.get_by_role('button',name='ارسال',exact=True).click();c.locator('.chatRefreshNotice').wait_for()
  assert inp.input_value()=='';assert sum(m.get('body')=='ارسال تأییدشده' for m in mutations)==1
  flag['mode']='normal';c.get_by_role('button',name='به‌روزرسانی گفت‌وگو').click();c.locator('.chatRefreshNotice').wait_for(state='detached')
  assert c.get_by_text('ارسال تأییدشده',exact=True).count()==1
  flag['mode']='reject';inp.fill('پیش‌نویس ناموفق');c.get_by_role('button',name='ارسال',exact=True).click();c.locator('form [role=alert]').wait_for();assert inp.input_value()=='پیش‌نویس ناموفق'
  flag['mode']='normal';inp.fill('متن حفظ‌شده در ضبط')
  mic=c.get_by_role('button',name='ضبط صدا',exact=True)
  if mic.count():
   mic.click();rec=c.locator('.voiceRecorder');rec.wait_for(timeout=10000);p.wait_for_timeout(1200);capture(p,prefix+'-record');assert_geo(p,prefix+'-record')
   rec.get_by_role('button',name='توقف موقت').click();rec.get_by_role('button',name='ادامهٔ ضبط').click()
   p.wait_for_timeout(1400);rec.get_by_role('button',name='پایان ضبط و بررسی').click()
   audio=c.locator('.voiceReview audio');audio.wait_for(timeout=10000);capture(p,prefix+'-record-preview')
   assert audio.evaluate("async e=> (await fetch(e.src).then(r=>r.blob())).size")>512
   c.get_by_role('button',name='ارسال صدا').click();c.locator('.voiceReview').wait_for(state='detached')
   assert any(m.get('media','').startswith('audio/') for m in mutations)
  assert inp.input_value()=='متن حفظ‌شده در ضبط'
  upload=c.locator('input[type=file]');upload.set_input_files({'name':'test.pdf','mimeType':'application/pdf','buffer':b'%PDF-1.4 fixture'})
  c.locator('.attachmentDraft').wait_for();capture(p,prefix+'-attachment')
  c.get_by_role('button',name='ارسال پیوست').click();c.locator('.attachmentDraft').wait_for(state='detached')
  assert sum(m.get('media')=='application/pdf' for m in mutations)==1
  assert inp.input_value()=='متن حفظ‌شده در ضبط'
  p.evaluate("document.documentElement.dataset.keyboard='';document.documentElement.style.setProperty('--visible-height','480px')")
  capture(p,prefix+'-keyboard');g=assert_geo(p,prefix+'-keyboard');assert g['compose']['bottom']<=485
 assert not errors and not unknown,(prefix,errors,unknown)
 results.append(dict(stage=prefix+'-result',mutations=mutations,errors=errors,unknown=unknown))
 br.close()
with sync_playwright() as pw:
 widths=[int(x) for x in os.environ.get('CHAT07_WIDTHS','320,360,390,430').split(',')]
 for w in widths:
  for theme in ['light','dark']:
   run(pw,w,theme,interactive=w==390 and theme=='light')
 for w in widths:run(pw,w,'light',large=True)
 for w in [390]:run(pw,w,empty=True)
 shared=data();run(pw,390,role='coach',interactive=True,shared=shared);run(pw,390,shared=shared)
 run(pw,820);run(pw,1366)
(OUT/'audit.json').write_text(json.dumps(results,ensure_ascii=False,indent=2))
print('Passed',len(results),'checks')
