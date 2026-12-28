import {test} from "node:test";
import assert from "node:assert/strict";
import {isolatedPreviewModule,assertNoPreviewModules,assertNoPreviewMarkers} from "../deploy/preview-boundary.mjs";
test("release module boundary excludes fixture-only routes, previews and native files",()=>{
 for(const id of ["api/supportStageRouter.ts","/workspace/case/سمپا مشاوره/src/SCMActivityPilotPanel.tsx","C:\\repo\\سمپا مشاوره\\preview\\support-stage-entry.tsx?raw","native_app/lib/main.dart","deploy/scm-activity-pilot-preview.ts"]){
   assert.equal(isolatedPreviewModule(id),true);
 }
 assert.equal(isolatedPreviewModule("src/Assistant.tsx"),false);
 assert.equal(isolatedPreviewModule("api/billing.ts"),false);
 assert.equal(isolatedPreviewModule("node_modules/some/preview/index.js"),false);
 assert.throws(()=>assertNoPreviewModules(["api/start.ts","api/purchaseStageRouter.ts"]),/Preview-only source/);
 assert.doesNotThrow(()=>assertNoPreviewModules(["api/start.ts","src/Exams.tsx"]));
});
test("binary-free archive marker check rejects test-only artifacts without printing payload",()=>{
 assert.throws(()=>assertNoPreviewMarkers("const marker='SYNTHETIC_SUPPORT_SCOPE_REQUIRED'","api/start.mjs"),/Preview-only marker/);
 assert.doesNotThrow(()=>assertNoPreviewMarkers("ordinary release code","dist/assets/main.js"));
});
