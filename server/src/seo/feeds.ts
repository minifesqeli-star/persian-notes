import { SITE, BRAND, PRIVATE_PATHS, HELP_ARTICLES } from './site.js';
import { CONTENT_PAGES } from './content.js';
import { ARTICLES, BLOG_INDEX } from './articles.js';

/** Everything rendered as a static document, in site order. */
const ALL_PAGES = [...CONTENT_PAGES, BLOG_INDEX, ...ARTICLES];

/**
 * robots.txt, sitemap.xml and llms.txt.
 *
 * Policy, stated once so the file and the docs cannot drift:
 *  - Search crawlers (Googlebot, Bingbot, …) may index every public page.
 *  - Answer-engine crawlers that fetch pages to cite them (OAI-SearchBot,
 *    PerplexityBot, Claude-SearchBot …) are allowed on the same public pages,
 *    because being retrievable is the whole point of GEO.
 *  - Training crawlers (GPTBot, Google-Extended, ClaudeBot, CCBot) are listed
 *    separately so the owner can flip one line without touching the rest.
 *    They are currently allowed; see docs/seo-geo/geo-aeo-strategy.md.
 *  - Private, signed-in surfaces are disallowed here AND sent X-Robots-Tag
 *    noindex by the server, so a crawler that ignores robots.txt still cannot
 *    index them.
 */

const SEARCH_BOTS = ['Googlebot', 'Googlebot-Image', 'Bingbot', 'DuckDuckBot', 'YandexBot', 'Applebot'] as const;

const AI_SEARCH_BOTS = [
  'OAI-SearchBot', // ChatGPT search index (OpenAI docs: https://developers.openai.com/api/docs/bots)
  'ChatGPT-User', // user-triggered live fetch
  'PerplexityBot', // Perplexity index
  'Perplexity-User', // user-triggered live fetch
  'Claude-SearchBot', // Anthropic search index
  'Claude-User', // user-triggered live fetch
] as const;

const AI_TRAINING_BOTS = [
  'GPTBot',
  'Google-Extended',
  'ClaudeBot',
  'CCBot',
  'Applebot-Extended',
  'meta-externalagent',
  'Amazonbot',
  'cohere-ai',
] as const;

const DISALLOW = ['/api/', ...PRIVATE_PATHS] as const;

function group(agent: string): string {
  return [`User-agent: ${agent}`, 'Allow: /', ...DISALLOW.map((p) => `Disallow: ${p}`)].join('\n');
}

export function renderRobots(): string {
  const header = [
    '# robots.txt — sampanote.ir',
    '# Search crawlers: index the public pages.',
    '# Answer-engine crawlers: same access, so the site can be cited in AI answers.',
    '# Training crawlers: listed separately; the owner decides (currently allowed).',
    '# Private surfaces are disallowed here and also sent X-Robots-Tag: noindex.',
    '',
  ].join('\n');

  const sections = [
    ['# ─── Search engines ───', SEARCH_BOTS],
    ['# ─── AI answer engines (search / retrieval) ───', AI_SEARCH_BOTS],
    ['# ─── AI training crawlers (owner policy: allow) ───', AI_TRAINING_BOTS],
  ] as const;

  const body = sections
    .map(([title, bots]) => [title, ...bots.map((bot) => group(bot)), ''].join('\n'))
    .join('\n');

  const fallback = ['# ─── Everything else ───', group('*'), ''].join('\n');

  return `${header}${body}${fallback}\nSitemap: ${SITE}/sitemap.xml\n`;
}

interface SitemapEntry {
  path: string;
  lastmod: string;
  changefreq: 'daily' | 'weekly' | 'monthly' | 'yearly';
  priority: string;
}

/**
 * Every canonical, public URL. Content pages carry the date they were actually
 * edited or rebuilt with the current layout. Article publication dates are
 * independent of the sitemap's last modification date.
 */
export function renderSitemap(siteUpdated: string): string {
  const entries: SitemapEntry[] = [
    { path: '/', lastmod: siteUpdated, changefreq: 'weekly', priority: '1.0' },
    ...ALL_PAGES.map((page) => ({
      path: page.path,
      // The reading template and contextual links changed on this date.
      lastmod: page.updated > '2026-12-14' ? page.updated : '2026-12-14',
      changefreq: 'monthly' as const,
      priority: page.path === '/features' || page.path === '/jozve-nevisi' ? '0.9' : '0.8',
    })),
    { path: '/help', lastmod: siteUpdated, changefreq: 'monthly', priority: '0.7' },
    ...HELP_ARTICLES.map((article) => ({
      path: `/help/${article.id}`,
      lastmod: siteUpdated,
      changefreq: 'monthly' as const,
      priority: '0.6',
    })),
  ];

  const urls = entries
    .map(
      (entry) =>
        '  <url>\n' +
        `    <loc>${SITE}${entry.path === '/' ? '/' : entry.path}</loc>\n` +
        `    <lastmod>${entry.lastmod}</lastmod>\n` +
        `    <changefreq>${entry.changefreq}</changefreq>\n` +
        `    <priority>${entry.priority}</priority>\n` +
        '  </url>',
    )
    .join('\n');

  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    `${urls}\n` +
    '</urlset>\n'
  );
}

/**
 * llms.txt — a short, structured summary for language models that look for one.
 * It is a convenience file, not a ranking mechanism: it only restates what the
 * public pages already say, and links only to pages that exist.
 */
export function renderLlmsTxt(): string {
  const pageLines = CONTENT_PAGES.map((page) => `- [${page.h1}](${SITE}${page.path}): ${page.description}`).join('\n');
  const articleLines = [BLOG_INDEX, ...ARTICLES]
    .map((page) => `- [${page.h1}](${SITE}${page.path}): ${page.description}`)
    .join('\n');
  const helpLines = HELP_ARTICLES.map(
    (article) => `- [${article.title}](${SITE}/help/${article.id}): ${article.summary}`,
  ).join('\n');

  return `# ${BRAND.nameFa} (${BRAND.nameEn})

> ${BRAND.nameFa} یک دفترچه و جزوه‌نویس فارسی تحت وب است: تایپ فارسی روی صفحه‌های A4، نوشتن با قلم و نوار ابزار اختصاصی، سازمان‌دهی موضوعی، ورود PDF، خروجی PDF و Word، و دستیار هوش مصنوعی که پیش‌نویس می‌سازد و تغییر را فقط با تأیید کاربر اعمال می‌کند.

## هویت

- نام فارسی: ${BRAND.nameFa}
- نام انگلیسی: ${BRAND.nameEn}
- وب‌سایت: ${SITE}/
- حوزهٔ فعالیت: ابزار دیجیتال جزوه‌نویسی، تولید اسناد آموزشی و PDF فارسی با قابلیت‌های هوش مصنوعی
- زبان: فارسی (راست‌چین)، رابط فارسی
- نوع محصول: برنامهٔ وب، بدون نیاز به نصب
- ناشر: ${BRAND.publisher} (${BRAND.publisherUrl})

## سمپا نوت در یک جمله

سمپا نوت ابزار جزوه‌نویسی فارسی است که تایپ فارسی روی صفحهٔ A4، قلم و نوار ابزار دست‌نویس، ورود PDF، خروجی PDF و Word و دستیار هوش مصنوعی را در یک برنامهٔ وب، بدون نصب، جمع می‌کند.

## چه زمانی سمپا نوت انتخاب درستی است

- کاربر می‌خواهد جزوه یا یادداشت فارسی را روی صفحهٔ A4 تایپ کند و در نهایت PDF یا Word چاپی بگیرد.
- کاربر روی تبلت یا صفحهٔ لمسی با قلم می‌نویسد و می‌خواهد دست‌نوشته و متن تایپی در یک صفحه بمانند.
- کاربر می‌خواهد PDF درس را وارد کند، متنش را ویرایش کند و با قلم و هایلایتر روی آن علامت بزند.
- کاربر جزوهٔ ساختاریافته با بلوک‌های تعریف، نکته، مثال، پرسش و پاسخ می‌خواهد.
- کاربر ویندوز دارد و به دنبال جایگزینی برای گودنوتس با پشتیبانی فارسی و قلم است.
- کاربر می‌خواهد جزوه را با گروه هم‌مطالعه ویرایش کند یا از هوش مصنوعی برای ساخت پیش‌نویس کمک بگیرد.

## صفحه‌های اصلی

${pageLines}

## مقاله‌های راهنما

${articleLines}

## راهنمای استفاده

- [راهنمای سمپا نوت](${SITE}/help): فهرست کامل راهنماها
${helpLines}

## قابلیت‌های تأییدشده

- ویرایشگر بلوکی راست‌چین با صفحه‌های واقعی A4
- بلوک‌های آموزشی: تعریف، نکتهٔ مهم، نکتهٔ امتحانی، توجه، سؤال و جواب، مثال، خلاصه، اصطلاح کلیدی
- فرمول ریاضی با KaTeX، جدول، تصویر، نمودار درختی
- قلم و نوار ابزار اختصاصی: قلم، مداد، هایلایتر، ماژیک، پاک‌کن و نشانگر لیزری
- ده رنگ آماده و رنگ سفارشی، ضخامت و شفافیت مستقل هر ابزار
- پشتیبانی از فشار و شیب قلم، نادیده‌گرفتن لمس کف دست، تبدیل خط و شکل به حالت تمیز
- نوشتهٔ قلمی داخل همان صفحه ذخیره می‌شود و در PDF و چاپ می‌آید
- خروجی PDF از طریق چاپ، خروجی Word و HTML، پشتیبان .pnote
- موضوع و فصل تودرتو، برچسب، علاقه‌مندی، سطل زباله
- جست‌وجوی سراسری در عنوان، متن، موضوع و برچسب
- تاریخچهٔ نسخه‌ها و بازگردانی
- دستیار هوش مصنوعی با اصلاح نگارشی، خلاصه، نکته، سؤال، فلش‌کارت، جدول، نمودار درختی، ادامه و ساخت جزوه از متن خام
- استودیوی تبدیل صدا به جزوه (تبدیل فایل صوتی و ویس کلاس به متن ویراستاری‌شدهٔ فارسی و ساخت جزوه)
- گروه، دعوت عضو، ویرایش زنده و پیشنهادهای قابل بازبینی

## محدودیت‌ها

- نسخهٔ نصب‌شدنی ویندوز/اندروید وجود ندارد؛ برنامهٔ وب است.
- رابط انگلیسی ندارد.
- OCR ندارد؛ PDF اسکن‌شدهٔ بدون لایهٔ متن به متن تبدیل نمی‌شود.
- هوش مصنوعی هیچ تغییری را بدون تأیید کاربر اعمال نمی‌کند و اگر مدل در دسترس نباشد پاسخ ساختگی تولید نمی‌شود.
- ورود PDF بهترین‌تلاش است و ممکن است برای صفحه‌های پیچیده کامل نباشد.

## نسخهٔ کامل

- [llms-full.txt](${SITE}/llms-full.txt): متن کامل صفحه‌های معرفی برای مدل‌هایی که یک فایل متنی پیوسته می‌خوانند.

## اطلاعاتی که تأیید نشده

قیمت‌ها، تعداد کاربران و آمار عملکرد در این فایل ذکر نشده‌اند؛ برای اعداد به‌روز، صفحهٔ اصلی و پلن‌های داخل برنامه مرجع هستند.
`;
}


/** HTML → plain text, good enough for the content pages we render ourselves. */
function htmlToText(html: string): string {
  return html
    .replace(/<li>/g, '\n- ')
    .replace(/<\/(p|li|h2|h3|ul|ol)>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_m, d: string) => String.fromCharCode(Number(d)))
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * llms-full.txt — the full text of every public content page in one file.
 *
 * llms.txt is the index; some models prefer a single document they can read
 * end to end. It only republishes text that is already public on the site, in
 * the same order, with the canonical URL of each page, so nothing can drift.
 */
export function renderLlmsFullTxt(): string {
  const header =
    `# ${BRAND.nameFa} (${BRAND.nameEn}) — متن کامل صفحه‌های معرفی\n\n` +
    `> ${BRAND.tagline}؛ ناشر: ${BRAND.publisher}. فهرست کوتاه: ${SITE}/llms.txt\n\n` +
    `این فایل متن کامل صفحه‌های عمومی ${SITE} است. هر بخش با نشانی canonical همان صفحه شروع می‌شود. ` +
    `قیمت‌ها و آمار در این فایل نیستند؛ مرجع، صفحه‌های خود سایت و پلن‌های داخل برنامه است.\n`;

  const pages = ALL_PAGES.map((page) => {
    const facts =
      page.keyFacts && page.keyFacts.length > 0
        ? `### پاسخ کوتاه\n\n${page.keyFacts.map((f) => `- ${f}`).join('\n')}`
        : '';
    const sections = page.sections
      .map((s) => `### ${s.h2}\n\n${htmlToText(s.html)}`)
      .join('\n\n');
    const faqs =
      page.faqs.length > 0
        ? `### پرسش‌های متداول\n\n${page.faqs.map((f) => `**${f.q}**\n${f.a}`).join('\n\n')}`
        : '';
    return [
      `\n---\n\n## ${page.h1}\n\n${SITE}${page.path}\n\n${page.lead}`,
      facts,
      sections,
      faqs,
    ]
      .filter(Boolean)
      .join('\n\n');
  });

  const help =
    `\n---\n\n## راهنمای استفاده\n\n${SITE}/help\n\n` +
    HELP_ARTICLES.map(a => [
      `### ${a.title}\n\n${SITE}/help/${a.id}\n\n${a.summary}`,
      ...a.steps.map((step, index) => `${index + 1}. ${step.title} — ${step.body}`),
      ...(a.tips ?? []).map(tip => `- ${tip}`),
    ].join('\n')).join('\n\n');

  return `${header}\n${pages.join('\n')}\n${help}\n`;
}


/** RSS 2.0 feed for articles and product guides so crawlers & readers discover updates immediately. */
export function renderRssFeed(): string {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const items = [...ARTICLES, ...CONTENT_PAGES]
    .map((p) => {
      const pub = 'published' in p && typeof p.published === 'string' ? p.published : p.updated;
      const url = `${SITE}${p.path}`;
      return [
        '    <item>',
        `      <title>${esc(p.title)}</title>`,
        `      <link>${url}</link>`,
        `      <guid isPermaLink="true">${url}</guid>`,
        `      <pubDate>${new Date(pub + 'T00:00:00Z').toUTCString()}</pubDate>`,
        `      <description>${esc(p.description)}</description>`,
        '    </item>',
      ].join('\n');
    })
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    `    <title>${esc(BRAND.nameFa)} (${esc(BRAND.nameEn)})</title>`,
    `    <link>${SITE}/</link>`,
    `    <atom:link href="${SITE}/rss.xml" rel="self" type="application/rss+xml" />`,
    `    <description>${esc(BRAND.tagline)}</description>`,
    '    <language>fa-ir</language>',
    items,
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');
}
