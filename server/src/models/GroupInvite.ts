import mongoose, { Schema, model, Document, Types } from 'mongoose';

/** Shareable invitation LINK for a group — a bearer token carried in the
 *  URL (/groups/join/:token). Any active member may mint one (permission
 *  group.inviteMembers); plain members only see/revoke links they created,
 *  owner/admins manage every link of the group. This row is the SOURCE OF
 *  TRUTH for validity — revoked/expired/exhausted checks always hit the DB,
 *  never a value embedded in the client. */
export interface IGroupInvite extends Document {
  groupId: Types.ObjectId;
  /** opaque bearer token (base64url, ≥128 bits of entropy) — the link IS
   *  the credential, so it must be unguessable */
  token: string;
  createdBy: Types.ObjectId;
  /** successful joins allowed through this link — null = unlimited */
  maxUses: number | null;
  /** how many joins already happened through this link */
  uses: number;
  /** absolute expiry instant — null = never expires */
  expiresAt: Date | null;
  revoked: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const GroupInviteSchema = new Schema<IGroupInvite>(
  {
    groupId: { type: Schema.Types.ObjectId, ref: 'Group', required: true, index: true },
    token: { type: String, required: true, unique: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    maxUses: { type: Number, default: null, min: 1 },
    uses: { type: Number, default: 0, min: 0 },
    expiresAt: { type: Date, default: null },
    revoked: { type: Boolean, default: false },
  },
  { timestamps: true }
);

/* access patterns: list a group's links (newest first); the unique token
   index is the lookup path for /groups/join/:token */
GroupInviteSchema.index({ groupId: 1, createdAt: -1 });

export const GroupInvite = model<IGroupInvite>('GroupInvite', GroupInviteSchema);
