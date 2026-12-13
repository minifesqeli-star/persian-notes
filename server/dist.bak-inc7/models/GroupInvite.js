import { Schema, model } from 'mongoose';
const GroupInviteSchema = new Schema({
    groupId: { type: Schema.Types.ObjectId, ref: 'Group', required: true, index: true },
    token: { type: String, required: true, unique: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    maxUses: { type: Number, default: null, min: 1 },
    uses: { type: Number, default: 0, min: 0 },
    expiresAt: { type: Date, default: null },
    revoked: { type: Boolean, default: false },
}, { timestamps: true });
/* access patterns: list a group's links (newest first); the unique token
   index is the lookup path for /groups/join/:token */
GroupInviteSchema.index({ groupId: 1, createdAt: -1 });
export const GroupInvite = model('GroupInvite', GroupInviteSchema);
