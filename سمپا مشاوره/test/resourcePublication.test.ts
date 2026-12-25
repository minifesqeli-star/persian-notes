import { test } from "node:test";
import assert from "node:assert/strict";
import { approvedResourceFields, draftResourceFields, visibleResourceFilter } from "../resourcePublication";

test("new resources start as unpublished drafts", () => {
  assert.deepEqual(draftResourceFields(), { publicationState: "draft", hidden: false });
});
test("publication requires explicit rights and educational review evidence", () => {
  const valid = { rightsKind: "original", rightsReference: "demo-ownership", educationalReview: "demo-review", confirmed: true };
  const at = new Date(1000);
  assert.deepEqual(approvedResourceFields(valid, "synthetic-admin", at), {
    publicationState: "published", rights: { kind: "original", reference: "demo-ownership" },
    educationalReview: "demo-review", publishedAt: at, publishedBy: "synthetic-admin",
  });
  for (const invalid of [{ ...valid, confirmed: false }, { ...valid, rightsReference: "" }, { ...valid, educationalReview: "" }, { ...valid, rightsKind: "unknown" }])
    assert.throws(() => approvedResourceFields(invalid, "synthetic-admin", at));
});
test("shared availability filter excludes hidden data and only allows legacy or reviewed published state", () => {
  const query = visibleResourceFilter();
  assert.deepEqual(query.hidden, { $ne: true });
  assert.deepEqual(query.$or[0], { publicationState: { $exists: false } });
  assert.equal(query.$or[1].publicationState, "published");
  assert.deepEqual(query.$or[1]["rights.kind"], { $in: ["original", "written-permission"] });
});
