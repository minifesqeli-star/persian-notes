/* ════════════════════════════════════════════════════════════════════════
   USER AI KEY VAULT.

   User API keys are secrets and must never be stored in plaintext. They are
   encrypted with AES-256-GCM using a key derived from a server-only secret
   (AI_KEY_SECRET, falling back to the already-mandatory JWT_SECRET). The DB
   only sees `v1:<iv>:<tag>:<ciphertext>`; the plaintext key is never returned
   by an endpoint, never logged, and never placed in a URL.

   GCM authenticates the ciphertext, so tampering/wrong-key decryption fails
   closed (returns null) instead of producing garbage that is sent upstream.
   ════════════════════════════════════════════════════════════════════════ */
import { createCipheriv, createDecipheriv, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { env } from '../../config/env.js';
const SALT = 'persian-notes-user-ai-key-v1';
const MASTER = scryptSync(env.ai.keySecret, SALT, 32);
export function encryptSecret(plain) {
    if (!plain)
        return '';
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', MASTER, iv);
    const ct = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return ['v1', iv.toString('base64url'), tag.toString('base64url'), ct.toString('base64url')].join(':');
}
export function decryptSecret(stored) {
    if (!stored)
        return null;
    const parts = stored.split(':');
    if (parts.length !== 4 || parts[0] !== 'v1')
        return null;
    try {
        const iv = Buffer.from(parts[1], 'base64url');
        const tag = Buffer.from(parts[2], 'base64url');
        const ct = Buffer.from(parts[3], 'base64url');
        if (iv.length !== 12 || tag.length !== 16)
            return null;
        const decipher = createDecipheriv('aes-256-gcm', MASTER, iv);
        decipher.setAuthTag(tag);
        const plain = Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
        return plain || null;
    }
    catch {
        return null;
    }
}
/** last four characters only — the UI never receives the full key again */
export function keyHint(plain) {
    const clean = plain.trim();
    return clean.length >= 4 ? clean.slice(-4) : '';
}
/** constant-time comparison for tests / future rotation checks */
export function sameSecret(a, b) {
    const ab = Buffer.from(a);
    const bb = Buffer.from(b);
    return ab.length === bb.length && timingSafeEqual(ab, bb);
}
