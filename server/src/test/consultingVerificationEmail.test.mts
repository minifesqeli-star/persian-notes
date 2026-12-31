import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { authenticationCodeMessage, consultingCodeMessage } from '../services/consultingVerificationEmail.js';
import { verificationMessage, passwordResetMessage } from '../services/verificationEmail.js';

const TTL = 15 * 60 * 1000;
const CODE = '012345';
for (const variant of ['verify', 'reset'] as const) {
  test(`Consulting ${variant}: own brand and independently selectable LTR code`, () => {
    const mail = authenticationCodeMessage(true, variant, 'test', CODE, TTL, 'https://sampanote.ir');
    assert.equal(mail.senderName, 'سمپا مشاوره');
    assert.match(mail.subject, /سمپا مشاوره/);
    assert.ok(!mail.subject.includes(CODE));
    assert.match(mail.html, /<html lang="fa" dir="rtl">/);
    assert.match(mail.html, /<span dir="ltr"[^>]*>012345<\/span>/);
    assert.match(mail.text, /\n012345\n/);
    assert.match(mail.html, /۱۵ دقیقه/);
    assert.match(mail.html, /https:\/\/sampastudy\.ir\/brand\/email\/v1\/wordmark\.png/);
    assert.match(mail.html, /https:\/\/sampastudy\.ir\/brand\/email\/v1\/mascot\.jpg/);
    assert.match(mail.html, /alt="سمپا مشاوره"/);
    assert.match(mail.html, /https:\/\/sampastudy\.ir\/about\.html#direct-support/);
    assert.match(mail.html, /https:\/\/sampastudy\.ir\/privacy\.html/);
    assert.doesNotMatch(mail.html, /sampanote|سمپا نوت|<script|@font-face|<iframe|\?utm_/i);
    for (const asset of ['wordmark.png', 'mascot.jpg']) {
      const file = new URL(`../../../سمپا مشاوره/public/brand/email/v1/${asset}`, import.meta.url);
      assert.ok(readFileSync(file).length > 1000);
    }
  });
  test(`Note ${variant} remains byte-for-byte identical`, () => {
    const url = 'https://sampanote.ir';
    const old = variant === 'verify' ? verificationMessage('test', CODE, url) : passwordResetMessage('test', CODE, url);
    assert.deepEqual(authenticationCodeMessage(false, variant, 'test', CODE, TTL, url), old);
  });
}
test('Consulting expiry uses route TTL and invalid code is rejected', () => {
  assert.match(consultingCodeMessage('verify', CODE, 10 * 60_000).html, /۱۰ دقیقه/);
  assert.throws(() => consultingCodeMessage('verify', '<x>', TTL));
});
