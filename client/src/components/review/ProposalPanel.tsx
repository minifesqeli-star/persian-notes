import { Dropdown } from '@/components/Dropdown';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckIcon, CloseIcon, GitPullRequestIcon, RefreshIcon } from '@/components/icons';
import { ApiRequestError } from '@/api/client';
import { proposalsApi } from '@/api/endpoints';
import { Badge, Button, SidePanel } from '@/components/ui';
import { useApp } from '@/store/AppProvider';
import {
  PROPOSAL_KIND_LABELS,
  PROPOSAL_STATUS_LABELS,
  type Proposal,
  type ProposalCapabilities,
  type ProposalPreview,
  type ProposalStatus,
} from '@/types';
import { formatDate } from '@/utils/fa';
import {
  buildOperation,
  needsAnchorText,
  needsReplacement,
  PROPOSAL_MODE_LABELS,
  textBlocks,
  type DocBlock,
  type ProposalMode,
} from './proposalBlocks';

/* ═══════════════════════════════════════════════════════════════════════
   «پیشنهادهای ویرایش» — the review drawer.

   Contributor: pick a text block, choose a supported change, write the
   replacement and submit. Nothing here edits the note.
   Reviewer: see the queue, compare before/after (server-rendered from the
   real document), then approve or reject with a reason.

   Permission is NOT inferred from roles in the browser: the server sends
   `capabilities` with the list and this panel only renders what it allows.
   ═══════════════════════════════════════════════════════════════════════ */

interface Props {
  open: boolean;
  onClose: () => void;
  noteId: string;
  /** lazily builds the current merged document (only when the form opens) */
  getDoc: () => Record<string, unknown>;
}

const STATUS_STYLES: Record<ProposalStatus, string> = {
  pending: 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300',
  approved: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300',
  rejected: 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300',
  withdrawn: 'bg-surface-3 text-ink-500',
  stale: 'bg-orange-50 text-orange-700 dark:bg-orange-950/40 dark:text-orange-300',
};

function errText(err: unknown, fallback: string): string {
  if (err instanceof ApiRequestError) return err.message;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export function ProposalPanel({ open, onClose, noteId, getDoc }: Props) {
  const { toast } = useApp();
  const [rows, setRows] = useState<Proposal[]>([]);
  const [caps, setCaps] = useState<ProposalCapabilities | null>(null);
  const [status, setStatus] = useState<'pending' | 'all'>('pending');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [previews, setPreviews] = useState<Record<string, ProposalPreview>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [appliedRevision, setAppliedRevision] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await proposalsApi.list({
        noteId,
        status: status === 'pending' ? 'pending' : undefined,
      });
      setRows(res.proposals);
      setCaps(res.capabilities);
    } catch (err) {
      setError(errText(err, 'دریافت پیشنهادها ممکن نشد.'));
    } finally {
      setLoading(false);
    }
  }, [noteId, status]);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  const pendingCount = useMemo(() => rows.filter((r) => r.status === 'pending').length, [rows]);

  const preview = async (id: string) => {
    if (previews[id]) {
      setPreviews((p) => {
        const next = { ...p };
        delete next[id];
        return next;
      });
      return;
    }
    try {
      const res = await proposalsApi.preview(id);
      setPreviews((p) => ({ ...p, [id]: res.preview }));
    } catch (err) {
      setError(errText(err, 'پیش‌نمایش این پیشنهاد ممکن نشد.'));
    }
  };

  const decide = async (id: string, decision: 'approve' | 'reject', reason = '') => {
    setBusyId(id);
    setError('');
    try {
      const res = decision === 'approve' ? await proposalsApi.approve(id, reason) : await proposalsApi.reject(id, reason);
      if (res.noteRevision !== null) setAppliedRevision(res.noteRevision);
      toast(decision === 'approve' ? 'پیشنهاد تأیید و روی جزوه اعمال شد.' : 'پیشنهاد رد شد؛ جزوه تغییری نکرد.', 'success');
      setRejectingId(null);
      setRejectReason('');
      await load();
    } catch (err) {
      setError(errText(err, 'تعیین تکلیف پیشنهاد ممکن نشد.'));
      await load();
    } finally {
      setBusyId(null);
    }
  };

  const withdraw = async (id: string) => {
    setBusyId(id);
    setError('');
    try {
      await proposalsApi.withdraw(id);
      toast('پیشنهاد پس گرفته شد.', 'success');
      await load();
    } catch (err) {
      setError(errText(err, 'پس‌گرفتن پیشنهاد ممکن نشد.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <SidePanel open={open} onClose={onClose} title={`پیشنهادهای ویرایش${pendingCount ? ` (${pendingCount} در انتظار)` : ''}`}>
      <div className="flex flex-wrap items-center gap-2 pb-3">
        <Dropdown
          value={status}
          onChange={(e) => setStatus(e.target.value as 'pending' | 'all')}
          className="h-8 rounded-lg bg-surface-2 px-2 text-[0.71875rem] font-medium text-ink-700 outline-none dark:bg-surface-3 dark:text-ink-200"
          aria-label="فیلتر وضعیت"
        >
          <option value="pending">فقط در انتظار بررسی</option>
          <option value="all">همهٔ پیشنهادها</option>
        </Dropdown>
        <Button size="sm" variant="secondary" onClick={() => void load()} disabled={loading}>
          <RefreshIcon className="h-4 w-4" /> تازه‌سازی
        </Button>
        <span className="grow" />
        {caps?.canPropose && (
          <Button size="sm" onClick={() => setFormOpen((v) => !v)}>
            <GitPullRequestIcon className="h-4 w-4" /> پیشنهاد تازه
          </Button>
        )}
      </div>

      {appliedRevision !== null && (
        <div className="mb-3 flex items-center justify-between gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-[0.71875rem] text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
          <span>پیشنهاد تأیید شد و نسخهٔ {appliedRevision} جزوه در سرور ذخیره شد.</span>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="shrink-0 rounded-md bg-white px-2 py-1 text-[0.6875rem] font-semibold text-emerald-800 pn-shadow-border"
          >
            بارگذاری نسخهٔ جدید
          </button>
        </div>
      )}

      {error && (
        <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-[0.71875rem] text-red-700 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </p>
      )}

      {formOpen && caps?.canPropose && (
        <ProposalForm
          noteId={noteId}
          baseRevision={caps.noteRevision}
          getDoc={getDoc}
          onCancel={() => setFormOpen(false)}
          onCreated={async () => {
            setFormOpen(false);
            await load();
          }}
        />
      )}

      {loading && !rows.length && <p className="py-6 text-center text-[0.75rem] text-ink-400">در حال بارگذاری…</p>}
      {!loading && !rows.length && (
        <p className="py-8 text-center text-[0.75rem] leading-6 text-ink-400">
          {status === 'pending' ? 'پیشنهاد در انتظاری وجود ندارد.' : 'هنوز پیشنهادی برای این جزوه ثبت نشده است.'}
        </p>
      )}

      <ul className="space-y-2.5">
        {rows.map((p) => {
          const pv = previews[p.id];
          return (
            <li key={p.id} className="rounded-xl border border-ink-100 bg-surface-1/60 p-3 dark:border-ink-800">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone="neutral">{PROPOSAL_KIND_LABELS[p.kind]}</Badge>
                <span className={`rounded-md px-1.5 py-0.5 text-[0.625rem] font-semibold ${STATUS_STYLES[p.status]}`}>
                  {PROPOSAL_STATUS_LABELS[p.status]}
                </span>
                <span className="text-[0.6875rem] text-ink-400">{p.operationLabel}</span>
                <span className="grow" />
                <span className="text-[0.625rem] text-ink-400">
                  {p.author?.name ?? 'کاربر'} · {formatDate(p.createdAt)}
                </span>
              </div>

              {p.title && <p className="mt-2 text-[0.78125rem] font-semibold text-ink-800 dark:text-ink-100">{p.title}</p>}
              {p.description && <p className="mt-1 text-[0.71875rem] leading-6 text-ink-600 dark:text-ink-300">{p.description}</p>}

              {p.targetText && (
                <p className="mt-2 rounded-lg bg-surface-2 px-2 py-1.5 text-[0.71875rem] leading-6 text-ink-600 dark:bg-surface-3 dark:text-ink-300">
                  «{p.targetText.length > 160 ? `${p.targetText.slice(0, 160)}…` : p.targetText}»
                </p>
              )}

              {pv && (
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  <div className="rounded-lg bg-surface-2 p-2 dark:bg-surface-3">
                    <p className="mb-1 text-[0.625rem] font-semibold text-ink-400">متن فعلی</p>
                    <p className="whitespace-pre-wrap text-[0.71875rem] leading-6 text-ink-700 dark:text-ink-200">
                      {pv.beforeText || '—'}
                    </p>
                  </div>
                  <div className="rounded-lg bg-emerald-50/70 p-2 dark:bg-emerald-950/30">
                    <p className="mb-1 text-[0.625rem] font-semibold text-emerald-700 dark:text-emerald-300">پس از تأیید</p>
                    <p className="whitespace-pre-wrap text-[0.71875rem] leading-6 text-ink-700 dark:text-ink-200">
                      {pv.applicable ? pv.afterText || '—' : 'این پیشنهاد دیگر روی متن فعلی قابل اعمال نیست.'}
                    </p>
                  </div>
                </div>
              )}

              {(p.status === 'rejected' || p.status === 'approved') && p.decisionReason && (
                <p className="mt-2 text-[0.6875rem] text-ink-500">یادداشت بازبین: {p.decisionReason}</p>
              )}

              {rejectingId === p.id && (
                <div className="mt-2 space-y-1.5">
                  <textarea
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    rows={2}
                    placeholder="دلیل رد (اختیاری، برای نویسنده ثبت می‌شود)"
                    className="w-full resize-y rounded-lg bg-surface-2 p-2 text-[0.71875rem] text-ink-800 outline-none dark:bg-surface-3 dark:text-ink-100"
                  />
                  <div className="flex gap-1.5">
                    <Button size="sm" variant="danger" disabled={busyId === p.id} onClick={() => void decide(p.id, 'reject', rejectReason)}>
                      ثبت رد
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => { setRejectingId(null); setRejectReason(''); }}>
                      انصراف
                    </Button>
                  </div>
                </div>
              )}

              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <Button size="sm" variant="ghost" onClick={() => void preview(p.id)}>
                  {pv ? 'بستن مقایسه' : 'مقایسهٔ متن'}
                </Button>
                {p.status === 'pending' && caps?.canReview && rejectingId !== p.id && (
                  <>
                    <Button size="sm" disabled={busyId === p.id} onClick={() => void decide(p.id, 'approve')}>
                      <CheckIcon className="h-4 w-4" /> تأیید و اعمال
                    </Button>
                    <Button size="sm" variant="danger" disabled={busyId === p.id} onClick={() => { setRejectingId(p.id); setRejectReason(''); }}>
                      <CloseIcon className="h-4 w-4" /> رد
                    </Button>
                  </>
                )}
                {p.status === 'pending' && p.isMine && (
                  <Button size="sm" variant="ghost" disabled={busyId === p.id} onClick={() => void withdraw(p.id)}>
                    پس‌گرفتن پیشنهاد
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {caps && !caps.canPropose && (
        <p className="mt-3 text-[0.6875rem] leading-6 text-ink-400">
          {caps.canReview
            ? 'شما نقش بازبین دارید: می‌توانید پیشنهادها را تأیید یا رد کنید؛ ویرایش مستقیم متن جزوه در اختیار شما نیست.'
            : 'برای این جزوه امکان ثبت پیشنهاد برای شما فعال نیست.'}
        </p>
      )}
    </SidePanel>
  );
}

/* ── submission form ─────────────────────────────────────────────────── */

function ProposalForm({
  noteId,
  baseRevision,
  getDoc,
  onCancel,
  onCreated,
}: {
  noteId: string;
  baseRevision: number;
  getDoc: () => Record<string, unknown>;
  onCancel: () => void;
  onCreated: () => Promise<void> | void;
}) {
  const { toast } = useApp();
  const blocks = useMemo<DocBlock[]>(() => {
    try {
      return textBlocks(getDoc());
    } catch {
      return [];
    }
  }, [getDoc]);

  const [blockKey, setBlockKey] = useState(() => blocks[0]?.path.join('.') ?? '');
  const block = blocks.find((b) => b.path.join('.') === blockKey) ?? blocks[0];
  const [mode, setMode] = useState<ProposalMode>('replace');
  const [quote, setQuote] = useState(block?.text ?? '');
  const [replacement, setReplacement] = useState(block?.text ?? '');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const pickBlock = (key: string) => {
    const next = blocks.find((b) => b.path.join('.') === key);
    setBlockKey(key);
    setQuote(next?.text ?? '');
    setReplacement(next?.text ?? '');
  };

  const submit = async () => {
    setError('');
    if (!block) {
      setError('بلوک متنی برای انتخاب وجود ندارد.');
      return;
    }
    if (needsAnchorText(mode) && !block.text.includes(quote)) {
      setError('عبارت هدف باید دقیقاً بخشی از متن همین بلوک باشد.');
      return;
    }
    const built = buildOperation(mode, block.path, quote, replacement);
    if ('error' in built) {
      setError(built.error);
      return;
    }
    setSaving(true);
    try {
      await proposalsApi.create({
        noteId,
        operation: built.operation,
        title: title.trim() || `${PROPOSAL_MODE_LABELS[mode]} در بلوک ${block.path.join('.')}`,
        description: description.trim(),
        baseRevision,
        contractVersion: 1,
        editMode: 'selection',
      });
      toast('پیشنهاد ثبت شد؛ متن جزوه تغییر نکرد و برای بررسی در صف قرار گرفت.', 'success');
      await onCreated();
    } catch (err) {
      setError(errText(err, 'ثبت پیشنهاد ممکن نشد.'));
    } finally {
      setSaving(false);
    }
  };

  if (!blocks.length) {
    return (
      <div className="mb-3 rounded-xl border border-ink-100 p-3 text-[0.71875rem] text-ink-500 dark:border-ink-800">
        هنوز متن قابل پیشنهادی در این جزوه پیدا نشد؛ ابتدا چند خط متن بنویسید.
        <div className="mt-2">
          <Button size="sm" variant="ghost" onClick={onCancel}>بستن</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="mb-3 space-y-2.5 rounded-xl border border-ink-100 bg-white p-3 dark:border-ink-800 dark:bg-surface-2">
      <p className="text-[0.71875rem] font-semibold text-ink-800 dark:text-ink-100">پیشنهاد تازه (جزوه تا تأیید بازبین تغییر نمی‌کند)</p>

      <label className="block text-[0.6875rem] text-ink-500">
        بلوک متن
        <Dropdown
          value={blockKey}
          onChange={(e) => pickBlock(e.target.value)}
          className="mt-1 h-8 w-full rounded-lg bg-surface-2 px-2 text-[0.71875rem] text-ink-800 outline-none dark:bg-surface-3 dark:text-ink-100"
        >
          {blocks.map((b) => (
            <option key={b.path.join('.')} value={b.path.join('.')}>
              {`${b.path.join('.')} — ${b.text.slice(0, 60)}`}
            </option>
          ))}
        </Dropdown>
      </label>

      <label className="block text-[0.6875rem] text-ink-500">
        نوع تغییر
        <Dropdown
          value={mode}
          onChange={(e) => setMode(e.target.value as ProposalMode)}
          className="mt-1 h-8 w-full rounded-lg bg-surface-2 px-2 text-[0.71875rem] text-ink-800 outline-none dark:bg-surface-3 dark:text-ink-100"
        >
          {(Object.keys(PROPOSAL_MODE_LABELS) as ProposalMode[]).map((m) => (
            <option key={m} value={m}>{PROPOSAL_MODE_LABELS[m]}</option>
          ))}
        </Dropdown>
      </label>

      {needsAnchorText(mode) && (
        <label className="block text-[0.6875rem] text-ink-500">
          عبارت دقیق در متن
          <textarea
            value={quote}
            onChange={(e) => setQuote(e.target.value)}
            rows={2}
            className="mt-1 w-full resize-y rounded-lg bg-surface-2 p-2 text-[0.71875rem] text-ink-800 outline-none dark:bg-surface-3 dark:text-ink-100"
          />
        </label>
      )}

      {needsReplacement(mode) && (
        <label className="block text-[0.6875rem] text-ink-500">
          متن پیشنهادی
          <textarea
            value={replacement}
            onChange={(e) => setReplacement(e.target.value)}
            rows={3}
            className="mt-1 w-full resize-y rounded-lg bg-surface-2 p-2 text-[0.71875rem] text-ink-800 outline-none dark:bg-surface-3 dark:text-ink-100"
          />
        </label>
      )}

      <label className="block text-[0.6875rem] text-ink-500">
        عنوان (اختیاری)
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="mt-1 h-8 w-full rounded-lg bg-surface-2 px-2 text-[0.71875rem] text-ink-800 outline-none dark:bg-surface-3 dark:text-ink-100"
        />
      </label>

      <label className="block text-[0.6875rem] text-ink-500">
        توضیح برای بازبین (اختیاری)
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={2}
          className="mt-1 w-full resize-y rounded-lg bg-surface-2 p-2 text-[0.71875rem] text-ink-800 outline-none dark:bg-surface-3 dark:text-ink-100"
        />
      </label>

      {error && <p className="text-[0.6875rem] leading-5 text-red-600 dark:text-red-400">{error}</p>}

      <div className="flex items-center gap-1.5">
        <Button size="sm" disabled={saving} onClick={() => void submit()}>
          {saving ? 'در حال ثبت…' : 'ثبت پیشنهاد'}
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>انصراف</Button>
      </div>
    </div>
  );
}
