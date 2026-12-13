/* ════════════════════════════════════════════════════════════════════════
   /api/ai/notes — «ساخت جزوه با هوش مصنوعی».

   The whole feature keeps the app's existing contracts:
     · auth         requireAuth on every route (drafts are per-account)
     · validation   Zod schemas, same error envelope as the rest of the API
     · persistence  commit uses the SAME Note model / version snapshot as
                    POST /api/notes; nothing bypasses it
     · idempotency  a committed draft returns the SAME note on retry, and a
                    concurrent double-submit is serialized by a lock, so an
                    approval can never create two notes

   Endpoints
     GET  /capabilities  → provider + note types + limits
     POST /generate      → draft (creates NOTHING)
     POST /revise        → edited draft text, re-validated
     POST /commit        → the one explicit approval that creates the note
     POST /discard       → throw the draft away (still creates nothing)
   ════════════════════════════════════════════════════════════════════════ */
import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, ApiError } from '../middleware/error.js';
import { Note } from '../models/Note.js';
import { Subject } from '../models/Subject.js';
import { maybeCreateVersion } from './notes.js';
import { NOTE_TYPE_IDS, NOTE_TYPES, NOTE_GEN_LIMITS, publicDraft } from '../services/ai/notes/types.js';
import { generateNoteDraft, reviseDraftFromText, llmModelLabel } from '../services/ai/notes/pipeline.js';
import { llmConfigured } from '../services/ai/notes/llm.js';
import { discardDraft, getDraft, getSourceModel, updateDraft, withCommitLock } from '../services/ai/notes/jobs.js';
import { draftToText } from '../services/ai/notes/format.js';
import { validateDraft, sanitizeSections } from '../services/ai/notes/validate.js';
import { sectionsToNoteContent, plainTextOfDoc, wordCountOfDoc } from '../services/ai/notes/tipTap.js';
import { countPages } from '../services/ai/notes/pagination.js';
import { validateGeneratedDoc, cloneGeneratedDoc } from '../services/ai/notes/validateDoc.js';
import { buildResearchSource, isSerperConfigured, looksLikeResearchTopic, researchTopic, SerperError, } from '../services/search/serper.js';
const router = Router();
router.use(requireAuth);
const NOTE_TYPE_ENUM = z.enum(NOTE_TYPE_IDS);
/** Body text only — attrs and page-break metadata are layout, not content.
 *  Used to prove the browser only re-paginated the approved draft. */
function bodyTextOf(doc) {
    const parts = [];
    const walk = (value) => {
        if (!value || typeof value !== 'object')
            return;
        const node = value;
        if (node.type === 'text' && typeof node.text === 'string')
            parts.push(node.text);
        /* a split table repeats its header row on every page; that repetition is
           layout, so compare only body cells */
        if (node.type === 'tableHeader')
            return;
        for (const child of node.content ?? [])
            walk(child);
    };
    walk(doc);
    return parts.join(' ').replace(/\s+/g, ' ').trim();
}
router.get('/capabilities', asyncHandler(async (_req, res) => {
    res.json({
        provider: llmConfigured() ? llmModelLabel() : 'local-structurer',
        aiAvailable: llmConfigured(),
        /* A real Serper search key enables the «topic → web sources» path. This
           is not an LLM capability: the local structurer still writes the draft
           only from the returned snippets. */
        webResearch: isSerperConfigured(),
        noteTypes: NOTE_TYPES,
        limits: {
            maxInputChars: NOTE_GEN_LIMITS.maxInputChars,
            maxSections: NOTE_GEN_LIMITS.maxSections,
        },
    });
}));
const generateSchema = z.object({
    text: z.string().min(1, 'متنی برای ساخت جزوه وارد نشده است.').max(NOTE_GEN_LIMITS.maxInputChars),
    noteType: NOTE_TYPE_ENUM,
    title: z.string().max(200).optional(),
});
/** A short single-line topic is researched through Serper; pasted lesson
 *  prose keeps the original source-fidelity path unchanged. */
async function researchIfTopic(text) {
    if (!looksLikeResearchTopic(text))
        return { sourceText: text, meta: { used: false } };
    if (!isSerperConfigured()) {
        throw new ApiError(503, 'برای ساخت جزوه از یک موضوع کوتاه، جستجوی وب در سرور تنظیم نشده است. متن درس را بچسبانید یا SERPER_API_KEY را در .env قرار دهید.');
    }
    try {
        const research = await researchTopic(text);
        return {
            sourceText: buildResearchSource(research),
            meta: { used: true, query: research.query, sources: research.sources },
        };
    }
    catch (err) {
        if (err instanceof SerperError)
            throw new ApiError(err.status, err.message);
        throw err;
    }
}
router.post('/generate', asyncHandler(async (req, res) => {
    const data = generateSchema.parse(req.body);
    if (!data.text.trim())
        throw new ApiError(400, 'متنی برای ساخت جزوه وارد نشده است.');
    const research = await researchIfTopic(data.text);
    const draft = await generateNoteDraft({
        ownerId: req.user.id,
        text: research.sourceText,
        noteType: data.noteType,
        title: data.title,
    });
    if (research.meta.used) {
        const names = research.meta.sources
            .slice(0, 5)
            .map((source) => source.title)
            .join('؛ ');
        draft.warnings.push({
            code: 'ambiguous_source',
            message: `این پیش‌نویس از نتایج جستجوی وب ساخته شده است و جمله‌ها از منابع زیر نقل شده‌اند: ${names}. نشانی کامل منابع در پاسخ سرور (webResearch) آمده است.`,
        });
    }
    res.status(201).json({
        draft: publicDraft(draft),
        draftText: draftToText(draft.sections),
        /* the canonical TipTap document the approval would save — the preview
           renders THIS, so what the user reviews is exactly what is created */
        doc: sectionsToNoteContent(draft.sections),
        provider: draft.provider,
        webResearch: research.meta,
    });
}));
const reviseSchema = z.object({
    draftId: z.string().min(8).max(80),
    text: z.string().min(1, 'پیش‌نویس خالی است.').max(200_000),
});
router.post('/revise', asyncHandler(async (req, res) => {
    const data = reviseSchema.parse(req.body);
    const draft = getDraft(data.draftId, req.user.id);
    if (!draft)
        throw new ApiError(404, 'این پیش‌نویس پیدا نشد یا منقضی شده است. لطفاً دوباره تولید کنید.');
    const model = getSourceModel(draft.id);
    if (!model)
        throw new ApiError(409, 'این پیش‌نویس منقضی شده است؛ لطفاً دوباره تولید کنید.');
    const { draft: next, errors } = reviseDraftFromText(draft, model, data.text);
    res.json({
        draft: publicDraft(next),
        draftText: draftToText(next.sections),
        doc: sectionsToNoteContent(next.sections),
        /* the draft is still committable: the warnings carry what QA doubted */
        errors,
    });
}));
const commitSchema = z.object({
    draftId: z.string().min(8).max(80),
    title: z.string().max(300).optional(),
    subjectId: z.string().nullable().optional(),
    /** client-side idempotency key — a retried approval after a network
     *  failure must resolve to the same note, never a second one */
    clientToken: z.string().max(80).optional(),
    /** the browser-refined canonical document (real DOM page packing). It is
     *  untrusted: validateGeneratedDoc enforces the AI node subset, page-break
     *  format, safe attrs and hard bounds before anything is written. */
    doc: z.record(z.unknown()).optional(),
});
router.post('/commit', asyncHandler(async (req, res) => {
    const data = commitSchema.parse(req.body);
    const userId = req.user.id;
    const draft = getDraft(data.draftId, userId);
    if (!draft)
        throw new ApiError(404, 'این پیش‌نویس پیدا نشد یا منقضی شده است. لطفاً دوباره تولید کنید.');
    /* already committed (retry / double click): resolve to the same note */
    if (draft.committedNoteId) {
        const existing = await Note.findOne({ _id: draft.committedNoteId }).catch(() => null);
        if (existing) {
            res.json({
                note: await existing.populate([
                    { path: 'tags' },
                    { path: 'subjectId', select: 'name color parentId' },
                ]),
                draft: publicDraft(draft),
                created: false,
            });
            return;
        }
        /* the note was deleted meanwhile — allow an explicit re-commit */
        updateDraft(draft.id, userId, { committedNoteId: undefined });
    }
    let subjectId = null;
    if (data.subjectId) {
        if (!mongoose.Types.ObjectId.isValid(data.subjectId))
            throw new ApiError(400, 'شناسه وارد شده نامعتبر است.');
        const subject = await Subject.findOne({ _id: data.subjectId, userId }).select('_id');
        if (!subject)
            throw new ApiError(400, 'موضوع انتخاب‌شده معتبر نیست.');
        subjectId = subject._id;
    }
    /* never trust the stored draft blindly: QA runs again right before the
       document is written, and a failing draft can never reach a note */
    const model = getSourceModel(draft.id);
    if (model) {
        const qa = validateDraft(draft.sections, draft.warnings, model, draft.noteType);
        if (qa.errors.length) {
            throw new ApiError(422, `این پیش‌نویس در بازبینی نهایی تأیید نشد: ${qa.errors.slice(0, 3).join(' ')}`);
        }
    }
    const sections = sanitizeSections(draft.sections);
    if (!sections.length)
        throw new ApiError(422, 'این پیش‌نویس محتوای قابل‌استفاده‌ای ندارد.');
    let content;
    if (data.doc) {
        const check = validateGeneratedDoc(data.doc);
        if (!check.ok) {
            throw new ApiError(422, `ساختار صفحه‌بندی‌شدهٔ جزوه معتبر نیست: ${check.errors.slice(0, 3).join('؛ ')}`);
        }
        /* the browser may move blocks between pages and add pageBreak nodes;
           it may not rewrite, add or drop a single character of the draft */
        const expectedText = bodyTextOf(sectionsToNoteContent(sections));
        const suppliedText = bodyTextOf(data.doc);
        if (expectedText !== suppliedText) {
            throw new ApiError(422, 'متن سند صفحه‌بندی‌شده با پیش‌نویس تأییدشده یکسان نیست؛ لطفاً دوباره تولید کنید.');
        }
        content = {
            ...cloneGeneratedDoc(data.doc),
            floatingElements: [],
        };
    }
    else {
        content = sectionsToNoteContent(sections);
    }
    const noteId = await withCommitLock(draft.id, async () => {
        const note = await Note.create({
            userId,
            title: (data.title ?? '').trim() || draft.title || 'جزوه بدون عنوان',
            subjectId,
            content,
            html: '',
            plainText: plainTextOfDoc(content),
            wordCount: wordCountOfDoc(content),
            metadata: {
                aiNoteType: draft.noteType,
                aiDraftId: draft.id,
                aiProvider: draft.provider,
                aiPageCount: countPages(content),
                ...(data.clientToken ? { aiClientToken: data.clientToken } : {}),
            },
        });
        await maybeCreateVersion(String(note._id), userId, note.title, note.content, note.html, note.wordCount, 'نسخه اولیه');
        updateDraft(draft.id, userId, { committedNoteId: String(note._id) });
        return String(note._id);
    });
    const created = await Note.findById(noteId);
    if (!created)
        throw new ApiError(500, 'ایجاد جزوه ناموفق بود.');
    res.status(201).json({
        note: await created.populate([
            { path: 'tags' },
            { path: 'subjectId', select: 'name color parentId' },
        ]),
        draft: publicDraft(getDraft(draft.id, userId) ?? draft),
        created: true,
    });
}));
const draftRefSchema = z.object({ draftId: z.string().min(8).max(80) });
router.post('/discard', asyncHandler(async (req, res) => {
    const data = draftRefSchema.parse(req.body);
    /* discarding only forgets the draft: no note was ever created, so there is
       nothing to delete (and nothing that could have been overwritten) */
    res.json({ ok: discardDraft(data.draftId, req.user.id) });
}));
export default router;
