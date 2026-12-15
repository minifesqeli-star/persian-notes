import { factorStatus } from '../services/adminFactor.js';
import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/error.js';
import {
  createProposal,
  decideProposal,
  getProposal,
  listProposals,
  parseOperation,
  proposalCapabilities,
  previewProposal,
  updateProposal,
  withdrawProposal,
  type ProposalActor,
} from '../services/review/proposalService.js';
import type { ProposalStatus } from '../models/Proposal.js';
import { CONTRACT_VERSION, editModeSchema } from '../services/review/editingContract.js';

/* ═══════════════════════════════════════════════════════════════════════
   § /api/proposals — the review workflow's API.

   Every route is authenticated; every authorization decision is made in
   services/review/proposalService.ts (which reuses the note-access rule and
   the group permission layer). The route file only parses and responds.
   ═══════════════════════════════════════════════════════════════════════ */

const router = Router();
router.use(requireAuth);

const STATUSES: ProposalStatus[] = ['pending', 'approved', 'rejected', 'withdrawn', 'stale'];

const actorOf = (req: AuthRequest): ProposalActor => ({
  id: req.user!.id,
  isAdmin: req.user!.role === 'admin' && factorStatus(req, req.user!).verified,
});

/* M3 hybrid contract:
     · legacy request  — baseRevision optional (old clients keep working)
     · new request      — contractVersion:1 REQUIRES baseRevision, so a missing
                          revision can never silently mean “current”
     · editMode         — selection | block; checked against the operation in
                          the service (a quote edit cannot claim block mode) */
const createSchema = z
  .object({
    noteId: z.string().min(1, 'شناسهٔ جزوه لازم است.'),
    operation: z.unknown(),
    title: z.string().max(300).optional(),
    description: z.string().max(4000).optional(),
    baseRevision: z.number().int().min(0).optional(),
    contractVersion: z.literal(CONTRACT_VERSION).optional(),
    editMode: editModeSchema.optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.contractVersion === CONTRACT_VERSION && data.baseRevision === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['baseRevision'],
        message: 'قرارداد جدید ویرایش نیازمند baseRevision است.',
      });
    }
  });

router.post(
  '/',
  asyncHandler(async (req: AuthRequest, res) => {
    const data = createSchema.parse(req.body);
    const { proposal, created } = await createProposal(actorOf(req), {
      noteId: data.noteId,
      operation: parseOperation(data.operation),
      title: data.title,
      description: data.description,
      baseRevision: data.baseRevision,
      contractVersion: data.contractVersion,
      editMode: data.editMode,
    });
    res.status(created ? 201 : 200).json({ proposal, created });
  })
);

const listQuerySchema = z.object({
  noteId: z.string().optional(),
  groupId: z.string().optional(),
  status: z.enum(STATUSES as [ProposalStatus, ...ProposalStatus[]]).optional(),
  mine: z.enum(['1', 'true', '0', 'false']).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

router.get(
  '/',
  asyncHandler(async (req: AuthRequest, res) => {
    const q = listQuerySchema.parse(req.query);
    const proposals = await listProposals(actorOf(req), {
      noteId: q.noteId,
      groupId: q.groupId,
      status: q.status,
      mine: q.mine === '1' || q.mine === 'true',
      limit: q.limit,
    });
    /* a note-scoped read also answers «what may I do here?» so the client
       never re-derives permissions from roles it only half knows */
    const capabilities = q.noteId ? await proposalCapabilities(actorOf(req), q.noteId) : null;
    res.json({ proposals, capabilities });
  })
);

router.get(
  '/:id',
  asyncHandler(async (req: AuthRequest, res) => {
    res.json({ proposal: await getProposal(actorOf(req), req.params.id) });
  })
);

const updateSchema = z
  .object({
    operation: z.unknown().optional(),
    title: z.string().max(300).optional(),
    description: z.string().max(4000).optional(),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, { message: 'داده‌ای برای بروزرسانی ارسال نشده است.' });

router.patch(
  '/:id',
  asyncHandler(async (req: AuthRequest, res) => {
    const data = updateSchema.parse(req.body);
    const proposal = await updateProposal(actorOf(req), req.params.id, {
      operation: data.operation === undefined ? undefined : parseOperation(data.operation),
      title: data.title,
      description: data.description,
    });
    res.json({ proposal });
  })
);

router.post(
  '/:id/withdraw',
  asyncHandler(async (req: AuthRequest, res) => {
    res.json({ proposal: await withdrawProposal(actorOf(req), req.params.id) });
  })
);

/* read-only before/after snapshot for the review panel */
router.get(
  '/:id/preview',
  asyncHandler(async (req: AuthRequest, res) => {
    res.json({ preview: await previewProposal(actorOf(req), req.params.id) });
  })
);

const decideSchema = z
  .object({ reason: z.string().max(2000).optional() })
  .strict()
  .optional();

router.post(
  '/:id/approve',
  asyncHandler(async (req: AuthRequest, res) => {
    const body = decideSchema.parse(req.body ?? {});
    const result = await decideProposal(actorOf(req), req.params.id, 'approve', body?.reason ?? '');
    res.json(result);
  })
);

router.post(
  '/:id/reject',
  asyncHandler(async (req: AuthRequest, res) => {
    const body = decideSchema.parse(req.body ?? {});
    const result = await decideProposal(actorOf(req), req.params.id, 'reject', body?.reason ?? '');
    res.json(result);
  })
);

export default router;
