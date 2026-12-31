"""Synthetic Chromium UI regression at the real build entry point; no external calls.
Run after `npm run build`: python deploy/auth-eye-geometry.py [dist directory]
Requires Playwright Python and Chromium (CHROMIUM env var or browser installation).
"""
import json, os, sys
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

DIST=Path(sys.argv[1] if len(sys.argv)>1 else 'dist').resolve()
BASELINE='--baseline' in sys.argv
WIDTHS=((320,640),(390,844),(820,900),(1237,725),(1366,768))
RESULTS=[]


def route_request(route,fallback=False):
    url=urlparse(route.request.url)
    if url.hostname!='auth-fixture.test': return route.abort()
    name=url.path.lstrip('/') or 'index.html'
    if fallback and name=='auth-v2.js': return route.fulfill(content_type='application/javascript',body='')
    if name.startswith('api/'):
        fixtures={'api/auth/features':{'emailVerification':True,'phoneVerification':False},'api/auth/email/start':{},'api/auth/email/confirm':{'emailProof':'fixture-only'},'api/auth/password/forgot':{}}
        return route.fulfill(status=200 if name in fixtures else 503,json=fixtures.get(name,{'error':'fixture only'}))
    target=(DIST/name).resolve()
    if not target.is_relative_to(DIST) or not target.is_file():return route.fulfill(status=404,body='not found')
    return route.fulfill(path=target)


def check_eye(page,selector,case,dark):
    input=page.locator(selector)
    eye=input.locator('..').locator('button').first
    input.fill('fixture1234')
    eye.scroll_into_view_if_needed()
    page.mouse.move(0,0)
    page.wait_for_timeout(220)
    def measure():
        return eye.evaluate('''e=>{const f=e.parentElement.querySelector('input'),r=e.getBoundingClientRect(),i=f.getBoundingClientRect(),s=getComputedStyle(e),svg=e.querySelector('svg').getBoundingClientRect();return {x:r.x-i.x,y:r.y-i.y,w:r.width,h:r.height,fw:i.width,fh:i.height,svgX:svg.x-i.x,svgY:svg.y-i.y,transform:s.transform,animation:s.animationName,transition:s.transitionDuration,label:e.getAttribute('aria-label')}}''')
    origin=measure(); measurements={'initial':origin}
    def stable(state):
        g=measure();measurements[state]=g
        for key in ('x','y','w','h','fw','fh'):
            assert abs(g[key]-origin[key])<=.75, f'{case} {selector} {state} moved {key}: {origin[key]} -> {g[key]}'
        assert min(g['x'], g['y'])>=-.75 and g['x']+g['w']<=g['fw']+.75 and g['y']+g['h']<=g['fh']+.75, (case, selector,state,'outside field',g)
        assert abs(g['y']+g['h']/2-g['fh']/2)<=.75,(case,selector,state,'not centered',g)
        assert g['transform']=='none' and g['animation']=='none' and g['transition']=='0s',(case,selector,state,'motion enabled',g)
    # The regression requires waiting for the old 180ms transition to finish.
    rect=eye.bounding_box(); page.mouse.move(rect['x']+rect['width']/2,rect['y']+rect['height']/2)
    page.wait_for_timeout(240)
    stable('hover'); page.mouse.down()
    try:
        page.wait_for_timeout(240);stable('held')
    finally: page.mouse.up()
    stable('released');assert input.get_attribute('type')=='text';assert input.input_value()=='fixture1234';assert measure()['label']!=origin['label']
    page.mouse.move(0,0); eye.focus(); page.wait_for_timeout(240);stable('focused')
    page.keyboard.down('Space')
    try:page.wait_for_timeout(240);stable('keyboard held')
    finally:page.keyboard.up('Space')
    stable('hidden');assert input.get_attribute('type')=='password';assert input.input_value()=='fixture1234';assert measure()['label']==origin['label']
    RESULTS.append({'case':case,'input':selector,'dark':dark,'width':page.viewport_size['width'],'states':measurements})


def run(page, dark):
    page.goto('https://auth-fixture.test/#/login');page.locator('#av-login-password').wait_for();page.evaluate('document.fonts.ready')
    check_eye(page,'#av-login-password','login',dark)
    page.locator('[data-action=to-signup]').click();page.locator('#av-signup-email').fill('fixture@example.invalid');page.locator('.av-form button[type=submit]').click()
    page.locator('.av-otp input').first.fill('123456');page.locator('#av-signup-password').wait_for()
    for key in ('password','confirm'):check_eye(page,'#av-signup-'+key,'signup',dark)
    page.locator('[data-action=to-login]').click();page.locator('[data-action=forgot]').click();page.locator('#av-reset-email').fill('fixture@example.invalid');page.locator('.av-form button[type=submit]').click()
    page.locator('.av-otp input').first.fill('123456');page.locator('.av-form button[type=submit]').click();page.locator('#av-reset-password').wait_for()
    for key in ('password','confirm'):check_eye(page,'#av-reset-'+key,'recovery',dark)


def run_fallback(page,dark):
    page.goto('https://auth-fixture.test/#/login');page.locator('#auth-password').wait_for();page.evaluate('document.fonts.ready')
    check_eye(page,'#auth-password','fallback-login',dark)

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),headless=True,args=['--no-sandbox'])
    if BASELINE:
        context=browser.new_context(viewport={'width':1237,'height':725},service_workers='block')
        page=context.new_page();page.route('**/*',lambda route:route_request(route));page.goto('https://auth-fixture.test/#/login')
        field=page.locator('#av-login-password');field.wait_for();field.focus()
        eye=field.locator('..').locator('button').first
        page.mouse.move(0,0);page.wait_for_timeout(250); before=eye.bounding_box(); box=field.bounding_box()
        eye.hover();page.wait_for_timeout(250); after=eye.bounding_box()
        shift=after['y']-before['y']; overflow=after['y']+after['height']-box['y']-box['height']
        assert shift>10 and overflow>0, (before,after,box)
        print('REPRODUCED baseline hover displacement:',shift,'px; outside field:',overflow,'px',flush=True)
        browser.close();sys.exit(0)
    for w,h in WIDTHS:
        for dark in (False,True):
            for fallback in (False, True):
                ctx=browser.new_context(viewport={'width':w,'height':h},service_workers='block')
                ctx.add_init_script("sessionStorage.setItem('sampa.introSeen','1');history.replaceState({...history.state,sampaAuthIntent:'continue'},'',location.href)")
                if dark:ctx.add_init_script("localStorage.setItem('consult.theme','dark')")
                page=ctx.new_page();page.set_default_timeout(10000);page.route('**/*',lambda route:route_request(route,fallback))
                try:
                    (run_fallback if fallback else run)(page,dark)
                    print('PASS',w,h,'dark' if dark else 'light','fallback' if fallback else 'standalone',flush=True)
                finally:ctx.close()
    browser.close()
print('PASS',len(RESULTS),'password-control cases;',sum(len(r['states']) for r in RESULTS),'geometry samples')
