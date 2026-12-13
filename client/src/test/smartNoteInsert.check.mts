/* Checks for the pure «ساخت هوشمند جزوه» insertion helpers.
   Run: npm run test:insert -w client   (tsx, no browser, no assertions lib)

   These cover the acceptance mechanics the editor relies on:
     · the generated doc splits into the editor's page units and a trailing
       empty page never becomes a blank sheet;
     · appending inserts AFTER the chosen page and never reuses a page id;
     · replacing removes exactly the previous sheets;
     · an empty proposal changes nothing;
     · the content signature is stable for equal content and changes on edit. */

import {
  docSignature,
  planSmartNoteInsert,
  proposalIsStale,
  splitSmartNotePages,
} from '../utils/smartNoteInsert';

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function paragraph(text: string) {
  return { type: 'paragraph', content: text ? [{ type: 'text', text }] : [] };
}

const generatedDoc = {
  type: 'doc',
  attrs: { pageKind: 'framed' },
  content: [
    paragraph('صفحهٔ اول'),
    { type: 'pageBreak', attrs: { kind: 'blank', pid: 'p2' } },
    paragraph('صفحهٔ دوم'),
    { type: 'pageBreak', attrs: { kind: 'notebook', pid: 'p3' } },
    paragraph(''),
  ],
};

const pages = splitSmartNotePages(generatedDoc);
assert(pages.length === 2, `expected 2 pages, got ${pages.length}`);
assert(pages[0].kind === 'framed', 'first page must keep the doc page kind');
assert(pages[1].kind === 'blank' || pages[1].kind === 'notebook', 'page kinds must follow the breaks');

const emptyDoc = { type: 'doc', content: [{ type: 'paragraph' }] };
assert(splitSmartNotePages(emptyDoc).length === 0, 'an empty doc must not become a blank sheet');
assert(splitSmartNotePages(null).length === 0, 'a missing doc must produce no pages');

const existing = [
  { id: 'p1', content: { type: 'doc', content: [paragraph('یک')] }, kind: 'framed' },
  { id: 'p2', content: { type: 'doc', content: [paragraph('دو')] }, kind: 'framed' },
];

let n = 0;
const makeId = () => `new-${++n}`;

const append = planSmartNoteInsert({ existing, generated: pages, mode: 'append', makeId, afterPageId: 'p1' });
assert(append.createdIds.length === 2, 'both generated pages must be created');
assert(append.pages.length === 4, 'append must keep the existing pages');
assert(append.pages[0].id === 'p1' && append.pages[1].id === 'new-1' && append.pages[2].id === 'new-2', 'append must land right after the anchor');
assert(append.pages[3].id === 'p2', 'later pages must keep their order');
assert(new Set(append.pages.map((page) => page.id)).size === append.pages.length, 'ids must be unique');
assert(append.anchorId === 'p1', 'anchor must be the page the new sheets follow');

const replace = planSmartNoteInsert({ existing, generated: pages, mode: 'replace', makeId, afterPageId: 'p1' });
assert(replace.pages.length === 2, 'replace must drop the previous sheets');
assert(replace.removedIds.join(',') === 'p1,p2', 'replace must report exactly what it removed');
assert(replace.createdIds.every((id) => !existing.some((page) => page.id === id)), 'generated pages must get fresh ids');

const noop = planSmartNoteInsert({ existing, generated: [], mode: 'append', makeId, afterPageId: 'p1' });
assert(noop.createdIds.length === 0 && noop.pages.length === existing.length, 'an empty proposal must change nothing');

/* a broken id generator must never collide with an existing page */
const collide = planSmartNoteInsert({
  existing,
  generated: pages,
  mode: 'append',
  makeId: (() => {
    const ids = ['p1', 'p1', 'p2', 'p2', 'fresh-1', 'fresh-2'];
    let i = 0;
    return () => ids[i++] ?? `tail-${i}`;
  })(),
  afterPageId: 'p2',
});
assert(!collide.createdIds.includes('p1') && !collide.createdIds.includes('p2'), 'collisions must be resolved');

const signatureA = docSignature(existing[0].content);
const signatureB = docSignature(existing[0].content);
const signatureC = docSignature({ type: 'doc', content: [paragraph('یک تغییر')] });
assert(signatureA === signatureB, 'the signature must be stable for identical content');
assert(signatureA !== signatureC, 'the signature must change when the content changes');
assert(docSignature(generatedDoc) !== docSignature(emptyDoc), 'page count must be part of the signature');

/* conflict detection: a proposal generated from an older note must be flagged
   before it is applied on top of newer content */
assert(
  proposalIsStale(signatureA, signatureA) === false,
  'an unchanged note must not ask for a conflict review',
);
assert(
  proposalIsStale(signatureA, signatureC) === true,
  'a note edited during generation must ask for a conflict review',
);
assert(
  proposalIsStale('', signatureA) === false && proposalIsStale(signatureA, '') === false,
  'a missing signature must not invent a conflict',
);

console.log('smartNoteInsert: all checks passed');
