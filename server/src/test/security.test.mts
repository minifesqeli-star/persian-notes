import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { Secret, TOTP } from 'otpauth';

const email = 'security-qa@example.org';
const secret = new Secret({ size: 20 });
const password = randomBytes(22).toString('hex') + 'Z1a';
const testRedis = process.env.TEST_LOCAL_REDIS === '1';
Object.assign(process.env, {
  NODE_ENV: 'test', EMAIL_VERIFICATION: 'true', MAIL_DEBUG: 'true', RESEND_API_KEY: '', BREVO_API_KEY: '',
  ADMIN_EMAILS: email, ADMIN_TOTP_REQUIRED: 'true',
  ADMIN_TOTP_SECRETS: JSON.stringify({ [email]: secret.base32 }),
  AUTH_REDIS_URL: testRedis ? 'redis://127.0.0.1:6398/14' : '', JWT_SECRET: randomBytes(48).toString('hex'),
});
const { createApp } = await import('../app.js');
const { PendingEmail } = await import('../models/PendingEmail.js');
const { PasswordReset } = await import('../models/PasswordReset.js');
const { allowed, clearLimit, closeLimits } = await import('../services/authLimits.js');
const { cleanNoteHtml, cleanWordHtml } = await import('../services/noteMarkup.js');
const api = request(createApp({ serveClient: false }));
const post = (path: string, data: object) => api.post('/api/auth/' + path).send(data);
let db: MongoMemoryServer;
let mailbox = '';
const originalWarn = console.warn;
before(async () => {
  db = await MongoMemoryServer.create();
  await mongoose.connect(db.getUri());
  await Promise.all(Object.values(mongoose.models).map(model => model.init()));
  console.warn = (line: string, ...args: unknown[]) => {
    if (line.startsWith('[mail:debug]')) mailbox = line.match(/subject: [^\n]*?(\d{6})/u)?.[1] ?? '';
    else originalWarn(line, ...args);
  };
});
after(async () => {
  console.warn = originalWarn;
  closeLimits();
  await mongoose.disconnect();
  await db?.stop();
});

test('one shared budget per identity, independent keys and reset', async () => {
  const values = await Promise.all(Array.from({ length: 10 }, () => allowed('adminCode', 'qa')));
  assert.equal(values.filter(Boolean).length, 6);
  assert.equal(await allowed('adminCode', 'other'), true);
  await clearLimit('adminCode', 'qa');
  assert.equal(await allowed('adminCode', 'qa'), true);
});

test('typed request boundaries and public response headers', async () => {
  await post('login', { email: 123, password }).expect(400);
  await api.get('/api/notes').expect('Cache-Control', /no-store/).expect(401);
  await api.get('/api/health').expect('Content-Security-Policy', /frame-ancestors/).expect(200);
});

test('note markup keeps Persian, layout, images, tables and Word equations', () => {
  const rich = cleanNoteHtml('<div data-type="question" dir="rtl"><strong>متن فارسی</strong><table><tr><td>۳</td></tr></table><img src="data:image/png;base64,AAAA" /><form><input /></form></div>');
  assert.ok(rich.includes('data-type="question"') && rich.includes('متن فارسی') && rich.includes('<td>۳</td>'));
  assert.ok(rich.includes('data:image/png') && !rich.includes('<input') && !rich.includes('<form'));
  const word = cleanWordHtml('<m:oMath><m:r><m:t>x</m:t></m:r></m:oMath><v:group><v:rect filled="f"/></v:group>');
  assert.ok(word.includes('<m:oMath>') && word.includes('<v:rect'));
});

test('email state transitions, administrator grant, replay protection and session invalidation', async () => {
  const identity = { name: 'Test Admin', email, password, acceptTerms: true };
  await post('register', identity).expect(400);
  const issued = await Promise.all([post('email/start', { email }), post('email/start', { email })]);
  assert.deepEqual(issued.map(r => r.status).sort(), [200, 429]);
  assert.equal(mailbox.length, 6);
  assert.deepEqual(issued.find(r => r.status === 200)!.body, { ok: true });
  const challenge = { email, code: mailbox };
  await PendingEmail.updateOne({ email }, { attempts: 6 });
  await post('email/confirm', challenge).expect(429);
  await PendingEmail.updateOne({ email }, { attempts: 0 });
  const verified = await Promise.all([post('email/confirm', challenge), post('email/confirm', challenge)]);
  assert.deepEqual(verified.map(r => r.status).sort(), [200, 400]);
  const emailProof = verified.find(r => r.status === 200)!.body.emailProof;
  await post('register', { ...identity, email: 'another@example.org', emailProof }).expect(400);
  const signup = await post('register', { ...identity, emailProof }).expect(201);
  const authorization = 'Bearer ' + signup.body.token;
  const panel = () => api.get('/api/admin/overview').set('Authorization', authorization);
  await panel().expect(403);
  const code = new TOTP({ secret }).generate();
  const confirm = () => post('admin-session', { code }).set('Authorization', authorization);
  const grant = await confirm().expect(200);
  const cookie = grant.headers['set-cookie'][0].split(';')[0];
  await confirm().expect(400);
  await panel().set('Cookie', cookie).expect(200);
  // A Consulting-only preference must never change the Notes administrator gate.
  await mongoose.connection.collection('users').updateOne({ email }, { $set: { consultPasswordOnlyFor: email } });
  const second = await post('login', { email, password }).expect(200);
  const status = await api.get('/api/auth/admin-session')
    .set('Authorization', 'Bearer ' + second.body.token).expect(200);
  assert.equal(status.body.verified, false);
  await api.get('/api/admin/billing/plans').set('Cookie', cookie)
    .set('Authorization', 'Bearer ' + second.body.token).expect(403);
  await post('password/forgot', { email }).expect(200);
  const reset = { email, code: mailbox, password: password + '2' };
  await PasswordReset.updateOne({ email }, { attempts: 6 });
  await post('password/reset', reset).expect(429);
  await PasswordReset.updateOne({ email }, { attempts: 0 });
  const resets = await Promise.all([post('password/reset', reset), post('password/reset', reset)]);
  assert.deepEqual(resets.map(r => r.status).sort(), [200, 400]);
  await panel().set('Cookie', cookie).expect(401);
  await post('password/forgot', { email }).expect(200);
  await PasswordReset.updateOne({ email }, { expiresAt: new Date(Date.now() - 5000) });
  await post('password/reset', { ...reset, code: mailbox }).expect(400);
});
