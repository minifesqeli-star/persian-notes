import {createAndroidReleaseRouter} from "./androidRelease";
import {adminActivity,adminActivityIndexes,recordActivity} from "./adminActivity";
import {supportV03,supportV03Indexes} from "./supportV03Router";
import { publicDocument } from "./publicSearch";
import {nativePush,nativeAnnouncementsAdmin,nativePushIndexes} from "./nativePush";
import {notificationPreferences,notificationPreferenceIndexes} from "./notificationPreferences";
import { coachServiceFields, coachMatchesGrade, confirmedCoachRoster } from "../coachRoster";
import {displayedOffers} from "./economy/pricing";
import {studentServiceEndsAt,workspaceAccess,requireStudentService} from "./studentAccess";
import {upgradeCallback} from "./planUpgrade";
import {effectiveCycleTier} from "./upgradeCycle";
import { firstMonthPrice } from "./launchPricing";
import {avatarInfo,initAvatarIndexes,readAvatarPreferences,saveAvatarPreference} from "./avatar";
import {clayAvatarPath} from "../avatarKit";
import {createPurchaseV2PublicDocuments} from "./purchaseV2PublicDocuments";
import {initPurchaseFirstIndexes,productionPurchaseFirst,purchaseFirstFor,createPurchaseFirstRouter,createPurchaseFirstAdminRouter,purchaseFirstCallback,purchaseProfileError} from "./purchaseFirst";
import { appContract } from "../appContract";
import { hasCompleteProfile } from "../studentLifecycle";
import { describeCoachService } from "../coachServiceState";
import { readPublicCoaches, readPublishedCoach } from "../publicCoach";
import { renderPublicCoachPage } from "../publicCoachPage";
import { coachProfileDraft, reviewedCoachProfile, readApprovedCoachProfile } from "../coachPublicProfile";
import { accessEconomy, economy } from "./economy/routes";
import { monitor, health } from "./health";
import { redeem, enabled, bridgeIndexes, unlink } from "./bridge";
import { verify, verifyZibal } from "./zibal";
import { office, service, audit } from "./office";
import { live,mediaUploadIndexes } from "./live";
import { groups, addTemplate } from "./groups";
import { pulse, insights } from "./insights";
import { advisor, advisorIndexes } from "./advisor";
import {createSaieKnowledgeAdminRouter,initSaieKnowledgeIndexes} from "./saie/knowledgeRuntime";
import { exams, library, catalog, examIndexes } from "./exams";
import { financeIndexes, billing, finance, callback, level } from "./billing";
import { study, indexes } from "./study";
import express from "express";
import {randomUUID} from "node:crypto";
import { stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { ratings } from "../src/types";
import auth from "../../server/src/routes/auth.js";
import { User } from "../../server/src/models/User.js";
import { publicInput } from "../../server/src/middleware/publicInput.js";
import { requireAuth, requireAdmin } from "../../server/src/middleware/auth.js";
import { errorHandler, notFound } from "../../server/src/middleware/error.js";
import { db, handle, Req, id, ApiError, line, text } from "./db";
export const app = express();
app.locals.purchaseFirst=productionPurchaseFirst();
app.locals.consultRegistrationEvent=(uid:string)=>recordActivity({type:"registered",actorRole:"student",actorId:uid,key:uid});
app.enable("consulting password admin");
export async function init() {
  await indexes();
  await adminActivityIndexes();
  await initAvatarIndexes();
  await notificationPreferenceIndexes();
  await nativePushIndexes();
  await supportV03Indexes();
  await bridgeIndexes();
  await db("coupons").createIndex({ code: 1 }, { unique: true });
  await db("ratings").createIndex({ student: 1, coach: 1 }, { unique: true });
  await db("push").createIndex({ endpoint: 1 }, { unique: true });
  await db("media").createIndex({ author: 1, at: -1 });
  await mediaUploadIndexes();
  await db("events").createIndex({ student: 1, coach: 1, kind: 1, at: -1 });
  await db("events").createIndex({ kind: 1, date: 1 });
  await db("tags").createIndex({ coach: 1, student: 1 }, { unique: true });
  await advisorIndexes();
  await initSaieKnowledgeIndexes();
  await examIndexes();
  await financeIndexes();
  await initPurchaseFirstIndexes();
  for (const [table, key] of [
    ["coaches", "uid"],
    ["cases", "student"],
  ])
    await db(table).createIndex({ [key]: 1 }, { unique: true });
  await db("cases").createIndex(
    { coach: 1, slot: 1 },
    { unique: true, partialFilterExpression: { slot: { $type: "number" } } },
  );
}
app.disable("x-powered-by");
app.set("query parser", "simple");
if (process.env.TRUSTED_PROXY_CIDRS)
  app.set(
    "trust proxy",
    process.env.TRUSTED_PROXY_CIDRS.split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  );
const defaultContentSecurityPolicy =
  "default-src 'self'; media-src 'self' blob:; img-src 'self' blob: data:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'";
// Root SPA HTML only: existing Android 0.2.8 object-URL PDF/ICS reads.
const spaEntryContentSecurityPolicy = defaultContentSecurityPolicy + "; connect-src 'self' blob:";
app.use((req, res, next) => {
  res.set({
    "Content-Security-Policy":defaultContentSecurityPolicy,
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
  });
  if (req.path.startsWith("/api/"))
    res.set("Cache-Control", "private, no-store");
  next();
});
app.use("/api", (_, res, next) => {
  res.set("X-Robots-Tag", "noindex, nofollow");
  next();
});
app.use(["/api/economy/f2.expense","/api/economy/f2.contract"],express.json({limit:"9mb"}));
app.use("/api", express.json({ limit: "1mb" }), publicInput);
app.use("/api", monitor);
app.get("/api/health", health);
// Shared Notes authentication retains its original required-name contract.
app.use("/api/auth",handle(async(req,res,next)=>{
  if(req.path==="/features"||req.path==="/register"&&req.body?.deferName===true){
    res.locals.consultDeferredName=!!await purchaseFirstFor(req).released();
  }
  next();
}));
app.use("/api/auth", auth);
// A single eligibility projection governs the public roster and individual profile.
async function eligiblePublicCoaches(uid?: string) {
  const candidates=readPublicCoaches(await db("coaches").find(
    {active:true,...(uid?{uid}:{})},
    {projection:{_id:0,name:1,bio:1,uid:1,publicProfile:1}},
  ).toArray());
  if(!candidates.length)return [];
  const eligible=await User.find({
    _id:{$in:candidates.map(coach=>coach.uid)},blocked:{$ne:true},
    $or:[{role:"user"},{role:{$exists:false}}],
  }).select("_id").lean();
  const allowed=new Set(eligible.map(account=>String(account._id)));
  return candidates.filter(coach=>allowed.has(coach.uid));
}
async function publishedCoach(uid: string) {
  if(!/^[0-9a-f]{24}$/.test(uid))return undefined;
  const [coach]=await eligiblePublicCoaches(uid);
  return readPublishedCoach(coach);
}
app.get("/api/coaches",handle(async (_,res)=>{
  res.json(await eligiblePublicCoaches());
}));
app.get("/api/coaches/:uid/profile",handle(async(req,res)=>{
  const profile=await publishedCoach(String(req.params.uid));
  if(!profile)res.status(404).json({error:"معرفی عمومی مشاور در دسترس نیست."});
  else res.json(profile);
}));
async function publicOffers() {
  const offers = await db("offers")
    .find({ enabled: true }, { projection: { _id: 0, tier: 1, amount: 1, days: 1 } })
    .toArray();
  return displayedOffers(offers.map((offer) => ({
    ...offer,
    firstMonth: firstMonthPrice({
      tier: String(offer.tier),
      amount: Number(offer.amount),
      days: Number(offer.days),
    }),
  })));
}
app.get("/api/offers", handle(async (_,res) => { res.json(await publicOffers()); }));
app.get("/api/purchase-v2/public",handle(async(req,res)=>{res.json({available:!!await purchaseFirstFor(req).released()});}));
app.get("/api/payments/zibal-v2",handle(async(req,res)=>{
  try{if(await upgradeCallback(req.query.trackId,purchaseFirstFor(req)))return res.redirect("/app/?purchase-v2=return");}
  catch{return res.redirect("/app/?purchase-v2=review");}
  return purchaseFirstCallback(req,res);
}));
app.post("/api/payments/callback", callback);
// Dispatch historical legacy-format callbacks by the stored provider contract,
// never by a browser's claimed payment state. Ambiguous IDs require review.
app.get("/api/payments/zibal", handle(async(req,res,next)=>{
  const track=typeof req.query.trackId==="string" && /^[1-9]\d{0,18}$/.test(req.query.trackId)?req.query.trackId:null;
  if(track){
    const main=await db("orders").findOne({provider:"zibal",trackId:track},{projection:{_id:1}});
    const historical=await db("orders").findOne({paymentProvider:"zibal",zibalTrackId:track},{projection:{_id:1,number:1}});
    if(main&&historical)return res.redirect("/?payment=pending");
    if(historical){
      if(req.query.orderId!==undefined && req.query.orderId!==historical.number)return res.redirect("/?payment=unknown");
      return verifyZibal(req,res,next);
    }
  }
  return verify(req,res,next);
}));
app.get("/api/bridge", (_, res) => res.json({ enabled: enabled() }));
app.post("/api/bridge/login", redeem);
app.use("/api/support-v03/telegram",supportV03.service);
app.use("/api", requireAuth);
app.use("/api",requireStudentService);
app.use("/api/support-v03",supportV03.user);
app.get("/api/student-access",handle(async(req:Req,res)=>res.json(await workspaceAccess(req))));
app.use("/api/account-notifications",notificationPreferences);
app.use("/api/native-push",nativePush);
app.post("/api/account-avatar",handle(async(req:Req,res)=>res.json(await saveAvatarPreference(req.user!.id,req.body))));
app.use("/api/purchase-v2",createPurchaseFirstRouter());
app.get("/api/app/v1/contract", handle(async (req: Req, res) => {
  const uid = req.user!.id;
  const [coach, profile] = await Promise.all([
    db("coaches").findOne({ uid, active: true }, { projection: { _id: 1 } }),
    db("cases").findOne({ student: uid }, { projection: { closed: 1 } }),
  ]);
  const serviceLevel = coach ? undefined : await level(uid).catch(() => undefined);
  // Do not return credentials, identifiers, payment information or profile data.
  res.setHeader("Cache-Control", "no-store");
  res.json(appContract({
    managementRole: req.user!.role === "admin", activeCoach: !!coach, hasProfile: !!profile,
    closed: profile?.closed === true, serviceLevel, serverAt: new Date().toISOString(),
  }));
}));
app.use("/api/economy", economy);
app.get(
  "/api/bridge/status",
  handle(async (req: Req, res) =>
    res.json({
      enabled: enabled(),
      linked: !!(await db("links").findOne({ uid: req.user!.id })),
    }),
  ),
);
app.post("/api/bridge/link", redeem);
app.post("/api/bridge/unlink", unlink);
app.get(
  "/api/desk",
  handle(async (req: Req, res) => {
    const uid = req.user!.id;
    const coach = await db("coaches").findOne({ uid, active: true });
    const cases = await db("cases")
      .find(coach ? { coach: uid } : { student: uid })
      .sort({ updated: -1 })
      .toArray();
    // Batch current entitlement evidence for this coach's existing roster.
    // Keep historical cases, but separate them from the active work queue.
    const serviceCases = coach ? await (async () => {
      const students = [...new Set(cases.map((record) => String(record.student)).filter((student) => /^[a-f0-9]{24}$/.test(student)))];
      const now = new Date();
      const [orders, linked, accounts] = await Promise.all([
        db("orders").find({ student: { $in: students }, paid: true, until: { $gt: now } },
          { projection: { student:1,tier:1,kind:1,upgradeState:1,upgradeCycleId:1,upgradeFrom:1,paid:1,paymentState:1,coach:1,until:1,at:1,ref:1,amount:1 } }).toArray(),
        enabled() ? db("links").find({ uid: { $in: students }, until: { $gt: now } },
          { projection: { _id: 0, uid: 1 } }).toArray() : Promise.resolve([]),
        User.find({ _id: { $in: students } }).select("_id blocked").lean(),
      ]);
      const byAccount = new Map(accounts.map((account) => [String(account._id), account]));
      const tiersByStudent = new Map<string, unknown[]>();
      for (const order of orders.filter(o=>o.kind!=="upgrade")) {
        const student = String(order.student);
        if (!tiersByStudent.has(student)) tiersByStudent.set(student, []);
        tiersByStudent.get(student)!.push(effectiveCycleTier(order,orders)||order.tier);
      }
      const linkedStudents = new Set(linked.map((row) => String(row.uid)));
      return cases.map((record) => {
        const student = String(record.student);
        const account = byAccount.get(student);
        return { ...record, serviceState: describeCoachService({
          closed: record.closed === true, accountPresent: !!account, accountBlocked: account?.blocked === true,
          profileComplete: hasCompleteProfile({ grade: record.grade, goal: record.goal, consent: record.consent }),
          currentTiers: tiersByStudent.get(student) || [], linkedEntitlement: linkedStudents.has(student),
        }) };
      });
    })().catch(() => cases.map((record) => ({ ...record, serviceState: "review" as const }))) : cases;
    // Only the current account and its existing authorized cases; never return
    // raw style choices for another account or advertise them in public listings.
    const assignedCoaches=coach?[]:[...new Set(cases.filter(record=>!record.closed).map(record=>String(record.coach)).filter(coach=>/^[a-f0-9]{24}$/i.test(coach)))];
    const [avatarPreferences,reviewedCoaches]=await Promise.all([
      readAvatarPreferences([uid,...cases.map(record=>String(record.student)),...assignedCoaches]),
      assignedCoaches.length?db("coaches").find({uid:{$in:assignedCoaches},active:true},{projection:{_id:0,uid:1,name:1,publicProfile:1}}).toArray().catch(()=>[]):Promise.resolve([]),
    ]);
    const assignedProfiles=new Map(reviewedCoaches.map(record=>[String(record.uid),{name:typeof record.name==="string"?record.name.trim():undefined,photoPath:readApprovedCoachProfile(record.publicProfile)?.photoPath}]));
    const purchaseV2=!coach&&req.user?.role!=="admin"?await purchaseFirstFor(req).state(uid):undefined;
    const serviceEndsAt=purchaseV2?await studentServiceEndsAt(uid,purchaseFirstFor(req),Date.now(),purchaseV2):undefined;
    res.json({
      coach,
      avatar:avatarInfo(uid,avatarPreferences),
      cases: serviceCases.map(record=>{
        const scoped=record as {student?:unknown;coach?:unknown;closed?:boolean};
        const assigned=!coach&&!scoped.closed?assignedProfiles.get(String(scoped.coach)):undefined;
        return {...record,
          avatarPath:clayAvatarPath(String(scoped.student),avatarPreferences?.get(String(scoped.student))),
          // Only the current student's existing active assignment can supply a name.
          coachName:assigned?.name||undefined,
          ...(!coach&&!scoped.closed?{coachAvatarPath:assigned?.photoPath??clayAvatarPath(String(scoped.coach),avatarPreferences?.get(String(scoped.coach)))}:{})
        };
      }),
      ...(purchaseV2?.mode==="v2"?{purchaseV2}:{}),
      ...(purchaseV2?{serviceEndsAt}:{}),
      ...(accessEconomy(uid) ? { economy: true } : {}),
    });
  }),
);
const profile = z.object({
  grade: line,
  goal: line,
  school: text.max(140).optional(),
  average: text.max(20).optional(),
  weekly: z.coerce.number().int().min(0).max(168).optional(),
  dailyMinutes: z.number().int().min(0).max(1440).optional(),
  subjects: z
    .array(
      z.object({
        subject: text.max(80).min(1),
        rating: z.enum(ratings).or(z.literal("")),
        strong: text.max(400),
        weak: text.max(400),
      }),
    )
    .max(20)
    .optional(),
  books: text.max(500).optional(),
  courses: text.max(500).optional(),
  exams: text.max(500).optional(),
  examResult: text.max(500).optional(),
  resources: text,
  availability: text,
  level: text,
  preferred: id.or(z.literal("")),
  consent: z.literal(true),
});
app.post(
  "/api/profile",
  handle(async (req: Req, res) => {
    const student = req.user!.id,
      p = profile.parse(req.body);
    // Keep planner, analytics and advisor totals in weekly hours for older clients.
    if (p.dailyMinutes !== undefined) p.weekly = (p.dailyMinutes * 7) / 60;
    else if (p.weekly !== undefined)
      p.dailyMinutes = Math.round((p.weekly * 60) / 7);
    if (await db("coaches").findOne({ uid: student }))
      throw new ApiError(409, "حساب مشاور است.");
    const user = await User.findById(student).select("name");
    try {if(await purchaseFirstFor(req).saveProfile(student,p,user!.name)){res.json({ok:true});return;}} catch(e){throw purchaseProfileError(e);}
    if(p.preferred) {
      const preferred=await db("coaches").findOne({uid:p.preferred,active:true},{projection:{name:1,publicProfile:1}});
      const fields=preferred?coachServiceFields(preferred.name,readApprovedCoachProfile(preferred.publicProfile)?.fields):[];
      if(fields.length&&!coachMatchesGrade(fields,p.grade))
        throw new ApiError(400,"رشتهٔ این مشاور با رشتهٔ تحصیلی شما مطابقت ندارد.");
    }
    const oldPreference=p.preferred?await db("cases").findOne({student},{projection:{preferred:1}}):null;
    const profileWrite=await db("cases").updateOne(
      { student },
      {
        $set: { name: user!.name, ...p, updated: new Date() },
        $setOnInsert: { coach: "", created: new Date() },
      },
      { upsert: true },
    );
    if(profileWrite.modifiedCount||profileWrite.upsertedCount){
      await recordActivity({type:"profile-updated",actorRole:"student",actorId:student,key:randomUUID()});
      if(p.preferred&&oldPreference?.preferred!==p.preferred)await recordActivity({type:"advisor-selected",actorRole:"student",actorId:student,key:randomUUID()});
    }
    res.json({ ok: true });
  }),
);
app.use("/api/admin", requireAdmin, audit);
app.use("/api/admin/support-v03",supportV03.operator);
app.use("/api/admin/activity",adminActivity);
app.use("/api/admin/native-announcements",nativeAnnouncementsAdmin);
app.use("/api/admin/purchase-v2",createPurchaseFirstAdminRouter());
app.use("/api/admin/saie",createSaieKnowledgeAdminRouter());
app.use("/api/admin/office", office);
app.use("/api/service", service);
app.post("/api/admin/template", addTemplate);
app.get("/api/admin/insights", insights);
app.use("/api/live", live);
app.use("/api/groups", groups);
app.get("/api/pulse", pulse);
app.use("/api/admin/library", library);
app.get("/api/catalog", catalog);
app.use("/api/exams", exams);
app.use("/api/admin/finance", finance);
app.use("/api/billing", billing);
app.get(
  "/api/admin/overview",
  handle(async (_, res) => {
    const [records, coaches, accounts] = await Promise.all([
      db("cases")
        .find(
          {},
          {
            projection: {
              student: 1,
              name: 1,
              coach: 1,
              grade: 1,
              preferred: 1,
              closed: 1,
              goal: 1,
              consent: 1,
            },
          },
        )
        .toArray(),
      db("coaches").find().toArray(),
      // Legacy accounts with no stored role retain the ordinary-user default.
      // Do not load contact details, credentials or verification records.
      User.find({ $or: [{ role: "user" }, { role: { $exists: false } }] })
        .select("_id name blocked createdAt").lean(),
    ]);
    const byAccount = new Map(accounts.map((account) => [String(account._id), account]));
    const existing = new Set(records.map((record) => String(record.student)));
    const staff = new Set(coaches.map((coach) => String(coach.uid)));
    const registeredAccounts = accounts
      .filter((account) => !existing.has(String(account._id)) && !staff.has(String(account._id)))
      .sort((a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0))
      .map((account) => ({
        student: String(account._id),
        name: account.name,
        blocked: account.blocked === true,
        registeredAt: account.createdAt,
      }));
    // Complete-profile evidence is returned as a boolean; goals and consent
    // records themselves are deliberately omitted from this roster response.
    const cases = records.map(({ goal, consent, ...record }) => {
      const account = byAccount.get(String(record.student));
      return {
        ...record,
        profileComplete: hasCompleteProfile({ grade: record.grade, goal, consent }),
        accountPresent: !!account,
        accountBlocked: account?.blocked === true,
        registeredAt: account?.createdAt,
      };
    });
    // A legacy active flag is not evidence of public eligibility or sellable
    // capacity. Use the same minimal account/name rules as the public roster.
    const publicEligibleIds = new Set(readPublicCoaches(coaches.filter((c) => c.active === true))
      .filter((c) => {
        const account = byAccount.get(c.uid);
        return !!account && account.blocked !== true;
      }).map((c) => c.uid));
    // Existing published version records only; no extra tracking or personal
    // identifiers returned for this snapshot. Drafts are stored separately.
    const publishedCount = await db("versions").aggregate([
      { $match: { student: { $in: records.map(record => String(record.student)) }, at: { $type: "date", $lte: new Date() } } },
      { $group: { _id: "$student" } },
      { $count: "count" },
    ]).toArray().then(rows=>Number(rows[0]?.count??0)).catch(()=>null);
    res.json({
      cases,
      publishedPlanCases: publishedCount,
      coaches: coaches.map((c) => ({ ...c, publicEligible: publicEligibleIds.has(String(c.uid)) })),
      registeredAccounts,
    });
  }),
);
app.post(
  "/api/admin/coach",
  handle(async (req, res) => {
    const { email, bio, capacity, active, commission, limited } = z
      .object({
        email: z.string().email(),
        bio: line,
        capacity: z.number().int().min(1).max(500),
        active: z.boolean(),
        limited: z.boolean().default(false),
        commission: z.number().int().min(0).max(100).nullable().default(null),
      })
      .parse(req.body);
    const runtime=purchaseFirstFor(req);
    await runtime.capacityWrite(async session=>{
    const opt=session?{session}:{};
    const user = await User.findOne({
      email: email.trim().toLowerCase(),
      blocked: { $ne: true },
    }).select("name email").session(session??null);
    if (!user || (await db("cases").findOne({ student: String(user._id) },opt)))
      throw new ApiError(
        400,
        "یک حساب ثبت‌شده بدون پروندهٔ دانش‌آموز انتخاب کنید.",
      );
    const uid = String(user._id);
    const assigned = await db("cases").countDocuments({ coach: uid },opt);
    const reserved=await runtime.reservedSeats(uid,session);
    if (assigned+reserved > capacity)
      throw new ApiError(409, "ظرفیت از تعداد دانش‌آموزان فعلی کمتر است.");
    if (!active && (assigned||reserved))
      throw new ApiError(
        409,
        "قبل از غیرفعال‌سازی، دانش‌آموزان را به مشاور دیگری منتقل کنید.",
      );
    const savedCoach=await db("coaches").updateOne(
      { uid },
      {
        $set: {
          email: user.email,
          name: user.name,
          bio,
          capacity,
          active,
          commission,
          limited,
        },
      },
      { upsert: true,...opt },
    );
    if(savedCoach.modifiedCount||savedCoach.upsertedCount)await recordActivity({type:"account-status-changed",actorRole:"admin",actorId:(req as Req).user!.id,subjectId:uid,key:randomUUID()},session);
    });
    res.json({ ok: true });
  }),
);
// Only the existing requireAdmin + audit boundary can write reviewed public profiles.
app.post(
  "/api/admin/coach-public-profile",
  handle(async (req, res) => {
    const input=z.object({
      uid:z.string().regex(/^[0-9a-f]{24}$/),
      action:z.enum(["draft","publish","withdraw"]),
      draft:coachProfileDraft.optional(),
      confirmed:z.boolean().default(false),
    }).parse(req.body);
    let result;
    if(input.action==="withdraw") {
      if(!input.confirmed) throw new ApiError(400,"تأیید لغو انتشار الزامی است.");
      result=await db("coaches").updateOne({uid:input.uid},{$unset:{publicProfile:""},$set:{publicProfileWithdrawnAt:new Date().toISOString()}});
    } else {
      if(!input.draft) throw new ApiError(400,"اطلاعات پیش‌نویس لازم است.");
      if(input.action==="publish"&&!input.confirmed) throw new ApiError(400,"بازبینی اطلاعات عمومی را تأیید کنید.");
      const coachRecord=await db("coaches").findOne({uid:input.uid},{projection:{name:1}});
      const declared=confirmedCoachRoster(coachRecord?.name);
      if(declared&&(input.draft.fields.length!==declared.fields.length||!declared.fields.every(field=>input.draft!.fields.includes(field))))
        throw new ApiError(400,"رشته‌های مشاور باید با تقسیم‌بندی تأییدشدهٔ مجموعه تطابق داشته باشند.");
      const fields=input.action==="publish"
        ? {publicProfileDraft:input.draft,publicProfile:reviewedCoachProfile(input.draft,input.confirmed,new Date().toISOString())}
        : {publicProfileDraft:input.draft};
      result=await db("coaches").updateOne({uid:input.uid},{$set:fields,...(input.action==="publish"?{$unset:{publicProfileWithdrawnAt:""}}:{})});
    }
    if(!result.matchedCount)throw new ApiError(404,"مشاور پیدا نشد.");
    res.json({ok:true});
  }),
);
app.post(
  "/api/admin/assign",
  handle(async (req, res) => {
    const { student, coach, expected, closed } = z
      .object({
        student: id,
        coach: id.or(z.literal("")),
        closed: z.boolean().default(false),
        expected: id.or(z.literal("")).optional(),
      })
      .parse(req.body);
    const runtime=purchaseFirstFor(req);
    await runtime.capacityWrite(async session=>{
    if(await runtime.hasV2(student,session))throw new ApiError(409,"تخصیص این پرونده از مسیر خرید جدید و بررسی خدمت انجام می‌شود.");
    const opt=session?{session}:{};
    const previous = await db("cases").findOne({ student },opt);
    if (!previous) throw new ApiError(404, "پرونده پیدا نشد.");
    if (expected !== undefined && expected !== previous.coach)
      throw new ApiError(
        409,
        "این پرونده در پنل دیگری تغییر کرده. فهرست را تازه کن.",
      );
    if (closed && coach)
      throw new ApiError(
        400,
        "برای بایگانی، ابتدا گزینهٔ بدون مشاور را انتخاب کن.",
      );
    if (previous.coach !== coach || !!previous.closed !== closed) {
      let slot: number | null = null;
      if (coach) {
        const c = await db("coaches").findOne({ uid: coach, active: true },opt);
        const occupied = new Set(await db("cases").distinct("slot", { coach },opt));
        if (!c || (await db("cases").countDocuments({coach},opt))+(await runtime.reservedSeats(coach,session)) >= c.capacity)
          throw new ApiError(409, "ظرفیت تکمیل شده یا مشاور در دسترس نیست.");
        const supported=coachServiceFields(c.name,readApprovedCoachProfile(c.publicProfile)?.fields);
        if(supported.length&&previous.coach!==coach&&!coachMatchesGrade(supported,previous.grade??""))
          throw new ApiError(400,"رشتهٔ مشاور با رشتهٔ دانش‌آموز مطابقت ندارد.");
        slot = 0;
        while (occupied.has(slot)) slot++;
      }
      const result = await db("cases").updateOne(
        { student, coach: previous.coach },
        { $set: { coach, slot, closed, updated: new Date() } },opt,
      );
      if (!result.matchedCount)
        throw new ApiError(409, "تخصیص هم‌زمان تغییر کرد.");
      if(result.modifiedCount)await recordActivity({type:"advisor-assigned",actorRole:"admin",actorId:(req as Req).user!.id,subjectId:student,key:randomUUID()},session);
    }
    });
    res.json({ ok: true });
  }),
);
app.use("/api/advisor", advisor);
app.use("/api/study", study);
app.use("/api", notFound);
const root = fileURLToPath(new URL("../dist/", import.meta.url));
// Profile publication and search indexing are separate decisions. A reviewed
// profile is publicly viewable, but is noindex until an explicit search policy
// and advisor consent are available. No cached profile can survive withdrawal.
app.get("/coach/:uid",handle(async(req,res)=>{
  res.set({"Cache-Control":"private, no-store","X-Robots-Tag":"noindex, follow"});
  try {
    const profile=await publishedCoach(String(req.params.uid));
    if(!profile){res.status(404).type("html").send(renderPublicCoachPage());return;}
    const photoPath=profile.profile.photoPath;
    const photoExists=photoPath?await stat(root+photoPath.slice(1)).then(f=>f.isFile()).catch(()=>false):false;
    const purchaseFirstAvailable=!!await purchaseFirstFor(req).released();
    res.type("html").send(renderPublicCoachPage(profile,photoExists,false,purchaseFirstAvailable));
  } catch {
    res.status(503).type("html").send(renderPublicCoachPage(undefined,false,true));
  }
}));
app.get("/index.html", (_, res) => res.redirect(301, "/"));
const verification = process.env.CONSULT_GOOGLE_SITE_VERIFICATION?.trim();
if (verification && !/^[a-zA-Z0-9_-]{10,256}$/.test(verification))
  throw Error("Use only the Search Console HTML tag content value");
app.get("/",handle(async (_, res) => {
  const html = await publicDocument("index", publicOffers);
  res.set({"Cache-Control":"private, no-store","Content-Security-Policy":spaEntryContentSecurityPolicy}).type("html").send(verification
    ? html.replace("</head>", '<meta name="google-site-verification" content="' + verification + '"></head>')
    : html);
}));
app.get("/coaches.html",handle(async (_, res) => {
  const html = await publicDocument("coaches", () => eligiblePublicCoaches());
  res.set("Cache-Control", "private, no-store").type("html").send(html);
}));
app.use("/app", (req,res,next) => {
  res.set({"X-Robots-Tag":"noindex, nofollow","Cache-Control":"private, no-store"});
  // The direct account shell now also opens in the native WebView. Preserve the
  // existing root SPA-only same-origin Blob download permission; no external
  // connect-src relaxation, and login/signup retain their original CSP.
  if(req.path==="/")res.set("Content-Security-Policy",spaEntryContentSecurityPolicy);
  next();
});
app.use("/downloads/consulting",createAndroidReleaseRouter());
app.use(createPurchaseV2PublicDocuments(req=>purchaseFirstFor(req).released()));
app.use(
  express.static(root, {
    setHeaders(res, file) {
      if (file.startsWith(root + "app/")) return;
      // Vite emits these JS/CSS files with content hashes. Reuse them across
      // trusted app/WebView entries without repeated conditional round trips.
      // All HTML, API, credentials and purchase/account responses stay uncached.
      if(file.startsWith(root+"assets/")&&/^(?:[A-Za-z0-9_-]+-)?[A-Za-z0-9_-]{8}\.(?:js|css)$/.test(file.slice((root+"assets/").length)))
        res.setHeader("Cache-Control","public, max-age=31536000, immutable");

      if (
        file.endsWith(".html") ||
        file.endsWith("sitemap.xml") ||
        file.endsWith("robots.txt")
      )
        res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
      if (file.endsWith("offline.html"))
        res.setHeader("X-Robots-Tag", "noindex, follow");
    },
  }),
);
app.get("*", (_, res) => res.status(404).set("X-Robots-Tag","noindex, follow").type("html")
  .send('<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,follow"><title>صفحه پیدا نشد | سمپا مشاوره</title><link rel="stylesheet" href="/reading.css"><body class="reading"><main><h1>صفحه پیدا نشد</h1><a href="/">خانهٔ سمپا مشاوره</a> · <a href="/guides.html">مجلهٔ سمپا</a></main></body></html>'));
app.use(errorHandler);
