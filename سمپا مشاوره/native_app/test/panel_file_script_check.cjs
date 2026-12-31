// Run the actual Dart-generated JS in a deterministic fixture, and in real
// Chromium with a restrictive CSP. Nothing in this test uses live site data.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const assert=require('node:assert/strict');
const dart=fs.readFileSync(path.join(__dirname,'../lib/panel_file_bridge.dart'),'utf8');
const host=fs.readFileSync(path.join(__dirname,'../lib/panel_host.dart'),'utf8');
const template=dart.match(/String panelFileBridgeScript[\s\S]*?=>'''([\s\S]*?)''';/)[1];
const nonce='synthetic-owner-test-nonce',sessionKey='sampa.consult.token';
const script=origin=>template.replaceAll('$sampaOrigin',origin).replaceAll('$sessionKey',sessionKey).replaceAll('$nonce',nonce);
const prod='https://sampastudy.ir';
let checks=0;
function equal(actual,expected){assert.deepEqual(actual,expected);checks++;}
function makeVm(origin=prod,session=true){
  const messages=[],events=[],revoked=new Set(),normal=[],pending=[];
  let index=0,failRead=false,aborted=false;
  class Anchor {
    constructor(url='',name=''){this.href=url;this.download=name;}
    click(){normal.push(this.href);return 'original-result';}
    closest(){return this;}
  }
  class Reader {
    readAsDataURL(blob){
      pending.push((async()=>{
        if(failRead){this.onerror();return;}
        if(aborted){this.onabort();return;}
        this.result='data:'+blob.type+';base64,'+Buffer.from(await blob.arrayBuffer()).toString('base64');
        this.onload();
      })());
    }
  }
  const URLMock={
    createObjectURL(){return 'blob:'+origin+'/'+(++index);},
    revokeObjectURL(href){revoked.add(href);}
  };
  const ctx=vm.createContext({
    window:{},location:{origin},sessionStorage:{getItem:k=>session&&k===sessionKey?'mock':null},
    document:{addEventListener:(name,fn,capture)=>events.push({name,fn,capture})},
    URL:URLMock,Blob,FileReader:Reader,HTMLAnchorElement:Anchor,
    SampaSaveFile:{postMessage:s=>messages.push(JSON.parse(s))},
    fetch:()=>{throw new Error('CSP denied blob fetch');}
  });
  vm.runInContext(script(prod),ctx);
  return {ctx,Anchor,URLMock,messages,events,normal,revoked,settle:()=>Promise.all(pending),setError:v=>failRead=v,setAbort:v=>aborted=v};
}

async function vmTests(){
 const f=makeVm(),b=new Blob([Uint8Array.of(0x25,0x50,0x44,0x46,0,255)],{type:'application/pdf'});
 const u=f.URLMock.createObjectURL(b);
 new f.Anchor(u,'برنامه.pdf').click();
 f.URLMock.revokeObjectURL(u);
 await f.settle();
 equal(f.messages[0],{name:'برنامه.pdf',type:'application/pdf',data:'JVBERgD/',nonce});
 assert.equal(f.revoked.has(u),true);checks++;
 equal(f.events.map(x=>[x.name,x.capture]),[['click',true]]);
 const ics=new Blob(['BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n'],{type:'text/calendar'});
 const v=f.URLMock.createObjectURL(ics);let stopped=false;
 f.events[0].fn({target:new f.Anchor(v,'week.ics'),preventDefault(){stopped=true;}});
 f.URLMock.revokeObjectURL(v);
 await f.settle();
 equal(stopped,true);
 equal(f.messages[1],{name:'week.ics',type:'text/calendar',data:Buffer.from('BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n').toString('base64'),nonce});
 // Multiple exports and reinstallation must keep a single listener.
 vm.runInContext(script(prod),f.ctx);equal(f.events.length,1);
 const w=f.URLMock.createObjectURL(b);new f.Anchor(w,'two.pdf').click();await f.settle();
 equal(f.messages[2].name,'two.pdf');
 const rev=f.URLMock.createObjectURL(b);f.URLMock.revokeObjectURL(rev);new f.Anchor(rev,'old.pdf').click();
 equal(f.messages[3],{error:'unavailable',nonce});
 const empty=f.URLMock.createObjectURL(new Blob([],{type:'application/pdf'}));new f.Anchor(empty,'empty.pdf').click();
 equal(f.messages[4],{error:'size',nonce});
 const large=f.URLMock.createObjectURL(new Blob([new Uint8Array(25*1024*1024+1)],{type:'application/pdf'}));new f.Anchor(large,'huge.pdf').click();
 equal(f.messages[5],{error:'size',nonce});
 f.setError(true);new f.Anchor(w,'read-error.pdf').click();await f.settle();equal(f.messages[6],{error:'read',nonce});
 f.setError(false);f.setAbort(true);new f.Anchor(w,'abort.pdf').click();await f.settle();equal(f.messages[7],{error:'read',nonce});
 // Ordinary URLs, external blob URLs, and anchors without download are not intercepted.
 equal(new f.Anchor('https://sampastudy.ir/api/file','x.pdf').click(),'original-result');
 equal(new f.Anchor('blob:https://example.invalid/x','x.pdf').click(),'original-result');
 equal(new f.Anchor(w,'').click(),'original-result');
 equal(f.normal.length,3);equal(f.messages.length,8);
 // Session and exact origin are checked before installing and before transferring.
 const off=makeVm('https://other.invalid');equal(off.events.length,0);
 const noSession=makeVm(prod,false);equal(noSession.events.length,0);
 f.ctx.sessionStorage.getItem=()=>null;new f.Anchor(w,'signed-out.pdf').click();equal(f.messages.length,8);
 // Ensure actual native guard and intent-based save still belong to this path.
 assert.match(host,/message\.length>36\*1024\*1024\|\|!await currentTrusted\(\)/);checks++;
 assert.match(host,/obj\['nonce'\]!=nonce/);checks++;
 assert.match(host,/types\.contains\(type\)/);checks++;
 assert.match(host,/data\.length>25\*1024\*1024/);checks++;
 assert.match(host,/showDialog<bool>/);checks++;
 assert.match(host,/allow==true&&mounted&&!ending&&installed&&await currentTrusted\(\)/);checks++;
 assert.match(host,/FilePicker\.saveFile\(/);checks++;
 assert.match(host,/panelFileBridgeScript\(nonce\)/);checks++;
 assert.doesNotMatch(host,/fetch\(target\)/);checks++;
 console.log(checks+' file bridge VM assertions passed (exact PDF/ICS bytes, revoke safety, errors and unchanged other clicks)');
}

// Run the actual browser JS behind a local, restrictive CSP. The first case
// uses self fallback as production; the stricter case guarantees fetch(blob:)
// is denied regardless of version-dependent same-origin blob treatment.
async function realBrowser(){
 const http=require('node:http'),os=require('node:os'),{spawn,spawnSync}=require('node:child_process');
 const command=['google-chrome','chromium','chromium-browser'].find(x=>{
   const r=spawnSync(x,['--version'],{stdio:'ignore'});return r.status===0;
 });
 if(!command)throw new Error('Chrome/Chromium required for the CSP fixture');
 for(const strict of [false,true]){
   const profile=fs.mkdtempSync(path.join(os.tmpdir(),'sampa-file-test-'));
   let child,server,timeout;
   try {
     await new Promise((resolve,reject)=>{
       const fixture=origin=>[
         "window.SampaSaveFile={postMessage:s=>messages.push(JSON.parse(s))};",
         'const messages=[];',
         'sessionStorage.setItem('+JSON.stringify(sessionKey)+',"synthetic");',
         script(origin)+';',
         '(async()=>{',
         'let denied=false,blobFetches=0;',
         'try{const b=new Blob(["probe"]);const u=URL.createObjectURL(b);try{await fetch(u)}catch(_){denied=true}finally{URL.revokeObjectURL(u)}}catch(_){denied=true}',
         'const nativeFetch=window.fetch;window.fetch=function(u,...args){if(String(u).startsWith("blob:"))blobFetches++;return nativeFetch.call(this,u,...args)};',
         'const pdf=new Blob([Uint8Array.of(37,80,68,70,0,255)],{type:"application/pdf"});',
         'const u=URL.createObjectURL(pdf),a=document.createElement("a");a.href=u;a.download="source.pdf";a.click();URL.revokeObjectURL(u);',
         'const ics=new Blob(["BEGIN:VCALENDAR\\r\\nEND:VCALENDAR\\r\\n"],{type:"text/calendar"});',
         'const w=URL.createObjectURL(ics),b=document.createElement("a");b.href=w;b.download="week.ics";document.body.appendChild(b);',
         'b.dispatchEvent(new MouseEvent("click",{bubbles:true,cancelable:true}));URL.revokeObjectURL(w);',
         'for(let i=0;i<100&&messages.length<2;i++)await new Promise(r=>setTimeout(r,25));',
         'const expired=URL.createObjectURL(pdf);URL.revokeObjectURL(expired);const c=document.createElement("a");c.href=expired;c.download="expired.pdf";c.click();',
         'const find=n=>messages.find(x=>x.name===n);',
         'const p=find("source.pdf"),i=find("week.ics");',
         'const result={denied,ok:!!p&&p.type==="application/pdf"&&p.data==="JVBERgD/"&&p.nonce==='+JSON.stringify(nonce)+'&&!!i&&i.type==="text/calendar"&&atob(i.data)==="BEGIN:VCALENDAR\\r\\nEND:VCALENDAR\\r\\n"&&i.nonce==='+JSON.stringify(nonce)+'&&messages.some(x=>x.error==="unavailable"&&x.nonce==='+JSON.stringify(nonce)+')&&blobFetches===0};',
         'const report=new Image();report.src="/report?value="+encodeURIComponent(JSON.stringify(result));document.body.appendChild(report);',
         '})().catch(()=>{const report=new Image();report.src="/report?value="+encodeURIComponent(JSON.stringify({ok:false}));document.body.appendChild(report)});'
       ].join('\n');
       server=http.createServer((req,res)=>{
         const u=new URL(req.url,'http://127.0.0.1');
         if(u.pathname==='/report'){
           try{
             const result=JSON.parse(u.searchParams.get('value'));
             res.writeHead(204);res.end();
             assert.equal(result.ok,true);
             if(strict)assert.equal(result.denied,true);
             console.log('Real Chromium CSP ('+(strict?'connect-src none':'default-src self')+'): direct blob fetch denied='+result.denied+'; PDF + ICS exact bytes and revoke error passed');
             resolve();
           }catch(e){reject(e);}
           return;
         }
         if(u.pathname==='/fixture.js'){
           res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'});res.end(fixture('http://127.0.0.1:'+server.address().port));return;
         }
         res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'self'; object-src 'none'; base-uri 'none'; "+(strict?"connect-src 'none';":"")});
         res.end('<!doctype html><meta charset="utf-8"><body><script src="/fixture.js"></script></body>');
       });
       server.on('error',reject);server.listen(0,'127.0.0.1',()=>{
         child=spawn(command,['--headless=new','--disable-gpu','--no-sandbox','--disable-dev-shm-usage','--no-first-run','--no-default-browser-check','--user-data-dir='+profile,'http://127.0.0.1:'+server.address().port],{stdio:'ignore'});
         child.on('error',reject);child.once('exit',code=>reject(new Error('Chrome exited before CSP result: '+code)));
       });
       timeout=setTimeout(()=>reject(new Error('Chrome CSP fixture timeout')),30000);
     });
   }finally{
     clearTimeout(timeout);
     if(child){child.kill('SIGTERM');await new Promise(r=>{if(child.exitCode!==null)return r();child.once('exit',r);setTimeout(r,1000)});}
     if(server)server.close();
     fs.rmSync(profile,{recursive:true,force:true,maxRetries:8,retryDelay:250});
   }
 }
}
(async()=>{await vmTests();if(process.argv.includes('--real-browser'))await realBrowser();})().catch(e=>{console.error(e);process.exitCode=1;});
