import {test} from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {buyerIdentityConfig,buildBuyerChallenge,readBuyerEvidence,createBuyerIdentityProvider,type BuyerIdentityConfig} from "../api/buyerEligibilityProvider";
const now=1_800_000_000_000;
const config:BuyerIdentityConfig={url:"https://identity.example.invalid/sampa-proof",issuer:"fixture-provider",approvalRef:"fixture-approval",key:Buffer.alloc(32,7)};
const account={studentId:"1".repeat(24),verifiedPhone:"09120000000",claimId:"fixture-claim"};
const makeChallenge=()=>buildBuyerChallenge(config,account,now,"fixture-nonce")!;
const sign=(body:string)=>createHmac("sha256",config.key).update("response-v1\0"+body).digest("hex");
function proof(challenge=makeChallenge(),patch:Record<string,unknown>={}){
 const body=JSON.stringify({...challenge,status:"verified",proofId:"fixture-opaque-proof",kind:"self-adult",independentIdentityVerified:true,identityBoundToAccountVerified:true,ageAtLeast18Verified:true,legalCapacityVerified:true,verifiedAt:now,validUntil:now+86400000,...patch});
 return {body,signature:sign(body)};
}
test("default-off and strict config cannot infer provider from merchant credentials",()=>{
 assert.equal(buyerIdentityConfig({NODE_ENV:"production",CONSULT_ZIBAL_MERCHANT:"fixture"}),undefined);
 const env={NODE_ENV:"production",CONSULT_BUYER_IDENTITY_ENABLED:"true",CONSULT_BUYER_IDENTITY_APPROVAL_REF:"fixture-approval",CONSULT_BUYER_IDENTITY_URL:config.url,CONSULT_BUYER_IDENTITY_ISSUER:config.issuer,CONSULT_BUYER_IDENTITY_HMAC_KEY:config.key.toString("hex")};
 assert.ok(buyerIdentityConfig(env));
 for(const url of ["http://identity.example.invalid","https://127.0.0.1","https://localhost","https://a.local","https://good.com/?key=bad","https://user:pw@good.com/","https://good.com:9000"])assert.equal(buyerIdentityConfig({...env,CONSULT_BUYER_IDENTITY_URL:url}),undefined);
 assert.equal(buyerIdentityConfig({...env,NODE_ENV:"test"}),undefined);
 assert.equal(buyerIdentityConfig({...env,CONSULT_BUYER_IDENTITY_HMAC_KEY:"short"}),undefined);
});
test("request has bound opaque contact, never raw personal data",()=>{
 const c=makeChallenge();assert.equal(c.studentId,account.studentId);
 assert.doesNotMatch(JSON.stringify(c),/09120000000/);
 assert.equal(c.contactBinding.length,64);
 assert.notEqual(c.contactBinding,buildBuyerChallenge(config,{...account,verifiedPhone:"09120000001"},now,"fixture-nonce")!.contactBinding);
 assert.equal(buildBuyerChallenge(config,{...account,verifiedPhone:"unverified"},now),undefined);
});
test("valid signed proof is adult/identity/authority and challenge bound",()=>{
 const c=makeChallenge(),{body,signature}=proof(c);
 const verified=readBuyerEvidence(config,c,body,signature,now)!;
 assert.equal(verified.decision,"self-adult");assert.equal(verified.validUntil,now+86400000);
 assert.match(verified.proofId,/^[a-f0-9]{64}$/);assert.notEqual(verified.proofId,"fixture-opaque-proof");
 assert.equal(readBuyerEvidence(config,c,body,"0".repeat(64),now),undefined);
 assert.equal(readBuyerEvidence(config,{...c,nonce:"new-nonce"},body,signature,now),undefined);
 assert.equal(readBuyerEvidence(config,c,body,signature,now+31000),undefined);
});
test("signed minors, generic guardians, unverified identities, mismatches and invalid validity fail closed",()=>{
 for(const patch of [{ageAtLeast18Verified:false},{independentIdentityVerified:false},{identityBoundToAccountVerified:false},{legalCapacityVerified:false},{kind:"guardian",authorityForBeneficiaryVerified:true},{status:"unverified"},{status:"minor"},{studentId:"2".repeat(24)},{issuer:"other"},{contactBinding:"0".repeat(64)},{claimId:"other"},{nonce:"other"},{validUntil:now-1},{validUntil:now+91*86400000},{verifiedAt:now+6000},{proofId:"spaces invalid"}]){
  const c=makeChallenge(),{body,signature}=proof(c,patch);assert.equal(readBuyerEvidence(config,c,body,signature,now),undefined,JSON.stringify(patch));
 }
});
test("synthetic transport only: success, 503, timeout, invalid signature and oversized bodies",async()=>{
 const good=async(_url:unknown,init?:RequestInit)=>{
  assert.equal(init?.redirect,"error");assert.doesNotMatch(String(init?.body),/09120000000/);
  const c=JSON.parse(String(init?.body)),{body,signature}=proof(c);
  return new Response(body,{status:200,headers:{"X-Sampa-Signature":signature}});
 };
 assert.equal((await createBuyerIdentityProvider(config,()=>now,good as typeof fetch)(account))?.decision,"self-adult");
 for(const bad of [async()=>new Response("",{status:503}),async()=>{throw Error("fixture-timeout")},async()=>new Response("x".repeat(5000),{status:200,headers:{"X-Sampa-Signature":"0".repeat(64)}}),async()=>new Response(proof().body,{status:200})]){
  assert.equal(await createBuyerIdentityProvider(config,()=>now,bad as typeof fetch)(account),undefined);
 }
});
