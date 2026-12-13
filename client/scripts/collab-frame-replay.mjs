/**
 * Capture the collab WebSocket frames the real client receives, replay them
 * into a local yjs doc and find the exact frame + fragment shape that makes
 * y-prosemirror throw (`toDelta is not a function`).
 *
 *   node client/scripts/collab-frame-replay.mjs --note <noteId> --pass <pw>
 *
 * Writes .freebuff/collab-frames.json then replays step by step.
 */
import { chromium } from 'playwright-core';
import * as Y from 'yjs';
import { yXmlFragmentToProsemirrorJSON } from 'y-prosemirror';
import { writeFileSync, mkdirSync } from 'node:fs';

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf(`--${n}`); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const BASE = arg('base', 'https://persian.aghasalar.ir');
const NOTE = arg('note', '');
const PASS = arg('pass', '');
const EMAIL = arg('email', 'minifesqeli@gmail.com');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
mkdirSync('.freebuff', { recursive: true });

const lr = await fetch(`${BASE}/api/auth/login`, {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ email: EMAIL, password: PASS }),
});
const { token } = await lr.json();

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
await ctx.addInitScript((t) => {
  try { localStorage.setItem('pn_token', t); } catch {}
  window.__frames = [];
  window.__sent = [];
  const Orig = window.WebSocket;
  function Patched(url, protocols) {
    const ws = new Orig(url, protocols);
    ws.addEventListener('message', (ev) => {
      try { window.__frames.push({ dir: 'in', at: Date.now(), data: String(ev.data) }); } catch {}
    });
    const send = ws.send.bind(ws);
    ws.send = (d) => { try { window.__sent.push({ dir: 'out', data: String(d) }); } catch {} return send(d); };
    return ws;
  }
  Patched.prototype = Orig.prototype;
  window.WebSocket = Patched;
}, token);

const page = await ctx.newPage();
const errors = [];
const frames = [];
const sent = [];
page.on('pageerror', (e) => errors.push(String(e?.message ?? e).slice(0, 300)));
page.on('websocket', (ws) => {
  ws.on('framereceived', (f) => frames.push({ dir: 'in', data: String(f.payload) }));
  ws.on('framesent', (f) => sent.push({ dir: 'out', data: String(f.payload) }));
});
await page.goto(`${BASE}/editor/${NOTE}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await new Promise((r) => setTimeout(r, 9000));

await browser.close();
writeFileSync('.freebuff/collab-frames.json', JSON.stringify({ frames, sent, errors }, null, 2));
console.log(`captured ${frames.length} inbound / ${sent.length} outbound frames; page errors: ${errors.length}`);
errors.slice(0, 3).forEach((e) => console.log('  ! ' + e));

/* ── replay ─────────────────────────────────────────────────────────── */
const doc = new Y.Doc();
const check = (tag) => {
  const keys = [...doc.share.keys()].filter((k) => k.startsWith('page:'));
  for (const k of keys) {
    const frag = doc.getXmlFragment(k);
    try {
      yXmlFragmentToProsemirrorJSON(frag);
    } catch (e) {
      return `${tag}: CRASH in ${k} → ${e.message}`;
    }
  }
  return null;
};

let crashed = null;
frames.filter((f) => f.dir === 'in').forEach((f, i) => {
  let msg;
  try { msg = JSON.parse(f.data); } catch { return; }
  const apply = (b64) => {
    try { Y.applyUpdate(doc, new Uint8Array(Buffer.from(b64, 'base64')), 'server'); return true; } catch { return false; }
  };
  let applied = false;
  if (msg.t === 'joined' && msg.state64) applied = apply(msg.state64);
  else if ((msg.t === 'update' || msg.t === 'sync.step2') && msg.u64) applied = apply(msg.u64);
  if (!applied) return;
  const bad = check(`frame#${i} (${msg.t})`);
  if (bad && !crashed) {
    crashed = bad;
    console.log('\n' + bad);
    /* structural dump of the offending fragment */
    const pid = bad.split('CRASH in page:')[1]?.split(' ')[0];
    if (pid) {
      const frag = doc.getXmlFragment(`page:${pid}`);
      const dump = (type, indent) => {
        type.toArray().slice(0, 80).forEach((c) => {
          const name = c instanceof Y.XmlElement ? c.nodeName : c instanceof Y.XmlText ? `TEXT"${c.toString().slice(0, 20)}"` : `RAW<${typeof c}>`;
          console.log(`${indent}${name}`);
          if (indent.length < 9) dump(c, indent + '   ');
        });
      };
      dump(frag, '  ');
    }
  }
});
if (!crashed) console.log('\nno crash reproduced from the captured frames');
process.exit(crashed ? 1 : 0);
