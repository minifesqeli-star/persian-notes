import { Schema, model, Document } from 'mongoose';

/**
 * A one-time code texted to a mobile number that has no account yet.
 *
 * The code is sent before the user document exists, so the phone is proven
 * before signup can finish. Rows expire with the code and are removed by the
 * TTL index below.
 */
export interface IPendingPhone extends Document {
  phone: string;
  /** SHA-256(peppered with JWT_SECRET); the plain code is only sent by SMS */
  codeHash?: string | null;
  expiresAt?: Date | null;
  /** last SUCCESSFUL send — drives the 60s resend throttle */
  sentAt?: Date | null;
  attempts: number;
  createdAt: Date;
  updatedAt: Date;
}

const PendingPhoneSchema = new Schema<IPendingPhone>(
  {
    phone: { type: String, required: true, unique: true, trim: true },
    codeHash: { type: String, default: null },
    expiresAt: { type: Date, default: null },
    sentAt: { type: Date, default: null },
    attempts: { type: Number, default: 0 },
  },
  { timestamps: true },
);

PendingPhoneSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const PendingPhone = model<IPendingPhone>('PendingPhone', PendingPhoneSchema);
