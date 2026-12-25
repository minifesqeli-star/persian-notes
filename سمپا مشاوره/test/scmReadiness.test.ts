import { test } from "node:test";
import assert from "node:assert/strict";
import { readScmApproval, referenceRatebookReadiness } from "../economy/scmReadiness";
const synthetic = {
  legal: "synthetic-proof", accounting: "synthetic-proof", ownerApproval: "synthetic-proof",
  genesisAuthorization: "synthetic-proof", reserveOwnership: "synthetic-proof",
  redemptionTerms: "synthetic-proof", unallocated: "segregated", valuation: "onProcessing",
  initialToman: "100", environment: "test",
};
test("the fixed supply and reference ratebook reconcile without assigning a cash price", () => {
  assert.deepEqual(referenceRatebookReadiness(), {
    totalWholeScm: "10000", referenceCount: 77, referencePointSum: "6072", unitsPending: 66,
  });
});
test("invalid or unapproved SCM policy keeps operations disabled", () => {
  for (const raw of [undefined, "{broken", "null", "{}", JSON.stringify({ ...synthetic, initialToman: "" })])
    assert.equal(readScmApproval(raw, "test"), null);
  assert.equal(readScmApproval(JSON.stringify(synthetic), "production"), null);
  assert.equal(readScmApproval(JSON.stringify(synthetic), "test")?.initialToman, "100");
});
