/* ════════════════════════════════════════════════════════════════════════
   STRUCTURED OUTPUT CONTRACT (Zod).

   The model's JSON is untrusted input. This file is the ONE schema that says
   what a generated section may contain — exactly the IR block kinds the
   editor can render (see types.ts + tipTap.ts).

   Two levels of defence:
     1. `aiSectionsSchema` — strict shape/type/limit validation (unknown keys
        are stripped, so a model that adds `style:"red"` cannot leak it).
     2. `sanitizeSections()` — the tolerant rebuild used when validation
        fails: content is preserved as paragraphs instead of being thrown
        away, and the caller receives the reasons.

   The pipeline never inserts model JSON that has not passed this gate.
   ════════════════════════════════════════════════════════════════════════ */

import { z } from 'zod';
import { sanitizeSections } from './validate.js';
import { NOTE_GEN_LIMITS, type Block, type DraftSection } from './types.js';

const boundedText = (max: number) =>
  z
    .string()
    .max(max)
    .refine((value) => value.trim().length > 0, 'متن خالی است');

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
    rows: z
      .array(z.array(boundedText(800)).min(2).max(8))
      .min(1)
      .max(40),
  }),
  z.object({
    kind: z.literal('question'),
    question: boundedText(500),
    answer: boundedText(4000),
  }),
  z.object({ kind: z.literal('formula'), latex: boundedText(1000) }),
]);

export const aiSectionSchema = z.object({
  id: z.string().max(40).optional(),
  title: boundedText(200),
  level: headingLevel,
  blocks: z.array(aiBlockSchema).min(1).max(NOTE_GEN_LIMITS.maxBlocksPerSection),
});

export const aiSectionsSchema = z.object({
  sections: z.array(aiSectionSchema).min(1).max(NOTE_GEN_LIMITS.maxSections),
});

export type AiBlockPayload = z.infer<typeof aiBlockSchema>;

export interface ParsedSections {
  /** true only when the payload matched the contract exactly */
  ok: boolean;
  /** normalized sections (always usable, even when `ok` is false) */
  sections: DraftSection[];
  errors: string[];
}

function normalizeSection(
  raw: z.infer<typeof aiSectionSchema>,
  index: number,
): DraftSection {
  const blocks = raw.blocks as Block[];
  const first = blocks[0];
  const title = first?.kind === 'heading' ? first.text.trim() : raw.title.trim();
  const level: 1 | 2 | 3 =
    first?.kind === 'heading' ? first.level : raw.level;
  const body: Block[] = first?.kind === 'heading' ? blocks : [{ kind: 'heading', level, text: title }, ...blocks];
  return {
    id: raw.id && raw.id.trim() ? raw.id.slice(0, 40) : `s${index + 1}`,
    title,
    level,
    blocks: body.slice(0, NOTE_GEN_LIMITS.maxBlocksPerSection),
    sourceSpan: null,
  };
}

/** Validate model JSON against the contract; on failure keep the content
 *  through the tolerant sanitizer and report exactly what was wrong. */
export function parseAiSections(raw: unknown): ParsedSections {
  const attempt = aiSectionsSchema.safeParse({ sections: raw });
  if (attempt.success) {
    return {
      ok: true,
      sections: attempt.data.sections.map(normalizeSection),
      errors: [],
    };
  }
  const errors = attempt.error.issues
    .slice(0, 6)
    .map((issue) => `${issue.path.join('.') || 'sections'}: ${issue.message}`);
  return { ok: false, sections: sanitizeSections(raw), errors };
}
