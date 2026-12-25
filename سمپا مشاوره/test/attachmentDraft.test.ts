import test from "node:test";
import assert from "node:assert/strict";
import { attachmentDraftError, MAX_ATTACHMENT_BYTES } from "../attachmentDraft";
test("valid PNG/JPEG/PDF files including 5MiB are eligible for local review", () => {
  for (const type of ["image/png", "image/jpeg", "application/pdf"]) {
    assert.equal(attachmentDraftError({ type, size: MAX_ATTACHMENT_BYTES }), undefined);
  }
});
test("reject empty, oversize, invalid and unsupported files before upload", () => {
  for (const size of [0, -1, NaN, MAX_ATTACHMENT_BYTES + 1])
    assert.ok(attachmentDraftError({ type: "image/png", size }));
  for (const type of ["", "image/svg+xml", "text/html", "application/zip"])
    assert.ok(attachmentDraftError({ type, size: 100 }));
});
