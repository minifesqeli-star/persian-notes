import {test} from "node:test";
import assert from "node:assert/strict";
import {createLatestRequestGate} from "../latestRequestGate";
test("older refresh completion cannot supersede a newer observation or a closed view",()=>{
 const gate=createLatestRequestGate();
 const older=gate.begin(),newer=gate.begin();
 assert.equal(gate.isCurrent(older),false);
 assert.equal(gate.isCurrent(newer),true);
 gate.invalidate();
 assert.equal(gate.isCurrent(newer),false);
 assert.equal(gate.isCurrent(gate.begin()),true);
});
