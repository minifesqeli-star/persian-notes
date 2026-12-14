import { Link } from 'react-router-dom';
import { CloseIcon, SettingsMinimalisticIcon, StarBoldIcon, TrashBinMinimalisticIcon } from '@/components/icons';
import { useApp } from '@/store/AppProvider';
import { relativeTime, faDigits } from '@/utils/fa';
import { Badge } from '@/components/ui';
import { NoteThumb } from '@/components/notes/NoteThumb';
import type { Note } from '@/types';

/**
 * NoteCard — «جزوه‌های من» card, redesigned around a live PREVIEW of the
 * note's first page (NoteThumb: same static serialization + frame chrome as
 * the editor, so the card literally shows sheet 1). The gear affordance opens
 * the NoteManagePanel (شخصی‌سازی و مدیریت) for metadata + management.
 */
export function NoteCard({ note, onTrash, onRestore, onDelete, onManage }: {
  note: Note;
  onTrash?: (n: Note) => void;
  onRestore?: (n: Note) => void;
  onDelete?: (n: Note) => void;
  onManage?: (n: Note) => void;
}) {
  const { subjects, tags } = useApp();
  const subject = typeof note.subjectId === 'object' ? note.subjectId : subjects.find((s) => s._id === note.subjectId);
  const noteTags = (note.tags as Array<{ _id: string; name: string }> | string[])
    .map((t) => (typeof t === 'string' ? tags.find((x) => x._id === t)?.name : t.name))
    .filter(Boolean);

  return (
    <div className="pn-note-card pn-glass-panel group relative flex flex-col overflow-hidden rounded-2xl shadow-card transition-all duration-150 hover:-translate-y-0.5 hover:shadow-card-accent-hover">
      {/* ── first-page preview ── */}
      <div className="pn-note-cover relative flex h-[150px] items-center justify-center overflow-hidden bg-ink-50 dark:bg-surface-2/70">
        <div className="pn-card-thumb transition-transform duration-200 group-hover:scale-[1.045]">
          <NoteThumb note={note} width={98} />
        </div>
        {note.favorite && (
          <span className="absolute right-2 top-2 text-amber-500 drop-shadow" aria-label="علاقه‌مندی"><StarBoldIcon className="h-4 w-4" aria-hidden="true" /></span>
        )}
      </div>
      {onManage && (
        <button
          type="button"
          onClick={() => onManage(note)}
          title="شخصی‌سازی و مدیریت"
          aria-label="شخصی‌سازی و مدیریت جزوه"
          className="pn-note-manage absolute left-2 top-2 z-10 flex h-10 w-10 items-center justify-center rounded-lg border border-ink-200/70 bg-white/85 text-ink-500 shadow-sm backdrop-blur transition-all duration-150 hover:border-accent-500 hover:text-accent-700 focus-visible:opacity-100 md:h-8 md:w-8 md:opacity-0 md:group-hover:opacity-100 dark:border-ink-700 dark:bg-surface-3/85 dark:text-ink-300"
        >
          <SettingsMinimalisticIcon className="h-4 w-4" />
        </button>
      )}

      {/* ── body ── */}
      <div className="pn-note-body min-w-0 flex grow flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <Link to={`/editor/${note._id}`} className="min-w-0 after:absolute after:inset-0 after:content-['']">
            <h3 className="truncate text-sm font-semibold text-ink-900 group-hover:text-ink-600 dark:text-white dark:group-hover:text-ink-300">
              {note.title}
            </h3>
            <p className="mt-0.5 text-xs text-ink-500 dark:text-ink-400">
              {subject?.name ?? 'بدون موضوع'}
              {note.chapter ? ` — ${note.chapter}` : ''}
            </p>
          </Link>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[0.6875rem]">
          {noteTags.slice(0, 4).map((name) => (
            <Badge key={name}>#{name}</Badge>
          ))}
          <div className="grow" />
          <span className="whitespace-nowrap text-ink-400 dark:text-ink-500">
            {faDigits(note.wordCount)} کلمه · ~{faDigits(Math.max(1, Math.ceil((note.wordCount || 0) / 300)))} صفحه
          </span>
        </div>

        <div className="pn-note-footer mt-auto flex flex-wrap items-center justify-between border-t border-ink-100 pt-2 text-[0.6875rem] text-ink-400 dark:border-ink-800 dark:text-ink-500">
          <span className="mt-2">آخرین ویرایش: {relativeTime(note.updatedAt)}</span>
          <span className="mt-2 flex items-center gap-1">
            {onTrash && !note.trashed && (
              <button type="button" onClick={() => onTrash(note)} className="relative z-10 flex h-7 min-w-7 items-center justify-center rounded-md text-ink-400 transition-all duration-100 hover:text-ship focus-visible:opacity-100 md:opacity-0 md:group-hover:opacity-100" title="انتقال به سطل زباله" aria-label="انتقال به سطل زباله">
                <CloseIcon className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
            {onRestore && (
              <button type="button" onClick={() => onRestore(note)} className="relative z-10 min-h-7 rounded-md px-1.5 text-ink-600 hover:text-accent-700 dark:text-ink-300" title="بازیابی">
                بازیابی ↺
              </button>
            )}
            {onDelete && (
              <button type="button" onClick={() => onDelete(note)} className="relative z-10 min-h-7 rounded-md px-1.5 text-ink-400 hover:text-ship" title="حذف همیشگی">
                <TrashBinMinimalisticIcon className="h-4 w-4" aria-hidden="true" /> حذف همیشگی
              </button>
            )}
          </span>
        </div>
      </div>
    </div>
  );
}
