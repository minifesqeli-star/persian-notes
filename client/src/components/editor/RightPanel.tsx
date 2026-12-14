import { Dropdown } from '@/components/Dropdown';
import { CompactSearch } from '@/components/CompactSearch';
import { useEffect, useMemo, useState } from 'react';
import type { Editor } from '@tiptap/core';
import { AltArrowDownIcon, ArrowLeftIcon, ArrowRightIcon, CheckReadIcon, ChecklistIcon, CloseIcon, CopyIcon, DocumentTextIcon, FolderOpenIcon, LayersIcon, LightbulbIcon, MagicWand2Icon, MagnifierIcon, QuestionCircleIcon, SquareAcademicCapIcon, StarIcon, StarsIcon, TableMinimalisticIcon, TrashBinMinimalisticIcon, Widget4Icon } from '@/components/icons';
import type { IconComponent } from '@/components/icons';

import { aiApi } from '@/api/endpoints';
import type { AIActionInfo, Note, NoteDesign, SaveState, Subject, Tag } from '@/types';
import { SaveStatusBadge } from '@/components/editor/SaveStatusBadge';
import { ElementDesignCard } from '@/components/editor/ElementDesignCard';
import { DesignLocksCard } from '@/components/editor/DesignLocksCard';

export type AIScope = 'selection' | 'paragraph' | 'section' | 'document';
export type PanelTab = 'ai';

interface Props {
  embedded?: boolean;
  note: Note | null;
  doc: Record<string, unknown> | null;
  scope: AIScope;
  onScopeChange: (s: AIScope) => void;
  onRunAction: (action: AIActionInfo) => void;
  running: boolean;
  runningAction: string | null;
  editor?: Editor | null;
  tab: PanelTab;
  onTabChange: (t: PanelTab) => void;
  title: string;
  onTitleChange: (t: string) => void;
  saveState: SaveState;
  favorite: boolean;
  onToggleFavorite: () => void;
  onClone: () => void;
  onTrash: () => void;
  onBack: () => void;
  subjects: Subject[];
  subjectId: string;
  onSubjectChange: (id: string) => void;
  chapter: string;
  onChapterChange: (c: string) => void;
  tags: Tag[];
  noteTags: string[];
  onAddTag: (name: string) => void;
  onRemoveTag: (id: string) => void;
  readOnly?: boolean;
  /** per-note design (content.noteDesign) — enables the element style card */
  noteDesign?: NoteDesign | null;
  onNoteDesignChange?: (design: NoteDesign) => void;
}

const SCOPES: Array<{ id: AIScope; label: string }> = [
  { id: 'selection', label: 'انتخاب' },
  { id: 'paragraph', label: 'پاراگراف' },
  { id: 'section', label: 'بخش' },
  { id: 'document', label: 'کل سند' },
];

const ACTION_META: Record<string, { icon: IconComponent; group: 'write' | 'structure' | 'study' }> = {
  proofread: { icon: CheckReadIcon, group: 'write' },
  professionalize: { icon: MagicWand2Icon, group: 'write' },
  simplify: { icon: LightbulbIcon, group: 'write' },
  continue: { icon: ArrowLeftIcon, group: 'write' },
  summarize: { icon: DocumentTextIcon, group: 'structure' },
  key_points: { icon: ChecklistIcon, group: 'structure' },
  structure: { icon: Widget4Icon, group: 'structure' },
  table: { icon: TableMinimalisticIcon, group: 'structure' },
  exam_points: { icon: SquareAcademicCapIcon, group: 'study' },
  questions: { icon: QuestionCircleIcon, group: 'study' },
  flashcards: { icon: LayersIcon, group: 'study' },
};

const GROUPS: Array<{ id: 'write' | 'structure' | 'study'; title: string }> = [
  { id: 'write', title: 'نگارش و ویرایش' },
  { id: 'structure', title: 'خلاصه و ساختار' },
  { id: 'study', title: 'مطالعه و آزمون' },
];

export function RightPanel({
  embedded = false,
  scope,
  onScopeChange,
  onRunAction,
  running,
  runningAction,
  title,
  onTitleChange,
  saveState,
  favorite,
  onToggleFavorite,
  onClone,
  onTrash,
  onBack,
  subjects,
  subjectId,
  onSubjectChange,
  chapter,
  onChapterChange,
  tags,
  noteTags,
  onAddTag,
  onRemoveTag,
  readOnly = false,
  editor = null,
  noteDesign,
  onNoteDesignChange,
}: Props) {
  const [actions, setActions] = useState<AIActionInfo[]>([]);
  const [provider, setProvider] = useState<string>('');
  const [tagInput, setTagInput] = useState('');
  const [metaOpen, setMetaOpen] = useState(false);
  const [query, setQuery] = useState('');

  useEffect(() => {
    aiApi.status().then((s) => { setActions(s.actions); setProvider(s.provider); }).catch(() => setActions([]));
  }, []);

  const selectedSubject = subjects.find((s) => s._id === subjectId)?.name;
  const isReady = actions.some((a) => a.available);

  const filteredActions = useMemo(() => {
    const q = query.trim();
    if (!q) return actions;
    return actions.filter((a) => a.label.includes(q));
  }, [actions, query]);

  return (
    <aside
      dir="rtl"
      className={`pn-ai-panel flex min-h-0 min-w-0 flex-1 flex-col ${
        embedded ? 'w-full' : 'pn-glass-panel w-72 border-r border-ink-200/70 dark:border-ink-800/80'
      }`}
    >
      {/* Legacy non-embedded header */}
      {!embedded && (
        <div className="shrink-0 border-b border-ink-200/70 p-3 dark:border-ink-800">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onBack}
              title="بازگشت"
              aria-label="بازگشت"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-ink-500 transition-colors hover:bg-surface-2"
            >
              <ArrowRightIcon className="h-4 w-4" />
            </button>
            <input
              value={title}
              onChange={(e) => onTitleChange(e.target.value)}
              readOnly={readOnly}
              placeholder="عنوان جزوه"
              className="min-w-0 grow bg-transparent text-[0.8125rem] font-semibold text-ink-900 outline-none dark:text-ink-100"
            />
          </div>
          <div className="mt-1.5">
            <SaveStatusBadge state={saveState} />
          </div>
        </div>
      )}

      {/* Top Controls: Scope + Search + Ready Badge (fixed, non-scrolling header zone) */}
      <div className="shrink-0 space-y-2.5 border-b border-ink-200/60 px-3 py-2.5 dark:border-ink-800/70">
        {/* Document quick row */}
        <div className="flex items-center justify-between gap-1">
          <button
            type="button"
            onClick={() => setMetaOpen((v) => !v)}
            aria-expanded={metaOpen}
            className="flex min-w-0 items-center gap-1.5 rounded-lg px-1.5 py-1 text-[0.71875rem] font-medium text-ink-600 transition-colors hover:bg-surface-2 hover:text-ink-900 dark:text-ink-300 dark:hover:bg-surface-3"
          >
            <FolderOpenIcon className="h-4 w-4 shrink-0 opacity-70" aria-hidden="true" />
            <span className="truncate">{selectedSubject || 'جزئیات سند'}</span>
            <AltArrowDownIcon className={`h-3.5 w-3.5 shrink-0 opacity-60 transition-transform duration-150 ${metaOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
          </button>

          <div className="flex shrink-0 items-center gap-0.5">
            {isReady && (
              <span
                title={provider ? `سرویس فعال: ${provider}` : 'دستیار آماده است'}
                className="me-1 inline-flex items-center gap-1 rounded-full bg-emerald-600/10 px-2 py-0.5 text-[0.625rem] font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                آماده
              </span>
            )}
            {!readOnly && (
              <>
                <button
                  type="button"
                  onClick={onToggleFavorite}
                  title="نشان‌گذاری"
                  aria-label="نشان‌گذاری"
                  aria-pressed={favorite}
                  className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
                    favorite ? 'text-amber-500' : 'text-ink-400 hover:bg-surface-2 hover:text-amber-500 dark:hover:bg-surface-3'
                  }`}
                >
                  <StarIcon className="h-4 w-4" fill={favorite ? 'currentColor' : 'none'} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={onClone}
                  title="کپی جزوه"
                  aria-label="کپی جزوه"
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-ink-400 transition-colors hover:bg-surface-2 hover:text-ink-800 dark:hover:bg-surface-3 dark:hover:text-ink-100"
                >
                  <CopyIcon className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={onTrash}
                  title="انتقال به سطل زباله"
                  aria-label="انتقال به سطل زباله"
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-ink-400 transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/60 dark:hover:text-red-400"
                >
                  <TrashBinMinimalisticIcon className="h-4 w-4" aria-hidden="true" />
                </button>
              </>
            )}
          </div>
        </div>

        {metaOpen && (
          <div className="space-y-1.5 rounded-xl bg-surface-2/70 p-2 dark:bg-surface-2/40">
            <Dropdown
              value={subjectId}
              onChange={(e) => onSubjectChange(e.target.value)}
              disabled={readOnly}
              aria-label="موضوع"
              className="h-7 w-full cursor-pointer rounded-lg border border-ink-200/80 bg-surface-1 px-2 text-[0.71875rem] font-medium text-ink-700 outline-none focus:border-accent-500/50 disabled:cursor-default disabled:opacity-60 dark:border-ink-700 dark:text-ink-200"
            >
              <option value="">بدون موضوع</option>
              {subjects.map((s) => (
                <option key={s._id} value={s._id}>{s.name}</option>
              ))}
            </Dropdown>
            <input
              value={chapter}
              onChange={(e) => onChapterChange(e.target.value)}
              readOnly={readOnly}
              placeholder="نام فصل یا مبحث…"
              aria-label="فصل"
              className="h-7 w-full rounded-lg border border-ink-200/80 bg-surface-1 px-2 text-[0.71875rem] font-medium text-ink-700 outline-none placeholder:text-ink-400 focus:border-accent-500/50 read-only:cursor-default read-only:opacity-70 dark:border-ink-700 dark:text-ink-200"
            />
            <div className="flex flex-wrap items-center gap-1 pt-0.5">
              {noteTags.map((tid) => {
                const t = tags.find((x) => x._id === tid);
                return (
                  <button
                    key={tid}
                    type="button"
                    onClick={() => onRemoveTag(tid)}
                    disabled={readOnly}
                    className="inline-flex items-center gap-1 rounded-md bg-surface-1 px-1.5 py-0.5 text-[0.65rem] font-medium text-ink-600 transition-colors enabled:hover:bg-red-50 enabled:hover:text-red-600 dark:bg-surface-3 dark:text-ink-300"
                  >
                    <span>#{t?.name ?? '؟'}</span>
                    {!readOnly && <CloseIcon className="h-2.5 w-2.5 opacity-60" aria-hidden="true" />}
                  </button>
                );
              })}
              {!readOnly && (
                <input
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      if (tagInput.trim()) onAddTag(tagInput.trim());
                      setTagInput('');
                    }
                  }}
                  placeholder="+ برچسب"
                  className="h-6 w-20 rounded-md bg-transparent px-1 text-[0.6875rem] text-ink-700 outline-none placeholder:text-ink-400 dark:text-ink-200"
                />
              )}
            </div>
          </div>
        )}

        {/* استایل همین بلوک — element-level design (Phase 3) */}
        {noteDesign !== undefined && onNoteDesignChange && (
          <ElementDesignCard
            editor={editor}
            noteDesign={noteDesign ?? null}
            onChange={onNoteDesignChange}
            readOnly={readOnly}
          />
        )}

        {/* قفل‌های طراحی — Phase 2.1 lock panel */}
        {noteDesign !== undefined && onNoteDesignChange && (
          <DesignLocksCard
            noteDesign={noteDesign ?? null}
            onChange={onNoteDesignChange}
            readOnly={readOnly}
          />
        )}

        {/* Segmented Scope Bar (single compact row of 4) */}
        <div
          className="grid grid-cols-4 gap-0.5 rounded-xl bg-ink-100/80 p-0.5 dark:bg-surface-2"
          role="radiogroup"
          aria-label="محدوده پردازش"
        >
          {SCOPES.map((s) => {
            const active = scope === s.id;
            return (
              <button
                key={s.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onScopeChange(s.id)}
                className={`h-7 rounded-[9px] px-1 text-[0.6875rem] transition-[background-color,color,box-shadow] duration-150 ${
                  active
                    ? 'bg-surface-1 font-bold text-accent-800 shadow-[0_1px_2px_rgba(0,0,0,0.07)] dark:bg-surface-3 dark:text-accent-200'
                    : 'font-medium text-ink-500 hover:text-ink-900 dark:text-ink-400 dark:hover:text-ink-100'
                }`}
              >
                {s.label}
              </button>
            );
          })}
        </div>

        {/* Search Filter */}
        <div className="relative flex items-center">
          <MagnifierIcon className="max-md:hidden pointer-events-none absolute right-2.5 h-4 w-4 text-ink-400" aria-hidden="true" />
          <CompactSearch
            onClear={() => setQuery('')}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="جست‌وجوی ابزار دستیار…"
            aria-label="جست‌وجوی ابزار دستیار"
            className="h-8 w-full rounded-xl border border-ink-200/75 bg-surface-2/60 pr-8 pl-7 text-[0.75rem] text-ink-800 outline-none transition-colors placeholder:text-ink-400 focus:border-accent-500/45 focus:bg-surface-1 dark:border-ink-700 dark:text-ink-100"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="پاک کردن جست‌وجو"
              className="max-md:hidden absolute left-2 rounded p-0.5 text-ink-400 hover:text-ink-700"
            >
              <CloseIcon className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Categorized Command Grid (min-h-0 flex-1 guarantees real scroll!) */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 [scrollbar-width:thin]">
        <div className="space-y-4">
          {GROUPS.map((grp) => {
            const items = filteredActions.filter((a) => (ACTION_META[a.id]?.group ?? 'write') === grp.id);
            if (items.length === 0) return null;
            return (
              <section key={grp.id} aria-label={grp.title}>
                <h4 className="mb-1.5 px-0.5 text-[0.6875rem] font-semibold text-ink-400 dark:text-ink-500">
                  {grp.title}
                </h4>
                <div className="grid grid-cols-2 gap-1.5">
                  {items.map((a) => {
                    const Icon = ACTION_META[a.id]?.icon ?? StarsIcon;
                    const isActive = running && runningAction === a.id;
                    return (
                      <button
                        key={a.id}
                        type="button"
                        disabled={!a.available || running}
                        onClick={() => onRunAction(a)}
                        title={a.available ? a.label : 'نیازمند فعال‌سازی سرویس هوش مصنوعی'}
                        className={`group flex flex-col items-start gap-1.5 rounded-xl border p-2.5 text-right transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.97] ${
                          a.available
                            ? 'border-ink-200/70 bg-surface-2/50 text-ink-800 hover:border-accent-500/35 hover:bg-accent-600/[0.06] hover:text-accent-800 dark:border-ink-800 dark:bg-surface-2/40 dark:text-ink-100 dark:hover:border-accent-400/30 dark:hover:bg-accent-500/15'
                            : 'cursor-not-allowed border-ink-200/40 bg-surface-2/30 text-ink-300 dark:border-ink-800/50 dark:text-ink-600'
                        } ${isActive ? 'border-accent-600/40 bg-accent-600/10' : ''}`}
                      >
                        <div className="flex w-full items-center justify-between">
                          <span
                            className={`flex h-6 w-6 items-center justify-center rounded-lg transition-colors ${
                              a.available
                                ? 'bg-surface-1 text-ink-600 shadow-[0_1px_2px_rgba(0,0,0,0.05)] group-hover:text-accent-700 dark:bg-surface-3 dark:text-ink-300'
                                : 'bg-surface-1/50 text-ink-300'
                            }`}
                          >
                            <Icon className="h-4 w-4" aria-hidden="true" />
                          </span>
                          {isActive && (
                            <span className="h-3 w-3 animate-spin rounded-full border-2 border-accent-600/30 border-t-accent-600" aria-hidden="true" />
                          )}
                        </div>
                        <span className="line-clamp-1 w-full text-[0.71875rem] font-semibold">
                          {a.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}

          {filteredActions.length === 0 && (
            <div className="rounded-xl border border-dashed border-ink-200/80 py-8 text-center text-[0.75rem] text-ink-400 dark:border-ink-700">
              {actions.length === 0 ? 'ابزارهای دستیار بارگذاری نشد' : 'ابزاری با این عنوان یافت نشد'}
            </div>
          )}

          <p className="rounded-xl bg-surface-2/70 px-3 py-2 text-[0.6875rem] leading-5 text-ink-500 dark:bg-surface-2/40 dark:text-ink-400">
            پیشنهادهای دستیار پیش از اعمال روی جزوه به تأیید شما نیاز دارند.
          </p>
        </div>
      </div>
    </aside>
  );
}
