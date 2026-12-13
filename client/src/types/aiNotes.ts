/* Types shared with server/src/services/ai/notes/types.ts — the validated IR
   the generator returns. Nothing here is HTML: the preview and the document
   are both projected from these blocks. */

export type AINoteType = 'full' | 'exam' | 'summary' | 'flashcards' | 'tree';

export interface NoteTypeInfo {
  id: AINoteType;
  label: string;
  description: string;
}

/** what the note is FOR — emphasis only, never new facts */
export type AINotePurpose = 'general' | 'lecture' | 'textbook' | 'exam' | 'medical' | 'research';

/** how far the editor may go; `format` / `language` never summarize */
export type AIEditIntensity = 'format' | 'language' | 'reorganize' | 'comprehensive';

export interface AINotePurposeInfo {
  id: AINotePurpose;
  label: string;
  description: string;
}

export interface AIEditIntensityInfo {
  id: AIEditIntensity;
  label: string;
  description: string;
}

export type AINoteCalloutKind = 'definition' | 'important' | 'exam' | 'warning' | 'summary';

export type AINoteBlock =
  | { kind: 'heading'; level: 1 | 2 | 3; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'bullets'; items: string[] }
  | { kind: 'numbers'; items: string[] }
  | { kind: 'keyterm'; term: string; text: string }
  | { kind: 'callout'; variant: AINoteCalloutKind; title?: string; text: string }
  | { kind: 'example'; title?: string; text: string }
  | { kind: 'table'; header: string[]; rows: string[][] }
  | { kind: 'question'; question: string; answer: string }
  | { kind: 'formula'; latex: string };

export interface AINoteSection {
  id: string;
  title: string;
  level: 1 | 2 | 3;
  blocks: AINoteBlock[];
}

export type AINoteWarningCode =
  | 'ambiguous_source'
  | 'suspected_transcription'
  | 'lost_numbers'
  | 'lost_terms'
  | 'unsupported_structure'
  | 'incomplete'
  | 'summary_document'
  | 'intensity'
  | 'local_engine';

export interface AINoteWarning {
  code: AINoteWarningCode;
  message: string;
  sectionId?: string;
}

export interface AINoteDraft {
  id: string;
  noteType: AINoteType;
  purpose: AINotePurpose;
  intensity: AIEditIntensity;
  title: string;
  sections: AINoteSection[];
  warnings: AINoteWarning[];
  provider: 'local-structurer' | 'openai-compatible';
  partial: boolean;
  progress: { done: number; total: number };
  edited: boolean;
  committedNoteId?: string;
}

export interface AINoteCapabilities {
  provider: string;
  aiAvailable: boolean;
  /** which credential actually resolved for this account */
  providerSource?: 'user' | 'app' | 'local';
  usingUserKey?: boolean;
  model?: string | null;
  fallback?: 'app' | 'local' | 'none';
  reason?: string | null;
  appAvailable?: boolean;
  noteTypes: NoteTypeInfo[];
  purposes?: AINotePurposeInfo[];
  intensities?: AIEditIntensityInfo[];
  limits: { maxInputChars: number; maxSections: number; maxInstructionChars?: number };
}

export type AIProviderId = 'openai' | 'openrouter' | 'groq' | 'custom';

/** «تنظیمات هوش مصنوعی» — the API NEVER returns the key, only a hint. */
export interface AISettingsSummary {
  useOwnKey: boolean;
  provider: AIProviderId;
  baseUrl: string;
  model: string;
  fallback: 'app' | 'local' | 'none';
  keyHint: string;
  hasKey: boolean;
  providerLabel: string;
  app: { available: boolean; model: string | null };
  defaultNoteDesign: Record<string, unknown> | null;
}

export interface AISettingsSave {
  useOwnKey?: boolean;
  provider?: AIProviderId;
  baseUrl?: string;
  model?: string;
  /** write-only; omitted keeps the stored key */
  apiKey?: string;
  fallback?: 'app' | 'local' | 'none';
}
