import { Schema, model } from 'mongoose';
const GroupMembershipSchema = new Schema({
    groupId: { type: Schema.Types.ObjectId, ref: 'Group', required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    role: {
        type: String,
        enum: ['owner', 'admin', 'editor', 'reviewer', 'contributor', 'member'],
        default: 'member',
        required: true,
    },
    status: {
        type: String,
        enum: ['active', 'pending', 'suspended', 'removed'],
        default: 'active',
        required: true,
    },
    grantedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    joinedAt: { type: Date, default: null },
    leftAt: { type: Date, default: null },
}, { timestamps: true });
/* THE data-integrity constraint: at most ONE membership row per (group,user).
 * "one active membership per group per user" is enforced by upserting this
 * single row through status transitions — a user can never hold two active
 * memberships of the same group because they cannot hold two rows at all. */
GroupMembershipSchema.index({ groupId: 1, userId: 1 }, { unique: true });
/* hot access patterns: all members of a group; all groups of a user */
GroupMembershipSchema.index({ groupId: 1, status: 1 });
GroupMembershipSchema.index({ userId: 1, status: 1 });
export const GroupMembership = model('GroupMembership', GroupMembershipSchema);
