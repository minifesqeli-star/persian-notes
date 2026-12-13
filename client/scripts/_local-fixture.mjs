/**
 * Local QA fixture for the collaboration crash + cursor work.
 *
 *   node client/scripts/_local-fixture.mjs [--base http://localhost:5173] [--hardbreak]
 *
 * Registers/logs in two local QA users, creates a group (user A = owner),
 * makes user B an admin by writing the membership row straight into the dev
 * Mongo (there is no public invite route), then creates a group note whose
 * first paragraph contains `text + hardBreak` — the shape that makes
 * y-prosemirror's ySyncPlugin crash.
 *
 * Prints a JSON blob with { groupId, noteId, tokenA, tokenB }.
 */
import mongoose from 'mongoose';
import { readFileSync } from 'node:fs';

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf(`--${n}`); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const BASE = arg('base', 'http://localhost:4000');
const WITH_BREAK = argv.includes('--hardbreak');
const RUN = arg('run', String(Date.now()).slice(-6));

/* the dev Mongo URI comes from the project .env (never hardcode a port) */
const envRaw = readFileSync(new URL('../../.env', import.meta.url), 'utf8');
const MONGO = envRaw.match(/^\s*MONGODB_URI\s*=\s*(.+)$/m)?.[1]?.trim() ?? 'mongodb://127.0.0.1:27017/persian-notes';

async function api(path, { method = 'GET', token, body } = {}) {
  const r = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await r.json().catch(() => null);
  if (!r.ok) throw new Error(`${method} ${path} → ${r.status} ${JSON.stringify(json)}`);
  return json;
}

async function user(tag) {
  const email = `qa-${tag}-${RUN}@local.test`;
  const body = { name: `QA ${tag}`, email, password: 'qapass12345' };
  const j = await api('/api/auth/register', { method: 'POST', body });
  return { token: j.token, id: j.user?.id ?? j.user?._id, email };
}

const TEAM = Number(arg('users', 2));
const A = await user('a');
const B = await user('b');
const EXTRA = TEAM > 2 ? await Promise.all(Array.from({ length: TEAM - 2 }, (_, i) => user(String.fromCharCode(99 + i)))) : [];

const grp = await api('/api/groups', { method: 'POST', token: A.token, body: { name: `QA local ${RUN}` } });
const groupId = grp.group?.id ?? grp.group?._id;

/* membership row written directly (same approach as scripts/qa-collab-ws.mjs) */
const conn = await mongoose.connect(MONGO);
for (const u of [B, ...EXTRA]) {
  await conn.connection.collection('groupmemberships').updateOne(
    { groupId: new conn.Types.ObjectId(groupId), userId: new conn.Types.ObjectId(u.id) },
    { $set: { role: 'admin', status: 'active', grantedBy: new conn.Types.ObjectId(A.id), joinedAt: new Date() } },
    { upsert: true },
  );
}
await mongoose.disconnect();

/* note content: one paragraph with `text + hardBreak + text` (the crash
   trigger) and a second plain paragraph */
const content = WITH_BREAK
  ? {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [
          { type: 'text', text: 'خط اول' },
          { type: 'hardBreak' },
          { type: 'text', text: 'خط دوم' },
        ] },
        { type: 'paragraph', content: [{ type: 'text', text: 'پاراگراف دوم' }] },
      ],
      floatingElements: [],
    }
  : {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'خط ساده بدون شکست' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'پاراگراف دوم' }] },
      ],
      floatingElements: [],
    };

const noteRes = await api(`/api/groups/${groupId}/notes`, {
  method: 'POST', token: A.token,
  body: { title: `QA note ${RUN}${WITH_BREAK ? ' (hardBreak)' : ''}`, content },
});
const noteId = noteRes.note?._id ?? noteRes.note?.id;

console.log(JSON.stringify({
  base: BASE, groupId, noteId, mongo: MONGO,
  tokenA: A.token, tokenB: B.token,
  tokens: [A, B, ...EXTRA].map((u) => u.token),
  userIds: [A, B, ...EXTRA].map((u) => u.id),
}, null, 2));
