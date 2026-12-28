import { test } from "node:test";
import assert from "node:assert/strict";
import { researchGuides } from "../seo/researchGuides.mjs";
test("new educational guides remain explicitly editorial drafts with primary references",()=>{
  assert.equal(researchGuides.length,6);
  assert.equal(new Set(researchGuides.map(g=>g.slug)).size,6);
  for (const guide of researchGuides) {
    assert.equal(guide.indexable,false);
    assert.ok(guide.sections.length>=4);
    assert.ok(guide.sources.length>=2);
    for(const source of guide.sources) assert.equal(new URL(source.url).hostname,"doi.org");
  }
});

test("the first six guide drafts have distinct intent and are not indexable",()=>{
  const slugs=researchGuides.map(g=>g.slug);
  assert.deepEqual(slugs,["spaced-practice","retrieval-practice","generation-effect","selective-highlighting","self-explanation","interleaved-practice"]);
  assert.equal(new Set(researchGuides.map(g=>g.title)).size,6);
  for(const g of researchGuides) {
    assert.ok(g.sections.some(([title])=>/محدودیت|مرز|نتیجه‌ای/.test(title)));
    assert.ok(g.sections.every(([title,body])=>title.trim().length>0 && body.trim().length>70));
  }
});
