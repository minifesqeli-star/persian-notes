import test from "node:test";
import assert from "node:assert/strict";
import { campaignLink } from "../marketingCampaign";
test("links are first-party and use fixed campaign taxonomy",()=>{
  assert.equal(campaignLink("instagram","education-30days","/guides.html"),"https://sampastudy.ir/guides.html?utm_source=instagram&utm_medium=social&utm_campaign=education-30days");
});
test("rejects free-text, private paths, external targets and reserved properties",()=>{
  for (const [source,campaign,path] of [
    ["instagram","person@example.invalid","/"],
    ["instagram","education-30days","https://example.invalid/"],
    ["instagram","education-30days","/api/profile"],
    ["constructor","education-30days","/"],
    ["telegram","education-30days","/?student=private"],
  ]) assert.throws(()=>campaignLink(source,campaign,path));
});
