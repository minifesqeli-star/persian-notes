import {readFile} from "node:fs/promises";
import {parseEnv} from "node:util";
import {pathToFileURL} from "node:url";
// Offline guardrail for an owner-operated PRIVATE QA installation only.
// It cannot verify DB permissions, server isolation or actual data contents.
// Never reads production .env by default, prints no values and connects nowhere.
export function qaEnvironmentIssues(env) {
  const issues=[];
  const need=(condition,field)=>{if(!condition)issues.push(field);};
  const empty=(key)=>!String(env[key]??"").trim();
  need(env.NODE_ENV==="production","NODE_ENV");
  need(env.SAMPA_ENV_ONLY==="true","SAMPA_ENV_ONLY");
  need(env.CONSULT_BIND==="127.0.0.1","CONSULT_BIND");
  const port=Number(env.CONSULT_PORT);
  need(Number.isInteger(port)&&port>=4100&&port<=4999,"CONSULT_PORT");
  need(env.PUBLIC_URL==="http://127.0.0.1:"+port,"PUBLIC_URL");
  // Require a recognizable, explicitly named QA database. Nonmatching
  // connection strings are rejected rather than guessed. Still use a
  // dedicated instance and user with no access to production.
  let qaDatabase=false;
  try {
    const uri=new URL(env.CONSULT_MONGO_URI||"");
    const db=decodeURIComponent(uri.pathname.replace(/^\//,""));
    qaDatabase=["mongodb:","mongodb+srv:"].includes(uri.protocol)&&/^sampa[-_]qa[-_][a-zA-Z0-9_-]{1,48}$/.test(db);
  } catch {}
  need(qaDatabase,"CONSULT_MONGO_URI_PRIVATE_QA_NAME");
  const secret=String(env.JWT_SECRET??"");
  need(secret.length>=32&&!/replace|example|dev-only/i.test(secret),"JWT_SECRET_TEST_VALUE");
  for(const field of ["ALLOW_DB_FALLBACK","SEED_ON_START","CONSULT_ZARIN_SANDBOX","MAIL_DEBUG","EMAIL_VERIFICATION",
    "economy_v1_enabled","contribution_engine_enabled","payroll_engine_enabled","scm_v2_enabled","scm_wallet_enabled","scm_conversion_enabled","scm_redemption_enabled","scm_reserve_contribution_enabled"])
    need(env[field]==="false",field);
  need(env.AI_PROVIDER==="local","AI_PROVIDER");
  need(!env.CONSULT_ZIBAL_MODE||env.CONSULT_ZIBAL_MODE==="off","CONSULT_ZIBAL_MODE");
  for(const field of ["RESEND_API_KEY","BREVO_API_KEY","SMSIR_API_KEY","OPENAI_API_KEY","SERPER_API_KEY",
   "CONSULT_CHECKOUT_URL","CONSULT_PAYMENT_SECRET","CONSULT_ZARIN_MERCHANT","CONSULT_ZIBAL_MERCHANT","SAMPA_BRIDGE_SECRET","CONSULT_PUSH_PUBLIC","CONSULT_PUSH_PRIVATE","SCM_AUTHORIZATION"])
    need(empty(field),field);
  let noRoles=false;
  try{const roles=JSON.parse(env.ECONOMY_ROLES||"{}");noRoles=roles&&typeof roles==="object"&&!Array.isArray(roles)&&Object.keys(roles).length===0;}catch{}
  need(noRoles,"ECONOMY_ROLES");
  return issues;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const path=process.argv[2];
 if(!path){console.error("Usage: node deploy/qa-environment-preflight.mjs /path/to/private-qa.env");process.exit(2);}
 try{
  const env=parseEnv(await readFile(path,"utf8")),issues=qaEnvironmentIssues(env);
  if(issues.length){console.error("PRIVATE QA preflight rejected fields: "+issues.join(", "));process.exit(1);}
  console.log("PRIVATE QA configuration checks passed (offline only; verify dedicated DB/user, private loopback and no production data separately).");
 }catch{console.error("PRIVATE QA preflight could not read or parse the supplied file. No values printed.");process.exit(1);}
}
