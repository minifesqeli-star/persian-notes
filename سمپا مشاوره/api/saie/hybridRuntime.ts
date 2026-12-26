/* Production adapter. Explicit SAIE deployment gate + prior consulting policy.
 * No client credentials, custom URL, model or user prompt can reach this path. */
import { appConfig,type LLMConfig } from "../../../server/src/services/ai/providerConfig.js";
import { AIGatewayError,createAIGateway } from "../../../server/src/services/ai/gateway.js";
import { readExternalAiPolicy } from "../../consultExternalAiPolicy";
import { access,db } from "../db";
import { feature } from "../billing";
import {createSaieHybrid,SaieProviderError,type SaieGate,type ProviderFailure,type SaieTransport,type SaieBudgetRequest} from "./hybrid";
const directGateway=createAIGateway({maxRetries:0});
const categories:Record<AIGatewayError["category"],ProviderFailure>={
 configuration_error:"configuration",authentication_error:"authentication",invalid_request:"invalid-request",
 rate_limited:"quota",provider_unavailable:"unavailable",network_error:"network",timeout:"timeout",
 malformed_response:"malformed",internal_error:"unknown",
};
const falseGate=():SaieGate=>({policy:null,subjectEvidence:null,role:"other",accessConfirmed:false,featureAllowed:false,consent:false});
function approvedConfig():LLMConfig|null{
 if(process.env.CONSULT_SAIE_EXTERNAL_ENABLED!=="true"||process.env.CONSULT_EXTERNAL_AI_ENABLED!=="true"||
  process.env.AI_PROVIDER!=="openai"||!process.env.OPENAI_API_KEY)return null;
 const config=appConfig();
 // Do not use personal key settings, reverse proxies or custom compatible providers.
 return config?.baseUrl.replace(/\/+$/,"")==="https://api.openai.com/v1"?config:null;
}
function policyAt(now:number){
 const environment=process.env.NODE_ENV==="production"?"production":process.env.NODE_ENV==="test"?"test":"staging";
 const policy=readExternalAiPolicy(process.env.CONSULT_EXTERNAL_AI_POLICY,environment,now);
 return policy&&process.env.CONSULT_SAIE_EXTERNAL_POLICY_VERSION===policy.version?policy:null;
}
function dailyTokenCap(){
 const raw=Number(process.env.CONSULT_SAIE_DAILY_TOKEN_CAP??12000);
 return Number.isSafeInteger(raw)&&raw>=1000&&raw<=20000?raw:12000;
}
/** Instantiate per authenticated HTTP operation. uid/sid must be server-derived;
 * the authorization closure independently checks coach relation, feature and consent on each attempt. */
export function createSaieHybridForCase({uid,sid}:{uid:string;sid:unknown}){
 let lastReservedDay:string|undefined,studentKey:string|undefined;
 const authorize=async():Promise<SaieGate>=>{
  const now=Date.now(),policy=policyAt(now);
  if(!approvedConfig()||!policy)return falseGate();
  const record=await access(uid,sid,"coach");
  if(record.closed===true||!record.coach||record.coach!==uid)return falseGate();
  await feature(String(record.student),2);
  studentKey=String(record.student);
  const evidence=await db("ai_eligibility").findOne({student:studentKey,policyVersion:policy.version},
    {projection:{_id:0,policyVersion:1,adultVerified:1,regionEligible:1,reviewRef:1,expiresAt:1}});
  return {policy,subjectEvidence:evidence,role:"coach",accessConfirmed:true,featureAllowed:true,
   consent:record.ai===true,planningConsentVersion:record.aiContextVersion};
 };
 const transport:SaieTransport|undefined=approvedConfig()?async input=>{
  const config=approvedConfig();
  if(!config)throw new SaieProviderError("configuration");
  if(input.signal.aborted)throw new SaieProviderError("timeout");
  try{
   const response=await directGateway.chat({resolved:{config,source:"app",usingUserKey:false,providerLabel:"OpenAI",model:config.model,fallback:"none"},
    userId:"saie-server",operation:"consult.saie."+input.operation,messages:input.messages,
    temperature:0,maxTokens:input.maxTokens,timeoutMs:input.timeoutMs});
   return {content:response.content,finishReason:response.finishReason,usage:{inputTokens:response.usage.inputTokens,outputTokens:response.usage.outputTokens,totalTokens:response.usage.totalTokens,estimated:response.usage.isEstimated}};
  }catch(e){throw new SaieProviderError(e instanceof AIGatewayError?categories[e.category]:"unknown");}
 }:undefined;
 const reserve=async(req:SaieBudgetRequest)=>{
  if(!studentKey||!Number.isSafeInteger(req.reservedTokens)||req.reservedTokens<=0||req.reservedTokens>dailyTokenCap())return false;
  const student=studentKey,day=new Date().toISOString().slice(0,10);
  // Reuse the existing consultation-wide daily call counter; each physical
  // attempt reserves budget first. No retry can bypass the other advisor routes.
  try{await db("usage").updateOne({student,day},{$setOnInsert:{calls:0,saieReservedTokens:0}},{upsert:true});}
  catch(e){if((e as {code?:number})?.code!==11000)throw e;}
  const result=await db("usage").updateOne({student,day,calls:{$lt:10},
    $or:[{saieReservedTokens:{$exists:false}},{saieReservedTokens:{$lte:dailyTokenCap()-req.reservedTokens}}]},
    {$inc:{calls:1,saieReservedTokens:req.reservedTokens}});
  if(result.modifiedCount)lastReservedDay=day;
  return result.modifiedCount===1;
 };
 return createSaieHybrid({transport,authorize,reserve,recordUsage:async(_,usage)=>{
  if(studentKey&&lastReservedDay&&Number.isSafeInteger(usage.totalTokens)&&usage.totalTokens!>=0)
   await db("usage").updateOne({student:studentKey,day:lastReservedDay},{$inc:{tokens:usage.totalTokens!}});
 }});
}
