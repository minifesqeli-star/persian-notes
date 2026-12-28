import {readFile,mkdtemp,writeFile,mkdir,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {spawn,execFileSync} from "node:child_process";
import {createServer} from "node:net";
import {request} from "node:http";
import type {Express} from "express";
import type {AddressInfo} from "node:net";
import type {TestContext} from "node:test";

const sleep=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
async function loopbackPort(){
  const s=createServer();
  await new Promise<void>((resolve,reject)=>s.once("error",reject).listen(0,"127.0.0.1",resolve));
  const port=(s.address() as AddressInfo).port;
  await new Promise<void>((resolve,reject)=>s.close(e=>e?reject(e):resolve()));
  return port;
}
/** Execute the checked-in route block itself through a real isolated Nginx
 * process; only loopback upstream/ports and non-TLS test wrapper differ.
 * No global Nginx config or real certificates are read or changed. */
export async function examProxyHarness(app:Express,t:TestContext,nginx:string){
  const origin=app.listen(0,"127.0.0.1");
  await new Promise<void>((resolve,reject)=>origin.once("listening",resolve).once("error",reject));
  const upstream=(origin.address() as AddressInfo).port;
  t.after(()=>new Promise<void>(resolve=>origin.close(()=>resolve())));
  const dir=await mkdtemp(join(tmpdir(),"sampa-proxy-"));
  const port=await loopbackPort(),checked=await readFile(new URL("../deploy/sampastudy.ir.conf",import.meta.url),"utf8");
  const route=checked.match(/location ~ "\^\/api\/exams\/\[a-f0-9\]\{24\}\/file\$" \{[^}]+\}/)?.[0];
  const global=checked.match(/client_max_body_size 6m;/)?.[0];
  if(!route||!global)throw new Error("Missing checked-in proxy route limits");
  for(const d of ["client","proxy","fastcgi","uwsgi","scgi"])await mkdir(join(dir,d));
  const conf=join(dir,"nginx.conf");
  await writeFile(conf,`worker_processes 1;
daemon off;
pid nginx.pid;
error_log error.log notice;
events { worker_connections 128; }
http {
  access_log off;
  client_body_temp_path client;
  proxy_temp_path proxy;
  fastcgi_temp_path fastcgi;
  uwsgi_temp_path uwsgi;
  scgi_temp_path scgi;
  server {
    listen 127.0.0.1:${port};
    ${global}
    proxy_http_version 1.1;
    ${route.replace("127.0.0.1:4080","127.0.0.1:"+upstream)}
    location / {proxy_pass http://127.0.0.1:${upstream};}
  }
}`);
  execFileSync(nginx,["-p",dir+"/","-c",conf,"-t"],{stdio:"pipe"});
  const worker=spawn(nginx,["-p",dir+"/","-c",conf],{stdio:"ignore"});
  t.after(async()=>{
    worker.kill("SIGTERM");
    await Promise.race([new Promise<void>(r=>worker.once("exit",()=>r())),sleep(1500)]);
    if(worker.exitCode===null)worker.kill("SIGKILL");
    await rm(dir,{recursive:true,force:true});
  });
  const url="http://127.0.0.1:"+port;
  for(let i=0;i<60;i++){
    try{const response=await fetch(url+"/api/health",{signal:AbortSignal.timeout(1000)});if(response.status)return {url,port};}catch{}
    if(worker.exitCode!==null)break;
    await sleep(50);
  }
  throw new Error("Isolated Nginx startup failed: "+await readFile(join(dir,"error.log"),"utf8").catch(()=>"no log"));
}
// For requests larger than proxy cap, send headers only. A 413 must arrive
// without asking for the body, which proves proxy rejection rather than app.
export async function rejectedBeforeBody(port:number,path:string,bytes:number,auth:string){
  return new Promise<number>((resolve,reject)=>{
    const req=request({hostname:"127.0.0.1",port,path,method:"POST",headers:{Authorization:auth,"Content-Type":"application/pdf","Content-Length":bytes,Expect:"100-continue"}},res=>{res.resume();resolve(res.statusCode||0);req.end();});
    req.once("continue",()=>{req.destroy();reject(new Error("Proxy unexpectedly accepted over-limit headers"));});
    req.once("error",reject);req.setTimeout(3000,()=>{req.destroy();reject(new Error("Proxy response timed out"));});req.flushHeaders();
  });
}
