// Local HTTPS-only fixture for the actual 0.2.8 Blob-download interception.
// No live-site account, remote endpoint, credentials, or production secrets.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const https=require('node:https'),os=require('node:os'),{spawn,spawnSync,execFileSync}=require('node:child_process');
const app=fs.readFileSync(path.join(__dirname,'../api/app.ts'),'utf8');
const panel=fs.readFileSync(path.join(__dirname,'../native_app/lib/panel_host.dart'),'utf8');
const expected="default-src 'self'; media-src 'self' blob:; img-src 'self' blob: data:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'";
const base=app.match(/const defaultContentSecurityPolicy\s*=\s*"([^"]+)";/)[1];
const extra=app.match(/const spaEntryContentSecurityPolicy\s*=\s*defaultContentSecurityPolicy\s*\+\s*"([^"]+)";/)[1];
assert.equal(base,expected,'All original CSP directives must remain unchanged');
assert.equal(extra,"; connect-src 'self' blob:",'Only local blob reads are added');
assert.equal((app.match(/"Content-Security-Policy"/g)||[]).length,3,'Only global default and the two exact SPA entry overrides');
assert.match(app,/app\.use\(\(req, res, next\) => \{\s*res\.set\(\{\s*"Content-Security-Policy":defaultContentSecurityPolicy,/);
assert.match(app,/app\.get\("\/",handle\(async \(_, res\) => \{\s*const html = await publicDocument\("index", publicOffers\);\s*res\.set\(\{"Cache-Control":"private, no-store","Content-Security-Policy":spaEntryContentSecurityPolicy\}\)/);
assert.match(app,/if\(req\.path==="\/"\)res\.set\("Content-Security-Policy",spaEntryContentSecurityPolicy\);/);
const snippet=panel.match(/const original=HTMLAnchorElement\.prototype\.click;[\s\S]*?(?=    document\.addEventListener\("click", e=>\{)/)[0];
assert.match(snippet,/fetch\(target\)\.then/,'Fixture uses original native 0.2.8 fetch interception');
const nonce='synthetic';
const expectedPdf='JVBERgD/';
const expectedIcs=Buffer.from('BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n').toString('base64');
const cmd=['google-chrome','chromium','chromium-browser'].find(x=>spawnSync(x,['--version'],{stdio:'ignore'}).status===0);
async function run(){
 if(!cmd)throw Error('Real Chrome/Chromium required');
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'sampa-csp-fixture-'));
 let other,server,child,timeout;
 try {
  // Ephemeral local fixture certificate, never an app signing/transport key.
  const key=path.join(tmp,'fixture.key'),cert=path.join(tmp,'fixture.crt');
  execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=localhost','-addext','subjectAltName=IP:127.0.0.1','-keyout',key,'-out',cert],{stdio:'ignore'});
  const tls={key:fs.readFileSync(key),cert:fs.readFileSync(cert)};
  let hits=0;
  other=https.createServer(tls,(_,res)=>{hits++;res.writeHead(200,{'Content-Type':'text/plain','Access-Control-Allow-Origin':'*'});res.end('cross-ok');});
  await new Promise((resolve,reject)=>{other.once('error',reject);other.listen(0,'127.0.0.1',resolve)});
  const foreign='https://127.0.0.1:'+other.address().port+'/probe';
  const results={};
  for(const mode of ['control','original','candidate']){
   const before=hits;
   const fixture=origin=>[
    'const files=[],violations=[];',
    'window.SampaSaveFile={postMessage:s=>files.push(JSON.parse(s))};',
    'document.addEventListener("securitypolicyviolation",e=>violations.push({directive:e.effectiveDirective,blocked:e.blockedURI}));',
    snippet.replaceAll('$sampaOrigin',origin).replaceAll('$nonce',nonce),
    '(async()=>{',
    'function exportFile(blob,name){const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);}',
    'exportFile(new Blob([Uint8Array.of(37,80,68,70,0,255)],{type:"application/pdf"}),"plan.pdf");',
    'exportFile(new Blob(["BEGIN:VCALENDAR\\r\\nEND:VCALENDAR\\r\\n"],{type:"text/calendar;charset=utf-8"}),"plan.ics");',
    'let foreignAllowed=false,sameAllowed=false;',
    'try{foreignAllowed=(await (await fetch('+JSON.stringify(foreign)+')).text())==="cross-ok"}catch(_){}',
    'try{sameAllowed=(await (await fetch("/same")).text())==="same-ok"}catch(_){}',
    'for(let i=0;i<100&&files.length<2;i++)await new Promise(r=>setTimeout(r,25));',
    'await new Promise(r=>setTimeout(r,100));',
    'await fetch("/report",{method:"POST",body:JSON.stringify({files,foreignAllowed,sameAllowed,violations})});',
    '})().catch(async()=>{await fetch("/report",{method:"POST",body:"{}"});});'
   ].join('\n');
   let result=await new Promise((resolve,reject)=>{
    server=https.createServer(tls,(req,res)=>{
     if(req.url==='/fixture.js'){
      res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'});res.end(fixture('https://127.0.0.1:'+server.address().port));return;
     }
     if(req.url==='/same'){res.writeHead(200,{'Content-Type':'text/plain'});res.end('same-ok');return;}
     if(req.url==='/report'&&req.method==='POST'){
      let data='';req.on('data',chunk=>{data+=chunk;assert.ok(data.length<10000)});req.on('end',()=>{try{res.writeHead(204);res.end();resolve(JSON.parse(data))}catch(e){reject(e)}});return;
     }
     const headers={'Content-Type':'text/html; charset=utf-8'};
     if(mode==='original')headers['Content-Security-Policy']=base;
     if(mode==='candidate')headers['Content-Security-Policy']=base+extra;
     res.writeHead(200,headers);res.end('<!doctype html><meta charset="utf-8"><body><script src="/fixture.js"></script></body>');
    });
    server.once('error',reject);
    server.listen(0,'127.0.0.1',()=>{
     const profile=path.join(tmp,mode);
     child=spawn(cmd,['--headless=new','--disable-gpu','--no-sandbox','--disable-dev-shm-usage','--no-first-run','--disable-background-networking','--disable-component-update','--disable-sync','--no-default-browser-check','--ignore-certificate-errors','--user-data-dir='+profile,'https://127.0.0.1:'+server.address().port],{stdio:'ignore'});
     child.once('error',reject);child.once('exit',code=>reject(Error('Chrome exited without result: '+code)));
    });
    timeout=setTimeout(()=>reject(Error('CSP fixture timeout: '+mode)),30000);
   });
   clearTimeout(timeout);timeout=null;
   child.kill('SIGTERM');await new Promise(r=>{if(child.exitCode!==null)return r();child.once('exit',r);setTimeout(r,1000)});child=null;
   await new Promise(r=>server.close(r));server=null;
   assert.equal(result.sameAllowed,true,'Same-origin HTTPS API must stay available');
   const expectedBytes=mode==='candidate'||mode==='control';
   if(expectedBytes){
    const files=new Map(result.files.map(x=>[x.name,x]));
    assert.equal(files.size,2);
    assert.deepEqual(files.get('plan.pdf'),{name:'plan.pdf',type:'application/pdf',data:expectedPdf,nonce});
    assert.deepEqual(files.get('plan.ics'),{name:'plan.ics',type:'text/calendar;charset=utf-8',data:expectedIcs,nonce});
   }
   if(mode==='control') {
    assert.equal(result.foreignAllowed,true,'Cross-origin test endpoint must be TLS/CORS reachable without CSP');
    assert.equal(hits-before,1);
   }else{
    assert.equal(result.foreignAllowed,false,'Cross-origin HTTPS is still forbidden');
    assert.equal(hits-before,0,'CSP must block the request before external access');
    assert.ok(result.violations.some(v=>v.directive==='connect-src'&&v.blocked.startsWith('https://127.0.0.1')),'CSP must report connection violation');
   }
   // Some Chromium versions consider blob: URLs to match self. Record whether
   // baseline reproduces; the candidate must save exact bytes regardless.
   if(mode==='original'){
     assert.ok([0,2].includes(result.files.length),'Unanticipated partial original export');
     if(result.files.length===0) assert.ok(result.violations.some(v=>v.directive==='connect-src'&&v.blocked.startsWith('blob')),'Original export failure must be CSP, not an unrelated cause');
   }
   results[mode]={downloadCount:result.files.length,sameOriginAllowed:result.sameAllowed,crossOriginAllowed:result.foreignAllowed,crossOriginRequests:hits-before};
  }
  console.log('Verified local HTTPS Chrome old Android export + document-only CSP policy: '+JSON.stringify(results));
 }finally{
  if(timeout)clearTimeout(timeout);
  if(child)child.kill('SIGTERM');
  if(server)server.close();
  if(other)other.close();
  fs.rmSync(tmp,{recursive:true,force:true});
 }
}
if(!process.argv.includes('--static-only'))run().catch(e=>{console.error(e);process.exitCode=1;});
else console.log('Exact original CSP, root-only override, and old native bridge verified');
