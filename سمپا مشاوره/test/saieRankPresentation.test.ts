import test from "node:test";import assert from "node:assert/strict";
import {validatePresentationRank} from "../saieRankPresentation";
test("SAIE hybrid display order accepts only exact independent tie groups and preserves tail",()=>{
 const batch={eligible:true,candidates:[{id:"P1",action:"learn" as const,score:10,tieGroup:"T1"},{id:"P2",action:"learn" as const,score:10,tieGroup:"T1"},{id:"P3",action:"review" as const,score:9}]};
 assert.deepEqual(validatePresentationRank(batch,["P2","P1","P3"],5),[1,0,2,3,4]);
 assert.throws(()=>validatePresentationRank(batch,["P3","P1","P2"],3));assert.throws(()=>validatePresentationRank(batch,["P1","P1","P3"],3));
 assert.throws(()=>validatePresentationRank({...batch,eligible:false},["P2","P1","P3"],3));
});