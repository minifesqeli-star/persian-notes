import { Schema, model } from 'mongoose';
const SettingsSchema = new Schema({
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    theme: { type: String, enum: ['light', 'dark', 'system'], default: 'system' },
    editor: {
        type: new Schema({
            fontSize: { type: Number, default: 16 },
            lineHeight: { type: Number, default: 2 },
            fontFamily: { type: String, default: 'Vazirmatn' },
            /** کادرهای آموزشی customization — stored as a mixed sub-doc so
                the client owns the shape (and old string values keep loading) */
            eduBlocks: { type: Schema.Types.Mixed, default: undefined },
        }, { _id: false }),
        default: () => ({}),
    }, export: {
        type: new Schema({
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
        }, { _id: false }),
        default: () => ({}),
    },
    ai: {
        type: new Schema({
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
        }, { _id: false }),
        default: () => ({}),
    },
    notifications: {
        type: new Schema({
            position: {
                type: String,
                enum: ['top-right', 'top-left', 'bottom-right', 'bottom-left'],
                default: 'bottom-left',
            },
            prefs: {
                type: new Schema({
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
                }, { _id: false }),
                default: () => ({}),
            },
        }, { _id: false }),
        default: () => ({}),
    },
    border: {
        type: new Schema({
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
        }, { _id: false }),
        default: () => ({}),
    },
    avatarPreset: { type: String, default: 'auto', maxlength: 40 },
    palette: { type: String, default: 'ocean-blue', maxlength: 40 },
    ui: {
        type: new Schema({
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
        }, { _id: false }),
        default: () => ({}),
    },
}, { timestamps: true });
export const Settings = model('Settings', SettingsSchema);
