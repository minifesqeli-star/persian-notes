import test from "node:test";
import assert from "node:assert/strict";
import {mathBookExamples} from "../seo/mathBookExamples.mjs";
test("math resource examples identify legal catalogue titles without claiming current print edition",()=>{
  assert.equal(mathBookExamples.sources.length,4);
  for (const source of mathBookExamples.sources) {
    const url=new URL(source.url);
    assert.equal(url.hostname,"taaghche.com");
    assert.match(url.pathname,/^\/book\/\d+\//);
  }
  assert.match(mathBookExamples.sections.flat().join(" "),/شماره چاپ فعلی کاغذی/);
  assert.match(mathBookExamples.sections.flat().join(" "),/بازبینی آموزشی/);
});
