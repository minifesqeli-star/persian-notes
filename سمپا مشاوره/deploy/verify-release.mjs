import { Secret, TOTP } from "otpauth";
import { blank } from "../plan.ts";
import assert from "node:assert/strict";
import { promisify } from "node:util";
import { execFile, execFileSync, spawn, spawnSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { once } from "node:events";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import mongoose from "mongoose";
import { MongoMemoryServer, MongoMemoryReplSet } from "mongodb-memory-server";

const dir = await mkdtemp(join(tmpdir(), "sampa-release-"));
const cwd = join(dir, "sampa-consulting");
let mongo;
let child;
async function stop() {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const exit = once(child, "exit");
  const limit = setTimeout(() => child.kill("SIGKILL"), 6000);
  child.kill();
  try {
    await exit;
  } finally {
    clearTimeout(limit);
  }
}

try {
  execFileSync("sha256sum", ["-c", "sampa-consulting.tar.gz.sha256"], {
    cwd: "build",
    stdio: "inherit",
  });
  execFileSync("tar", ["-xzf", "build/sampa-consulting.tar.gz", "-C", dir]);
  // Use only an isolated local database and synthetic accounts. Never inherit provider credentials.
  mongo = await MongoMemoryServer.create();
  const socket = createServer();
  socket.listen(0, "127.0.0.1");
  await once(socket, "listening");
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  const env = {
    PATH: process.env.PATH,
    CONSULT_PORT: String(port),
    CONSULT_MONGO_URI: mongo.getUri("consult_release"),
    JWT_SECRET: randomBytes(48).toString("hex"),
    EMAIL_VERIFICATION: "false",
  };
  const base = "http://127.0.0.1:" + port;
  const entry = ["api/start.mjs"];
  await writeFile(join(cwd, ".env"), "MAIL_DEBUG=true\n");
  for (const [override, expected] of [
    [{ CONSULT_MONGO_URI: "" }, /CONSULT_MONGO_URI/],
    [{ CONSULT_ZIBAL_MERCHANT: "zibal" }, /sandbox/],
    [{ ZIBAL_MERCHANT: "zibal" }, /sandbox/],
    [{ EMAIL_VERIFICATION: "true" }, /RESEND_API_KEY/],
  ]) {
    const res = spawnSync(process.execPath, entry, {
      cwd,
      env: { ...env, ...override },
      encoding: "utf8",
      timeout: 10000,
    });
    assert.equal(res.status, 1, res.stderr);
    assert.match(res.stderr, expected);
  }
  async function start() {
    child = spawn(process.execPath, entry, {
      env,
      cwd,
      stdio: ["ignore", "inherit", "inherit"],
    });
    for (let i = 0; i < 120; i++) {
      if (child.exitCode !== null) throw Error("Server failed to start");
      const res = await fetch(base + "/api/health", {
        signal: AbortSignal.timeout(2000),
      }).catch(() => null);
      if (res?.ok && (await res.json()).ok) return;
      await sleep(100);
    }
    throw Error("Health endpoint not ready");
  }
  await start();
  const html = await (await fetch(base)).text();
  assert.ok(html.includes("<h1") && html.includes("application/ld+json"));
  assert.ok(!html.includes("google-site-verification"));
  const xml = await (await fetch(base + "/sitemap.xml")).text();
  assert.ok(!html.includes('href="/sample.html"'));
  assert.ok(!xml.includes("/sample.html"));
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
    (m) => new URL(m[1]),
  );
  // The retired sample page no longer contributes to the sitemap. Require
  // each supported page so duplicates cannot hide a missing purchase route.
  const paths = new Set(urls.map((url) => url.pathname));
  for (const path of [
    "/", "/download.html", "/plans.html", "/terms.html", "/privacy.html", "/about.html",
    "/consulting.html", "/guides.html", "/daily-study.html", "/study-plan.html",
    "/exam-analysis.html", "/math-books.html", "/daily-test-count.html", "/finals-konkur-plan.html", "/study-report.html",
  ]) assert.ok(paths.has(path), path);
  for (const asset of ["/auth-v2.js", "/auth-v2.css"]) {
    assert.ok(html.includes('"' + asset + '"'), asset);
    assert.equal((await fetch(base + asset)).status, 200, asset);
  }
  assert.equal((await fetch(base + "/sample.html")).status, 404);
  const titles = new Set();
  for (const url of urls) {
    assert.equal(url.origin, "https://sampastudy.ir");
    const page = await fetch(base + url.pathname);
    assert.equal(page.status, 200);
    const text = await page.text();
    assert.equal((text.match(/<h1[> ]/g) || []).length, 1, url.pathname);
    assert.ok(text.includes('rel="canonical" href="' + url.href + '"'));
    assert.ok(
      text.includes('name="twitter:card" content="summary_large_image"'),
    );
    const schema = JSON.parse(
      text.match(/<script type="application\/ld\+json">(.+?)<\/script>/s)[1],
    );
    assert.ok(schema["@graph"].some((item) => item.url === url.href));
    titles.add(text.match(/<title>(.+?)<\/title>/)[1]);
  }
  assert.equal(titles.size, urls.length);
  assert.equal(
    (await fetch(base + "/sampa-consulting.jpg")).headers.get("content-type"),
    "image/jpeg",
  );
  assert.equal((await fetch(base + "/missing-guide.html")).status, 404);
  assert.doesNotMatch(html, /demoSwitcher|demo\.(css|js)/);
  assert.match(html, /src="\/assets\/index-.*\.js"/);
  for (const [, asset] of html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)) {
    assert.equal((await fetch(base + asset)).status, 200, asset);
  }
  for (const path of [
    "/demo.js",
    "/demo.css",
    "/.env",
    "/api/start.mjs",
    "/api/start-telegram.mjs",
    "/api/migrate.mjs",
    "/api/coach-profile-owner-update.mjs",
    "/api/admin.mjs",
  ]) {
    assert.ok([401, 404].includes((await fetch(base + path)).status), path);
  }
  let grant = "";
  let managerToken;
  async function api(path, expected, body, token) {
    const response = await fetch(base + "/api/" + path, {
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
        ...(grant && token === managerToken ? { cookie: grant } : {}),
      },
      method: body ? "POST" : "GET",
      body: body ? JSON.stringify(body) : undefined,
    });
    assert.equal(response.status, expected, path);
    if (expected >= 400) return;
    if (path === "auth/admin-session" && body) {
      const session = response.headers.get("set-cookie");
      assert.ok(session?.includes("Secure") && session.includes("HttpOnly"));
      grant = session.split(";")[0];
    }
    return response.json();
  }
  await api("desk", 401);
  assert.deepEqual(await api("coaches", 200), []);
  const creds = {
    email: "release-test@example.org",
    password: randomBytes(24).toString("hex"),
  };
  const user = await api("auth/register", 201, {
    ...creds,
    name: "کاربر آزمون",
    acceptTerms: true,
  });
  assert.equal(user.user.role, "user");
  await api("admin/overview", 403, undefined, user.token);
  const profile = {
    grade: "دوازدهم تجربی",
    goal: "پزشکی",
    availability: "",
    resources: "",
    level: "",
    consent: true,
    preferred: "",
  };
  await api("profile", 200, profile, user.token);
  const managerEmail = "release-manager@example.org";
  const coachEmail = "release-coach@example.org";
  const register = (email, name) =>
    api("auth/register", 201, {
      email,
      name,
      password: randomBytes(24).toString("hex"),
      acceptTerms: true,
    });
  managerToken = (await register(managerEmail, "مدیر آزمون")).token;
  const coach = await register(coachEmail, "مشاور آزمون");
  await stop();
  // Configure a temporary operator for this isolated database only.
  const secret = new Secret({ size: 20 });
  env.CONSULT_GOOGLE_SITE_VERIFICATION = "test_owner_verification";
  env.ADMIN_EMAILS = managerEmail;
  env.ADMIN_TOTP_SECRETS = JSON.stringify({ [managerEmail]: secret.base32 });
  await start();
  assert.ok(
    (await (await fetch(base)).text()).includes(
      'name="google-site-verification" content="test_owner_verification"',
    ),
  );
  const { token } = await api("auth/login", 200, creds);
  const desk = await api("desk", 200, undefined, token);
  assert.equal(desk.cases.length, 1);
  assert.equal(desk.cases[0].goal, profile.goal);
  assert.equal(desk.cases[0].student, user.user.id);
  // The local command only affects the requested administrator. Other users
  // and the usual TOTP flow must still work on the same server.
  function configure(mode, email, input = "", status = 0) {
    const res = spawnSync(process.execPath, ["api/admin.mjs", mode, email], {
      env,
      cwd,
      encoding: "utf8",
      input,
      timeout: 20000,
    });
    if (input) assert.ok(!(res.stdout + res.stderr).includes(input));
    assert.equal(res.status, status, res.stderr);
  }
  const owner = {
    email: "release-owner@example.org",
    password: randomBytes(20).toString("hex"),
  };
  configure("password-only", creds.email, owner.password, 1);
  configure("password-only", owner.email, "short", 1);
  configure("password-only", owner.email, owner.password);
  const initial = await api("auth/login", 200, owner);
  assert.equal(initial.user.role, "admin");
  assert.deepEqual(
    await api("auth/admin-session", 200, undefined, initial.token),
    { verified: true, remaining: null },
  );
  await api("admin/overview", 200, undefined, initial.token);
  await api("admin/finance", 200, undefined, initial.token);
  await api("admin/overview", 403, undefined, token);
  const changed = { ...owner, password: randomBytes(20).toString("hex") };
  configure("password-only", owner.email, changed.password);
  await api("admin/overview", 401, undefined, initial.token);
  await api("auth/login", 401, owner);
  const renewed = await api("auth/login", 200, changed);
  await api("admin/overview", 200, undefined, renewed.token);
  configure("require-totp", owner.email);
  await api("admin/overview", 401, undefined, renewed.token);
  const restored = await api("auth/login", 200, changed);
  await api("admin/overview", 403, undefined, restored.token);
  assert.equal(
    (await api("auth/admin-session", 200, undefined, restored.token)).verified,
    false,
  );
  await api("admin/overview", 403, undefined, managerToken);
  await api(
    "auth/admin-session",
    200,
    { code: new TOTP({ secret }).generate() },
    managerToken,
  );
  await api("admin/overview", 200, undefined, managerToken);
  await api(
    "admin/coach",
    200,
    { email: coachEmail, bio: "تجربی", capacity: 3, active: true },
    managerToken,
  );
  await api(
    "admin/assign",
    200,
    { student: user.user.id, coach: coach.user.id },
    managerToken,
  );
  // Actual standalone SAIE: data is bundled as review-only metadata and
  // cannot be fetched via public static paths or treated as active evidence.
  for(const privateReference of ["evidence-v1.json","observed-scopes-v1405.json","current-textbook-catalogue-candidates.json"])assert.equal((await fetch(base+"/data/saie/"+privateReference)).status,404);
  await api("admin/saie/ledger?kind=evidence&academicYear=general",403,undefined,token);
  let bundledEvidence;
  for(const [kind,year] of [["curriculum","1405-1406"],["calendar","1405-1406"],["coverage","1405-1406"],["phases","general"],["evidence","general"]]){
    const preview=await api("admin/saie/bundled?kind="+kind+"&academicYear="+year,200,undefined,managerToken);
    assert.equal(preview.state,"bundled-draft");assert.match(preview.digest,/^[a-f0-9]{64}$/);if(kind==="evidence")bundledEvidence=preview;
  }
  const priorLedger=await api("admin/saie/ledger?kind=evidence&academicYear=general",200,undefined,managerToken);assert.equal(priorLedger.activeId,null);
  await api("admin/saie/import-bundled",200,{kind:"evidence",academicYear:"general",expectedRevision:priorLedger.revision,digest:bundledEvidence.digest},managerToken);
  const draftLedger=await api("admin/saie/ledger?kind=evidence&academicYear=general",200,undefined,managerToken);assert.equal(draftLedger.activeId,null);assert.equal(draftLedger.versions[0].status,"draft");
  const saiePath="advisor/"+user.user.id+"/saie-context";await api(saiePath,403,undefined,token);
  const saie=await api(saiePath,200,undefined,coach.token);assert.equal(saie.mode,"local");assert.equal(saie.latestExam,null);assert.equal(saie.knowledge.versions.evidence,null);assert.ok(saie.knowledge.bundledDrafts.some(x=>x.kind==="evidence"));
  const study = "study/" + user.user.id;
  const plan = blank();
  plan.cells["0_0"] = {
    subject: "شیمی",
    topic: "محلول",
    categoryId: "",
    testCount: "15",
  };
  const request = { plan, rev: 0, mode: "publish" };
  await api(study + "/plan", 403, request, token);
  await api(study + "/plan", 200, request, coach.token);
  // Assignment alone must not grant access. Seed only this disposable replica.
  await api(study, 403, undefined, token);
  const local = await mongoose.createConnection(mongo.getUri("consult_release")).asPromise();
  try {
    await local.db.collection("consult_orders").insertOne({
      number:randomUUID(),student:user.user.id,coach:coach.user.id,tier:"smart",
      paid:true,at:new Date(),until:new Date(Date.now()+86400000),
      ref:"release-test-"+randomUUID(),amount:1190000,payout:0,days:1,
    });
  } finally { await local.close(); }
  const studentCopy = await api(study, 200, undefined, token);
  assert.equal(studentCopy.current.plan.cells["0_0"].topic, "محلول");
  await api(
    study + "/report",
    200,
    {
      version: studentCopy.current._id,
      key: "0_0",
      minutes: 30,
      tests: 10,
      note: "",
      done: true,
    },
    token,
  );
  const coachCopy = await api(study, 200, undefined, coach.token);
  assert.equal(coachCopy.reports[0].minutes, 30);
  await api("admin/finance", 200, undefined, managerToken);
  await api("auth/logout", 200, {}, token);
  await api("desk", 401, undefined, token);
  await stop();
  await mongo.stop();
  mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  env.CONSULT_MONGO_URI = mongo.getUri("consult_release_economy");
  for (const action of ["up", "up", "down", "up"]) {
    await promisify(execFile)(process.execPath, ["api/migrate.mjs", action], {
      cwd,
      env,
      timeout: 30000,
    });
    console.log("Economy migration", action);
  }
  await start();
  const tester = await register("economy-release@example.org", "عضو آزمون");
  await api("economy", 403, undefined, tester.token);
  await stop();
  env.economy_v1_enabled = "true";
  env.ECONOMY_ROLES = JSON.stringify({ [tester.user.id]: ["owner"] });
  await start();
  const dashboard = await api("economy", 200, undefined, tester.token);
  assert.equal(dashboard.rates.length, 77);
  assert.equal(dashboard.scm, null);
  const review = await api(
    "economy/reconcile",
    200,
    { input: {}, reason: "بررسی دفتر خالی", nonce: randomUUID() },
    tester.token,
  );
  assert.equal(review.ok, true);
  assert.equal(review.lines, 0);
  console.log("Economy release passed with payment and SCM disabled");
  await stop();
  env.finance_v2_enabled = "true";
  env.FINANCE_DOCUMENT_KEY = randomBytes(32).toString("base64");
  env.FINANCE_BACKUP_DIR = dir;
  await promisify(execFile)(process.execPath, ["api/migrate.mjs", "up"], {cwd, env, timeout:30000});
  await start();
  assert.equal((await api("economy",200,undefined,tester.token)).finance2,true);
  const fiscal = await api("economy/f2.open",200,{
    input:{year:1403,month:1,due:"2025-01-01T00:00:00.000Z",calls:"pending",refundDays:7},
    reason:"آزمون بسته مستقل",nonce:randomUUID(),
  }, tester.token);
  const report = await fetch(base+"/api/economy/v2/report?scope=month&format=pdf&period="+fiscal.id,{headers:{Authorization:"Bearer "+tester.token}});
  assert.equal(report.status,200);
  assert.equal(Buffer.from(await report.arrayBuffer()).subarray(0,4).toString(),"%PDF");
  console.log("Finance 2 release passed with isolated backup, migration, ledger and PDF");

  console.log(
    "Release passed: standalone server, static assets, account creation, authorization, persistent profile, login, scoped password-only admin, revocation, admin factor, assignments, plan publishing, reports, finance access and logout.",
  );
} finally {
  await stop();
  await mongo?.stop();
  await rm(dir, { recursive: true, force: true });
}
