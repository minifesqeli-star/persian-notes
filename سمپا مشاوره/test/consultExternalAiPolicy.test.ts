import { test } from "node:test";
import assert from "node:assert/strict";
import { readExternalAiPolicy, externalAiSubjectEligible } from "../consultExternalAiPolicy";
const now = Date.parse("2026-01-01T00:00:00Z");
const policy = {
  version: "synthetic-v1", provider: "openai", environment: "test",
  providerTermsReview: "synthetic-review", supportedRegionReview: "synthetic-review",
  legalReview: "synthetic-review", privacyReview: "synthetic-review",
  adultEligibilityProcessReview: "synthetic-review", ownerApproval: "synthetic-review",
  expiresAt: new Date(now + 100000).toISOString(),
};
test("absent, malformed, expired or mismatched policy never authorizes a provider", () => {
  for (const raw of [undefined, "{invalid", "{}", JSON.stringify({...policy, expiresAt: new Date(now).toISOString()})])
    assert.equal(readExternalAiPolicy(raw, "test", now), null);
  assert.equal(readExternalAiPolicy(JSON.stringify(policy), "production", now), null);
});
test("policy alone and ordinary consent are not proof of adult or regional eligibility", () => {
  const p = readExternalAiPolicy(JSON.stringify(policy), "test", now);
  assert.ok(p);
  const approved = { policyVersion: policy.version, adultVerified: true, regionEligible: true,
    reviewRef: "synthetic-review", expiresAt: new Date(now + 10000) };
  for (const e of [undefined, { ai: true }, { ...approved, adultVerified: false }, { ...approved, regionEligible: false }, { ...approved, policyVersion: "old-policy" }, { ...approved, expiresAt: new Date(now) }])
    assert.equal(externalAiSubjectEligible(p, e, now), false);
  assert.equal(externalAiSubjectEligible(p, approved, now), true);
});
