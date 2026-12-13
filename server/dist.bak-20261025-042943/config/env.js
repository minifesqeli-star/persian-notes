import path from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
/* Some shells leak PORT=0 / PORT="" into the environment. Such a value would
   beat every .env file below (dotenv never overrides existing vars) and trip
   the port guard into the 4000 default — the exact EADDRINUSE case when a
   second copy of the app runs beside the first. Drop a non-numeric/zero PORT
   BEFORE the files load so the .env value applies; a REAL port still wins. */
if (process.env.PORT !== undefined && !(Number(process.env.PORT) > 0)) {
    delete process.env.PORT;
}
/* Load the project-root .env FIRST (the location the README documents:
   `cp .env.example .env` at the repo root), then the cwd .env. In dev the
   cwd is server/, so a root .env used to be silently ignored — a root-level
   PORT (e.g. a deploy copy running beside the main checkout) never applied.
   dotenv does not override already-set vars, so first file wins per key. */
const envDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), // server/src/config | server/dist/config
'..', '..'); // …/server
for (const candidate of [path.join(envDir, '.env'), path.join(path.resolve(envDir, '..'), '.env')]) {
    if (existsSync(candidate))
        dotenv.config({ path: candidate });
}
dotenv.config();
function required(name, fallback) {
    const v = process.env[name] ?? fallback;
    if (v === undefined)
        throw new Error(`متغیر محیطی ${name} تنظیم نشده است`);
    return v;
}
/** seed the demo account on startup by default in development (the in-memory
 *  DB is wiped on every restart, so without this the demo login always fails) */
function env_nodeEnv() {
    return process.env.NODE_ENV ?? 'development';
}
export const env = {
    /* guard against PORT=0 / PORT="" leaking into the environment (Number("")
       is 0, and ?? only covers undefined) — fall back to the real dev port */
    port: Number(process.env.PORT) > 0 ? Number(process.env.PORT) : 4000,
    nodeEnv: process.env.NODE_ENV ?? 'development',
    mongoUri: process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/persian-notes',
    allowDbFallback: (process.env.ALLOW_DB_FALLBACK ?? 'true') === 'true',
    seedOnStart: (process.env.SEED_ON_START ?? (env_nodeEnv() === 'production' ? 'false' : 'true')) === 'true',
    /* JWT_SECRET must be explicit in production — the well-known dev fallback
       would let anyone forge session tokens on a deployed instance (the token
       is the ONLY identity proof in this API, so its secret is crown jewels). */
    jwtSecret: (() => {
        const v = process.env.JWT_SECRET ?? 'dev-only-secret-change-me';
        if (env_nodeEnv() === 'production' && v === 'dev-only-secret-change-me') {
            throw new Error('JWT_SECRET must be set to a strong random value in production');
        }
        return v;
    })(),
    jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '7d',
    /* BOOTSTRAP admins — emails listed here get admin rights and are promoted
       in the DB on their first admin call. The DB flag (User.role) is the
       runtime source of truth; this list is how the FIRST admin appears on a
       fresh deployment without a manual shell session. */
    adminEmails: (process.env.ADMIN_EMAILS ?? '')
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean),
    ai: {
        provider: (process.env.AI_PROVIDER ?? 'local'),
        openai: {
            apiKey: process.env.OPENAI_API_KEY ?? '',
            baseUrl: process.env.OPENAI_BASE_URL ?? 'https://api.openai.com/v1',
            model: process.env.OPENAI_MODEL ?? 'gpt-4o-mini',
            timeoutMs: Number(process.env.OPENAI_TIMEOUT_MS ?? 60000),
            /* optional completion budget. Reasoning models receive it as
               `max_completion_tokens`, legacy models as `max_tokens`. */
            maxTokens: (() => {
                const v = Number(process.env.OPENAI_MAX_TOKENS ?? '');
                return Number.isFinite(v) && v > 0 ? Math.floor(v) : undefined;
            })(),
            /* reasoning effort is sent ONLY for reasoning models that accept it */
            reasoningEffort: (() => {
                const v = (process.env.OPENAI_REASONING_EFFORT ?? '').trim().toLowerCase();
                if (v === 'low' || v === 'medium' || v === 'high')
                    return v;
                return null;
            })(),
        },
        /* master secret for encrypting user API keys at rest. Production must
           provide AI_KEY_SECRET (or JWT_SECRET, which is already mandatory and
           strong in production). The value never leaves the server. */
        keySecret: process.env.AI_KEY_SECRET ?? process.env.JWT_SECRET ?? 'dev-only-secret-change-me',
        /* self-hosted OpenAI-compatible servers (Ollama/LM Studio) need private
           URLs; the deployment opts in explicitly, never the client. */
        allowPrivateBaseUrls: (process.env.AI_ALLOW_PRIVATE_BASE_URL ?? 'false') === 'true',
    },
    /* Optional web-research source. Serper is a Google Search API, NOT an LLM:
       it only supplies real snippets/links that the local structurer can turn
       into a source-faithful draft. The key is server-only. */
    serper: {
        apiKey: process.env.SERPER_API_KEY ?? '',
        timeoutMs: Math.max(2_000, Number(process.env.SERPER_TIMEOUT_MS ?? 20_000) || 20_000),
        maxResults: Math.min(10, Math.max(3, Number(process.env.SERPER_MAX_RESULTS ?? 8) || 8)),
    },
};
