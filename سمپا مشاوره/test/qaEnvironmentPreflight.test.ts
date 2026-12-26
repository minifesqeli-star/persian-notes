import {test} from "node:test";
import assert from "node:assert/strict";
import {qaEnvironmentIssues} from "../deploy/qa-environment-preflight.mjs";
const env={NODE_ENV:"production",SAMPA_ENV_ONLY:"true",CONSULT_BIND:"127.0.0.1",CONSULT_PORT:"4181",PUBLIC_URL:"http://127.0.0.1:4181",CONSULT_MONGO_URI:"mongodb://fixture.invalid/sampa_qa_test",JWT_SECRET:"0123456789abcdef0123456789abcdef0123456789abcdef",ALLOW_DB_FALLBACK:"false",SEED_ON_START:"false",CONSULT_ZARIN_SANDBOX:"false",MAIL_DEBUG:"false",EMAIL_VERIFICATION:"false",AI_PROVIDER:"local",economy_v1_enabled:"false",contribution_engine_enabled:"false",payroll_engine_enabled:"false",scm_v2_enabled:"false",scm_wallet_enabled:"false",scm_conversion_enabled:"false",scm_redemption_enabled:"false",scm_reserve_contribution_enabled:"false",ECONOMY_ROLES:"{}"};
test("isolated QA environment guard accepts an explicit private unconnected fixture and never prints values",()=>{
 assert.deepEqual(qaEnvironmentIssues(env),[]);
});
test("private QA config rejects public binding, old DB name and active external provider settings",()=>{
 const issues=qaEnvironmentIssues({...env,CONSULT_BIND:"0.0.0.0",CONSULT_PORT:"4080",PUBLIC_URL:"https://fixture.invalid",CONSULT_MONGO_URI:"mongodb://fixture.invalid/sampa-consulting",SMSIR_API_KEY:"fixture-not-a-secret",scm_v2_enabled:"true"});
 assert.deepEqual(issues,["CONSULT_BIND","CONSULT_PORT","PUBLIC_URL","CONSULT_MONGO_URI_PRIVATE_QA_NAME","scm_v2_enabled","SMSIR_API_KEY"]);
 assert.equal(issues.join(" ").includes("fixture-not-a-secret"),false);
});
