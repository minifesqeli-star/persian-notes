import { z } from 'zod';
import mongoose from 'mongoose';
/* Route-level validation for proposals. The service still validates against
   the REAL document (target exists, text matches, op is supported) — this
   schema only guarantees a well-shaped, bounded payload with Persian errors. */
const objectId = z.string().refine((v) => mongoose.Types.ObjectId.isValid(v), 'شناسهٔ وارد شده نامعتبر است.');
export const MARK_TYPES = ['bold', 'italic', 'underline', 'strike', 'highlight', 'textStyle'];
export const ATTR_TYPES = ['setBlockAttrs', 'setFloatAttrs'];
const attrValue = z.union([z.string(), z.number(), z.boolean(), z.null()]);
const attrPatch = z
    .record(z.string().max(64), attrValue)
    .refine((v) => Object.keys(v).length >= 1, 'هیچ ویژگی‌ای برای تغییر مشخص نشده است.')
    .refine((v) => Object.keys(v).length <= 12, 'تعداد ویژگی‌ها بیش از حد مجاز است.');
const targetSchema = z.object({
    pageId: z.string().trim().min(1, 'صفحهٔ هدف مشخص نیست.').max(64),
    blockPath: z.array(z.number().int().min(0).max(10_000)).max(6),
    from: z.number().int().min(0).max(200_000),
    to: z.number().int().min(0).max(200_000),
    expected: z.string().max(8_000, 'متن مرجع بیش از حد طولانی است.'),
});
export const proposalOpSchema = z.discriminatedUnion('type', [
    z.object({ type: z.literal('replaceText'), text: z.string().min(1, 'متن جایگزین خالی است.').max(4_000) }),
    z.object({ type: z.literal('insertText'), text: z.string().min(1, 'متن افزودنی خالی است.').max(4_000) }),
    z.object({ type: z.literal('deleteText') }),
    z.object({
        type: z.literal('setMark'),
        mark: z.object({
            type: z.enum(MARK_TYPES, { message: 'این نوع قالب‌بندی پشتیبانی نمی‌شود.' }),
            attrs: z.record(z.string(), z.unknown()).optional(),
        }),
        action: z.enum(['add', 'remove']),
    }),
    z.object({
        type: z.literal('setBlockType'),
        blockType: z.enum(['paragraph', 'heading']),
        level: z.number().int().min(1).max(6).optional(),
    }),
    z.object({ type: z.literal('setBlockAttrs'), attrs: attrPatch }),
    z.object({
        type: z.literal('setFloatAttrs'),
        floatId: z.string().trim().min(1, 'شیء شناور مشخص نیست.').max(128),
        attrs: attrPatch,
    }),
]);
export const createProposalSchema = z
    .object({
    noteId: objectId,
    target: targetSchema,
    op: proposalOpSchema,
    rationale: z.string().trim().max(2_000, 'توضیح حداکثر ۲۰۰۰ نویسه است.').optional(),
    baseRevision: z.number().int().min(0).optional(),
})
    .superRefine((value, ctx) => {
    const { op, target } = value;
    const attributeOp = op.type === 'setBlockAttrs' || op.type === 'setFloatAttrs';
    if (op.type === 'insertText' && target.from !== target.to) {
        ctx.addIssue({ code: 'custom', path: ['op', 'type'], message: 'برای درج متن، محدوده باید نقطه‌ای باشد.' });
    }
    if ((op.type === 'deleteText' || op.type === 'replaceText' || op.type === 'setMark') && target.from === target.to) {
        ctx.addIssue({ code: 'custom', path: ['target', 'to'], message: 'برای این تغییر باید بخشی از متن انتخاب شود.' });
    }
    if (target.from > target.to) {
        ctx.addIssue({ code: 'custom', path: ['target', 'from'], message: 'محدودهٔ انتخابی معتبر نیست.' });
    }
    if (attributeOp) {
        if (target.from !== 0 || target.to !== 0 || target.expected !== '') {
            ctx.addIssue({
                code: 'custom',
                path: ['target'],
                message: 'تغییر قالب‌بندی باید کل بلوک را هدف بگیرد و متن مرجع نداشته باشد.',
            });
        }
        if (op.type === 'setBlockAttrs' && target.blockPath.length === 0) {
            ctx.addIssue({ code: 'custom', path: ['target', 'blockPath'], message: 'بلوک هدف مشخص نیست.' });
        }
    }
    else if (target.blockPath.length === 0) {
        ctx.addIssue({ code: 'custom', path: ['target', 'blockPath'], message: 'بلوک هدف مشخص نیست.' });
    }
});
export const proposalDecisionSchema = z.object({
    decision: z.enum(['apply', 'reject']),
    reviewNote: z.string().trim().max(1_000, 'یادداشت بررسی حداکثر ۱۰۰۰ نویسه است.').optional(),
});
export const proposalQuerySchema = z.object({
    noteId: objectId.optional(),
    status: z.enum(['pending', 'applied', 'rejected', 'withdrawn', 'stale']).optional(),
});
