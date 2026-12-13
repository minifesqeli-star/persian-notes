import { Schema, model } from 'mongoose';
export const DEFAULT_SECURITY_SETTINGS = {
    joinPolicy: 'invite',
    contentPolicy: 'members',
};
/** read + normalize the security slice — unknown/stale values fall back to
 *  the safe defaults so a corrupted record can never widen access */
export function readSecuritySettings(g) {
    const s = (g.settings ?? {});
    return {
        joinPolicy: s.joinPolicy === 'open' ? 'open' : 'invite',
        contentPolicy: s.contentPolicy === 'public' ? 'public' : 'members',
    };
}
const GroupSchema = new Schema({
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    avatar: { type: String, default: null },
    description: { type: String, default: '', maxlength: 500, trim: true },
    accentColor: { type: String, default: null },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    settings: { type: Schema.Types.Mixed, default: {} },
}, { timestamps: true });
/* access patterns: group by id (implicit _id), groups by owner (My Groups fast
 * path + owner cleanup), member listing by group */
GroupSchema.index({ ownerId: 1, updatedAt: -1 });
export const Group = model('Group', GroupSchema);
