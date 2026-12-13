/**
 * Dump the STRUCTURE of the live room's page fragments and reproduce the
 * client crash server-free:
 *   - applies the room state into a local yjs doc
 *   - runs y-prosemirror's yXmlFragmentToProsemirrorJSON per fragment
 *   - on failure, prints the tree shape around the offending node
 *
 *   node client/scripts/collab-room-tree.mjs <noteId> [--base ..] [--email ..] [--pass ..]
 */
import WebSocket from 'ws';
import * as Y from 'yjs';
import { yXmlFragmentToProsemirrorJSON } from 'y-prosemirror';

const argv = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const BASE = arg('base', 'https://persian.aghasalar.ir');
const NOTE = argv.find((a) => !a.startsWith('--') && /^[a-f0-9]{24}$/i.test(a));
if (!NOTE) throw new Error('usage: node client/scripts/collab-room-tree.mjs <noteId> [--pass ..]');

const r = await fetch(`${BASE}/api/auth/login`, {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ email: arg('email', 'minifesqeli@gmail.com'), password: arg('pass', '') }),
});
const { token } = await r.json();

const ws = new WebSocket(`${BASE.replace(/^http/, 'ws')}/api/collab?noteId=${NOTE}&token=${encodeURIComponent(token)}`);
const doc = new Y.Doc();
await new Promise((res, rej) => { ws.once('open', res); ws.once('error', rej); });
ws.on('message', (raw) => {
  const f = JSON.parse(String(raw));
  const apply = (b64) => b64 && Y.applyUpdate(doc, new Uint8Array(Buffer.from(b64, 'base64')), 'server');
  if (f.t === 'joined') apply(f.state64);
  if (f.t === 'update') apply(f.u64);
  if (f.t === 'sync.step2') apply(f.u64);
});
ws.send(JSON.stringify({ t: 'join', noteId: NOTE }));
await new Promise((res) => setTimeout(res, 5000));

const label = (c) => {
  if (c instanceof Y.XmlElement) return c.nodeName;
  if (c instanceof Y.XmlText) return `"${c.toString().slice(0, 30)}"`;
  return `RAW<${typeof c}>`;
};

/** print a tree; stop descending past `depth` */
const tree = (type, depth = 3, indent = '  ') => {
  const kids = type.toArray();
  kids.slice(0, 60).forEach((c, i) => {
    const textish = c instanceof Y.XmlText ? ` (text, len ${c.length})` : '';
    console.log(`${indent}${i}: ${label(c)}${textish}`);
    if (depth > 0 && c instanceof Y.XmlElement) tree(c, depth - 1, indent + '   ');
    if (depth > 0 && c instanceof Y.XmlText) {
      try { console.log(`${indent}   delta: ${JSON.stringify(c.toDelta().map((d) => ({ i: d.insert, a: d.attributes })))}`); } catch { /* */ }
    }
  });
};

const order = doc.getArray('pageOrder').toArray();
const ids = order.length ? order : [...doc.share.keys()].filter((k) => k.startsWith('page:')).map((k) => k.slice(5));
console.log(`note ${NOTE} — pages: ${JSON.stringify(ids)}`);
for (const pid of ids) {
  const frag = doc.getXmlFragment(`page:${pid}`);
  let status;
  try {
    const json = yXmlFragmentToProsemirrorJSON(frag);
    status = `OK (${json?.content?.length ?? 0} blocks)`;
  } catch (e) {
    status = `CRASH: ${e.message}`;
  }
  console.log(`\n══ page:${pid} → ${status}`);
  tree(frag, 3, '  ');
}
ws.close();
process.exit(0);
