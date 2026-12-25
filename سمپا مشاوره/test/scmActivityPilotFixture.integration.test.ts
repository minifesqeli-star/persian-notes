import {test} from "node:test";
import assert from "node:assert/strict";
import {MongoClient} from "mongodb";
import {MongoMemoryServer} from "mongodb-memory-server";
import {createScmActivityPilotFixture} from "../api/scmActivityPilotFixture";
import {micro,supply} from "../economy/math";
import type {PilotPolicy,PilotEvidence} from "../economy/scmActivityPilot";
const policy:PilotPolicy={mode:"synthetic",id:"fixture_policy",period:"fixture_period",ownerDecision:"fixture_owner",independentDecision:"fixture_approval",budget:2n*micro,
 rules:[{code:"C04",microScmPerUnit:micro,maxQuantity:1}]};
const evidence:PilotEvidence={reference:"fixture_week_a",member:"fixture_member",code:"C04",quantity:1,period:policy.period,policyId:policy.id,reviewedBy:"fixture_reviewer",originator:"fixture_origin"};
test("synthetic SCM ledger fixture exact retry and distinct activities persist a fixed supply",async(t)=>{
 const mongo=await MongoMemoryServer.create(),client=new MongoClient(mongo.getUri());await client.connect();
 t.after(async()=>{await client.close();await mongo.stop();});
 const first=createScmActivityPilotFixture(client,"fixture-scm-activity");
 await first.seed();
 const results=await Promise.all([first.allocate(policy,evidence),first.allocate(policy,evidence)]);
 assert.equal(results.filter(x=>x.replayed).length,1);
 assert.equal((await first.read()).version,1);
 const second=await createScmActivityPilotFixture(client,"fixture-scm-activity").allocate(policy,{...evidence,reference:"fixture_week_b",member:"fixture_member_b"});
 assert.equal(second.summary.unallocatedMicroScm,String(supply-2n*micro));
 assert.equal(second.summary.priceToman,null);
 const stored=await first.read();assert.equal(stored.version,2);assert.equal(stored.state.awards.length,2);
});
test("synthetic concurrent distinct allocations never exceed the period budget",async(t)=>{
 const mongo=await MongoMemoryServer.create(),client=new MongoClient(mongo.getUri());await client.connect();
 t.after(async()=>{await client.close();await mongo.stop();});
 const fixture=createScmActivityPilotFixture(client,"fixture-scm-activity-budget");await fixture.seed();
 const cap={...policy,budget:micro};
 const outcomes=await Promise.allSettled([fixture.allocate(cap,evidence),fixture.allocate(cap,{...evidence,reference:"fixture_week_b",member:"fixture_member_b"})]);
 assert.equal(outcomes.filter(x=>x.status==="fulfilled").length,1);
 const {state,version}=await fixture.read();assert.equal(version,1);assert.equal(state.unallocated,supply-micro);assert.equal(state.awards.length,1);
});
