/* ════════════════════════════════════════════════════════════════════════
   SERPER WEB RESEARCH — a small, server-only Google Search client.

   This is deliberately NOT an LLM client: Serper returns search results, not
   generated prose. The AI-notes route uses these snippets as SOURCE text for
   the existing deterministic structurer, so every sentence in the resulting
   draft still comes from a real source (and its link is kept in the note).

   Security / robustness:
     · the key is read from the server env and never logged or returned
     · the endpoint is fixed; redirects are refused
     · bounded timeout and response size
     · only `q` is sent: `num`/`hl` triggered upstream 403s on this key
   ════════════════════════════════════════════════════════════════════════ */

import { env } from '../../config/env.js';

const SERPER_ENDPOINT = 'https://google.serper.dev/search';
const MAX_RESPONSE_BYTES = 600_000;
const MAX_SNIPPET_CHARS = 700;
const MAX_SOURCE_CHARS = 20_000;

export type WebSourceKind = 'organic' | 'answer' | 'knowledge';

export interface WebSource {
  title: string;
  link: string;
  snippet: string;
  kind: WebSourceKind;
}

export interface WebResearchResult {
  query: string;
  sources: WebSource[];
}

export class SerperError extends Error {
  readonly status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.name = 'SerperError';
    this.status = status;
  }
}

interface SerperResponse {
  answerBox?: {
    title?: unknown;
    answer?: unknown;
    snippet?: unknown;
    link?: unknown;
  };
  knowledgeGraph?: {
    title?: unknown;
    description?: unknown;
    descriptionLink?: unknown;
  };
  organic?: Array<{
    title?: unknown;
    link?: unknown;
    snippet?: unknown;
  }>;
}

export function isSerperConfigured(): boolean {
  return Boolean(env.serper.apiKey.trim());
}

/** Strip an explicit «موضوع:» prefix; otherwise return the trimmed input. */
export function topicFromInput(input: string): string {
  return input
    .trim()
    .replace(/^(?:موضوع|عنوان|topic)\s*[:：]\s*/iu, '')
    .trim();
}

/**
 * A topic is a short, single-line label — not a pasted lesson sentence.
 * The heuristic keeps short lesson notes (which contain a verb) on the
 * normal local-structurer path.
 */
export function looksLikeResearchTopic(input: string): boolean {
  const raw = input.trim();
  if (!raw) return false;
  const explicit = /^(?:موضوع|عنوان|topic)\s*[:：]/iu.test(raw);
  const topic = topicFromInput(raw);
  if (!topic || topic.length > 120 || topic.includes('\n')) return false;
  if (explicit) return true;
  if (/[.؟!…]$/u.test(topic)) return false;
  if (topic.split(/\s+/).filter(Boolean).length > 8) return false;
  const sentenceVerb =
    /(?:^|\s)(?:است|هست|هستند|بود|بودند|شد|شدند|شود|شوند|می‌شود|می‌شوند|می‌کند|می‌کنند|می‌دهد|می‌دهند|دارد|دارند|داشت|داشتند|کرد|کردند|کند|کنند|دهد|دهند|باشد|باشند|نیست|نیستند)(?=\s|$)/u;
  return !sentenceVerb.test(topic);
}

function clean(value: unknown, max = MAX_SNIPPET_CHARS): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

const SOCIAL_OR_VIDEO_HOSTS =
  /(^|\.)(youtube\.com|youtu\.be|aparat\.com|instagram\.com|facebook\.com|twitter\.com|x\.com|t\.me|telegram\.me|linkedin\.com)$/iu;

const PHONE_OR_CONTACT = /(?:شماره\s*تماس|تماس\s*با|(?:^|\s)(?:0?9\d{9})(?=\s|$))/u;

function hostOf(link: string): string {
  try {
    return new URL(link).hostname.replace(/^www\./iu, '').toLowerCase();
  } catch {
    return '';
  }
}

function pushSource(list: WebSource[], source: WebSource): void {
  if (!source.snippet || source.snippet.length < 20) return;
  if (source.link && SOCIAL_OR_VIDEO_HOSTS.test(hostOf(source.link))) return;
  if (PHONE_OR_CONTACT.test(source.snippet)) return;
  /* Google sometimes returns a meta-description with many «・» separators;
     it is a list of fragments, not a readable source passage. */
  if ((source.snippet.match(/・/gu) ?? []).length >= 3) return;
  /* PDF text extraction often produces «قلب. ما. روزانه. 100000. بار.» —
     a pile of one-word fragments, not prose. */
  const fragments = source.snippet.split(/[.؟!]+/u).map((s) => s.trim()).filter(Boolean);
  if (fragments.length >= 4) {
    const tiny = fragments.filter((f) => f.split(/\s+/u).filter(Boolean).length <= 2).length;
    if (tiny / fragments.length > 0.5) return;
  }
  const key = source.link || `${source.title}::${source.snippet.slice(0, 80)}`;
  if (list.some((s) => (s.link || `${s.title}::${s.snippet.slice(0, 80)}`) === key)) return;
  list.push(source);
}

interface SerperFetchResult {
  status: number;
  ok: boolean;
  body: string;
}

/* Serper sits in front of Google and this key occasionally gets an HTML 403
   when requests arrive too close together. Serialize calls and keep a small
   gap between them; retries also wait for this queue. */
const MIN_INTERVAL_MS = 2_000;
let serperQueue: Promise<void> = Promise.resolve();
let nextAllowedAt = 0;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function scheduleSerper<T>(fn: () => Promise<T>): Promise<T> {
  const run = serperQueue.then(async () => {
    const wait = Math.max(0, nextAllowedAt - Date.now());
    if (wait) await sleep(wait);
    try {
      return await fn();
    } finally {
      nextAllowedAt = Date.now() + MIN_INTERVAL_MS;
    }
  });
  serperQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function serperFetch(query: string, apiKey: string): Promise<SerperFetchResult> {
  return scheduleSerper(async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), env.serper.timeoutMs);
    try {
      const res = await fetch(SERPER_ENDPOINT, {
        method: 'POST',
        signal: controller.signal,
        redirect: 'error',
        headers: {
          'Content-Type': 'application/json',
          'X-API-KEY': apiKey,
        },
        /* only `q`: extra Serper parameters caused upstream 403s for this key */
        body: JSON.stringify({ q: query }),
      });
      const body = await res.text();
      return { status: res.status, ok: res.ok, body };
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        throw new SerperError('جستجوی وب بیش از حد طول کشید؛ لطفاً دوباره تلاش کنید.', 504);
      }
      if (err instanceof SerperError) throw err;
      /* Never include the fetch error verbatim: it can contain the request URL
         and, on some runtimes, request metadata. */
      throw new SerperError('ارتباط با سرویس جستجوی وب برقرار نشد؛ لطفاً دوباره تلاش کنید.', 502);
    } finally {
      clearTimeout(timer);
    }
  });
}

export async function researchTopic(rawTopic: string): Promise<WebResearchResult> {
  const query = topicFromInput(rawTopic);
  if (!query) throw new SerperError('موضوع جستجو خالی است.', 400);

  const apiKey = env.serper.apiKey.trim();
  if (!apiKey) {
    throw new SerperError(
      'جستجوی وب در سرور تنظیم نشده است. برای ساخت جزوه از موضوع، کلید SERPER_API_KEY را در .env قرار دهید یا متن درس را بچسبانید.',
      503,
    );
  }

  let result = await serperFetch(query, apiKey);

  /* Google's frontend occasionally answers Serper with an HTML 403 (not
     Serper's JSON key error). Two backed-off retries recover this transient
     case; a JSON 401/403 is a real credential problem and is not retried. */
  for (const delay of [2_000, 6_000]) {
    const transient =
      (result.status === 403 && /<html|forbidden/iu.test(result.body)) ||
      result.status === 429 ||
      result.status >= 500;
    if (result.ok || !transient) break;
    await sleep(delay);
    result = await serperFetch(query, apiKey);
  }

  if (!result.ok) {
    if (result.status === 401 || result.status === 403) {
      throw new SerperError(
        'کلید جستجوی وب معتبر نیست یا دسترسی آن محدود شده است. متن درس را بچسبانید یا کلید را بررسی کنید.',
        503,
      );
    }
    throw new SerperError(`سرویس جستجوی وب خطا برگرداند (کد ${result.status}).`, 502);
  }

  if (Buffer.byteLength(result.body, 'utf8') > MAX_RESPONSE_BYTES) {
    throw new SerperError('پاسخ جستجوی وب بیش از حد بزرگ بود.', 502);
  }

  let data: SerperResponse;
  try {
    data = JSON.parse(result.body) as SerperResponse;
  } catch {
    throw new SerperError('پاسخ سرویس جستجوی وب قابل خواندن نبود.', 502);
  }

  const sources: WebSource[] = [];

  const answer = clean(data.answerBox?.answer) || clean(data.answerBox?.snippet);
  if (answer) {
    pushSource(sources, {
      title: clean(data.answerBox?.title) || 'پاسخ کوتاه وب',
      link: clean(data.answerBox?.link, 500),
      snippet: answer,
      kind: 'answer',
    });
  }

  const knowledge = clean(data.knowledgeGraph?.description);
  if (knowledge) {
    pushSource(sources, {
      title: clean(data.knowledgeGraph?.title) || 'دانشنامه',
      link: clean(data.knowledgeGraph?.descriptionLink, 500),
      snippet: knowledge,
      kind: 'knowledge',
    });
  }

  const organic = Array.isArray(data.organic) ? data.organic : [];
  for (const item of organic) {
    if (sources.length >= env.serper.maxResults + 2) break;
    pushSource(sources, {
      title: clean(item.title, 200) || 'منبع وب',
      link: clean(item.link, 500),
      snippet: clean(item.snippet),
      kind: 'organic',
    });
  }

  if (!sources.length) {
    throw new SerperError('برای این موضوع نتیجهٔ متنی پیدا نشد. موضوع را دقیق‌تر بنویسید یا متن درس را بچسبانید.', 404);
  }

  return { query, sources: sources.slice(0, env.serper.maxResults + 2) };
}

/** Build source text for the note pipeline.
 *
 *  Full URLs are intentionally NOT placed in the source text: the sentence
 *  splitter treats dots as sentence boundaries, and a URL would be chopped
 *  into fragments that the structurer could mistake for facts (and its
 *  numbers would trip the fidelity QA). The source titles remain as section
 *  headings; the full links are returned in the API's `webResearch` metadata
 *  for the client / caller. */
export function buildResearchSource(result: WebResearchResult): string {
  const parts: string[] = [];
  for (const source of result.sources) {
    parts.push(`## ${clean(source.title, 200) || 'منبع وب'}`);
    parts.push(clean(source.snippet));
    parts.push('');
  }
  return parts.join('\n').trim().slice(0, MAX_SOURCE_CHARS);
}
