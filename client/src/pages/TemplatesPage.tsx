import { useState, useMemo } from 'react';
import { useApp } from '@/store/AppProvider';
import { PageTitle } from '@/components/ui';
import type { IconComponent } from '@/components/icons';
import { NewNoteModal } from '@/components/notes/NewNoteModal';
import { BodyIcon, BoltIcon, BuildingsIcon, DnaIcon, DocumentTextIcon, FlaskIcon, HeartPulseIcon, MedicalKitIcon, NotebookIcon, RefreshIcon, SquareAcademicCapIcon, StarBoldIcon, TestTubeIcon } from '@/components/icons';

/* Category and template marks come from the Solar icon system — the same
   weight and size rules as the rest of the interface, no glyph characters. */
const CATEGORY_ICONS: Record<string, IconComponent> = {
  'دانشگاهی': SquareAcademicCapIcon,
  'پزشکی': MedicalKitIcon,
  'دبیرستان / دانشگاه': BuildingsIcon,
  'علوم پایه': TestTubeIcon,
  'مرور': RefreshIcon,
};

const TEMPLATE_COLORS: Record<string, { from: string; to: string; icon: IconComponent }> = {
  university: { from: '#171717', to: '#444', icon: SquareAcademicCapIcon },
  medical: { from: '#ff5b4f', to: '#ff8c7a', icon: MedicalKitIcon },
  biology: { from: '#0070f3', to: '#3291ff', icon: DnaIcon },
  physiology: { from: '#0070f3', to: '#7928ca', icon: HeartPulseIcon },
  anatomy: { from: '#7928ca', to: '#a855f7', icon: BodyIcon },
  biochemistry: { from: '#f5a623', to: '#f5c563', icon: FlaskIcon },
  'exam-summary': { from: '#ff5b4f', to: '#f5a623', icon: StarBoldIcon },
  'quick-review': { from: '#0070f3', to: '#0070f3', icon: BoltIcon },
  flashcards: { from: '#7928ca', to: '#de1d8d', icon: NotebookIcon },
};

/* one category mark, resolved through the central mapping */
function CategoryMark({ cat, className }: { cat: string; className?: string }) {
  const Mark = CATEGORY_ICONS[cat] ?? BuildingsIcon;
  return <Mark className={className} aria-hidden="true" />;
}

function TemplatePreview({ template }: { template: { key?: string; name: string; description: string; category: string } }) {
  const colors = TEMPLATE_COLORS[template.key ?? ''] ?? { from: '#999', to: '#ccc', icon: DocumentTextIcon };
  const TemplateMark = colors.icon;
  return (
    <div className="relative h-28 overflow-hidden rounded-t-2xl bg-surface-2 dark:bg-surface-1 p-3">
      <div className="absolute top-0 right-0 left-0 h-[2px]" style={{ background: `linear-gradient(90deg, ${colors.from}, ${colors.to})` }} />
      <div className="mt-2 space-y-1.5">
        <div className="h-2 rounded bg-surface-3" style={{ width: '65%' }} />
        <div className="h-1.5 rounded bg-surface-2" style={{ width: '50%' }} />
        <div className="mt-2 flex gap-2">
          <div className="h-10 flex-1 rounded-md bg-white dark:bg-surface-1 p-1.5" style={{ boxShadow: '0 0 0 1px rgba(0,0,0,0.04)' }}>
            <div className="h-1 rounded bg-surface-2 dark:bg-surface-3" style={{ width: '45%' }} />
            <div className="mt-1 h-1 rounded bg-surface-2 dark:bg-surface-3" style={{ width: '75%' }} />
          </div>
          <div className="h-10 flex-1 rounded-md bg-white dark:bg-surface-1 p-1.5" style={{ boxShadow: '0 0 0 1px rgba(0,0,0,0.04)' }}>
            <div className="h-1 rounded bg-surface-2 dark:bg-surface-3" style={{ width: '40%' }} />
            <div className="mt-1 h-1 rounded bg-surface-2 dark:bg-surface-3" style={{ width: '65%' }} />
          </div>
        </div>
      </div>
      <div className="absolute bottom-2 left-2 flex items-center gap-1 rounded-full bg-white/80 backdrop-blur px-2 py-0.5 text-[0.625rem] font-medium text-ink-600 dark:bg-surface-2/80 dark:text-ink-300" style={{ boxShadow: '0 0 0 1px rgba(0,0,0,0.04)' }}>
        <TemplateMark className="h-3 w-3" aria-hidden="true" />
        {template.category}
      </div>
    </div>
  );
}

export default function TemplatesPage() {
  const { templates } = useApp();
  const [newNote, setNewNote] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>('all');

  const categories = useMemo(() => {
    const cats = new Set(templates.map((t) => t.category));
    return ['all', ...Array.from(cats)];
  }, [templates]);

  const filtered = useMemo(() => {
    if (filter === 'all') return templates;
    return templates.filter((t) => t.category === filter);
  }, [templates, filter]);

  return (
    <div className="mx-auto max-w-4xl p-4 sm:p-6" style={{ animation: 'pn-fade-in 0.15s ease-out' }}>
      {/* the canonical page header (same component + typography as every other
          page) — this page used to be an English, different-sized outlier */}
      <div className="mb-6">
        <PageTitle
          title="فروشگاه قالب‌ها"
          description="با یک ساختار آماده شروع کنید و آن را به دلخواه خودتان تغییر دهید."
        />
      </div>

      {/* Category tabs */}
      <div className="mb-4 flex gap-1.5 overflow-x-auto p-1 sm:flex-wrap">
        {categories.map((cat) => (
          <button
            key={cat}
            aria-pressed={filter === cat}
            type="button"
            onClick={() => setFilter(cat)}
            className={`min-h-11 shrink-0 rounded-lg px-3 py-1.5 text-[0.75rem] font-medium transition-[background,color] duration-100 ${
              /* the selected filter carries the appearance palette, so the
                 chosen theme is visible on the Templates page too */
              filter === cat
                ? 'bg-accent-600/15 text-accent-700 ring-1 ring-accent-600/30 dark:bg-accent-600/25 dark:text-accent-200 dark:ring-accent-600/40'
                : 'bg-surface-2 text-ink-600 hover:bg-surface-3 dark:bg-surface-3 dark:text-ink-300 dark:hover:bg-surface-3'
            }`}
          >
            {cat === 'all' ? 'همه' : (
              <span className="inline-flex items-center gap-1">
                <CategoryMark cat={cat} className="h-3 w-3" />
                {cat}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Template grid */}
      <div className="pn-notes-grid grid gap-3">
        {filtered.map((t) => (
          <button
            key={t._id}
            type="button"
            onClick={() => { setSelectedTemplate(t._id); setNewNote(true); }}
            className="pn-glass-panel group rounded-2xl text-right shadow-card transition-[transform,box-shadow] duration-150 hover:translate-y-[-2px] hover:shadow-card-accent-hover"
          >
            <TemplatePreview template={t} />
            <div className="p-4">                <h3 className="text-[0.875rem] font-semibold text-ink-900 dark:text-white tracking-[-0.01em] group-hover:text-accent-600 dark:group-hover:text-accent-400 transition-[color] duration-100">{t.name}</h3>
              <p className="mt-1 min-h-8 text-[0.75rem] leading-5 text-ink-500 dark:text-ink-400">{t.description}</p>
              <div className="mt-3 flex items-center gap-1.5 text-[0.625rem] text-ink-400 dark:text-ink-500">
                {t.style.fontSize && <span className="rounded bg-surface-2 px-1.5 py-0.5">{t.style.fontSize}pt</span>}
                {t.style.lineHeight && <span className="rounded bg-surface-2 px-1.5 py-0.5">lh {t.style.lineHeight}</span>}
                <span className="rounded bg-accent-600/10 px-1.5 py-0.5 text-accent-700 dark:bg-accent-600/15 dark:text-accent-300">{t.category}</span>
              </div>
            </div>
          </button>
        ))}
      </div>

      {filtered.length === 0 && (
        <div className="py-16 text-center">
          <div className="mb-3 text-[2rem]">○</div>
          <p className="text-[0.8125rem] text-ink-500 dark:text-ink-400">قالبی در این دسته‌بندی یافت نشد.</p>
        </div>
      )}

      <div className="mt-8 rounded-xl bg-surface-2 p-4 dark:bg-surface-1" style={{ boxShadow: '0 0 0 1px rgba(0,0,0,0.06)' }}>
        <h3 className="text-[0.8125rem] font-semibold text-ink-900 dark:text-white">◉ نکته</h3>
        <p className="mt-1 text-[0.75rem] text-ink-500 dark:text-ink-400 leading-5">
          هر قالب شامل بلوک‌های آموزشی، فرمول‌ها و جدول‌های از پیش تنظیم‌شده است. پس از ساخت جزوه از قالب، می‌توانید هر بخش را ویرایش یا حذف کنید. از <kbd className="px-1 py-0.5 bg-surface-2 dark:bg-surface-3 rounded text-[0.625rem] font-medium">/</kbd> برای درج بلوک‌های جدید استفاده کنید.
        </p>
      </div>

      <NewNoteModal open={newNote} onClose={() => { setNewNote(false); setSelectedTemplate(null); }} initialTemplateId={selectedTemplate ?? undefined} />
    </div>
  );
}
