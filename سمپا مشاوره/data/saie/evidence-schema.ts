// Runtime validation for versioned educational research data. No runtime inference.
const expectedRules = ["retrieval-practice","active-recall","spaced-practice","interleaved-practice","distributed-practice","blocked-practice","generation-effect","testing-effect","pretesting-effect","self-explanation","cognitive-load-theory","metacognition","deliberate-practice","desirable-difficulties","feedback-timing","error-based-learning","mastery-learning","transfer-of-learning","worked-examples","forgetting-curves","sleep-and-memory-consolidation","attention-and-task-switching","mental-fatigue","test-anxiety","self-regulated-learning","goal-setting"] as const;
const expectedPhases = ["summer-preview","school-start","habit-stabilization","autumn-progress","first-term-prep","exam-period","winter-catchup","second-term-progress","nowruz","syllabus-completion","finals-prep","konkur-synthesis","comprehensive-tests","final-weeks","recovery-adjustment"] as const;
const activities = new Set(["learn","review","catchup","test","written","diagnostic","timed"]);
type Obj = Record<string, unknown>;
function obj(v: unknown, where: string): Obj {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error(where + ": expected object");
  return v as Obj;
}
function str(v: unknown, where: string): string {
  if (typeof v !== "string" || !v.trim()) throw new Error(where + ": expected nonempty string");
  return v;
}
function array(v: unknown, where: string): unknown[] {
  if (!Array.isArray(v) || !v.length) throw new Error(where + ": expected nonempty array");
  return v;
}
function strings(v: unknown, where: string): string[] {
  const values = array(v, where).map(x=>str(x, where));
  if (new Set(values).size !== values.length) throw new Error(where + ": duplicate");
  return values;
}
function fields(row: Obj, names: string[], where: string): void { for (const name of names) str(row[name], where+"."+name); }
function base(v: unknown): Obj {
  const row = obj(v, "bundle");
  if (row.version !== "1.0.0" || row.status !== "research-review-required") throw new Error("version/status must remain reviewed research gate");
  fields(row, ["checkedOn","scope","releasePolicy","privacyPolicy"],"bundle");
  return row;
}
function exact(ids: string[], expected: readonly string[], where: string): void {
  if (ids.length !== expected.length || new Set(ids).size !== ids.length || expected.some(id=>!ids.includes(id))) throw new Error(where+": coverage mismatch");
}
function references(v: unknown, sourceIds: Set<string>, where: string): void {
  if (strings(v, where).some(id=>!sourceIds.has(id))) throw new Error(where+": source not found");
}
function actions(v: unknown, where: string): void {
  if(strings(v, where).some(id=>!activities.has(id))) throw new Error(where+": invalid activity");
}
function approvedOnlyByCoach(row: Obj): void {
  if(row.engineeringHeuristic !== true || row.coachReview !== "required") throw new Error("research cannot authorize autonomous plan publication");
}
export function validateEvidenceBundle(value: unknown): Set<string> {
  const bundle = base(value), sourceIds = new Set<string>(), dois = new Set<string>();
  for (const item of array(bundle.sources,"sources")) {
    const source = obj(item,"source");
    fields(source,["id","title","doi","url","design","verification","findingFa"],"source");
    strings(source.authors,"source.authors");
    const id = str(source.id,"source.id"), doi = str(source.doi,"source.doi");
    if (!/^10\.\d{4,9}\/\S+$/.test(doi) || !str(source.url,"source.url").startsWith("https://")) throw new Error("invalid source reference");
    if (!Number.isInteger(source.year) || Number(source.year)<1900 || Number(source.year)>2026) throw new Error("invalid source year");
    if(!["controlled","meta-analysis"].includes(str(source.design,"source.design"))) throw new Error("unknown source design");
    if(sourceIds.has(id)||dois.has(doi)) throw new Error("duplicate source");
    sourceIds.add(id); dois.add(doi);
  }
  const ids = array(bundle.rules,"rules").map(item=>{
    const row = obj(item,"evidence rule");
    fields(row,["id","principle","titleFa","confidence","overlapGroup","evidenceSummary","conditions","limitations","contentTypes","learnerLevels","missingDataPolicy"],"rule");
    if(!["high","moderate","limited"].includes(str(row.confidence,"confidence"))) throw new Error("invalid confidence");
    references(row.sourceIds,sourceIds,"rule.sourceIds"); approvedOnlyByCoach(row);
    const rule = obj(row.rule,"rule.rule");
    fields(rule,["when","evaluation","guardrails"],"rule.rule");
    actions(rule.actions,"rule.actions"); strings(rule.inputMetrics,"inputMetrics");
    return str(row.id,"id");
  });
  exact(ids,expectedRules,"rules");
  return sourceIds;
}
export function validateAcademicPhases(value: unknown, sourceIds: Set<string>): void {
  const bundle = base(value);
  str(bundle.phaseSelectionPolicy,"phaseSelectionPolicy");
  const ids = array(bundle.phases,"phases").map(item=>{
    const row = obj(item,"phase");
    fields(row,["id","titleFa","objective","activationSignals","exitSignals","ratioPolicy","backlogPolicy","flexibility","levelAdjustments","studentStatusAdjustments"],"phase");
    for(const key of Object.keys(row)) if(!["id","titleFa","objective","activationSignals","exitSignals","ratioPolicy","backlogPolicy","flexibility","levelAdjustments","studentStatusAdjustments","sourceIds","priorityActivityTypes","engineeringHeuristic","coachReview"].includes(key)) throw new Error("unsupported phase field: "+key);
    if (/[0-9۰-۹]+\s*[%٪]/.test(str(row.ratioPolicy,"phase.ratioPolicy"))) throw new Error("universal percentage prohibited");
    actions(row.priorityActivityTypes,"phase.priorityActivityTypes");
    references(row.sourceIds,sourceIds,"phase.sourceIds"); approvedOnlyByCoach(row);
    return str(row.id,"id");
  });
  exact(ids,expectedPhases,"phases");
}
