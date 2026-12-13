/**
 * Table behavior probe — real browser, real editor, REAL user gestures.
 *
 * The contract under test (the reported complaints):
 *   1. Enter inside any cell      → a NEW LINE inside that cell (also the
 *                                   LAST cell: no accidental escape, no
 *                                   «فاصله + اینتر» teleport).
 *   2. Shift+Enter, last row      → leaves the table: paragraph AFTER it,
 *                                   typing continues in ordinary text.
 *   3. touch devices              → a way OUT of the cells: tap the empty
 *                                   sheet under the table, or the ribbon
 *                                   «خروج از جدول» button.
 *   4. the block can be MOVED     → the ⋮⋮ handle drags the table (mouse AND
 *                                   finger) to change its place on the page.
 *
 * Every test runs on a FRESH page load so no test can inherit another's
 * state, and every caret is placed with a REAL click/tap first (a user
 * always clicks into the cell) — a purely programmatic focus is not what
 * the product promises to handle.
 *
 *   node client/scripts/table-behavior.mjs [--base https://persian.aghasalar.ir]
 *        [--only drag] [--note <id>] [--token <jwt>]
 */
import { chromium } from 'playwright-core';

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf(`--${n}`); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const BASE = arg('base', 'https://persian.aghasalar.ir');
const CHROME = arg('chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe');
const ONLY = arg('only', '');
const RUN = String(Date.now()).slice(-6);
const PASS = 'QaTable!2026';

let noteId = arg('note', '');
let token = arg('token', '');

const api = async (path, { method = 'GET', token: t = token, body } = {}) => {
  const r = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => null);
  if (!r.ok) throw new Error(`${method} ${path} -> ${r.status} ${JSON.stringify(j)?.slice(0, 200)}`);
  return j;
};

/* a doc with a paragraph + a 2×2 table LAST (so the tap-below zone exists) */
const cell = (text) => ({
  type: 'tableCell',
  attrs: { colspan: 1, rowspan: 1, colwidth: null },
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
});
const TABLE_DOC = (tag) => ({
  type: 'doc',
  content: [
    { type: 'paragraph', content: [{ type: 'text', text: `پاراگراف قبل ${tag}` }] },
    {
      type: 'table',
      content: [
        { type: 'tableRow', content: [cell('سلول ۱'), cell('سلول ۲')] },
        { type: 'tableRow', content: [cell('سلول ۳'), cell('سلول ۴')] },
      ],
    },
  ],
  floatingElements: [],
});

if (!noteId) {
  const u = await api('/api/auth/register', {
    method: 'POST',
    token: '',
    body: { name: `QA Table ${RUN}`, email: `qa-table-${RUN}@example.test`, password: PASS, username: `qatable${RUN}` },
  });
  token = u.token;
  const g = await api('/api/groups', { method: 'POST', body: { name: `QA table ${RUN}` } });
  const groupId = g.group?.id ?? g.group?._id;
  const n = await api(`/api/groups/${groupId}/notes`, { method: 'POST', body: { title: `QA table ${RUN}`, content: TABLE_DOC(RUN) } });
  noteId = n.note?._id ?? n.note?.id;
  console.log(`fixture: note ${noteId} (group ${groupId})`);
}

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const errors = [];
const results = [];

/** a FRESH editor page, ready to be typed into */
async function freshPage({ touch = false, viewport = { width: 1280, height: 1000 } } = {}) {
  const ctx = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch });
  await ctx.addInitScript((t) => { try { localStorage.setItem('pn_token', t); } catch {} }, token);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e?.message ?? e).slice(0, 200)));
  await page.goto(`${BASE}/editor/${noteId}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForSelector('.pn-editor', { timeout: 45000 });
  /* ready = the table is rendered AND this client holds an editing seat */
  await page.waitForFunction(() => {
    const ed = window.__pn?.editors?.p1;
    return Boolean(ed) && ed.isEditable && ed.view.dom.querySelector('table') !== null;
  }, null, { timeout: 60000 });
  await new Promise((r) => setTimeout(r, 1200));
  return { ctx, page };
}

/** doc facts straight out of the live editor */
const facts = (page) => page.evaluate(() => {
  const ed = window.__pn?.editors?.p1;
  if (!ed) return { missing: true };
  const json = ed.getJSON();
  const kids = json.content ?? [];
  const tIndex = kids.findIndex((k) => k.type === 'table');
  const table = kids[tIndex];
  const rows = table?.content ?? [];
  const cellTexts = (rowIdx, cellIdx) =>
    (rows[rowIdx]?.content?.[cellIdx]?.content ?? []).map((p) => (p.content ?? []).map((t) => t.text ?? '').join(''));
  const $f = ed.state.selection.$from;
  const path = [];
  for (let d = 1; d <= $f.depth; d++) path.push($f.node(d).type.name);
  const ae = document.activeElement;
  /* full text of every doc-level block (a paragraph AFTER the table is where
     the escape writes — it is not part of `cells`) */
  const textOf = (n) => {
    let out = '';
    const walk = (node) => {
      if (node.type === 'text') out += node.text ?? '';
      for (const c of node.content ?? []) walk(c);
    };
    walk(n);
    return out;
  };
  return {
    order: kids.map((k) => k.type),
    blocks: kids.map(textOf),
    tableIndex: tIndex,
    rows: rows.length,
    cells: rows.map((r) => (r.content ?? []).map((c) => (c.content ?? []).map((p) => (p.content ?? []).map((t) => t.text ?? '').join('')).join('|'))),
    firstCell: cellTexts(0, 0),
    lastCell: cellTexts(rows.length - 1, (rows[rows.length - 1]?.content?.length ?? 1) - 1),
    caretPath: path.join('>'),
    caretIsEditor: Boolean(ae?.classList?.contains('pn-editor')),
  };
});

/** click into a cell with a real pointer (row/cell 0-based) */
async function clickIntoCell(page, row, cellIdx, { touch = false } = {}) {
  const pt = await page.evaluate(({ row, cellIdx }) => {
    const ed = window.__pn.editors.p1;
    const td = [...ed.view.dom.querySelectorAll('table tr')][row]?.children?.[cellIdx];
    if (!td) return null;
    const r = td.getBoundingClientRect();
    /* inside the text, but away from the cell border */
    return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.5 };
  }, { row, cellIdx });
  if (!pt) return false;
  if (touch) await page.touchscreen.tap(pt.x, pt.y);
  else await page.mouse.click(pt.x, pt.y);
  await new Promise((r) => setTimeout(r, 350));
  const inside = await page.evaluate(({ row, cellIdx }) => {
    const ed = window.__pn.editors.p1;
    const $f = ed.state.selection.$from;
    const path = []; for (let d = 1; d <= $f.depth; d++) path.push($f.node(d).type.name);
    if (!path.includes('tableCell') && !path.includes('tableHeader')) return { ok: false, path: path.join('>') };
    let rIdx = -1; let cIdx = -1;
    for (let d = 1; d <= $f.depth; d++) {
      if ($f.node(d).type.name === 'tableRow') rIdx = $f.index(d - 1);
      if ($f.node(d).type.name === 'tableCell' || $f.node(d).type.name === 'tableHeader') cIdx = $f.index(d - 1);
    }
    return { ok: rIdx === row && cIdx === cellIdx, path: path.join('>'), rIdx, cIdx, focused: ed.view.hasFocus() };
  }, { row, cellIdx });
  return inside.ok;
}

const check = (name, ok, detail) => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'} — ${name}${detail ? ` :: ${detail}` : ''}`);
};
const wanted = (name) => ONLY === '' || name.includes(ONLY);
const settle = (ms = 700) => new Promise((r) => setTimeout(r, ms));

/* ── 1. Enter inside a cell → a new line in that cell ───────────────────── */
if (wanted('enter-cell')) {
  const { ctx, page } = await freshPage();
  const clicked = await clickIntoCell(page, 0, 0);
  await page.keyboard.press('Enter');
  await settle(250);
  await page.keyboard.type('خط-دوم', { delay: 40 });
  await settle(600);
  const f = await facts(page);
  check(
    'Enter in a cell adds a line INSIDE the cell (table untouched)',
    clicked && f.firstCell.length === 2 && f.firstCell[1].includes('خط-دوم') && f.rows === 2 && f.caretPath.includes('tableCell'),
    `clicked=${clicked} cell=${JSON.stringify(f.firstCell)} rows=${f.rows} caret=${f.caretPath}`,
  );
  await ctx.close();
}

/* ── 2. Enter in the LAST cell must NOT escape the table ───────────────── */
if (wanted('enter-last')) {
  const { ctx, page } = await freshPage();
  const clicked = await clickIntoCell(page, 1, 1);
  await page.keyboard.press('Enter');
  await settle(250);
  await page.keyboard.type('خط-آخر', { delay: 40 });
  await settle(600);
  const f = await facts(page);
  check(
    'Enter in the LAST cell keeps the table — a new line inside that cell',
    clicked && f.order.length === 2 && f.rows === 2 && f.lastCell.length === 2 && f.lastCell[1].includes('خط-آخر') && f.caretPath.includes('tableCell'),
    `clicked=${clicked} order=${JSON.stringify(f.order)} lastCell=${JSON.stringify(f.lastCell)} caret=${f.caretPath}`,
  );
  /* and the space+Enter rhythm that used to teleport the caret out */
  await page.keyboard.type(' ');
  await page.keyboard.press('Enter');
  await settle(250);
  await page.keyboard.type('ادامه', { delay: 40 });
  await settle(600);
  const g = await facts(page);
  check(
    '«space then Enter» in the last cell stays inside the cell',
    g.order.length === 2 && g.caretPath.includes('tableCell') && g.cells[1].join('|').includes('ادامه'),
    `order=${JSON.stringify(g.order)} lastRow=${JSON.stringify(g.cells[1])} caret=${g.caretPath}`,
  );
  await ctx.close();
}

/* ── 3. Shift+Enter in the LAST ROW → paragraph after the table ────────── */
if (wanted('shift-enter')) {
  const { ctx, page } = await freshPage();
  const clicked = await clickIntoCell(page, 1, 1);
  await page.keyboard.press('Shift+Enter');
  await settle(250);
  await page.keyboard.type('بعد از جدول', { delay: 40 });
  await settle(600);
  const f = await facts(page);
  check(
    'Shift+Enter in the last row exits the table into a normal line',
    clicked && f.order[f.tableIndex + 1] === 'paragraph' && !f.caretPath.includes('tableCell') && f.rows === 2 && f.blocks.some((t) => t.includes('بعد از جدول')),
    `clicked=${clicked} order=${JSON.stringify(f.order)} caret=${f.caretPath} blocks=${JSON.stringify(f.blocks)}`,
  );
  await ctx.close();
}

/* ── 4. middle row: Shift+Enter stays a soft line-break inside the cell ── */
if (wanted('shift-enter-middle')) {
  const { ctx, page } = await freshPage({
    viewport: { width: 1280, height: 1000 },
  });
  /* click row 0 (NOT the last row) */
  const clicked = await clickIntoCell(page, 0, 0);
  await page.keyboard.press('Shift+Enter');
  await settle(250);
  await page.keyboard.type('همان-سلول', { delay: 40 });
  await settle(600);
  const f = await facts(page);
  check(
    'Shift+Enter OUTSIDE the last row keeps the caret in the cell (soft break)',
    clicked && f.order.length === 2 && f.firstCell.length === 1 && f.caretPath.includes('tableCell'),
    `clicked=${clicked} order=${JSON.stringify(f.order)} cell=${JSON.stringify(f.firstCell)} caret=${f.caretPath}`,
  );
  await ctx.close();
}

/* ── 5. touch: tap the empty sheet area under the table ────────────────── */
if (wanted('touch-tap-below')) {
  const { ctx, page } = await freshPage({ touch: true, viewport: { width: 900, height: 1100 } });
  const before = await facts(page);
  const box = await page.evaluate(() => {
    const ed = window.__pn.editors.p1;
    const table = ed.view.dom.querySelector('table');
    const t = table.getBoundingClientRect();
    const sheet = ed.view.dom.closest('.page-paper')?.getBoundingClientRect();
    const host = ed.view.dom.parentElement.getBoundingClientRect();
    return {
      bottom: t.bottom,
      sheetBottom: sheet ? sheet.bottom : host.bottom,
      x: (host.left + host.right) / 2,
      coarse: window.matchMedia('(pointer: coarse)').matches,
      maxTouch: navigator.maxTouchPoints,
    };
  });
  const y = Math.min(box.bottom + 30, box.sheetBottom - 20);
  await page.touchscreen.tap(box.x, y);
  await settle(800);
  const after = await facts(page);
  check(
    'tap under the table creates a writable paragraph (touch escape)',
    after.order.length === before.order.length + 1 && after.order[after.tableIndex + 1] === 'paragraph' && !after.caretPath.includes('tableCell'),
    `y=${Math.round(y)} (table bottom ${Math.round(box.bottom)}, sheet bottom ${Math.round(box.sheetBottom)}) coarse=${box.coarse} touch=${box.maxTouch} order ${JSON.stringify(before.order)} → ${JSON.stringify(after.order)} caret=${after.caretPath}`,
  );
  await ctx.close();
}

/* ── 6. the ribbon «خروج از جدول» button works from ANY cell ───────────── */
if (wanted('ribbon-exit')) {
  const { ctx, page } = await freshPage({ touch: true, viewport: { width: 900, height: 1100 } });
  const clicked = await clickIntoCell(page, 1, 1, { touch: true });
  await settle(500);
  const clickedBtn = await page.evaluate(() => {
    const b = [...document.querySelectorAll('button[title]')].find((el) => (el.getAttribute('title') ?? '').startsWith('خروج از جدول'));
    if (!b) return false;
    b.click();
    return true;
  });
  await settle(800);
  await page.keyboard.type('ادامهٔ نوشتن', { delay: 40 });
  await settle(600);
  const f = await facts(page);
  check(
    'ribbon «خروج از جدول» leaves the table into a writable paragraph',
    clicked && clickedBtn && !f.caretPath.includes('tableCell') && f.order[f.tableIndex + 1] === 'paragraph',
    `clicked=${clicked} button=${clickedBtn} order=${JSON.stringify(f.order)} caret=${f.caretPath} cells=${JSON.stringify(f.cells)}`,
  );
  await ctx.close();
}

/* ── 7. desktop: drag the table by its ⋮⋮ handle ───────────────────────── */
if (wanted('drag')) {
  const { ctx, page } = await freshPage();
  const orderBefore = (await facts(page)).order;
  const geo = await page.evaluate(() => {
    const ed = window.__pn.editors.p1;
    const tableEl = ed.view.dom.querySelector('table');
    const t = tableEl.getBoundingClientRect();
    const first = ed.view.dom.firstElementChild.getBoundingClientRect();
    return { hoverX: t.left + 6, hoverY: t.top + t.height / 2, targetY: first.top + 3 };
  });
  await page.mouse.move(geo.hoverX, geo.hoverY);
  await settle(350);
  const handle = await page.evaluate(() => {
    const h = [...document.querySelectorAll('.pn-drag-handle')].find((el) => el.style.display !== 'none');
    if (!h) return null;
    const r = h.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  if (handle) {
    await page.mouse.move(handle.x, handle.y);
    await page.mouse.down();
    await page.mouse.move(handle.x, geo.targetY, { steps: 14 });
    await page.mouse.up();
    await settle(700);
  }
  const orderAfter = (await facts(page)).order;
  check(
    'dragging the table ABOVE the first block reorders it (top drop)',
    Boolean(handle) && orderBefore[0] === 'paragraph' && orderAfter[0] === 'table',
    `handle=${Boolean(handle)} order ${JSON.stringify(orderBefore)} → ${JSON.stringify(orderAfter)}`,
  );

  /* and back down: dropping BELOW the last block is the other end of the doc */
  const geo2 = await page.evaluate(() => {
    const ed = window.__pn.editors.p1;
    const t = ed.view.dom.querySelector('table').getBoundingClientRect();
    const last = ed.view.dom.lastElementChild.getBoundingClientRect();
    return { hoverX: t.left + 6, hoverY: t.top + t.height / 2, belowY: last.bottom + 4 };
  });
  await page.mouse.move(geo2.hoverX, geo2.hoverY);
  await settle(350);
  const handle2 = await page.evaluate(() => {
    const h = [...document.querySelectorAll('.pn-drag-handle')].find((el) => el.style.display !== 'none');
    if (!h) return null;
    const r = h.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  if (handle2) {
    await page.mouse.move(handle2.x, handle2.y);
    await page.mouse.down();
    await page.mouse.move(handle2.x, geo2.belowY, { steps: 12 });
    await page.mouse.up();
    await settle(700);
  }
  const orderLast = (await facts(page)).order;
  /* the doc shape here is NOT fixed: earlier tests in this run (the touch
     escape / ribbon exit) append a paragraph AFTER the table, so assert
     against the STARTING order instead of a hardcoded 2 blocks */
  check(
    'dragging the table BELOW the last block works too (bottom drop)',
    Boolean(handle2) && orderLast[orderLast.length - 1] === 'table' &&
      orderLast.length === orderAfter.length &&
      JSON.stringify([...orderAfter].sort()) === JSON.stringify([...orderLast].sort()),
    `handle=${Boolean(handle2)} order ${JSON.stringify(orderAfter)} → ${JSON.stringify(orderLast)}`,
  );
  await ctx.close();
}

/* ── 8. phone: the handle appears for a cell and drags with a FINGER ───── */
if (wanted('touch-drag')) {
  const { ctx, page } = await freshPage({ touch: true, viewport: { width: 420, height: 900 } });
  const clicked = await clickIntoCell(page, 0, 0, { touch: true });
  await settle(500);
  const probe = await page.evaluate(() => {
    const ed = window.__pn.editors.p1;
    const all = [...document.querySelectorAll('.pn-drag-handle')];
    const h = all.find((el) => el.style.display !== 'none');
    const table = ed.view.dom.querySelector('table').getBoundingClientRect();
    const first = ed.view.dom.firstElementChild.getBoundingClientRect();
    const hr = h ? h.getBoundingClientRect() : null;
    const cx = hr ? hr.left + hr.width / 2 : 0;
    const cy = hr ? hr.top + hr.height / 2 : 0;
    const under = hr ? document.elementFromPoint(cx, cy) : null;
    return {
      coarse: window.matchMedia('(pointer: coarse)').matches,
      maxTouch: navigator.maxTouchPoints,
      host: (() => { const r = ed.view.dom.parentElement.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }; })(),
      rail: (() => { const el = document.querySelector('.pn-pages-rail'); if (!el) return null; const r = el.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), w: Math.round(r.width), pos: getComputedStyle(el).position }; })(),
      zoom: getComputedStyle(ed.view.dom.parentElement).zoom,
      viewport: { w: window.innerWidth, h: window.innerHeight },
      handle: hr ? { x: cx, y: cy } : null,
      handleRect: hr ? { left: Math.round(hr.left), top: Math.round(hr.top), w: Math.round(hr.width), h: Math.round(hr.height) } : null,
      handleCount: all.length,
      underPoint: under ? `${under.tagName}.${typeof under.className === 'string' ? under.className.slice(0, 40) : ''}` : null,
      handleNearTable: hr ? Math.abs(hr.top - table.top) < table.height + 4 : false,
      targetY: first.top + 3,
      order: (ed.getJSON().content ?? []).map((k) => k.type),
    };
  });
  let dragged = false;
  let td = null;
  if (probe.handle) {
    /* a REAL finger drag via CDP touch events (pointerType: touch) */
    const cdp = await ctx.newCDPSession(page);
    await page.evaluate(() => {
      window.__pt = [];
      const rec = (type) => (e) => {
        window.__pt.push({ type, x: Math.round(e.clientX), y: Math.round(e.clientY), onHandle: Boolean(e.target?.closest?.('.pn-drag-handle')) });
      };
      for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) window.addEventListener(t, rec(t), true);
    });
    const tp = (x, y) => [{ x, y, radiusX: 6, radiusY: 6, force: 1 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: tp(probe.handle.x, probe.handle.y) });
    for (let i = 1; i <= 12; i++) {
      const y = probe.handle.y + ((probe.targetY - probe.handle.y) * i) / 12;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: tp(probe.handle.x, y) });
      await new Promise((r) => setTimeout(r, 25));
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    dragged = true;
    await settle(800);
    td = await page.evaluate(() => ({
      pt: window.__pt.slice(0, 40),
      indicator: Boolean(document.querySelector('div[style*="0070f3"]')),
    }));
  }
  const after = await facts(page);
  check(
    'phone: tapping a cell reveals the ⋮⋮ handle and a finger drag moves the table',
    clicked && Boolean(probe.handle) && dragged && after.order[0] === 'table',
    `clicked=${clicked} coarse=${probe.coarse} host=${JSON.stringify(probe.host)} rail=${JSON.stringify(probe.rail)} zoom=${probe.zoom} vp=${JSON.stringify(probe.viewport)} handle=${JSON.stringify(probe.handle)} rect=${JSON.stringify(probe.handleRect)} count=${probe.handleCount} under=${probe.underPoint} nearTable=${probe.handleNearTable} drag=${dragged} order ${JSON.stringify(probe.order)} → ${JSON.stringify(after.order)} pt=${JSON.stringify(td?.pt?.slice(0, 3))} indicator=${td?.indicator}`,
  );
  await ctx.close();
}
if (ONLY === '' || ONLY === 'all') { /* nothing extra */ }

if (errors.length) console.log('pageerrors:', JSON.stringify(errors.slice(0, 3)));
console.log(`note: ${noteId}`);
await browser.close();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${failed === 0 ? 'PASS' : 'FAIL'}: table behavior ${results.length - failed}/${results.length}`);
process.exit(failed === 0 ? 0 : 1);
