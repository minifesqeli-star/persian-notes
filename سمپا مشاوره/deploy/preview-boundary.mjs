// Test-only components are useful for acceptance, but must never become
// reachable from a deployable frontend or server bundle by accidental import.
const isolated=new Set([
 "api/purchaseStageRouter.ts","api/purchaseStageService.ts","api/purchaseSyntheticRepository.ts",
 "api/purchasePartitionFixture.ts","api/purchaseQuoteFixture.ts","api/legacyPurchaseFixturePreflight.ts",
 "api/supportStageRouter.ts","api/supportStageService.ts","api/supportTicketFixture.ts","api/scmActivityPilotFixture.ts",
 "src/purchaseStageClient.ts","src/supportStageClient.ts","src/SupportStagePanel.tsx",
 "src/SCMActivityPilotPanel.tsx","economy/scmActivityPilot.ts",
]);
function normalize(value){
 const slash=String(value).replaceAll("\\","/").split("?")[0];
 const root="/سمپا مشاوره/";
 const at=slash.lastIndexOf(root);
 if(at>=0)return slash.slice(at+root.length);
 return slash.replace(/^\.\//,"");
}
export function isolatedPreviewModule(value){
 const p=normalize(value);
 if(p.startsWith("node_modules/"))return false;
 return isolated.has(p)||p.startsWith("preview/")||p.startsWith("native_app/")||p.startsWith("test/")||
   /^deploy\/(?:[^/]+-preview\.ts|signupVisualFixture\.mjs)$/.test(p);
}
export function assertNoPreviewModules(ids){
 const prohibited=[...new Set(ids.filter(isolatedPreviewModule).map(normalize))];
 if(prohibited.length)throw Error("Preview-only source in deployable bundle: "+prohibited.join(", "));
}
const markers=[
 "SYNTHETIC_PURCHASE_STAGE_ONLY","SYNTHETIC_SUPPORT_SCOPE_REQUIRED","SYNTHETIC_SCM_PREVIEW_ONLY",
 "SYNTHETIC_PARTITION_SCOPE_REQUIRED","SYNTHETIC_SCM_LEDGER_ONLY","SYNTHETIC_COACH_PREVIEW_ONLY","SYNTHETIC_EXAM_PREVIEW_ONLY","SYNTHETIC_ASSISTANT_PREVIEW_ONLY",
 "PILOT_PERIOD_POLICY_CHANGED","پیش‌نمایش آفلاین توسعه • سرویس واقعی فعال نیست",
];
export function assertNoPreviewMarkers(content,name){
 const marker=markers.find(m=>content.includes(m));
 if(marker)throw Error("Preview-only marker in deployable artifact: "+name);
}
