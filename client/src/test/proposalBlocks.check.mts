/* Checks for the review-drawer anchor helpers.
   Run: npm run test:review -w client   (tsx, no browser, no assertions lib)

   These pin the client half of the anchor contract: the UI may only offer
   blocks and operations the server can actually apply. */

import { buildOperation, needsAnchorText, needsReplacement, textBlocks } from '../components/review/proposalBlocks';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function deepEqual(actual: unknown, expected: unknown, message: string) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${message}\n  actual:   ${a}\n  expected: ${e}`);
}

const text = (t: string) => ({ type: 'text', text: t });

const DOC = {
  type: 'doc',
  content: [
    { type: 'paragraph', content: [text('سیکل قلبی حدود ۰٫۸ ثانیه است.')] },
    { type: 'pageBreak', attrs: { pid: 'p2' } },
    { type: 'heading', attrs: { level: 2 }, content: [text('تنظیم برون‌ده')] },
    {
      type: 'calloutBlock',
      attrs: { tone: 'info' },
      content: [{ type: 'paragraph', content: [text('بازگشت وریدی مهم است.')] }],
    },
    { type: 'paragraph', content: [text(''), { type: 'hardBreak' }, text('خط دوم')] },
  ],
};

const blocks = textBlocks(DOC);
assert(blocks.length === 4, `expected 4 anchorable blocks, got ${blocks.length}`);
deepEqual(blocks.map((b) => b.path), [[0], [2], [3, 0], [4]], 'paths must point at the real nodes');
assert(blocks[0].text === 'سیکل قلبی حدود ۰٫۸ ثانیه است.', 'first block text');
assert(blocks[2].text === 'بازگشت وریدی مهم است.', 'a nested paragraph is addressable through its path');
assert(blocks[3].text.includes('خط دوم'), 'text after a hardBreak survives the projection');
assert(!blocks.some((b) => b.path[0] === 1), 'a pageBreak carries no anchorable text');

const empty = textBlocks({ type: 'doc', content: [{ type: 'paragraph' }] });
assert(empty.length === 0, 'empty paragraphs are not offered');

/* ── operation building ─────────────────────────────────────────────── */

const asOp = (r: ReturnType<typeof buildOperation>) => {
  if ('error' in r) throw new Error(`unexpected error: ${r.error}`);
  return r.operation;
};

deepEqual(
  asOp(buildOperation('replace', [0], '۰٫۸', '۰٫۹')),
  { kind: 'text.replace', target: { path: [0], quote: '۰٫۸' }, text: '۰٫۹' },
  'replace builds a typed text.replace'
);

assert('error' in buildOperation('replace', [0], '۰٫۸', '۰٫۸'), 'a no-op replacement is refused before the server');
assert('error' in buildOperation('insert-after', [0], '۰٫۸', '   '), 'an empty insertion is refused');

assert(asOp(buildOperation('delete', [2], 'تنظیم', ''))!.kind === 'text.delete', 'delete builds text.delete');

const bold = asOp(buildOperation('bold', [0], 'سیکل', ''));
assert(bold.kind === 'mark.add', 'bold builds mark.add');
assert(bold.mark?.type === 'bold', 'bold mark type');

const align = asOp(buildOperation('align-center', [0], '', ''));
assert(align.kind === 'node.setAttrs', 'alignment builds node.setAttrs');
deepEqual(align.attrs, { textAlign: 'center' }, 'alignment attrs');

assert(needsAnchorText('align-center') === false, 'alignment needs no quote');
assert(needsAnchorText('replace') === true, 'replace needs a quote');
assert(needsReplacement('delete') === false, 'delete needs no replacement');
assert(needsReplacement('insert-before') === true, 'insert needs a replacement');

console.log('✓ proposalBlocks: all checks passed');
