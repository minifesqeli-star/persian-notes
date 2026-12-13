import mongoose, { Schema, model, Document } from 'mongoose';

/**
 * A password-reset code mailed to an address that HAS an account.
 *
 * Deliberately a separate collection from PendingEmail: a reset request must
 * never overwrite (or be consumed as) a signup verification code for the same
 * address, and vice versa. Rows disappear through the TTL index below once the
 * code expires, so a successful reset only has to delete its own row.
 */
export interface IPasswordReset extends Document {
  email: string;
  /** SHA-256(peppered with JWT_SECRET + a 'reset' label); the code is only mailed */
  codeHash?: string | null;
  expiresAt?: Date | null;
  /** last SUCCESSFUL send — drives the 60s resend throttle */
  sentAt?: Date | null;
  attempts: number;
  createdAt: Date;
  updatedAt: Date;
}

const PasswordResetSchema = new Schema<IPasswordReset>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    codeHash: { type: String, default: null },
    expiresAt: { type: Date, default: null },
    sentAt: { type: Date, default: null },
    attempts: { type: Number, default: 0 },
  },
  { timestamps: true }
);

PasswordResetSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const PasswordReset = model<IPasswordReset>('PasswordReset', PasswordResetSchema);
