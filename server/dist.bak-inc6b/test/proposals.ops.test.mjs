/**
 * Review workflow — operation engine + permission mapping unit tests.
 * Run: npm run test:proposals -w server
 *
 * Pure tests: no database, no HTTP. They pin the contract that makes the
 * workflow safe: a proposal can only express a supported typed change, it is
 * applied to a COPY, a moved target is reported as stale, and the resulting
 * document still passes the same validator the collaboration room uses.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { applyOperation, anchorSchema, docFingerprint, nodeText, operationSchema, resolvePath, targetStillValid, } from '../services/review/operations.js';
import { ROLE_PERMISSIONS, canReviewProposals, roleHasPermission } from '../services/groups/permissions.js';
const text = (value, marks) => marks?.length ? { type: 'text', text: value, marks } : { type: 'text', text: value };
function doc() {
    return {
        type: 'doc',
        content: [
            { type: 'heading', attrs: { level: 1 }, content: [text('تنظیم برون‌ده قلبی')] },
            {
                type: 'paragraph',
                attrs: { textAlign: 'right' },
                content: [text('برون‌ده قلبی '), text('با فرمول', [{ type: 'bold' }]), text(' CO = HR × SV محاسبه می‌شود.')],
            },
            {
                type: 'calloutBlock',
                attrs: { tone: 'info' },
                content: [{ type: 'paragraph', content: [text('نکته: بازگشت وریدی مهم است.')] }],
            },
            { type: 'pageBreak', attrs: { pid: 'p2', kind: 'framed', auto: false } },
            { type: 'paragraph', content: [text('متن تکرارشده')] },
            { type: 'paragraph', content: [text('متن تکرارشده')] },
        ],
    };
}
const op = (value) => operationSchema.parse(value);
const blockAt = (d, i) => d.content[i];
describe('operation schema', () => {
    it('accepts the supported typed operations', () => {
        for (const value of [
            { kind: 'text.replace', target: { path: [1], quote: 'CO' }, text: 'CO₂' },
            { kind: 'text.insert', target: { path: [1], quote: 'CO' }, side: 'after', text: ' (کاردیاک)' },
            { kind: 'text.delete', target: { path: [1], quote: ' محاسبه می‌شود.' } },
            { kind: 'mark.add', target: { path: [1], quote: 'CO' }, mark: { type: 'bold' } },
            { kind: 'mark.remove', target: { path: [1], quote: 'CO' }, markType: 'italic' },
            { kind: 'node.setAttrs', path: [1], attrs: { textAlign: 'center' } },
        ]) {
            assert.equal(operationSchema.safeParse(value).success, true, JSON.stringify(value));
        }
    });
    it('rejects unsupported operations and malformed anchors', () => {
        const bad = [
            { kind: 'note.replaceAll', text: 'x' },
            { kind: 'text.replace', target: { path: [1], quote: '' }, text: 'x' }, // empty quote
            { kind: 'text.replace', target: { path: [], quote: 'x' }, text: 'x' }, // no path
            { kind: 'text.replace', target: { path: [1], quote: 'x' }, text: 'x', extra: 1 }, // unknown key
            { kind: 'text.insert', target: { path: [1], quote: 'x' }, side: 'inside', text: 'x' },
            { kind: 'node.setAttrs', path: [1], attrs: {} }, // nothing to change
            { kind: 'node.setAttrs', path: [1], attrs: { nested: { a: 1 } } }, // non-primitive
        ];
        for (const value of bad) {
            assert.equal(operationSchema.safeParse(value).success, false, JSON.stringify(value));
        }
        assert.equal(anchorSchema.safeParse({ path: Array(20).fill(0), quote: 'x' }).success, false, 'path depth is bounded');
    });
});
describe('targeting', () => {
    it('resolves nested paths and returns null for a missing block', () => {
        const d = doc();
        assert.equal(resolvePath(d, [0])?.type, 'heading');
        assert.equal(resolvePath(d, [2, 0])?.type, 'paragraph');
        assert.equal(resolvePath(d, [99]), null);
        assert.equal(resolvePath(d, [0, 0, 0]), null);
    });
    it('reads the exact inline text of a block', () => {
        assert.equal(nodeText(doc(), [1]), 'برون‌ده قلبی با فرمول CO = HR × SV محاسبه می‌شود.');
        assert.equal(nodeText(doc(), [2]), null, 'a container with block children is not a text target');
    });
    it('finds repeated quotes by occurrence and reports staleness', () => {
        const second = op({ kind: 'text.replace', target: { path: [5], quote: 'متن تکرارشده' }, text: 'نسخهٔ دوم' });
        assert.equal(targetStillValid(doc(), second), true);
        const gone = op({ kind: 'text.replace', target: { path: [4], quote: 'ناموجود' }, text: 'x' });
        assert.equal(targetStillValid(doc(), gone), false);
    });
});
describe('text operations', () => {
    it('replaces inside one text leaf and keeps the surrounding text intact', () => {
        const d = doc();
        const res = applyOperation(d, op({ kind: 'text.replace', target: { path: [1], quote: 'HR × SV' }, text: 'ضربان × حجم ضربه‌ای' }));
        assert.equal(res.ok, true);
        if (!res.ok)
            return;
        assert.equal(nodeText(res.doc, [1]), 'برون‌ده قلبی با فرمول CO = ضربان × حجم ضربه‌ای محاسبه می‌شود.');
        assert.equal(nodeText(d, [1]), 'برون‌ده قلبی با فرمول CO = HR × SV محاسبه می‌شود.', 'input document is untouched');
    });
    it('replaces a quote spanning several leaves and inherits the first mark', () => {
        const res = applyOperation(doc(), op({ kind: 'text.replace', target: { path: [1], quote: 'با فرمول CO' }, text: 'از طریق' }));
        assert.equal(res.ok, true);
        if (!res.ok)
            return;
        const para = blockAt(res.doc, 1);
        assert.equal(para.content.map((n) => n.text).join(''), 'برون‌ده قلبی از طریق = HR × SV محاسبه می‌شود.');
        assert.equal(para.content[0].text, 'برون‌ده قلبی ');
        assert.deepEqual(para.content[1].marks, [{ type: 'bold' }], 'replacement keeps the replaced text style');
    });
    it('deletes exactly the quoted range', () => {
        const res = applyOperation(doc(), op({ kind: 'text.delete', target: { path: [0], quote: 'برون‌ده ' } }));
        assert.equal(res.ok, true);
        if (!res.ok)
            return;
        assert.equal(nodeText(res.doc, [0]), 'تنظیم قلبی');
    });
    it('inserts before/after a quote without eating neighbouring text', () => {
        const after = applyOperation(doc(), op({ kind: 'text.insert', target: { path: [0], quote: 'قلبی' }, side: 'after', text: ' (جلسهٔ ۴)' }));
        assert.equal(after.ok, true);
        if (after.ok)
            assert.equal(nodeText(after.doc, [0]), 'تنظیم برون‌ده قلبی (جلسهٔ ۴)');
        const before = applyOperation(doc(), op({ kind: 'text.insert', target: { path: [0], quote: 'تنظیم' }, side: 'before', text: '■ ' }));
        assert.equal(before.ok, true);
        if (before.ok)
            assert.equal(nodeText(before.doc, [0]), '■ تنظیم برون‌ده قلبی');
    });
    it('supports the second occurrence of a repeated quote', () => {
        const res = applyOperation(doc(), op({ kind: 'text.replace', target: { path: [5], quote: 'متن تکرارشده', occurrence: 0 }, text: 'تکرار ۲' }));
        assert.equal(res.ok, true);
        if (res.ok)
            assert.equal(nodeText(res.doc, [5]), 'تکرار ۲');
    });
    it('refuses to anchor into a container (callout) instead of guessing', () => {
        const res = applyOperation(doc(), op({ kind: 'text.replace', target: { path: [2], quote: 'نکته' }, text: 'x' }));
        assert.equal(res.ok, false);
        if (!res.ok)
            assert.equal(res.reason, 'unsupported-container');
    });
    it('reports a stale anchor instead of throwing', () => {
        const res = applyOperation(doc(), op({ kind: 'text.replace', target: { path: [1], quote: 'ناموجود' }, text: 'x' }));
        assert.equal(res.ok, false);
        if (!res.ok) {
            assert.equal(res.reason, 'target-missing');
            assert.equal(res.stale, true);
        }
    });
    it('never changes the input document on failure', () => {
        const d = doc();
        const snapshot = JSON.stringify(d);
        applyOperation(d, op({ kind: 'text.replace', target: { path: [1], quote: 'CO' }, text: 'x' }));
        applyOperation(d, op({ kind: 'text.replace', target: { path: [99], quote: 'CO' }, text: 'x' }));
        applyOperation(d, op({ kind: 'mark.add', target: { path: [1], quote: 'CO' }, mark: { type: 'bold' } }));
        assert.equal(JSON.stringify(d), snapshot);
    });
});
describe('formatting + design operations', () => {
    it('adds and removes a mark only on the quoted range', () => {
        const added = applyOperation(doc(), op({ kind: 'mark.add', target: { path: [1], quote: 'CO = HR' }, mark: { type: 'textStyle', attrs: { color: '#C0392B' } } }));
        assert.equal(added.ok, true);
        if (!added.ok)
            return;
        const para = blockAt(added.doc, 1);
        const colored = para.content.filter((n) => n.marks?.some((m) => m.type === 'textStyle'));
        assert.equal(colored.map((n) => n.text).join(''), 'CO = HR', 'only the quoted range is styled');
        const all = para.content.map((n) => n.text).join('');
        assert.equal(all, 'برون‌ده قلبی با فرمول CO = HR × SV محاسبه می‌شود.', 'surrounding text survived the split');
        const removed = applyOperation(doc(), op({ kind: 'mark.remove', target: { path: [1], quote: 'با فرمول' }, markType: 'bold' }));
        assert.equal(removed.ok, true);
        if (!removed.ok)
            return;
        const noBold = blockAt(removed.doc, 1)
            .content.some((n) => n.marks?.some((m) => m.type === 'bold'));
        assert.equal(noBold, false);
    });
    it('merges design attributes and can unset one with null', () => {
        const res = applyOperation(doc(), op({ kind: 'node.setAttrs', path: [1], attrs: { textAlign: 'center', lineHeight: 1.8 } }));
        assert.equal(res.ok, true);
        if (!res.ok)
            return;
        const attrs = blockAt(res.doc, 1).attrs;
        assert.equal(attrs.textAlign, 'center');
        assert.equal(attrs.lineHeight, 1.8);
        const unset = applyOperation(doc(), op({ kind: 'node.setAttrs', path: [1], attrs: { textAlign: null } }));
        assert.equal(unset.ok, true);
        if (!unset.ok)
            return;
        assert.equal('textAlign' in (blockAt(unset.doc, 1).attrs), false);
    });
    it('refuses to rewrite structure through attributes', () => {
        for (const attrs of [{ content: '[]' }, { type: 'pageBreak' }]) {
            const parsed = operationSchema.safeParse({ kind: 'node.setAttrs', path: [1], attrs });
            if (!parsed.success)
                continue; /* schema-level rejection is fine too */
            const res = applyOperation(doc(), parsed.data);
            assert.equal(res.ok, false);
        }
    });
    it('a pageBreak block can receive design attrs but cannot be removed by text edits', () => {
        const res = applyOperation(doc(), op({ kind: 'node.setAttrs', path: [3], attrs: { kind: 'blank' } }));
        assert.equal(res.ok, true);
        if (res.ok)
            assert.equal(blockAt(res.doc, 3).attrs.kind, 'blank');
        const edit = applyOperation(doc(), op({ kind: 'text.delete', target: { path: [3], quote: 'x' } }));
        assert.equal(edit.ok, false);
    });
});
describe('fingerprints', () => {
    it('is stable across key order and changes with content', () => {
        assert.equal(docFingerprint({ a: 1, b: 2 }), docFingerprint({ b: 2, a: 1 }));
        assert.notEqual(docFingerprint({ a: 1 }), docFingerprint({ a: 2 }));
        assert.equal(docFingerprint(doc()), docFingerprint(doc()));
    });
});
describe('review permissions', () => {
    it('gives members propose-only, reviewers propose+review, admins both plus editing', () => {
        assert.equal(roleHasPermission('member', 'note.propose'), true);
        assert.equal(roleHasPermission('member', 'proposal.review'), false);
        assert.equal(roleHasPermission('member', 'group.editAnyNote'), false);
        assert.equal(roleHasPermission('reviewer', 'note.propose'), true);
        assert.equal(roleHasPermission('reviewer', 'proposal.review'), true);
        assert.equal(roleHasPermission('reviewer', 'group.editAnyNote'), false, 'a reviewer never edits directly');
        assert.equal(roleHasPermission('reviewer', 'group.manageRoles'), false);
        for (const role of ['admin', 'owner']) {
            assert.equal(roleHasPermission(role, 'proposal.review'), true);
            assert.equal(roleHasPermission(role, 'group.editAnyNote'), true);
        }
        assert.equal(ROLE_PERMISSIONS.owner.includes('group.delete'), true);
        assert.equal(ROLE_PERMISSIONS.admin.includes('group.delete'), false);
    });
    it('lets the main admin review outside any membership and denies strangers', () => {
        assert.equal(canReviewProposals(null, true), true);
        assert.equal(canReviewProposals('reviewer', false), true);
        assert.equal(canReviewProposals('member', false), false);
        assert.equal(canReviewProposals(null, false), false);
    });
});
