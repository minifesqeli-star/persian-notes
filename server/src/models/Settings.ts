import mongoose, { Schema, model, Document, Types } from 'mongoose';

export interface ISettings extends Document {
  userId: Types.ObjectId;
  theme: 'light' | 'dark' | 'system';
  editor: {
    fontSize: number;
    lineHeight: number;
    fontFamily: string;
    /** کادرهای آموزشی customization — legacy string or full object */
    eduBlocks?: Record<string, unknown> | string;
  };
  export: {
    pageSize: 'A4';
    margin: number;
    fontSize: number;
    lineHeight: number;
    showPageNumbers: boolean;
    showHeader: boolean;
    showFooter: boolean;
    headerText: string;
    footerText: string;
    showCover: boolean;
  };
  ai: {
    autoVersionBeforeAI: boolean;
    /** use the user's own OpenAI-compatible provider instead of the app key */
    useOwnKey: boolean;
    provider: 'openai' | 'openrouter' | 'groq' | 'custom';
    /** OpenAI-compatible API base (…/v1); validated + SSRF-checked server-side */
    baseUrl: string;
    model: string;
    /** AES-256-GCM ciphertext — NEVER returned by the API */
    apiKeyEnc: string;
    /** last four characters only, for the masked UI hint */
    keyHint: string;
    /** what happens when the user's key is missing/fails */
    fallback: 'app' | 'local' | 'none';
    /** optional completion budget for the user's own model */
    maxTokens?: number;
    /** optional reasoning effort (reasoning models only) */
    reasoningEffort?: 'low' | 'medium' | 'high' | null;
    /** default design studio preset values for NEW AI drafts */
    defaultNoteDesign?: Record<string, unknown>;
  };
  /** اعلان‌ها — account-level preferences (this doc is per-user) + where the
   *  in-app toast layer renders. Channels that do not exist yet (email /
   *  browser push) are deliberately NOT modelled — no fake switches. */
  notifications: {
    position: 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left';
    prefs: {
      collabJoined: boolean;
      collabEdited: boolean;
      collabLeft: boolean;
      docMajorChange: boolean;
      docShare: boolean;
      docAccessChange: boolean;
      systemSave: boolean;
      systemError: boolean;
      systemWarning: boolean;
      systemUpdate: boolean;
    };
  };
  /** ظاهر و تجربه — the chosen fallback-avatar preset. Users who have not
   *  uploaded a picture get one of the deterministic bot profiles; this
   *  lets THEM pick which one instead of living with the name-hash pick.
   *  'auto' = the legacy name-hash behaviour. */
  avatarPreset: string;
  /** ظاهر و تجربه — the selected appearance palette id (one of the seven
   *  palettes the client ships in src/theme/palettes.ts: primary +
   *  background pair that drives the chrome's colours). Stored as an id
   *  (never the colours) so the client stays the single source of truth
   *  and unknown/legacy ids degrade to the default palette. */
  palette: string;
  /** SITE FEEL — the whole application chrome: font family (fonts.ts), root
   *  font size, border style and the base corner radius (uiCustomization.ts).
   *  Stored as plain names/numbers (never CSS strings); unknown values fall
   *  back to the client defaults. The A4 document is unaffected. */
  ui: {
    fontFamily: string;
    fontSize: number;
    borderStyle: 'solid' | 'dashed' | 'dotted' | 'double' | 'none';
    radius: number;
  };
  border: {
    enabled: boolean;
    style: 'classic' | 'double' | 'ornate' | 'minimal' | 'none';
    primaryColor: string;
    secondaryColor: string;
    thickness: number;
    cornerDecoration: boolean;
    showHeader: boolean;
    showFooter: boolean;
    showPageNumbers: boolean;
    sideLabel: string;
    /** lesson/chapter label in the frame's top header slot (item 16) */
    headerLabel?: string;
  };
  createdAt: Date;
  updatedAt: Date;
}

const SettingsSchema = new Schema<ISettings>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    theme: { type: String, enum: ['light', 'dark', 'system'], default: 'system' },
    editor: {
      type: new Schema(
        {
          fontSize: { type: Number, default: 16 },
          lineHeight: { type: Number, default: 2 },
          fontFamily: { type: String, default: 'Vazirmatn' },
          /** کادرهای آموزشی customization — stored as a mixed sub-doc so
              the client owns the shape (and old string values keep loading) */
          eduBlocks: { type: Schema.Types.Mixed, default: undefined },
        },
        { _id: false }
      ),
      default: () => ({}),
    },        export: {
          type: new Schema(
            {
              pageSize: { type: String, default: 'A4' },
              margin: { type: Number, default: 20 },
              fontSize: { type: Number, default: 13 },
              lineHeight: { type: Number, default: 1.9 },
              showPageNumbers: { type: Boolean, default: true },
              showHeader: { type: Boolean, default: true },
              showFooter: { type: Boolean, default: true },
              headerText: { type: String, default: '' },
              footerText: { type: String, default: '' },
              showCover: { type: Boolean, default: false },
            },
            { _id: false }
          ),
          default: () => ({}),
        },
    ai: {
      type: new Schema(
        {
          autoVersionBeforeAI: { type: Boolean, default: true },
          useOwnKey: { type: Boolean, default: false },
          provider: { type: String, enum: ['openai', 'openrouter', 'groq', 'custom'], default: 'openai' },
          baseUrl: { type: String, default: '', maxlength: 500 },
          model: { type: String, default: 'gpt-4o-mini', maxlength: 160 },
          apiKeyEnc: { type: String, default: '', maxlength: 4000 },
          keyHint: { type: String, default: '', maxlength: 12 },
          fallback: { type: String, enum: ['app', 'local', 'none'], default: 'local' },
          /** optional completion budget; reasoning models get it as
           *  max_completion_tokens, legacy models as max_tokens */
          maxTokens: { type: Number, default: undefined, min: 1, max: 200000 },
          /** optional reasoning effort — sent only to reasoning models */
          reasoningEffort: { type: String, enum: ['low', 'medium', 'high'], default: undefined },
          /** client-owned design shape, validated by sanitizeNoteDesign */
          defaultNoteDesign: { type: Schema.Types.Mixed, default: undefined },
        },
        { _id: false }
      ),
      default: () => ({}),
    },
    notifications: {
      type: new Schema(
        {
          position: {
            type: String,
            enum: ['top-right', 'top-left', 'bottom-right', 'bottom-left'],
            default: 'bottom-left',
          },
          prefs: {
            type: new Schema(
              {
                collabJoined: { type: Boolean, default: true },
                collabEdited: { type: Boolean, default: false },
                collabLeft: { type: Boolean, default: false },
                docMajorChange: { type: Boolean, default: true },
                docShare: { type: Boolean, default: true },
                docAccessChange: { type: Boolean, default: true },
                systemSave: { type: Boolean, default: false },
                systemError: { type: Boolean, default: true },
                systemWarning: { type: Boolean, default: true },
                systemUpdate: { type: Boolean, default: true },
              },
              { _id: false }
            ),
            default: () => ({}),
          },
        },
        { _id: false }
      ),
      default: () => ({}),
    },
    border: {
      type: new Schema(
        {
          enabled: { type: Boolean, default: true },
          style: { type: String, enum: ['classic', 'double', 'ornate', 'minimal', 'none'], default: 'classic' },
          primaryColor: { type: String, default: '#1e3a5f' },
          secondaryColor: { type: String, default: '#c5a24d' },
          thickness: { type: Number, default: 1 },
          cornerDecoration: { type: Boolean, default: true },
          showHeader: { type: Boolean, default: true },
          showFooter: { type: Boolean, default: true },
          showPageNumbers: { type: Boolean, default: true },
          sideLabel: { type: String, default: '' },
          /** WITHOUT this line mongoose strict mode SILENTLY DROPPED the field
           *  on save() — the zod layer passed it through but the سربرگ never
           *  persisted (the «بازه/قالب اعمال نمیشه» report) */
          headerLabel: { type: String, default: '' },
        },
        { _id: false }
      ),
      default: () => ({}),
    },
    avatarPreset: { type: String, default: 'auto', maxlength: 40 },
    palette: { type: String, default: 'ocean-blue', maxlength: 40 },
    ui: {
      type: new Schema(
        {
          fontFamily: { type: String, default: 'Sahel', maxlength: 60 },
          fontSize: { type: Number, default: 16, min: 12, max: 20 },
          borderStyle: {
            type: String,
            enum: ['solid', 'dashed', 'dotted', 'double', 'none'],
            default: 'solid',
          },
          /* base corner radius of the chrome — 2px is the shipped «تیز» look
             (was 8 = stock Tailwind roundness). db.ts migrates old docs. */
          radius: { type: Number, default: 2, min: 0, max: 20 },
        },
        { _id: false }
      ),
      default: () => ({}),
    },
  },
  { timestamps: true }
);

export const Settings = model<ISettings>('Settings', SettingsSchema);
