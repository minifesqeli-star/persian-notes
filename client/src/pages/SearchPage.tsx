import { CompactSearch } from '@/components/CompactSearch';
import { useEffect, useState } from 'react';
import { Tuning2Icon } from '@/components/icons';
import { Link, useSearchParams } from 'react-router-dom';
import { searchApi } from '@/api/endpoints';
import { useApp } from '@/store/AppProvider';
import { useDebounce } from '@/hooks/useDebounce';
import { EmptyState, Select, Badge, PageTitle } from '@/components/ui';
import { faDigits, relativeTime } from '@/utils/fa';
import type { SearchHit } from '@/types';

function Highlighted({ text, start, end }: { text: string; start: number; end: number }) {
  return (
    <>
      {text.slice(0, start)}
      <mark className="rounded bg-amber-200 px-0.5 dark:bg-amber-600/60">{text.slice(start, end)}</mark>
      {text.slice(end)}
    </>
  );
}

export default function SearchPage() {
  const { subjects, tags } = useApp();
  const [params, setParams] = useSearchParams();
  const initialQ = params.get('q') ?? '';
  const [input, setInput] = useState(initialQ);
  const [subjectId, setSubjectId] = useState(params.get('subjectId') ?? '');
  const [tagId, setTagId] = useState(params.get('tagId') ?? '');
  const [favorite, setFavorite] = useState(params.get('favorite') === 'true');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [days, setDays] = useState(params.get('days') ?? '');
  const filterCount = [subjectId, tagId, days, favorite].filter(Boolean).length;
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  const q = useDebounce(input, 400);

  useEffect(() => {
    let current = true;
    const run = async () => {
      setFailed(false);
      setLoading(true);
      try {
        const { results } = await searchApi.run({
          q,
          subjectId: subjectId || undefined,
          tagId: tagId || undefined,
          favorite: favorite || undefined,
          days: days ? Number(days) : undefined,
        });
        if (!current) return;
        setHits(results);
        setSearched(true);
        const query = new URLSearchParams();
        for (const [key, value] of Object.entries({ q, days, tagId, subjectId, favorite: favorite ? 'true' : '' })) {
          if (value) query.set(key, value);
        }
        setParams(query, { replace: true });
      } catch {
        if (current) setFailed(true);
      } finally {
        if (current) setLoading(false);
      }
    };
    void run();
    return () => { current = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, subjectId, tagId, favorite, days, retry]);

  return (
    <div className="mx-auto max-w-4xl p-4 sm:p-6">
      <div className="mb-4">
        <PageTitle title="جستجوی سراسری" description="در عنوان، متن، موضوع‌ها و برچسب‌های همهٔ جزوه‌ها جستجو کنید." />
      </div>
      <div className="pn-search-bar mb-4 flex flex-wrap items-center gap-2">
        <CompactSearch
          onClear={() => setInput('')}
          type="search"
          enterKeyHint="search"
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur(); }}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="جستجو در جزوه‌ها…"
          aria-label="عبارت جستجو"
          className="min-w-0 grow min-h-10 rounded-lg bg-transparent px-3 text-sm shadow-ring placeholder:text-ink-400 focus-visible:shadow-focus dark:bg-surface-2 dark:text-ink-100"
        />
        <button type="button" className="flex min-h-11 items-center gap-1 rounded-lg bg-surface-1 px-3 text-sm pn-shadow-input lg:hidden"
          aria-expanded={filtersOpen} aria-controls="search-filters" onClick={() => setFiltersOpen(!filtersOpen)}>
          <Tuning2Icon className="h-4 w-4" aria-hidden="true" />
          فیلتر{filterCount > 0 && <> ({faDigits(filterCount)})</>}
        </button>
        <div id="search-filters" className={`w-full grid-cols-2 items-center gap-2 sm:grid-cols-4 lg:flex lg:w-auto ${filtersOpen ? 'grid' : 'hidden'}`}>
          <Select aria-label="موضوع" value={subjectId} onChange={(e) => setSubjectId(e.target.value)} className="w-auto">
            <option value="">همه موضوعات</option>
            {subjects.map((s) => (
              <option key={s._id} value={s._id}>{s.name}</option>
            ))}
          </Select>
          <Select aria-label="برچسب" value={tagId} onChange={(e) => setTagId(e.target.value)} className="w-auto">
            <option value="">همه برچسب‌ها</option>
            {tags.map((t) => (
              <option key={t._id} value={t._id}>#{t.name}</option>
            ))}
          </Select>
          <Select aria-label="بازهٔ زمانی" value={days} onChange={(e) => setDays(e.target.value)} className="w-auto">
            <option value="">هر زمانی</option>
            <option value="1">۲۴ ساعت اخیر</option>
            <option value="7">هفته اخیر</option>
            <option value="30">ماه اخیر</option>
          </Select>
          <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={favorite}
              onChange={(e) => setFavorite(e.target.checked)}
              className="h-4 w-4 accent-[rgb(var(--pn-accent-600))]"
            />
            فقط علاقه‌مندی
          </label>
          {filterCount > 0 && (
            <button type="button" className="min-h-11 text-sm text-accent-700 dark:text-accent-300"
              onClick={() => { setSubjectId(''); setTagId(''); setDays(''); setFavorite(false); }}>
              پاک کردن فیلترها
            </button>
          )}
        </div>
      </div>

      {loading && <p role="status" className="py-10 text-center text-ink-500 dark:text-ink-400">در حال جستجو…</p>}

      {failed && <p role="alert" className="py-4 text-sm">
        جستجو انجام نشد.
        <button type="button" className="min-h-11 px-3 font-semibold" onClick={() => setRetry(retry + 1)}>تلاش دوباره</button>
      </p>}
      {!failed && !loading && searched && hits.length === 0 && <EmptyState icon="⊕" title="نتیجه‌ای یافت نشد" description="عبارت یا فیلترهای دیگری را امتحان کنید." />}

      <div className="space-y-3">
        {!failed && !loading && hits.map((hit) => {
          const { note, snippet } = hit;
          const subject = typeof note.subjectId === 'object' ? note.subjectId : null;
          return (
            <Link
              key={note._id}
              to={`/editor/${note._id}`}
              className="pn-glass-panel block [overflow-wrap:anywhere] rounded-2xl p-4 shadow-card transition-shadow duration-150 hover:shadow-card-accent-hover"
            >
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-semibold text-ink-900 dark:text-ink-100">{note.title}</h3>
                {subject && <Badge>{subject.name}</Badge>}
                <div className="grow" />
                <span className="text-[0.6875rem] text-ink-400 dark:text-ink-500">{relativeTime(note.updatedAt)}</span>
              </div>
              {snippet && (
                <p className="mt-1.5 text-xs leading-6 text-ink-600 dark:text-ink-300">
                  <Highlighted text={snippet.text} start={snippet.matchStart} end={snippet.matchEnd} />
                </p>
              )}
              {!snippet && <p className="mt-1.5 text-xs text-ink-500 dark:text-ink-400">{note.plainText?.slice(0, 160)}</p>}
              <div className="mt-2 text-[0.6875rem] text-ink-400 dark:text-ink-500">
                {faDigits(note.wordCount)} کلمه
                {hit.matchedIn.includes('metadata') && ' — یافت‌شده از طریق موضوع/برچسب'}
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
