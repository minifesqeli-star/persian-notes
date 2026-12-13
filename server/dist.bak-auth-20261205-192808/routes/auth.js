import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { randomInt, randomUUID, createHash, timingSafeEqual } from 'node:crypto';
import { User } from '../models/User.js';
import { sendMail, mailConfigured } from '../services/mailer.js';
import { verificationMessage as buildVerificationEmail } from '../services/verificationEmail.js';
import { PendingEmail } from '../models/PendingEmail.js';
import { Settings } from '../models/Settings.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, ApiError } from '../middleware/error.js';
import { env } from '../config/env.js';
const router = Router();
const USERNAME_RE = /^[a-z0-9_-]{3,24}$/;
/** Email identity normalization — the SAME transform on every path that
 *  writes or looks up an email (register / login / duplicate check).
 *  Root cause of «با این اطلاعات نمی‌توانم لاگین کنم»: Mongo's unique index
 *  is byte-exact, so `Ali@Gmail.com` and `ali@gmail.com` (or a trailing
 *  space pasted from the mobile keyboard) were stored as two different
 *  identities — the later login arrived lowercased by the browser/IME and
 *  never matched the stored row. Trimming + lowercasing HERE (and in the
 *  login lookup below) makes one email = one account everywhere. */
function normalizeEmail(email) {
    return email.trim().toLowerCase();
}
const registerSchema = z.object({
    name: z.string().min(2, 'نام باید حداقل ۲ حرف باشد').max(80),
    email: z.string().email('ایمیل معتبر نیست').max(200),
    /* length (not artificial complexity) is what makes passwords strong;
       12 ≈ far beyond brute-force reach with bcrypt cost 12 */
    password: z.string().min(8, 'رمز عبور باید حداقل ۸ کاراکتر باشد').max(128),
    /* آیدی — optional public handle at signup; validated + reserved later */
    username: z.string().regex(USERNAME_RE, 'آیدی باید ۳ تا ۲۴ کاراکتر لاتین، رقم، خط تیره یا زیرخط باشد').optional(),
    /* proof that this address received the mailed code (see /email/confirm).
       Required only where verification is switched on. */
    emailProof: z.string().max(4096).optional(),
});
const BCRYPT_COST = 12;
/* ── login rate limiting (brute-force / credential stuffing) ──────────────
   In-process fixed-window limiter keyed by IP+email: no new dependency, and
   each bucket is cheap (a Map entry with a timestamp). Deliberately generic
   on failure — the 429 message says nothing about accounts. */
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 10;
const loginAttempts = new Map();
function loginLimiter(key) {
    const now = Date.now();
    const entry = loginAttempts.get(key);
    if (!entry || entry.resetAt <= now) {
        loginAttempts.set(key, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
        return true;
    }
    entry.count += 1;
    return entry.count <= LOGIN_MAX_ATTEMPTS;
}
/* housekeeping so the Map cannot grow unbounded */
setInterval(() => {
    const now = Date.now();
    for (const [k, v] of loginAttempts)
        if (v.resetAt <= now)
            loginAttempts.delete(k);
}, 60 * 1000).unref();
function signToken(user) {
    /* `jti` (unique token id) + `ver` (tokenVersion): the middleware rejects
       tokens whose ver no longer matches the user record, so logout and
       password change invalidate the session on the SERVER, not just client. */
    return jwt.sign({ sub: String(user._id), email: user.email, ver: user.tokenVersion, jti: randomUUID() }, env.jwtSecret, { expiresIn: env.jwtExpiresIn, algorithm: 'HS256' });
}
/** effective role: the DB flag, OR an ADMIN_EMAILS bootstrap entry (so the
 *  listed operator sees the panel before their first admin API call promotes
 *  the record — requireAdmin persists it there). */
function effectiveRole(user) {
    if (user.role === 'admin')
        return 'admin';
    return env.adminEmails.includes(user.email.toLowerCase()) ? 'admin' : 'user';
}
function publicUser(user) {
    /* NEVER include passwordHash (or any credential material) in a response */
    return {
        id: user._id,
        name: user.name,
        email: user.email,
        avatar: user.avatar ?? null,
        username: user.username ?? null,
        /* false → the client shows the «ایمیل را تأیید کنید» notice */
        emailVerified: user.emailVerified !== false,
        /* the client hides the admin nav/show route guard with this — the server
           is still the only authority on every /api/admin call */
        role: effectiveRole(user),
        createdAt: user.createdAt,
        lastLoginAt: user.lastLoginAt ?? null,
    };
}
router.post('/register', asyncHandler(async (req, res) => {
    const data = registerSchema.parse(req.body);
    /* normalize BEFORE every lookup/write — see normalizeEmail above */
    data.email = normalizeEmail(data.email);
    /* the code was confirmed BEFORE this call; without that proof nothing is
       created, which is what actually keeps fake addresses out */
    if (featureEnabled())
        assertEmailProof(data.emailProof, data.email);
    if (data.username) {
        const taken = await User.findOne({ username: data.username });
        if (taken)
            throw new ApiError(409, 'این آیدی قبلاً گرفته شده است.');
    }
    const exists = await User.findOne({ email: data.email });
    if (exists)
        throw new ApiError(409, 'با این ایمیل قبلاً حساب ساخته شده است.');
    try {
        const user = await User.create({
            name: data.name,
            email: data.email,
            passwordHash: await bcrypt.hash(data.password, BCRYPT_COST),
            tokenVersion: 0,
            lastLoginAt: new Date(),
            /* when verification is enabled the account starts unverified and a
               code goes out immediately; with the feature off the field stays
               true, so nothing in the app nags about a check that cannot run */
            /* verified either way: with the feature on the code was just confirmed
               (the proof above is mandatory), with it off there is nothing to
               confirm — an account must never start out nagging the user */
            emailVerified: true,
            ...(data.username ? { username: data.username } : {}),
        });
        await Settings.create({ userId: user._id });
        res.status(201).json({ token: signToken(user), user: publicUser(user) });
    }
    catch (err) {
        /* the unique index is the real duplicate guard — the pre-check above
           can race; map the index error to the same friendly 409 */
        if (err?.code === 11000) {
            throw new ApiError(409, 'این ایمیل یا آیدی قبلاً استفاده شده است.');
        }
        throw err;
    }
}));
router.post('/login', asyncHandler(async (req, res) => {
    const data = z
        .object({
        email: z.string().email('ایمیل معتبر نیست').max(200),
        password: z.string().min(1, 'رمز عبور را وارد کنید').max(128),
    })
        .parse(req.body);
    const limiterKey = `${req.ip ?? 'unknown'}|${data.email.toLowerCase()}`;
    if (!loginLimiter(limiterKey)) {
        throw new ApiError(429, 'تلاش‌های ناموفق زیاد بوده است. لطفاً کمی بعد دوباره تلاش کنید.');
    }
    /* the SAME normalization the register path applied — a credentials
       match must never depend on letter case or stray whitespace */
    data.email = normalizeEmail(data.email);
    const user = await User.findOne({ email: data.email });
    /* ONE generic failure for «no such user» AND «wrong password» — the
       error is identical so the endpoint cannot be used to enumerate emails.
       A dummy compare keeps the timing similar for unknown emails. */
    const ok = user
        ? await bcrypt.compare(data.password, user.passwordHash)
        : await bcrypt.compare(data.password, '$2a$12$C6UzMDM.H6dfI/f/IKcEeO7VTgxjrpU8k95Lxvtqk1PGCvXnLBDF6');
    if (!user || !ok) {
        throw new ApiError(401, 'ایمیل یا رمز عبور اشتباه است.');
    }
    /* a blocked account cannot start a new session (requireAuth gates the
       already-issued tokens) */
    if (user.blocked) {
        throw new ApiError(403, 'حساب شما توسط مدیر مسدود شده است.');
    }
    /* a SUCCESSFUL login clears the bucket — only failed attempts count
       toward the brute-force cap, or heavy legit use gets locked out */
    loginAttempts.delete(limiterKey);
    user.lastLoginAt = new Date();
    await user.save();
    res.json({ token: signToken(user), user: publicUser(user) });
}));
router.get('/me', requireAuth, asyncHandler(async (req, res) => {
    const user = await User.findById(req.user.id).select('name email avatar username role createdAt lastLoginAt emailVerified');
    if (!user)
        throw new ApiError(401, 'برای ادامه باید وارد حساب خود شوید.');
    res.json({ user: publicUser(user) });
}));
router.put('/me', requireAuth, asyncHandler(async (req, res) => {
    const data = z
        .object({
        name: z.string().min(2).max(80).optional(),
        currentPassword: z.string().max(128).optional(),
        password: z.string().min(8, 'رمز عبور باید حداقل ۸ کاراکتر باشد').max(128).optional(),
        /* small self-contained avatar: a data-URL the client renders directly.
           Server-enforced type + size (a 150 KB cap keeps documents and the
           User record small — avatars are never raw uploads). */
        avatar: z
            .string()
            .regex(/^data:image\/(png|jpeg|webp);base64,/, 'قالب تصویر پشتیبانی نمی‌شود')
            .refine((v) => Buffer.byteLength(v, 'utf8') <= 150 * 1024, 'حجم تصویر باید کمتر از ۱۵۰ کیلوبایت باشد')
            .nullable()
            .optional(),
        /* آیدی کاربر — set once here, changeable later while staying unique */
        username: z.string().regex(USERNAME_RE, 'آیدی باید ۳ تا ۲۴ کاراکتر لاتین، رقم، خط تیره یا زیرخط باشد').nullable().optional(),
    })
        .refine((d) => !(d.password && !d.currentPassword), {
        message: 'برای تغییر رمز، رمز فعلی را وارد کنید',
        path: ['currentPassword'],
    })
        .parse(req.body);
    const user = await User.findById(req.user.id);
    if (!user)
        throw new ApiError(401, 'برای ادامه باید وارد حساب خود شوید.');
    if (data.name)
        user.name = data.name;
    if (data.avatar !== undefined)
        user.avatar = data.avatar;
    if (data.username !== undefined) {
        if (data.username === null) {
            user.username = null;
        }
        else {
            const taken = await User.findOne({ username: data.username, _id: { $ne: user._id } });
            if (taken)
                throw new ApiError(409, 'این آیدی قبلاً گرفته شده است.');
            user.username = data.username;
        }
    }
    let passwordChanged = false;
    if (data.password) {
        /* changing the password requires proving the current one */
        const okCurrent = await bcrypt.compare(data.currentPassword, user.passwordHash);
        if (!okCurrent)
            throw new ApiError(403, 'رمز فعلی اشتباه است.');
        user.passwordHash = await bcrypt.hash(data.password, BCRYPT_COST);
        /* every OTHER session dies — the attacker (or an old stolen token)
           cannot keep the access the password change was meant to revoke.
           THIS session receives a fresh token below, so the user stays in. */
        user.tokenVersion += 1;
        passwordChanged = true;
    }
    await user.save();
    /* the current session survives a password change with a fresh token;
       every older token (other devices) is dead via the version bump */
    res.json({ user: publicUser(user), ...(passwordChanged ? { token: signToken(user) } : {}) });
}));
/* ── logout: server-side session invalidation ────────────────────────────
   Bearer JWTs are stateless, so «logout» without a bump only clears the
   client copy while the token itself stays valid for 7 days. Bumping
   tokenVersion makes every previously issued token dead immediately. */
router.post('/logout', requireAuth, asyncHandler(async (req, res) => {
    await User.updateOne({ _id: req.user.id }, { $inc: { tokenVersion: 1 } });
    res.json({ ok: true });
}));
/* ── email verification: capability ───────────────────────────────────
   On only when the operator asked for it AND a way to deliver exists
   (a provider key, or MAIL_DEBUG). Anywhere else the wizard must not show a
   code screen that nothing can fill. */
function featureEnabled() {
    return env.mail.verificationEnabled && (mailConfigured() || env.mail.debug);
}
/* ── email verification: proof of a confirmed address ─────────────────
   /email/confirm returns a short-lived JWT (never stored) that /register
   demands, so the account can only be created for an address whose code was
   actually entered — and for that exact address (the email claim is
   compared again on register). */
const PROOF_TTL = '30m';
function assertEmailProof(proof, email) {
    if (!proof)
        throw new ApiError(400, 'ابتدا ایمیل را تأیید کنید.');
    let claims;
    try {
        claims = jwt.verify(proof, env.jwtSecret);
    }
    catch {
        throw new ApiError(400, 'تأیید ایمیل منقضی شده است؛ دوباره کد بگیرید.');
    }
    if (claims.purpose !== 'email-proof' || normalizeEmail(String(claims.email ?? '')) !== email) {
        throw new ApiError(400, 'تأیید ایمیل با این نشانی هم‌خوان نیست؛ دوباره کد بگیرید.');
    }
}
/* ── email verification ───────────────────────────────────────────────
   A 6-digit code, not a link: signup is a wizard inside the app, so the user
   is already on the form — a code keeps them there, needs no deep link and
   therefore leaves no token in a URL, a referrer or a proxy log.

   Stored state is the SHA-256 of the code (peppered with JWT_SECRET), its
   expiry and an attempt counter. The plain code exists only in the outbound
   mail and never appears in a response.

   With EMAIL_VERIFICATION off the endpoints answer 503 and registration
   marks accounts verified, so nothing half-works. */
const VERIFY_TTL_MS = 15 * 60 * 1000;
const VERIFY_RESEND_MS = 60 * 1000;
const VERIFY_MAX_ATTEMPTS = 6;
function verifyCodeHash(userId, code) {
    return createHash('sha256').update(`${userId}:${code}:${env.jwtSecret}`).digest('hex');
}
function verificationMessage(name, code) {
    return buildVerificationEmail(name, code, env.mail.publicUrl);
}
/** Mint a code, persist its hash, then mail it. `sentAt` is only written on a
 *  successful send, so a provider outage does not lock the user out of the
 *  resend button for a minute. */
async function issueVerificationCode(user) {
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    user.emailVerifyCodeHash = verifyCodeHash(String(user._id), code);
    user.emailVerifyExpiresAt = new Date(Date.now() + VERIFY_TTL_MS);
    user.emailVerifyAttempts = 0;
    await user.save();
    const result = await sendMail({ to: user.email, ...verificationMessage(user.name, code) });
    if (result.ok) {
        user.emailVerifySentAt = new Date();
        await user.save();
    }
    return result;
}
/* ── pre-signup verification (the wizard calls these) ──────────────────
   Order: مشخصات → ایمیل → کد → رمز. The code goes out before the account
   exists, so the address is proven first; /email/confirm then hands the
   wizard a proof that /register demands. */
const PENDING_TTL_MS = 15 * 60 * 1000;
const PENDING_RESEND_MS = 60 * 1000;
const PENDING_MAX_ATTEMPTS = 6;
/* a code screen is cheap to spam; cap how many addresses one caller can ask
   for per window (fixed window keyed by IP, same pattern as login) */
const startAttempts = new Map();
function allowStart(key) {
    const now = Date.now();
    const entry = startAttempts.get(key);
    if (!entry || entry.resetAt <= now) {
        startAttempts.set(key, { count: 1, resetAt: now + 15 * 60 * 1000 });
        return true;
    }
    entry.count += 1;
    return entry.count <= 12;
}
router.get('/features', (_req, res) => {
    res.json({ emailVerification: featureEnabled() });
});
/* the wizard uses these two; both take the address, not a session */
const emailField = z.string().trim().email('ایمیل واردشده معتبر نیست.').max(200);
router.post('/email/start', asyncHandler(async (req, res) => {
    if (!featureEnabled())
        throw new ApiError(503, 'تأیید ایمیل هنوز فعال نشده است.');
    const email = normalizeEmail(emailField.parse(req.body?.email));
    if (!allowStart(`${req.ip ?? 'unknown'}`)) {
        throw new ApiError(429, 'درخواست‌های زیاد؛ کمی بعد دوباره تلاش کنید.');
    }
    /* early, honest answer instead of a 409 at the very last step */
    const taken = await User.findOne({ email }).select('_id');
    if (taken)
        throw new ApiError(409, 'با این ایمیل قبلاً حساب ساخته شده است.');
    const pending = await PendingEmail.findOne({ email });
    const wait = (pending?.sentAt?.getTime() ?? 0) + PENDING_RESEND_MS - Date.now();
    if (wait > 0)
        throw new ApiError(429, `برای ارسال دوباره ${Math.ceil(wait / 1000)} ثانیه صبر کنید.`);
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await PendingEmail.findOneAndUpdate({ email }, {
        $set: {
            codeHash: verifyCodeHash(email, code),
            expiresAt: new Date(Date.now() + PENDING_TTL_MS),
            sentAt: null,
            verifiedAt: null,
            attempts: 0,
        },
    }, { upsert: true });
    const sent = await sendMail({ to: email, ...verificationMessage('', code) });
    if (!sent.ok) {
        throw new ApiError(503, 'ارسال ایمیل در حال حاضر ممکن نیست. کمی بعد دوباره تلاش کنید.');
    }
    /* sentAt only on success — a provider outage must not throttle the retry */
    await PendingEmail.updateOne({ email }, { $set: { sentAt: new Date() } });
    res.json({ ok: true });
}));
router.post('/email/confirm', asyncHandler(async (req, res) => {
    if (!featureEnabled())
        throw new ApiError(503, 'تأیید ایمیل هنوز فعال نشده است.');
    const body = z
        .object({ email: emailField, code: z.string().trim().regex(/^\d{6}$/, 'کد تأیید ۶ رقم است.') })
        .parse(req.body);
    const email = normalizeEmail(body.email);
    const pending = await PendingEmail.findOne({ email });
    if (!pending?.codeHash || !pending.expiresAt) {
        throw new ApiError(400, 'کدی برای این ایمیل صادر نشده است؛ دوباره درخواست دهید.');
    }
    if (pending.expiresAt.getTime() <= Date.now()) {
        await PendingEmail.deleteOne({ _id: pending._id });
        throw new ApiError(400, 'کد منقضی شده است؛ کد جدید بگیرید.');
    }
    if (pending.attempts >= PENDING_MAX_ATTEMPTS) {
        throw new ApiError(429, 'تلاش‌های اشتباه زیاد شد؛ کد جدید بگیرید.');
    }
    const expected = Buffer.from(pending.codeHash, 'hex');
    const given = Buffer.from(verifyCodeHash(email, body.code), 'hex');
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
        pending.attempts += 1;
        await pending.save();
        throw new ApiError(400, 'کد تأیید اشتباه است.');
    }
    pending.codeHash = null;
    pending.expiresAt = null;
    pending.sentAt = null;
    pending.verifiedAt = new Date();
    await pending.save();
    const emailProof = jwt.sign({ purpose: 'email-proof', email, jti: randomUUID() }, env.jwtSecret, { expiresIn: PROOF_TTL, algorithm: 'HS256' });
    res.json({ emailProof });
}));
router.post('/email/send', requireAuth, asyncHandler(async (req, res) => {
    if (!featureEnabled()) {
        throw new ApiError(503, 'تأیید ایمیل هنوز در این نسخه فعال نشده است.');
    }
    const user = await User.findById(req.user.id);
    if (!user)
        throw new ApiError(401, 'برای ادامه باید وارد حساب خود شوید.');
    if (user.emailVerified) {
        res.json({ ok: true, alreadyVerified: true });
        return;
    }
    const wait = (user.emailVerifySentAt?.getTime() ?? 0) + VERIFY_RESEND_MS - Date.now();
    if (wait > 0) {
        throw new ApiError(429, `برای ارسال دوباره ${Math.ceil(wait / 1000)} ثانیه صبر کنید.`);
    }
    const result = await issueVerificationCode(user);
    if (!result.ok) {
        throw new ApiError(503, 'ارسال ایمیل در حال حاضر ممکن نیست. کمی بعد دوباره تلاش کنید.');
    }
    res.json({ ok: true });
}));
router.post('/email/verify', requireAuth, asyncHandler(async (req, res) => {
    if (!featureEnabled()) {
        throw new ApiError(503, 'تأیید ایمیل هنوز در این نسخه فعال نشده است.');
    }
    const { code } = z
        .object({ code: z.string().trim().regex(/^\d{6}$/, 'کد تأیید ۶ رقم است.') })
        .parse(req.body);
    const user = await User.findById(req.user.id);
    if (!user)
        throw new ApiError(401, 'برای ادامه باید وارد حساب خود شوید.');
    if (user.emailVerified) {
        res.json({ user: publicUser(user) });
        return;
    }
    if (!user.emailVerifyCodeHash || !user.emailVerifyExpiresAt) {
        throw new ApiError(400, 'کدی برای این حساب صادر نشده است؛ ابتدا کد بگیرید.');
    }
    if (user.emailVerifyExpiresAt.getTime() <= Date.now()) {
        user.emailVerifyCodeHash = null;
        user.emailVerifyExpiresAt = null;
        await user.save();
        throw new ApiError(400, 'کد منقضی شده است؛ کد جدید بگیرید.');
    }
    if (user.emailVerifyAttempts >= VERIFY_MAX_ATTEMPTS) {
        throw new ApiError(429, 'تلاش‌های اشتباه زیاد شد؛ کد جدید بگیرید.');
    }
    const expected = Buffer.from(user.emailVerifyCodeHash, 'hex');
    const given = Buffer.from(verifyCodeHash(String(user._id), code), 'hex');
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
        user.emailVerifyAttempts += 1;
        await user.save();
        throw new ApiError(400, 'کد تأیید اشتباه یا منقضی است.');
    }
    user.emailVerified = true;
    user.emailVerifyCodeHash = null;
    user.emailVerifyExpiresAt = null;
    user.emailVerifySentAt = null;
    user.emailVerifyAttempts = 0;
    await user.save();
    res.json({ user: publicUser(user) });
}));
export default router;
