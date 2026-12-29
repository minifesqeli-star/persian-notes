from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from playwright.sync_api import sync_playwright
from PIL import Image,ImageChops
import re,threading,os
root=Path(os.environ.get('SOLAR_DIST','dist')).resolve(); asset=next((root/'assets').glob('*solar-sprite*.svg'))
data=asset.read_text();symbols=re.findall(r'<symbol id="([^"]+)" viewBox="0 0 24 24">([\s\S]*?)</symbol>',data);assert len(symbols)>=50,len(symbols)
css='body{margin:0;background:#fff8ff;color:#77329e}.grid{display:grid;grid-template-columns:repeat(10,48px);gap:0}.cell{display:grid;place-items:center;width:48px;height:48px;--solar-secondary-color:#8e2c72;--solar-secondary-opacity:.5}svg{width:24px;height:24px}body.dark{background:#281137;color:#dcb4fa}body.dark .cell{--solar-secondary-color:#ddfa77;--solar-secondary-opacity:.72}'
pages={}
for mode in ['old','new']:
 for theme in ['light','dark']:
  html=f'<html><head><style>{css}</style></head><body class="{theme}"><div class="grid">' + ''.join(f'<div class="cell"><svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">{inner if mode=="old" else f"<use href=\"/assets/{asset.name}#{name}\"/>"}</svg></div>' for name,inner in symbols)+'</div></body></html>'
  pages[f'/parity-{mode}-{theme}.html']=html.encode()
class Handler(SimpleHTTPRequestHandler):
 def do_GET(self):
  if self.path in pages:
   data=pages[self.path]; self.send_response(200);self.send_header("Content-Type","text/html; charset=utf-8");self.send_header("Content-Length",str(len(data)));self.end_headers();self.wfile.write(data)
  else:super().do_GET()
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(root)));threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 br=pw.chromium.launch(executable_path=os.environ.get('PLAYWRIGHT_CHROMIUM_PATH','/tmp/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
 for theme in ['light','dark']:
  pics=[]
  for mode in ['old','new']:
   p=br.new_page(viewport={'width':480,'height':((len(symbols)+9)//10)*48},device_scale_factor=1)
   p.goto(f'http://127.0.0.1:{server.server_port}/parity-{mode}-{theme}.html',wait_until='networkidle');p.wait_for_timeout(200)
   out=f'/tmp/solar-{mode}-{theme}.png';p.screenshot(path=out);p.close();pics.append(Image.open(out).convert('RGB'))
  diff=ImageChops.difference(*pics); n=sum(1 for i in diff.getdata() if i!=(0,0,0)); print(theme,len(symbols),'differing pixels',n,'out of',diff.width*diff.height, 'bbox',diff.getbbox())
  diff.save(f'/tmp/solar-diff-{theme}.png')
  assert n==0,(theme,n)
 br.close()
print('PASS all sprite symbols pixel-exact in each theme')
