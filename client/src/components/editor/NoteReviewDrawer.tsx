import { useEffect, useMemo, useState } from 'react';
import { CheckIcon, CloseIcon, LoaderIcon, PenIcon, RefreshIcon, SendSquareIcon, UndoLeftIcon } from '@/components/icons';

import { Badge, Button, Skeleton } from '@/components/ui';
import { BotAvatar } from '@/components/BotAvatar';
import { faDigits, relativeTime } from '@/utils/fa';
import {
  PROPOSAL_STATUS_LABELS,
  type Proposal,
  type ProposalOperation,
  type ProposalStatus,
} from '@/types';
import type { NoteGroupReview } from '@/editor/proposals/useNoteGroupReview';
import type { CaptureResult, CapturedSelection } from '@/editor/proposals/selectionTarget';

const STATUS_TONE: Record<ProposalStatus, 'neutral' | 'ship' | 'develop' | 'preview'> = {
  pending: 'develop',
  approved: 'ship',
  rejected: 'neutral',
  withdrawn: 'neutral',
  stale: 'preview',
};

function shortText(text: string, max = 100): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max)}…` : clean;
}

const inputClass =
  'w-full rounded-lg border border-line bg-surface-1/80 px-2.5 py-2 text-[0.75rem] text-ink-900 outline-none focus:ring-2 focus:ring-accent-600/30 dark:bg-surface-2/60 dark:text-ink-100';
const labelClass = 'grid gap-1 text-[0.68rem] font-bold text-ink-500 dark:text-ink-400';

export interface ReviewCaptureRequest {
  seq: number;
  selection: CapturedSelection;
}

export interface NoteReviewDrawerProps {
  open: boolean;
  onClose: () => void;
  review: NoteGroupReview;
  captureSelection: () => CaptureResult;
  captureRequest: ReviewCaptureRequest | null;
  pageLabel: (pageId: string) => string;
  canEditNote: boolean;
  groupName: string;
  toast: (message: string, kind?: 'success' | 'error' | 'info' | 'warning') => void;
}

export function NoteReviewDrawer({
  open,
  onClose,
  review,
  captureSelection,
  captureRequest,
  pageLabel,
  canEditNote,
  groupName,
  toast,
}: NoteReviewDrawerProps) {
  const [selection, setSelection] = useState<CapturedSelection | null>(null);
  const [draftText, setDraftText] = useState('');
  const [rationale, setRationale] = useState('');
  const [composerError, setComposerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [filter, setFilter] = useState<'' | 'pending'>('');
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [reviewNote, setReviewNote] = useState('');

  useEffect(() => {
    if (!captureRequest) return;
    setSelection(captureRequest.selection);
    setDraftText(captureRequest.selection.mode === 'replace' ? captureRequest.selection.text : '');
    setRationale('');
    setComposerError(null);
    setRejectingId(null);
  }, [captureRequest]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const visible = useMemo(() => {
    const rows = review.proposals ?? [];
    const filtered = filter ? rows.filter((p) => p.status === 'pending') : rows;
    const rank: Record<ProposalStatus, number> = {
      pending: 0,
      stale: 1,
      approved: 2,
      rejected: 3,
      withdrawn: 4,
    };
    return [...filtered].sort((a, b) => rank[a.status] - rank[b.status]);
  }, [review.proposals, filter]);

  if (!open) return null;

  const pickSelection = () => {
    const res = captureSelection();
    if (!res.ok) {
      setComposerError(res.error);
      return;
    }
    setSelection(res.selection);
    setDraftText(res.selection.mode === 'replace' ? res.selection.text : '');
    setRationale('');
    setComposerError(null);
  };

  const submit = async () => {
    if (!selection) {
      setComposerError('اول یک بخش از متن را انتخاب کنید.');
      return;
    }
    const text = draftText;
    if (!text.trim()) {
      setComposerError(selection.mode === 'replace' ? 'متن جایگزین خالی است.' : 'متن افزودنی خالی است.');
      return;
    }
    if (selection.mode === 'replace' && text === selection.text) {
      setComposerError('متن انتخابی تغییری نکرده است.');
      return;
    }
    setSubmitting(true);
    setComposerError(null);
    try {
      const operation: ProposalOperation =
        selection.mode === 'replace'
          ? { kind: 'text.replace', target: selection.target, text }
          : { kind: 'text.insert', target: selection.target, side: 'after', text };
      await review.create({
        operation,
        description: rationale.trim() || undefined,
      });
      toast('پیشنهاد برای بررسی ثبت شد.', 'success');
      setSelection(null);
      setDraftText('');
      setRationale('');
    } catch (e) {
      const status = (e as { status?: number }).status;
      const code = (e as { payload?: { code?: string } }).payload?.code;
      setComposerError(
        status === 409 || code === 'target_missing' || code === 'revision_conflict'
          ? 'متن این بخش از زمان انتخاب تغییر کرده است؛ دوباره انتخاب کنید.'
          : (e as Error).message
      );
    } finally {
      setSubmitting(false);
    }
  };

  const apply = async (item: Proposal) => {
    try {
      await review.apply(item.id);
      toast('پیشنهاد روی جزوه اعمال شد.', 'success');
    } catch {
      /* handled by hook */
    }
  };

  const reject = async (item: Proposal) => {
    try {
      await review.reject(item.id, reviewNote.trim());
      setRejectingId(null);
      setReviewNote('');
      toast('پیشنهاد رد شد.', 'info');
    } catch {
      /* handled by hook */
    }
  };

  const withdraw = async (item: Proposal) => {
    try {
      await review.withdraw(item.id);
      toast('پیشنهاد پس گرفته شد.', 'info');
    } catch {
      /* handled by hook */
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-black/25 backdrop-blur-[1px] md:hidden"
        aria-hidden="true"
        onClick={onClose}
      />
      <aside
        aria-label="بازبینی و پیشنهادهای جزوه"
        className="pn-glass-surface fixed bottom-0 left-0 top-0 z-50 flex w-full max-w-[390px] flex-col border-r border-line bg-surface-1/95 shadow-card-hover backdrop-blur-md"
        style={{ animation: 'pn-slide-up 0.14s ease-out' }}
      >
        <div className="flex items-center gap-2 border-b border-line px-4 py-3">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent-600/10 text-accent-700 dark:text-accent-300">
            <PenIcon className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 grow">
            <div className="flex flex-wrap items-center gap-1.5">
              <h2 className="text-[0.84rem] font-black text-ink-900 dark:text-ink-100">
                بازبینی جزوه
              </h2>
              {review.roleLabel && <Badge tone="develop">{review.roleLabel}</Badge>}
            </div>
            {groupName && (
              <p className="truncate text-[0.65rem] text-ink-500 dark:text-ink-400">
                گروه: {groupName}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن پنل بازبینی"
            className="rounded-lg p-1.5 text-ink-400 hover:bg-black/5 hover:text-ink-800 dark:hover:bg-white/10 dark:hover:text-ink-100"
          >
            <CloseIcon className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
          {review.roleHint && (
            <p className="rounded-xl border border-line bg-surface-2/60 px-3 py-2 text-[0.68rem] leading-6 text-ink-600 dark:bg-surface-2/40 dark:text-ink-300">
              {review.roleHint}
              {!canEditNote && ' تغییر مستقیم روی متن برای شما بسته است؛ از مسیر پیشنهاد اقدام کنید.'}
            </p>
          )}

          {review.error && !review.featureOff && (
            <div className="mt-3 rounded-lg bg-rose-500/10 px-3 py-2 text-[0.7rem] text-rose-700 dark:text-rose-300">
              {review.error}
              <button
                type="button"
                onClick={review.refresh}
                className="ms-2 font-bold underline"
              >
                تلاش دوباره
              </button>
            </div>
          )}

          {review.canPropose && !review.featureOff && (
            <section className="mt-3" aria-label="ثبت پیشنهاد جدید">
              <h3 className="text-[0.76rem] font-black text-ink-900 dark:text-ink-100">
                پیشنهاد جدید
              </h3>

              {selection ? (
                <div className="mt-2 rounded-xl border border-accent-600/20 bg-accent-600/[0.04] p-3">
                  <div className="flex flex-wrap items-center gap-1.5 text-[0.64rem] text-ink-500 dark:text-ink-400">
                    <Badge tone="develop">
                      {selection.mode === 'replace' ? 'جایگزینی متن' : 'افزودن متن'}
                    </Badge>
                    <span>{pageLabel(selection.pageId)}</span>
                    <span>· {selection.blockType === 'heading' ? 'عنوان' : 'پاراگراف'}</span>
                  </div>

                  {selection.mode === 'replace' ? (
                    <p className="mt-2 rounded-md bg-rose-500/[0.06] px-2 py-1 text-[0.7rem] leading-6 text-ink-600 dark:text-ink-300">
                      {selection.text || '(خالی)'}
                    </p>
                  ) : (
                    <p className="mt-2 text-[0.66rem] text-ink-500 dark:text-ink-400">
                      متن پس از متن این بلوک اضافه می‌شود.
                    </p>
                  )}

                  <label className={`${labelClass} mt-2`}>
                    {selection.mode === 'replace' ? 'متن جایگزین' : 'متن افزودنی'}
                    <textarea
                      value={draftText}
                      onChange={(e) => setDraftText(e.target.value)}
                      rows={3}
                      dir="auto"
                      className={inputClass}
                      placeholder="متن پیشنهادی…"
                    />
                  </label>
                  <label className={`${labelClass} mt-2`}>
                    دلیل پیشنهاد (اختیاری)
                    <input
                      type="text"
                      value={rationale}
                      onChange={(e) => setRationale(e.target.value)}
                      maxLength={1000}
                      dir="auto"
                      className={inputClass}
                      placeholder="مثلاً اصلاح نگارشی یا هماهنگی با سرفصل"
                    />
                  </label>

                  {composerError && (
                    <p className="mt-2 text-[0.68rem] text-rose-600 dark:text-rose-300">
                      {composerError}
                    </p>
                  )}

                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Button size="sm" disabled={submitting} onClick={() => void submit()}>
                      {submitting ? (
                        <LoaderIcon className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <SendSquareIcon className="h-4 w-4" aria-hidden="true" />
                      )}
                      {submitting ? 'در حال ثبت…' : 'ثبت پیشنهاد'}
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setSelection(null);
                        setComposerError(null);
                      }}
                    >
                      انصراف
                    </Button>
                    <Button size="sm" variant="ghost" onClick={pickSelection}>
                      انتخاب دوباره
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="mt-2 rounded-xl border border-dashed border-line px-3 py-4 text-center">
                  <p className="text-[0.7rem] leading-6 text-ink-500 dark:text-ink-400">
                    یک پاراگراف یا عنوان را در جزوه انتخاب کنید، سپس پیشنهاد را همین‌جا ثبت کنید.
                  </p>
                  <Button size="sm" variant="secondary" className="mt-2" onClick={pickSelection}>
                    استفاده از انتخاب فعلی
                  </Button>
                  {composerError && (
                    <p className="mt-2 text-[0.68rem] text-rose-600 dark:text-rose-300">
                      {composerError}
                    </p>
                  )}
                </div>
              )}
            </section>
          )}

          {review.canPropose && !review.featureOff && (
            <section className="mt-4" aria-label="صف بررسی پیشنهادها">
              <div className="flex flex-wrap items-center gap-1.5">
                <h3 className="text-[0.76rem] font-black text-ink-900 dark:text-ink-100">
                  صف این جزوه ({faDigits(review.pendingCount)})
                </h3>
                <div className="ms-auto flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setFilter('')}
                    aria-pressed={filter === ''}
                    className={`rounded-full px-2 py-0.5 text-[0.62rem] font-bold ${
                      filter === '' ? 'bg-accent-600/10 text-accent-700 dark:text-accent-300' : 'text-ink-400'
                    }`}
                  >
                    همه
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilter('pending')}
                    aria-pressed={filter === 'pending'}
                    className={`rounded-full px-2 py-0.5 text-[0.62rem] font-bold ${
                      filter === 'pending' ? 'bg-accent-600/10 text-accent-700 dark:text-accent-300' : 'text-ink-400'
                    }`}
                  >
                    در انتظار
                  </button>
                  <button
                    type="button"
                    onClick={review.refresh}
                    aria-label="به‌روزرسانی پیشنهادها"
                    className="rounded-lg p-1 text-ink-400 hover:text-ink-700 dark:hover:text-ink-100"
                  >
                    <RefreshIcon
                      className={`h-4 w-4 ${review.refreshing ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                </div>
              </div>

              {review.proposals === null ? (
                <div className="mt-2 space-y-2" aria-busy="true">
                  <Skeleton className="h-20 rounded-xl" />
                  <Skeleton className="h-20 rounded-xl" />
                </div>
              ) : visible.length === 0 ? (
                <p className="mt-2 rounded-xl border border-dashed border-line px-3 py-4 text-center text-[0.7rem] text-ink-400">
                  {filter ? 'پیشنهاد در انتظاری نیست.' : 'هنوز پیشنهادی برای این جزوه ثبت نشده است.'}
                </p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {visible.map((item) => {
                    const preview = review.previews[item.id];
                    const stale = item.status === 'stale' || (item.status === 'pending' && Boolean(preview?.stale));
                    const busy = review.busyId === item.id;
                    const authorName = item.author?.name || 'کاربر';
                    return (
                      <li
                        key={item.id}
                        className="rounded-xl border border-line bg-surface-1/60 p-3 dark:bg-surface-2/30"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          {item.author?.avatar ? (
                            <img
                              src={item.author.avatar}
                              alt=""
                              className="h-5 w-5 rounded-full object-cover"
                            />
                          ) : (
                            <BotAvatar name={authorName} className="h-5 w-5 text-[0.55rem]" />
                          )}
                          <span className="text-[0.7rem] font-bold text-ink-900 dark:text-ink-100">
                            {authorName}
                          </span>
                          <Badge tone={STATUS_TONE[item.status]}>
                            {PROPOSAL_STATUS_LABELS[item.status]}
                          </Badge>
                          <span className="text-[0.62rem] text-ink-500 dark:text-ink-400">
                            {item.operationLabel}
                          </span>
                          <span className="ms-auto text-[0.6rem] text-ink-400">
                            {relativeTime(item.createdAt)}
                          </span>
                        </div>

                        {item.targetText && (
                          <div className="mt-1 text-[0.62rem] text-ink-400">
                            متن مرجع: {shortText(item.targetText, 70)}
                          </div>
                        )}

                        {item.description && (
                          <p className="mt-1 text-[0.68rem] leading-6 text-ink-600 dark:text-ink-300">
                            توضیح: {item.description}
                          </p>
                        )}

                        {item.status === 'pending' && preview && (
                          stale ? (
                            <p className="mt-2 rounded-md bg-amber-500/10 px-2 py-1.5 text-[0.66rem] leading-6 text-amber-800 dark:text-amber-200">
                              {preview.reason || 'متن این بخش تغییر کرده و اعمال پیشنهاد ممکن نیست.'}
                            </p>
                          ) : (
                            <div className="mt-2 grid gap-1 text-[0.7rem] leading-6">
                              <p className="rounded-md bg-rose-500/[0.06] px-2 py-1 text-ink-600 dark:text-ink-300">
                                {preview.beforeText || '(خالی)'}
                              </p>
                              <p className="rounded-md bg-emerald-500/[0.08] px-2 py-1 text-ink-700 dark:text-ink-200">
                                {preview.afterText || '(حذف می‌شود)'}
                              </p>
                            </div>
                          )
                        )}

                        {item.decisionReason && item.status !== 'pending' && (
                          <p className="mt-2 rounded-md bg-black/[0.03] px-2 py-1 text-[0.66rem] text-ink-500 dark:bg-white/[0.05] dark:text-ink-300">
                            یادداشت بررسی: {item.decisionReason}
                          </p>
                        )}

                        {item.status === 'pending' && (
                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            {item.isMine && (
                              <Button
                                size="sm"
                                variant="secondary"
                                disabled={busy}
                                onClick={() => void withdraw(item)}
                              >
                                <UndoLeftIcon className="h-4 w-4" aria-hidden="true" />
                                {busy ? 'در حال پس‌گرفتن…' : 'پس گرفتن'}
                              </Button>
                            )}
                            {review.canApply && (
                              <>
                                <Button
                                  size="sm"
                                  disabled={busy || stale}
                                  onClick={() => void apply(item)}
                                >
                                  <CheckIcon className="h-4 w-4" aria-hidden="true" />
                                  {busy ? 'در حال اعمال…' : 'اعمال روی جزوه'}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  disabled={busy}
                                  onClick={() => {
                                    setRejectingId((prev) => (prev === item.id ? null : item.id));
                                    setReviewNote('');
                                  }}
                                >
                                  <CloseIcon className="h-4 w-4" aria-hidden="true" />
                                  رد
                                </Button>
                              </>
                            )}
                          </div>
                        )}

                        {rejectingId === item.id && (
                          <div className="mt-2 grid gap-1.5 rounded-lg bg-black/[0.03] p-2 dark:bg-white/[0.05]">
                            <label className={labelClass}>
                              یادداشت رد (اختیاری)
                              <input
                                type="text"
                                value={reviewNote}
                                onChange={(e) => setReviewNote(e.target.value)}
                                maxLength={1000}
                                dir="auto"
                                className={inputClass}
                                placeholder="دلیل رد پیشنهاد…"
                              />
                            </label>
                            <div className="flex gap-1.5">
                              <Button
                                size="sm"
                                variant="danger"
                                disabled={busy}
                                onClick={() => void reject(item)}
                              >
                                {busy ? 'در حال ثبت…' : 'ثبت رد'}
                              </Button>
                              <Button size="sm" variant="ghost" onClick={() => setRejectingId(null)}>
                                انصراف
                              </Button>
                            </div>
                          </div>
                        )}

                        {item.status === 'approved' && item.appliedRevision !== null && (
                          <p className="mt-1 text-[0.6rem] text-ink-400">
                            روی نسخهٔ {faDigits(item.appliedRevision)} جزوه اعمال شد.
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}
        </div>
      </aside>
    </>
  );
}

export default NoteReviewDrawer;
