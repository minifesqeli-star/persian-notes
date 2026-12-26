import { z } from "zod";

// New content is saved as a draft; a separate administrator review is required.
// Legacy rows intentionally remain available during the owner-led migration.
// No legal claim is made merely because an administrator submitted evidence.
export const contentRightsKinds = ["original", "written-permission"] as const;
export const resourceReview = z.object({
  rightsKind: z.enum(contentRightsKinds),
  rightsReference: z.string().trim().min(3).max(140),
  educationalReview: z.string().trim().min(3).max(140),
  confirmed: z.literal(true),
});
export function visibleResourceFilter() {
  return {
    hidden: { $ne: true },
    $or: [
      { publicationState: { $exists: false } },
      {
        publicationState: "published",
        publishedAt: { $type: "date" },
        "rights.kind": { $in: [...contentRightsKinds] },
        "rights.reference": { $type: "string", $ne: "" },
        educationalReview: { $type: "string", $ne: "" },
      },
    ],
  };
}
export const draftResourceFields = () => ({
  publicationState: "draft" as const,
  hidden: false,
});
export function approvedResourceFields(review: unknown, reviewer: string, at: Date) {
  const data = resourceReview.parse(review);
  if (!reviewer || !Number.isFinite(at.valueOf())) throw new Error("INVALID_REVIEW_EVIDENCE");
  return {
    publicationState: "published" as const,
    rights: { kind: data.rightsKind, reference: data.rightsReference },
    educationalReview: data.educationalReview,
    publishedAt: at,
    publishedBy: reviewer,
  };
}
