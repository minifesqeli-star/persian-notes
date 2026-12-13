/* ════════════════════════════════════════════════════════════════════════
   AI NOTE GENERATOR — shared types.

   The generated note is described in a small, VALIDATED intermediate
   representation (IR) that only knows the block kinds the editor can
   actually render. Nothing here is HTML: the client previews the IR through
   the TipTap JSON projection (one schema, one renderer) and the commit step
   turns the SAME IR into canonical TipTap nodes.

   STRICT SOURCE FIDELITY is expressed by the fact that every string in the
   IR is either (a) a verbatim slice of the supplied lesson text, or
   (b) a structural label from STRUCTURAL_LABELS below (headings, table
   headers, …). The pipeline never manufactures scientific content.
   ════════════════════════════════════════════════════════════════════════ */

/** the five generation modes the user picks from */
export type NoteType = 'full' | 'exam' | 'summary' | 'flashcards' | 'tree';

export interface NoteTypeInfo {
  id: NoteType;
  label: string;
  description: string;
}

export const NOTE_TYPES: NoteTypeInfo[] = [
  {
    id: 'full',
    label: 'جزوه کامل و آموزشی',
    description: 'همهٔ محتوای آموزشی متن، با سرفصل و زیرعنوان و تعریف‌ها و مثال‌ها — بدون خلاصه‌سازی.',
  },
  {
    id: 'exam',
    label: 'جزوه امتحانی و نکته‌محور',
    description: 'تعریف‌ها، اعداد، مقایسه‌ها و نکته‌هایی که خودِ متن روی آن‌ها تأکید کرده است.',
  },
  {
    id: 'summary',
    label: 'خلاصه مرور سریع',
    description: 'فشرده‌ترین شکل همان محتوا، با حفظ اعداد، تعریف‌ها و قیدهای مهم.',
  },
  {
    id: 'flashcards',
    label: 'فلش‌کارت و پرسش‌وپاسخ',
    description: 'پرسش‌هایی که فقط با همین متن پاسخ داده می‌شوند، همراه پاسخ خودِ متن.',
  },
  {
    id: 'tree',
    label: 'جزوه ساختاریافته با نمودار درختی',
    description: 'همان مطالب در قالب درخت موضوعی: ریشه، شاخه‌ها و زیرشاخه‌ها.',
  },
];

export const NOTE_TYPE_IDS: NoteType[] = NOTE_TYPES.map((t) => t.id);

export function isNoteType(v: unknown): v is NoteType {
  return typeof v === 'string' && (NOTE_TYPE_IDS as string[]).includes(v);
}

/* ── document purpose + editing intensity ───────────────────────────────
   Two independent decisions the user may leave to the defaults:
     purpose   — what the note is FOR (drives emphasis, never new facts)
     intensity — how far the editor may go (formatting only … full editing)
   Both are structural choices: neither is allowed to invent content, and
   `format` / `language` can never summarize.
   ──────────────────────────────────────────────────────────────────────── */

export type NotePurpose = 'general' | 'lecture' | 'textbook' | 'exam' | 'medical' | 'research';

export interface NotePurposeInfo {
  id: NotePurpose;
  label: string;
  description: string;
}

export const NOTE_PURPOSES: NotePurposeInfo[] = [
  {
    id: 'general',
    label: 'محتوای آموزشی عمومی',
    description: 'ساختار و قالب‌بندی بر اساس خود متن، بدون فرض دربارهٔ نوع کلاس.',
  },
  {
    id: 'lecture',
    label: 'جزوهٔ کلاس و سخنرانی',
    description: 'مطالب کلاس با ترتیب ارائه، تأکیدهای مدرس و مثال‌های گفته‌شده.',
  },
  {
    id: 'textbook',
    label: 'یادداشت کتاب درسی',
    description: 'سرفصل‌های کتاب، تعریف‌ها و توضیح‌های فصل، بدون خلاصه‌سازی.',
  },
  {
    id: 'exam',
    label: 'مرور و جمع‌بندی امتحانی',
    description: 'تعریف‌ها، اعداد، مقایسه‌ها و نکته‌هایی که خود متن بر آن‌ها تأکید کرده.',
  },
  {
    id: 'medical',
    label: 'یادداشت پزشکی و علوم زیستی',
    description: 'اصطلاحات لاتین، اعداد، دوزها و واحدها عیناً حفظ می‌شوند.',
  },
  {
    id: 'research',
    label: 'یادداشت پژوهشی',
    description: 'مفاهیم، تعریف‌ها، روش‌ها و یافته‌های موجود در متن با همان دقت.',
  },
];

export const NOTE_PURPOSE_IDS: NotePurpose[] = NOTE_PURPOSES.map((p) => p.id);

export function isNotePurpose(v: unknown): v is NotePurpose {
  return typeof v === 'string' && (NOTE_PURPOSE_IDS as string[]).includes(v);
}

export type EditIntensity = 'format' | 'language' | 'reorganize' | 'comprehensive';

export interface EditIntensityInfo {
  id: EditIntensity;
  label: string;
  description: string;
}

export const EDIT_INTENSITIES: EditIntensityInfo[] = [
  {
    id: 'format',
    label: 'فقط قالب‌بندی',
    description: 'واژه‌ها و جمله‌ها دست‌نخورده می‌مانند؛ فقط تیتر، فهرست، جدول و کادرهای ساختاری.',
  },
  {
    id: 'language',
    label: 'قالب‌بندی + اصلاح نگارشی',
    description: 'املا، نیم‌فاصله و سجاوندی اصلاح می‌شود؛ معنا و اصطلاح‌ها تغییر نمی‌کنند.',
  },
  {
    id: 'reorganize',
    label: 'بازسازماندهی آموزشی',
    description: 'مطالب مرتبط کنار هم می‌آیند، تکرار غیرلازم حذف می‌شود و توضیح‌ها روان‌تر می‌شوند.',
  },
  {
    id: 'comprehensive',
    label: 'آماده‌سازی کامل جزوه',
    description: 'ویرایش و سازماندهی کامل، با حفظ همهٔ جزئیات، اعداد و قیدهای متن منبع.',
  },
];

export const EDIT_INTENSITY_IDS: EditIntensity[] = EDIT_INTENSITIES.map((i) => i.id);

export function isEditIntensity(v: unknown): v is EditIntensity {
  return typeof v === 'string' && (EDIT_INTENSITY_IDS as string[]).includes(v);
}

export const DEFAULT_NOTE_PURPOSE: NotePurpose = 'general';
export const DEFAULT_EDIT_INTENSITY: EditIntensity = 'reorganize';

/** intensities that must never summarize a source */
export function isWordingPreserving(intensity: EditIntensity): boolean {
  return intensity === 'format' || intensity === 'language';
}

/* ── the IR ──────────────────────────────────────────────────────────────
   Only these block kinds may reach the document; `validate.ts` rejects
   anything else and the conversion in `tipTap.ts` has an exhaustive switch,
   so a new kind cannot silently end up as a random node.
   ────────────────────────────────────────────────────────────────────── */

export type CalloutKind = 'definition' | 'important' | 'exam' | 'warning' | 'summary';

export type Block =
  /** section/subsection title (levels 1..3 map to h1..h3) */
  | { kind: 'heading'; level: 1 | 2 | 3; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'bullets'; items: string[] }
  | { kind: 'numbers'; items: string[] }
  /** تعریف / اصطلاح کلیدی — rendered as the existing keyTermBlock */
  | { kind: 'keyterm'; term: string; text: string }
  /** نکته/توجه/نکته امتحانی — the existing calloutBlock families */
  | { kind: 'callout'; variant: CalloutKind; title?: string; text: string }
  /** مثال — the existing exampleBlock */
  | { kind: 'example'; title?: string; text: string }
  /** real table node (header row + rectangular body) */
  | { kind: 'table'; header: string[]; rows: string[][] }
  /** پرسش و پاسخ — the existing questionBlock (answer shown at the end) */
  | { kind: 'question'; question: string; answer: string }
  /** structured equation from LaTeX that was present in the source */
  | { kind: 'formula'; latex: string };

export type BlockKind = Block['kind'];

export interface SourceSpan {
  /** character offsets into the NORMALIZED source text */
  start: number;
  end: number;
}

export interface DraftSection {
  id: string;
  /** the section title (always present — headings are structural, never facts) */
  title: string;
  /** 1 = main section, 2 = subsection, 3 = inside a subsection */
  level: 1 | 2 | 3;
  blocks: Block[];
  /** traceability: the passage this section was derived from (internal only) */
  sourceSpan: SourceSpan | null;
}

export type WarningCode =
  | 'ambiguous_source'
  | 'suspected_transcription'
  | 'lost_numbers'
  | 'lost_terms'
  | 'unsupported_structure'
  | 'incomplete'
  | 'summary_document'
  | 'intensity'
  | 'local_engine';

export interface DraftWarning {
  code: WarningCode;
  message: string;
  sectionId?: string;
}

export type DraftProvider = 'local-structurer' | 'openai-compatible';

export interface NoteDraft {
  id: string;
  /** owner — drafts are private to the account that generated them */
  ownerId: string;
  noteType: NoteType;
  purpose: NotePurpose;
  intensity: EditIntensity;
  /** the user's optional free-text instruction for this generation */
  instruction?: string;
  title: string;
  sections: DraftSection[];
  warnings: DraftWarning[];
  provider: DraftProvider;
  /** true when a long source could not be fully processed in this job */
  partial: boolean;
  /** completed/total section counts (long-input progress + resume) */
  progress: { done: number; total: number };
  /** the user edited the draft in the preview → regeneration must confirm */
  edited: boolean;
  createdAt: number;
  /** set exactly once by the commit route (idempotency anchor) */
  committedNoteId?: string;
}

/** what the client receives — no source offsets, no owner ids */
export interface PublicDraft {
  id: string;
  noteType: NoteType;
  purpose: NotePurpose;
  intensity: EditIntensity;
  title: string;
  sections: DraftSection[];
  warnings: DraftWarning[];
  provider: DraftProvider;
  partial: boolean;
  progress: { done: number; total: number };
  edited: boolean;
  committedNoteId?: string;
}

export function publicDraft(d: NoteDraft): PublicDraft {
  return {
    id: d.id,
    noteType: d.noteType,
    purpose: d.purpose,
    intensity: d.intensity,
    title: d.title,
    sections: d.sections.map((s) => ({ ...s, sourceSpan: null })),
    warnings: d.warnings,
    provider: d.provider,
    partial: d.partial,
    progress: d.progress,
    edited: d.edited,
    ...(d.committedNoteId ? { committedNoteId: d.committedNoteId } : {}),
  };
}

/** structural labels the pipeline may add — never scientific content */
export const STRUCTURAL_LABELS = {
  tableHeaderTerm: 'موضوع',
  tableHeaderDetail: 'توضیح',
  exampleTitle: 'مثال',
  treeRoot: 'ساختار موضوع',
  summaryNote: 'این سند خلاصهٔ متن ورودی است و همهٔ جزئیات متن اصلی را ندارد.',
  emptyInput: 'متنی برای ساخت جزوه وارد نشده است.',
} as const;

/** hard limits (also enforced by the route schema) */
export const NOTE_GEN_LIMITS = {
  /** characters of lesson text accepted in one request */
  maxInputChars: 60_000,
  /** a single chunk handed to a model / the local structurer */
  chunkChars: 9_000,
  /** sections per document */
  maxSections: 60,
  /** blocks per section */
  maxBlocksPerSection: 80,
  /** retries for one provider call */
  maxProviderRetries: 2,
  /** characters of optional free-text instruction */
  maxInstructionChars: 600,
  /** how long a generated draft stays committable */
  draftTtlMs: 2 * 60 * 60 * 1000,
} as const;
