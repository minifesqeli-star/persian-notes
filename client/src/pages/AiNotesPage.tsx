import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AltArrowLeftIcon, AltArrowRightIcon, ArrowRightIcon, BoxIcon, CheckCircleIcon, DangerTriangleIcon, DisketteIcon, DocumentTextIcon, FileSendIcon, FrameIcon, InfoCircleIcon, LayersIcon, LoaderIcon, MagicWand2Icon, PaletteIcon, Pen2Icon, RestartIcon, SettingsMinimalisticIcon, StarsIcon, TextFieldIcon, Tuning2Icon } from '@/components/icons';
import { aiNotesApi } from '@/api/endpoints';
import { VoiceToNoteStudio } from '@/components/ai/VoiceToNoteStudio';
import NoteDesignStage, { initialWizardDesign } from '@/components/ai/NoteDesignStage';
import { useApp } from '@/store/AppProvider';
import { Button, ButtonWithSpinner, Card, Field, PageTitle, Select, Spinner } from '@/components/ui';
import { PageBorder } from '@/components/border/PageBorder';
import { docJsonToHtml } from '@/utils/staticSchema';
import { faDigits } from '@/utils/fa';
import { applyNoteDesignStyle, paginateAiDoc, type LayoutResult, type LayoutWarning } from '@/utils/aiNoteLayout';
import {
  DEFAULT_NOTE_TYPOGRAPHY, resolveNoteEduBlocks, resolveNoteTypography,
} from '@/utils/noteDesignCss';
import { DEFAULT_NOTE_PRESET_ID, designFromPreset, NOTE_PRESETS, notePresetById } from '@/theme/notePresets';
import { mergePreset } from '@/utils/presetMerge';
import { noteContrastWarnings } from '@/utils/designContrast';
import { DOC_FONTS } from '@/theme/fonts';
import { pageContentBounds } from '@/editor/pageCapacity';
import { runningHeadsHtml } from '@/utils/runningHeads';
import { resolvePageGeometry } from '@/utils/pageGeometry';
import { resolvePageLayout } from '@/utils/pageGeometry';
import {
  DEFAULT_BORDER_SETTINGS, type AINoteCapabilities, type AINoteDraft, type AINoteType,
  type BorderSettings, type EduBlocksSettings, type Note, type NoteDesign, type NoteTypographySettings,
  type NoteTypeInfo, type PageKind,
} from '@/types';

/* ════════════════════════════════════════════════════════════════════════
   «ساخت جزوه با هوش مصنوعی» — the multi-page design studio.

   The flow is deliberately explicit:
     متن درس → نوع جزوه → تولید پیش‌نویس → مرور/طراحی صفحه‌ها → تأیید → جزوهٔ واقعی

   Generating a draft NEVER creates a note. The preview renders the EXACT
   TipTap document the server would save, on the SAME A4 sheets (`794×1123`)
   and pageBreak nodes the editor uses. The browser re-packs the document
   with real rendered heights after every layout-affecting design change;
   changing a color NEVER calls the language model.
   ════════════════════════════════════════════════════════════════════════ */

type Phase = 'input' | 'design' | 'generating' | 'preview' | 'editing' | 'done';
type PanelTab = 'preset' | 'typography' | 'boxes' | 'page' | 'block';

interface DocNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: DocNode[];
  text?: string;
  marks?: Array<Record<string, unknown>>;
}

interface PreviewBlock {
  node: DocNode;
  index: number;
  html: string;
}

interface PreviewPage {
  id: string;
  kind: PageKind;
  blocks: PreviewBlock[];
}

const FALLBACK_TYPES: NoteTypeInfo[] = [
  { id: 'full', label: 'جزوه کامل و آموزشی', description: 'همهٔ محتوای آموزشی متن، با سرفصل و تعریف و مثال.' },
  { id: 'exam', label: 'جزوه امتحانی و نکته‌محور', description: 'تعریف‌ها، اعداد و نکته‌هایی که متن بر آن‌ها تأکید کرده.' },
  { id: 'summary', label: 'خلاصه مرور سریع', description: 'فشرده‌ترین شکل همان محتوا با حفظ اعداد و قیدها.' },
  { id: 'flashcards', label: 'فلش‌کارت و پرسش‌وپاسخ', description: 'پرسش‌هایی که پاسخشان فقط در همین متن است.' },
  { id: 'tree', label: 'جزوه ساختاریافته با نمودار درختی', description: 'همان مطالب در قالب سرفصل و شاخه‌های موضوعی.' },
];

const WARNING_TONE: Record<string, { tone: string; icon: 'warn' | 'info' }> = {
  incomplete: { tone: 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200', icon: 'warn' },
  lost_numbers: { tone: 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200', icon: 'warn' },
  lost_terms: { tone: 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200', icon: 'warn' },
  ambiguous_source: { tone: 'bg-sky-50 text-sky-800 dark:bg-sky-950/40 dark:text-sky-200', icon: 'info' },
  suspected_transcription: { tone: 'bg-sky-50 text-sky-800 dark:bg-sky-950/40 dark:text-sky-200', icon: 'info' },
  unsupported_structure: { tone: 'bg-ink-100 text-ink-700 dark:bg-surface-3 dark:text-ink-200', icon: 'info' },
  summary_document: { tone: 'bg-ink-100 text-ink-700 dark:bg-surface-3 dark:text-ink-200', icon: 'info' },
  local_engine: { tone: 'bg-ink-100 text-ink-700 dark:bg-surface-3 dark:text-ink-200', icon: 'info' },
};

const STYLE_ATTRS = ['styleBg', 'styleBorder', 'styleBorderWidth', 'styleBorderStyle', 'styleRadius', 'styleTitle'] as const;
const PAGE_KINDS = ['framed', 'blank', 'notebook', 'cover', 'toc', 'booklet', 'cornell', 'grid', 'exam', 'timeline', 'planner'] as const;
const KIND_LABEL: Record<string, string> = {
  framed: 'قاب‌دار', blank: 'بلنک', notebook: 'نوت‌بوکی', cover: 'جلد', toc: 'فهرست', booklet: 'دفترچه',
  cornell: 'کورنل', grid: 'شبکهٔ مهندسی', exam: 'پاسخ‌نامه',
  timeline: 'خط زمان', planner: 'برنامهٔ هفتگی',
};
const BLOCK_LABEL: Record<string, string> = {
  paragraph: 'پاراگراف', heading: 'تیتر', bulletList: 'فهرست', orderedList: 'فهرست شماره‌دار',
  table: 'جدول', keyTermBlock: 'تعریف/اصطلاح', exampleBlock: 'مثال', calloutBlock: 'کادر آموزشی',
  questionBlock: 'پرسش', formulaBlock: 'فرمول', pageBreak: 'شکست صفحه',
};
const CALLOUT_LABEL: Record<string, string> = {
  definition: 'تعریف', important: 'نکتهٔ مهم', exam: 'نکتهٔ امتحانی', warning: 'توجه', summary: 'خلاصه',
};
const FAMILY_LABEL: Record<string, string> = {
  definition: 'تعریف', important: 'نکته مهم', exam: 'امتحانی', warning: 'هشدار', summary: 'خلاصه',
  example: 'مثال', keyterm: 'اصطلاح', question: 'پرسش', formula: 'فرمول', highlight: 'هایلایت',
};

function WarningRow({ message, code }: { message: string; code: string }) {
  const meta = WARNING_TONE[code] ?? WARNING_TONE.unsupported_structure;
  const Icon = meta.icon === 'warn' ? DangerTriangleIcon : InfoCircleIcon;
  return (
    <li className={`flex items-start gap-2 rounded-lg px-3 py-2 text-[0.75rem] leading-6 ${meta.tone}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </li>
  );
}

function LayoutWarningRow({ warning }: { warning: LayoutWarning }) {
  return <WarningRow message={warning.message} code={warning.code === 'page_limit' ? 'incomplete' : 'unsupported_structure'} />;
}

function nodesOf(doc: Record<string, unknown> | null | undefined): DocNode[] {
  return Array.isArray(doc?.content) ? (doc.content as DocNode[]) : [];
}

function pageKindOf(doc: Record<string, unknown> | null | undefined): PageKind {
  const raw = (doc?.attrs as Record<string, unknown> | undefined)?.pageKind;
  return typeof raw === 'string' && (PAGE_KINDS as readonly string[]).includes(raw) ? (raw as PageKind) : 'framed';
}

/** The studio measures/paginates only the three editable sheet kinds. */
function paginationKindOf(doc: Record<string, unknown> | null | undefined): 'framed' | 'blank' | 'notebook' {
  const kind = pageKindOf(doc);
  return kind === 'blank' || kind === 'notebook' ? kind : 'framed';
}

function markBlockHtml(html: string, index: number, selected: boolean): string {
  if (!html) return '';
  const attrs = ` data-block-index="${index}"${selected ? ' data-pn-selected="true"' : ''}`;
  return html.replace(/^(\s*<[a-zA-Z][\w:-]*)(\s|\/?>)/, `$1${attrs}$2`);
}

function pagesFromDoc(doc: Record<string, unknown> | null, selected: number | null): PreviewPage[] {
  const nodes = nodesOf(doc);
  let kind = pageKindOf(doc);
  let blocks: PreviewBlock[] = [];
  const pages: PreviewPage[] = [];
  const push = () => {
    pages.push({ id: `p${pages.length + 1}`, kind, blocks });
    blocks = [];
  };
  nodes.forEach((node, index) => {
    if (node.type === 'pageBreak') {
      push();
      const nextKind = node.attrs?.kind;
      if (typeof nextKind === 'string' && (PAGE_KINDS as readonly string[]).includes(nextKind)) kind = nextKind as PageKind;
      return;
    }
    if (!node.type) return;
    const html = markBlockHtml(
      docJsonToHtml({ type: 'doc', content: [node as unknown as Record<string, unknown>] }),
      index,
      selected === index,
    );
    blocks.push({ node, index, html });
  });
  push();
  while (pages.length > 1 && pages[pages.length - 1].blocks.length === 0) pages.pop();
  return pages.length ? pages : [{ id: 'p1', kind, blocks: [] }];
}

function blockLabel(node: DocNode | null): string {
  if (!node) return 'بلوک';
  if (node.type === 'calloutBlock') {
    const kind = typeof node.attrs?.kind === 'string' ? node.attrs.kind : 'important';
    return `کادر ${CALLOUT_LABEL[kind] ?? ''}`.trim();
  }
  return BLOCK_LABEL[node.type] ?? node.type;
}

function blockTitle(node: DocNode | null): string {
  if (!node) return '';
  const attrs = node.attrs ?? {};
  const value = attrs.title ?? attrs.term ?? attrs.question;
  return typeof value === 'string' ? value : '';
}

function isEduBlock(node: DocNode | null): boolean {
  return Boolean(node && ['calloutBlock', 'keyTermBlock', 'exampleBlock', 'questionBlock'].includes(node.type));
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

/* ── small design controls ─────────────────────────────────────────────── */

function SliderField({
  label, value, min, max, step = 1, suffix = '', onChange, hint,
}: {
  label: string; value: number; min: number; max: number; step?: number; suffix?: string;
  onChange: (v: number) => void; hint?: string;
}) {
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[0.71875rem] font-medium text-ink-600 dark:text-ink-300">{label}</span>
        <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[0.65625rem] tabular-nums text-ink-500 dark:bg-surface-3 dark:text-ink-300">
          {faDigits(value)}{suffix}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1.5 h-1.5 w-full cursor-pointer accent-accent-600"
        aria-label={label}
      />
      {hint && <p className="mt-0.5 text-[0.625rem] leading-4 text-ink-400">{hint}</p>}
    </div>
  );
}

function ColorField({
  label, value, fallback, onChange, allowEmpty = true,
}: {
  label: string; value: string | undefined; fallback: string; onChange: (v: string) => void; allowEmpty?: boolean;
}) {
  const current = value || fallback;
  return (
    <div className="flex items-center gap-2">
      <input
        type="color"
        value={current}
        onChange={(e) => onChange(e.target.value)}
        className="h-7 w-9 shrink-0 cursor-pointer rounded-md border border-ink-200 bg-white p-0.5 dark:border-ink-700 dark:bg-surface-1"
        aria-label={label}
      />
      <span className="min-w-0 flex-1 truncate text-[0.71875rem] text-ink-600 dark:text-ink-300">{label}</span>
      {allowEmpty && value ? (
        <button
          type="button"
          onClick={() => onChange('')}
          className="text-[0.65625rem] text-ink-400 underline-offset-2 hover:text-ink-700 hover:underline dark:hover:text-ink-200"
        >
          پیش‌فرض
        </button>
      ) : null}
    </div>
  );
}

function CheckField({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-2 text-[0.71875rem] text-ink-600 md:min-h-0 dark:text-ink-300">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="accent-accent-600" />
      {label}
    </label>
  );
}

function SectionTitle({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <h3 className="mb-2 flex items-center gap-1.5 text-[0.75rem] font-bold text-ink-800 dark:text-ink-100">
      {icon}{children}
    </h3>
  );
}

/* ── page ──────────────────────────────────────────────────────────────── */

export default function AINotesPage() {
  const { subjects, settings, saveSettings, toast } = useApp();
  const navigate = useNavigate();

  const [caps, setCaps] = useState<AINoteCapabilities | null>(null);
  const [studioMode, setStudioMode] = useState<'voice' | 'text'>('voice');
  const [phase, setPhase] = useState<Phase>('input');
  const [text, setText] = useState('');
  const [title, setTitle] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [noteType, setNoteType] = useState<AINoteType>('full');
  const [draft, setDraft] = useState<AINoteDraft | null>(null);
  /** the canonical, paginated document being reviewed (view model) */
  const [doc, setDoc] = useState<Record<string, unknown> | null>(null);
  const [draftText, setDraftText] = useState('');
  const [editText, setEditText] = useState('');
  const [design, setDesign] = useState<NoteDesign | null>(null);
  const [layout, setLayout] = useState<LayoutResult | null>(null);
  const [layoutBusy, setLayoutBusy] = useState(false);
  const [fontsReady, setFontsReady] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [panelTab, setPanelTab] = useState<PanelTab>('preset');
  const [pageIndex, setPageIndex] = useState(0);
  const [scale, setScale] = useState(0.72);
  const [error, setError] = useState<string | null>(null);
  const [qaErrors, setQaErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [savingDefault, setSavingDefault] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  /* «ادامهٔ همان جزوه» — a committed note the user keeps feeding with new
     lesson text: the next approval is written into IT, not into a new note */
  const [committedNote, setCommittedNote] = useState<Note | null>(null);
  const [continueNote, setContinueNote] = useState<Note | null>(null);
  const [insertMode, setInsertMode] = useState<'append' | 'replace'>('append');
  /** whether the LAST approval continued an existing note (for the summary) */
  const [lastCommitContinued, setLastCommitContinued] = useState(false);

  const clientTokenRef = useRef<string | null>(null);
  const generationId = useRef(0);
  const [designValid, setDesignValid] = useState(true);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const previewOuterRef = useRef<HTMLDivElement>(null);
  const pageRefs = useRef<Array<HTMLDivElement | null>>([]);
  const importTextRef = useRef<HTMLInputElement>(null);

  const maxChars = caps?.limits.maxInputChars ?? 60_000;
  const noteTypes = caps?.noteTypes?.length ? caps.noteTypes : FALLBACK_TYPES;
  const activeType = noteTypes.find((t) => t.id === noteType) ?? noteTypes[0];
  const activePreset = notePresetById(design?.preset ?? DEFAULT_NOTE_PRESET_ID);
  const viewDoc = layout?.doc ?? doc;
  const viewNodes = nodesOf(viewDoc);
  const selectedNode = selectedIndex != null ? viewNodes[selectedIndex] ?? null : null;
  const pages = useMemo(() => pagesFromDoc(viewDoc, selectedIndex), [viewDoc, selectedIndex]);
  const pageKind = pageKindOf(viewDoc);
  const bounds = pageContentBounds(pageKind);
  /* the real printable capacity of the SELECTED layout — a multi-column page
     holds (writable height × count) before it overflows */
  const previewGeom = useMemo(() => resolvePageGeometry(design, pageKind), [design, pageKind]);
  const contentCapacity = useMemo(
    () => (design?.layout ? previewGeom.writable.height * previewGeom.columns.count : bounds.height),
    [design, previewGeom, bounds.height],
  );
  const hasOverflow = Boolean(
    layout && (
      layout.warnings.some((w) => w.code === 'oversized_block' || w.code === 'page_limit') ||
      layout.pageHeights.some((h) => h > contentCapacity + 2)
    )
  );
  const borderSettings = useMemo<BorderSettings>(
    () => ({ ...DEFAULT_BORDER_SETTINGS, ...(design?.border ?? settings?.border ?? {}) }),
    [design?.border, settings?.border],
  );

  useEffect(() => {
    let cancelled = false;
    aiNotesApi.capabilities().then((c) => { if (!cancelled) setCaps(c); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let mounted = true;
    const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
    if (!fonts?.ready) { setFontsReady(true); return () => { mounted = false; }; }
    void fonts.ready.then(() => { if (mounted) setFontsReady(true); }).catch(() => { if (mounted) setFontsReady(true); });
    return () => { mounted = false; };
  }, []);

  /* an honest clock while a long generation runs */
  useEffect(() => {
    if (phase !== 'generating') return;
    const started = Date.now();
    setElapsed(0);
    const timer = window.setInterval(() => setElapsed(Math.round((Date.now() - started) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, [phase]);

  /* preview scale follows the available column width; the sheet keeps a real
     fixed 794×1123 box underneath, so overflow cannot stretch the preview */
  useEffect(() => {
    const el = previewOuterRef.current;
    if (!el) return;
    const measure = () => setScale(clamp((el.clientWidth - 8) / previewGeom.widthPx, 0.3, 1));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [phase, Boolean(draft), previewGeom.widthPx]);

  /* color-only changes must be instant and must NOT re-measure/re-pack */
  useEffect(() => {
    if (design && studioMode === 'text') applyNoteDesignStyle(design);
  }, [design, studioMode]);

  /* Layout-affecting fields only. Colors are deliberately excluded: changing
     an accent/fill/border color cannot change a line break and therefore
     never triggers a pagination pass (and never touches the LLM). */
  const layoutKey = useMemo(() => {
    const t = design?.typography;
    const e = design?.eduBlocks;
    return JSON.stringify({
      typography: t ? {
        fontFamily: t.fontFamily, fontSize: t.fontSize, lineHeight: t.lineHeight,
        paragraphSpacing: t.paragraphSpacing, headingSpacing: t.headingSpacing, density: t.density,
        h1Scale: t.h1Scale, h2Scale: t.h2Scale, h3Scale: t.h3Scale,
      } : null,
      edu: e ? {
        base: e.base, borderWidth: e.borderWidth, borderStyle: e.borderStyle, radius: e.radius,
        padding: e.padding, shadow: e.shadow, accentBar: e.accentBar, titleBar: e.titleBar,
        titleWeight: e.titleWeight, titleSize: e.titleSize, iconsVisible: e.iconsVisible, tint: e.tint,
      } : null,
      /* Phase 4.4 — page structure changes the printable box, so it MUST
         trigger a real re-measure (never a fake CSS-only preview) */
      layout: design?.layout ?? null,
    });
  }, [design]);

  /* the real measurement pass: run after fonts settle and after every change
     that can alter block heights */
  useEffect(() => {
    if (studioMode !== 'text') return;
    if (!doc) { setLayout(null); setLayoutBusy(false); return; }
    let cancelled = false;
    setLayoutBusy(true);
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      try {
        const result = paginateAiDoc(doc, {
          design,
          pageKind: paginationKindOf(doc),
          maxPages: 200,
        });
        if (cancelled) return;
        setLayout(result);
        setLayoutBusy(false);
        setPageIndex((i) => Math.min(i, Math.max(0, result.pageCount - 1)));
      } catch (e) {
        if (cancelled) return;
        setLayoutBusy(false);
        setError(`چیدمان صفحه‌ها اندازه‌گیری نشد: ${(e as Error).message}`);
      }
    }, 140);
    return () => { cancelled = true; window.clearTimeout(timer); };
    // `layoutKey` deliberately captures only layout-affecting design fields
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, layoutKey, fontsReady, studioMode]);

  const charCount = text.length;
  const wordCount = useMemo(() => text.split(/\s+/).filter(Boolean).length, [text]);

  const pickInitialDesign = useCallback((): NoteDesign => {
    const saved = settings?.ai?.defaultNoteDesign;
    if (saved && typeof saved === 'object' && Object.keys(saved).length > 0) return saved as NoteDesign;
    return designFromPreset(DEFAULT_NOTE_PRESET_ID);
  }, [settings?.ai?.defaultNoteDesign]);

  /** enter the dedicated design stage (both input modes converge here) */
  const goDesign = useCallback(() => {
    if (!text.trim()) { setError('اول متن درس را وارد کنید.'); return; }
    if (text.length > maxChars) { setError(`متن از سقف ${maxChars} نویسه بلندتر است.`); return; }
    setError(null);
    setDesign((d) => d ?? initialWizardDesign(pickInitialDesign()));
    setPhase('design');
  }, [text, maxChars, pickInitialDesign]);

  const generate = useCallback(async (preserveExisting = false) => {
    if (!text.trim()) { setError('اول متن درس را وارد کنید.'); return; }
    if (!design || !designValid) return;
    const previousDraft = preserveExisting ? draft : null;
    setError(null);
    setQaErrors([]);
    if (!previousDraft) {
      setDraft(null);
      setDoc(null);
      setLayout(null);
    }
    setSelectedIndex(null);
    setPageIndex(0);
    setLayoutBusy(false);
    const requestId = ++generationId.current;
    setPhase('generating');
    try {
      const res = await aiNotesApi.generate({
        noteDesign: design,
        text,
        noteType,
        ...(title.trim() ? { title: title.trim() } : {}),
      });
      if (requestId !== generationId.current) {
        void aiNotesApi.discard(res.draft.id).catch(() => undefined);
        return;
      }
      setDraft(res.draft);
      setDraftText(res.draftText);
      setDoc(res.doc);
      setLayout(null);
      setEditText(res.draftText);
      clientTokenRef.current = `${res.draft.id}-${Date.now().toString(36)}`;
      setPhase('preview');
      if (previousDraft && previousDraft.id !== res.draft.id && !previousDraft.committedNoteId) {
        void aiNotesApi.discard(previousDraft.id).catch(() => undefined);
      }
      if (res.providerSource === 'user') toast('پیش‌نویس با کلید شخصی شما ساخته شد.', 'success');
    } catch (e) {
      if (requestId !== generationId.current) return;
      setError((e as Error).message);
      /* a failed regeneration must not throw away the preview the user was
         already reviewing; restore it instead of falling back to the form */
      setPhase(previousDraft ? 'preview' : 'design');
    }
  }, [text, noteType, title, design, designValid, toast, draft]);

  const revise = useCallback(async () => {
    if (!draft) return;
    setBusy(true);
    setError(null);
    try {
      const res = await aiNotesApi.revise({ draftId: draft.id, text: editText });
      setDraft(res.draft);
      setDraftText(res.draftText);
      setDoc(res.doc);
      setLayout(null);
      setSelectedIndex(null);
      setPageIndex(0);
      setQaErrors(res.errors);
      setPhase('preview');
      if (res.errors.length) toast('ویرایش ذخیره شد، اما بازبینی هشدار دارد.', 'warning');
      else toast('پیش‌نویس ویرایش شد؛ دوباره صفحه‌بندی می‌شود.', 'success');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }, [draft, editText, toast]);

  const commit = useCallback(async () => {
    if (!draft) return;
    if (!layout || layoutBusy) {
      setError('تا پایان بازچینش صفحه‌ها صبر کنید؛ هیچ صفحه‌ای نباید سرریز شود.');
      return;
    }
    if (hasOverflow) {
      setError('یک یا چند صفحه از محدودهٔ A4 بیرون می‌زند. اندازهٔ قلم/فاصله‌ها را کم کنید یا متن را کوتاه‌تر کنید و دوباره بررسی کنید.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (continueNote && insertMode === 'replace') {
        const proceed = window.confirm(
          'با این کار صفحه‌های فعلی این جزوه با محتوای جدید جایگزین می‌شوند (قبل از تغییر، یک نسخهٔ پشتیبان ساخته می‌شود و در تاریخخانه قابل بازگردانی است). ادامه می‌دهید؟'
        );
        if (!proceed) return;
      }
      const res = await aiNotesApi.commit({
        draftId: draft.id,
        title: draft.title,
        subjectId: subjectId || null,
        ...(clientTokenRef.current ? { clientToken: clientTokenRef.current } : {}),
        doc: layout.doc,
        noteDesign: design ? (design as unknown as Record<string, unknown>) : null,
        /* «ادامهٔ همان جزوه» — the server writes into the existing note */
        ...(continueNote ? { noteId: continueNote._id, mode: insertMode } : {}),
      });
      toast(
        continueNote
          ? 'متن جدید در همان جزوه اعمال شد؛ می‌توانید دوباره ادامه دهید یا در ویرایشگر باز کنید.'
          : 'جزوه ساخته شد — از این پس یک جزوهٔ معمولی و قابل ویرایش است.',
        'success'
      );
      /* stay HERE: the user decides between the editor and another round on
         the same note — the old auto-navigation removed that choice */
      setCommittedNote(res.note);
      setContinueNote(res.note);
      setInsertMode('append');
      setLastCommitContinued(Boolean(continueNote));
      setPhase('done');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }, [draft, subjectId, layout, layoutBusy, hasOverflow, design, continueNote, insertMode, toast]);

  const hasBlockOverrides = useMemo(
    () => viewNodes.some((n) => Boolean(n.attrs && STYLE_ATTRS.some((k) => n.attrs?.[k] !== undefined))),
    [viewNodes],
  );

  const regenerate = useCallback(() => {
    if (!draft) return;
    if (draft.edited && !window.confirm('پیش‌نویس را ویرایش کرده‌اید. تولید مجدد، این ویرایش‌ها را کنار می‌گذارد. ادامه می‌دهید؟')) return;
    if (hasBlockOverrides && !window.confirm('برای بعضی کادرها تنظیم ظاهری جداگانه گذاشته‌اید. تولید مجدد این تنظیمات را کنار می‌گذارد (طراحی کلی حفظ می‌شود). ادامه می‌دهید؟')) return;
    void generate(true);
  }, [draft, hasBlockOverrides, generate]);

  const backToInput = useCallback(() => {
    setPhase('input');
    setError(null);
  }, []);

  /* ── «ادامهٔ همان جزوه» — keep working on the note that was just created ── */
  const resetDraftState = useCallback(() => {
    setDraft(null);
    setDoc(null);
    setLayout(null);
    setDraftText('');
    setEditText('');
    setSelectedIndex(null);
    setPageIndex(0);
    setQaErrors([]);
    setBusy(false);
    clientTokenRef.current = null;
  }, []);

  const startContinue = useCallback(() => {
    if (!committedNote) return;
    setContinueNote(committedNote);
    setInsertMode('append');
    resetDraftState();
    setError(null);
    setPhase('input');
  }, [committedNote, resetDraftState]);

  const stopContinue = useCallback(() => {
    setContinueNote(null);
    setCommittedNote(null);
    setInsertMode('append');
    resetDraftState();
    setError(null);
    setPhase('input');
  }, [resetDraftState]);

  const openInEditor = useCallback(() => {
    if (!committedNote) return;
    navigate(`/editor/${committedNote._id}`);
  }, [committedNote, navigate]);

  /** bring a plain-text/markdown file INTO the source box (append, so a
   *  half-typed lesson is never silently overwritten) */
  const importTextFile = useCallback(async (file: File) => {
    if (file.size > 2_000_000) {
      setError('فایل متنی بزرگ‌تر از ۲ مگابایت پشتیبانی نمی‌شود.');
      return;
    }
    try {
      const raw = await file.text();
      const cleaned = raw.replace(/\r\n/g, '\n').trim();
      if (!cleaned) {
        setError(`فایل «${file.name}» متنی برای ساخت جزوه ندارد.`);
        return;
      }
      setError(null);
      setText((prev) => (prev.trim() ? `${prev.replace(/\s+$/, '')}\n\n${cleaned}` : cleaned));
      toast(`متن فایل «${file.name}» به جعبهٔ متن درس اضافه شد.`, 'success');
    } catch {
      setError(`فایل «${file.name}» خوانده نشد.`);
    }
  }, [toast]);

  const cancel = useCallback(() => {
    generationId.current++;
    const id = draft?.id;
    if (id && !draft?.committedNoteId) void aiNotesApi.discard(id).catch(() => undefined);
    setDraft(null);
    setDoc(null);
    setLayout(null);
    setDraftText('');
    setEditText('');
    if (phase !== 'generating') setDesign(null);
    setSelectedIndex(null);
    setPageIndex(0);
    setQaErrors([]);
    setError(null);
    setPhase('input');
    clientTokenRef.current = null;
  }, [draft, phase]);

  const applyPreset = useCallback((id: string) => {
    const result = mergePreset(design, designFromPreset(id));
    setDesign(result.design);
    setPanelTab('preset');
    const p = notePresetById(id);
    const kept = result.kept.length;
    toast(
      kept
        ? `پریست «${p.label}» اعمال شد؛ ${kept} مقدار دستی یا قفل‌شده دست‌نخورده ماند.`
        : `پریست «${p.label}» اعمال شد.`,
      'success',
    );
  }, [design, toast]);

  const patchTypography = useCallback((patch: Partial<NoteTypographySettings>) => {
    setDesign((d) => {
      const base = d ?? designFromPreset(DEFAULT_NOTE_PRESET_ID);
      return { ...base, typography: { ...resolveNoteTypography(base), ...patch } };
    });
  }, []);

  const patchEdu = useCallback((patch: Partial<EduBlocksSettings>) => {
    setDesign((d) => {
      const base = d ?? designFromPreset(DEFAULT_NOTE_PRESET_ID);
      return { ...base, eduBlocks: { ...resolveNoteEduBlocks(base), ...patch } };
    });
  }, []);

  const patchBorder = useCallback((patch: Partial<BorderSettings>) => {
    setDesign((d) => {
      const base = d ?? designFromPreset(DEFAULT_NOTE_PRESET_ID);
      return { ...base, border: { ...DEFAULT_BORDER_SETTINGS, ...(base.border ?? {}), ...patch } };
    });
  }, []);

  const setPageKind = useCallback((kind: PageKind) => {
    const current = layout?.doc ?? doc;
    if (!current) return;
    const nodes = nodesOf(current).map((n) =>
      n.type === 'pageBreak' ? { ...n, attrs: { ...(n.attrs ?? {}), kind } } : n,
    );
    const next = { ...current, attrs: { ...((current.attrs as Record<string, unknown>) ?? {}), pageKind: kind }, content: nodes };
    setDoc(next);
    setLayout((prev) => (prev ? { ...prev, doc: next } : prev));
    setLayoutBusy(true);
  }, [doc, layout?.doc]);

  const patchSelectedNode = useCallback((patch: Record<string, unknown> | null) => {
    if (selectedIndex == null) return;
    const current = layout?.doc ?? doc;
    if (!current) return;
    const nodes = [...nodesOf(current)];
    const node = nodes[selectedIndex];
    if (!node || node.type === 'pageBreak') return;
    const attrs: Record<string, unknown> = { ...(node.attrs ?? {}) };
    if (patch === null) {
      for (const key of STYLE_ATTRS) delete attrs[key];
    } else {
      for (const [key, value] of Object.entries(patch)) {
        if (value === undefined || value === '') delete attrs[key];
        else attrs[key] = value;
      }
    }
    const nextNode: DocNode = { ...node };
    if (Object.keys(attrs).length) nextNode.attrs = attrs;
    else delete nextNode.attrs;
    nodes[selectedIndex] = nextNode;
    const next = { ...current, content: nodes };
    setDoc(next);
    setLayout((prev) => (prev ? { ...prev, doc: next } : prev));
    setLayoutBusy(true);
  }, [doc, layout?.doc, selectedIndex]);

  const saveDefaultDesign = useCallback(async () => {
    if (!design) return;
    setSavingDefault(true);
    try {
      await saveSettings({
        ai: {
          autoVersionBeforeAI: settings?.ai.autoVersionBeforeAI ?? true,
          defaultNoteDesign: design,
        },
      });
      toast('این طراحی برای پیش‌نویس‌های بعدی ذخیره شد.', 'success');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setSavingDefault(false);
    }
  }, [design, saveSettings, settings?.ai.autoVersionBeforeAI, toast]);

  const goToPage = useCallback((next: number) => {
    const clamped = clamp(next, 0, Math.max(0, pages.length - 1));
    setPageIndex(clamped);
    window.requestAnimationFrame(() => pageRefs.current[clamped]?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  }, [pages.length]);

  const handlePreviewClick = useCallback((event: React.MouseEvent<HTMLDivElement>) => {
    const target = (event.target as HTMLElement).closest('[data-block-index]') as HTMLElement | null;
    if (!target) return;
    const index = Number(target.dataset.blockIndex);
    if (!Number.isInteger(index)) return;
    setSelectedIndex(index);
    setPanelTab('block');
  }, []);

  const selectedEdu = isEduBlock(selectedNode);
  const edu = resolveNoteEduBlocks(design);
  const typography = resolveNoteTypography(design);
  const contrastWarnings = useMemo(() => noteContrastWarnings(design), [design]);

  return (
    <div className="mx-auto max-w-[1420px] p-4 sm:p-6" style={{ animation: 'pn-fade-in 0.15s ease-out' }}>
      <style>{`
        [data-pn-selected="true"] { outline: 2px dashed var(--pn-note-accent, #0070f3); outline-offset: 3px; border-radius: 3px; }
        .pn-ai-page-shell { position: relative; margin: 0 auto 14px; }
        .pn-ai-sheet { position: absolute; right: 0; top: 0; transform-origin: top right; }
      `}</style>

      <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-ink-900 dark:text-ink-100">
            ساخت جزوه با هوش مصنوعی
          </h1>
          <p className="mt-0.5 text-[0.78rem] text-ink-500 dark:text-ink-400">
            از فایل صوتی یا متن درس، جزوهٔ مرتب و آمادهٔ ویرایش بسازید.
          </p>
        </div>
        <div className="flex items-center gap-1 rounded-xl bg-surface-2 p-1 dark:bg-surface-3">
          <button
            type="button"
            disabled={voiceBusy || phase === 'generating'}
            onClick={() => setStudioMode('voice')}
            className={`rounded-lg px-3.5 py-1.5 text-[0.78rem] font-bold transition ${
              studioMode === 'voice'
                ? 'bg-white text-ink-900 shadow-sm dark:bg-surface-1 dark:text-white'
                : 'text-ink-500 hover:text-ink-800 dark:text-ink-300'
            }`}
          >
            از صدا (ویس)
          </button>
          <button
            type="button"
            disabled={voiceBusy || phase === 'generating'}
            onClick={() => setStudioMode('text')}
            className={`rounded-lg px-3.5 py-1.5 text-[0.78rem] font-bold transition ${
              studioMode === 'text'
                ? 'bg-white text-ink-900 shadow-sm dark:bg-surface-1 dark:text-white'
                : 'text-ink-500 hover:text-ink-800 dark:text-ink-300'
            }`}
          >
            از متن یا موضوع
          </button>
        </div>
      </header>

      <div hidden={studioMode !== 'voice'}>
        <VoiceToNoteStudio active={studioMode === 'voice'} onBusyChange={setVoiceBusy} />
      </div>
      <div hidden={studioMode !== 'text'}>

      <ol className="mb-5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.71875rem] text-ink-400">
        {[
          { id: 'input', label: '۱. متن و نوع جزوه' },
          { id: 'design', label: '۲. طراحی و ظاهر' },
          { id: 'generating', label: '۳. تولید پیش‌نویس' },
          { id: 'preview', label: '۴. تأیید و ساخت جزوه' },
        ].map((step) => {
          const active = phase === step.id || (step.id === 'preview' && phase === 'editing');
          return (
            <li key={step.id} aria-current={active ? 'step' : undefined} className="flex items-center gap-2">
              <span className={active ? 'font-semibold text-ink-800 dark:text-ink-100' : ''}>{step.label}</span>
              <span aria-hidden="true" className="text-ink-300">—</span>
            </li>
          );
        })}
      </ol>

      {error && (
        <p role="alert" className="mb-4 rounded-xl bg-red-50 px-3.5 py-2.5 text-[0.78125rem] leading-6 text-red-700 dark:bg-red-950/50 dark:text-red-200">
          {error}
        </p>
      )}

      {caps?.reason && caps.providerSource !== 'user' && phase === 'input' && (
        <p className="mb-4 flex items-start gap-2 rounded-xl bg-sky-50 px-3.5 py-2.5 text-[0.71875rem] leading-6 text-sky-800 dark:bg-sky-950/40 dark:text-sky-200">
          <InfoCircleIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          {caps.reason}
        </p>
      )}

      {/* ── 1. input ───────────────────────────────────────────────────── */}
      {phase === 'input' && (
        <div className="space-y-4">
          {continueNote && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-accent-600/10 px-3.5 py-2.5 pn-shadow-border">
              <p className="text-[0.71875rem] leading-6 text-ink-700 dark:text-ink-200">
                <strong className="font-semibold">ادامهٔ جزوهٔ «{continueNote.title}»:</strong>{' '}
                متن درس بعدی را وارد کنید یا از فایل ایمپورت کنید؛ بعد از تولید، ویرایش با هوش مصنوعی و تأیید،
                همین متن به همان جزوه اضافه می‌شود (یا با انتخاب شما صفحه‌های فعلی‌اش را جایگزین می‌کند).
              </p>
              <Button variant="secondary" size="sm" onClick={stopContinue}>خروج از حالت ادامه</Button>
            </div>
          )}
          <Card>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-[0.78125rem] font-medium text-ink-700 dark:text-ink-300">عنوان جزوه</span>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="مثلاً: فیزیولوژی قلب — سیکل قلبی"
                  autoComplete="off"
                  className="w-full min-h-10 rounded-lg bg-white px-3 text-sm pn-shadow-input placeholder:text-gray-400 dark:bg-surface-1 dark:text-gray-200"
                />
                <span className="mt-1 block text-[0.6875rem] text-ink-400">خالی بگذارید تا از خودِ متن پیشنهاد شود.</span>
              </label>
              <Select label="موضوع" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
                <option value="">بدون موضوع</option>
                {subjects.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
              </Select>
            </div>

            <div className="mt-4">
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[0.78125rem] font-medium text-ink-700 dark:text-ink-300">متن درس</span>
                <input
                  ref={importTextRef}
                  type="file"
                  accept=".txt,.md,.markdown,.csv,text/plain,text/markdown,text/csv"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) void importTextFile(file);
                  }}
                />
                <button
                  type="button"
                  onClick={() => importTextRef.current?.click()}
                  className="inline-flex min-h-7 items-center gap-1.5 rounded-lg px-2 text-[0.6875rem] font-medium text-ink-600 pn-shadow-border transition hover:bg-surface-2 dark:text-ink-300 dark:hover:bg-surface-3"
                >
                  <FileSendIcon className="h-4 w-4" aria-hidden="true" /> ایمپورت متن از فایل
                </button>
              </div>
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="متن جزوه، تایپ‌شده، رونویسی کلاس یا هر متن درسی را این‌جا بچسبانید…"
                rows={12}
                spellCheck={false}
                className="w-full resize-y rounded-xl bg-white p-3 text-[0.84375rem] leading-7 pn-shadow-input focus-visible:outline-none placeholder:text-gray-400 dark:bg-surface-1 dark:text-gray-200"
              />
              <span className="mt-1 flex items-center justify-between text-[0.6875rem] text-ink-400">
                <span>{faDigits(wordCount)} کلمه — {faDigits(charCount)} نویسه</span>
                <span className={charCount > maxChars ? 'text-red-600 dark:text-red-400' : ''}>سقف {faDigits(maxChars)} نویسه</span>
              </span>
            </div>
          </Card>

          <Card>
            <fieldset>
              <legend className="mb-2 text-[0.78125rem] font-medium text-ink-700 dark:text-ink-300">نوع خروجی</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {noteTypes.map((t) => {
                  const selected = t.id === noteType;
                  return (
                    <label
                      key={t.id}
                      className={`flex cursor-pointer items-start gap-2.5 rounded-xl px-3 py-2.5 text-[0.75rem] leading-5 transition-colors ${
                        selected
                          ? 'bg-accent-600/10 pn-shadow-border text-ink-900 dark:text-ink-100'
                          : 'bg-surface-2 text-ink-600 hover:bg-surface-3 dark:bg-surface-2 dark:text-ink-300'
                      }`}
                    >
                      <input type="radio" name="ai-note-type" className="mt-0.5" value={t.id} checked={selected} onChange={() => setNoteType(t.id)} />
                      <span>
                        <span className="block font-semibold">{t.label}</span>
                        <span className="block text-[0.71875rem] text-ink-500 dark:text-ink-400">{t.description}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-ink-100 pt-3.5 dark:border-ink-800">
              <p className="max-w-xl text-[0.71875rem] leading-6 text-ink-500 dark:text-ink-400">
                <strong className="font-semibold text-ink-700 dark:text-ink-200">وفاداری به منبع:</strong>{' '}
                هیچ اطلاعات علمی، عدد یا تعریفی از بیرون متن اضافه نمی‌شود؛ جمله‌های مبهم هم بدون «اصلاح» حفظ می‌شوند.
              </p>
              <ButtonWithSpinner loading={false} disabled={charCount === 0 || charCount > maxChars} onClick={goDesign}>
                <PaletteIcon className="h-4 w-4" aria-hidden="true" />
                ادامه: طراحی و ظاهر
              </ButtonWithSpinner>
            </div>
          </Card>

          {caps && !caps.aiAvailable && (
            <p className="rounded-xl bg-surface-2 px-3.5 py-2.5 text-[0.71875rem] leading-6 text-ink-500 dark:bg-surface-2 dark:text-ink-400">
              سرویس هوش مصنوعی برای این حساب فعال نیست؛ پیش‌نویس‌ها با موتور ساختاری داخلی ساخته می‌شوند: ساختار، تیتر و
              جداسازی مطالب انجام می‌شود و جمله‌ها دست‌نخورده می‌مانند. برای استفاده از مدل زبانی، در{' '}
              <Link to="/settings?tab=ai" className="font-semibold text-accent-700 underline-offset-2 hover:underline dark:text-accent-300">
                تنظیمات هوش مصنوعی
              </Link>{' '}
              کلید شخصی خود را ذخیره کنید.
            </p>
          )}
        </div>
      )}

      {/* ── 1b. design stage — the shared configuration step ───────────── */}
      {phase === 'design' && design && (
        <div className="space-y-4">
          <Card>
            <h2 className="text-[0.9375rem] font-bold text-ink-900 dark:text-ink-100">طراحی و ظاهر جزوه</h2>
            <p className="mt-1 text-[0.75rem] leading-6 text-ink-500 dark:text-ink-400">
              ظاهر و ساختار جزوه‌ات را قبل از تولید مشخص کن. این تنظیمات پس از تولید هم در ویرایشگر می‌مانند.
            </p>
          </Card>

          <Card>
            <NoteDesignStage design={design} onChange={setDesign} onValidityChange={setDesignValid} pageKind="framed" />
          </Card>

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-[0.71875rem] leading-6 text-ink-600 dark:text-ink-300">
                <p className="font-semibold text-ink-800 dark:text-ink-100">
                  خلاصه: {notePresetById(design.preset).label} · {resolvePageLayout(design).size.preset === 'custom' ? 'سفارشی' : resolvePageLayout(design).size.preset}
                  {' · '}{resolvePageLayout(design).orientation === 'landscape' ? 'افقی' : 'عمودی'}
                  {' · '}{faDigits(resolvePageLayout(design).columns.count)} ستون
                </p>
                <p className="mt-0.5 text-ink-500 dark:text-ink-400">
                  نوع جزوه: {activeType?.label} · {faDigits(wordCount)} کلمه از متن شما
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" onClick={() => setPhase('input')}>
                  <ArrowRightIcon className="h-4 w-4" aria-hidden="true" /> بازگشت به متن
                </Button>
                <ButtonWithSpinner loading={false} disabled={!designValid} onClick={() => void generate()}>
                  <MagicWand2Icon className="h-4 w-4" aria-hidden="true" />
                  تأیید و تولید پیش‌نویس
                </ButtonWithSpinner>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* ── 2. generating ──────────────────────────────────────────────── */}
      {phase === 'generating' && (
        <Card>
          <div className="flex flex-col items-center gap-3 py-14 text-center">
            <Spinner className="h-6 w-6 text-accent-600" />
            <p className="text-sm font-medium text-ink-800 dark:text-ink-100">در حال ساخت پیش‌نویس…</p>
            <p className="max-w-md text-[0.75rem] leading-6 text-ink-500 dark:text-ink-400">
              متن تحلیل، سرفصل‌بندی و سپس بازبینی می‌شود. متن‌های بلند ممکن است تا یک دقیقه طول بکشند.
              {elapsed > 0 && <span className="mt-1 block">{faDigits(elapsed)} ثانیه</span>}
            </p>
            <Button variant="secondary" size="sm" onClick={cancel}>لغو</Button>
          </div>
        </Card>
      )}

      {/* ── 3. preview / design studio ─────────────────────────────────── */}
      {draft && (phase === 'preview' || phase === 'editing') && (
        <div className="space-y-4">
          <Card>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="truncate text-[0.9375rem] font-bold text-ink-900 dark:text-ink-100">{draft.title}</h2>
                <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.71875rem] text-ink-500 dark:text-ink-400">
                  <span className="inline-flex items-center gap-1"><DocumentTextIcon className="h-3.5 w-3.5" /> {activeType?.label}</span>
                  <span aria-hidden="true">•</span>
                  <span>{faDigits(draft.sections.length)} بخش</span>
                  <span aria-hidden="true">•</span>
                  <span>{draft.provider === 'openai-compatible' ? 'سرویس هوش مصنوعی' : 'موتور ساختاری داخلی'}</span>
                  {draft.partial && (<><span aria-hidden="true">•</span><span className="text-amber-700 dark:text-amber-300">ناتمام</span></>)}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {phase === 'preview' ? (
                  <>
                    <Button variant="secondary" size="sm" onClick={() => setPhase('editing')}>
                      <Pen2Icon className="h-4 w-4" aria-hidden="true" /> ویرایش متن پیش‌نویس
                    </Button>
                    <Button variant="secondary" size="sm" onClick={regenerate}>
                      <RestartIcon className="h-4 w-4" aria-hidden="true" /> تولید مجدد
                    </Button>
                    <Button size="sm" onClick={backToInput}>
                      <ArrowRightIcon className="h-4 w-4" aria-hidden="true" /> بازگشت به متن ورودی
                    </Button>
                  </>
                ) : (
                  <>
                    <Button variant="secondary" size="sm" onClick={() => setPhase('preview')} disabled={busy}>انصراف از ویرایش</Button>
                    <ButtonWithSpinner loading={busy} onClick={() => void revise()}>ذخیرهٔ ویرایش</ButtonWithSpinner>
                  </>
                )}
              </div>
            </div>

            {(draft.partial || draft.progress.total > 1) && (
              <p className="mt-3 rounded-lg bg-surface-2 px-3 py-2 text-[0.71875rem] text-ink-600 dark:bg-surface-3 dark:text-ink-300">
                پیشرفت تولید: {faDigits(draft.progress.done)} از {faDigits(draft.progress.total)} بخش متن پردازش شد.
              </p>
            )}

            {qaErrors.length > 0 && (
              <ul className="mt-3 space-y-1.5">{qaErrors.map((e) => <WarningRow key={e} message={e} code="incomplete" />)}</ul>
            )}
            {draft.warnings.length > 0 && (
              <ul className="mt-3 space-y-1.5">{draft.warnings.map((w, i) => <WarningRow key={`${w.code}-${i}`} message={w.message} code={w.code} />)}</ul>
            )}
          </Card>

          {phase === 'editing' ? (
            <Card>
              <label className="block">
                <span className="mb-1.5 block text-[0.78125rem] font-medium text-ink-700 dark:text-ink-300">ویرایش پیش‌نویس (ساختار متنی ساده)</span>
                <textarea
                  value={editText}
                  onChange={(e) => setEditText(e.target.value)}
                  rows={24}
                  spellCheck={false}
                  dir="rtl"
                  className="w-full resize-y rounded-xl bg-white p-3 font-mono text-[0.78125rem] leading-7 pn-shadow-input focus-visible:outline-none dark:bg-surface-1 dark:text-gray-200"
                />
              </label>
              <p className="mt-2 rounded-lg bg-surface-2 px-3 py-2 text-[0.71875rem] leading-6 text-ink-600 dark:bg-surface-3 dark:text-ink-300">
                راهنما: <code>#</code> سرفصل، <code>##</code> زیرعنوان، <code>-</code> فهرست، <code>1)</code> فهرست شماره‌دار،{' '}
                <code>&gt; نکته امتحانی:</code> کادر تأکید، <code>:: اصطلاح :: توضیح</code> تعریف، <code>مثال:</code> مثال،{' '}
                <code>| ستون | ستون |</code> جدول، <code>پرسش:</code> و <code>پاسخ:</code>، <code>$$ فرمول $$</code>.
                متن ورودی اصلی شما دست‌نخورده می‌ماند.
              </p>
            </Card>
          ) : (
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
              {/* preview column */}
              <div className="min-w-0" ref={previewOuterRef}>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-2 px-3 py-2 dark:bg-surface-2">
                  <div className="flex items-center gap-1.5 text-[0.71875rem] text-ink-600 dark:text-ink-300">
                    <button type="button" onClick={() => goToPage(pageIndex - 1)} disabled={pageIndex <= 0}
                      className="rounded-md p-1 hover:bg-surface-3 disabled:opacity-30" aria-label="صفحهٔ قبل">
                      <AltArrowRightIcon className="h-4 w-4" />
                    </button>
                    <span>صفحهٔ {faDigits(pageIndex + 1)} از {faDigits(pages.length)}</span>
                    <button type="button" onClick={() => goToPage(pageIndex + 1)} disabled={pageIndex >= pages.length - 1}
                      className="rounded-md p-1 hover:bg-surface-3 disabled:opacity-30" aria-label="صفحهٔ بعد">
                      <AltArrowLeftIcon className="h-4 w-4" />
                    </button>
                    <Select
                      value={String(pageIndex)}
                      onChange={(e) => goToPage(Number(e.target.value))}
                      className="ms-1 !min-h-7 !w-auto !py-0 text-[0.6875rem]"
                    >
                      {pages.map((p, i) => <option key={p.id} value={i}>صفحهٔ {faDigits(i + 1)}</option>)}
                    </Select>
                  </div>
                  <div className="flex items-center gap-2 text-[0.6875rem] text-ink-500 dark:text-ink-400">
                    {layoutBusy ? (
                      <span className="inline-flex items-center gap-1.5"><LoaderIcon className="h-3.5 w-3.5 animate-spin" /> بازچینش با اندازهٔ واقعی…</span>
                    ) : (
                      <span>{faDigits(pages.length)} صفحهٔ A4 — عرض ۷۹۴ و ارتفاع ۱۱۲۳ پیکسل</span>
                    )}
                    {design?.preset && <span className="rounded-full bg-surface-3 px-2 py-0.5 dark:bg-surface-3">{notePresetById(design.preset).label}</span>}
                  </div>
                </div>

                {layout && layout.warnings.length > 0 && (
                  <ul className="mb-2 space-y-1.5">
                    {layout.warnings.map((w, i) => <LayoutWarningRow key={`${w.code}-${i}`} warning={w} />)}
                  </ul>
                )}
                {layout && layout.warnings.length === 0 && !layoutBusy && (
                  <p className="mb-2 flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-[0.71875rem] text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
                    <CheckCircleIcon className="h-4 w-4" aria-hidden="true" />
                    همهٔ {faDigits(layout.pageCount)} صفحه در محدودهٔ چاپی جا شدند؛ هیچ محتوایی بریده نمی‌شود.
                  </p>
                )}

                <div className="rounded-xl bg-ink-100 p-2 dark:bg-surface-1">
                  {pages.map((page, i) => {
                    const overflow = Boolean(layout && layout.pageHeights[i] > contentCapacity + 2);
                    return (
                      <div
                        key={page.id}
                        ref={(el) => { pageRefs.current[i] = el; }}
                        className="pn-ai-page-shell"
                        style={{ width: previewGeom.widthPx * scale, height: previewGeom.heightPx * scale }}
                      >
                        <div
                          className={`pn-ai-sheet page-paper page-${page.kind}`}
                          style={{
                            width: previewGeom.widthPx,
                            height: previewGeom.heightPx,
                            transform: `scale(${scale})`,
                            transformOrigin: 'top right',
                            overflow: overflow ? 'visible' : 'hidden',
                            '--pn-page-pad-top': `${previewGeom.paddingPx.top}px`,
                            '--pn-page-pad-right': `${previewGeom.paddingPx.right}px`,
                            '--pn-page-pad-bottom': `${previewGeom.paddingPx.bottom}px`,
                            '--pn-page-pad-left': `${previewGeom.paddingPx.left}px`,
                          } as CSSProperties}
                        >
                          {page.kind === 'framed' && <PageBorder settings={borderSettings} title={draft.title} pageNumber={previewGeom.isLegacy ? i + 1 : undefined} totalPages={pages.length} />}
                          <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-[2]"
                            dangerouslySetInnerHTML={{ __html: runningHeadsHtml(previewGeom, i + 1) }} />
                          <div className="page-content">
                            <div className="pn-note-design" style={{ height: '100%' }}>
                              <div
                                className={`pn-editor-wrap${previewGeom.columns.count > 1 ? ' pn-columns' : ''}`}
                                data-pn-columns={previewGeom.columns.count}
                                style={{ height: '100%' }}
                              >
                                <div
                                  className="ProseMirror"
                                  contentEditable={false}
                                  dir="rtl"
                                  onClick={handlePreviewClick}
                                  style={previewGeom.columns.count > 1 ? {
                                    columnCount: previewGeom.columns.count,
                                    columnGap: previewGeom.columns.gapPx,
                                    ...(previewGeom.columns.separator
                                      ? { columnRule: '1px solid rgba(0,0,0,0.18)' }
                                      : {}),
                                  } : undefined}
                                  dangerouslySetInnerHTML={{ __html: page.blocks.map((b) => b.html).join('') }}
                                />
                              </div>
                            </div>
                          </div>
                          {overflow && (
                            <span className="absolute -top-2 left-2 z-10 rounded-full bg-red-600 px-2 py-0.5 text-[0.625rem] font-bold text-white shadow">
                              سرریز صفحه
                            </span>
                          )}
                        </div>
                        <span className="pointer-events-none absolute -bottom-1 left-1 rounded bg-ink-900/70 px-1.5 py-0.5 text-[0.5625rem] text-white">
                          {faDigits(i + 1)} / {faDigits(pages.length)}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <p className="mt-2 text-center text-[0.65625rem] text-ink-400">
                  برای تنظیم یک کادر خاص، روی خودِ کادر در صفحه کلیک کنید. متن را نمی‌توانید این‌جا تایپ کنید؛
                  این نمای چاپی همان سند نهایی است.
                </p>
              </div>

              {/* design panel */}
              <aside className="min-w-0 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:self-start lg:overflow-y-auto">
                <Card className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="flex items-center gap-1.5 text-[0.8125rem] font-bold text-ink-900 dark:text-ink-100">
                        <PaletteIcon className="h-4 w-4 text-accent-600" aria-hidden="true" /> استودیوی طراحی
                      </h2>
                      <p className="mt-0.5 text-[0.65625rem] leading-4 text-ink-400">تغییرات ظاهری فقط همین جزوه را عوض می‌کند.</p>
                    </div>
                    <Button variant="secondary" size="sm" onClick={() => setPanelTab('preset')}>
                      <LayersIcon className="h-4 w-4" /> پریست‌ها
                    </Button>
                  </div>

                  <div className="flex flex-wrap gap-1 rounded-lg bg-surface-2 p-1 dark:bg-surface-2">
                    {([
                      ['preset', 'پریست', <LayersIcon className="h-3.5 w-3.5" key="i" />],
                      ['typography', 'تایپوگرافی', <TextFieldIcon className="h-3.5 w-3.5" key="i" />],
                      ['boxes', 'کادرها', <BoxIcon className="h-3.5 w-3.5" key="i" />],
                      ['page', 'قاب صفحه', <FrameIcon className="h-3.5 w-3.5" key="i" />],
                      ['block', 'این بلوک', <Tuning2Icon className="h-3.5 w-3.5" key="i" />],
                    ] as Array<[PanelTab, string, ReactNode]>).map(([id, label, icon]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setPanelTab(id)}
                        className={`inline-flex min-h-7 flex-1 items-center justify-center gap-1 rounded-md px-1.5 text-[0.65625rem] font-medium transition ${
                          panelTab === id ? 'bg-white text-ink-900 shadow-sm dark:bg-surface-3 dark:text-ink-100' : 'text-ink-500 hover:text-ink-800 dark:text-ink-400 dark:hover:text-ink-200'
                        }`}
                      >
                        {icon}{label}
                      </button>
                    ))}
                  </div>

                  {panelTab === 'preset' && (
                    <div className="space-y-3">
                      <SectionTitle icon={<LayersIcon className="h-4 w-4" />}>پریست‌های آماده</SectionTitle>
                      <div className="grid gap-2">
                        {NOTE_PRESETS.map((preset) => {
                          const selected = design?.preset === preset.id;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => applyPreset(preset.id)}
                              className={`rounded-lg px-3 py-2 text-right text-[0.71875rem] leading-5 transition ${
                                selected ? 'bg-accent-600/10 pn-shadow-border' : 'bg-surface-2 hover:bg-surface-3 dark:bg-surface-2'
                              }`}
                            >
                              <span className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-ink-800 dark:text-ink-100">{preset.label}</span>
                                {selected && <CheckCircleIcon className="h-4 w-4 text-accent-600" />}
                              </span>
                              <span className="mt-0.5 block text-[0.65625rem] text-ink-500 dark:text-ink-400">{preset.description}</span>
                              <span className="mt-1.5 flex gap-1">
                                {[preset.design.typography?.accentColor, preset.design.border?.primaryColor, preset.design.border?.secondaryColor]
                                  .filter(Boolean).map((c, idx) => (
                                    <span key={idx} className="h-2.5 w-6 rounded-full" style={{ background: c }} />
                                  ))}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      <div className="rounded-lg bg-surface-2 p-2.5 text-[0.65625rem] leading-5 text-ink-500 dark:bg-surface-2 dark:text-ink-400">
                        پریست فعلی: <strong className="text-ink-700 dark:text-ink-200">{activePreset.label}</strong>. هر مقدار را
                        بعد از انتخاب پریست می‌توانید جداگانه تغییر دهید؛ تغییر رنگ هیچ درخواستی به مدل زبانی نمی‌فرستد.
                      </div>
                      <Button variant="secondary" size="sm" className="w-full" onClick={() => setDesign(mergePreset(design, designFromPreset(activePreset.id)).design)}>
                        <RestartIcon className="h-4 w-4" /> بازنشانی به مقادیر این پریست
                      </Button>
                    </div>
                  )}

                  {panelTab === 'typography' && (
                    <div className="space-y-3.5">
                      <SectionTitle icon={<TextFieldIcon className="h-4 w-4" />}>قلم و رنگ متن</SectionTitle>
                      <Field label="قلم جزوه">
                        <select
                          value={typography.fontFamily}
                          onChange={(e) => patchTypography({ fontFamily: e.target.value })}
                          className="w-full min-h-9 rounded-lg bg-white px-2 text-[0.75rem] pn-shadow-input dark:bg-surface-1 dark:text-gray-200"
                        >
                          {DOC_FONTS.map((f) => <option key={f.value} value={f.value}>{f.label} — {f.value}</option>)}
                        </select>
                      </Field>
                      <div className="grid grid-cols-2 gap-2">
                        <ColorField label="رنگ تأکید" value={design?.typography?.accentColor} fallback={DEFAULT_NOTE_TYPOGRAPHY.accentColor} onChange={(v) => patchTypography({ accentColor: v || DEFAULT_NOTE_TYPOGRAPHY.accentColor })} allowEmpty={false} />
                        <ColorField label="تیترها" value={design?.typography?.headingColor} fallback={DEFAULT_NOTE_TYPOGRAPHY.headingColor} onChange={(v) => patchTypography({ headingColor: v || DEFAULT_NOTE_TYPOGRAPHY.headingColor })} allowEmpty={false} />
                        <ColorField label="متن" value={design?.typography?.textColor} fallback={DEFAULT_NOTE_TYPOGRAPHY.textColor} onChange={(v) => patchTypography({ textColor: v || DEFAULT_NOTE_TYPOGRAPHY.textColor })} allowEmpty={false} />
                        <ColorField label="متن کم‌رنگ" value={design?.typography?.mutedColor} fallback={DEFAULT_NOTE_TYPOGRAPHY.mutedColor} onChange={(v) => patchTypography({ mutedColor: v || DEFAULT_NOTE_TYPOGRAPHY.mutedColor })} allowEmpty={false} />
                      </div>
                      {contrastWarnings.length > 0 && (
                        <div
                          role="status"
                          className="rounded-lg border border-amber-300/70 bg-amber-50 px-2.5 py-2 text-[0.65625rem] leading-5 text-amber-900 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-200"
                        >
                          <div className="mb-1 flex items-center gap-1 font-semibold">
                            <DangerTriangleIcon className="h-3.5 w-3.5" aria-hidden="true" /> هشدار خوانایی
                          </div>
                          {contrastWarnings.map((w) => <p key={w.message}>{w.message}</p>)}
                        </div>
                      )}
                      <SliderField label="اندازهٔ قلم" value={typography.fontSize} min={12} max={22} step={0.5} suffix="px" onChange={(v) => patchTypography({ fontSize: v })} />
                      <SliderField label="فاصلهٔ خطوط" value={typography.lineHeight} min={1.4} max={2.6} step={0.05} onChange={(v) => patchTypography({ lineHeight: v })} />
                      <SliderField label="فاصلهٔ پاراگراف" value={typography.paragraphSpacing} min={0} max={28} suffix="px" onChange={(v) => patchTypography({ paragraphSpacing: v })} />
                      <SliderField label="فاصلهٔ تیترها" value={typography.headingSpacing} min={0} max={36} suffix="px" onChange={(v) => patchTypography({ headingSpacing: v })} />
                      <Field label="تراکم کلی">
                        <select
                          value={typography.density}
                          onChange={(e) => patchTypography({ density: e.target.value as NoteTypographySettings['density'] })}
                          className="w-full min-h-9 rounded-lg bg-white px-2 text-[0.75rem] pn-shadow-input dark:bg-surface-1 dark:text-gray-200"
                        >
                          <option value="compact">فشرده</option>
                          <option value="balanced">متعادل</option>
                          <option value="spacious">باز و آرام</option>
                        </select>
                      </Field>
                      <div className="grid grid-cols-1 gap-2.5">
                        <SliderField label="بزرگی تیتر ۱" value={typography.h1Scale} min={1.15} max={2.4} step={0.05} onChange={(v) => patchTypography({ h1Scale: v })} />
                        <SliderField label="بزرگی تیتر ۲" value={typography.h2Scale} min={1.05} max={2} step={0.05} onChange={(v) => patchTypography({ h2Scale: v })} />
                        <SliderField label="بزرگی تیتر ۳" value={typography.h3Scale} min={1} max={1.7} step={0.05} onChange={(v) => patchTypography({ h3Scale: v })} />
                      </div>
                      <Button variant="ghost" size="sm" className="w-full" onClick={() => patchTypography(DEFAULT_NOTE_TYPOGRAPHY)}>
                        <RestartIcon className="h-4 w-4" /> بازگرداندن تایپوگرافی به پیش‌فرض
                      </Button>
                    </div>
                  )}

                  {panelTab === 'boxes' && (
                    <div className="space-y-3.5">
                      <SectionTitle icon={<BoxIcon className="h-4 w-4" />}>کادرهای آموزشی</SectionTitle>
                      <Field label="حالت پایه">
                        <select value={edu.base} onChange={(e) => patchEdu({ base: e.target.value as EduBlocksSettings['base'] })}
                          className="w-full min-h-9 rounded-lg bg-white px-2 text-[0.75rem] pn-shadow-input dark:bg-surface-1 dark:text-gray-200">
                          <option value="minimal">مینیمال (خط ظریف)</option>
                          <option value="tinted">رنگی ملایم</option>
                          <option value="strong">برجسته</option>
                        </select>
                      </Field>
                      <ColorField label="رنگ حاشیه" value={edu.borderColor || undefined} fallback="#1e3a5f" onChange={(v) => patchEdu({ borderColor: v })} />
                      <Field label="شدت زمینه">
                        <select value={edu.tint} onChange={(e) => patchEdu({ tint: e.target.value as EduBlocksSettings['tint'] })}
                          className="w-full min-h-9 rounded-lg bg-white px-2 text-[0.75rem] pn-shadow-input dark:bg-surface-1 dark:text-gray-200">
                          <option value="none">بدون زمینه</option>
                          <option value="soft">ملایم</option>
                          <option value="strong">پررنگ</option>
                        </select>
                      </Field>
                      <SliderField label="ضخامت حاشیه" value={edu.borderWidth} min={0} max={6} step={0.5} suffix="px" onChange={(v) => patchEdu({ borderWidth: v })} />
                      <Field label="نوع خط حاشیه">
                        <select value={edu.borderStyle} onChange={(e) => patchEdu({ borderStyle: e.target.value as EduBlocksSettings['borderStyle'] })}
                          className="w-full min-h-9 rounded-lg bg-white px-2 text-[0.75rem] pn-shadow-input dark:bg-surface-1 dark:text-gray-200">
                          <option value="solid">ممتد</option>
                          <option value="dashed">خط‌چین</option>
                          <option value="dotted">نقطه‌چین</option>
                        </select>
                      </Field>
                      <SliderField label="گوشه‌های گرد" value={edu.radius} min={0} max={40} suffix="px" onChange={(v) => patchEdu({ radius: v })} />
                      <SliderField label="فاصلهٔ داخلی" value={edu.padding} min={0} max={40} suffix="px" onChange={(v) => patchEdu({ padding: v })} />
                      <Field label="سایه">
                        <select value={edu.shadow} onChange={(e) => patchEdu({ shadow: e.target.value as EduBlocksSettings['shadow'] })}
                          className="w-full min-h-9 rounded-lg bg-white px-2 text-[0.75rem] pn-shadow-input dark:bg-surface-1 dark:text-gray-200">
                          <option value="none">بدون سایه</option>
                          <option value="soft">ملایم</option>
                          <option value="raised">برجسته</option>
                        </select>
                      </Field>
                      <div className="grid grid-cols-2 gap-2">
                        <Field label="نوار کناری">
                          <select value={edu.accentBar} onChange={(e) => patchEdu({ accentBar: e.target.value as EduBlocksSettings['accentBar'] })}
                            className="w-full min-h-9 rounded-lg bg-white px-2 text-[0.6875rem] pn-shadow-input dark:bg-surface-1 dark:text-gray-200">
                            <option value="none">بدون نوار</option>
                            <option value="start">ابتدای کادر</option>
                            <option value="end">انتهای کادر</option>
                          </select>
                        </Field>
                        <Field label="نوار عنوان">
                          <select value={edu.titleBar} onChange={(e) => patchEdu({ titleBar: e.target.value as EduBlocksSettings['titleBar'] })}
                            className="w-full min-h-9 rounded-lg bg-white px-2 text-[0.6875rem] pn-shadow-input dark:bg-surface-1 dark:text-gray-200">
                            <option value="none">ساده</option>
                            <option value="soft">ملایم</option>
                            <option value="full">رنگی</option>
                          </select>
                        </Field>
                      </div>
                      <SliderField label="وزن عنوان" value={edu.titleWeight} min={300} max={900} step={100} onChange={(v) => patchEdu({ titleWeight: v })} />
                      <SliderField label="اندازهٔ عنوان (٪ متن)" value={edu.titleSize} min={50} max={200} step={5} suffix="٪" onChange={(v) => patchEdu({ titleSize: v })} />
                      <CheckField label="نمایش آیکون کادرها" checked={edu.iconsVisible} onChange={(v) => patchEdu({ iconsVisible: v })} />

                      <div className="border-t border-ink-100 pt-3 dark:border-ink-800">
                        <SectionTitle icon={<PaletteIcon className="h-4 w-4" />}>رنگ عنوان هر نوع کادر</SectionTitle>
                        <p className="mb-2 text-[0.65625rem] leading-4 text-ink-400">این تنظیم روی همهٔ کادرهای همان نوع در کل جزوه اثر می‌گذارد.</p>
                        <div className="grid gap-2">
                          {Object.keys(FAMILY_LABEL).slice(0, 8).map((family) => (
                            <ColorField
                              key={family}
                              label={FAMILY_LABEL[family]}
                              value={edu.titleColors?.[family]}
                              fallback="#1e3a5f"
                              onChange={(v) => {
                                const next = { ...(edu.titleColors ?? {}) };
                                if (v) next[family] = v;
                                else delete next[family];
                                patchEdu({ titleColors: next });
                              }}
                            />
                          ))}
                        </div>
                        <Button variant="ghost" size="sm" className="mt-2 w-full"
                          onClick={() => patchEdu({ titleColors: {}, fillColors: {}, accentColors: {} })}>
                          <RestartIcon className="h-4 w-4" /> بازنشانی رنگ‌های نوع کادر
                        </Button>
                      </div>
                    </div>
                  )}

                  {panelTab === 'page' && (
                    <div className="space-y-3.5">
                      <SectionTitle icon={<FrameIcon className="h-4 w-4" />}>قاب و صفحه</SectionTitle>
                      <Field label="نوع صفحه">
                        <select value={pageKind} onChange={(e) => setPageKind(e.target.value as PageKind)}
                          className="w-full min-h-9 rounded-lg bg-white px-2 text-[0.75rem] pn-shadow-input dark:bg-surface-1 dark:text-gray-200">
                          <option value="framed">قاب‌دار</option>
                          <option value="blank">بلنک</option>
                          <option value="notebook">نوت‌بوکی</option>
                        </select>
                      </Field>
                      <CheckField label="نمایش قاب" checked={borderSettings.enabled} onChange={(v) => patchBorder({ enabled: v })} />
                      <Field label="سبک قاب">
                        <select value={borderSettings.style} onChange={(e) => patchBorder({ style: e.target.value as BorderSettings['style'] })}
                          className="w-full min-h-9 rounded-lg bg-white px-2 text-[0.75rem] pn-shadow-input dark:bg-surface-1 dark:text-gray-200">
                          <option value="classic">کلاسیک</option>
                          <option value="double">دولایه</option>
                          <option value="ornate">تزئینی</option>
                          <option value="minimal">مینیمال</option>
                          <option value="none">بدون قاب</option>
                        </select>
                      </Field>
                      <div className="grid grid-cols-2 gap-2">
                        <ColorField label="رنگ اصلی" value={borderSettings.primaryColor} fallback={DEFAULT_BORDER_SETTINGS.primaryColor} onChange={(v) => patchBorder({ primaryColor: v || DEFAULT_BORDER_SETTINGS.primaryColor })} allowEmpty={false} />
                        <ColorField label="رنگ دوم" value={borderSettings.secondaryColor} fallback={DEFAULT_BORDER_SETTINGS.secondaryColor} onChange={(v) => patchBorder({ secondaryColor: v || DEFAULT_BORDER_SETTINGS.secondaryColor })} allowEmpty={false} />
                      </div>
                      <SliderField label="ضخامت قاب" value={borderSettings.thickness} min={0.5} max={3} step={0.1} onChange={(v) => patchBorder({ thickness: v })} />
                      <div className="grid grid-cols-1 gap-1.5">
                        <CheckField label="سربرگ" checked={borderSettings.showHeader} onChange={(v) => patchBorder({ showHeader: v })} />
                        <CheckField label="پاصفحه" checked={borderSettings.showFooter} onChange={(v) => patchBorder({ showFooter: v })} />
                        <CheckField label="شمارهٔ صفحه" checked={borderSettings.showPageNumbers} onChange={(v) => patchBorder({ showPageNumbers: v })} />
                      </div>
                      <Field label="برچسب کناره">
                        <input value={borderSettings.sideLabel} onChange={(e) => patchBorder({ sideLabel: e.target.value })}
                          className="w-full min-h-9 rounded-lg bg-white px-2 text-[0.75rem] pn-shadow-input dark:bg-surface-1 dark:text-gray-200" />
                      </Field>
                      <Field label="سربرگ (متن)">
                        <input value={borderSettings.headerLabel ?? ''} onChange={(e) => patchBorder({ headerLabel: e.target.value })}
                          className="w-full min-h-9 rounded-lg bg-white px-2 text-[0.75rem] pn-shadow-input dark:bg-surface-1 dark:text-gray-200" />
                      </Field>
                      <div className="rounded-lg bg-surface-2 p-2.5 text-[0.65625rem] leading-5 text-ink-500 dark:bg-surface-2 dark:text-ink-400">
                        ارتفاع چاپی این صفحه: {faDigits(bounds.height)} پیکسل. طراحی صفحه با همان مدل صفحهٔ ویرایشگر
                        (A4، قاب، بلنک، نوت‌بوکی) ذخیره می‌شود.
                      </div>
                    </div>
                  )}

                  {panelTab === 'block' && (
                    <div className="space-y-3.5">
                      <SectionTitle icon={<Tuning2Icon className="h-4 w-4" />}>تنظیم یک کادر</SectionTitle>
                      {!selectedNode ? (
                        <p className="rounded-lg bg-surface-2 px-3 py-2 text-[0.6875rem] leading-5 text-ink-500 dark:bg-surface-2 dark:text-ink-400">
                          روی یک کادر آموزشی در صفحه کلیک کنید تا تنظیمات همان کادر باز شود.
                        </p>
                      ) : !selectedEdu ? (
                        <p className="rounded-lg bg-surface-2 px-3 py-2 text-[0.6875rem] leading-5 text-ink-500 dark:bg-surface-2 dark:text-ink-400">
                          «{blockLabel(selectedNode)}» تنظیم ظاهری مستقل ندارد؛ از «تایپوگرافی» و «قاب صفحه» استفاده کنید.
                          {blockTitle(selectedNode) && <span className="mt-1 block truncate text-ink-600 dark:text-ink-300">{blockTitle(selectedNode)}</span>}
                        </p>
                      ) : (
                        <>
                          <div className="rounded-lg bg-accent-600/10 px-3 py-2 text-[0.6875rem] leading-5">
                            <span className="block font-semibold text-ink-800 dark:text-ink-100">{blockLabel(selectedNode)}</span>
                            {blockTitle(selectedNode) && <span className="block truncate text-ink-500 dark:text-ink-400">{blockTitle(selectedNode)}</span>}
                            <span className="mt-0.5 block text-[0.625rem] text-ink-400">فقط همین کادر — برای همهٔ کادرهای این نوع از تب «کادرها» استفاده کنید.</span>
                          </div>
                          <ColorField label="رنگ زمینه" value={selectedNode.attrs?.styleBg as string | undefined} fallback="#ffffff" onChange={(v) => patchSelectedNode({ styleBg: v })} />
                          <ColorField label="رنگ حاشیه" value={selectedNode.attrs?.styleBorder as string | undefined} fallback="#1e3a5f" onChange={(v) => patchSelectedNode({ styleBorder: v })} />
                          <ColorField label="رنگ عنوان" value={selectedNode.attrs?.styleTitle as string | undefined} fallback="#1e3a5f" onChange={(v) => patchSelectedNode({ styleTitle: v })} />
                          <Field label="ضخامت حاشیه">
                            <select
                              value={String(selectedNode.attrs?.styleBorderWidth ?? -1)}
                              onChange={(e) => patchSelectedNode({ styleBorderWidth: Number(e.target.value) })}
                              className="w-full min-h-9 rounded-lg bg-white px-2 text-[0.75rem] pn-shadow-input dark:bg-surface-1 dark:text-gray-200"
                            >
                              <option value="-1">پیش‌فرض کادر</option>
                              <option value="0">بدون حاشیه</option>
                              <option value="1">۱ پیکسل</option>
                              <option value="2">۲ پیکسل</option>
                              <option value="3">۳ پیکسل</option>
                              <option value="4">۴ پیکسل</option>
                            </select>
                          </Field>
                          <Field label="نوع خط حاشیه">
                            <select
                              value={(selectedNode.attrs?.styleBorderStyle as string) || ''}
                              onChange={(e) => patchSelectedNode({ styleBorderStyle: e.target.value })}
                              className="w-full min-h-9 rounded-lg bg-white px-2 text-[0.75rem] pn-shadow-input dark:bg-surface-1 dark:text-gray-200"
                            >
                              <option value="">پیش‌فرض کادر</option>
                              <option value="solid">ممتد</option>
                              <option value="dashed">خط‌چین</option>
                              <option value="dotted">نقطه‌چین</option>
                            </select>
                          </Field>
                          <SliderField
                            label="گردی گوشه‌ها"
                            value={Number(selectedNode.attrs?.styleRadius ?? -1)}
                            min={-1}
                            max={24}
                            onChange={(v) => patchSelectedNode({ styleRadius: v })}
                            suffix="px"
                          />
                          <Button variant="ghost" size="sm" className="w-full" onClick={() => patchSelectedNode(null)}>
                            <RestartIcon className="h-4 w-4" /> حذف همهٔ تنظیمات این کادر
                          </Button>
                        </>
                      )}
                    </div>
                  )}

                  <div className="space-y-2 border-t border-ink-100 pt-3 dark:border-ink-800">
                    <ButtonWithSpinner loading={savingDefault} disabled={!design} className="w-full" onClick={() => void saveDefaultDesign()}>
                      <DisketteIcon className="h-4 w-4" /> ذخیره به‌عنوان طراحی پیش‌فرض
                    </ButtonWithSpinner>
                    <p className="text-[0.625rem] leading-4 text-ink-400">
                      این طراحی برای پیش‌نویس‌های بعدی ذخیره می‌شود؛ سند فعلی با تأیید شما همین طراحی را نگه می‌دارد.
                    </p>
                  </div>
                </Card>
              </aside>
            </div>
          )}

          {phase === 'preview' && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface-2 px-4 py-3 dark:bg-surface-2">
              <div className="max-w-2xl">
                <p className="text-[0.71875rem] leading-6 text-ink-500 dark:text-ink-400">
                  {layoutBusy
                    ? 'در حال اندازه‌گیری واقعی صفحه‌ها… تا پایان این مرحله تأیید غیرفعال است.'
                    : hasOverflow
                      ? 'یک صفحه سرریز دارد؛ تا رفع آن، اعمال در جزوه غیرفعال است. با کم‌کردن اندازهٔ قلم/فاصله یا کوتاه‌کردن متن، دوباره بررسی می‌شود.'
                      : continueNote
                        ? (
                          <>
                            همهٔ صفحه‌ها در محدودهٔA4 جا شده‌اند. با تأیید شما، همین متن در جزوهٔ «{continueNote.title}» اعمال
                            می‌شود؛ قبل از تغییر، یک نسخهٔ پشتیبان ساخته می‌شود.
                          </>
                        )
                        : 'همهٔ صفحه‌ها در محدودهٔ A4 جا شده‌اند. با تأیید شما یک جزوهٔ عادی، قابل ویرایش و با همین طراحی ساخته می‌شود.'}
                </p>
                {design && (
                  <p className="mt-0.5 text-[0.65625rem] text-ink-400">
                    پیش‌نمایش: {faDigits(pages.length)} صفحه • {notePresetById(design.preset).label}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {continueNote && (
                  <div className="flex flex-wrap items-center gap-3 text-[0.6875rem] text-ink-600 dark:text-ink-300">
                    <label className="flex cursor-pointer items-center gap-1.5">
                      <input type="radio" name="ai-continue-mode" checked={insertMode === 'append'} onChange={() => setInsertMode('append')} />
                      افزودن به ادامهٔ جزوه
                    </label>
                    <label className="flex cursor-pointer items-center gap-1.5">
                      <input type="radio" name="ai-continue-mode" checked={insertMode === 'replace'} onChange={() => setInsertMode('replace')} />
                      جایگزینی صفحه‌های جزوه
                    </label>
                  </div>
                )}
                <Button variant="ghost" size="sm" onClick={cancel}>لغو</Button>
                <ButtonWithSpinner
                  loading={busy}
                  disabled={layoutBusy || !layout || hasOverflow}
                  onClick={() => void commit()}
                >
                  <CheckCircleIcon className="h-4 w-4" aria-hidden="true" />
                  {continueNote ? 'اعمال در همان جزوه' : 'ایجاد جزوه در ویرایشگر'}
                </ButtonWithSpinner>
              </div>
            </div>
          )}
        </div>
      )}

      {phase === 'done' && committedNote && (
        <Card>
          <div className="flex flex-col items-start gap-3">
            <h2 className="flex items-center gap-2 text-[0.9375rem] font-bold text-ink-900 dark:text-ink-100">
              <CheckCircleIcon className="h-5 w-5 text-emerald-600" aria-hidden="true" />
              {lastCommitContinued ? 'ادامهٔ جزوه اعمال شد' : 'جزوه ساخته شد'}
            </h2>
            <p className="max-w-2xl text-[0.75rem] leading-6 text-ink-600 dark:text-ink-300">
              «{committedNote.title}» همین حالا ذخیره شد و مثل هر جزوهٔ دیگری قابل ویرایش است. می‌توانید همین‌جا متن درس
              بعدی را بدهید (تایپ کنید یا از فایل ایمپورت کنید) تا با هوش مصنوعی ساختاربندی و به همان جزوه اضافه شود،
              یا آن را در ویرایشگر باز کنید.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={openInEditor}>
                <ArrowRightIcon className="h-4 w-4" aria-hidden="true" /> باز کردن در ویرایشگر
              </Button>
              <Button variant="secondary" onClick={startContinue}>
                <MagicWand2Icon className="h-4 w-4" aria-hidden="true" /> ادامهٔ همین جزوه با متن جدید
              </Button>
              <Button variant="ghost" onClick={stopContinue}>شروع جزوهٔ جدید</Button>
            </div>
          </div>
        </Card>
      )}

      {phase === 'generating' && (
        <p className="mt-3 flex items-center justify-center gap-1.5 text-[0.6875rem] text-ink-400">
          <LoaderIcon className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> درخواست در حال پردازش است؛ لغو، هیچ جزوه‌ای نمی‌سازد.
        </p>
      )}
      </div>
    </div>
  );
}
