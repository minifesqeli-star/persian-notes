#!/usr/bin/env node
/* Browser QA shell — starts the REAL production build on a separate port and
 * a separate MongoDB database, creates one QA user and one note, prints the
 * data a browser needs, then stays alive until SIGTERM (then drops the DB).
 * It never touches the production database.
 */
import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const PORT = 4214;
const DB = `sampa_browser_qa_${Date.now()}`;
const URI = `mongodb://127.0.0.1:27017/${DB}`;
const JWT = 'qa-browser-secret-0123456789abcdef0123456789';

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
server.stdout.on('data', (d) => process.stderr.write(d));
server.stderr.on('data', (d) => process.stderr.write(d));

const base = `http://127.0.0.1:${PORT}`;

async function main() {
  await waitPort(PORT);
  const email = `qa-browser-${Date.now()}@example.com`;
  const reg = await fetch(`${base}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'QA Browser', email, password: 'Qa!Passw0rd-2026', acceptTerms: true }),
  });
  const regBody = await reg.json();
  if (!regBody.token) throw new Error(`register failed: ${reg.status} ${JSON.stringify(regBody)}`);
  const auth = { Authorization: `Bearer ${regBody.token}`, 'Content-Type': 'application/json' };

  const content = {
    type: 'doc',
    content: [
      {
        type: 'heading',
        attrs: { level: 1, elementId: 'el-heading00001' },
        content: [{ type: 'text', text: 'تیتر تست استایل' }],
      },
      {
        type: 'paragraph',
        attrs: { elementId: 'el-paragraph0001' },
        content: [{ type: 'text', text: 'متن تست برای بررسی استایل همین بلوک.' }],
      },
    ],
    noteDesign: {
      typography: { fontSize: 16, textColor: '#1f2937', headingColor: '#1e3a5f' },
      overrides: {
        'el-heading00001': {
          component: 'h1',
          styles: { textColor: '#b91c1c' },
          source: 'manual',
          createdAt: new Date().toISOString(),
        },
      },
      constraints: {
        version: 1,
        lockedProperties: {
          fontSize: { value: 16, scope: 'document', setBy: 'user', updatedAt: new Date().toISOString() },
        },
      },
    },
  };
  const created = await fetch(`${base}/api/notes`, {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({ title: 'QA browser note', content }),
  });
  const createdBody = await created.json();
  if (!createdBody.note?._id) throw new Error(`note create failed: ${created.status} ${JSON.stringify(createdBody)}`);
  console.log(`QA_DATA=${JSON.stringify({ base, token: regBody.token, noteId: createdBody.note._id })}`);
}

main().catch((error) => {
  console.error('QA_SHELL_FAILED', error);
  process.exitCode = 1;
});

async function cleanup() {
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
  process.exit(0);
}
process.on('SIGTERM', cleanup);
process.on('SIGINT', cleanup);
