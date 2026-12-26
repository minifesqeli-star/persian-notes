"""Read-only browser regression harness for exact built project, synthetic fixtures only.
All network requests intercepted; only local dist bytes and explicit mock JSON."""
import json,os,sys, mimetypes, time
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
ROOT=Path(os.environ.get('AUDIT_DIST',str(Path(__file__).resolve().parents[2]/'سمپا مشاوره/dist'))).resolve()
OUT=Path(os.environ.get('AUDIT_OUT',str(Path(__file__).parent/'out'))).resolve();OUT.mkdir(parents=True,exist_ok=True)
ORIGIN='https://ux-audit-fixture.invalid'
WIDTHS=[320,360,375,390,414,430,768,820,1024,1280,1366,1440,1920,2560]
PAGES={'home':'/','login':'/#/login','signup':'/#/signup','signup-email':'/#/signup','reset':'/#/login',**{p.stem:'/'+p.name for p in ROOT.glob('*.html') if p.name!='index.html'}}
HEIGHT=lambda w:720 if w<=375 else 844 if w<=430 else 1024 if w<=1024 else 900 if w<=1440 else 1080 if w<=1920 else 1440
API={
 '/api/offers':[{'tier':'base','amount':1990000,'firstMonth':1190000,'days':30},{'tier':'smart','amount':2490000,'firstMonth':1790000,'days':30},{'tier':'all','amount':3490000,'firstMonth':2690000,'days':30}],
 '/api/coaches':[{'uid':'000000000000000000000001','name':'مشاور نمونه یک','bio':'متن آزمایشی مشاور رشته تجربی'},{'uid':'000000000000000000000002','name':'مشاور نمونه دو','bio':'متن آزمایشی مشاور رشته ریاضی'}],
 '/api/auth/features':{'emailVerification':True,'phoneVerification':True},
 '/api/purchase-v2/public':{'available':False},'/api/bridge':{'enabled':False},'/api/bridge/status':{'enabled':False},
 '/api/auth/me':{'user':None},
}
JS=r"""() => {
 function rgb(s){const m=s.match(/^rgba?\(([^)]+)\)$/);if(!m)return null;const a=m[1].split(',').map(Number);if(a.length===3)a.push(1);return a.every(Number.isFinite)?a:null;}
 function blend(f,b){const a=f[3]+b[3]*(1-f[3]);return a===0?[0,0,0,0]:[0,1,2].map(i=>(f[i]*f[3]+b[i]*b[3]*(1-f[3]))/a).concat(a)}
 const lum=c=>c.slice(0,3).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
 const contrast=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
 const flatbg=e=>{let bg=[0,0,0,0],node=e;while(node){let c=getComputedStyle(node);
 if(c.backgroundImage!=='none'||Number(c.opacity)<.999||c.mixBlendMode!=='normal'||c.filter!=='none')return null;
 let b=rgb(c.backgroundColor);if(!b)return null;bg=blend(bg,b);if(bg[3]>.999)return bg;node=node.parentElement;}return null;};
 const subject=e=>{let cl=typeof e.className==='string'?e.className.trim().split(/\s+/).slice(0,4).join('.'):'';return e.tagName.toLowerCase()+(e.id?'#'+e.id:cl?'.'+cl:'')};
 const inLayout=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility==='visible'&&s.display!=='none'&&s.opacity!=='0';};
 const label=e=>(e.getAttribute('aria-label')||e.textContent||e.getAttribute('placeholder')||e.getAttribute('title')||'').replace(/\s+/g,' ').trim().slice(0,100)
 const rec=e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect();return {selector:subject(e),text:label(e),tag:e.tagName,role:e.getAttribute('role'),x:Math.round(r.x*100)/100,y:Math.round(r.y*100)/100,w:Math.round(r.width*100)/100,h:Math.round(r.height*100)/100,fontSize:s.fontSize,fontWeight:s.fontWeight,fontFamily:s.fontFamily,lineHeight:s.lineHeight,padding:s.padding,gap:s.gap,border:s.border,borderRadius:s.borderRadius,boxShadow:s.boxShadow,transitionDuration:s.transitionDuration,transitionTimingFunction:s.transitionTimingFunction,color:s.color,background:s.backgroundColor,zIndex:s.zIndex,direction:s.direction,textAlign:s.textAlign,display:s.display,disabled:e.matches(':disabled'),inViewport:r.top<innerHeight&&r.bottom>0&&r.right>0&&r.left<innerWidth};}
 const interactive=[...document.querySelectorAll('button,input,select,textarea,a[href],[role=button],[role=tab],[role=link],summary')].filter(inLayout).filter(e=>!e.closest('[aria-hidden="true"]'));
 const controls=interactive.map(e=>{const r=rec(e);r.smallTarget=r.w<24||r.h<24;r.inlineLink=e.tagName==='A'&&getComputedStyle(e).display==='inline';return r});
 const leaves=[...document.querySelectorAll('body *')].filter(e=>!['SCRIPT','STYLE','NOSCRIPT','SVG','PATH','TITLE'].includes(e.tagName)&&inLayout(e)&&e.childNodes&&[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()));
 const textStyles=leaves.map(e=>{let r=rec(e),s=getComputedStyle(e),bg=flatbg(e),fg=rgb(s.color);if(bg&&fg){let a=blend(fg,bg);r.contrast=Math.round(contrast(a,bg)*1000)/1000;r.effectiveBG=bg.map(x=>Math.round(x));const px=parseFloat(s.fontSize),w=parseInt(s.fontWeight);r.required=px>=24||px>=18.667&&w>=700?3:4.5;r.below=r.contrast<r.required;}else{r.contrast=null;r.required=null;r.below=null;}return r;});
 const counts={};for(const c of controls){let k=c.fontSize;counts[k]=(counts[k]||0)+1}
 const headings=[...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].filter(inLayout).map(rec);
 const rootStyles=getComputedStyle(document.documentElement),tokens={};
 for(const key of ['--ink','--accent','--muted','--bg','--soft','--card','--line','--lime','--action','--focus','--field','--shadow','--sp-accent','--sp-text','--sp-muted','--sp-bg','--av-accent','--av-muted','--av-soft-muted','--av-ink','--av-field-bg'])tokens[key]=rootStyles.getPropertyValue(key).trim()
 const clipped=[...document.querySelectorAll('body *')].filter(e=>inLayout(e)&&!['SCRIPT','STYLE','SVG','PATH'].includes(e.tagName)).filter(e=>{const r=e.getBoundingClientRect();return r.right>innerWidth+2||r.left<-2}).slice(0,40).map(rec);
 return {width:innerWidth,height:innerHeight,documentWidth:document.documentElement.scrollWidth,bodyWidth:document.body.scrollWidth,scrollHeight:document.documentElement.scrollHeight,title:document.title,htmlDir:document.documentElement.dir,bodyDir:getComputedStyle(document.body).direction,rootFont:rootStyles.fontSize,controls,textStyles,headings,clipped,tokens};}"""
def main():
 results=[];full=OUT/'rendered-metrics.jsonl';screens=OUT/'screens';screens.mkdir(exist_ok=True)
 with sync_playwright() as p:
  browser=p.chromium.launch(headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
  with open(full,'w') as fout:
   for theme,width_list in [('light',WIDTHS),('dark',[320,390,820,1366]),('readable',[320,390,1366])]:
    ctx=browser.new_context(viewport={'width':320,'height':720},device_scale_factor=1,reduced_motion='reduce',service_workers='block',color_scheme='dark' if theme=='dark' else 'light')
    ctx.add_init_script(f"if(location.origin==={json.dumps(ORIGIN)}){{localStorage.setItem('consult.theme',{json.dumps('dark' if theme=='dark' else 'light')});localStorage.setItem('consult.readable',{json.dumps('true' if theme=='readable' else 'false')});}}")
    unknown=[];blocked=[];writes=[]
    def route(r):
     u=urlparse(r.request.url)
     if u.scheme not in ['http','https'] or u.netloc!='ux-audit-fixture.invalid':blocked.append(u.netloc);r.abort();return
     if r.request.method!='GET':writes.append(r.request.method+' '+u.path);r.fulfill(status=409,content_type='application/json',body='{"error":"read-only fixture"}');return
     if u.path.startswith('/api/'):
      if u.path not in API:unknown.append(u.path);r.fulfill(status=404,content_type='application/json',body='{"error":"fixture not mapped"}')
      else:r.fulfill(status=200,content_type='application/json',body=json.dumps(API[u.path],ensure_ascii=False))
      return
     name=u.path.lstrip('/') or 'index.html';f=(ROOT/name).resolve()
     if ROOT.resolve() not in f.parents or not f.is_file():unknown.append(u.path);r.fulfill(status=404,body='not available');return
     mime=mimetypes.guess_type(str(f))[0] or 'application/octet-stream'
     r.fulfill(status=200,content_type=mime,body=f.read_bytes())
    ctx.route('**/*',route)
    page=ctx.new_page()
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)[:250]))
    for name,routepath in PAGES.items():
     for width in width_list:
      page.set_viewport_size({'width':width,'height':HEIGHT(width)})
      # reload even fragment transitions to ensure same top/start state.
      st=(len(errors),len(unknown),len(blocked),len(writes))
      try:
       page.goto('about:blank');page.goto(ORIGIN+routepath,wait_until='load',timeout=12000)
       page.evaluate("document.fonts.ready")
       if name=='home':page.wait_for_selector('.sp-hero, .sp-plans-band',timeout=4000)
       if name in ('login','signup','signup-email','reset'):
        page.locator('.av-shell').wait_for(state='visible',timeout=5000)
        if name in ('signup','signup-email'):
         page.locator('#av-signup-phone').wait_for(state='visible',timeout=5000)
         if name=='signup-email':page.locator('[data-action=use-email]').click();page.locator('#av-signup-email').wait_for(state='visible',timeout=5000)
        if name=='reset':page.locator('[data-action=forgot]').click();page.locator('#av-reset-email').wait_for(state='visible',timeout=5000)
       page.evaluate('window.scrollTo(0,0)')
       data=page.evaluate(JS);data.update(page=name,path=routepath,theme=theme,errors=errors[st[0]:],unknown=unknown[st[1]:],blocked=sorted(set(blocked[st[2]:])),writes=writes[st[3]:],renderStatus='local-fixture')
       # Route identification: reset must actually display a form, not guessed from requested hash.
       data['recognition']=page.locator('body').inner_text(timeout=2000).replace('\n',' ')[:170];data['authVisible']=page.locator('.av-shell').count()>0 and page.locator('.av-shell').first.is_visible()
       if width in [320,390,820,1366] and theme=='light':
        path=screens/f'{name}-{width}-{theme}.png';page.screenshot(path=str(path),animations='disabled')
        data['screenshot']=str(path.relative_to(OUT))
      except Exception as exc:data={'page':name,'path':routepath,'theme':theme,'width':width,'height':HEIGHT(width),'renderStatus':'failed','error':str(exc)[:300]}
      fout.write(json.dumps(data,ensure_ascii=False)+'\n');fout.flush()
      if data['renderStatus']=='local-fixture':
       results.append({k:data[k] for k in ['page','path','width','height','theme','documentWidth','bodyWidth','scrollHeight','title','htmlDir','bodyDir','rootFont','renderStatus','errors','unknown','writes','recognition','authVisible']}|{'controls':len(data['controls']),'smallTargets':sum(c.get('smallTarget') and not c.get('inlineLink') for c in data['controls']),'contrastChecks':sum(t['contrast'] is not None for t in data['textStyles']),'contrastFlags':sum(t['below'] is True for t in data['textStyles']),'screenshot':data.get('screenshot')})
      else:results.append(data)
     print(theme,name, 'complete',flush=True)


    # Distinct candidate: the user preference "larger text" may not scale
    # fixed-pixel auth form labels and primary input text. Validate against
    # actual normal and readable computed CSS; inject only temporary CSS.
    if theme=="readable":
     css_text="""
html.readable .av-shell .av-label {font-size:.78125rem}
html.readable .av-shell .av-control input {font-size:1rem}
@media(max-width:760px){
html.readable .av-shell .av-label {font-size:.8125rem}
html.readable .av-shell .av-control input {font-size:1rem}
}"""
     cases=[];reason=None
     geom_js="""() => {
       const els=[...document.querySelectorAll('.av-shell .av-label,.av-shell .av-control input')].filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility==='visible');
       return {root:parseFloat(getComputedStyle(document.documentElement).fontSize),docWidth:document.documentElement.scrollWidth,width:innerWidth,
         items:els.map(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);const x={tag:e.tagName,text:(e.textContent||e.placeholder||'').trim(),fontSize:parseFloat(s.fontSize),w:r.width,h:r.height,x:r.x,y:r.y,clientWidth:e.clientWidth,scrollWidth:e.scrollWidth};
           if(e.tagName==='INPUT'){const p=getComputedStyle(e,'::placeholder'),c=document.createElement('canvas').getContext('2d');c.font=[p.fontWeight,p.fontSize,p.fontFamily].join(' ');x.placeholderWidth=c.measureText(e.placeholder).width;x.available=e.clientWidth-parseFloat(s.paddingLeft)-parseFloat(s.paddingRight);}
           return x;})};
     }"""
     for name,routepath in [('signup','/#/signup'),('signup-email','/#/signup'),('login','/#/login'),('reset','/#/login')]:
      for width in [320,390,1366]:
       pp=ctx.new_page();pp.set_viewport_size({'width':width,'height':HEIGHT(width)})
       try:
        pp.goto(ORIGIN+routepath,wait_until='load')
        pp.locator('.av-shell').wait_for(state='visible',timeout=5000)
        if name in ('signup','signup-email'):
         pp.locator('#av-signup-phone').wait_for(state='visible',timeout=5000)
         if name=='signup-email':pp.locator('[data-action=use-email]').click();pp.locator('#av-signup-email').wait_for(state='visible',timeout=5000)
        if name=='reset':pp.locator('[data-action=forgot]').click();pp.locator('#av-reset-email').wait_for(state='visible',timeout=5000)
        pp.evaluate('document.fonts.ready')
        if pp.locator('.av-shell .av-control input').count()==0:raise Exception('Auth state does not display the expected form')
        before=pp.evaluate(geom_js)
        pp.evaluate("document.documentElement.classList.remove('readable')")
        normal=pp.evaluate(geom_js)
        pp.evaluate("document.documentElement.classList.add('readable')")
        if not before['items'] or len(before['items'])!=len(normal['items']):raise Exception('Auth form not stable')
        if before['root']<=normal['root'] or any(abs(a['fontSize']-b['fontSize'])>.05 for a,b in zip(before['items'],normal['items'])):raise Exception('Fixed px propagation not demonstrated for all targeted items')
        beforepath=screens/f'UX-500-{name}-{width}-before.png';afterpath=screens/f'UX-500-{name}-{width}-after.png'
        pp.screenshot(path=str(beforepath),animations='disabled')
        pp.add_style_tag(content=css_text)
        after=pp.evaluate(geom_js)
        if len(after['items'])!=len(before['items']) or any(a['fontSize']<b['fontSize']*1.13 for a,b in zip(after['items'],before['items'])):raise Exception('Readable ratio not attained')
        if after['docWidth']>width+1:raise Exception('Horizontal overflow')
        for a in after['items']:
         if a['x']<-.5 or a['x']+a['w']>width+.5 or a.get('placeholderWidth',0)>a.get('available',1)+1 or a['scrollWidth']>a['clientWidth']+1:raise Exception('Potential clipping/overlap in candidate')
        pp.screenshot(path=str(afterpath),animations='disabled')
        cases.append({'page':name,'width':width,'height':HEIGHT(width),'normal':normal,'before':before,'after':after,'beforeImage':str(beforepath.relative_to(OUT)),'afterImage':str(afterpath.relative_to(OUT))})
       except Exception as exc:
        cases.append({'page':name,'width':width,'status':'not-proven','reason':str(exc)[:180]})
       finally:pp.close()
     proved=[c for c in cases if 'before' in c]
     (OUT/'readable-mode-candidate-evidence.json').write_text(json.dumps(cases,ensure_ascii=False,indent=2))
     # Conservative: all verified signup/login widths must pass; reset may be unavailable.
     required={(n,w) for n in ('signup','signup-email','login','reset') for w in (320,390,1366)}
     if required.issubset({(c['page'],c['width']) for c in proved}):
      primary=next(c for c in proved if c['page']=='signup' and c['width']==390)
      registry=[{'id':'UX-500','page':'ثبت‌نام، ورود، بازیابی (حالت نوشته‌های درشت‌تر)','component':'Auth v2 field label and input typography','viewport':{'width':390,'height':844},'beforeImage':primary['beforeImage'],'afterImage':primary['afterImage'],'description':'تنظیم نوشته‌های درشت‌تر اندازه برچسب و ورودی احراز هویت را تغییر نمی‌دهد.','reason':'مقیاس موجود ۱۱۵٪ پنل به‌صورت موضعی با rem به برچسب و ورودی‌های اصلی منتقل شود؛ رنگ، تراکم پایه، فرایند و اندازه پیش‌فرض دست نخورند. این تنظیم اپ است نه آزمون WCAG زوم ۲۰۰٪.','reference':'https://www.w3.org/TR/WCAG22/#resize-text','measurements':{'normal':primary['normal'],'beforeReadable':primary['before'],'afterTemporaryCSS':primary['after'],'testedCases':len(proved),'failedOrUnexercised':len(cases)-len(proved)},'priority':'P2','complexity':'کم','risk':'متوسط؛ خوانایی باید در OTP، خطا، کیبورد واقعی، رشته طولانی و حالت تاریک نیز بازآزمایی شود. این تغییر فقط برچسب/ورودی است، نه اصلاح کامل همه متن‌ها.','files':['سمپا مشاوره/src/style.css:169-178','سمپا مشاوره/src/experience.css:23','سمپا مشاوره/src/Experience.tsx:258-266','سمپا مشاوره/public/auth-v2.css:399-417,1017-1023'],'dependencies':[],'status':'Pending Owner Approval'}]
     else:registry=[]
     (OUT/'proposal-registry.json').write_text(json.dumps(registry,ensure_ascii=False,indent=2))
    ctx.close()
   browser.close()
  (OUT/'render-summary.json').write_text(json.dumps(results,ensure_ascii=False,indent=2))
  print('rendered',sum(r['renderStatus']=='local-fixture' for r in results),'of',len(results),flush=True)
if __name__=='__main__':main()
