/**
 * Two-editor LIVE CURSOR probe (real browser, real collab room).
 *
 *   node client/scripts/collab-cursor-probe.mjs --base <url> --note <id> \
 *        --tokenA <jwt> --tokenB <jwt> [--editors 2]
 *
 * Opens one Chrome context per editor (independent localStorage ⇒ independent
 * collab session), makes each one type a marker, then reads the OTHER
 * context's DOM and reports:
 *   - did the typed text arrive (CRDT fan-out + fragment binding)
 *   - is there a `.pn-remote-caret` for the peer (live cursor)
 *   - which colour + name label the caret carries
 *   - is the caret limited to the page the peer typed on
 * Screenshots go to .freebuff/cursor-<n>.png.
 */
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import * as Y from 'yjs';
import { Awareness, applyAwarenessUpdate } from 'y-protocols/awareness';

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf(`--${n}`); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const BASE = arg('base', 'http://127.0.0.1:5174');
const NOTE = arg('note', '');
/* --tokens a,b,c,d (or the legacy --tokenA/--tokenB pair) */
const TOKENS = (arg('tokens', '') ? arg('tokens', '').split(',') : [arg('tokenA', ''), arg('tokenB', ''), arg('tokenC', ''), arg('tokenD', '')]).map((t) => t.trim()).filter(Boolean);
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
mkdirSync('.freebuff', { recursive: true });

if (!NOTE || TOKENS.length < 2) throw new Error('usage: --note <id> --tokenA <jwt> --tokenB <jwt>');

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const ctxs = [];
for (const token of TOKENS) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript((t) => { try { localStorage.setItem('pn_token', t); } catch {} }, token);
  const page = await ctx.newPage();
  const errors = [];
  const frames = { sent: [], received: [] };
  page.on('pageerror', (e) => errors.push(String(e?.message ?? e).slice(0, 300)));
  page.on('websocket', (ws) => {
    ws.on('framesent', (f) => frames.sent.push(String(f.payload)));
    ws.on('framereceived', (f) => frames.received.push(String(f.payload)));
  });
  ctxs.push({ ctx, page, errors, frames });
}

await Promise.all(ctxs.map(({ page }) => page.goto(`${BASE}/editor/${NOTE}`, { waitUntil: 'domcontentloaded', timeout: 60000 })));
/* the live VPS is far away — wait for the FIRST sheet to actually mount in
   every context instead of a fixed delay (a context that never renders its
   editor cannot bind a yjs fragment and would report a false negative) */
await Promise.all(ctxs.map(async ({ page }) => {
  try {
    await page.waitForSelector('.pn-editor', { timeout: 45000 });
  } catch { /* reported later by the binding check */ }
}));
await new Promise((r) => setTimeout(r, 8000));

/* unmistakable markers — must not collide with the seeded fixture text
   («پاراگراف دوم» would have made a «دوم»-based check a false positive) */
const MARK = ['ZMKQA1', 'ZMKQB2', 'ZMKQC3', 'ZMKQD4'];

const readCursors = (page) => page.evaluate(() => {
  const carets = [...document.querySelectorAll('.pn-remote-caret')];
  const editors = [...document.querySelectorAll('.pn-editor')];
  /* plugin-level diagnosis: is yCursorPlugin actually mounted, and does the
     binding's mapping have nodes (the cursor plugin bails out on mapping 0) */
  const reg = window.__pn?.editors ?? {};
  const pluginInfo = Object.entries(reg).slice(0, 2).map(([pid, ed]) => {
    const plugins = ed?.view?.state?.plugins ?? [];
    /* ProseMirror suffixes generated keys with `$<n>` (e.g. 'y-sync$') */
    const keys = plugins.map((p) => String(p.key));
    const has = (name) => keys.some((k) => k === name || k.startsWith(`${name}$`));
    let mappingSize = 0;
    let cursorDecorations = -1;
    try {
      const syncPlugin = plugins.find((p) => String(p.key).startsWith('y-sync'));
      const st = syncPlugin?.getState?.(ed.view.state);
      mappingSize = st?.binding?.mapping?.size ?? 0;
      const cursorPlugin = plugins.find((p) => String(p.key).startsWith('yjs-cursor'));
      const decos = cursorPlugin?.getState?.(ed.view.state);
      cursorDecorations = decos?.find ? decos.find().length : -1;
    } catch (err) { cursorDecorations = -2; }
    return {
      pid,
      plugins: keys.length,
      hasCursorPlugin: has('yjs-cursor'),
      hasSyncPlugin: has('y-sync'),
      mappingSize,
      cursorDecorations,
      focused: Boolean(ed?.view?.hasFocus?.()),
    };
  });
  return {
    pluginInfo,
    caretCount: carets.length,
    labels: carets.map((c) => c.querySelector('.pn-remote-caret-label')?.textContent ?? ''),
    caretColors: carets.map((c) => getComputedStyle(c).borderInlineStartColor),
    labelBg: carets.map((c) => { const l = c.querySelector('.pn-remote-caret-label'); return l ? getComputedStyle(l).backgroundColor : null; }),
    selections: document.querySelectorAll('.pn-remote-selection').length,
    sheetTexts: editors.map((e) => (e.textContent ?? '').slice(0, 60)),
  };
});

const ownText = (page) => page.evaluate(() => [...document.querySelectorAll('.pn-editor')].map((e) => e.textContent ?? ''));


/** seat facts straight off the wire: the `joined` frame + the last `seats` */
const seatInfo = async (page) => page.evaluate(() => {
  const txt = [...document.querySelectorAll('button')]
    .map((b) => (b.textContent ?? '').replace(/\s+/g, ' ').trim())
    .find((t) => t.includes('ویرایشگران')) ?? null;
  return { chip: txt };
});

/* STEP 0 — every editor must carry the yjs binding BEFORE we type */
const binding = [];
for (let i = 0; i < ctxs.length; i++) {
  const info = await readCursors(ctxs[i].page);
  const seat = await seatInfo(ctxs[i].page);
  binding.push({ ...(info.pluginInfo[0] ?? {}), ...seat });
  console.log(`  binding[${i}]: sync=${info.pluginInfo[0]?.hasSyncPlugin} cursor=${info.pluginInfo[0]?.hasCursorPlugin} mapping=${info.pluginInfo[0]?.mappingSize} chip=${JSON.stringify(seat.chip)}`);
}

/* STEP 1..N — each editor types, then the OTHER editor is measured */
/* the yjs fragment behind the page's editor — read straight off the binding */
const fragState = (page, pid = 'p1') => page.evaluate((id) => {
  const ed = (window.__pn?.editors ?? {})[id];
  if (!ed) return { missing: true };
  const plugins = ed.view.state.plugins;
  const sync = plugins.find((p) => String(p.key).startsWith('y-sync'));
  const st = sync?.getState?.(ed.view.state);
  const type = st?.binding?.type;
  return {
    editable: ed.isEditable,
    fragLen: type ? type.length : -1,
    fragHead: type ? type.toString().slice(0, 60) : null,
    pmText: ed.view.state.doc.textContent.slice(0, 60),
  };
}, pid);

const steps = [];
for (let i = 0; i < ctxs.length; i++) {
  const { page } = ctxs[i];
  const before = await fragState(page);
  await page.locator('.pn-editor').first().click({ timeout: 8000, force: true }).catch(() => {});
  await page.keyboard.type(` ${MARK[i]} `, { delay: 40 });
  await new Promise((r) => setTimeout(r, 2500));
  const after = await fragState(page);
  const peerFrag = await fragState(ctxs[(i + 1) % ctxs.length].page);
  const seat = await seatInfo(page);
  console.log(`  frag[${i}] before=${JSON.stringify(before)} after=${JSON.stringify(after)}`);
  console.log(`  peer frag after=${JSON.stringify(peerFrag)} ownChip=${JSON.stringify(seat.chip)}`);
  const other = (i + 1) % ctxs.length;
  const otherText = (await ownText(ctxs[other].page)).join(' | ');
  const otherCursors = await readCursors(ctxs[other].page);
  const marker = MARK[i].trim();
  steps.push({ typedBy: i, seenBy: other, arrived: otherText.includes(marker), carets: otherCursors.caretCount, labels: otherCursors.labels, fragAfter: after });
  console.log(`  step ${i}: «${marker}» by editor ${i} → editor ${other}: arrived=${otherText.includes(marker)} carets=${otherCursors.caretCount} labels=${JSON.stringify(otherCursors.labels)}`);
}

await new Promise((r) => setTimeout(r, 2000));

const results = [];
for (let i = 0; i < ctxs.length; i++) {
  const { page, errors } = ctxs[i];
  const own = (await ownText(page)).map((t) => t.slice(0, 200));
  const peerIdx = (i + 1) % ctxs.length;
  const peerCursors = await readCursors(page);
  const peerMark = MARK[peerIdx].trim();
  const peerTextVisible = own.join(' | ').includes(peerMark);
  await page.screenshot({ path: `.freebuff/cursor-${i}.png` }).catch(() => {});
  const f = ctxs[i].frames;
  const awOut = f.sent.filter((p) => p.includes('"t":"awareness"'));
  const awIn = f.received.filter((p) => p.includes('"t":"awareness"'));
  const decodeStates = (frames) => {
    const doc = new Y.Doc();
    const aw = new Awareness(doc);
    const states = [];
    for (const raw of frames) {
      try {
        const msg = JSON.parse(raw);
        applyAwarenessUpdate(aw, new Uint8Array(Buffer.from(msg.u64, 'base64')), 'probe');
      } catch { /* not an awareness frame */ }
    }
    aw.getStates().forEach((st, id) => {
      states.push({ client: id, keys: Object.keys(st), user: st.user?.name, color: st.user?.color, hasCursor: st.cursor != null });
    });
    try { aw.destroy(); } catch { /* ignore */ }
    return states;
  };
  const framesDiag = {
    sent: f.sent.length, received: f.received.length,
    awarenessOut: awOut.length, awarenessIn: awIn.length,
    outStates: decodeStates(awOut), inStates: decodeStates(awIn),
    registrations: f.sent.filter((p) => p.includes('"t":"join"')).length,
  };
  results.push({ editor: i, peerTextVisible, ...peerCursors, errors, framesDiag });
  console.log(`  frames: ${JSON.stringify(framesDiag)}`);
  console.log(`\n── editor ${i} (peer = ${peerIdx}) ────────────────────`);
  console.log(`  own DOM sees peer text «${peerMark}»: ${peerTextVisible ? 'YES ✓' : 'NO ✗'}`);
  console.log(`  own-DOM remote carets: ${peerCursors.caretCount}  labels=${JSON.stringify(peerCursors.labels)}`);
  console.log(`  caret colors: ${JSON.stringify(peerCursors.caretColors)}  labelBg=${JSON.stringify(peerCursors.labelBg)}`);
  console.log(`  remote selections: ${peerCursors.selections}`);
  console.log(`  sheet texts: ${JSON.stringify(peerCursors.sheetTexts)}`);
  if (errors.length) console.log(`  pageerrors: ${JSON.stringify(errors.slice(0, 3))}`);
}

writeFileSync('.freebuff/cursor-result.json', JSON.stringify({ base: BASE, note: NOTE, binding, steps, results }, null, 2));
await browser.close();
const ok = results.every((r) => r.peerTextVisible && r.caretCount > 0)
  && steps.every((s) => s.arrived && s.carets > 0);
console.log(`\n${ok ? 'PASS' : 'FAIL'}: live cursors ${ok ? 'rendered' : 'NOT rendered'} for every editor`);
process.exit(ok ? 0 : 1);
