import mongoose, { Schema, model, Document } from 'mongoose';

/**
 * A code mailed to an address that has no account yet.
 *
 * Signup asks for the code right after the email step and only then for a
 * password, so the address is proven before any user document exists — an
 * inbox nobody can read can never become a fake account. Rows are removed
 * by the TTL index below once the code expires.
 */
export interface IPendingEmail extends Document {
  email: string;
  /** SHA-256(peppered with JWT_SECRET); the plain code is only ever mailed */
  codeHash?: string | null;
  expiresAt?: Date | null;
  /** last SUCCESSFUL send — drives the 60s resend throttle */
  sentAt?: Date | null;
  attempts: number;
  verifiedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const PendingEmailSchema = new Schema<IPendingEmail>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    codeHash: { type: String, default: null },
    expiresAt: { type: Date, default: null },
    sentAt: { type: Date, default: null },
    attempts: { type: Number, default: 0 },
    verifiedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

/* expired rows are garbage — let Mongo clean them up instead of a cron */
PendingEmailSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const PendingEmail = model<IPendingEmail>('PendingEmail', PendingEmailSchema);
