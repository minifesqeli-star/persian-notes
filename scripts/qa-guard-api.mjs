#!/usr/bin/env node
/* Guard API check — boots the real production server against a SEPARATE
 * local MongoDB database, then proves that PATCH /notes/:id rejects a change
 * to a locked design value and accepts a change elsewhere.
 * Safe: it never uses the production database and drops its own DB at the end.
 * Run on the server: node scripts/qa-guard-api.mjs
 */
import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const PORT = 4213;
const DB = `sampa_guard_qa_${Date.now()}`;
const URI = `mongodb://127.0.0.1:27017/${DB}`;
const JWT = 'qa-guard-secret-0123456789abcdef0123456789';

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

const server = spawn(process.execPath, [path.join(root, 'server', 'dist', 'index.js')], {
  cwd: root,
  env: {
    ...process.env,
    NODE_ENV: 'production',
    PORT: String(PORT),
    MONGODB_URI: URI,
    JWT_SECRET: JWT,
    ALLOW_DB_FALLBACK: 'false',
    SEED_ON_START: 'false',
    EMAIL_VERIFICATION: 'false',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let logs = '';
server.stdout.on('data', (d) => { logs += d; });
server.stderr.on('data', (d) => { logs += d; });

const base = `http://127.0.0.1:${PORT}`;
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
};

try {
  await waitPort(PORT);
  const email = `qa-guard-${Date.now()}@example.com`;
  const reg = await fetch(`${base}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'QA Guard', email, password: 'Qa!Passw0rd-2026', acceptTerms: true }),
  });
  const regBody = await reg.json();
  check('register returns a token', reg.status === 201 && Boolean(regBody.token), `HTTP ${reg.status}`);
  const auth = { Authorization: `Bearer ${regBody.token}`, 'Content-Type': 'application/json' };

  const lockedDesign = {
    typography: { fontSize: 15, textColor: '#111111' },
    constraints: {
      version: 1,
      lockedProperties: {
        fontSize: { value: 15, scope: 'document', setBy: 'user', updatedAt: new Date().toISOString() },
      },
    },
  };
  const content = {
    type: 'doc',
    content: [{ type: 'paragraph', attrs: { elementId: 'el-guardnote01' }, content: [{ type: 'text', text: 'سلام' }] }],
    noteDesign: lockedDesign,
  };
  const created = await fetch(`${base}/api/notes`, {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({ title: 'QA guard note', content }),
  });
  const createdBody = await created.json();
  check('note is created', created.status === 201, `HTTP ${created.status}`);
  const noteId = createdBody.note?._id;
  const revision = createdBody.note?.revision ?? 0;

  const bad = await fetch(`${base}/api/notes/${noteId}`, {
    method: 'PATCH',
    headers: auth,
    body: JSON.stringify({
      baseRevision: revision,
      content: { ...content, noteDesign: { ...lockedDesign, typography: { fontSize: 20, textColor: '#111111' } } },
    }),
  });
  const badBody = await bad.json().catch(() => ({}));
  check('locked value change is rejected (403)', bad.status === 403 && badBody.code === 'DESIGN_LOCKED', `HTTP ${bad.status} ${badBody.code ?? ''}`);

  const good = await fetch(`${base}/api/notes/${noteId}`, {
    method: 'PATCH',
    headers: auth,
    body: JSON.stringify({
      baseRevision: revision,
      content: { ...content, noteDesign: { ...lockedDesign, typography: { fontSize: 15, textColor: '#222222' } } },
    }),
  });
  const goodBody = await good.json().catch(() => ({}));
  check('unlocked property change is accepted', good.status === 200, `HTTP ${good.status}`);

  const emptied = await fetch(`${base}/api/notes/${noteId}`, {
    method: 'PATCH',
    headers: auth,
    body: JSON.stringify({ baseRevision: (goodBody.note?.revision ?? revision), content: { type: 'doc', content: [] } }),
  });
  check('removing the locked design entirely is rejected', emptied.status === 403, `HTTP ${emptied.status}`);
} catch (error) {
  check('QA script completed without an exception', false, String(error));
} finally {
  server.kill('SIGTERM');
  await new Promise((r) => setTimeout(r, 800));
  try {
    const mongoose = (await import('mongoose')).default;
    await mongoose.connect(URI, { serverSelectionTimeoutMS: 5000 });
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
    console.log(`DROPPED ${DB}`);
  } catch (e) {
    console.error('cleanup failed', e);
  }
  const failed = results.filter((r) => !r.ok).length;
  console.log(`qa-guard-api: ${results.length - failed}/${results.length} checks passed`);
  if (failed) {
    console.error(logs.split('\n').slice(-20).join('\n'));
    process.exit(1);
  }
}
