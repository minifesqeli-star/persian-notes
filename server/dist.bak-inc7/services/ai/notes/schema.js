/* ════════════════════════════════════════════════════════════════════════
   STRUCTURED OUTPUT CONTRACT (Zod).

   The model is the AUTHOR of the document: it returns the title, the heading
   hierarchy, the paragraphs and the formatting blocks. This file is the ONE
   schema that says what such a document may contain — exactly the IR block
   kinds the editor can render (types.ts + tipTap.ts). Nothing here invents a
   node the editor does not have.

   The pipeline treats the payload as untrusted input:
     · `parseAiSections()` validates shape/type/limits and reports every
       violation, so the caller can ask the model for ONE bounded repair;
     · `sanitizeSections()` (validate.ts) stays as the tolerant rebuild for
       human-edited text, but it is NOT a licence to drop a valid AI
       document — `parseAiSections` runs first and its failures are surfaced.
   ════════════════════════════════════════════════════════════════════════ */
import { z } from 'zod';
import { NOTE_GEN_LIMITS } from './types.js';
const boundedText = (max) => z.string().max(max).refine((value) => value.trim().length > 0, 'متن خالی است');
const itemList = z.array(boundedText(800)).min(1).max(40);
const headingLevel = z.union([z.literal(1), z.literal(2), z.literal(3)]);
const calloutVariant = z.enum(['definition', 'important', 'exam', 'warning', 'summary']);
export const aiBlockSchema = z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('heading'), level: headingLevel, text: boundedText(200) }),
    z.object({ kind: z.literal('paragraph'), text: boundedText(4000) }),
    z.object({ kind: z.literal('bullets'), items: itemList }),
    z.object({ kind: z.literal('numbers'), items: itemList }),
    z.object({ kind: z.literal('keyterm'), term: boundedText(200), text: boundedText(4000) }),
    z.object({
        kind: z.literal('callout'),
        variant: calloutVariant,
        title: boundedText(200).optional(),
        text: boundedText(4000),
    }),
    z.object({
        kind: z.literal('example'),
        title: boundedText(120).optional(),
        text: boundedText(4000),
    }),
    z.object({
        kind: z.literal('table'),
        header: z.array(boundedText(800)).min(2).max(8),
        rows: z.array(z.array(boundedText(800)).min(2).max(8)).min(1).max(40),
    }),
    z.object({
        kind: z.literal('question'),
        question: boundedText(500),
        answer: boundedText(4000),
    }),
    z.object({ kind: z.literal('formula'), latex: boundedText(1000) }),
]);
export const aiSectionSchema = z.object({
    title: boundedText(200),
    level: headingLevel,
    blocks: z.array(aiBlockSchema).min(1).max(NOTE_GEN_LIMITS.maxBlocksPerSection),
});
export const aiSectionsPayloadSchema = z.object({
    sections: z.array(aiSectionSchema).min(1).max(NOTE_GEN_LIMITS.maxSections),
});
export const aiOutlineSchema = z.object({
    title: z.string().max(200).optional(),
    sections: z
        .array(z.object({ title: boundedText(200), level: headingLevel }))
        .min(1)
        .max(NOTE_GEN_LIMITS.maxSections),
});
/** validated payload → IR. The section's own title/level are aligned with the
 *  heading block the model wrote, so the document keeps the model's hierarchy
 *  instead of a heading generated here. */
function toDraftSection(raw, index) {
    const blocks = raw.blocks;
    const first = blocks[0];
    const title = first?.kind === 'heading' ? first.text.trim() : raw.title.trim();
    const level = first?.kind === 'heading' ? first.level : raw.level;
    return {
        id: `s${index + 1}`,
        title,
        level,
        blocks: first?.kind === 'heading' ? blocks : [{ kind: 'heading', level, text: title }, ...blocks],
        sourceSpan: null,
    };
}
/** Validate the model's section list against the contract. Every failure is
 *  reported with its path so a repair request can point at it. */
export function parseAiSections(raw) {
    const attempt = aiSectionsPayloadSchema.safeParse({ sections: raw });
    if (attempt.success) {
        return {
            ok: true,
            sections: attempt.data.sections.map(toDraftSection),
            errors: [],
        };
    }
    const errors = attempt.error.issues
        .slice(0, 8)
        .map((issue) => `${issue.path.join('.') || 'sections'}: ${issue.message}`);
    return { ok: false, sections: [], errors };
}
