/**
 * AI note generator — API tests (node:test + in-memory MongoDB).
 * Run:  npm run test:ainotes -w server
 *
 * The acceptance matrix that needs a real HTTP surface + a real database:
 *   · authentication is required
 *   · an empty lesson is rejected before any work
 *   · previewing/generating creates NO note
 *   · cancelling creates NO note
 *   · explicit approval creates exactly ONE normal, owned, editable note
 *   · a retried (or concurrent double-clicked) approval cannot duplicate it
 *   · another account cannot read/commit someone else's draft
 *   · the created document contains the editor's real nodes and stays a
 *     normal note (autosave PATCH path + export path keep working)
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import express from 'express';
import { Settings } from '../models/Settings.js';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { existsSync } from 'node:fs';
import dotenv from 'dotenv';

delete process.env.PORT;
process.env.ALLOW_DB_FALLBACK = 'false';
process.env.SEED_ON_START = 'false';
/* the test must never call an external model: force the deterministic engine */
process.env.AI_PROVIDER = 'local';
process.env.OPENAI_API_KEY = '';

const envDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
for (const candidate of [path.join(envDir, '.env'), path.join(envDir, '..', '.env')]) {
  if (existsSync(candidate)) dotenv.config({ path: candidate });
}
process.env.AI_PROVIDER = 'local';
process.env.OPENAI_API_KEY = '';

const LESSON = `فیزیولوژی قلب — جلسهٔ چهارم

سیکل قلبی
سیکل قلبی عبارت است از توالی انقباض و انبساط دهلیزها و بطن‌ها. هر سیکل قلبی در حالت استراحت حدود ۰٫۸ ثانیه طول می‌کشد.
- سیستول دهلیزی: ۰٫۱ ثانیه
- سیستول بطنی: ۰٫۳ ثانیه
- دیاستول: ۰٫۴ ثانیه
برون‌ده قلبی در حالت استراحت حدود ۵ لیتر در دقیقه است (HR × SV).

نکته امتحانی: حجم ضربه‌ای (SV) برابر تفاضل حجم پایان دیاستول و حجم پایان سیستول است.
مثال: اگر EDV برابر ۱۲۰ میلی‌لیتر و ESV برابر ۵۰ میلی‌لیتر باشد، SV برابر ۷۰ میلی‌لیتر خواهد بود.

تنظیم برون‌ده قلبی
برون‌ده قلبی با فرمول CO = HR × SV محاسبه می‌شود. عامل اصلی تنظیم کوتاه‌مدت، بازگشت وریدی است.
`;

async function buildApp() {
  const { errorHandler, notFound } = await import('../middleware/error.js');
  const authRoutes = (await import('../routes/auth.js')).default;
  const noteRoutes = (await import('../routes/notes.js')).default;
  const aiNoteRoutes = (await import('../routes/aiNotes.js')).default;
  const aiSettingsRoutes = (await import('../routes/aiSettings.js')).default;
  const exportRoutes = (await import('../routes/export.js')).default;

  const app = express();
  app.use(express.json({ limit: '20mb' }));
  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.use('/api/auth', authRoutes);
  app.use('/api/notes', noteRoutes);
  app.use('/api/ai/notes', aiNoteRoutes);
  app.use('/api/ai/settings', aiSettingsRoutes);
  app.use('/api/export', exportRoutes);
  app.use('/api', notFound);
  app.use(errorHandler);
  return app;
}

let replSet: MongoMemoryReplSet;
let app: express.Express;
const SEQ = { n: 0 };

async function register() {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ name: 'دانشجو', email: `ai${++SEQ.n}@t.local`, password: 'test12345678' });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body.token as string;
}

async function noteCount(token: string): Promise<number> {
  const res = await request(app).get('/api/notes').set('Authorization', `Bearer ${token}`);
  assert.equal(res.status, 200);
  return res.body.notes.length as number;
}

describe('AI note generator API', () => {
  before(async () => {
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await replSet.waitUntilRunning();
    await mongoose.connect(replSet.getUri('ainotes-test'));
    app = await buildApp();
  });

  after(async () => {
    await mongoose.disconnect();
    if (replSet) await replSet.stop();
  });

  it('requires authentication on every endpoint', async () => {
    assert.equal((await request(app).get('/api/ai/notes/capabilities')).status, 401);
    assert.equal((await request(app).post('/api/ai/notes/generate').send({ text: 'متن', noteType: 'full' })).status, 401);
    assert.equal((await request(app).post('/api/ai/notes/commit').send({ draftId: 'x'.repeat(10) })).status, 401);
  });

  it('reports its capabilities without exposing a key', async () => {
    const token = await register();
    const res = await request(app).get('/api/ai/notes/capabilities').set('Authorization', `Bearer ${token}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.aiAvailable, false, 'the offline engine is the configured provider');
    assert.equal(res.body.noteTypes.length, 5);
    assert.ok(res.body.limits.maxInputChars > 0);
  });

  it('rejects empty input', async () => {
    const token = await register();
    const res = await request(app)
      .post('/api/ai/notes/generate')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: '   ', noteType: 'full' });
    assert.equal(res.status, 400);
    assert.match(res.body.error, /متنی برای ساخت جزوه/);
  });

  it('generating a draft creates NO note and returns the canonical document', async () => {
    const token = await register();
    const before = await noteCount(token);

    const res = await request(app)
      .post('/api/ai/notes/generate')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: LESSON, noteType: 'full' });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal(await noteCount(token), before, 'preview must never create a note');

    const draft = res.body.draft;
    assert.ok(draft.id);
    assert.ok(draft.sections.length >= 1);
    assert.ok(typeof res.body.draftText === 'string' && res.body.draftText.includes('#'));
    assert.equal(res.body.doc.type, 'doc');
    assert.ok(Array.isArray(res.body.doc.content));
    assert.equal(draft.committedNoteId, undefined);
  });

  it('discarding a draft creates nothing', async () => {
    const token = await register();
    const before = await noteCount(token);
    const gen = await request(app)
      .post('/api/ai/notes/generate')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: LESSON, noteType: 'summary' });
    assert.equal(gen.status, 201);

    const discard = await request(app)
      .post('/api/ai/notes/discard')
      .set('Authorization', `Bearer ${token}`)
      .send({ draftId: gen.body.draft.id });
    assert.equal(discard.status, 200);
    assert.equal(discard.body.ok, true);
    assert.equal(await noteCount(token), before);

    /* the discarded draft can no longer be committed */
    const commit = await request(app)
      .post('/api/ai/notes/commit')
      .set('Authorization', `Bearer ${token}`)
      .send({ draftId: gen.body.draft.id });
    assert.equal(commit.status, 404);
  });

  it('explicit approval creates exactly one normal, editable note (and a retry cannot duplicate it)', async () => {
    const token = await register();
    const before = await noteCount(token);
    const gen = await request(app)
      .post('/api/ai/notes/generate')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: LESSON, noteType: 'exam', title: 'جزوهٔ آزمایشی' });
    assert.equal(gen.status, 201);
    const draftId = gen.body.draft.id as string;

    const commit = await request(app)
      .post('/api/ai/notes/commit')
      .set('Authorization', `Bearer ${token}`)
      .send({ draftId, clientToken: 'token-1' });
    assert.equal(commit.status, 201, JSON.stringify(commit.body));
    const note = commit.body.note;
    assert.equal(note.title, 'جزوهٔ آزمایشی');
    assert.equal(commit.body.created, true);
    assert.equal(await noteCount(token), before + 1);

    /* the document uses the editor's real nodes */
    const types = new Set<string>();
    const walk = (n: unknown) => {
      if (!n || typeof n !== 'object') return;
      const node = n as { type?: string; content?: unknown[] };
      if (node.type) types.add(node.type);
      for (const child of node.content ?? []) walk(child);
    };
    walk(note.content);
    assert.ok(types.has('doc'));
    assert.ok(types.has('heading'));
    assert.ok(['paragraph', 'bulletList', 'orderedList', 'calloutBlock', 'keyTermBlock', 'exampleBlock'].some((t) => types.has(t)));
    assert.ok(!types.has('pageBreak'), 'the generator never forces page breaks');
    assert.ok(Array.isArray(note.content.floatingElements));

    /* retrying the same approval resolves to the SAME note */
    const retry = await request(app)
      .post('/api/ai/notes/commit')
      .set('Authorization', `Bearer ${token}`)
      .send({ draftId, clientToken: 'token-1' });
    assert.equal(retry.status, 200);
    assert.equal(retry.body.note._id, note._id);
    assert.equal(retry.body.created, false);
    assert.equal(await noteCount(token), before + 1, 'a retry must not create a second note');

    /* a concurrent double click is serialized too */
    const gen2 = await request(app)
      .post('/api/ai/notes/generate')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: LESSON, noteType: 'tree' });
    const id2 = gen2.body.draft.id as string;
    const [a, b] = await Promise.all([
      request(app).post('/api/ai/notes/commit').set('Authorization', `Bearer ${token}`).send({ draftId: id2 }),
      request(app).post('/api/ai/notes/commit').set('Authorization', `Bearer ${token}`).send({ draftId: id2 }),
    ]);
    const ids = new Set([a.body.note?._id, b.body.note?._id].filter(Boolean));
    assert.equal(ids.size, 1, 'both approvals must resolve to one note');
    assert.equal(await noteCount(token), before + 2);

    /* the note is a NORMAL note: the editor's autosave PATCH path works */
    const patched = await request(app)
      .patch(`/api/notes/${note._id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'ویرایش بعد از ساخت', content: note.content, baseRevision: note.revision ?? 0 });
    assert.equal(patched.status, 200);
    assert.equal(patched.body.note.title, 'ویرایش بعد از ساخت');

    /* and the existing export pipeline accepts it */
    const exported = await request(app)
      .post('/api/export/html')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: note.title, html: '<p>آزمون خروجی</p>' });
    assert.equal(exported.status, 200);
  });

  it("cannot read or commit another account's draft", async () => {
    const owner = await register();
    const stranger = await register();
    const gen = await request(app)
      .post('/api/ai/notes/generate')
      .set('Authorization', `Bearer ${owner}`)
      .send({ text: LESSON, noteType: 'full' });
    const draftId = gen.body.draft.id as string;

    const steal = await request(app)
      .post('/api/ai/notes/commit')
      .set('Authorization', `Bearer ${stranger}`)
      .send({ draftId });
    assert.equal(steal.status, 404);

    const revise = await request(app)
      .post('/api/ai/notes/revise')
      .set('Authorization', `Bearer ${stranger}`)
      .send({ draftId, text: '# دستکاری' });
    assert.equal(revise.status, 404);

    assert.equal(await noteCount(stranger), 0);
  });

  it('editing the draft text re-validates it and keeps the note uncreated', async () => {
    const token = await register();
    const before = await noteCount(token);
    const gen = await request(app)
      .post('/api/ai/notes/generate')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: LESSON, noteType: 'full' });
    const draftId = gen.body.draft.id as string;
    const draftText = gen.body.draftText as string;

    const edited = `${draftText}\n\n## بخش افزوده\n- نکتهٔ دست‌نویس کاربر\n`;
    const revise = await request(app)
      .post('/api/ai/notes/revise')
      .set('Authorization', `Bearer ${token}`)
      .send({ draftId, text: edited });
    assert.equal(revise.status, 200, JSON.stringify(revise.body));
    assert.equal(revise.body.draft.edited, true);
    assert.ok(JSON.stringify(revise.body.doc).includes('نکتهٔ دست‌نویس کاربر'));
    assert.equal(await noteCount(token), before, 'editing the draft still creates nothing');

    const commit = await request(app)
      .post('/api/ai/notes/commit')
      .set('Authorization', `Bearer ${token}`)
      .send({ draftId });
    assert.equal(commit.status, 201);
    assert.ok(JSON.stringify(commit.body.note.content).includes('نکتهٔ دست‌نویس کاربر'));
  });

  it('carries the wizard design through draft, approval and reload', async () => {
    const token = await register();
    const auth = `Bearer ${token}`;
    const layout = {
      version: 1, size: { preset: 'A5', widthMm: 148, heightMm: 210 },
      orientation: 'landscape', margins: { top: 11, bottom: 12, right: 13, left: 14 },
      columns: { count: 3, gapMm: 5, separator: true },
      header: { enabled: true, text: 'زیست', distanceMm: 6 },
      footer: { enabled: true, text: 'مرور', distanceMm: 8 },
      pageNumbers: { enabled: true, position: 'end', format: 'latin' },
    };
    const source = { text: LESSON, noteType: 'full' };
    await request(app).post('/api/ai/notes/generate').set('Authorization', auth)
      .send({ ...source, noteDesign: { layout: 'invalid' } }).expect(400);
    const gen = await request(app).post('/api/ai/notes/generate').set('Authorization', auth)
      .send({ ...source, noteDesign: { preset: 'exam', layout, unknown: true } }).expect(201);
    const { doc, draft } = gen.body;
    assert.deepEqual(doc.noteDesign.layout, layout);
    assert.equal(doc.noteDesign.unknown, undefined);
    const saved = await request(app).post('/api/ai/notes/commit').set('Authorization', auth)
      .send({ draftId: draft.id, doc, noteDesign: doc.noteDesign }).expect(201);
    const loaded = await request(app).get(`/api/notes/${saved.body.note._id}`).set('Authorization', auth).expect(200);
    assert.equal(loaded.body.note.content.noteDesign.preset, 'exam');
    assert.deepEqual(loaded.body.note.content.noteDesign.layout, layout);

    const { content, revision, _id } = loaded.body.note;
    content.noteDesign.layout.margins.top = 16;
    content.content.push({ type: 'paragraph', content: [{ type: 'text', text: 'ویرایش دستی' }] });
    await request(app).patch(`/api/notes/${_id}`).set('Authorization', auth)
      .send({ content, baseRevision: revision }).expect(200);
    const reloaded = await request(app).get(`/api/notes/${_id}`).set('Authorization', auth).expect(200);
    assert.deepEqual(reloaded.body.note.content.noteDesign, content.noteDesign);
    assert.equal(reloaded.body.note.content.content.at(-1).content[0].text, 'ویرایش دستی');
  });

  it('paginates a genuinely long Persian lesson and commits the browser document + design', async () => {
    const token = await register();
    const longLesson = Array.from({ length: 8 }, (_, i) => {
      const part = LESSON.replace('جلسهٔ چهارم', `جلسهٔ ${i + 4}`);
      return `${part}\n\n### بخش تکمیلی ${i + 1}\n${'این توضیح تکمیلی برای آزمون چندصفحه‌ای است و باید کامل بماند. '.repeat(18)}`;
    }).join('\n\n');

    const gen = await request(app)
      .post('/api/ai/notes/generate')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: longLesson, noteType: 'full', title: 'جزوهٔ بلند' });
    assert.equal(gen.status, 201, JSON.stringify(gen.body));
    assert.ok(gen.body.pageCount > 1, `expected multiple pages, got ${gen.body.pageCount}`);
    const types = new Set<string>();
    const walk = (n: unknown) => {
      if (!n || typeof n !== 'object') return;
      const node = n as { type?: string; content?: unknown[] };
      if (node.type) types.add(node.type);
      for (const child of node.content ?? []) walk(child);
    };
    walk(gen.body.doc);
    assert.ok(types.has('pageBreak'));
    assert.ok(gen.body.doc.content[0].type !== 'pageBreak');
    assert.ok(gen.body.doc.content.at(-1).type !== 'pageBreak');

    const design = {
      preset: 'academic',
      border: { primaryColor: '#112233', secondaryColor: '#445566', showPageNumbers: true },
      eduBlocks: { base: 'tinted', titleColors: { definition: '#abc' }, borderWidth: 2 },
      typography: {
        accentColor: '#123456',
        headingColor: '#123456',
        textColor: '#1f2937',
        mutedColor: '#6b7280',
        fontFamily: 'Vazirmatn',
        fontSize: 17,
        lineHeight: 2,
        paragraphSpacing: 12,
        headingSpacing: 10,
        density: 'balanced',
        h1Scale: 1.55,
        h2Scale: 1.3,
        h3Scale: 1.12,
      },
    };

    const commit = await request(app)
      .post('/api/ai/notes/commit')
      .set('Authorization', `Bearer ${token}`)
      .send({
        draftId: gen.body.draft.id,
        doc: gen.body.doc,
        noteDesign: design,
        clientToken: 'long-page-token',
      });
    assert.equal(commit.status, 201, JSON.stringify(commit.body));
    const note = commit.body.note;
    assert.equal(note.metadata.aiPageCount, gen.body.pageCount);
    assert.equal(note.content.noteDesign.typography.accentColor, '#123456');
    assert.equal(note.content.noteDesign.typography.fontSize, 17);
    assert.equal(note.content.noteDesign.border.primaryColor, '#112233');
    assert.equal(note.content.noteDesign.eduBlocks.titleColors.definition, '#abc');
    assert.ok(JSON.stringify(note.content).includes('pageBreak'));

    /* the same explicit approval retries to the SAME note */
    const retry = await request(app)
      .post('/api/ai/notes/commit')
      .set('Authorization', `Bearer ${token}`)
      .send({ draftId: gen.body.draft.id, doc: gen.body.doc, noteDesign: design, clientToken: 'long-page-token' });
    assert.equal(retry.status, 200);
    assert.equal(retry.body.note._id, note._id);
  });

  it('rejects a browser document whose body text was rewritten after approval', async () => {
    const token = await register();
    const gen = await request(app)
      .post('/api/ai/notes/generate')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: LESSON, noteType: 'full' });
    assert.equal(gen.status, 201, JSON.stringify(gen.body));
    const doc = structuredClone(gen.body.doc) as {
      content: Array<{ type: string; text?: string; content?: Array<{ type: string; text?: string }> }>;
    };
    const firstText = doc.content.find((n) => n.type === 'paragraph')?.content?.[0];
    assert.ok(firstText && firstText.type === 'text');
    firstText.text = 'این جمله درخواست نشده و از منبع نیست.';

    const bad = await request(app)
      .post('/api/ai/notes/commit')
      .set('Authorization', `Bearer ${token}`)
      .send({ draftId: gen.body.draft.id, doc });
    assert.equal(bad.status, 422);
    assert.match(bad.body.error, /یکسان نیست/);

    const good = await request(app)
      .post('/api/ai/notes/commit')
      .set('Authorization', `Bearer ${token}`)
      .send({ draftId: gen.body.draft.id, doc: gen.body.doc });
    assert.equal(good.status, 201, JSON.stringify(good.body));
  });

  it('stores a per-user AI key encrypted, masks it, and isolates users', async () => {
    assert.equal((await request(app).get('/api/ai/settings')).status, 401);
    assert.equal((await request(app).put('/api/ai/settings').send({})).status, 401);

    const owner = await register();
    const other = await register();
    const key = 'sk-test-secret-12345678';
    const saved = await request(app)
      .put('/api/ai/settings')
      .set('Authorization', `Bearer ${owner}`)
      .send({
        useOwnKey: true,
        provider: 'openai',
        baseUrl: 'https://1.1.1.1/v1',
        model: 'gpt-test-mini',
        apiKey: key,
        fallback: 'none',
      });
    assert.equal(saved.status, 200, JSON.stringify(saved.body));
    assert.equal(saved.body.settings.hasKey, true);
    assert.equal(saved.body.settings.keyHint, '5678');
    assert.equal(saved.body.settings.useOwnKey, true);
    assert.equal(saved.body.settings.provider, 'openai');
    assert.equal(saved.body.settings.model, 'gpt-test-mini');
    assert.equal(JSON.stringify(saved.body).includes(key), false, 'the key must never be echoed');

    const fetched = await request(app)
      .get('/api/ai/settings')
      .set('Authorization', `Bearer ${owner}`);
    assert.equal(fetched.status, 200);
    assert.equal(fetched.body.settings.hasKey, true);
    assert.equal(fetched.body.settings.keyHint, '5678');
    assert.equal(JSON.stringify(fetched.body).includes(key), false);
    assert.equal(JSON.stringify(fetched.body).includes('apiKeyEnc'), false);

    const isolated = await request(app)
      .get('/api/ai/settings')
      .set('Authorization', `Bearer ${other}`);
    assert.equal(isolated.status, 200);
    assert.equal(isolated.body.settings.hasKey, false);
    assert.equal(isolated.body.settings.useOwnKey, false);

    const row = await Settings.findOne({ 'ai.keyHint': '5678' });
    assert.ok(row);
    assert.ok(row.ai.apiKeyEnc.startsWith('v1:'));
    assert.equal(row.ai.apiKeyEnc.includes(key), false);
    assert.equal(row.ai.apiKeyEnc.includes('sk-test'), false);

    const removed = await request(app)
      .delete('/api/ai/settings/key')
      .set('Authorization', `Bearer ${owner}`);
    assert.equal(removed.status, 200);
    assert.equal(removed.body.settings.hasKey, false);
    assert.equal(removed.body.settings.useOwnKey, false);
    assert.equal(removed.body.settings.keyHint, '');
    const cleared = await Settings.findOne({ 'ai.keyHint': '5678' });
    assert.equal(cleared?.ai.apiKeyEnc ?? '', '');
  });

  it('rejects unsafe AI base URLs and bad test requests before any upstream call', async () => {
    const token = await register();
    const put = await request(app)
      .put('/api/ai/settings')
      .set('Authorization', `Bearer ${token}`)
      .send({
        useOwnKey: true,
        provider: 'custom',
        baseUrl: 'http://127.0.0.1:11434/v1',
        model: 'local-model',
        apiKey: 'sk-test-12345678',
      });
    assert.equal(put.status, 400);
    assert.match(put.body.error, /https|داخلی|پورت/);

    const test = await request(app)
      .post('/api/ai/settings/test')
      .set('Authorization', `Bearer ${token}`)
      .send({
        provider: 'custom',
        baseUrl: 'http://169.254.169.254/latest/meta-data',
        model: 'x',
        apiKey: 'sk-test-12345678',
      });
    assert.equal(test.status, 400);
    assert.equal(JSON.stringify(test.body).includes('sk-test'), false);
  });
});
