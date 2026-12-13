/**
 * «ادامهٔ همان جزوه» — commit into an EXISTING note (node:test + in-memory MongoDB).
 * Run:  npx tsx --test --test-timeout=120000 src/test/ainotes.continue.test.mts
 *
 * The acceptance matrix:
 *   · the first approval creates the note (unchanged behaviour)
 *   · a later approval with `noteId` writes into THAT note instead of a new one
 *   · mode 'append'  → the new pages land after the note's current last page
 *   · mode 'replace' → the note's pages are swapped for the new document
 *   · both paths write a backup version and bump the note revision
 *   · a retried continuation resolves to the SAME note and never duplicates pages
 *   · another account can never append into someone else's note
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import express from 'express';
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

const LESSON_1 = `سیکل قلبی
سیکل قلبی عبارت است از توالی انقباض و انبساط دهلیزها و بطن‌ها. هر سیکل قلبی در حالت استراحت حدود ۰٫۸ ثانیه طول می‌کشد.
- سیستول دهلیزی: ۰٫۱ ثانیه
- سیستول بطنی: ۰٫۳ ثانیه
برون‌ده قلبی در حالت استراحت حدود ۵ لیتر در دقیقه است (HR × SV).
مثال: اگر EDV برابر ۱۲۰ میلی‌لیتر و ESV برابر ۵۰ میلی‌لیتر باشد، SV برابر ۷۰ میلی‌لیتر خواهد بود.
`;

const LESSON_2 = `دستگاه عصبی پاراسمپاتیک
پاراسمپاتیک از طریق اعصاب واگ ضربان قلب را کاهش می‌دهد و باعث کاهش برون‌ده قلبی می‌شود.
- ضربان قلب: کاهش
- قدرت انقباض بطنی: کاهش
نکته امتحانی: واگ با آزادسازی استیل‌کولین گیرنده‌های M2 را تحریک می‌کند.
`;

const LESSON_3 = `فشار خون
فشار خون به نیروی وارد بر واحد سطح دیوارهٔ شریان‌ها گفته می‌شود و با CO × TPR محاسبه می‌گردد.
- فشار سیستولیک: حداکثر فشار در سیستول
- فشار دیاستولیک: حداقل فشار در دیاستول
مقاومت عروقی محیطی عامل اصلی تعیین‌کنندهٔ فشار دیاستولیک است.
`;

async function buildApp() {
  const { errorHandler, notFound } = await import('../middleware/error.js');
  const authRoutes = (await import('../routes/auth.js')).default;
  const noteRoutes = (await import('../routes/notes.js')).default;
  const aiNoteRoutes = (await import('../routes/aiNotes.js')).default;

  const app = express();
  app.use(express.json({ limit: '20mb' }));
  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.use('/api/auth', authRoutes);
  app.use('/api/notes', noteRoutes);
  app.use('/api/ai/notes', aiNoteRoutes);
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
    .send({ name: 'دانشجو', email: `cont${++SEQ.n}@t.local`, password: 'test12345678' });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body.token as string;
}

async function generate(token: string, text: string, title: string) {
  const res = await request(app)
    .post('/api/ai/notes/generate')
    .set('Authorization', `Bearer ${token}`)
    .send({ text, noteType: 'full', title });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body as { draft: { id: string }; doc: Record<string, unknown> };
}

/** page count of a stored note document (a pageBreak ENDS a page) */
function pageCountOf(note: { content?: { content?: Array<{ type?: string }> } }): number {
  const nodes = note.content?.content ?? [];
  return 1 + nodes.filter((n) => n?.type === 'pageBreak').length;
}

describe('AI note continuation — commit into an existing note', () => {
  before(async () => {
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await replSet.waitUntilRunning();
    await mongoose.connect(replSet.getUri('ainotes-continue-test'));
    app = await buildApp();
  });

  after(async () => {
    await mongoose.disconnect();
    if (replSet) await replSet.stop();
  });

  it('appends a second batch into the SAME note (no second note is created)', async () => {
    const token = await register();

    const first = await generate(token, LESSON_1, 'جزوهٔ قلب');
    const created = await request(app)
      .post('/api/ai/notes/commit')
      .set('Authorization', `Bearer ${token}`)
      .send({ draftId: first.draft.id, title: 'جزوهٔ قلب', doc: first.doc, clientToken: 't1' });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    assert.equal(created.body.created, true);
    const noteId = created.body.note._id as string;
    const pagesAfterCreate = pageCountOf(created.body.note);
    const revisionAfterCreate = (created.body.note.revision ?? 0) as number;
    assert.match(created.body.note.plainText as string, /سیکل قلبی/);

    /* the user keeps editing the note in the editor BEFORE continuing — that
       hand-written sentence must survive the AI continuation */
    const HAND = 'جملهٔ دستی کاربر که بعد از ساخت جزوه اضافه شد.';
    const edited = JSON.parse(JSON.stringify(created.body.note.content)) as {
      content: Array<Record<string, unknown>>;
    };
    edited.content.push({ type: 'paragraph', content: [{ type: 'text', text: HAND }] });
    const patched = await request(app)
      .patch(`/api/notes/${noteId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'جزوهٔ قلب', content: edited, baseRevision: revisionAfterCreate });
    assert.equal(patched.status, 200, JSON.stringify(patched.body));

    const second = await generate(token, LESSON_2, 'جزوهٔ قلب');
    const cont = await request(app)
      .post('/api/ai/notes/commit')
      .set('Authorization', `Bearer ${token}`)
      .send({ draftId: second.draft.id, noteId, mode: 'append', doc: second.doc, clientToken: 't2' });

    assert.equal(cont.status, 200, JSON.stringify(cont.body));
    assert.equal(cont.body.created, false, 'a continuation never creates a new note');
    assert.equal(cont.body.note._id, noteId, 'the SAME note comes back');

    const text = cont.body.note.plainText as string;
    assert.match(text, /سیکل قلبی/, 'the original pages are kept');
    assert.match(text, /پاراسمپاتیک/, 'the new text landed in the same note');
    assert.match(text, new RegExp(HAND.replace(/[.؟]/g, '\\$&')), 'the hand-written paragraph is untouched');
    assert.ok(
      pageCountOf(cont.body.note) > pagesAfterCreate,
      'the continuation adds pages after the note\u2019s current last page'
    );
    assert.ok((cont.body.note.revision as number) > revisionAfterCreate, 'the note revision is bumped');

    const { Version } = await import('../models/Version.js');
    const versions = await Version.find({ noteId });
    const backup = versions.find((v) => v.reason === 'پشتیبان قبل از ادامهٔ جزوه با هوش مصنوعی');
    assert.ok(backup, 'a backup version is written before the continuation');
    const { plainTextOfDoc } = await import('../services/ai/notes/tipTap.js');
    assert.match(
      plainTextOfDoc(backup!.content as Record<string, unknown>),
      /جملهٔ دستی/,
      'the backup keeps exactly what the note looked like before the continuation'
    );

    const list = await request(app).get('/api/notes').set('Authorization', `Bearer ${token}`);
    assert.equal(list.body.notes.length, 1, 'still exactly one note');
  });

  it('replaces the pages when mode is "replace"', async () => {
    const token = await register();
    const first = await generate(token, LESSON_1, 'جزوهٔ فشار');
    const created = await request(app)
      .post('/api/ai/notes/commit')
      .set('Authorization', `Bearer ${token}`)
      .send({ draftId: first.draft.id, title: 'جزوهٔ فشار', doc: first.doc });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const noteId = created.body.note._id as string;
    const revision = (created.body.note.revision ?? 0) as number;

    /* a hand-written edit before the replacement must be recoverable */
    const HAND = 'جملهٔ دستی که با جایگزینی از بین می‌رود و باید در نسخهٔ پشتیبان باشد.';
    const edited = JSON.parse(JSON.stringify(created.body.note.content)) as {
      content: Array<Record<string, unknown>>;
    };
    edited.content.push({ type: 'paragraph', content: [{ type: 'text', text: HAND }] });
    const patched = await request(app)
      .patch(`/api/notes/${noteId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'جزوهٔ فشار', content: edited, baseRevision: revision });
    assert.equal(patched.status, 200, JSON.stringify(patched.body));

    const second = await generate(token, LESSON_3, 'جزوهٔ فشار');
    const replaced = await request(app)
      .post('/api/ai/notes/commit')
      .set('Authorization', `Bearer ${token}`)
      .send({ draftId: second.draft.id, noteId, mode: 'replace', doc: second.doc });

    assert.equal(replaced.status, 200, JSON.stringify(replaced.body));
    assert.equal(replaced.body.note._id, noteId);
    const text = replaced.body.note.plainText as string;
    assert.match(text, /فشار خون/, 'the new document is in the note');
    assert.doesNotMatch(text, /سیکل قلبی/, 'the old pages were replaced');

    const { Version } = await import('../models/Version.js');
    const versions = await Version.find({ noteId });
    const backup = versions.find((v) => v.reason === 'پشتیبان قبل از جایگزینی با هوش مصنوعی');
    assert.ok(backup, 'the replacement writes its own backup version');
    const { plainTextOfDoc } = await import('../services/ai/notes/tipTap.js');
    assert.match(
      plainTextOfDoc(backup!.content as Record<string, unknown>),
      /سیکل قلبی/,
      'the backup still holds the document that was replaced'
    );
  });

  it('a retried continuation is idempotent — no duplicated pages', async () => {
    const token = await register();
    const first = await generate(token, LESSON_1, 'جزوهٔ تکرار');
    const created = await request(app)
      .post('/api/ai/notes/commit')
      .set('Authorization', `Bearer ${token}`)
      .send({ draftId: first.draft.id, title: 'جزوهٔ تکرار', doc: first.doc });
    const noteId = created.body.note._id as string;

    const second = await generate(token, LESSON_2, 'جزوهٔ تکرار');
    const payload = { draftId: second.draft.id, noteId, mode: 'append', doc: second.doc };
    const one = await request(app).post('/api/ai/notes/commit').set('Authorization', `Bearer ${token}`).send(payload);
    const two = await request(app).post('/api/ai/notes/commit').set('Authorization', `Bearer ${token}`).send(payload);

    assert.equal(one.status, 200, JSON.stringify(one.body));
    assert.equal(two.status, 200, JSON.stringify(two.body));
    assert.equal(two.body.note._id, noteId, 'the retry resolves to the same note');
    assert.equal(
      pageCountOf(two.body.note),
      pageCountOf(one.body.note),
      'the retried approval does not append the same pages twice'
    );
    assert.equal(
      (two.body.note.plainText as string).match(/پاراسمپاتیک/g)?.length,
      (one.body.note.plainText as string).match(/پاراسمپاتیک/g)?.length,
      'the text is not duplicated either'
    );
  });

  it('another account cannot continue into someone else\u2019s note', async () => {
    const owner = await register();
    const first = await generate(owner, LESSON_1, 'جزوهٔ خصوصی');
    const created = await request(app)
      .post('/api/ai/notes/commit')
      .set('Authorization', `Bearer ${owner}`)
      .send({ draftId: first.draft.id, title: 'جزوهٔ خصوصی', doc: first.doc });
    const noteId = created.body.note._id as string;

    const intruder = await register();
    const theirs = await generate(intruder, LESSON_2, 'جزوهٔ مهاجم');
    const denied = await request(app)
      .post('/api/ai/notes/commit')
      .set('Authorization', `Bearer ${intruder}`)
      .send({ draftId: theirs.draft.id, noteId, mode: 'append', doc: theirs.doc });
    assert.equal(denied.status, 404, JSON.stringify(denied.body));

    /* the owner's note is untouched */
    const after = await request(app).get(`/api/notes/${noteId}`).set('Authorization', `Bearer ${owner}`);
    assert.equal(after.status, 200);
    assert.doesNotMatch(after.body.note.plainText as string, /پاراسمپاتیک/);
  });
});
