import {createSign} from "node:crypto";
import {statSync} from "node:fs";
import {readFile} from "node:fs/promises";
export type NativePayload={title:string;body:string;category:string;tag:string;ttlSeconds:number;binding?:string};
export type NativeSendResult="accepted"|"invalid"|"retry"|"failed";
export interface NativeTransport{enabled():boolean;send(token:string,payload:NativePayload):Promise<NativeSendResult>}
const oauthEndpoint="https://oauth2.googleapis.com/token";
const config=()=>{
 // Never infer legal availability from the presence of a Google account or old Web Push VAPID keys.
 if(process.env.CONSULT_NATIVE_PUSH_ENABLE!=="true"||process.env.CONSULT_NATIVE_PUSH_POLICY_APPROVED!=="true")return null;
 const project=process.env.CONSULT_NATIVE_PUSH_PROJECT||"",path=process.env.CONSULT_NATIVE_PUSH_CREDENTIALS_FILE||"";
 if(!/^[a-z][a-z0-9-]{4,29}$/.test(project)||!path.startsWith("/"))return null;
 try{const s=statSync(path);if(!s.isFile()||(s.mode&0o077)!==0)return null;}catch{return null;}
 return {project,path};
};
let cached:{value:string;expires:number;project:string;path:string}|undefined;
const b64=(v:unknown)=>Buffer.from(JSON.stringify(v)).toString("base64url");
async function accessToken(c:NonNullable<ReturnType<typeof config>>){
 if(cached?.project===c.project&&cached.path===c.path&&cached.expires>Date.now()+60000)return cached.value;
 const raw=JSON.parse(await readFile(c.path,"utf8")) as {type?:string;client_email?:string;private_key?:string;project_id?:string};
 if(raw.type!=="service_account"||raw.project_id!==c.project||typeof raw.client_email!=="string"||!raw.client_email.endsWith(".gserviceaccount.com")||typeof raw.private_key!=="string")throw Error("Invalid push credentials");
 const now=Math.floor(Date.now()/1000),j=b64({alg:"RS256",typ:"JWT"})+"."+b64({iss:raw.client_email,scope:"https://www.googleapis.com/auth/firebase.messaging",aud:oauthEndpoint,iat:now,exp:now+3600});
 const assertion=j+"."+createSign("RSA-SHA256").update(j).sign(raw.private_key,"base64url");
 const res=await fetch(oauthEndpoint,{method:"POST",redirect:"error",headers:{"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion}),signal:AbortSignal.timeout(7000)});
 if(!res.ok)throw Error("Push authorization unavailable");
 const v=await res.json() as {access_token?:string;expires_in?:number};
 if(typeof v.access_token!=="string"||!Number.isFinite(v.expires_in))throw Error("Push authorization unavailable");
 cached={value:v.access_token,expires:Date.now()+1000*Math.min(3600,v.expires_in!),project:c.project,path:c.path};return cached.value;
}
export function fcmPayload(token:string,p:NativePayload){
 return {message:{token,data:{category:p.category,tag:p.tag,binding:p.binding||""},android:{ttl:Math.max(1,Math.floor(p.ttlSeconds))+"s",priority:p.category==="meetings"||p.category==="messages"?"HIGH":"NORMAL"}}};
}
export const fcmTransport:NativeTransport={
 enabled:()=>!!config(),
 async send(token,payload){
  const c=config();if(!c)return "retry";
  try{
   const bearer=await accessToken(c);
   const res=await fetch("https://fcm.googleapis.com/v1/projects/"+c.project+"/messages:send",{method:"POST",redirect:"error",headers:{authorization:"Bearer "+bearer,"content-type":"application/json"},body:JSON.stringify(fcmPayload(token,payload)),signal:AbortSignal.timeout(10000)});
   if(res.ok)return "accepted";
   // Never log provider response; might echo a registration token. 400 may be an invalid payload.
   const v=await res.json().catch(()=>({})) as {error?:{details?:{errorCode?:string}[]}};
   if(v.error?.details?.some(d=>d.errorCode==="UNREGISTERED"))return "invalid";
   if(res.status===401){cached=undefined;return "retry";}
   return res.status===429||res.status>=500?"retry":"failed";
  }catch{return "retry";}
 }
};
