/* ═══════════════════════════════════════════════════════════════════════
   Submission service — the store behind the two restricted desks.

   Authorization stays in routes (permissions.ts). This file only:
     · validates the payload bounds (also enforced by the Zod route schema),
     · writes the row,
     · returns PUBLIC shapes (author name/avatar, note title) — never
       populated internals or other accounts' ids beyond the author.
   ═══════════════════════════════════════════════════════════════════════ */

import mongoose from 'mongoose';
import { ApiError } from '../../middleware/error.js';
import { GroupSubmission, type SubmissionStatus } from '../../models/GroupSubmission.js';

export interface PublicSubmission {
  id: string;
  kind: 'text' | 'suggestion';
  status: SubmissionStatus;
  title: string;
  body: string;
  quote: string;
  proposal: string;
  rationale: string;
  noteId: string | null;
  noteTitle: string | null;
  author: { id: string; name: string; avatar: string | null };
  reviewNote: string;
  reviewedAt: string | null;
  createdAt: string;
  mine: boolean;
}

type Row = {
  _id: mongoose.Types.ObjectId;
  authorId: { _id?: mongoose.Types.ObjectId; name?: string; avatar?: string | null } | mongoose.Types.ObjectId;
  noteId?: { _id?: mongoose.Types.ObjectId; title?: string } | mongoose.Types.ObjectId | null;
  kind: 'text' | 'suggestion';
  status: SubmissionStatus;
  title?: string;
  body?: string;
  quote?: string;
  proposal?: string;
  rationale?: string;
  reviewNote?: string;
  reviewedAt?: Date | null;
  createdAt: Date;
};

function toPublic(row: Row, viewerId: string): PublicSubmission {
  const author = row.authorId as { _id?: mongoose.Types.ObjectId; name?: string; avatar?: string | null };
  const note = row.noteId as { _id?: mongoose.Types.ObjectId; title?: string } | null | undefined;
  const authorId = String(author?._id ?? row.authorId);
  return {
    id: String(row._id),
    kind: row.kind,
    status: row.status,
    title: row.title ?? '',
    body: row.body ?? '',
    quote: row.quote ?? '',
    proposal: row.proposal ?? '',
    rationale: row.rationale ?? '',
    noteId: note && note._id ? String(note._id) : row.noteId ? String(row.noteId) : null,
    noteTitle: note?.title ?? null,
    author: { id: authorId, name: author?.name ?? 'کاربر حذف‌شده', avatar: author?.avatar ?? null },
    reviewNote: row.reviewNote ?? '',
    reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    mine: authorId === viewerId,
  };
}

function clean(value: string | undefined, max: number): string {
  return (value ?? '').replace(/\r\n/g, '\n').trim().slice(0, max);
}

export async function createTextEntry(
  groupId: string,
  userId: string,
  input: { title?: string; body: string; noteId?: string | null }
): Promise<PublicSubmission> {
  const body = clean(input.body, 8000);
  if (!body) throw new ApiError(400, 'متنی برای ارسال نوشته نشده است.');
  const row = await GroupSubmission.create({
    groupId,
    authorId: userId,
    noteId: input.noteId ?? null,
    kind: 'text',
    title: clean(input.title, 120),
    body,
  });
  const populated = await GroupSubmission.findById(row._id)
    .populate('authorId', 'name avatar')
    .populate('noteId', 'title')
    .lean<Row>();
  return toPublic(populated as Row, userId);
}

export async function createSuggestion(
  groupId: string,
  userId: string,
  input: { noteId: string; quote: string; proposal?: string; rationale?: string }
): Promise<PublicSubmission> {
  const quote = clean(input.quote, 500);
  if (!quote) throw new ApiError(400, 'بخشی که باید اصلاح شود را بنویسید.');
  const proposal = clean(input.proposal, 4000);
  const rationale = clean(input.rationale, 1000);
  if (!proposal && !rationale) {
    throw new ApiError(400, 'پیشنهاد جایگزین یا توضیح اصلاح را بنویسید.');
  }
  const row = await GroupSubmission.create({
    groupId,
    authorId: userId,
    noteId: input.noteId,
    kind: 'suggestion',
    quote,
    proposal,
    rationale,
  });
  const populated = await GroupSubmission.findById(row._id)
    .populate('authorId', 'name avatar')
    .populate('noteId', 'title')
    .lean<Row>();
  return toPublic(populated as Row, userId);
}

/** canSeeAll = the caller holds group.manageSubmissions (route decides). */
export async function listSubmissions(
  groupId: string,
  opts: { viewerId: string; canSeeAll: boolean; noteId?: string | null; kind?: 'text' | 'suggestion' | null }
): Promise<PublicSubmission[]> {
  const filter: Record<string, unknown> = { groupId };
  if (!opts.canSeeAll) filter.authorId = opts.viewerId;
  if (opts.noteId) filter.noteId = opts.noteId;
  if (opts.kind) filter.kind = opts.kind;

  const rows = await GroupSubmission.find(filter)
    .sort({ createdAt: -1 })
    .limit(200)
    .populate('authorId', 'name avatar')
    .populate('noteId', 'title')
    .lean<Row[]>();
  return rows.map((row) => toPublic(row, opts.viewerId));
}

export async function reviewSubmission(
  groupId: string,
  submissionId: string,
  actorId: string,
  input: { status: Exclude<SubmissionStatus, 'pending'>; reviewNote?: string }
): Promise<PublicSubmission> {
  const row = await GroupSubmission.findOne({ _id: submissionId, groupId });
  if (!row) throw new ApiError(404, 'این مورد پیدا نشد.');
  if (row.status !== 'pending') throw new ApiError(409, 'این مورد قبلاً بررسی شده است.');

  row.status = input.status;
  row.reviewNote = clean(input.reviewNote, 1000);
  row.reviewedBy = new mongoose.Types.ObjectId(actorId);
  row.reviewedAt = new Date();
  await row.save();

  const populated = await GroupSubmission.findById(row._id)
    .populate('authorId', 'name avatar')
    .populate('noteId', 'title')
    .lean<Row>();
  return toPublic(populated as Row, actorId);
}
