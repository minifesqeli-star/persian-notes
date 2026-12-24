import mongoose, { Schema, model, Document } from 'mongoose';

export type UserRole = 'user' | 'admin';

export interface IUser extends Document {
  name: string;
  email: string;
  /** Optional mobile sign-in identity, normalized to 09xxxxxxxxx. */
  phone?: string | null;
  phoneVerified?: boolean;
  passwordHash: string;
  /** 'admin' unlocks /api/admin (user + resource management). Everyone else
   *  is 'user'; unknown/legacy documents default to it, so no migration. */
  role: UserRole;
  /** Set only by the consulting operator CLI, bound to this account and address. */
  consultPasswordOnlyFor?: string;
  /** admin-imposed block: requireAuth rejects every request from a blocked
   *  account (its tokens die too — the admin action also bumps tokenVersion). */
  blocked: boolean;
  /** bumped on logout / password change — tokens with an older value are
   *  rejected by requireAuth, so a logout invalidates the session SERVER-side
   *  (a stolen bearer token cannot outlive the user's own logout). */
  tokenVersion: number;
  lastLoginAt?: Date | null;
  /** small data-URL image (≤150 KB, image/*) — validated at the API layer;
   *  null = no custom avatar (the UI falls back to name initials) */
  avatar?: string | null;
  /** public user ID (آیدی) — optional handle, latin/digits/_/- only.
   *  NOT a login credential (login stays email-based); unique + sparse so
   *  existing users without one keep loading. */
  username?: string | null;
  /** Email ownership confirmed with a 6-digit code. `default: true` is
   *  deliberate: documents that predate this field (and every account made
   *  while EMAIL_VERIFICATION is off) keep working — only a signup that
   *  actually required verification writes `false` explicitly. */
  emailVerified: boolean;
  /** SHA-256(peppered with JWT_SECRET) of the pending code — the code itself
   *  is never stored, so a database leak cannot be replayed. */
  emailVerifyCodeHash?: string | null;
  emailVerifyExpiresAt?: Date | null;
  /** last SUCCESSFUL send (drives the 60s resend throttle) */
  emailVerifySentAt?: Date | null;
  emailVerifyAttempts: number;
  /** Google account id (the token's `sub`) when the account signs in with
   *  Google. Null for password-only accounts. Unique among real ids only —
   *  see the partial index below. */
  googleId?: string | null;
  /** consent captured on the last signup step: announcement/educational mail.
   *  Default false — an opt-in nobody ticked is not an opt-in. */
  marketingOptIn: boolean;
  /** when the terms were accepted at signup (null for accounts that predate
   *  the checkbox); kept as evidence, never shown to other users */
  termsAcceptedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    phone: { type: String, default: null, trim: true },
    phoneVerified: { type: Boolean, default: false },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['user', 'admin'], default: 'user', index: true },
    consultPasswordOnlyFor: { type: String, select: false },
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
    googleId: { type: String, default: null },
    marketingOptIn: { type: Boolean, default: false },
    termsAcceptedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

/* unique ONLY among real handles (nulls excluded — see the field comment):
 * partialFilterExpression $type:string is the MongoDB-documented pattern
 * for «unique when present» that survives explicit null defaults. */
UserSchema.index(
  { username: 1 },
  { unique: true, partialFilterExpression: { username: { $type: 'string' } } }
);

/* the same «unique when present» pattern for the Google account id: many
 * accounts have none (they would all collide as null), a real id appears
 * exactly once. */
UserSchema.index(
  { googleId: 1 },
  { unique: true, partialFilterExpression: { googleId: { $type: 'string' } } }
);

/* the phone identity is optional, but when present it is unique. */
UserSchema.index(
  { phone: 1 },
  { unique: true, partialFilterExpression: { phone: { $type: 'string' } } }
);

export const User = model<IUser>('User', UserSchema);
