import { BatchThemes } from '@/components/notes/BatchThemes';
import { Dropdown } from '@/components/Dropdown';
import { CompactSearch } from '@/components/CompactSearch';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { notesApi, subjectsApi } from '@/api/endpoints';
import { useApp } from '@/store/AppProvider';
import { NoteCard } from '@/components/notes/NoteCard';
import { NewSubjectModal } from '@/components/notes/NewSubjectModal';
import { NoteManagePanel } from '@/components/notes/NoteManagePanel';
import { EmptyState, Button, Select, Skeleton } from '@/components/ui';
import type { Note } from '@/types';
import { DocumentTextIcon, TrashBinMinimalisticIcon } from '@/components/icons';

/** generic filtered list page: همه / علاقه‌مندی / سطل زباله */
export function NotesListPage({ mode }: { mode: 'all' | 'favorite' | 'trash' }) {
  const { subjects, toast } = useApp();
  const [searchParams] = useSearchParams();
  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);
  const [subjectFilter, setSubjectFilter] = useState(searchParams.get('subject') ?? '');
  const [query, setQuery] = useState('');
  /* مرتب‌سازی: آخرین ویرایش (پیش‌فرض) / تاریخ ایجاد / نام — همه سمت کلاینت،
     روی همان فهرست دریافت‌شده (بدون درخواست شبکهٔ اضافه) */
  const [sortMode, setSortMode] = useState<'edited' | 'created' | 'title'>('edited');
  const [newSubject, setNewSubject] = useState(false);
  const [manageNote, setManageNote] = useState<Note | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const params: Record<string, unknown> = { trashed: mode === 'trash' };
      if (mode === 'favorite') params.favorite = true;
      if (subjectFilter) params.subjectId = subjectFilter;
      const { notes: list } = await notesApi.list(params);
      setNotes(list);
    } catch (e) {
      toast('بارگذاری جزوه‌ها ناموفق بود: ' + (e as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, subjectFilter]);

  const filtered = useMemo(() => {
    const q = query.trim();
    const list = q
      ? notes.filter((n) => n.title.includes(q) || n.plainText?.includes(q))
      : [...notes];
    if (sortMode === 'created') list.sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
    else if (sortMode === 'title') list.sort((a, b) => a.title.localeCompare(b.title, 'fa'));
    else list.sort((a, b) => +new Date(b.updatedAt) - +new Date(a.updatedAt));
    return list;
  }, [notes, query, sortMode]);

  const title = mode === 'trash' ? 'سطل زباله' : mode === 'favorite' ? 'علاقه‌مندی‌ها' : 'جزوه‌های من';

  return (
    <div className="mx-auto max-w-5xl p-4 sm:p-6">
      <div className="pn-note-filters mb-5 flex flex-wrap items-center gap-2">
        <div className="pn-note-heading">
          <h1 className="w-full text-xl font-extrabold tracking-tight text-ink-900 sm:w-auto sm:grow dark:text-ink-100">{title}</h1>
          <CompactSearch
            onClear={() => setQuery('')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="فیلتر سریع…"
            aria-label="فیلتر سریع"
            className="w-full min-h-10 rounded-lg bg-white px-3 text-sm shadow-ring placeholder:text-ink-400 focus-visible:shadow-focus max-md:min-h-11 sm:w-48 dark:bg-surface-2 dark:text-ink-100"
          />
        </div>
        <div className="pn-note-sorts">
          {mode !== 'trash' && (
            <Select aria-label="فیلتر موضوع" value={subjectFilter} onChange={(e) => setSubjectFilter(e.target.value)} className="min-w-0 grow sm:grow-0">
              <option value="">همه موضوعات</option>
              {subjects.map((s) => (
                <option key={s._id} value={s._id}>{s.name}</option>
              ))}
            </Select>
          )}
          <Dropdown
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as 'edited' | 'created' | 'title')}
            aria-label="مرتب‌سازی جزوه‌ها"
            className="min-h-10 rounded-lg bg-white px-3 text-sm text-ink-800 pn-shadow-input focus-visible:pn-shadow-input-focus dark:bg-surface-2 dark:text-ink-300"
          >
            <option value="edited">آخرین ویرایش</option>
            <option value="created">تاریخ ایجاد</option>
            <option value="title">نام</option>
          </Dropdown>
        </div>
        {mode !== 'trash' && (
          <Button variant="secondary" onClick={() => setNewSubject(true)} className="shrink-0">+ موضوع</Button>
        )}
      </div>

      {mode !== 'trash' && <BatchThemes notes={filtered} reload={load}/>}
      {loading ? (
        <div aria-busy="true" className="pn-notes-grid grid gap-3">
          <Skeleton className="h-32 rounded-2xl" />
          <Skeleton className="h-32 rounded-2xl" />
          <Skeleton className="h-32 rounded-2xl" />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState icon={mode === 'trash' ? <TrashBinMinimalisticIcon className="h-6 w-6" /> : <DocumentTextIcon className="h-6 w-6" />} title="موردی یافت نشد" />
      ) : (
        <div className="pn-notes-grid grid gap-3">
          {filtered.map((n) => (
            <NoteCard
              key={n._id}
              note={n}
              onManage={(x) => setManageNote(x)}
              onTrash={mode === 'trash' ? undefined : async (x) => { await notesApi.update(x._id, { trashed: true }); void load(); }}
              onRestore={mode === 'trash' ? async (x) => { await notesApi.update(x._id, { trashed: false }); void load(); } : undefined}
              onDelete={
                mode === 'trash'
                  ? async (x) => {
                      if (window.confirm('حذف همیشگی؟ این عمل بازگشت‌پذیر نیست.')) {
                        await notesApi.remove(x._id);
                        void load();
                      }
                    }
                  : undefined
              }
            />
          ))}
        </div>
      )}

      <NewSubjectModal open={newSubject} onClose={() => setNewSubject(false)} />
      <NoteManagePanel
        note={manageNote}
        open={Boolean(manageNote)}
        onClose={() => setManageNote(null)}
        onChanged={load}
        mode={mode}
      />
    </div>
  );
}

export default NotesListPage;
