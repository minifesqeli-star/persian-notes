/* ════════════════════════════════════════════════════════════════════════
   GENERATION PIPELINE — the orchestrator.

   stage 1  analyzeSource()             → structural plan of the lesson
   stage 2  local structurer / LLM      → section content (chunked by topic)
   stage 3  sanitizeSections()          → only editor-supported IR survives
   stage 4  validateDraft() + repair    → deterministic QA, bounded repair
   store    saveDraft()                 → a private, committable draft

   Generating a draft NEVER creates, overwrites or replaces a note: the note
   is created only by commitDraft(), i.e. after the user's explicit approval.
   ════════════════════════════════════════════════════════════════════════ */
import { ApiError } from '../../../middleware/error.js';
import { analyzeSource, canonicalNumber, chunkSource, numericTokens } from './source.js';
import { buildLocalDraft, dedupeAcrossSections } from './localGenerator.js';
import { effectiveNoteType, normalizeOptions } from './options.js';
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
    const options = normalizeOptions({
        purpose: input.purpose,
        intensity: input.intensity,
        instruction: input.instruction,
    });
    /* a wording-preserving intensity can never summarize: the type is forced
       back to «جزوهٔ کامل» instead of quietly dropping content */
    const effective = effectiveNoteType(input.noteType, options.intensity);
    const noteType = effective.noteType;
    /* the deterministic baseline: always available, always source-faithful */
    const local = buildLocalDraft(model, noteType, input.title, options);
    let sections = local.sections;
    let warnings = local.warnings;
    if (effective.overridden) {
        warnings = [
            {
                code: 'intensity',
                message: 'با انتخاب «فقط قالب‌بندی» یا «اصلاح نگارشی»، نوع جزوه به «کامل» برگشت تا هیچ محتوایی خلاصه یا حذف نشود.',
            },
            ...warnings,
        ];
    }
    let partial = local.partial;
    let provider = 'local-structurer';
    let progress = { done: 1, total: 1 };
    if (llmConfigured(input.config)) {
        const chunks = chunkSource(model.paragraphs);
        progress = { done: 0, total: chunks.length };
        try {
            const outline = await llmOutline(model.text, noteType, 24_000, options, input.config);
            const llmSectionsOut = [];
            let failedChunks = 0;
            for (let i = 0; i < chunks.length; i += 1) {
                const chunk = chunks[i];
                try {
                    const produced = await llmSections({
                        noteType,
                        ...options,
                        sourceText: chunk.paragraphs.map((p) => p.text).join('\n'),
                        outline,
                        fromSection: llmSectionsOut.length,
                    }, input.config);
                    /* keep traceability: a chunk's sections point at that passage */
                    for (const section of produced)
                        llmSectionsOut.push({ ...section, sourceSpan: chunk.span });
                    progress.done = i + 1;
                }
                catch (err) {
                    failedChunks += 1;
                    progress.done = i + 1;
                    warnings = warningsWith(warnings, [
                        {
                            code: 'incomplete',
                            message: `تولید بخش ${i + 1} از ${chunks.length} با خطا متوقف شد: ${err.message}`,
                        },
                    ]);
                }
            }
            if (llmSectionsOut.length) {
                /* Sections are produced chunk-by-chunk; sanitizeSections restarts its
                   numbering for each chunk, so renumber the merged list to keep every
                   section id unique across the whole draft. */
                const cleaned = sanitizeSections(llmSectionsOut).map((section, index) => ({
                    ...section,
                    id: `s${index + 1}`,
                }));
                if (cleaned.length) {
                    sections = cleaned;
                    provider = 'openai-compatible';
                    partial = failedChunks > 0;
                    warnings = warningsWith(warnings, [
                        {
                            code: 'incomplete',
                            message: failedChunks
                                ? `این پیش‌نویس از ${progress.total} بخش متن ساخته شد و ${failedChunks} بخش ناتمام ماند؛ بخش‌های ناتمام را می‌توانید دوباره تولید کنید.`
                                : 'این پیش‌نویس با سرویس هوش مصنوعی ساخته شد؛ پیش از ایجاد جزوه، کل متن را مرور کنید.',
                        },
                    ]);
                    /* the AI draft is no longer produced by the offline engine, so the
                       local-engine disclosure must not travel with it */
                    warnings = warnings.filter((w) => w.code !== 'local_engine');
                }
            }
        }
        catch (err) {
            /* the provider failed BEFORE any usable section arrived. When the user
               explicitly chose "no fallback" surface the failure; otherwise keep
               the deterministic draft and say so plainly instead of pretending. */
            if (input.allowLocalFallback === false) {
                throw new ApiError(502, `سرویس هوش مصنوعی پاسخ قابل‌استفاده نداد: ${err.message}`);
            }
            sections = local.sections;
            warnings = warningsWith(local.warnings, [
                {
                    code: 'local_engine',
                    message: `سرویس هوش مصنوعی پاسخ قابل‌استفاده نداد (${err.message}). این پیش‌نویس با موتور ساختاری داخلی ساخته شد.`,
                },
            ]);
            provider = 'local-structurer';
            partial = local.partial;
            progress = { done: 1, total: 1 };
        }
    }
    /* «آماده‌سازی کامل»: repeated passages of a transcript appear once. The
       local engine already de-duplicated its own draft; this pass also covers
       model output and never removes anything but an exact repetition. */
    if (options.intensity === 'comprehensive') {
        const deduped = dedupeAcrossSections(sections);
        if (deduped.removed) {
            sections = deduped.sections;
            warnings = warningsWith(warnings, [
                {
                    code: 'unsupported_structure',
                    message: `${deduped.removed} بلوک تکراری فقط یک بار در جزوه آمده است.`,
                },
            ]);
        }
    }
    /* ── stage 4: deterministic QA + ONE bounded repair pass ───────────── */
    let qa = validateDraft(sections, warnings, model, noteType);
    if (qa.errors.length) {
        const repaired = repairSections(sections, model);
        if (repaired.sections.length) {
            sections = repaired.sections;
            warnings = warningsWith(qa.warnings, [
                {
                    code: repaired.removed ? 'unsupported_structure' : 'incomplete',
                    message: repaired.removed
                        ? `${repaired.removed} بلوک در بازبینی خودکار حذف شد (تکرار یا عددی که در متن اصلی نبود).`
                        : 'پیش‌نویس در بازبینی خودکار اصلاح شد.',
                },
            ]);
            qa = validateDraft(sections, warnings, model, noteType);
        }
        /* still failing: fall back to the deterministic draft, which cannot
           fabricate content, and keep every QA message visible to the user.
           'none' is an explicit promise that no other engine runs — surface the
           failure instead of silently using the local structurer. */
        if (qa.errors.length && provider === 'openai-compatible') {
            if (input.allowLocalFallback === false) {
                throw new ApiError(422, `خروجی سرویس هوش مصنوعی در بازبینی محتوایی تأیید نشد و طبق تنظیمات شما جایگزینی مجاز نیست: ${qa.errors.slice(0, 3).join(' ')}`);
            }
            sections = local.sections;
            provider = 'local-structurer';
            warnings = warningsWith(local.warnings, [
                {
                    code: 'local_engine',
                    message: 'خروجی سرویس هوش مصنوعی در بازبینی محتوایی تأیید نشد و کنار گذاشته شد؛ پیش‌نویس با موتور ساختاری داخلی و کاملاً بر اساس متن شما ساخته شد.',
                },
            ]);
            qa = validateDraft(sections, warnings, model, noteType);
        }
        if (qa.errors.length) {
            throw new ApiError(422, `ساخت جزوه به نتیجهٔ قابل‌اتکا نرسید: ${qa.errors.slice(0, 3).join(' ')}`);
        }
    }
    const draft = {
        id: newDraftId(),
        ownerId: input.ownerId,
        noteType,
        purpose: options.purpose,
        intensity: options.intensity,
        ...(options.instruction ? { instruction: options.instruction } : {}),
        title: input.title?.trim() || local.title || model.title,
        sections,
        warnings: qa.warnings,
        provider,
        partial,
        progress,
        edited: false,
        createdAt: Date.now(),
    };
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
