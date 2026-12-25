import { test } from "node:test";
import assert from "node:assert/strict";
import { researchGuides } from "../seo/researchGuides.mjs";
test("new educational guides remain explicitly editorial drafts with primary references",()=>{
  assert.equal(researchGuides.length,2);
  assert.equal(new Set(researchGuides.map(g=>g.slug)).size,2);
  for (const guide of researchGuides) {
    assert.equal(guide.indexable,false);
    assert.ok(guide.sections.length>=4);
    assert.ok(guide.sources.length>=2);
    for(const source of guide.sources) assert.equal(new URL(source.url).hostname,"doi.org");
  }
});
