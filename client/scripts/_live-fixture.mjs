/**
 * LIVE QA fixture — persian.aghasalar.ir (the production VPS).
 *
 *   node client/scripts/_live-fixture.mjs            # 4 QA users + group + note
 *   TEAM=2 node client/scripts/_live-fixture.mjs     # smaller team
 *
 * Registers QA users on the live site, creates a group (user A = owner),
 * mints one invite LINK (the group's own invite API — the shipped feature,
 * never a DB write) and has the other users join through it, then creates a
 * group note. Prints { base, noteId, tokens[], userIds[] } for the collab
 * probe. Everything here is the PUBLIC API of the deployed app.
 */
const BASE = process.env.BASE ?? 'https://persian.aghasalar.ir';
const TEAM = Number(process.env.TEAM ?? 4);
const RUN = process.env.RUN ?? String(Date.now()).slice(-6);
const PASS = 'QaCursor!2026';

async function api(path, { method = 'GET', token, body } = {}) {
  const r = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await r.json().catch(() => null);
  if (!r.ok) throw new Error(`${method} ${path} -> ${r.status} ${JSON.stringify(json)?.slice(0, 300)}`);
  return json;
}

const users = [];
for (let i = 0; i < TEAM; i++) {
  const tag = String.fromCharCode(97 + i); // a, b, c, d
  const j = await api('/api/auth/register', {
    method: 'POST',
    body: {
      name: `QA Cursor ${tag.toUpperCase()}`,
      email: `qa-cursor-${tag}-${RUN}@example.test`,
      password: PASS,
      username: `qacur${tag}${RUN}`,
    },
  });
  users.push({ tag, token: j.token, id: j.user?.id ?? j.user?._id });
  console.log(`registered ${tag}: ${users[i].id}`);
}

const A = users[0];
const grp = await api('/api/groups', { method: 'POST', token: A.token, body: { name: `QA cursor ${RUN}` } });
const groupId = grp.group?.id ?? grp.group?._id;
console.log(`group: ${groupId}`);

const inv = await api(`/api/groups/${groupId}/invites`, { method: 'POST', token: A.token, body: { maxUses: TEAM - 1 } });
const inviteToken = inv.invite?.token;
if (!inviteToken) throw new Error(`no invite token: ${JSON.stringify(inv).slice(0, 200)}`);
console.log(`invite token: ${inviteToken.slice(0, 8)}…`);

for (const u of users.slice(1)) {
  await api(`/api/groups/join/${inviteToken}`, { method: 'POST', token: u.token });
  console.log(`joined: ${u.tag}`);
}

/* Invite-link joiners land in role 'member', and the SHIPPED permission model
   grants 'group.editAnyNote' to owner/admin only (services/groups/permissions
   + collab/auth.ts) — a plain member is VIEW-ONLY on someone else's group
   note. A 4-editor cursor test therefore promotes them to admin through the
   PUBLIC role API (the same call the group settings panel makes); nothing
   here writes the DB directly. */
for (const u of users.slice(1)) {
  await api(`/api/groups/${groupId}/members/${u.id}`, { method: 'PATCH', token: A.token, body: { role: 'admin' } });
  console.log(`promoted to admin: ${u.tag}`);
}

const noteRes = await api(`/api/groups/${groupId}/notes`, {
  method: 'POST',
  token: A.token,
  body: {
    title: `QA live cursors ${RUN}`,
    content: {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: `جزوه آزمایشی مکان‌نما ${RUN}` }] }],
      floatingElements: [],
    },
  },
});
const noteId = noteRes.note?._id ?? noteRes.note?.id;
console.log(`note: ${noteId}`);

console.log(JSON.stringify({ base: BASE, noteId, groupId, tokens: users.map((u) => u.token), userIds: users.map((u) => u.id) }, null, 2));
