#!/usr/bin/env node
/* Phase 3 API check — boots the REAL production server against an in-memory
 * Mongo, then proves that element overrides survive a save/reload round trip
 * and that an orphan override is dropped by the server sanitizer.
 * Temporary QA script: run with `node scripts/qa-phase3-api.mjs`. */
import { MongoMemoryServer } from 'mongodb-memory-server';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import net from 'node:net';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const PORT = 4211;
const JWT = 'qa-phase3-secret-0123456789abcdef0123456789ab';

const waitPort = (port, timeoutMs = 60000) => {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    const probe = () => {
      const s = net.connect(port, '127.0.0.1');
      s.setTimeout(800);
      s.on('connect', () => { s.destroy(); resolve(); });
      s.on('error', () => { s.destroy(); Date.now() > deadline ? reject(new Error('timeout')) : setTimeout(probe, 400); });
      s.on('timeout', () => { s.destroy(); Date.now() > deadline ? reject(new Error('timeout')) : setTimeout(probe, 400); });
    };
    probe();
  });
};

const mem = await MongoMemoryServer.create({ instance: { port: 27038, ip: '127.0.0.1' } });
const server = spawn(process.execPath, [path.join(root, 'server', 'dist', 'index.js')], {
  cwd: root,
  env: {
    ...process.env,
    NODE_ENV: 'production',
    PORT: String(PORT),
    MONGODB_URI: mem.getUri('persian-notes'),
    JWT_SECRET: JWT,
    ALLOW_DB_FALLBACK: 'false',
    SEED_ON_START: 'false',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let logs = '';
server.stdout.on('data', (d) => { logs += d; });
server.stderr.on('data', (d) => { logs += d; });

const base = `http://127.0.0.1:${PORT}`;
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`);
};

try {
  await waitPort(PORT);
  const email = `qa-phase3-${Date.now()}@example.com`;
  const reg = await fetch(`${base}/api/auth/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'QA', email, password: 'qa12345678' }),
  });
  const regBody = await reg.json();
  const token = regBody.token ?? regBody.accessToken;
  check('register', reg.ok && Boolean(token));

  const auth = { 'content-type': 'application/json', authorization: `Bearer ${token}` };

  const created = await fetch(`${base}/api/notes`, {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({ title: 'QA phase3', pageKind: 'framed' }),
  });
  const createdBody = await created.json();
  const note = createdBody.note ?? createdBody;
  const noteId = note._id ?? note.id;
  check('create note', created.ok && Boolean(noteId));

  const overrideId = 'el-qa1234567890';
  const orphanId = 'el-orphan123456';
  const content = {
    type: 'doc',
    content: [
      { type: 'paragraph', attrs: { elementId: overrideId }, content: [{ type: 'text', text: 'سلام' }] },
    ],
    noteDesign: {
      designVersion: 2,
      overrides: {
        [overrideId]: {
          component: 'paragraph',
          styles: { textColor: '#aa1122', fontSize: 19 },
          source: 'manual',
          createdAt: new Date().toISOString(),
        },
        [orphanId]: {
          component: 'paragraph',
          styles: { textColor: '#334455' },
          source: 'manual',
          createdAt: new Date().toISOString(),
        },
      },
      designMeta: { lastRevision: 1 },
    },
  };

  const patched = await fetch(`${base}/api/notes/${noteId}`, {
    method: 'PATCH',
    headers: auth,
    body: JSON.stringify({ content }),
  });
  check('save note with overrides', patched.ok, `status ${patched.status}`);

  const read = await fetch(`${base}/api/notes/${noteId}`, { headers: auth });
  const readBody = await read.json();
  const saved = readBody.note ?? readBody;
  const design = saved.content?.noteDesign;
  const overrides = design?.overrides ?? {};
  check('override persisted', overrides[overrideId]?.styles?.textColor === '#aa1122', JSON.stringify(overrides[overrideId]?.styles ?? null));
  check('fontSize persisted', overrides[overrideId]?.styles?.fontSize === 19);
  check('orphan override removed', overrides[orphanId] === undefined);
  check('designVersion is 2', design?.designVersion === 2);
  check('designMeta kept', design?.designMeta?.lastRevision === 1);
  check('element id kept in the document', JSON.stringify(saved.content).includes(overrideId));
} catch (err) {
  check('run', false, String(err));
  console.log(logs.slice(-1500));
} finally {
  server.kill();
  await mem.stop();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
