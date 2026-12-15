import { safeNoteHtml } from '@/utils/safeNoteHtml';
/* ════════════════════════════════════════════════════════════════════════
   «ساخت هوشمند جزوه» — inside the editor.

   Raw material → a REAL, validated, paginated TipTap document → preview →
   explicit insertion into the note the user already has open.

   The workflow is deliberately the same one the app already uses for AI
   actions: nothing is written until the user accepts, the preview shows the
   actual document the editor will receive (same pageBreak nodes, same A4
   geometry, same educational blocks), and applying goes through the editor's
   normal page model + autosave + collaboration path.

   This modal never talks to a model directly: it calls /api/ai/notes/*,
   which owns the provider, the structured-output contract and the QA.
   ════════════════════════════════════════════════════════════════════════ */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AltArrowLeftIcon, AltArrowRightIcon, CheckCircleIcon, DangerTriangleIcon, InfoCircleIcon, LoaderIcon, MagicWand2Icon, Pen2Icon, RestartIcon, StarsIcon } from '@/components/icons';
import { aiNotesApi } from '@/api/endpoints';
import { Button, ButtonWithSpinner, Modal, Select } from '@/components/ui';
import { PageBorder } from '@/components/border/PageBorder';
import { docJsonToHtml } from '@/utils/staticSchema';
import { paginateAiDoc, type LayoutResult } from '@/utils/aiNoteLayout';
import { proposalIsStale, splitSmartNotePages, type SmartNoteInsertMode } from '@/utils/smartNoteInsert';
import { faDigits } from '@/utils/fa';
import {
  DEFAULT_BORDER_SETTINGS,
  type AIEditIntensity,
  type AINoteCapabilities,
  type AINoteDraft,
  type AINotePurpose,
  type AINoteType,
  type BorderSettings,
  type NoteDesign,
} from '@/types';

interface Props {
  open: boolean;
  onClose: () => void;
  /** the note currently open in the editor (title is used for defaults) */
  noteTitle: string;
  /** the note's own design — the preview must measure/render with it */
  design: NoteDesign | null;
  /** content signature of the open note; compared at apply time to detect
   *  that the note changed while the AI was working */
  getCurrentSignature: () => string;
  onApply: (payload: {
    draftId: string;
    doc: Record<string, unknown>;
    mode: SmartNoteInsertMode;
    title: string;
  }) => void;
}

type Step = 'input' | 'working' | 'preview' | 'edit';

const FALLBACK_PURPOSES: Array<{ id: AINotePurpose; label: string; description: string }> = [
  { id: 'general', label: 'محتوای آموزشی عمومی', description: 'ساختار از خود متن.' },
  { id: 'lecture', label: 'جزوهٔ کلاس', description: 'ترتیب و تأکیدهای ارائه.' },
  { id: 'textbook', label: 'یادداشت کتاب درسی', description: 'سرفصل‌ها و تعریف‌های فصل.' },
  { id: 'exam', label: 'مرور امتحانی', description: 'تعریف‌ها، اعداد و مقایسه‌ها.' },
  { id: 'medical', label: 'یادداشت پزشکی', description: 'اصطلاح لاتین و اعداد عیناً.' },
  { id: 'research', label: 'یادداشت پژوهشی', description: 'مفاهیم، روش‌ها و یافته‌ها.' },
];

const FALLBACK_INTENSITIES: Array<{ id: AIEditIntensity; label: string; description: string }> = [
  { id: 'format', label: 'فقط قالب‌بندی', description: 'واژه‌ها دست‌نخورده.' },
  { id: 'language', label: 'قالب‌بندی + اصلاح نگارشی', description: 'املا و سجاوندی.' },
  { id: 'reorganize', label: 'بازسازماندهی آموزشی', description: 'مرتب‌سازی و روان‌سازی.' },
  { id: 'comprehensive', label: 'آماده‌سازی کامل', description: 'ویرایش کامل با حفظ جزئیات.' },
];

const FALLBACK_TYPES: Array<{ id: AINoteType; label: string; description: string }> = [
  { id: 'full', label: 'جزوه کامل', description: 'همهٔ محتوا.' },
  { id: 'exam', label: 'جزوه امتحانی', description: 'نکته‌محور.' },
  { id: 'summary', label: 'خلاصه مرور', description: 'فشرده.' },
  { id: 'flashcards', label: 'فلش‌کارت', description: 'پرسش و پاسخ.' },
  { id: 'tree', label: 'درخت موضوعی', description: 'ساختار شاخه‌ای.' },
];

const WARNING_TONE: Record<string, 'warn' | 'info'> = {
  incomplete: 'warn',
  lost_numbers: 'warn',
  lost_terms: 'warn',
  unsupported_structure: 'info',
  ambiguous_source: 'info',
  suspected_transcription: 'info',
  summary_document: 'info',
  intensity: 'info',
  local_engine: 'info',
};

function WarningLine({ message, code }: { message: string; code: string }) {
  const warn = (WARNING_TONE[code] ?? 'info') === 'warn';
  const Icon = warn ? DangerTriangleIcon : InfoCircleIcon;
  return (
    <li
      className={`flex items-start gap-2 rounded-lg px-3 py-2 text-[0.71875rem] leading-6 ${
        warn
          ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200'
          : 'bg-ink-100 text-ink-700 dark:bg-surface-3 dark:text-ink-200'
      }`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </li>
  );
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function SmartNoteModal({ open, onClose, noteTitle, design, getCurrentSignature, onApply }: Props) {
  const [caps, setCaps] = useState<AINoteCapabilities | null>(null);
  const [step, setStep] = useState<Step>('input');
  const [text, setText] = useState('');
  const [title, setTitle] = useState('');
  const [purpose, setPurpose] = useState<AINotePurpose>('general');
  const [intensity, setIntensity] = useState<AIEditIntensity>('reorganize');
  const [noteType, setNoteType] = useState<AINoteType>('full');
  const [instruction, setInstruction] = useState('');

  const [draft, setDraft] = useState<AINoteDraft | null>(null);
  const [doc, setDoc] = useState<Record<string, unknown> | null>(null);
  const [draftText, setDraftText] = useState('');
  const [editText, setEditText] = useState('');
  const [layout, setLayout] = useState<LayoutResult | null>(null);
  const [layoutBusy, setLayoutBusy] = useState(false);
  const [fontsReady, setFontsReady] = useState(false);

  const [mode, setMode] = useState<SmartNoteInsertMode>('append');
  const [refineInstruction, setRefineInstruction] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [qaErrors, setQaErrors] = useState<string[]>([]);
  const [pageIndex, setPageIndex] = useState(0);
  const [scale, setScale] = useState(0.55);
  const [elapsed, setElapsed] = useState(0);

  const previewRef = useRef<HTMLDivElement>(null);
  const startSignatureRef = useRef('');
  const cancelRequestedRef = useRef(false);
  const appliedRef = useRef(false);
  const draftRef = useRef<AINoteDraft | null>(null);
  draftRef.current = draft;

  /* fresh state on every open — nothing leaks from the previous note/flow */
  useEffect(() => {
    if (!open) return;
    setStep('input');
    setText('');
    setTitle('');
    setPurpose('general');
    setIntensity('reorganize');
    setNoteType('full');
    setInstruction('');
    setDraft(null);
    setDoc(null);
    setDraftText('');
    setEditText('');
    setLayout(null);
    setMode('append');
    setRefineInstruction('');
    setError(null);
    setQaErrors([]);
    setPageIndex(0);
    setBusy(false);
    setElapsed(0);
    appliedRef.current = false;
    cancelRequestedRef.current = false;
    startSignatureRef.current = '';
    aiNotesApi
      .capabilities()
      .then((c) => setCaps(c))
      .catch(() => setCaps(null));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
    if (!fonts?.ready) {
      setFontsReady(true);
      return;
    }
    let mounted = true;
    void fonts.ready.then(() => mounted && setFontsReady(true)).catch(() => mounted && setFontsReady(true));
    return () => {
      mounted = false;
    };
  }, [open]);

  useEffect(() => {
    if (step !== 'working') return;
    const started = Date.now();
    setElapsed(0);
    const timer = window.setInterval(() => setElapsed(Math.round((Date.now() - started) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, [step]);

  useEffect(() => {
    const el = previewRef.current;
    if (!el) return;
    const measure = () => setScale(clamp((el.clientWidth - 8) / 794, 0.28, 1));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [step, Boolean(draft)]);

  const purposes = caps?.purposes?.length ? caps.purposes : FALLBACK_PURPOSES;
  const intensities = caps?.intensities?.length ? caps.intensities : FALLBACK_INTENSITIES;
  const noteTypes = caps?.noteTypes?.length ? caps.noteTypes : FALLBACK_TYPES;
  const maxChars = caps?.limits.maxInputChars ?? 60_000;
  const maxInstruction = caps?.limits.maxInstructionChars ?? 600;
  const charCount = text.length;
  const wordCount = useMemo(() => text.split(/\s+/).filter(Boolean).length, [text]);
  const wordingOnly = intensity === 'format' || intensity === 'language';
  const aiAvailable = Boolean(caps?.aiAvailable);
  const borderSettings = useMemo<BorderSettings>(
    () => ({ ...DEFAULT_BORDER_SETTINGS, ...(design?.border ?? {}) }),
    [design?.border],
  );

  /* the real A4 packing pass — same renderer, same design CSS, same bounds
     as the editor. The server's conservative pagination is re-packed with
     measured heights so the preview cannot silently clip a block. */
  useEffect(() => {
    if (!doc) {
      setLayout(null);
      setLayoutBusy(false);
      return;
    }
    let cancelled = false;
    setLayoutBusy(true);
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      try {
        const result = paginateAiDoc(doc, { design: design ?? null, pageKind: 'framed', maxPages: 200 });
        if (cancelled) return;
        setLayout(result);
        setLayoutBusy(false);
        setPageIndex((i) => Math.min(i, Math.max(0, result.pageCount - 1)));
      } catch (e) {
        if (cancelled) return;
        setLayoutBusy(false);
        setError(`چیدمان صفحه‌ها اندازه‌گیری نشد: ${(e as Error).message}`);
      }
    }, 120);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [doc, design, fontsReady]);

  const viewDoc = layout?.doc ?? doc;
  const pages = useMemo(() => splitSmartNotePages(viewDoc), [viewDoc]);
  const pageHtml = useMemo(() => pages.map((page) => docJsonToHtml(page.content)), [pages]);
  const overflow = Boolean(
    layout && layout.pageHeights.some((height) => height > 1123 - 60 - 2),
  );

  const generate = useCallback(async (preserveExisting = false) => {
    if (!text.trim()) {
      setError('اول متن خام یا جزوهٔ ناتمام را وارد کنید.');
      return;
    }
    if (charCount > maxChars) {
      setError(`متن بیش از سقف ${faDigits(maxChars)} نویسه است؛ آن را به چند بخش تقسیم کنید.`);
      return;
    }
    const previous = preserveExisting ? draftRef.current : null;
    if (previous?.edited && !window.confirm('پیش‌نویس را ویرایش کرده‌اید؛ تولید مجدد آن ویرایش‌ها را کنار می‌گذارد. ادامه می‌دهید؟')) {
      return;
    }
    setError(null);
    setQaErrors([]);
    if (!previous) {
      setDraft(null);
      setDoc(null);
      setDraftText('');
      setEditText('');
    }
    setLayout(null);
    setPageIndex(0);
    cancelRequestedRef.current = false;
    startSignatureRef.current = getCurrentSignature();
    setStep('working');
    try {
      const res = await aiNotesApi.generate({
        text,
        noteType,
        purpose,
        intensity,
        ...(instruction.trim() ? { instruction: instruction.trim() } : {}),
        ...(title.trim() ? { title: title.trim() } : {}),
      });
      if (cancelRequestedRef.current) {
        void aiNotesApi.discard(res.draft.id).catch(() => undefined);
        return;
      }
      setDraft(res.draft);
      setDoc(res.doc);
      setDraftText(res.draftText);
      setEditText(res.draftText);
      setStep('preview');
      if (previous && previous.id !== res.draft.id && !previous.committedNoteId) {
        void aiNotesApi.discard(previous.id).catch(() => undefined);
      }
    } catch (e) {
      setError((e as Error).message);
      setStep(previous ? 'preview' : 'input');
    }
  }, [text, noteType, purpose, intensity, instruction, title, charCount, maxChars, getCurrentSignature]);

  const revise = useCallback(async () => {
    const current = draftRef.current;
    if (!current) return;
    setBusy(true);
    setError(null);
    try {
      const res = await aiNotesApi.revise({ draftId: current.id, text: editText });
      setDraft(res.draft);
      setDoc(res.doc);
      setDraftText(res.draftText);
      setLayout(null);
      setPageIndex(0);
      setQaErrors(res.errors);
      setStep('preview');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }, [editText]);

  const refine = useCallback(async () => {
    const current = draftRef.current;
    if (!current) return;
    if (!refineInstruction.trim()) {
      setError('تغییر دلخواه را بنویسید (مثلاً «سرفصل‌ها را روشن‌تر کن»).');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await aiNotesApi.refine({ draftId: current.id, instruction: refineInstruction.trim() });
      setDraft(res.draft);
      setDoc(res.doc);
      setDraftText(res.draftText);
      setEditText(res.draftText);
      setLayout(null);
      setPageIndex(0);
      setQaErrors([]);
      setRefineInstruction('');
      setStep('preview');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }, [refineInstruction]);

  const apply = useCallback(async () => {
    const current = draftRef.current;
    if (!current || !layout) {
      setError('تا پایان بازچینش صفحه‌ها صبر کنید.');
      return;
    }
    if (layoutBusy) {
      setError('بازچینش صفحه‌ها در جریان است؛ یک لحظه بعد دوباره تلاش کنید.');
      return;
    }
    if (!pages.length) {
      setError('پیش‌نویس محتوایی برای درج ندارد.');
      return;
    }
    if (proposalIsStale(startSignatureRef.current, getCurrentSignature())) {
      const proceed = window.confirm(
        'محتوای این جزوه از شروع ساخت پیش‌نویس تغییر کرده است. اگر ادامه دهید، پیش‌نویس روی نسخهٔ فعلی درج می‌شود. ادامه می‌دهید؟',
      );
      if (!proceed) return;
    }
    if (mode === 'replace') {
      const proceed = window.confirm(
        'با این کار صفحه‌های فعلی این جزوه جایگزین می‌شوند (در هر صورت یک نسخهٔ پشتیبان و امکان بازگردانی درج وجود دارد). ادامه می‌دهید؟',
      );
      if (!proceed) return;
    }
    setBusy(true);
    setError(null);
    try {
      /* the server gate: same node subset/page-break rules as commit, and the
         text must still be exactly the approved draft */
      await aiNotesApi.validateDoc({ draftId: current.id, doc: layout.doc });
      appliedRef.current = true;
      onApply({ draftId: current.id, doc: layout.doc, mode, title: current.title });
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }, [layout, layoutBusy, pages.length, mode, getCurrentSignature, onApply, onClose]);

  const cancel = useCallback(() => {
    if (step === 'working') cancelRequestedRef.current = true;
    const current = draftRef.current;
    if (current && !appliedRef.current) void aiNotesApi.discard(current.id).catch(() => undefined);
    setDraft(null);
    setDoc(null);
    setDraftText('');
    setEditText('');
    setLayout(null);
    setError(null);
    setQaErrors([]);
    setStep('input');
    setPageIndex(0);
  }, [step]);

  const close = useCallback(() => {
    if (step === 'working') cancelRequestedRef.current = true;
    const current = draftRef.current;
    if (current && !appliedRef.current) void aiNotesApi.discard(current.id).catch(() => undefined);
    onClose();
  }, [step, onClose]);

  const goToPage = (next: number) => {
    const target = clamp(next, 0, Math.max(0, pages.length - 1));
    setPageIndex(target);
    window.requestAnimationFrame(() => {
      document.getElementById(`pn-smart-page-${target}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  };

  return (
    <Modal open={open} onClose={close} title={<span className="inline-flex items-center gap-1.5"><StarsIcon className="h-4 w-4 text-accent-600" aria-hidden="true" /> ساخت هوشمند جزوه</span>} wide>
      {error && (
        <p role="alert" className="mb-4 rounded-xl bg-red-50 px-3.5 py-2.5 text-[0.78125rem] leading-6 text-red-700 dark:bg-red-950/50 dark:text-red-200">
          {error}
        </p>
      )}

      {/* ── 1. raw material + options ─────────────────────────────────── */}
      {step === 'input' && (
        <div className="space-y-4">
          <label className="block">
            <span className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[0.78125rem] font-medium text-ink-700 dark:text-ink-300">
              <span>متن خام، جزوهٔ ناتمام یا یادداشت‌های پراکنده</span>
              <span className="text-[0.6875rem] font-normal text-ink-400">
                {faDigits(wordCount)} کلمه — {faDigits(charCount)} نویسه
              </span>
            </span>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={10}
              spellCheck={false}
              dir="rtl"
              placeholder="هر چیزی را که دارید این‌جا بچسبانید: متن تایپ‌شده، رونویسی کلاس، بریدهٔ کتاب، اصطلاح‌های پزشکی، جدول، سؤال و جواب یا تکه‌های پراکنده. لازم نیست خودتان مرتبش کنید."
              className="w-full resize-y rounded-xl bg-white p-3 text-[0.84375rem] leading-7 pn-shadow-input focus-visible:outline-none placeholder:text-gray-400 dark:bg-surface-1 dark:text-gray-200"
            />
            <span className="mt-1 flex items-center justify-between text-[0.6875rem] text-ink-400">
              <span>هیچ بخشی از متن به‌صورت پنهانی بریده نمی‌شود؛ متن‌های بلند به ترتیب و در چند بخش پردازش می‌شوند.</span>
              <span className={charCount > maxChars ? 'text-red-600 dark:text-red-400' : ''}>سقف {faDigits(maxChars)} نویسه</span>
            </span>
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-[0.78125rem] font-medium text-ink-700 dark:text-ink-300">عنوان جزوه (اختیاری)</span>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={noteTitle || 'مثلاً: فیزیولوژی قلب — سیکل قلبی'}
                autoComplete="off"
                className="min-h-10 w-full rounded-lg bg-white px-3 text-sm pn-shadow-input placeholder:text-gray-400 dark:bg-surface-1 dark:text-gray-200"
              />
            </label>
            <Select label="نوع خروجی" value={noteType} onChange={(e) => setNoteType(e.target.value as AINoteType)}>
              {noteTypes.map((type) => (
                <option key={type.id} value={type.id}>{type.label}</option>
              ))}
            </Select>
          </div>

          <fieldset>
            <legend className="mb-1.5 text-[0.78125rem] font-medium text-ink-700 dark:text-ink-300">این جزوه برای چه هدفی است؟</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {purposes.map((p) => {
                const selected = p.id === purpose;
                return (
                  <label
                    key={p.id}
                    className={`flex cursor-pointer items-start gap-2 rounded-xl px-3 py-2 text-[0.75rem] leading-5 transition-colors ${
                      selected
                        ? 'bg-accent-600/10 pn-shadow-border text-ink-900 dark:text-ink-100'
                        : 'bg-surface-2 text-ink-600 hover:bg-surface-3 dark:text-ink-300'
                    }`}
                  >
                    <input
                      type="radio"
                      name="smart-note-purpose"
                      className="mt-0.5"
                      checked={selected}
                      onChange={() => setPurpose(p.id)}
                    />
                    <span>
                      <span className="block font-semibold">{p.label}</span>
                      <span className="block text-[0.6875rem] text-ink-500 dark:text-ink-400">{p.description}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <fieldset>
            <legend className="mb-1.5 text-[0.78125rem] font-medium text-ink-700 dark:text-ink-300">شدت ویرایش</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {intensities.map((item) => {
                const selected = item.id === intensity;
                return (
                  <label
                    key={item.id}
                    className={`flex cursor-pointer items-start gap-2 rounded-xl px-3 py-2 text-[0.75rem] leading-5 transition-colors ${
                      selected
                        ? 'bg-accent-600/10 pn-shadow-border text-ink-900 dark:text-ink-100'
                        : 'bg-surface-2 text-ink-600 hover:bg-surface-3 dark:text-ink-300'
                    }`}
                  >
                    <input
                      type="radio"
                      name="smart-note-intensity"
                      className="mt-0.5"
                      checked={selected}
                      onChange={() => setIntensity(item.id)}
                    />
                    <span>
                      <span className="block font-semibold">{item.label}</span>
                      <span className="block text-[0.6875rem] text-ink-500 dark:text-ink-400">{item.description}</span>
                    </span>
                  </label>
                );
              })}
            </div>
            {wordingOnly && noteType !== 'full' && (
              <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-[0.6875rem] leading-5 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                با «فقط قالب‌بندی» یا «اصلاح نگارشی» هیچ محتوایی خلاصه نمی‌شود؛ نوع خروجی به «جزوه کامل» برمی‌گردد.
              </p>
            )}
          </fieldset>

          <label className="block">
            <span className="mb-1.5 block text-[0.78125rem] font-medium text-ink-700 dark:text-ink-300">دستور ویژه (اختیاری)</span>
            <input
              value={instruction}
              onChange={(e) => setInstruction(e.target.value.slice(0, maxInstruction))}
              placeholder="مثلاً: همهٔ جزئیات را حفظ کن، یا نکته‌های امتحانی را پررنگ‌تر کن"
              className="min-h-10 w-full rounded-lg bg-white px-3 text-sm pn-shadow-input placeholder:text-gray-400 dark:bg-surface-1 dark:text-gray-200"
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink-100 pt-3 dark:border-ink-800">
            <p className="max-w-lg text-[0.6875rem] leading-5 text-ink-500 dark:text-ink-400">
              {aiAvailable
                ? 'پیش‌نویس با سرویس هوش مصنوعی ساخته می‌شود؛ پیش از درج، خودتان مرور و ویرایش می‌کنید.'
                : 'سرویس هوش مصنوعی برای این حساب فعال نیست؛ پیش‌نویس با موتور ساختاری داخلی ساخته می‌شود و جمله‌ها دست‌نخورده می‌مانند.'}
            </p>
            <ButtonWithSpinner loading={false} disabled={charCount === 0 || charCount > maxChars} onClick={() => void generate()}>
              <MagicWand2Icon className="h-4 w-4" aria-hidden="true" />
              ساخت پیش‌نویس
            </ButtonWithSpinner>
          </div>
        </div>
      )}

      {/* ── 2. working ────────────────────────────────────────────────── */}
      {step === 'working' && (
        <div className="flex flex-col items-center gap-3 py-16 text-center">
          <LoaderIcon className="h-6 w-6 animate-spin text-accent-600" aria-hidden="true" />
          <p className="text-sm font-medium text-ink-800 dark:text-ink-100">در حال خواندن، سازماندهی و قالب‌بندی متن…</p>
          <p className="max-w-md text-[0.75rem] leading-6 text-ink-500 dark:text-ink-400">
            ساختار، تعریف‌ها، جدول‌ها و کادرهای آموزشی از روی همین متن ساخته می‌شوند و سپس بازبینی می‌شوند.
            {elapsed > 0 && <span className="mt-1 block">{faDigits(elapsed)} ثانیه</span>}
          </p>
          <Button variant="secondary" size="sm" onClick={cancel}>لغو</Button>
        </div>
      )}

      {draft && (step === 'preview' || step === 'edit') && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="truncate text-[0.9375rem] font-bold text-ink-900 dark:text-ink-100">{draft.title}</h3>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.71875rem] text-ink-500 dark:text-ink-400">
                <span>{pages.length ? faDigits(pages.length) : '…'} صفحهٔ A4</span>
                <span aria-hidden="true">•</span>
                <span>{draft.provider === 'openai-compatible' ? 'سرویس هوش مصنوعی' : 'موتور ساختاری داخلی'}</span>
                <span aria-hidden="true">•</span>
                <span>{draft.intensity === 'format' ? 'فقط قالب‌بندی' : draft.intensity === 'language' ? 'اصلاح نگارشی' : draft.intensity === 'comprehensive' ? 'آماده‌سازی کامل' : 'بازسازماندهی'}</span>
                {draft.partial && (
                  <>
                    <span aria-hidden="true">•</span>
                    <span className="text-amber-700 dark:text-amber-300">ناتمام</span>
                  </>
                )}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {step === 'preview' ? (
                <>
                  <Button variant="secondary" size="sm" onClick={() => setStep('edit')}>
                    <Pen2Icon className="h-4 w-4" aria-hidden="true" /> ویرایش پیش‌نویس
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => void generate(true)}>
                    <RestartIcon className="h-4 w-4" aria-hidden="true" /> تولید مجدد
                  </Button>
                </>
              ) : (
                <>
                  <Button variant="secondary" size="sm" onClick={() => setStep('preview')} disabled={busy}>انصراف از ویرایش</Button>
                  <ButtonWithSpinner loading={busy} onClick={() => void revise()}>ذخیرهٔ ویرایش</ButtonWithSpinner>
                </>
              )}
            </div>
          </div>

          {draft.partial && draft.progress.total > 1 && (
            <p className="rounded-lg bg-surface-2 px-3 py-2 text-[0.71875rem] text-ink-600 dark:bg-surface-3 dark:text-ink-300">
              پیشرفت تولید: {faDigits(draft.progress.done)} از {faDigits(draft.progress.total)} بخش متن پردازش شد.
            </p>
          )}

          {(qaErrors.length > 0 || draft.warnings.length > 0) && (
            <ul className="space-y-1.5">
              {qaErrors.map((message) => <WarningLine key={message} message={message} code="incomplete" />)}
              {draft.warnings.map((warning, index) => (
                <WarningLine key={`${warning.code}-${index}`} message={warning.message} code={warning.code} />
              ))}
            </ul>
          )}

          {step === 'edit' ? (
            <div>
              <label className="block">
                <span className="mb-1.5 block text-[0.78125rem] font-medium text-ink-700 dark:text-ink-300">ویرایش پیش‌نویس</span>
                <textarea
                  value={editText}
                  onChange={(e) => setEditText(e.target.value)}
                  rows={20}
                  spellCheck={false}
                  dir="rtl"
                  className="w-full resize-y rounded-xl bg-white p-3 font-mono text-[0.78125rem] leading-7 pn-shadow-input focus-visible:outline-none dark:bg-surface-1 dark:text-gray-200"
                />
              </label>
              <p className="mt-2 rounded-lg bg-surface-2 px-3 py-2 text-[0.6875rem] leading-6 text-ink-600 dark:bg-surface-3 dark:text-ink-300">
                <code>#</code> سرفصل، <code>-</code> فهرست، <code>&gt; نکته امتحانی:</code> کادر، <code>:: اصطلاح :: توضیح</code> تعریف،{' '}
                <code>| ستون | ستون |</code> جدول، <code>پرسش:</code> و <code>پاسخ:</code>، <code>$$ فرمول $$</code>. متن اصلی شما دست‌نخورده می‌ماند.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
              <div className="min-w-0" ref={previewRef}>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-2 px-3 py-2 dark:bg-surface-2">
                  <div className="flex items-center gap-1.5 text-[0.71875rem] text-ink-600 dark:text-ink-300">
                    <button
                      type="button"
                      onClick={() => goToPage(pageIndex - 1)}
                      disabled={pageIndex <= 0}
                      className="rounded-md p-1 hover:bg-surface-3 disabled:opacity-30"
                      aria-label="صفحهٔ قبل"
                    >
                      <AltArrowRightIcon className="h-4 w-4" />
                    </button>
                    <span>صفحهٔ {faDigits(pageIndex + 1)} از {faDigits(Math.max(1, pages.length))}</span>
                    <button
                      type="button"
                      onClick={() => goToPage(pageIndex + 1)}
                      disabled={pageIndex >= pages.length - 1}
                      className="rounded-md p-1 hover:bg-surface-3 disabled:opacity-30"
                      aria-label="صفحهٔ بعد"
                    >
                      <AltArrowLeftIcon className="h-4 w-4" />
                    </button>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-[0.65625rem] text-ink-500 dark:text-ink-400">
                    {layoutBusy ? (
                      <><LoaderIcon className="h-3.5 w-3.5 animate-spin" /> بازچینش با اندازهٔ واقعی…</>
                    ) : (
                      <>A4 — ۷۹۴ × ۱۱۲۳ پیکسل</>
                    )}
                  </span>
                </div>

                {layout && !layoutBusy && !overflow && (
                  <p className="mb-2 flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-[0.6875rem] text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
                    <CheckCircleIcon className="h-4 w-4" aria-hidden="true" />
                    همهٔ {faDigits(pages.length)} صفحه در محدودهٔ چاپی A4 جا شدند؛ محتوایی بریده نمی‌شود.
                  </p>
                )}
                {overflow && (
                  <p className="mb-2 flex items-center gap-1.5 rounded-lg bg-amber-50 px-3 py-2 text-[0.6875rem] text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                    <DangerTriangleIcon className="h-4 w-4" aria-hidden="true" />
                    یک بلوک بلندتر از یک صفحه است و در صفحهٔ مستقل قرار گرفت؛ پیش از درج متن را کوتاه‌تر کنید.
                  </p>
                )}

                <div className="rounded-xl bg-ink-100 p-2 dark:bg-surface-1">
                  {pages.map((page, index) => (
                    <div
                      key={`${page.kind}-${index}`}
                      id={`pn-smart-page-${index}`}
                      className="relative mx-auto mb-3 last:mb-0"
                      style={{ width: 794 * scale, height: 1123 * scale }}
                    >
                      <div
                        className={`page-paper page-${page.kind} absolute right-0 top-0 overflow-hidden`}
                        style={{ width: 794, height: 1123, transform: `scale(${scale})`, transformOrigin: 'top right' }}
                      >
                        {page.kind === 'framed' && (
                          <PageBorder settings={borderSettings} title={draft.title} pageNumber={index + 1} totalPages={pages.length} />
                        )}
                        <div className="page-content">
                          <div className="pn-note-design" style={{ height: '100%' }}>
                            <div className="pn-editor-wrap" style={{ height: '100%' }}>
                              <div
                                className="ProseMirror"
                                contentEditable={false}
                                dir="rtl"
                                /* HTML comes from the SAME static schema renderer as
                                   the editor; it is not model HTML */
                                dangerouslySetInnerHTML={{ __html: safeNoteHtml(pageHtml[index] ?? '') }}
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                      <span className="pointer-events-none absolute -bottom-1 left-1 rounded bg-ink-900/70 px-1.5 py-0.5 text-[0.5625rem] text-white">
                        {faDigits(index + 1)} / {faDigits(pages.length)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <aside className="min-w-0 space-y-3">
                <div className="rounded-xl pn-shadow-card p-3">
                  <h4 className="mb-2 flex items-center gap-1.5 text-[0.78125rem] font-bold text-ink-900 dark:text-ink-100">
                    <StarsIcon className="h-4 w-4 text-accent-600" aria-hidden="true" /> درج در این جزوه
                  </h4>
                  <div className="space-y-1.5 text-[0.71875rem] text-ink-600 dark:text-ink-300">
                    <label className="flex cursor-pointer items-start gap-2">
                      <input type="radio" name="smart-note-mode" className="mt-0.5" checked={mode === 'append'} onChange={() => setMode('append')} />
                      <span>
                        <span className="block font-medium text-ink-800 dark:text-ink-100">افزودن صفحه‌های تازه</span>
                        <span className="block text-[0.65625rem] text-ink-500 dark:text-ink-400">پیش‌نویس بعد از صفحهٔ فعلی درج می‌شود؛ متن موجود دست‌نخورده می‌ماند.</span>
                      </span>
                    </label>
                    <label className="flex cursor-pointer items-start gap-2">
                      <input type="radio" name="smart-note-mode" className="mt-0.5" checked={mode === 'replace'} onChange={() => setMode('replace')} />
                      <span>
                        <span className="block font-medium text-ink-800 dark:text-ink-100">جایگزینی صفحه‌های این جزوه</span>
                        <span className="block text-[0.65625rem] text-ink-500 dark:text-ink-400">فقط با تأیید دوباره؛ همیشه قابل بازگردانی است.</span>
                      </span>
                    </label>
                  </div>

                  <Button className="mt-3 w-full justify-center" disabled={busy || layoutBusy} onClick={() => void apply()}>
                    {busy ? 'در حال اعتبارسنجی…' : mode === 'replace' ? 'تأیید و جایگزینی' : 'تأیید و درج در جزوه'}
                  </Button>
                  <Button variant="secondary" size="sm" className="mt-2 w-full justify-center" onClick={close} disabled={busy}>
                    انصراف بدون تغییر
                  </Button>
                  <p className="mt-2 text-[0.625rem] leading-5 text-ink-400">
                    متن فعلی جزوه تا لحظهٔ تأیید شما تغییر نمی‌کند. پس از درج، دکمهٔ «بازگردانی درج» در بالای ویرایشگر قرار می‌گیرد.
                  </p>
                </div>

                <div className="rounded-xl pn-shadow-card p-3">
                  <h4 className="mb-1.5 text-[0.78125rem] font-bold text-ink-900 dark:text-ink-100">تغییر دلخواه</h4>
                  <p className="mb-2 text-[0.65625rem] leading-5 text-ink-500 dark:text-ink-400">
                    {aiAvailable
                      ? 'فقط بخش‌های مربوط تغییر می‌کند؛ بخش‌های دیگر بازتولید نمی‌شوند.'
                      : 'درخواست تغییر آزاد به مدل زبانی نیاز دارد؛ موتور داخلی نمی‌تواند آن را اجرا کند.'}
                  </p>
                  <div className="flex gap-1.5">
                    <input
                      value={refineInstruction}
                      onChange={(e) => setRefineInstruction(e.target.value.slice(0, maxInstruction))}
                      placeholder="مثلاً: سرفصل‌ها روشن‌تر"
                      disabled={!aiAvailable || busy}
                      className="min-h-9 min-w-0 flex-1 rounded-lg bg-white px-2 text-[0.71875rem] pn-shadow-input placeholder:text-gray-400 disabled:opacity-50 dark:bg-surface-1 dark:text-gray-200"
                    />
                    <Button size="sm" disabled={!aiAvailable || !refineInstruction.trim() || busy} onClick={() => void refine()}>
                      {busy ? 'در حال اعمال…' : 'اعمال'}
                    </Button>
                  </div>
                </div>

                <div className="rounded-xl bg-surface-2 p-3 text-[0.65625rem] leading-5 text-ink-500 dark:bg-surface-2 dark:text-ink-400">
                  این پیش‌نمایش، خودِ سند ویرایشگر است: تیتر، جدول، کادر آموزشی و فرمول‌ها همان گره‌های واقعی‌اند و پس از درج با ابزارهای معمولی ویرایش می‌شوند.
                </div>
              </aside>
            </div>
          )}

          {draftText && step === 'preview' && (
            <details className="rounded-xl bg-surface-2 px-3 py-2 text-[0.71875rem] text-ink-600 dark:bg-surface-2 dark:text-ink-300">
              <summary className="cursor-pointer font-medium">مقایسه با متن خام ورودی</summary>
              <div className="mt-2 max-h-48 overflow-y-auto whitespace-pre-wrap leading-6 text-ink-500 dark:text-ink-400" dir="rtl">
                {text.slice(0, 4000) || '—'}
              </div>
            </details>
          )}
        </div>
      )}
    </Modal>
  );
}
