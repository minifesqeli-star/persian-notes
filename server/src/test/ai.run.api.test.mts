/**
 * /api/ai/run gateway migration test.
 *
 * Uses a local OpenAI-compatible HTTP stub, a real Express app, real auth and
 * an in-memory MongoDB. No paid provider is called.
 *
 * Run with:
 *   MONGOMS_SYSTEM_BINARY=/usr/bin/mongod npx tsx --test src/test/ai.run.api.test.mts
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.NODE_ENV = 'test';
process.env.ALLOW_DB_FALLBACK = 'false';
process.env.SEED_ON_START = 'false';
process.env.EMAIL_VERIFICATION = 'false';
process.env.AI_ALLOW_PRIVATE_BASE_URL = 'true';
process.env.AI_RATE_LIMIT_WINDOW_MS = '60000';
process.env.AI_RATE_LIMIT_EDIT = '1';
process.env.AI_RATE_LIMIT_GENERATION = '10';

let mongo: MongoMemoryServer;
let app: express.Express;
let stub: http.Server;
let calls: Array<{ authorization?: string; body: Record<string, unknown> }> = [];
let seq = 0;

async function buildApp(): Promise<express.Express> {
  const { errorHandler, notFound } = await import('../middleware/error.js');
  const authRoutes = (await import('../routes/auth.js')).default;
  const aiRoutes = (await import('../routes/ai.js')).default;
  const noteRoutes = (await import('../routes/aiNotes.js')).default;
  const treeRoutes = (await import('../routes/treeDiagram.js')).default;
  const voiceRoutes = (await import('../routes/aiVoice.js')).default;

  const instance = express();
  instance.use(express.json({ limit: '20mb' }));
  instance.use('/api/auth', authRoutes);
  instance.use('/api/ai/notes', noteRoutes);
  instance.use('/api/ai/tree', treeRoutes);
  instance.use('/api/ai/voice', voiceRoutes);
  instance.use('/api/ai', aiRoutes);
  instance.use('/api', notFound);
  instance.use(errorHandler);
  return instance;
}

async function register(): Promise<string> {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ name: 'دانشجو', email: `run${++seq}@t.local`, password: 'test12345678' });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body.token as string;
}

describe('/api/ai/run gateway migration', () => {
  before(async () => {
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri('ai-run-test'));

    stub = http.createServer((req, res) => {
      let body = '';
      req.on('data', (chunk) => { body += String(chunk); });
      req.on('end', () => {
        calls.push({
          authorization: req.headers.authorization,
          body: JSON.parse(body || '{}') as Record<string, unknown>,
        });
        const messages = Array.isArray(calls[calls.length - 1].body.messages)
          ? calls[calls.length - 1].body.messages as Array<{ content?: string }>
          : [];
        const joined = messages.map((m) => String(m.content ?? '')).join('\n');
        let content = 'ویرایش‌شده توسط Gateway';
        if (joined.includes('مرحلهٔ outline')) {
          content = JSON.stringify({
            title: 'جزوهٔ تست',
            sections: [{ title: 'بخش اصلی', level: 1 }],
          });
        } else if (joined.includes('مرحلهٔ sections')) {
          content = JSON.stringify({
            sections: [{
              title: 'بخش اصلی',
              level: 1,
              blocks: [
                { kind: 'heading', level: 1, text: 'بخش اصلی' },
                { kind: 'paragraph', text: 'قلب خون را پمپ می‌کند.' },
              ],
            }],
          });
        } else if (joined.includes('source_to_tree')) {
          content = JSON.stringify({ root: { label: 'قلب', children: [] } });
        } else if (joined.includes('ویراستار علمی فارسی')) {
          content = 'متن ویرایش‌شده توسط Gateway';
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          id: 'local-stub',
          choices: [{ message: { content }, finish_reason: 'stop' }],
          usage: { prompt_tokens: 7, completion_tokens: 5, total_tokens: 12 },
        }));
      });
    });
    await new Promise<void>((resolve) => stub.listen(0, '127.0.0.1', resolve));
    const port = (stub.address() as AddressInfo).port;

    process.env.AI_PROVIDER = 'openai';
    process.env.OPENAI_API_KEY = 'test-key-not-a-secret';
    process.env.OPENAI_MODEL = 'test-model';
    process.env.OPENAI_BASE_URL = `http://127.0.0.1:${port}/v1`;

    app = await buildApp();
  });

  after(async () => {
    await mongoose.disconnect();
    if (mongo) await mongo.stop();
    if (stub) await new Promise<void>((resolve) => stub.close(() => resolve()));
  });

  it('requires authentication', async () => {
    const res = await request(app).post('/api/ai/run').send({
      action: 'proofread',
      text: 'متن کافی برای تست',
      scope: 'selection',
    });
    assert.equal(res.status, 401);
  });

  it('executes through the gateway and preserves the response shape', async () => {
    const token = await register();
    const res = await request(app)
      .post('/api/ai/run')
      .set('Authorization', `Bearer ${token}`)
      .send({ action: 'proofread', text: 'متن کافی برای تست', scope: 'selection' });

    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.action, 'proofread');
    assert.equal(res.body.output, 'ویرایش‌شده توسط Gateway');
    assert.equal(res.body.provider, 'openai-compatible:test-model');
    assert.equal(calls.length, 1);
    assert.equal(calls[0].authorization, 'Bearer test-key-not-a-secret');
    assert.equal(calls[0].body.model, 'test-model');
  });

  it('routes AI Notes generation through the gateway', async () => {
    const token = await register();
    const res = await request(app)
      .post('/api/ai/notes/generate')
      .set('Authorization', `Bearer ${token}`)
      .send({
        text: 'قلب انسان چهار حفره دارد و خون را در دو مسیر ریوی و سیستمیک پمپ می‌کند. بطن چپ دیوارهٔ ضخیم‌تری دارد.',
        noteType: 'full',
      });

    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal(res.body.provider, 'openai-compatible');
    assert.ok(res.body.draft.id);
  });

  it('routes AI Tree generation through the gateway', async () => {
    const token = await register();
    const res = await request(app)
      .post('/api/ai/tree/generate')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'قلب خون را پمپ می‌کند و به شش‌ها و بدن می‌فرستد.' });

    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.data.root.label, 'قلب');
    assert.equal(res.body.meta.provider, 'سرویس برنامه (test-model)');
  });

  it('routes voice proofreading through the gateway', async () => {
    const token = await register();
    const res = await request(app)
      .post('/api/ai/voice/proofread')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'متن کافی برای ویراستاری نگارشی' });

    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.editedText, 'متن ویرایش‌شده توسط Gateway');
    assert.equal(res.body.provider, 'openai');
    assert.equal(res.body.model, 'test-model');
  });

  it('keeps per-user limits independent', async () => {
    const token = await register();
    const res = await request(app)
      .post('/api/ai/run')
      .set('Authorization', `Bearer ${token}`)
      .send({ action: 'proofread', text: 'متن کافی برای تست', scope: 'selection' });

    assert.equal(res.status, 200, JSON.stringify(res.body));
  });

  it('returns 429 with Retry-After when the user exceeds the limit', async () => {
    const token = await register();
    const send = () => request(app)
      .post('/api/ai/run')
      .set('Authorization', `Bearer ${token}`)
      .send({ action: 'proofread', text: 'متن کافی برای تست', scope: 'selection' });

    assert.equal((await send()).status, 200);
    const limited = await send();
    assert.equal(limited.status, 429);
    assert.ok(limited.headers['retry-after']);
    assert.equal(limited.body.code, 'rate_limited');
  });

  it('rejects an oversized AI payload before the provider call', async () => {
    const token = await register();
    const beforeCalls = calls.length;
    const res = await request(app)
      .post('/api/ai/run')
      .set('Authorization', `Bearer ${token}`)
      .send({ action: 'proofread', text: 'x'.repeat(300 * 1024), scope: 'selection' });

    assert.equal(res.status, 413);
    assert.equal(calls.length, beforeCalls);
  });
});
