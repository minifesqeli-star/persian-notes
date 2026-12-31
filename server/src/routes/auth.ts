import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { randomInt, randomUUID, createHash, timingSafeEqual } from 'node:crypto';
import { User, type IUser } from '../models/User.js';
import { sendMail, mailConfigured } from '../services/mailer.js';
import { authenticationCodeMessage } from '../services/consultingVerificationEmail.js';
import { allowed, clearLimit } from '../services/authLimits.js';
import { confirmFactor, endAdminSession, factorStatus, isOperator } from '../services/adminFactor.js';
import { PendingEmail } from '../models/PendingEmail.js';
import { PendingPhone } from '../models/PendingPhone.js';
import { PasswordReset } from '../models/PasswordReset.js';
import { sendVerificationSms, smsConfigured } from '../services/sms.js';
import { exchangeGoogleCode, googleConfigured, type GoogleIdentity } from '../services/googleOAuth.js';
import { Settings } from '../models/Settings.js';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';
import { asyncHandler, ApiError } from '../middleware/error.js';
import { env } from '../config/env.js';

const router = Router();

router.get('/admin-session', requireAuth, asyncHandler(async (req: AuthRequest, res) => {
  if (!isOperator(req.user!)) throw new ApiError(403, 'دسترسی ندارید.');
  res.json(factorStatus(req, req.user!));
}));
router.post('/admin-session', requireAuth, asyncHandler(async (req: AuthRequest, res) => {
  if (!isOperator(req.user!)) throw new ApiError(403, 'دسترسی ندارید.');
  const { code } = z.object({ code: z.string().regex(/^\d{6}$/) }).parse(req.body);
  await confirmFactor(req, res, req.user!, code);
}));

const USERNAME_RE = /^[a-z0-9_-]{3,24}$/;

/** Email identity normalization — the SAME transform on every path that
 *  writes or looks up an email (register / login / duplicate check).
 *  Root cause of «با این اطلاعات نمی‌توانم لاگین کنم»: Mongo's unique index
 *  is byte-exact, so `Ali@Gmail.com` and `ali@gmail.com` (or a trailing
 *  space pasted from the mobile keyboard) were stored as two different
 *  identities — the later login arrived lowercased by the browser/IME and
 *  never matched the stored row. Trimming + lowercasing HERE (and in the
 *  login lookup below) makes one email = one account everywhere. */
function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

const PHONE_RE = /^09\d{9}$/;
const PHONE_EMAIL_SUFFIX = '@phone.sampastudy.ir';

/** ۰۹۱۲…, +98912…, 98912… and 912… all become 0912… */
function normalizePhone(value: string): string {
  let digits = value
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/\D/g, '');
  if (digits.startsWith('0098')) digits = digits.slice(4);
  else if (digits.startsWith('98')) digits = digits.slice(2);
  if (digits.length === 10 && digits.startsWith('9')) digits = '0' + digits;
  return digits;
}

const registerSchema = z.object({
  name: z.string().min(2, 'نام باید حداقل ۲ حرف باشد').max(80),
  email: z.string().email('ایمیل معتبر نیست').max(200).optional(),
  phone: z.string().max(20).optional(),
  /* length (not artificial complexity) is what makes passwords strong;
     12 ≈ far beyond brute-force reach with bcrypt cost 12 */
  password: z.string().min(8, 'رمز عبور باید حداقل ۸ کاراکتر باشد').max(128),
  /* آیدی — optional public handle at signup; validated + reserved later */
  username: z.string().regex(USERNAME_RE, 'آیدی باید ۳ تا ۲۴ کاراکتر لاتین، رقم، خط تیره یا زیرخط باشد').optional(),
  /* proof that this address received the mailed code (see /email/confirm).
     Required only where verification is switched on. */
  emailProof: z.string().max(4096).optional(),
  phoneProof: z.string().max(4096).optional(),
  /* the two consents from the last signup step. Optional so an older client
     (or a native app) can still register; an EXPLICIT refusal of the terms
     never creates an account. */
  acceptTerms: z.boolean().optional(),
  /* announcement mail — absence and false both mean «no» */
  marketingOptIn: z.boolean().optional(),
}).refine((data) => Boolean(data.email || data.phone), {
  message: 'ایمیل یا شماره موبایل را وارد کنید.',
  path: ['email'],
});

const BCRYPT_COST = 12;

function signToken(user: { _id: unknown; email: string; tokenVersion: number }, passwordLogin = false) {
  /* `jti` (unique token id) + `ver` (tokenVersion): the middleware rejects
     tokens whose ver no longer matches the user record, so logout and
     password change invalidate the session on the SERVER, not just client. */
  return jwt.sign(
    { sub: String(user._id), email: user.email, ver: user.tokenVersion, jti: randomUUID(),
      ...(passwordLogin ? { amr: ['pwd'] } : {}) },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn, algorithm: 'HS256' } as jwt.SignOptions,
  );
}

/** effective role: the DB flag, OR an ADMIN_EMAILS bootstrap entry (so the
 *  listed operator sees the panel before their first admin API call promotes
 *  the record — requireAdmin persists it there). */
function effectiveRole(user: { email: string; role?: 'user' | 'admin' }): 'user' | 'admin' {
  if (user.role === 'admin') return 'admin';
  return env.adminEmails.includes(user.email.toLowerCase()) ? 'admin' : 'user';
}

function publicUser(user: { _id: unknown; name: string; email: string; phone?: string | null; createdAt: Date; lastLoginAt?: Date | null; avatar?: string | null; username?: string | null; role?: 'user' | 'admin'; emailVerified?: boolean }) {
  /* NEVER include passwordHash (or any credential material) in a response.
     A phone-only account keeps an internal placeholder address; it is not a
     real inbox, so the client sees an empty email and the phone instead. */
  return {
    id: user._id,
    name: user.name,
    email: user.email.endsWith(PHONE_EMAIL_SUFFIX) ? '' : user.email,
    phone: user.phone ?? null,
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

router.post(
  '/register',
  asyncHandler(async (req, res) => {
    const deferred = req.body?.deferName === true;
    if(deferred && (res.locals.consultDeferredName !== true || req.body?.name !== undefined))
      throw new ApiError(409, 'مسیر ثبت‌نام تغییر کرده است. صفحه را دوباره بارگیری کنید.');
    const data = registerSchema.parse(deferred ? {...req.body,name:'کاربر سمپا'} : req.body);
    /* a ticked «accept» is required by the UI; a client that sends false is
       refused rather than silently registered without consent */
    if (data.acceptTerms === false) {
      throw new ApiError(400, 'برای ساخت حساب باید قوانین و شرایط را بپذیرید.');
    }
    const email = data.email ? normalizeEmail(data.email) : '';
    const phone = data.phone ? normalizePhone(data.phone) : '';
    if (!email && !phone) throw new ApiError(400, 'ایمیل یا شماره موبایل را وارد کنید.');
    if (phone && !PHONE_RE.test(phone)) {
      throw new ApiError(400, 'شماره موبایل باید با ۰۹ شروع شود و ۱۱ رقم باشد.');
    }
    if(deferred && (data.acceptTerms!==true || email&&!featureEnabled() || !email&&!phone))
      throw new ApiError(400,'شماره موبایل یا ایمیل تأییدشده برای ساخت حساب لازم است.');
    /* every supplied identity needs its own verified proof */
    if (env.mail.verificationEnabled && email && !featureEnabled()) {
      throw new ApiError(503, 'سرویس تأیید ایمیل در دسترس نیست. لطفاً بعداً تلاش کنید.');
    }
    if (email && featureEnabled()) assertEmailProof(data.emailProof, email);
    else if (email && env.nodeEnv === 'production' && env.adminEmails.includes(email)) {
      throw new ApiError(403, 'ثبت‌نام این حساب به تأیید ایمیل نیاز دارد.');
    }
    if (phone) {
      if (!phoneFeatureEnabled()) throw new ApiError(503, 'ثبت‌نام با شماره موبایل هنوز فعال نشده است.');
      assertPhoneProof(data.phoneProof, phone);
    }
    if (data.username) {
      const taken = await User.findOne({ username: data.username });
      if (taken) throw new ApiError(409, 'این آیدی قبلاً گرفته شده است.');
    }
    const internalEmail = email || phone + PHONE_EMAIL_SUFFIX;
    const exists = await User.findOne({ $or: [{ email: internalEmail }, ...(phone ? [{ phone }] : [])] });
    if (exists) {
      throw new ApiError(409, phone && exists.phone === phone
        ? 'با این شماره موبایل قبلاً حساب ساخته شده است.'
        : 'با این ایمیل قبلاً حساب ساخته شده است.');
    }
    try {
      const user = await User.create({
        name: data.name,
        email: internalEmail,
        ...(phone ? { phone, phoneVerified: true } : {}),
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
        marketingOptIn: data.marketingOptIn === true,
        termsAcceptedAt: data.acceptTerms ? new Date() : null,
        ...(data.username ? { username: data.username } : {}),
      });
      await Settings.create({ userId: user._id });
      if(typeof req.app.locals.consultRegistrationEvent==='function')await req.app.locals.consultRegistrationEvent(String(user._id));
      res.status(201).json({ token: signToken(user), user: publicUser(user) });
    } catch (err) {
      /* the unique index is the real duplicate guard — the pre-check above
         can race; map the index error to the same friendly 409 */
      if ((err as { code?: number })?.code === 11000) {
        throw new ApiError(409, 'این ایمیل یا آیدی قبلاً استفاده شده است.');
      }
      throw err;
    }
  })
);

router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const data = z
      .object({
        /* the field stays «email» for older clients; it now accepts a phone
           number too, so phone-only accounts can sign back in */
        email: z.string().trim().min(3, 'ایمیل یا شماره موبایل را وارد کنید').max(200),
        password: z.string().min(1, 'رمز عبور را وارد کنید').max(128),
      })
      .parse(req.body);

    const rawIdentity = data.email;
    const phone = normalizePhone(rawIdentity);
    const isPhone = !rawIdentity.includes('@') && PHONE_RE.test(phone);
    const email = isPhone ? '' : normalizeEmail(rawIdentity);
    if (!isPhone && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new ApiError(400, 'ایمیل یا شماره موبایل معتبر نیست.');
    }
    const identity = isPhone ? phone : email;
    const network = req.ip ?? 'unknown';
    const limiterKey = network + '|' + identity;
    if (!await allowed('loginNetwork', network) || !await allowed('login', limiterKey) ||
        !await allowed('loginAddress', identity)) {
      throw new ApiError(429, 'تعداد تلاش‌های ورود زیاد است. کمی بعد دوباره تلاش کنید.');
    }
    const user = isPhone
      ? await User.findOne({ phone })
      : await User.findOne({ email });
    /* ONE generic failure for «no such user» AND «wrong password» — the
       error is identical so the endpoint cannot be used to enumerate emails.
       A dummy compare keeps the timing similar for unknown emails. */
    const ok = user
      ? await bcrypt.compare(data.password, user.passwordHash)
      : await bcrypt.compare(data.password, '$2a$12$C6UzMDM.H6dfI/f/IKcEeO7VTgxjrpU8k95Lxvtqk1PGCvXnLBDF6');
    if (!user || !ok) {
      throw new ApiError(401, 'ایمیل یا شماره موبایل یا رمز عبور اشتباه است.');
    }
    /* a blocked account cannot start a new session (requireAuth gates the
       already-issued tokens) */
    if (user.blocked) {
      throw new ApiError(403, 'حساب شما توسط مدیر مسدود شده است.');
    }

    /* a SUCCESSFUL login clears the bucket — only failed attempts count
       toward the brute-force cap, or heavy legit use gets locked out */
    await Promise.all([clearLimit('login', limiterKey), clearLimit('loginAddress', identity)]);

    user.lastLoginAt = new Date();
    await user.save();
    const passwordLogin = user.role === 'admin' && req.app.enabled('consulting password admin');
    res.json({ token: signToken(user, passwordLogin), user: publicUser(user) });
  })
);

router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const user = await User.findById(req.user!.id).select('name email phone avatar username role createdAt lastLoginAt emailVerified');
    if (!user) throw new ApiError(401, 'برای ادامه باید وارد حساب خود شوید.');
    res.json({ user: publicUser(user) });
  })
);

router.put(
  '/me',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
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
    const user = await User.findById(req.user!.id);
    if (!user) throw new ApiError(401, 'برای ادامه باید وارد حساب خود شوید.');
    if (data.name) user.name = data.name;
    if (data.avatar !== undefined) user.avatar = data.avatar;
    if (data.username !== undefined) {
      if (data.username === null) {
        user.username = null;
      } else {
        const taken = await User.findOne({ username: data.username, _id: { $ne: user._id } });
        if (taken) throw new ApiError(409, 'این آیدی قبلاً گرفته شده است.');
        user.username = data.username;
      }
    }
    let passwordChanged = false;
    if (data.password) {
      /* changing the password requires proving the current one */
      const okCurrent = await bcrypt.compare(data.currentPassword!, user.passwordHash);
      if (!okCurrent) throw new ApiError(403, 'رمز فعلی اشتباه است.');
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
  })
);

/* ── logout: server-side session invalidation ────────────────────────────
   Bearer JWTs are stateless, so «logout» without a bump only clears the
   client copy while the token itself stays valid for 7 days. Bumping
   tokenVersion makes every previously issued token dead immediately. */
router.post(
  '/logout',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    endAdminSession(res);
    await User.updateOne({ _id: req.user!.id }, { $inc: { tokenVersion: 1 } });
    res.json({ ok: true });
  })
);

/* ── email verification: capability ───────────────────────────────────
   On only when the operator asked for it AND a way to deliver exists
   (a provider key, or MAIL_DEBUG). Anywhere else the wizard must not show a
   code screen that nothing can fill. */
function featureEnabled(): boolean {
  return env.mail.verificationEnabled && (mailConfigured() || env.mail.debug);
}

function phoneFeatureEnabled(): boolean {
  return smsConfigured() || env.sms.debug;
}

/* ── email verification: proof of a confirmed address ─────────────────
   /email/confirm returns a short-lived JWT (never stored) that /register
   demands, so the account can only be created for an address whose code was
   actually entered — and for that exact address (the email claim is
   compared again on register). */
const PROOF_TTL = '30m';

function assertEmailProof(proof: string | undefined, email: string) {
  if (!proof) throw new ApiError(400, 'ابتدا ایمیل را تأیید کنید.');
  let claims: { purpose?: string; email?: string };
  try {
    claims = jwt.verify(proof, env.jwtSecret, { algorithms: ['HS256'] }) as { purpose?: string; email?: string };
  } catch {
    throw new ApiError(400, 'تأیید ایمیل منقضی شده است؛ دوباره کد بگیرید.');
  }
  if (claims.purpose !== 'email-proof' || normalizeEmail(String(claims.email ?? '')) !== email) {
    throw new ApiError(400, 'تأیید ایمیل با این نشانی هم‌خوان نیست؛ دوباره کد بگیرید.');
  }
}

function assertPhoneProof(proof: string | undefined, phone: string) {
  if (!proof) throw new ApiError(400, 'ابتدا شماره موبایل را تأیید کنید.');
  let claims: { purpose?: string; phone?: string };
  try {
    claims = jwt.verify(proof, env.jwtSecret, { algorithms: ['HS256'] }) as { purpose?: string; phone?: string };
  } catch {
    throw new ApiError(400, 'تأیید شماره موبایل منقضی شده است؛ دوباره کد بگیرید.');
  }
  if (claims.purpose !== 'phone-proof' || normalizePhone(String(claims.phone ?? '')) !== phone) {
    throw new ApiError(400, 'تأیید شماره موبایل با این شماره هم‌خوان نیست؛ دوباره کد بگیرید.');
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

function verifyCodeHash(userId: string, code: string): string {
  return createHash('sha256').update(`${userId}:${code}:${env.jwtSecret}`).digest('hex');
}


// Reserve delivery before sending. Release only this reservation on mail failure.
async function issueVerificationCode(user: IUser, consulting: boolean) {
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  const hash = verifyCodeHash(String(user._id), code);
  const reserved = await User.updateOne({
    _id: user._id, emailVerified: { $ne: true },
    $or: [{ emailVerifySentAt: null }, { emailVerifySentAt: { $lte: new Date(Date.now() - VERIFY_RESEND_MS) } }],
  }, { $set: { emailVerifyCodeHash: hash, emailVerifyExpiresAt: new Date(Date.now() + VERIFY_TTL_MS),
    emailVerifySentAt: new Date(), emailVerifyAttempts: 0 } });
  if (!reserved.matchedCount) throw new ApiError(429, 'برای ارسال مجدد کمی صبر کنید.');
  const result = await sendMail({ to: user.email, ...authenticationCodeMessage(consulting, 'verify', user.name, code, VERIFY_TTL_MS, env.mail.publicUrl) });
  if (!result.ok) await User.updateOne({ _id: user._id, emailVerifyCodeHash: hash },
    { $set: { emailVerifySentAt: null, emailVerifyCodeHash: null, emailVerifyExpiresAt: null } });
  return result;
}

/* ── pre-signup verification (the wizard calls these) ──────────────────
   Order: مشخصات → ایمیل → کد → رمز. The code goes out before the account
   exists, so the address is proven first; /email/confirm then hands the
   wizard a proof that /register demands. */
const PENDING_TTL_MS = 15 * 60 * 1000;
const PENDING_RESEND_MS = 60 * 1000;
const PENDING_MAX_ATTEMPTS = 6;

router.get('/features', (_req, res) => {
  res.json({
    emailVerification: featureEnabled(),
    phoneVerification: phoneFeatureEnabled(),
    ...(res.locals.consultDeferredName===true?{consultDeferredName:true}:{}),
            /* public by nature (it is printed in every Google button); null → the
       client does not draw the button at all. The secret stays here. */
    googleClientId: googleConfigured() ? env.google.clientId : null,
  });
});

/* the wizard uses these two; both take the address, not a session */
const emailField = z.string().trim().email('ایمیل واردشده معتبر نیست.').max(200);

router.post(
  '/email/start',
  asyncHandler(async (req, res) => {
    if (!featureEnabled()) throw new ApiError(503, 'تأیید ایمیل هنوز فعال نشده است.');
    const email = normalizeEmail(emailField.parse((req.body as { email?: unknown })?.email));
    if (!await allowed('signupMail', req.ip ?? 'unknown')) {
      throw new ApiError(429, 'درخواست‌های زیاد؛ کمی بعد دوباره تلاش کنید.');
    }
    /* early, honest answer instead of a 409 at the very last step */
    const taken = await User.findOne({ email }).select('_id');
    if (taken) throw new ApiError(409, 'با این ایمیل قبلاً حساب ساخته شده است.');

    const pending = await PendingEmail.findOne({ email });
    const wait = (pending?.sentAt?.getTime() ?? 0) + PENDING_RESEND_MS - Date.now();
    if (wait > 0) throw new ApiError(429, `برای ارسال دوباره ${Math.ceil(wait / 1000)} ثانیه صبر کنید.`);

    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await PendingEmail.findOneAndUpdate(
      { email, $or: [{ sentAt: null }, { sentAt: { $lte: new Date(Date.now() - PENDING_RESEND_MS) } }] },
      {
        $set: {
          codeHash: verifyCodeHash(email, code),
          expiresAt: new Date(Date.now() + PENDING_TTL_MS),
          sentAt: new Date(),
          verifiedAt: null,
          attempts: 0,
        },
      },
      { upsert: true },
    ).catch(err => {
      if (err?.code === 11000) throw new ApiError(429, 'برای ارسال مجدد کمی صبر کنید.');
      throw err;
    });

    const sent = await sendMail({ to: email, ...authenticationCodeMessage(req.app.enabled('consulting branded email'), 'verify', '', code, PENDING_TTL_MS, env.mail.publicUrl) });
    if (!sent.ok) {
      await PendingEmail.deleteOne({ email, codeHash: verifyCodeHash(email, code) });
      throw new ApiError(503, 'ارسال ایمیل در حال حاضر ممکن نیست. کمی بعد دوباره تلاش کنید.');
    }
    res.json({ ok: true });
  })
);

router.post(
  '/email/confirm',
  asyncHandler(async (req, res) => {
    if (!featureEnabled()) throw new ApiError(503, 'تأیید ایمیل هنوز فعال نشده است.');
    const body = z
      .object({ email: emailField, code: z.string().trim().regex(/^\d{6}$/, 'کد تأیید ۶ رقم است.') })
      .parse(req.body);
    const email = normalizeEmail(body.email);

    const pending = await PendingEmail.findOne({ email });
    if (!pending?.codeHash || !pending.expiresAt) {
      throw new ApiError(400, 'کدی برای این ایمیل صادر نشده است؛ دوباره درخواست دهید.');
    }
    if (pending.expiresAt.getTime() <= Date.now()) {
      throw new ApiError(400, 'کد منقضی شده است؛ کد جدید بگیرید.');
    }
    if (pending.attempts >= PENDING_MAX_ATTEMPTS) {
      throw new ApiError(429, 'تلاش‌های اشتباه زیاد شد؛ کد جدید بگیرید.');
    }
    const active = {
      _id: pending._id, codeHash: pending.codeHash,
      expiresAt: { $gt: new Date() }, attempts: { $lt: PENDING_MAX_ATTEMPTS },
    };
    const expected = Buffer.from(pending.codeHash, 'hex');
    const given = Buffer.from(verifyCodeHash(email, body.code), 'hex');
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
      await PendingEmail.updateOne(active, { $inc: { attempts: 1 } });
      throw new ApiError(400, 'کد تأیید اشتباه است.');
    }

    const claimed = await PendingEmail.findOneAndDelete(active);
    if (!claimed) throw new ApiError(400, 'کد معتبر نیست یا قبلاً استفاده شده است.');

    const emailProof = jwt.sign(
      { purpose: 'email-proof', email, jti: randomUUID() },
      env.jwtSecret,
      { expiresIn: PROOF_TTL, algorithm: 'HS256' } as jwt.SignOptions,
    );
    res.json({ emailProof });
  })
);

/* ── pre-signup phone verification (sms.ir Verify) ──────────────────────
   Same shape as the email flow: /phone/start texts a 6-digit code before
   the account exists, /phone/confirm returns a short-lived proof, and
   /register refuses a phone without that proof. The code is stored only as
   a SHA-256 hash, never in a response. */
const phoneField = z
  .string()
  .trim()
  .max(20)
  .transform(normalizePhone)
  .refine((value) => PHONE_RE.test(value), 'شماره موبایل باید با ۰۹ شروع شود و ۱۱ رقم باشد.');

router.post(
  '/phone/start',
  asyncHandler(async (req, res) => {
    if (!phoneFeatureEnabled()) throw new ApiError(503, 'ثبت‌نام با شماره موبایل هنوز فعال نشده است.');
    const phone = phoneField.parse((req.body as { phone?: unknown })?.phone);
    if (!await allowed('signupSms', req.ip ?? 'unknown')) {
      throw new ApiError(429, 'درخواست‌های زیاد؛ کمی بعد دوباره تلاش کنید.');
    }
    const taken = await User.findOne({ phone }).select('_id');
    if (taken) throw new ApiError(409, 'با این شماره موبایل قبلاً حساب ساخته شده است.');

    const pending = await PendingPhone.findOne({ phone });
    const wait = (pending?.sentAt?.getTime() ?? 0) + PENDING_RESEND_MS - Date.now();
    if (wait > 0) throw new ApiError(429, `برای ارسال دوباره ${Math.ceil(wait / 1000)} ثانیه صبر کنید.`);

    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await PendingPhone.findOneAndUpdate(
      { phone, $or: [{ sentAt: null }, { sentAt: { $lte: new Date(Date.now() - PENDING_RESEND_MS) } }] },
      {
        $set: {
          codeHash: verifyCodeHash(phone, code),
          expiresAt: new Date(Date.now() + PENDING_TTL_MS),
          sentAt: new Date(),
          attempts: 0,
        },
      },
      { upsert: true },
    ).catch(err => {
      if (err?.code === 11000) throw new ApiError(429, 'برای ارسال مجدد کمی صبر کنید.');
      throw err;
    });

    const sent = await sendVerificationSms(phone, code);
    if (!sent.ok) {
      await PendingPhone.deleteOne({ phone, codeHash: verifyCodeHash(phone, code) });
      throw new ApiError(503, 'ارسال پیامک در حال حاضر ممکن نیست. کمی بعد دوباره تلاش کنید.');
    }
    res.json({ ok: true });
  })
);

router.post(
  '/phone/confirm',
  asyncHandler(async (req, res) => {
    if (!phoneFeatureEnabled()) throw new ApiError(503, 'ثبت‌نام با شماره موبایل هنوز فعال نشده است.');
    const body = z
      .object({
        phone: phoneField,
        code: z.string().trim().regex(/^\d{6}$/, 'کد تأیید ۶ رقم است.'),
      })
      .parse(req.body);

    const pending = await PendingPhone.findOne({ phone: body.phone });
    if (!pending?.codeHash || !pending.expiresAt) {
      throw new ApiError(400, 'کدی برای این شماره صادر نشده است؛ دوباره درخواست دهید.');
    }
    if (pending.expiresAt.getTime() <= Date.now()) {
      throw new ApiError(400, 'کد منقضی شده است؛ کد جدید بگیرید.');
    }
    if (pending.attempts >= PENDING_MAX_ATTEMPTS) {
      throw new ApiError(429, 'تلاش‌های اشتباه زیاد شد؛ کد جدید بگیرید.');
    }
    const active = {
      _id: pending._id, codeHash: pending.codeHash,
      expiresAt: { $gt: new Date() }, attempts: { $lt: PENDING_MAX_ATTEMPTS },
    };
    const expected = Buffer.from(pending.codeHash, 'hex');
    const given = Buffer.from(verifyCodeHash(body.phone, body.code), 'hex');
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
      await PendingPhone.updateOne(active, { $inc: { attempts: 1 } });
      throw new ApiError(400, 'کد تأیید اشتباه است.');
    }

    const claimed = await PendingPhone.findOneAndDelete(active);
    if (!claimed) throw new ApiError(400, 'کد معتبر نیست یا قبلاً استفاده شده است.');

    const phoneProof = jwt.sign(
      { purpose: 'phone-proof', phone: body.phone, jti: randomUUID() },
      env.jwtSecret,
      { expiresIn: PROOF_TTL, algorithm: 'HS256' } as jwt.SignOptions,
    );
    res.json({ phoneProof });
  })
);

router.post(
  '/email/send',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    if (!featureEnabled()) {
      throw new ApiError(503, 'تأیید ایمیل هنوز در این نسخه فعال نشده است.');
    }
    const user = await User.findById(req.user!.id);
    if (!user) throw new ApiError(401, 'برای ادامه باید وارد حساب خود شوید.');
    if (user.emailVerified) {
      res.json({ ok: true, alreadyVerified: true });
      return;
    }
    const wait = (user.emailVerifySentAt?.getTime() ?? 0) + VERIFY_RESEND_MS - Date.now();
    if (wait > 0) {
      throw new ApiError(429, `برای ارسال دوباره ${Math.ceil(wait / 1000)} ثانیه صبر کنید.`);
    }
    const result = await issueVerificationCode(user, req.app.enabled('consulting branded email'));
    if (!result.ok) {
      throw new ApiError(503, 'ارسال ایمیل در حال حاضر ممکن نیست. کمی بعد دوباره تلاش کنید.');
    }
    res.json({ ok: true });
  })
);

router.post(
  '/email/verify',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    if (!featureEnabled()) {
      throw new ApiError(503, 'تأیید ایمیل هنوز در این نسخه فعال نشده است.');
    }
    const { code } = z
      .object({ code: z.string().trim().regex(/^\d{6}$/, 'کد تأیید ۶ رقم است.') })
      .parse(req.body);

    const user = await User.findById(req.user!.id);
    if (!user) throw new ApiError(401, 'برای ادامه باید وارد حساب خود شوید.');
    if (user.emailVerified) {
      res.json({ user: publicUser(user) });
      return;
    }
    if (!user.emailVerifyCodeHash || !user.emailVerifyExpiresAt) {
      throw new ApiError(400, 'کدی برای این حساب صادر نشده است؛ ابتدا کد بگیرید.');
    }
    if (user.emailVerifyExpiresAt.getTime() <= Date.now()) {
      throw new ApiError(400, 'کد منقضی شده است؛ کد جدید بگیرید.');
    }
    if (user.emailVerifyAttempts >= VERIFY_MAX_ATTEMPTS) {
      throw new ApiError(429, 'تلاش‌های اشتباه زیاد شد؛ کد جدید بگیرید.');
    }

    const active = { _id: user._id, emailVerifyCodeHash: user.emailVerifyCodeHash,
      emailVerifyExpiresAt: { $gt: new Date() }, emailVerifyAttempts: { $lt: VERIFY_MAX_ATTEMPTS } };
    const expected = Buffer.from(user.emailVerifyCodeHash, 'hex');
    const given = Buffer.from(verifyCodeHash(String(user._id), code), 'hex');
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
      await User.updateOne(active, { $inc: { emailVerifyAttempts: 1 } });
      throw new ApiError(400, 'کد تأیید اشتباه یا منقضی است.');
    }

    const verified = await User.findOneAndUpdate(active, { $set: {
      emailVerified: true, emailVerifyCodeHash: null, emailVerifyExpiresAt: null,
      emailVerifySentAt: null, emailVerifyAttempts: 0,
    } }, { new: true });
    if (!verified) throw new ApiError(400, 'کد معتبر نیست یا قبلاً استفاده شده است.');
    res.json({ user: publicUser(verified) });
  })
);

/* ── password recovery by email ─────────────────────────────────────────
   A forgotten password must not need an operator: the wizard mails the same
   6-digit code it already uses for verification, and the code is the proof
   that the inbox belongs to the account. It lives in its own collection so
   a reset can never consume a signup code (or the reverse).

   /password/forgot answers the SAME {ok:true} for an unknown address, after
   the same short delay, so the endpoint cannot be used to ask «does this
   person have an account?». A wrong code always answers 400 generically. */
const RESET_TTL_MS = 15 * 60 * 1000;
const RESET_RESEND_MS = 60 * 1000;
const RESET_MAX_ATTEMPTS = 6;
const RESET_LOOKUP_DELAY_MS = 300;

function resetCodeHash(email: string, code: string): string {
  return createHash('sha256').update(`${email}:reset:${code}:${env.jwtSecret}`).digest('hex');
}

router.post(
  '/password/forgot',
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        email: z.string().trim().max(200).optional(),
        phone: z.string().trim().max(20).optional(),
      })
      .parse(req.body ?? {});
    const wantsPhone = Boolean(body.phone && body.phone.length);
    if (wantsPhone) {
      if (!phoneFeatureEnabled()) {
        throw new ApiError(503, 'بازیابی رمز با شماره موبایل هنوز فعال نشده است.');
      }
    } else if (!featureEnabled()) {
      throw new ApiError(503, 'بازیابی رمز با ایمیل هنوز فعال نشده است.');
    }
    const phone = wantsPhone ? phoneField.parse(body.phone) : '';
    const email = wantsPhone ? '' : normalizeEmail(emailField.parse(body.email));
    if (!await allowed('resetMail', req.ip ?? 'unknown')) {
      throw new ApiError(429, 'درخواست‌های زیاد؛ کمی بعد دوباره تلاش کنید.');
    }

    const user = wantsPhone
      ? await User.findOne({ phone }).select('_id name email phone')
      : await User.findOne({ email }).select('_id name email phone');
    if (!user) {
      /* same answer, same timing as the found path — no enumeration */
      await new Promise((resolve) => setTimeout(resolve, RESET_LOOKUP_DELAY_MS));
      res.json({ ok: true });
      return;
    }

    const resetEmail = normalizeEmail(user.email);
    const existing = await PasswordReset.findOne({ email: resetEmail });
    const wait = (existing?.sentAt?.getTime() ?? 0) + RESET_RESEND_MS - Date.now();
    if (wait > 0) {
      throw new ApiError(429, `برای ارسال دوباره ${Math.ceil(wait / 1000)} ثانیه صبر کنید.`);
    }

    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await PasswordReset.findOneAndUpdate(
      { email: resetEmail, $or: [{ sentAt: null }, { sentAt: { $lte: new Date(Date.now() - RESET_RESEND_MS) } }] },
      {
        $set: {
          codeHash: resetCodeHash(resetEmail, code),
          expiresAt: new Date(Date.now() + RESET_TTL_MS),
          sentAt: new Date(),
          attempts: 0,
        },
      },
      { upsert: true }
    ).catch(err => {
      if (err?.code === 11000) throw new ApiError(429, 'برای ارسال مجدد کمی صبر کنید.');
      throw err;
    });

    const sent = wantsPhone
      ? await sendVerificationSms(phone, code)
      : await sendMail({ to: resetEmail, ...authenticationCodeMessage(req.app.enabled('consulting branded email'), 'reset', user.name, code, RESET_TTL_MS, env.mail.publicUrl) });
    if (!sent.ok) {
      await PasswordReset.deleteOne({ email: resetEmail, codeHash: resetCodeHash(resetEmail, code) });
      throw new ApiError(
        503,
        wantsPhone
          ? 'ارسال پیامک در حال حاضر ممکن نیست. کمی بعد دوباره تلاش کنید.'
          : 'ارسال ایمیل در حال حاضر ممکن نیست. کمی بعد دوباره تلاش کنید.'
      );
    }
    res.json({ ok: true });
  })
);

router.post(
  '/password/reset',
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        email: z.string().trim().max(200).optional(),
        phone: z.string().trim().max(20).optional(),
        code: z.string().trim().regex(/^\d{6}$/, 'کد تأیید ۶ رقم است.'),
        password: z.string().min(8, 'رمز عبور باید حداقل ۸ کاراکتر باشد').max(128),
      })
      .parse(req.body ?? {});
    const wantsPhone = Boolean(body.phone && body.phone.length);
    if (wantsPhone) {
      if (!phoneFeatureEnabled()) {
        throw new ApiError(503, 'بازیابی رمز با شماره موبایل هنوز فعال نشده است.');
      }
    } else if (!featureEnabled()) {
      throw new ApiError(503, 'بازیابی رمز با ایمیل هنوز فعال نشده است.');
    }
    const phone = wantsPhone ? phoneField.parse(body.phone) : '';
    const email = wantsPhone ? '' : normalizeEmail(emailField.parse(body.email));
    const target = wantsPhone
      ? await User.findOne({ phone }).select('_id email')
      : await User.findOne({ email }).select('_id email');
    if (!target) throw new ApiError(400, 'کد تأیید اشتباه است.');
    const resetEmail = normalizeEmail(target.email);

    const record = await PasswordReset.findOne({ email: resetEmail });
    if (!record?.codeHash || !record.expiresAt) {
      throw new ApiError(400, 'کدی برای این حساب صادر نشده است؛ دوباره درخواست دهید.');
    }
    if (record.expiresAt.getTime() <= Date.now()) {
      throw new ApiError(400, 'کد منقضی شده است؛ کد جدید بگیرید.');
    }
    if (record.attempts >= RESET_MAX_ATTEMPTS) {
      throw new ApiError(429, 'تلاش‌های اشتباه زیاد شد؛ کد جدید بگیرید.');
    }
    const active = {
      _id: record._id, codeHash: record.codeHash,
      expiresAt: { $gt: new Date() }, attempts: { $lt: RESET_MAX_ATTEMPTS },
    };
    const expected = Buffer.from(record.codeHash, 'hex');
    const given = Buffer.from(resetCodeHash(resetEmail, body.code), 'hex');
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
      await PasswordReset.updateOne(active, { $inc: { attempts: 1 } });
      throw new ApiError(400, 'کد تأیید اشتباه است.');
    }

    const claimed = await PasswordReset.findOneAndDelete(active);
    if (!claimed) throw new ApiError(400, 'کد معتبر نیست یا قبلاً استفاده شده است.');
    // Increment in the database so a simultaneous logout cannot lose a revocation.
    const user = await User.findOneAndUpdate({ _id: target._id, blocked: { $ne: true } }, {
      $set: { passwordHash: await bcrypt.hash(body.password, BCRYPT_COST), emailVerifyAttempts: 0 },
      $inc: { tokenVersion: 1 },
    }, { new: true });
    if (!user) throw new ApiError(400, 'کد تأیید اشتباه است.');
    endAdminSession(res);
    res.json({ token: signToken(user), user: publicUser(user) });
  })
);

/* ── Google sign-in ────────────────────────────────────────────────────
   The browser posts a one-time authorization CODE (Google Identity Services
   popup). This server — the only holder of the client secret — trades it with
   Google for the account's ID token, then checks audience, issuer, expiry and
   a Google-verified email. Nothing about the identity is trusted from the
   request body; the code is useless to anyone who intercepts it.

   Same email = same account: a person who registered with a password and
   later uses «ورود با گوگل» lands in their existing account, and the Google
   id is attached to it. Google only issues the token for an address it has
   verified, which is what makes that link safe. */
router.post(
  '/google',
  asyncHandler(async (req, res) => {
    if (!googleConfigured()) {
      throw new ApiError(503, 'ورود با گوگل هنوز فعال نشده است.');
    }
    const { code } = z
      .object({ code: z.string().min(10, 'کد گوگل معتبر نیست').max(4096) })
      .parse(req.body);

    let identity: GoogleIdentity;
    try {
      /* In popup mode Google binds the code to the ORIGIN of the page that
         opened it (docs: "the redirect_uri value you use in Step 5 … is the
         origin of the calling page"), so the exchange must send that origin
         exactly — no path, no trailing slash. */
      identity = await exchangeGoogleCode(code, new URL(env.mail.publicUrl).origin);
    } catch (err) {
      /* the reason goes to the server log only — never to the visitor */
      console.warn(`[auth:google] exchange failed: ${(err as Error).message}`);
      throw new ApiError(401, 'ورود با گوگل تأیید نشد. دوباره تلاش کنید.');
    }

    const email = normalizeEmail(identity.email);
    let user = await User.findOne({ $or: [{ googleId: identity.sub }, { email }] });

    if (user) {
      if (user.blocked) {
        throw new ApiError(403, 'حساب شما توسط مدیر مسدود شده است.');
      }
      /* attach the Google id on first use, and mark the address verified —
         Google just proved it */
      if (!user.googleId) user.googleId = identity.sub;
      if (!user.emailVerified) user.emailVerified = true;
      user.lastLoginAt = new Date();
      await user.save();
    } else {
      /* a Google-only account has no usable password. A random hash keeps the
         field non-guessable; «رمز عبور را فراموش کردهام» is the supported way
         to set a real one later, since that path proves the inbox. */
      user = await User.create({
        name: identity.name.slice(0, 80),
        email,
        passwordHash: await bcrypt.hash(randomUUID() + randomUUID(), BCRYPT_COST),
        tokenVersion: 0,
        googleId: identity.sub,
        emailVerified: true,
        marketingOptIn: false,
        termsAcceptedAt: new Date(),
        lastLoginAt: new Date(),
      });
      await Settings.create({ userId: user._id });
      if(typeof req.app.locals.consultRegistrationEvent==='function')await req.app.locals.consultRegistrationEvent(String(user._id));
    }

    res.json({ token: signToken(user), user: publicUser(user) });
  })
);

export default router;
