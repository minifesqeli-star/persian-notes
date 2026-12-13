/**
 * Inspect the live collab ROOM state of a note: join over WebSocket with a
 * real JWT, apply the room seed into a local yjs doc and report the TYPE of
 * every child in every `page:<id>` fragment. Non-XmlText/XmlElement children
 * (plain strings / objects) are exactly what makes y-prosemirror's
 * `yXmlFragmentToProsemirrorJSON` throw `toDelta is not a function`.
 *
 *   node client/scripts/collab-room-dump.mjs <noteId> [--base url] [--email ..] [--pass ..]
 */
import WebSocket from 'ws';
import * as Y from 'yjs';

const argv = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const BASE = arg('base', 'https://persian.aghasalar.ir');
const EMAIL = arg('email', 'minifesqeli@gmail.com');
const PASS = arg('pass', '');
const NOTE = argv.find((a) => !a.startsWith('--') && /^[a-f0-9]{24}$/i.test(a));
if (!NOTE) throw new Error('usage: node client/scripts/collab-room-dump.mjs <noteId> [--base ..]');

const r = await fetch(`${BASE}/api/auth/login`, {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ email: EMAIL, password: PASS }),
});
const { token } = await r.json();

const ws = new WebSocket(`${BASE.replace(/^http/, 'ws')}/api/collab?noteId=${NOTE}&token=${encodeURIComponent(token)}`);
const doc = new Y.Doc();
const frames = [];
await new Promise((res, rej) => { ws.once('open', res); ws.once('error', rej); });
ws.on('message', (raw) => {
  const f = JSON.parse(String(raw));
  frames.push(f);
  if (f.t === 'joined' && f.state64) Y.applyUpdate(doc, new Uint8Array(Buffer.from(f.state64, 'base64')), 'server');
  if (f.t === 'update' && f.u64) Y.applyUpdate(doc, new Uint8Array(Buffer.from(f.u64, 'base64')), 'server');
  if (f.t === 'sync.step2' && f.u64) Y.applyUpdate(doc, new Uint8Array(Buffer.from(f.u64, 'base64')), 'server');
});
ws.send(JSON.stringify({ t: 'join', noteId: NOTE }));
await new Promise((res) => setTimeout(res, 5000));

const describe = (child) => {
  if (child instanceof Y.XmlElement) return `XmlElement(${child.nodeName})`;
  if (child instanceof Y.XmlText) return 'XmlText';
  return `RAW(${typeof child}: ${JSON.stringify(child).slice(0, 60)})`;
};

/** recursive walk — a raw child can hide deep inside a table/box */
const badNodes = [];
const walk = (type, path) => {
  type.toArray().forEach((child, i) => {
    const here = `${path}[${i}]`;
    if (child instanceof Y.XmlElement) walk(child, child.nodeName + here.replace(path, ''));
    else if (!(child instanceof Y.XmlText)) badNodes.push(`${here} → ${describe(child)} (in ${path})`);
  });
};

console.log(`frames: ${frames.map((f) => f.t).join(', ')}`);
console.log(`root types: ${[...doc.share.keys()].join(', ')}`);
const order = doc.getArray('pageOrder').toArray();
console.log(`pageOrder: ${JSON.stringify(order)}`);
for (const pid of order.length ? order : [...doc.share.keys()].filter((k) => k.startsWith('page:')).map((k) => k.slice(5))) {
  const frag = doc.getXmlFragment(`page:${pid}`);
  const kids = frag.toArray();
  const bad = kids.filter((c) => !(c instanceof Y.XmlElement) && !(c instanceof Y.XmlText));
  const before = badNodes.length;
  walk(frag, `page:${pid}`);
  const deep = badNodes.slice(before);
  console.log(`\npage:${pid} — ${kids.length} child(ren)${deep.length ? `  ✗ ${deep.length} BAD (nested)` : '  ✓ clean'}`);
  for (const c of kids.slice(0, 40)) console.log(`   · ${describe(c)}`);
  for (const c of deep) console.log(`   ✗ ${c}`);
}
ws.close();
process.exit(0);
