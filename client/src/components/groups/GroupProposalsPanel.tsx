import { Dropdown } from '@/components/Dropdown';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckIcon, CloseIcon, RefreshIcon, SendSquareIcon, UndoLeftIcon } from '@/components/icons';

import { groupsApi, proposalsApi } from '@/api/endpoints';
import { useApp } from '@/store/AppProvider';
import { Badge, Button, Skeleton } from '@/components/ui';
import { BotAvatar } from '@/components/BotAvatar';
import { faDigits, relativeTime } from '@/utils/fa';
import {
  PROPOSAL_STATUS_LABELS,
  type Group,
  type Note,
  type Proposal,
  type ProposalPreview,
  type ProposalStatus,
} from '@/types';
import {
  buildOperation,
  needsAnchorText,
  needsReplacement,
  PROPOSAL_MODE_LABELS,
  textBlocks,
  type DocBlock,
  type ProposalMode,
} from '@/components/review/proposalBlocks';

const STATUS_TONE: Record<ProposalStatus, 'neutral' | 'ship' | 'develop' | 'preview'> = {
  pending: 'develop',
  approved: 'ship',
  rejected: 'neutral',
  withdrawn: 'neutral',
  stale: 'preview',
};

const STATUS_FILTERS: Array<{ value: ProposalStatus | ''; label: string }> = [
  { value: '', label: 'همه' },
  { value: 'pending', label: 'در انتظار' },
  { value: 'approved', label: 'تأییدشده' },
  { value: 'rejected', label: 'ردشده' },
  { value: 'stale', label: 'کهنه' },
  { value: 'withdrawn', label: 'پس‌گرفته' },
];

const inputClass =
  'w-full min-h-9 rounded-lg border border-line bg-surface-1/80 px-3 text-[0.78rem] text-ink-900 outline-none focus:ring-2 focus:ring-accent-600/30 dark:bg-surface-2/60 dark:text-ink-100';
const labelClass = 'grid gap-1 text-[0.7rem] font-bold text-ink-500 dark:text-ink-400';

export function GroupProposalsPanel({ group, canCreate }: { group: Group; canCreate: boolean }) {
  const { toast } = useApp();
  const [notes, setNotes] = useState<Note[] | null>(null);
  const [noteId, setNoteId] = useState('');
  const [proposals, setProposals] = useState<Proposal[] | null>(null);
  const [previews, setPreviews] = useState<Record<string, ProposalPreview>>({});
  const [statusFilter, setStatusFilter] = useState<ProposalStatus | ''>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  /* composer */
  const [composerOpen, setComposerOpen] = useState(false);
  const [blockKey, setBlockKey] = useState('');
  const [mode, setMode] = useState<ProposalMode>('replace');
  const [quote, setQuote] = useState('');
  const [replacement, setReplacement] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const canReview = group.myRole === 'owner' || group.myRole === 'admin' || group.myRole === 'reviewer';

  const loadNotes = useCallback(async () => {
    try {
      const { notes: rows } = await groupsApi.groupNotes(group.id);
      setNotes(rows);
      setNoteId((prev) => (prev && rows.some((n) => n._id === prev) ? prev : rows[0]?._id ?? ''));
    } catch {
      setNotes([]);
    }
  }, [group.id]);

  const loadProposals = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await proposalsApi.list({
        groupId: group.id,
        status: statusFilter || undefined,
      });
      setProposals(res.proposals);
    } catch (e) {
      setError((e as Error).message || 'دریافت پیشنهادها ممکن نشد.');
    } finally {
      setLoading(false);
    }
  }, [group.id, statusFilter]);

  useEffect(() => {
    void loadNotes();
  }, [loadNotes]);

  useEffect(() => {
    void loadProposals();
  }, [loadProposals]);

  const selectedNote = useMemo(
    () => (notes ?? []).find((n) => n._id === noteId) ?? null,
    [notes, noteId]
  );

  const blocks: DocBlock[] = useMemo(
    () => (selectedNote ? textBlocks(selectedNote.content) : []),
    [selectedNote]
  );

  useEffect(() => {
    if (!blocks.length) {
      setBlockKey('');
      setQuote('');
      return;
    }
    const first = blocks[0];
    setBlockKey(first.path.join('.'));
    setQuote(first.text);
  }, [noteId, blocks]);

  const pickBlock = (key: string) => {
    setBlockKey(key);
    const b = blocks.find((item) => item.path.join('.') === key);
    if (b) {
      setQuote(b.text);
      setReplacement(b.text);
    }
  };

  const loadPreview = async (id: string) => {
    try {
      const res = await proposalsApi.preview(id);
      setPreviews((prev) => ({ ...prev, [id]: res.preview }));
    } catch (e) {
      toast((e as Error).message || 'پیش‌نمایش در دسترس نیست.', 'error');
    }
  };

  const submitProposal = async () => {
    if (!selectedNote) return;
    const b = blocks.find((item) => item.path.join('.') === blockKey) ?? blocks[0];
    if (!b) {
      toast('بلوک متنی قابل انتخاب در این جزوه وجود ندارد.', 'warning');
      return;
    }
    const built = buildOperation(mode, b.path, quote, replacement);
    if ('error' in built) {
      toast(built.error, 'warning');
      return;
    }
    setSaving(true);
    try {
      await proposalsApi.create({
        noteId: selectedNote._id,
        operation: built.operation,
        title: title.trim() || undefined,
        description: description.trim() || undefined,
        baseRevision: selectedNote.revision,
        contractVersion: 1,
        editMode: built.operation.kind === 'node.setAttrs' ? 'block' : 'selection',
      });
      toast('پیشنهاد ویرایش ثبت شد.', 'success');
      setComposerOpen(false);
      setTitle('');
      setDescription('');
      await loadProposals();
    } catch (e) {
      toast((e as Error).message || 'ثبت پیشنهاد ناموفق بود.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const decide = async (id: string, action: 'approve' | 'reject', reason = '') => {
    setBusyId(id);
    try {
      if (action === 'approve') {
        await proposalsApi.approve(id, reason);
        toast('پیشنهاد روی جزوه اعمال شد.', 'success');
      } else {
        await proposalsApi.reject(id, reason);
        toast('پیشنهاد رد شد.', 'info');
      }
      setRejectingId(null);
      setRejectReason('');
      await loadProposals();
    } catch (e) {
      toast((e as Error).message || 'ثبت تصمیم ناموفق بود.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const withdraw = async (id: string) => {
    setBusyId(id);
    try {
      await proposalsApi.withdraw(id);
      toast('پیشنهاد پس گرفته شد.', 'info');
      await loadProposals();
    } catch (e) {
      toast((e as Error).message || 'پس‌گرفتن پیشنهاد ناموفق بود.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.value || 'all'}
              type="button"
              onClick={() => setStatusFilter(f.value)}
              className={`rounded-full px-3 py-1 text-[0.72rem] font-bold transition ${
                statusFilter === f.value
                  ? 'bg-accent-600/15 text-accent-700 dark:text-accent-300'
                  : 'bg-surface-2/70 text-ink-500 hover:text-ink-800 dark:bg-surface-3/60 dark:text-ink-400'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="ms-auto flex items-center gap-2">
          <Button size="sm" variant="secondary" onClick={() => void loadProposals()} disabled={loading}>
            <RefreshIcon className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            تازه‌سازی
          </Button>
          {canCreate && (
            <Button size="sm" onClick={() => setComposerOpen((v) => !v)} disabled={!notes?.length}>
              <SendSquareIcon className="h-4 w-4" />
              {composerOpen ? 'بستن فرم' : 'پیشنهاد جدید'}
            </Button>
          )}
        </div>
      </div>

      {composerOpen && (
        <div className="pn-glass-panel space-y-3 rounded-2xl p-4 shadow-card">
          <h3 className="text-[0.82rem] font-black text-ink-900 dark:text-ink-100">ثبت پیشنهاد اصلاح</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={labelClass}>
              جزوهٔ هدف
              <Dropdown value={noteId} onChange={(e) => setNoteId(e.target.value)} className={inputClass}>
                {(notes ?? []).map((n) => (
                  <option key={n._id} value={n._id}>{n.title}</option>
                ))}
              </Dropdown>
            </label>
            <label className={labelClass}>
              نوع تغییر
              <Dropdown value={mode} onChange={(e) => setMode(e.target.value as ProposalMode)} className={inputClass}>
                {(Object.keys(PROPOSAL_MODE_LABELS) as ProposalMode[]).map((m) => (
                  <option key={m} value={m}>{PROPOSAL_MODE_LABELS[m]}</option>
                ))}
              </Dropdown>
            </label>
          </div>

          <label className={labelClass}>
            بخش هدف در جزوه
            <Dropdown value={blockKey} onChange={(e) => pickBlock(e.target.value)} className={inputClass}>
              {blocks.map((b) => (
                <option key={b.path.join('.')} value={b.path.join('.')}>
                  {b.text.slice(0, 75)}
                </option>
              ))}
            </Dropdown>
          </label>

          {needsAnchorText(mode) && (
            <label className={labelClass}>
              عبارت دقیق در متن
              <textarea rows={2} value={quote} onChange={(e) => setQuote(e.target.value)} className={`${inputClass} py-2`} dir="auto" />
            </label>
          )}

          {needsReplacement(mode) && (
            <label className={labelClass}>
              متن پیشنهادی
              <textarea rows={3} value={replacement} onChange={(e) => setReplacement(e.target.value)} className={`${inputClass} py-2`} dir="auto" />
            </label>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <label className={labelClass}>
              عنوان (اختیاری)
              <input value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} dir="auto" />
            </label>
            <label className={labelClass}>
              توضیح (اختیاری)
              <input value={description} onChange={(e) => setDescription(e.target.value)} className={inputClass} dir="auto" />
            </label>
          </div>

          <div className="flex gap-2">
            <Button size="sm" disabled={saving} onClick={() => void submitProposal()}>
              {saving ? 'در حال ثبت…' : 'ثبت پیشنهاد'}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setComposerOpen(false)}>انصراف</Button>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-rose-500/10 p-3 text-[0.78rem] text-rose-700 dark:text-rose-300">{error}</div>
      )}

      {loading && !proposals ? (
        <div className="space-y-2">
          <Skeleton className="h-24 rounded-2xl" />
          <Skeleton className="h-24 rounded-2xl" />
        </div>
      ) : !proposals?.length ? (
        <div className="pn-glass-panel rounded-2xl p-6 text-center text-[0.8rem] text-ink-500 dark:text-ink-400">
          پیشنهادی در این وضعیت یافت نشد.
        </div>
      ) : (
        <ul className="space-y-3">
          {proposals.map((p) => {
            const preview = previews[p.id];
            const busy = busyId === p.id;
            const authorName = p.author?.name || 'کاربر';
            return (
              <li key={p.id} className="pn-glass-panel rounded-2xl p-4 shadow-card">
                <div className="flex flex-wrap items-center gap-2">
                  {p.author?.avatar ? (
                    <img src={p.author.avatar} alt="" className="h-6 w-6 rounded-full object-cover" />
                  ) : (
                    <BotAvatar name={authorName} className="h-6 w-6 text-[0.6rem]" />
                  )}
                  <span className="text-[0.8rem] font-bold text-ink-900 dark:text-ink-100">{authorName}</span>
                  <Badge tone={STATUS_TONE[p.status]}>{PROPOSAL_STATUS_LABELS[p.status]}</Badge>
                  <span className="text-[0.72rem] text-ink-500">{p.operationLabel}</span>
                  <Link
                    to={`/editor/${p.noteId}`}
                    className="text-[0.72rem] font-semibold text-accent-600 hover:underline dark:text-accent-400"
                  >
                    {p.noteTitle || 'باز کردن جزوه'}
                  </Link>
                  <span className="ms-auto text-[0.68rem] text-ink-400">{relativeTime(p.createdAt)}</span>
                </div>

                {p.title && <p className="mt-1.5 text-[0.8rem] font-bold text-ink-800 dark:text-ink-100">{p.title}</p>}
                {p.description && <p className="mt-1 text-[0.74rem] text-ink-600 dark:text-ink-300">{p.description}</p>}
                {p.targetText && (
                  <p className="mt-1.5 rounded-lg bg-surface-2/70 px-2.5 py-1.5 text-[0.72rem] text-ink-600 dark:bg-surface-3/50 dark:text-ink-300">
                    متن مرجع: {p.targetText}
                  </p>
                )}

                {preview && (
                  <div className="mt-2 grid gap-1 text-[0.74rem]">
                    {preview.stale ? (
                      <p className="rounded-lg bg-amber-500/10 px-2.5 py-1.5 text-amber-800 dark:text-amber-200">
                        {preview.reason || 'متن هدف تغییر کرده و این پیشنهاد دیگر قابل اعمال نیست.'}
                      </p>
                    ) : (
                      <>
                        <p className="rounded-lg bg-rose-500/10 px-2.5 py-1.5 text-ink-700 dark:text-ink-200">{preview.beforeText || '(خالی)'}</p>
                        <p className="rounded-lg bg-emerald-500/10 px-2.5 py-1.5 text-ink-800 dark:text-ink-100">{preview.afterText || '(حذف می‌شود)'}</p>
                      </>
                    )}
                  </div>
                )}

                {p.decisionReason && p.status !== 'pending' && (
                  <p className="mt-2 text-[0.72rem] text-ink-500">یادداشت بررسی: {p.decisionReason}</p>
                )}
                {p.status === 'approved' && p.appliedRevision !== null && (
                  <p className="mt-1 text-[0.68rem] text-ink-400">اعمال‌شده در نسخهٔ {faDigits(p.appliedRevision)}</p>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {!preview && p.status === 'pending' && (
                    <Button size="sm" variant="ghost" onClick={() => void loadPreview(p.id)}>
                      پیش‌نمایش تغییر
                    </Button>
                  )}
                  {p.status === 'pending' && p.isMine && (
                    <Button size="sm" variant="secondary" disabled={busy} onClick={() => void withdraw(p.id)}>
                      <UndoLeftIcon className="h-4 w-4" />
                      پس گرفتن
                    </Button>
                  )}
                  {p.status === 'pending' && canReview && (
                    <>
                      <Button size="sm" disabled={busy || preview?.stale} onClick={() => void decide(p.id, 'approve')}>
                        <CheckIcon className="h-4 w-4" />
                        تأیید و اعمال
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busy}
                        onClick={() => {
                          setRejectingId((prev) => (prev === p.id ? null : p.id));
                          setRejectReason('');
                        }}
                      >
                        <CloseIcon className="h-4 w-4" />
                        رد
                      </Button>
                    </>
                  )}
                </div>

                {rejectingId === p.id && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <input
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder="دلیل رد (اختیاری)…"
                      className={`${inputClass} max-w-xs`}
                      dir="auto"
                    />
                    <Button size="sm" variant="danger" disabled={busy} onClick={() => void decide(p.id, 'reject', rejectReason)}>
                      ثبت رد
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default GroupProposalsPanel;
