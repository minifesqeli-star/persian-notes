import {supply,sum} from "./math";
import {rates} from "./rates";
// Isolated, synthetic fixed-supply activity reward calculation only.
// The CP reference ratebook is not an approved SCM exchange rate.
// No wallet, payout, blockchain, price, settlement or production adapter.
export type PilotRule=Readonly<{code:string;microScmPerUnit:bigint;maxQuantity:number}>;
export type PilotPolicy=Readonly<{mode:"synthetic";id:string;period:string;ownerDecision:string;independentDecision:string;budget:bigint;rules:readonly PilotRule[]}>;
export type PilotEvidence=Readonly<{reference:string;member:string;code:string;quantity:number;period:string;policyId:string;reviewedBy:string;originator:string}>;
type Award=Readonly<PilotEvidence&{microScm:bigint;policyFingerprint:string}>;
export type PilotState=Readonly<{unallocated:bigint;wallets:Readonly<Record<string,bigint>>;awards:readonly Award[]}>;
const ref=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9_-]{8,128}$/.test(v);
function need(v:unknown,code:string):asserts v{if(!v)throw Error(code);}
export function createPilot():PilotState{return {unallocated:supply,wallets:{},awards:[]};}
export function pilotInvariant(state:PilotState){
 const totals=new Map<string,bigint>(),ids=new Set<string>();
 for(const award of state.awards){
  if(ids.has(award.reference)||award.microScm<=0n)return false;
  ids.add(award.reference);totals.set(award.member,(totals.get(award.member)||0n)+award.microScm);
 }
 return state.unallocated>=0n&&Object.values(state.wallets).every(v=>v>=0n)&&state.unallocated+sum(Object.values(state.wallets))===supply&&
  Object.keys(state.wallets).length===totals.size&&Object.entries(state.wallets).every(([member,balance])=>totals.get(member)===balance);
}
function validate(policy:PilotPolicy){
 need(policy.mode==="synthetic"&&ref(policy.id)&&ref(policy.period)&&ref(policy.ownerDecision)&&ref(policy.independentDecision)&&policy.ownerDecision!==policy.independentDecision,"PILOT_POLICY_APPROVAL_REQUIRED");
 need(policy.budget>0n&&policy.budget<=supply&&policy.rules.length>0&&new Set(policy.rules.map(r=>r.code)).size===policy.rules.length,"INVALID_PILOT_BUDGET");
 for(const rule of policy.rules){
  const rate=rates.find(r=>r.code===rule.code);
  need(rate&&rate.unit!=="pending"&&rule.microScmPerUnit>0n&&rule.microScmPerUnit<=supply&&Number.isSafeInteger(rule.maxQuantity)&&rule.maxQuantity>0,"PILOT_UNIT_NOT_APPROVED");
 }
}
function fingerprint(policy:PilotPolicy){
 return JSON.stringify([policy.id,policy.period,policy.ownerDecision,policy.independentDecision,String(policy.budget),
  [...policy.rules].sort((a,b)=>a.code.localeCompare(b.code)).map(r=>[r.code,String(r.microScmPerUnit),r.maxQuantity])]);
}
export function awardPilotActivity(state:PilotState,policy:PilotPolicy,evidence:PilotEvidence):PilotState{
 need(pilotInvariant(state),"PILOT_INVARIANT");
 validate(policy);
 need(ref(evidence.reference)&&ref(evidence.member)&&ref(evidence.reviewedBy)&&ref(evidence.originator)&&evidence.reviewedBy!==evidence.originator&&evidence.reviewedBy!==evidence.member,"INDEPENDENT_ACTIVITY_REVIEW_REQUIRED");
 need(evidence.period===policy.period&&evidence.policyId===policy.id,"PILOT_POLICY_MISMATCH");
 const rule=policy.rules.find(r=>r.code===evidence.code);
 need(rule&&Number.isSafeInteger(evidence.quantity)&&evidence.quantity>0&&evidence.quantity<=rule.maxQuantity,"PILOT_ACTIVITY_NOT_APPROVED");
 const quantity=rule.microScmPerUnit*BigInt(evidence.quantity);
 const policyFingerprint=fingerprint(policy);
 need(!state.awards.some(a=>a.period===policy.period&&a.policyFingerprint!==policyFingerprint),"PILOT_PERIOD_POLICY_CHANGED");
 const prior=state.awards.find(a=>a.reference===evidence.reference);
 if(prior){
  need(prior.member===evidence.member&&prior.code===evidence.code&&prior.quantity===evidence.quantity&&prior.period===evidence.period&&prior.policyId===evidence.policyId&&prior.reviewedBy===evidence.reviewedBy&&prior.originator===evidence.originator&&prior.microScm===quantity&&prior.policyFingerprint===policyFingerprint,"PILOT_REFERENCE_CONFLICT");
  return state;
 }
 const used=sum(state.awards.filter(a=>a.period===policy.period).map(a=>a.microScm));
 need(used+quantity<=policy.budget&&quantity<=state.unallocated,"PILOT_BUDGET_EXHAUSTED");
 const before=Object.hasOwn(state.wallets,evidence.member)?state.wallets[evidence.member]:0n;
 const next: PilotState={unallocated:state.unallocated-quantity,wallets:{...state.wallets,[evidence.member]:before+quantity},awards:[...state.awards,{...evidence,microScm:quantity,policyFingerprint}]};
 need(pilotInvariant(next),"PILOT_INVARIANT");
 return next;
}
export function pilotSummary(state:PilotState){
 need(pilotInvariant(state),"PILOT_INVARIANT");
 return {fixedSupplyMicroScm:String(supply),unallocatedMicroScm:String(state.unallocated),
  distributedMicroScm:String(supply-state.unallocated),
  wallets:Object.fromEntries(Object.entries(state.wallets).map(([m,v])=>[m,String(v)])),
  priceToman:null,mode:"synthetic" as const};
}
