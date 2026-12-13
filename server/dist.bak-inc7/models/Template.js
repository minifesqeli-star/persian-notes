import { Schema, model } from 'mongoose';
const TemplateSchema = new Schema({
    key: { type: String, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    category: { type: String, default: 'عمومی' },
    style: {
        type: new Schema({
            fontFamily: String,
            fontSize: Number,
            lineHeight: Number,
            headingScale: Number,
            pageMargin: Number,
            accentColor: String,
        }, { _id: false }),
        default: {},
    },
    content: { type: Schema.Types.Mixed, required: true },
    html: { type: String, default: '' },
    isUserTemplate: { type: Boolean, default: false },
}, { timestamps: true });
export const Template = model('Template', TemplateSchema);
