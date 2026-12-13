/* ═══════════════════════════════════════════════════════════════════════
   TipTap JSON → y-prosemirror-compatible yjs XML (server side).

   The hub uses this when creating a room so the shared document is seeded
   deterministically from the persisted Note (§4 storage shape) — no client
   races over who seeds. Same convention as the client's collab/editorSync:
   marks become nested XmlElements, attrs ride the Y.XmlElement, text runs
   are Y.XmlText deltas. Edu-block/equation/table attrs pass through whole
   (never flattened — task §EQUATIONS/§EDUCATIONAL BLOCKS).
   ═══════════════════════════════════════════════════════════════════════ */
import * as Y from 'yjs';
export function jsonBlockToYElement(block) {
    const el = new Y.XmlElement(String(block.type ?? 'paragraph'));
    const attrs = (block.attrs ?? {});
    for (const k of Object.keys(attrs)) {
        const v = attrs[k];
        if (v !== null && v !== undefined)
            el.setAttribute(k, v);
    }
    const children = [];
    const inner = Array.isArray(block.content) ? block.content : [];
    for (const c of inner) {
        if (c && c.type === 'text' && typeof c.text === 'string') {
            const text = c.text;
            const marks = Array.isArray(c.marks) ? c.marks : [];
            if (marks.length) {
                const attributes = {};
                for (const m of marks) {
                    attributes[String(m.type)] = (m.attrs ?? {});
                }
                children.push(textNodeWithMarks(text, attributes));
            }
            else {
                children.push(textNodeWithMarks(text, {}));
            }
        }
        else if (c && c.type === 'hardBreak') {
            children.push(new Y.XmlElement('hardBreak'));
        }
        else if (c) {
            children.push(jsonBlockToYElement(c));
        }
    }
    if (children.length)
        el.insert(0, children);
    return el;
}
/** build a text node with marks — the ytype must ALREADY be integrated in
 *  the document for the XML string to materialize, but the delta content
 *  is preserved either way (applyDelta on a detached type, then integrate). */
function textNodeWithMarks(text, attributes) {
    const t = new Y.XmlText();
    if (Object.keys(attributes).length) {
        t.applyDelta([{ insert: text, attributes }]);
    }
    else {
        t.insert(0, text);
    }
    return t;
}
/** Seed ONE page fragment from its TipTap page doc. Idempotent: a fragment
 *  that already has content is left untouched (first-writer wins). */
export function seedPageFragment(doc, pageId, pageJson) {
    const frag = doc.getXmlFragment(`page:${pageId}`);
    if (frag.length > 0)
        return false;
    const blocks = Array.isArray(pageJson?.content) ? pageJson.content : [];
    const els = blocks.map(jsonBlockToYElement);
    doc.transact(() => {
        frag.insert(0, els.length ? els : [new Y.XmlElement('paragraph')]);
    }, 'local');
    return true;
}
/** Convenience overload used by tests: build a seeded fragment in a
 *  throwaway doc (fragment name follows the same `page:<id>` convention). */
export function seedPageFragmentDetached(pageJson) {
    const doc = new Y.Doc();
    void seedPageFragment(doc, 'detached', pageJson);
    return doc.getXmlFragment('page:detached');
}
