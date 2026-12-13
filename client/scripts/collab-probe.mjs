/**
 * Real-browser probe for the GROUP note (جزوه گروهی) editor.
 *
 *   node client/scripts/collab-probe.mjs [--base <url>] [--email ..] [--pass ..]
 *                                        [--note <noteId>] [--editors 2] [--type]
 *
 * What it does (no mocks — the real deployed build):
 *   1. logs in over the REST API to obtain a JWT
 *   2. opens the note in `--editors` separate Chrome contexts (separate
 *      localStorage / separate collab sessions) and injects the token
 *   3. collects pageerror / console.error / failed requests per context
 *   4. after the soak window, reports for every context whether the editor
 *      mounted and what the collaboration UI (presence chip) shows
 *   5. screenshots each context to .freebuff/probe-<n>.png
 *
 * Playwright-core must be available (npm i --no-save playwright-core).
 */
import { chromium } from 'playwright-core';
import { writeFileSync, mkdirSync } from 'node:fs';

const argv = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const flag = (name) => argv.includes(`--${name}`);

const BASE = arg('base', process.env.PROBE_BASE ?? 'https://persian.aghasalar.ir');
const EMAIL = arg('email', process.env.PROBE_EMAIL ?? 'minifesqeli@gmail.com');
const PASS = arg('pass', process.env.PROBE_PASS ?? '');
const NOTE = arg('note', '');
const EDITORS = Number(arg('editors', '2'));
const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT = '.freebuff';

const log = (...a) => console.log(...a);

async function login() {
  const direct = arg('token', '');
  if (direct) return { token: direct, user: { name: '(token)' } };
  const r = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: EMAIL, password: PASS }),
  });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j?.token) throw new Error(`login ${r.status}: ${JSON.stringify(j)}`);
  return { token: j.token, user: j.user };
}

async function pickNote(token) {
  if (NOTE) return NOTE;
  const g = await fetch(`${BASE}/api/groups`, { headers: { authorization: `Bearer ${token}` } });
  const gj = await g.json();
  const groupId = gj.groups?.[0]?.id ?? gj.groups?.[0]?._id;
  if (!groupId) throw new Error('no group found for this account');
  const n = await fetch(`${BASE}/api/groups/${groupId}/notes`, { headers: { authorization: `Bearer ${token}` } });
  const nj = await n.json();
  const note = nj.notes?.[0];
  if (!note) throw new Error('no group note found');
  return note._id ?? note.id;
}

mkdirSync(OUT, { recursive: true });

const { token, user } = await login();
const noteId = await pickNote(token);
log(`base=${BASE} user=${user?.name ?? '?'} note=${noteId} editors=${EDITORS}`);

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const contexts = [];

for (let i = 0; i < EDITORS; i++) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript((t) => { try { localStorage.setItem('pn_token', t); } catch {} }, token);
  const page = await ctx.newPage();
  const events = { pageerrors: [], consoleErrors: [], failed: [], ws: [] };
  page.on('pageerror', (e) => events.pageerrors.push(String(e?.message ?? e).slice(0, 400)));
  page.on('console', (m) => { if (m.type() === 'error') events.consoleErrors.push(m.text().slice(0, 400)); });
  page.on('requestfailed', (r) => events.failed.push(`${r.method()} ${r.url().slice(0, 160)} — ${r.failure()?.errorText}`));
  page.on('websocket', (ws) => {
    events.ws.push(ws.url().replace(/token=[^&]+/, 'token=***'));
    ws.on('framesent', (f) => { if (String(f.payload).includes('"t":"join"')) events.ws.push('sent join'); });
  });
  contexts.push({ ctx, page, events });
}

await Promise.all(contexts.map(({ page }) => page.goto(`${BASE}/editor/${noteId}`, { waitUntil: 'domcontentloaded', timeout: 60000 })));

/* let the collab room settle: join → room seed → sync.step2 → presence */
await new Promise((r) => setTimeout(r, 8000));

const snapshot = async ({ page }, idx) => {
  const state = await page.evaluate(() => {
    const txt = (sel) => document.querySelector(sel)?.textContent?.trim() ?? null;
    const editors = document.querySelectorAll('.pn-editor').length;
    const sheets = document.querySelectorAll('.page-paper').length;
    const body = document.body.innerText.slice(0, 200);
    /* the presence chip lives in the ribbon; find the ا/ویرایشگران label */
    const chip = [...document.querySelectorAll('button')]
      .map((b) => b.textContent?.replace(/\s+/g, ' ').trim() ?? '')
      .find((t) => t.includes('ویرایشگران')) ?? null;
    return {
      editors, sheets, chip, body,
      rootChildren: document.getElementById('root')?.childElementCount ?? 0,
      visibleText: txt('#root'),
    };
  });
  await page.screenshot({ path: `${OUT}/probe-${idx}.png`, fullPage: false }).catch(() => {});
  return state;
};

let crashed = 0;
for (let i = 0; i < contexts.length; i++) {
  const s = await snapshot(contexts[i], i);
  const e = contexts[i].events;
  const dead = s.editors === 0 && s.rootChildren === 0;
  if (dead || e.pageerrors.length) crashed++;
  log(`\n── context ${i} ─────────────────────────────`);
  log(`  editor mounted: ${s.editors} editor(s), ${s.sheets} sheet(s), #root children=${s.rootChildren}`);
  log(`  presence chip: ${s.chip ?? '(none)'}`);
  log(`  pageerrors(${e.pageerrors.length}):`);
  e.pageerrors.slice(0, 6).forEach((x) => log(`    ! ${x}`));
  log(`  console errors(${e.consoleErrors.length}):`);
  e.consoleErrors.slice(0, 8).forEach((x) => log(`    · ${x}`));
  log(`  failed requests(${e.failed.length}):`);
  e.failed.slice(0, 6).forEach((x) => log(`    · ${x}`));
  log(`  websockets: ${e.ws.join(' | ') || '(none)'}`);
  if (dead) log(`  !! blank screen — first text: ${JSON.stringify(s.body.slice(0, 120))}`);
}

if (flag('type')) {
  log('\n── typing a character in each context (live cursors) ──');
  for (let i = 0; i < contexts.length; i++) {
    const { page } = contexts[i];
    await page.locator('.pn-editor').first().click({ timeout: 5000 }).catch((e) => log(`  click failed: ${e.message}`));
    await page.keyboard.type(`q${i}`, { delay: 60 }).catch(() => {});
  }
  await new Promise((r) => setTimeout(r, 4000));
  for (let i = 0; i < contexts.length; i++) {
    const seen = await contexts[i].page.evaluate(() =>
      [...document.querySelectorAll('*')]
        .filter((el) => el.className && typeof el.className === 'string' && /(^|\s|\b)(pn-cursor|yjs|cursor|caret)/i.test(el.className))
        .map((el) => `${el.tagName}.${el.className}`).slice(0, 12));
    log(`  context ${i} cursor-ish DOM nodes: ${seen.length ? seen.join(', ') : '(none)'}`);
    await contexts[i].page.screenshot({ path: `${OUT}/probe-typed-${i}.png` }).catch(() => {});
  }
}

writeFileSync(`${OUT}/probe-result.json`, JSON.stringify({
  base: BASE, noteId, editors: EDITORS,
  contexts: contexts.map(({ events }) => events),
}, null, 2));

await browser.close();
log(`\nsummary: ${contexts.length} contexts, ${crashed} with errors/blank screen`);
