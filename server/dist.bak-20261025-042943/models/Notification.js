import { Schema, model } from 'mongoose';
const NotificationSchema = new Schema({
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, required: true, default: 'system:info' },
    title: { type: String, required: true, maxlength: 200 },
    message: { type: String, default: '', maxlength: 2000 },
    severity: {
        type: String,
        enum: ['success', 'info', 'warning', 'error'],
        default: 'info',
        index: true,
    },
    read: { type: Boolean, default: false, index: true },
    expiresAt: { type: Date, default: null },
    metadata: { type: Schema.Types.Mixed, default: {} },
}, { timestamps: { createdAt: true, updatedAt: false } });
/* unread inbox query: newest first, per user */
NotificationSchema.index({ userId: 1, createdAt: -1 });
export const Notification = model('Notification', NotificationSchema);
