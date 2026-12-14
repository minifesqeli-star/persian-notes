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
import { requireAuth, type AuthRequest } from '../middleware/auth.js';
import { asyncHandler, ApiError } from '../middleware/error.js';
import { aiRateLimit } from '../middleware/aiRateLimit.js';
import { aiPayloadLimit } from '../middleware/aiPayloadLimit.js';
import { Note } from '../models/Note.js';
import { Subject } from '../models/Subject.js';
import { maybeCreateVersion, assertNoteDocumentWritable } from './notes.js';
import { CURRENT_DOCUMENT_SCHEMA_VERSION } from '../services/document/schemaVersion.js';
import {
  documentSchemaVersionOf,
  documentValidationMessage,
  documentValidationStatus,
  validateDocument,
} from '../services/document/documentContract.js';
import {
  EDIT_INTENSITIES,
  NOTE_GEN_LIMITS,
  NOTE_PURPOSES,
  NOTE_TYPES,
  publicDraft,
} from '../services/ai/notes/types.js';
import { generationOptionsSchema, noteTypeSchema } from '../services/ai/notes/options.js';
import { generateNoteDraft, reviseDraftFromText } from '../services/ai/notes/pipeline.js';
import { appProviderAvailable, resolveAIForUser } from '../services/ai/providerConfig.js';
import { discardDraft, getDraft, getSourceModel, updateDraft, withCommitLock } from '../services/ai/notes/jobs.js';
import { draftToText } from '../services/ai/notes/format.js';
import { validateDraft, sanitizeSections } from '../services/ai/notes/validate.js';
import { sectionsToNoteContent, plainTextOfDoc, wordCountOfDoc } from '../services/ai/notes/tipTap.js';
import { treePlainText } from '../services/treeDiagram/model.js';
import { countPages, type DocNode } from '../services/ai/notes/pagination.js';
import { validateGeneratedDoc, cloneGeneratedDoc } from '../services/ai/notes/validateDoc.js';
import { sanitizeNoteDesign } from '../services/ai/notes/design.js';
import { ensureCanAffordAction, estimateGenerateUnits, recordAndChargeAction } from '../services/ai/costEstimator.js';
import {
  buildResearchSource,
  isSerperConfigured,
  looksLikeResearchTopic,
  researchTopic,
  SerperError,
  type WebSource,
} from '../services/search/serper.js';

const router = Router();
router.use(requireAuth);

/** Body text only — attrs and page-break metadata are layout, not content.
 *  Used to prove the browser only re-paginated the approved draft. */
function bodyTextOf(doc: unknown): string {
  const parts: string[] = [];
  const walk = (value: unknown) => {
    if (!value || typeof value !== 'object') return;
    const node = value as DocNode;
    if (node.type === 'text' && typeof node.text === 'string') parts.push(node.text);
    if (node.type === 'treeDiagram' && node.attrs?.data) parts.push(treePlainText(node.attrs.data));
    /* a split table repeats its header row on every page; that repetition is
       layout, so compare only body cells */
    if (node.type === 'tableHeader') return;
    for (const child of node.content ?? []) walk(child);
  };
  walk(doc);
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

router.get(
  '/capabilities',
  asyncHandler(async (req: AuthRequest, res) => {
    /* capability discovery must not make an upstream network call: resolve
       the stored choice, report what the UI should expect, and test the
       actual connection only from «تنظیمات هوش مصنوعی». */
    const ai = await resolveAIForUser(req.user!.id);
    res.json({
      provider: ai.providerLabel,
      aiAvailable: Boolean(ai.config),
      providerSource: ai.source,
      usingUserKey: ai.usingUserKey,
      model: ai.model,
      fallback: ai.fallback,
      reason: ai.reason ?? null,
      appAvailable: appProviderAvailable(),
      /* true only when a real Serper key is present; the client may show the
         «از موضوع» path, and /generate uses it automatically for a short
         topic. It is still not an LLM capability. */
      webResearch: isSerperConfigured(),
      noteTypes: NOTE_TYPES,
      purposes: NOTE_PURPOSES,
      intensities: EDIT_INTENSITIES,
      limits: {
        maxInputChars: NOTE_GEN_LIMITS.maxInputChars,
        maxSections: NOTE_GEN_LIMITS.maxSections,
        maxInstructionChars: NOTE_GEN_LIMITS.maxInstructionChars,
      },
    });
  })
);

/* the document purpose / editing intensity / free-text instruction are
   validated ONCE here; every stage below receives normalised options */
const generateSchema = z
  .object({
    text: z.string().min(1, 'متنی برای ساخت جزوه وارد نشده است.').max(NOTE_GEN_LIMITS.maxInputChars),
    noteType: noteTypeSchema,
    noteDesign: z.record(z.unknown()).optional(),
    title: z.string().max(200).optional(),
  })
  .merge(generationOptionsSchema);

type WebResearchMeta = { used: false } | { used: true; query: string; sources: WebSource[] };

/** A short single-line topic is researched through Serper; pasted lesson
 *  prose keeps the original source-fidelity path unchanged. */
async function researchIfTopic(text: string): Promise<{ sourceText: string; meta: WebResearchMeta }> {
  if (!looksLikeResearchTopic(text)) return { sourceText: text, meta: { used: false } };
  if (!isSerperConfigured()) {
    throw new ApiError(
      503,
      'برای ساخت جزوه از یک موضوع کوتاه، جستجوی وب در سرور تنظیم نشده است. متن درس را بچسبانید یا SERPER_API_KEY را در .env قرار دهید.',
    );
  }
  try {
    const research = await researchTopic(text);
    return {
      sourceText: buildResearchSource(research),
      meta: { used: true, query: research.query, sources: research.sources },
    };
  } catch (err) {
    if (err instanceof SerperError) throw new ApiError(err.status, err.message);
    throw err;
  }
}

router.post(
  '/generate',
  aiPayloadLimit(2 * 1024 * 1024),
  aiRateLimit('generation'),
  asyncHandler(async (req: AuthRequest, res) => {
    const data = generateSchema.parse(req.body);
    const design = sanitizeNoteDesign(data.noteDesign);
    if (data.noteDesign && (!design || (data.noteDesign.layout && !design.layout))) {
      throw new ApiError(400, 'تنظیمات طراحی جزوه معتبر نیست.');
    }
    if (!data.text.trim()) throw new ApiError(400, 'متنی برای ساخت جزوه وارد نشده است.');

    const ai = await resolveAIForUser(req.user!.id);
    if (!ai.config && ai.fallback === 'none') {
      throw new ApiError(
        503,
        `سرویس هوش مصنوعی در دسترس نیست و طبق تنظیمات شما جایگزینی مجاز نیست. ${ai.reason ?? ''}`.trim(),
      );
    }

    const estGen = estimateGenerateUnits(data.text.length, data.noteType, data.intensity);
    const genBilling =
      ai.config && !ai.usingUserKey
        ? await ensureCanAffordAction(req.user!.id, estGen.coins)
        : { useCoins: false };

    const research = await researchIfTopic(data.text);
    const draft = await generateNoteDraft({
      ownerId: req.user!.id,
      text: research.sourceText,
      noteType: data.noteType,
      purpose: data.purpose,
      intensity: data.intensity,
      instruction: data.instruction,
      title: data.title,
      config: ai.config,
      allowLocalFallback: ai.fallback !== 'none',
    });

    if (research.meta.used) {
      draft.warnings.push({
        code: 'ambiguous_source',
        message:
          'این پیش‌نویس از نتایج جستجوی وب ساخته شده است و فقط جمله‌های نقل‌شده از منابع را دارد؛ نشانی کامل منابع در پاسخ سرور (webResearch) آمده است.',
      });
    }

    const doc = sectionsToNoteContent(draft.sections, design);
    if (ai.config && !ai.usingUserKey && draft.provider === 'openai-compatible') {
      await recordAndChargeAction({
        userId: req.user!.id,
        action: 'ai_note_generate',
        model: ai.model ?? 'gpt-6-luna',
        promptTokens: Math.ceil(research.sourceText.length / 3) + 450,
        completionTokens: Math.ceil(draftToText(draft.sections).length / 3),
        useCoins: genBilling.useCoins,
        coinCost: estGen.coins,
        description: 'ساخت جزوهٔ گرافیکی هوشمند',
        ip: req.ip,
      });
    }
    res.status(201).json({
      draft: publicDraft(draft),
      draftText: draftToText(draft.sections),
      /* the canonical TipTap document the approval would save — the preview
         renders THIS, so what the user reviews is exactly what is created.
         It is already split into pages with the editor's own pageBreak
         separators; the browser may refine the packing with real metrics. */
      doc,
      pageCount: countPages(doc as unknown as DocNode),
      provider: draft.provider,
      providerSource: ai.source,
      usingUserKey: ai.usingUserKey,
      model: ai.model,
      providerReason: ai.reason ?? null,
      webResearch: research.meta,
    });
  })
);

const reviseSchema = z.object({
  draftId: z.string().min(8).max(80),
  text: z.string().min(1, 'پیش‌نویس خالی است.').max(200_000),
});

router.post(
  '/revise',
  asyncHandler(async (req: AuthRequest, res) => {
    const data = reviseSchema.parse(req.body);
    const draft = getDraft(data.draftId, req.user!.id);
    if (!draft) throw new ApiError(404, 'این پیش‌نویس پیدا نشد یا منقضی شده است. لطفاً دوباره تولید کنید.');
    const model = getSourceModel(draft.id);
    if (!model) throw new ApiError(409, 'این پیش‌نویس منقضی شده است؛ لطفاً دوباره تولید کنید.');

    const { draft: next, errors } = reviseDraftFromText(draft, model, data.text);
    const doc = sectionsToNoteContent(next.sections);
    res.json({
      draft: publicDraft(next),
      draftText: draftToText(next.sections),
      doc,
      pageCount: countPages(doc as unknown as DocNode),
      /* the draft is still committable: the warnings carry what QA doubted */
      errors,
    });
  })
);

/* «تغییر هدفمند» — the user asks for a specific adjustment (more concise,
   clearer headings, exam-ready …). This is a MODEL task: the deterministic
   engine cannot follow a free-text request, so without a provider the route
   says so instead of returning a look-alike draft. One bounded pass: the
   previous draft's own text becomes the source, so the fidelity checks still
   run against what the user was reviewing. */
const refineSchema = z.object({
  draftId: z.string().min(8).max(80),
  instruction: z
    .string()
    .min(1, 'درخواست تغییر را بنویسید.')
    .max(NOTE_GEN_LIMITS.maxInstructionChars, 'درخواست تغییر بیش از حد بلند است.'),
});

router.post(
  '/refine',
  aiPayloadLimit(512 * 1024),
  aiRateLimit('generation'),
  asyncHandler(async (req: AuthRequest, res) => {
    const data = refineSchema.parse(req.body);
    const userId = req.user!.id;
    const draft = getDraft(data.draftId, userId);
    if (!draft) throw new ApiError(404, 'این پیش‌نویس پیدا نشد یا منقضی شده است. لطفاً دوباره تولید کنید.');
    if (draft.committedNoteId) throw new ApiError(409, 'این پیش‌نویس قبلاً تأیید شده است.');

    const ai = await resolveAIForUser(userId);
    if (!ai.config) {
      throw new ApiError(
        503,
        `درخواست تغییر هدفمند به یک مدل زبانی نیاز دارد و موتور ساختاری داخلی نمی‌تواند آن را اجرا کند. ${ai.reason ?? ''}`.trim(),
      );
    }

    const sourceText = draftToText(draft.sections);
    if (!sourceText.trim()) throw new ApiError(422, 'این پیش‌نویس متنی برای بازبینی ندارد.');

    const next = await generateNoteDraft({
      ownerId: userId,
      text: sourceText,
      noteType: draft.noteType,
      purpose: draft.purpose,
      intensity: draft.intensity,
      instruction: data.instruction,
      title: draft.title,
      config: ai.config,
      /* a targeted change either succeeds or reports the failure — it must
         never be silently replaced with a different engine's output */
      allowLocalFallback: false,
    });
    discardDraft(draft.id, userId);

    const doc = sectionsToNoteContent(next.sections);
    res.json({
      draft: publicDraft(next),
      draftText: draftToText(next.sections),
      doc,
      pageCount: countPages(doc as unknown as DocNode),
      provider: next.provider,
      providerSource: ai.source,
      usingUserKey: ai.usingUserKey,
      model: ai.model,
      providerReason: ai.reason ?? null,
    });
  })
);

/* The editor inserts the reviewed document into an EXISTING note through the
   normal editor/autosave path. This endpoint is the server gate that runs
   before insertion: the browser-refined paginated doc must still be the same
   text as the approved draft and must pass the generated-doc validator. */
const validateDocSchema = z.object({
  draftId: z.string().min(8).max(80),
  doc: z.record(z.unknown()),
});

router.post(
  '/validate-doc',
  asyncHandler(async (req: AuthRequest, res) => {
    const data = validateDocSchema.parse(req.body);
    const draft = getDraft(data.draftId, req.user!.id);
    if (!draft) throw new ApiError(404, 'این پیش‌نویس پیدا نشد یا منقضی شده است. لطفاً دوباره تولید کنید.');

    const check = validateGeneratedDoc(data.doc);
    if (!check.ok) {
      throw new ApiError(422, `ساختار سند آمادهٔ درج معتبر نیست: ${check.errors.slice(0, 3).join('؛ ')}`);
    }
    const expectedText = bodyTextOf(sectionsToNoteContent(draft.sections));
    const suppliedText = bodyTextOf(data.doc);
    if (expectedText !== suppliedText) {
      throw new ApiError(422, 'متن سند با پیش‌نویس تأییدشده یکسان نیست؛ لطفاً دوباره تولید کنید.');
    }
    res.json({
      ok: true,
      pageCount: check.pageCount,
      nodeCount: check.nodeCount,
      textChars: check.textChars,
    });
  })
);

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
  /** per-note design studio values (border + edu boxes + typography). They
   *  are sanitised by the server because this object is persisted in the
   *  note content and later emitted as CSS by the editor/exporter. */
  noteDesign: z.record(z.unknown()).nullable().optional(),
  /** «ادامهٔ همان جزوه» — write the approved document into this EXISTING
   *  note (owned by the caller) instead of creating a new one. */
  noteId: z.string().max(40).optional(),
  /** append = the new pages land after the note's current last page,
   *  replace = the note's pages are swapped for this document. */
  mode: z.enum(['append', 'replace']).optional(),
});

router.post(
  '/commit',
  asyncHandler(async (req: AuthRequest, res) => {
    const data = commitSchema.parse(req.body);
    const userId = req.user!.id;

    const draft = getDraft(data.draftId, userId);
    if (!draft) throw new ApiError(404, 'این پیش‌نویس پیدا نشد یا منقضی شده است. لطفاً دوباره تولید کنید.');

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

    let subjectId: mongoose.Types.ObjectId | null = null;
    if (data.subjectId) {
      if (!mongoose.Types.ObjectId.isValid(data.subjectId)) throw new ApiError(400, 'شناسه وارد شده نامعتبر است.');
      const subject = await Subject.findOne({ _id: data.subjectId, userId }).select('_id');
      if (!subject) throw new ApiError(400, 'موضوع انتخاب‌شده معتبر نیست.');
      subjectId = subject._id as mongoose.Types.ObjectId;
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
    if (!sections.length) throw new ApiError(422, 'این پیش‌نویس محتوای قابل‌استفاده‌ای ندارد.');

    const noteDesign = sanitizeNoteDesign(data.noteDesign ?? data.doc?.noteDesign);
    if (data.noteDesign && (!noteDesign || (data.noteDesign.layout && !noteDesign.layout))) {
      throw new ApiError(400, 'طراحی صفحه معتبر نیست.');
    }
    let content: Record<string, unknown>;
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
        ...(cloneGeneratedDoc(data.doc as unknown as DocNode) as unknown as Record<string, unknown>),
        floatingElements: [],
      };
      delete content.noteDesign;
      if (noteDesign) content.noteDesign = noteDesign;
    } else {
      content = sectionsToNoteContent(sections, noteDesign);
    }

    /* «ادامهٔ همان جزوه» — the SAME note receives the approved document.
       Ownership is proven here; the write itself happens under the commit
       lock against a FRESH read, so a concurrent append cannot be lost. */
    const targetId = data.noteId ?? null;
    if (targetId && !mongoose.Types.ObjectId.isValid(targetId)) {
      throw new ApiError(400, 'شناسهٔ جزوه مقصد نامعتبر است.');
    }
    const target = targetId ? await Note.findOne({ _id: targetId, userId, trashed: false }) : null;
    if (targetId && !target) throw new ApiError(404, 'جزوهٔ مقصد پیدا نشد یا متعلق به این حساب نیست.');

    const noteId = await withCommitLock(draft.id, async () => {
      if (target) {
        const fresh = await Note.findOne({ _id: target._id, userId });
        if (!fresh) throw new ApiError(404, 'جزوهٔ مقصد دیگر وجود ندارد.');
        /* a legacy/current document may receive AI continuation; a future
           schema or corrupt shape must not be overwritten */
        assertNoteDocumentWritable(fresh);
        const mode = data.mode ?? 'append';
        const existing = (fresh.content ?? {}) as Record<string, unknown>;
        const existingNodes = Array.isArray(existing.content) ? (existing.content as DocNode[]) : [];
        const incoming = (content as { content?: DocNode[] }).content ?? [];
        let merged: Record<string, unknown>;
        if (mode === 'replace') {
          merged = { ...content };
        } else {
          /* a pageBreak ENDS a page; never emit two in a row (that would be an
             empty sheet between the old and the new pages) */
          const lastType = existingNodes[existingNodes.length - 1]?.type;
          const gap: DocNode[] = existingNodes.length && lastType !== 'pageBreak' ? [{ type: 'pageBreak' }] : [];
          merged = {
            ...existing,
            content: existingNodes.length ? [...existingNodes, ...gap, ...incoming] : incoming,
          };
          /* the note keeps ITS design; the new batch only fills an empty slot */
          if (merged.noteDesign === undefined && noteDesign) merged.noteDesign = noteDesign;
        }

        const mergedCheck = validateDocument(documentSchemaVersionOf(fresh), merged);
        if (!mergedCheck.ok) {
          throw new ApiError(
            documentValidationStatus(mergedCheck.code),
            documentValidationMessage(mergedCheck.code),
            { code: mergedCheck.code, reason: mergedCheck.reason }
          );
        }

        await maybeCreateVersion(
          String(fresh._id),
          userId,
          fresh.title,
          fresh.content as object,
          fresh.html,
          fresh.wordCount,
          mode === 'replace' ? 'پشتیبان قبل از جایگزینی با هوش مصنوعی' : 'پشتیبان قبل از ادامهٔ جزوه با هوش مصنوعی',
          true
        );

        fresh.content = merged as never;
        /* the client serialises html on its own save; until then the preview
           must fall back to the JSON document instead of stale markup */
        fresh.html = '';
        fresh.plainText = plainTextOfDoc(merged);
        fresh.wordCount = wordCountOfDoc(merged);
        fresh.revision = (fresh.revision ?? 0) + 1;
        fresh.metadata = {
          ...(fresh.metadata ?? {}),
          aiPageCount: countPages(merged as unknown as DocNode),
          aiDraftId: draft.id,
          aiProvider: draft.provider,
        };
        await fresh.save();

        /* live collaboration room → the same SYSTEM application a restore
           uses; otherwise a connected editor would flush the old document
           back over this continuation */
        try {
          const { getRoom, applySystemRestore } = await import('../collab/rooms.js');
          const room = getRoom(String(fresh._id));
          if (room) {
            applySystemRestore(room, merged);
            const { broadcastRestored } = await import('../collab/hub.js');
            broadcastRestored(String(fresh._id), merged);
          }
        } catch {
          /* room infra not booted (tests) — the note itself is already updated */
        }

        updateDraft(draft.id, userId, { committedNoteId: String(fresh._id) });
        return String(fresh._id);
      }

      const note = await Note.create({
        userId,
        title: (data.title ?? '').trim() || draft.title || 'جزوه بدون عنوان',
        subjectId,
        content,
        schemaVersion: CURRENT_DOCUMENT_SCHEMA_VERSION,
        html: '',
        plainText: plainTextOfDoc(content),
        wordCount: wordCountOfDoc(content),
        metadata: {
          aiNoteType: draft.noteType,
          aiPurpose: draft.purpose,
          aiIntensity: draft.intensity,
          aiDraftId: draft.id,
          aiProvider: draft.provider,
          aiPageCount: countPages(content as unknown as DocNode),
          ...(data.clientToken ? { aiClientToken: data.clientToken } : {}),
        },
      });
      await maybeCreateVersion(
        String(note._id),
        userId,
        note.title,
        note.content as object,
        note.html,
        note.wordCount,
        'نسخه اولیه'
      );
      updateDraft(draft.id, userId, { committedNoteId: String(note._id) });
      return String(note._id);
    });

    const created = await Note.findById(noteId);
    if (!created) throw new ApiError(500, 'ایجاد جزوه ناموفق بود.');
    res.status(target ? 200 : 201).json({
      note: await created.populate([
        { path: 'tags' },
        { path: 'subjectId', select: 'name color parentId' },
      ]),
      draft: publicDraft(getDraft(draft.id, userId) ?? draft),
      created: !target,
    });
  })
);

const draftRefSchema = z.object({ draftId: z.string().min(8).max(80) });

router.post(
  '/discard',
  asyncHandler(async (req: AuthRequest, res) => {
    const data = draftRefSchema.parse(req.body);
    /* discarding only forgets the draft: no note was ever created, so there is
       nothing to delete (and nothing that could have been overwritten) */
    res.json({ ok: discardDraft(data.draftId, req.user!.id) });
  })
);

export default router;
