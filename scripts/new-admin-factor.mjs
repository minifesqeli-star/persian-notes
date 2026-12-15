// Run interactively on the operator's trusted machine. Never print secrets to CI.
import { randomBytes } from 'node:crypto';
import { Secret } from 'otpauth';

if (!process.stdout.isTTY || !process.stdin.isTTY) {
  console.error('Use a private interactive terminal.');
  process.exitCode = 1;
} else {
  const secret = new Secret({ buffer: Uint8Array.from(randomBytes(20)).buffer });
  console.log('Sampa Note | TOTP | SHA1 | 6 digits | 30 seconds');
  console.log('Use this key in your authenticator and the server secret store only.');
  console.log(secret.base32);
}
