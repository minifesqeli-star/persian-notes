import {createHash,createHmac,randomUUID,timingSafeEqual} from "node:crypto";

/** SamPa-side adapter protocol v1, not a claimed public Zibal endpoint.
 * Only a contracted identity service or operator-managed bridge performing
 * genuine independent evidence checks may implement this protocol. */
export type BuyerIdentityInput={studentId:string;verifiedPhone:string;claimId:string};
export type VerifiedBuyerAuthority={proofId:string;decision:"self-adult";validUntil:number};
export type BuyerIdentityProvider=(input:BuyerIdentityInput)=>Promise<VerifiedBuyerAuthority|undefined>;
export type BuyerIdentityConfig={url:string;key:Buffer;issuer:string;approvalRef:string};
const ID=/^[A-Za-z0-9_-]{1,100}$/;
const STUDENT=/^[a-f0-9]{24}$/;
const PHONE=/^09\d{9}$/;
const MAX_TTL=90*86400000;
const PURPOSE="sampa-purchase-authority-v1";
const MAX_RESPONSE=4096;
function mac(key:Buffer,purpose:string,value:string){return createHmac("sha256",key).update(purpose+"\0"+value).digest("hex");}
function secureMatch(a:string,b:string){return /^[a-f0-9]{64}$/.test(a)&&/^[a-f0-9]{64}$/.test(b)&&timingSafeEqual(Buffer.from(a,"hex"),Buffer.from(b,"hex"));}
/** Strict default-off: no provider URL is inferred from Zibal's payment API. */
export function buyerIdentityConfig(env:NodeJS.ProcessEnv=process.env):BuyerIdentityConfig|undefined{
 if(env.NODE_ENV!=="production"||env.CONSULT_BUYER_IDENTITY_ENABLED!=="true")return;
 // This is a real contract/config reference, not a fabricated release approval.
 const approvalRef=env.CONSULT_BUYER_IDENTITY_APPROVAL_REF?.trim();
 if(!approvalRef||approvalRef.length>120)return;
 try{
  const url=new URL(env.CONSULT_BUYER_IDENTITY_URL||"");
  const issuer=env.CONSULT_BUYER_IDENTITY_ISSUER||"",secret=env.CONSULT_BUYER_IDENTITY_HMAC_KEY||"";
  if(url.protocol!=="https:"||url.port&&url.port!=="443"||url.username||url.password||url.search||url.hash||!ID.test(issuer)||!/^([a-f0-9]{2}){32,64}$/.test(secret))return;
  if(url.hostname==="localhost"||url.hostname.endsWith(".local")||/^\[|^\d+\./.test(url.hostname))return;
  return {url:url.toString(),issuer,approvalRef,key:Buffer.from(secret,"hex")};
 }catch{return;}
}
type Challenge={protocol:typeof PURPOSE;issuer:string;studentId:string;contactBinding:string;claimId:string;nonce:string;issuedAt:number};
type SignedEvidence={protocol:typeof PURPOSE;issuer:string;studentId:string;contactBinding:string;claimId:string;nonce:string;status:"verified";proofId:string;kind:"self-adult"|"guardian";independentIdentityVerified:true;identityBoundToAccountVerified:true;ageAtLeast18Verified:true;legalCapacityVerified:true;authorityForBeneficiaryVerified?:true;verifiedAt:number;validUntil:number};
export function verifiedContactBinding(config:BuyerIdentityConfig,studentId:string,verifiedPhone:string):string|undefined{
 if(!STUDENT.test(studentId)||!PHONE.test(verifiedPhone))return;
 return mac(config.key,"contact-v1",config.issuer+"\0"+studentId+"\0"+verifiedPhone);
}
export function buildBuyerChallenge(config:BuyerIdentityConfig,input:BuyerIdentityInput,now:number,nonce:string=randomUUID()):Challenge|undefined{
 if(!STUDENT.test(input.studentId)||!PHONE.test(input.verifiedPhone)||!ID.test(input.claimId)||!ID.test(nonce)||!Number.isSafeInteger(now)||now<0)return;
 // No raw phone, name, national ID, DOB or other PII sent. A contracted bridge
 // can compute the same HMAC binding from the number it independently verified.
 const contactBinding=verifiedContactBinding(config,input.studentId,input.verifiedPhone)!;
 return {protocol:PURPOSE,issuer:config.issuer,studentId:input.studentId,contactBinding,claimId:input.claimId,nonce,issuedAt:now};
}
export function readBuyerEvidence(config:BuyerIdentityConfig,challenge:Challenge,raw:string,signature:string,now:number):VerifiedBuyerAuthority|undefined{
 if(Buffer.byteLength(raw)>MAX_RESPONSE||!secureMatch(signature,mac(config.key,"response-v1",raw)))return;
 try{
  const e=JSON.parse(raw) as SignedEvidence;
  if(!e||typeof e!=="object"||e.protocol!==PURPOSE||e.issuer!==challenge.issuer||e.studentId!==challenge.studentId||e.contactBinding!==challenge.contactBinding||e.claimId!==challenge.claimId||e.nonce!==challenge.nonce||e.status!=="verified"||!/^[A-Za-z0-9_-]{16,100}$/.test(e.proofId)||!["self-adult","guardian"].includes(e.kind)||e.independentIdentityVerified!==true||e.identityBoundToAccountVerified!==true||e.ageAtLeast18Verified!==true||e.legalCapacityVerified!==true)return;
  // Legal authority is not inferred from grade, OTP, card, adult age alone,
  // or asserted family relationship. A guardian's exact beneficiary must be independently verified.
  // Current order flow cannot capture order-specific separately authenticated guardian
  // assent automatically. Route any guardian evidence to the real manual-review path.
  if(e.kind!=="self-adult")return;
  if(!Number.isSafeInteger(e.verifiedAt)||e.verifiedAt<challenge.issuedAt-5*60_000||e.verifiedAt>now+5_000||!Number.isSafeInteger(e.validUntil)||e.validUntil<=now||e.validUntil>now+MAX_TTL||now-challenge.issuedAt>30_000)return;
  return {proofId:createHash("sha256").update("proof-id-v1\0"+e.issuer+"\0"+e.proofId).digest("hex"),decision:e.kind,validUntil:e.validUntil};
 }catch{return;}
}
async function boundedResponse(response:Response){
 const reader=response.body?.getReader();
 if(!reader)return "";
 const segments:Uint8Array[]=[];let total=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>MAX_RESPONSE){await reader.cancel();return "";}segments.push(value);}return Buffer.concat(segments).toString("utf8");}
 finally{reader.releaseLock();}
}
export function createBuyerIdentityProvider(config:BuyerIdentityConfig,now=Date.now,transport=fetch):BuyerIdentityProvider {
 return async(input)=>{
  const challenge=buildBuyerChallenge(config,input,now());
  if(!challenge)return;
  const body=JSON.stringify(challenge);
  try{
   const response=await transport(config.url,{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json","X-Sampa-Signature":mac(config.key,"request-v1",body)},body,redirect:"error",signal:AbortSignal.timeout(6000),cache:"no-store"});
   if(response.status!==200)return;
   return readBuyerEvidence(config,challenge,await boundedResponse(response),response.headers.get("X-Sampa-Signature")||"",now());
  }catch{return;}
 };
}
