/* ════════════════════════════════════════════════════════════════════════
   GENERATION PIPELINE — the orchestrator.

   Two engines, never mixed inside one draft:
     · provider (AI)  — the DEFAULT and the only engine when a provider is
       configured. The model authors title, headings, paragraphs and blocks;
       this file validates, repairs once, and converts to the IR.
     · local engine   — used ONLY when no provider is configured (the user's
       explicit «موتور ساختاری داخلی» setting). It is disclosed in the draft.

   stage 1  analyzeSource()             → structural plan of the lesson
   stage 2  llmOutline() / llmSections()→ the document, authored by the model
            (or buildLocalDraft() when the local engine is selected)
   stage 3  sanitizeSections()          → only editor-supported IR survives
   stage 4  validateDraft() + repair    → deterministic QA, bounded repair
   store    saveDraft()                 → a private, committable draft

   A provider failure or an invalid AI document is REPORTED (502/422). It is
   never replaced by a locally generated look-alike: that would show the user
   an "AI" result the AI did not write.

   Generating a draft NEVER creates, overwrites or replaces a note: the note
   is created only by commitDraft(), i.e. after the user's explicit approval.
   ════════════════════════════════════════════════════════════════════════ */
import { ApiError } from '../../../middleware/error.js';
import { analyzeSource, canonicalNumber, chunkSource, numericTokens } from './source.js';
import { buildLocalDraft } from './localGenerator.js';
import { llmConfigured, llmModelLabel, llmOutline, llmSections } from './llm.js';
import { sanitizeSections, validateDraft } from './validate.js';
import { newDraftId, saveDraft, saveSourceModel } from './jobs.js';
import { textToSections } from './format.js';
import { NOTE_GEN_LIMITS } from './types.js';
function blocksText(block) {
    switch (block.kind) {
        case 'heading':
        case 'paragraph':
            return block.text;
        case 'bullets':
        case 'numbers':
            return block.items.join(' ');
        case 'keyterm':
            return `${block.term} ${block.text}`;
        case 'callout':
        case 'example':
            return `${block.title ?? ''} ${block.text}`;
        case 'table':
            return [block.header, ...block.rows].map((r) => r.join(' ')).join(' ');
        case 'question':
            return `${block.question} ${block.answer}`;
        default:
            return '';
    }
}
/** BOUNDED repair — one deterministic pass, never an unbounded regenerate
 *  loop. It removes exactly what failed QA (outer content is never touched):
 *  duplicated blocks, empty sections, and blocks carrying a number the source
 *  did not state. */
export function repairSections(sections, model) {
    const sourceNumbers = new Set(model.numbers.map((n) => canonicalNumber(n)));
    let removed = 0;
    const out = [];
    for (const section of sections) {
        const blocks = [];
        const seen = new Set();
        for (const block of section.blocks) {
            const text = blocksText(block);
            if (block.kind !== 'heading') {
                const invented = numericTokens(text).filter((n) => !sourceNumbers.has(canonicalNumber(n)));
                if (invented.length) {
                    removed += 1;
                    continue;
                }
                const key = text.replace(/\s+/g, ' ').trim();
                if (key && seen.has(key)) {
                    removed += 1;
                    continue;
                }
                if (key)
                    seen.add(key);
            }
            blocks.push(block);
        }
        const content = blocks.filter((b) => b.kind !== 'heading');
        if (!content.length) {
            removed += 1;
            continue;
        }
        const heading = blocks.find((b) => b.kind === 'heading');
        const title = heading && heading.kind === 'heading' ? heading.text : section.title;
        out.push({
            ...section,
            title,
            blocks: heading ? blocks : [{ kind: 'heading', level: section.level, text: title }, ...blocks],
        });
    }
    return { sections: out, removed };
}
function warningsWith(base, extra) {
    const seen = new Set(base.map((w) => `${w.code}:${w.message}`));
    const out = [...base];
    for (const w of extra) {
        const key = `${w.code}:${w.message}`;
        if (seen.has(key))
            continue;
        seen.add(key);
        out.push(w);
    }
    return out;
}
/** heading levels are a document invariant, not content: a jump (1 → 3) is
 *  closed here so a cosmetic hierarchy slip never turns into a failed draft */
function normalizeHeadingLevels(sections) {
    let previous = 1;
    return sections.map((section) => {
        let level = section.level;
        if (level - previous > 1)
            level = (previous + 1);
        previous = level;
        const first = section.blocks[0];
        const blocks = first && first.kind === 'heading' && first.level !== level
            ? [{ ...first, level }, ...section.blocks.slice(1)]
            : section.blocks;
        return { ...section, level, blocks };
    });
}
/** deterministic QA + ONE bounded repair. Used by BOTH engines. */
function auditSections(sections, warnings, model, noteType, engine) {
    let current = sections;
    let outWarnings = warnings;
    let qa = validateDraft(current, outWarnings, model, noteType);
    if (qa.errors.length) {
        const repaired = repairSections(current, model);
        if (repaired.sections.length) {
            current = repaired.sections;
            outWarnings = warningsWith(qa.warnings, [
                {
                    code: repaired.removed ? 'unsupported_structure' : 'incomplete',
                    message: repaired.removed
                        ? `${repaired.removed} بلوک در بازبینی خودکار حذف شد (تکرار یا عددی که در متن اصلی نبود).`
                        : 'پیش‌نویس در بازبینی خودکار اصلاح شد.',
                },
            ]);
            qa = validateDraft(current, outWarnings, model, noteType);
        }
    }
    if (qa.errors.length) {
        /* The draft is not trustworthy. Report it — the internal engine is NOT a
           substitute for a failed AI document (that would present content the AI
           never wrote as an AI result). */
        throw new ApiError(422, engine === 'ai'
            ? `خروجی هوش مصنوعی در بازبینی محتوایی تأیید نشد و به‌جای ساختن جزوهٔ جایگزین، متوقف شدیم: ${qa.errors.slice(0, 3).join(' ')}`
            : `ساخت جزوه به نتیجهٔ قابل‌اتکا نرسید: ${qa.errors.slice(0, 3).join(' ')}`);
    }
    return { sections: current, warnings: qa.warnings };
}
/** The selected engine when no provider is configured: the deterministic
 *  structurer, which is disclosed to the user as such. */
function localDraft(input, model) {
    const local = buildLocalDraft(model, input.noteType, input.title);
    const audited = auditSections(local.sections, local.warnings, model, input.noteType, 'local');
    return {
        id: newDraftId(),
        ownerId: input.ownerId,
        noteType: input.noteType,
        title: input.title?.trim() || local.title || model.title,
        sections: audited.sections,
        warnings: audited.warnings,
        provider: 'local-structurer',
        partial: local.partial,
        progress: { done: 1, total: 1 },
        edited: false,
        createdAt: Date.now(),
    };
}
/** The AI is the author: the model returns the document, this function only
 *  validates it, merges the chunks in source order and converts it. */
async function aiDraft(input, model) {
    let outline;
    try {
        outline = await llmOutline(model.text, input.noteType);
    }
    catch (err) {
        throw new ApiError(502, `سرویس هوش مصنوعی نتوانست ساختار سند را تولید کند. هیچ جزوه‌ای ساخته نشد. ${err.message}`);
    }
    const chunks = chunkSource(model.paragraphs);
    let sections = [];
    const failures = [];
    for (let i = 0; i < chunks.length; i += 1) {
        const chunk = chunks[i];
        try {
            const produced = await llmSections({
                noteType: input.noteType,
                sourceText: chunk.paragraphs.map((p) => p.text).join('\n'),
                outline,
                fromSection: sections.length,
            });
            for (const section of produced)
                sections.push({ ...section, sourceSpan: chunk.span });
        }
        catch (err) {
            failures.push(`قطعه ${i + 1} از ${chunks.length}: ${err.message}`);
        }
    }
    if (!sections.length) {
        throw new ApiError(502, `سرویس هوش مصنوعی هیچ بخش معتبری تولید نکرد و جزوه‌ای ساخته نشد. ${failures.slice(0, 2).join(' ')}`.trim());
    }
    const partial = failures.length > 0;
    sections = normalizeHeadingLevels(sections).map((section, index) => ({ ...section, id: `s${index + 1}` }));
    let warnings = [
        {
            code: 'incomplete',
            message: partial
                ? `این پیش‌نویس از ${chunks.length} قطعهٔ متن ساخته شد و ${failures.length} قطعه ناتمام ماند؛ متن آن قطعه‌ها در جزوه نیست و باید دوباره تولید شود.`
                : 'این پیش‌نویس با سرویس هوش مصنوعی ساخته شد؛ پیش از ایجاد جزوه، کل متن را مرور کنید.',
        },
    ];
    if (partial) {
        for (const failure of failures.slice(0, 4)) {
            warnings = warningsWith(warnings, [{ code: 'incomplete', message: failure }]);
        }
    }
    const audited = auditSections(sanitizeSections(sections), warnings, model, input.noteType, 'ai');
    return {
        id: newDraftId(),
        ownerId: input.ownerId,
        noteType: input.noteType,
        /* the title the model derived from the source; the local engine's title is
           only a fallback when the model returned none */
        title: input.title?.trim() || outline.title || audited.sections[0]?.title || model.title,
        sections: audited.sections,
        warnings: audited.warnings,
        provider: 'openai-compatible',
        partial,
        progress: { done: chunks.length, total: chunks.length },
        edited: false,
        createdAt: Date.now(),
    };
}
export async function generateNoteDraft(input) {
    const raw = input.text ?? '';
    if (!raw.trim()) {
        throw new ApiError(400, 'متنی برای ساخت جزوه وارد نشده است.');
    }
    if (raw.length > NOTE_GEN_LIMITS.maxInputChars) {
        throw new ApiError(400, `متن ورودی بیش از حد بلند است (${raw.length.toLocaleString('fa-IR')} نویسه). حداکثر ${NOTE_GEN_LIMITS.maxInputChars.toLocaleString('fa-IR')} نویسه پشتیبانی می‌شود؛ آن را به چند بخش تقسیم کنید.`);
    }
    const model = analyzeSource(raw);
    if (!model.sentences.length || model.text.length < 20) {
        throw new ApiError(400, 'متن وارد‌شده به‌اندازهٔ کافی محتوا ندارد تا از آن جزوه ساخته شود.');
    }
    const draft = llmConfigured() ? await aiDraft(input, model) : localDraft(input, model);
    saveSourceModel(draft.id, model);
    return saveDraft(draft);
}
/** «ویرایش پیش‌نویس» — the edited text is parsed back into the SAME IR and
 *  re-validated; the result replaces the draft's content (a new note is still
 *  never created here). */
export function reviseDraftFromText(draft, model, text) {
    if (!text.trim()) {
        return { draft, errors: ['متن پیش‌نویس خالی است.'] };
    }
    const sections = sanitizeSections(textToSections(text));
    if (!sections.length) {
        return { draft, errors: ['در متن ویرایش‌شده هیچ بخش قابل‌استفاده‌ای پیدا نشد.'] };
    }
    const qa = validateDraft(sections, draft.warnings.filter((w) => w.code !== 'unsupported_structure' || !w.message.includes('بازبینی')), model, draft.noteType);
    const next = {
        ...draft,
        sections,
        warnings: qa.warnings,
        edited: true,
    };
    saveDraft(next);
    return { draft: next, errors: qa.errors };
}
export { llmModelLabel };
