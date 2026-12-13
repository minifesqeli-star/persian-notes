import { Schema, model } from 'mongoose';
const UserSchema = new Schema({
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['user', 'admin'], default: 'user', index: true },
    blocked: { type: Boolean, default: false, index: true },
    tokenVersion: { type: Number, required: true, default: 0 },
    lastLoginAt: { type: Date, default: null },
    avatar: { type: String, default: null },
    username: {
        type: String,
        default: null,
        lowercase: true,
        trim: true,
        /* NOT `unique: true, sparse: true` here — a sparse index still INDEXES
         * explicit `null` values (sparse only skips MISSING fields), so the
         * second registered user's `username: null` hit E11000 on username_1
         * and EVERY later registration failed with «قبلاً استفاده شده است».
         * The unique constraint lives in the partial index below, which only
         * indexes documents where username is an actual string. */
        match: [/^[a-z0-9_-]{3,24}$/, 'آیدی نامعتبر است'],
    },
    emailVerified: { type: Boolean, default: true },
    emailVerifyCodeHash: { type: String, default: null },
    emailVerifyExpiresAt: { type: Date, default: null },
    emailVerifySentAt: { type: Date, default: null },
    emailVerifyAttempts: { type: Number, default: 0 },
}, { timestamps: true });
/* unique ONLY among real handles (nulls excluded — see the field comment):
 * partialFilterExpression $type:string is the MongoDB-documented pattern
 * for «unique when present» that survives explicit null defaults. */
UserSchema.index({ username: 1 }, { unique: true, partialFilterExpression: { username: { $type: 'string' } } });
export const User = model('User', UserSchema);
