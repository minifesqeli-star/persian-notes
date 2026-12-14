import { SITE, BRAND, HOME_FAQS, HELP_ARTICLES } from './site.js';
import { CONTENT_PAGES, type ContentPage } from './content.js';
import { ARTICLES, BLOG_INDEX } from './articles.js';

/** Everything the <head> needs to describe one URL. */
export interface PageMeta {
  path: string;
  title: string;
  description: string;
  robots: string;
  /** Extra JSON-LD nodes for this URL (the site-wide graph stays in index.html). */
  jsonLd?: unknown[];
  ogType?: 'website' | 'article';
}

const INDEXABLE = 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';
const NOINDEX_FOLLOW = 'noindex, follow, max-image-preview:large';
const NOINDEX_PRIVATE = 'noindex, nofollow';

const OG_ALT = 'سمپا نوت، ابزار جزوه‌نویسی فارسی با هوش مصنوعی';
const OG_IMAGE = `${SITE}/brand/og-image.png`;

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function abs(pathname: string): string {
  return pathname === '/' ? `${SITE}/` : `${SITE}${pathname}`;
}

export function breadcrumbs(items: Array<{ name: string; path: string }>): object {
  return {
    '@type': 'BreadcrumbList',
    '@id': `${SITE}${items[items.length - 1]?.path ?? '/'}#breadcrumb`,
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: abs(item.path),
    })),
  };
}

/** Per-URL metadata. Unknown paths live behind sign-in → noindex. */
export function metaForPath(rawPath: string): PageMeta {
  const pathname = rawPath.length > 1 ? rawPath.replace(/\/+$/, '') : '/';

  if (pathname === '/') {
    return {
      path: pathname,
      title: 'سمپا نوت | جزوه‌نویسی فارسی و تبدیل صدا به جزوه با هوش مصنوعی',
      description:
        'صدای کلاس یا یادداشت‌های پراکنده‌ات را با هوش مصنوعی به جزوهٔ فارسی تبدیل کن. با هم‌کلاسی‌هایت هم‌زمان ویرایش کن و خروجی PDF یا Word بگیر.',
      robots: INDEXABLE,
      jsonLd: [
        {
          '@type': 'FAQPage',
          '@id': `${SITE}/#faq`,
          inLanguage: 'fa-IR',
          mainEntity: HOME_FAQS.map(({ q, a }) => ({
            '@type': 'Question',
            name: q,
            acceptedAnswer: { '@type': 'Answer', text: a },
          })),
        },
      ],
    };
  }

  if (pathname === '/login') {
    return {
      path: pathname,
      title: 'ورود به سمپا نوت | دفترچهٔ یادداشت و جزوهٔ دیجیتال فارسی',
      description:
        'به حساب سمپا نوت وارد شوید و جزوه‌هایتان را از هر دستگاهی ادامه دهید؛ فایل‌ها در حساب شما ذخیره می‌شوند.',
      robots: NOINDEX_FOLLOW,
    };
  }

  if (pathname === '/signup') {
    return {
      path: pathname,
      title: 'ثبت‌نام در سمپا نوت | ساخت حساب رایگان',
      description:
        'در چند ثانیه حساب رایگان سمپا نوت را بسازید و جزوه‌هایتان را در مرورگر بنویسید و سازمان‌دهی کنید.',
      robots: NOINDEX_FOLLOW,
    };
  }

  if (pathname === '/help') {
    return {
      path: pathname,
      title: 'راهنمای استفاده از سمپا نوت | دفترچهٔ جزوهٔ فارسی',
      description: `راهنمای گام‌به‌گام سمپا نوت در ${HELP_ARTICLES.length} بخش: ساخت جزوه، ویرایشگر، صفحه‌بندی، هوش مصنوعی، خروجی، همکاری، امنیت و میانبرها.`,
      robots: INDEXABLE,
      jsonLd: [
        {
          '@type': 'CollectionPage',
          '@id': `${SITE}/help#page`,
          name: 'راهنمای سمپا نوت',
          inLanguage: 'fa-IR',
          isPartOf: { '@id': `${SITE}/#website` },
        },
        breadcrumbs([
          { name: 'خانه', path: '/' },
          { name: 'راهنما', path: '/help' },
        ]),
      ],
    };
  }

  const helpMatch = /^\/help\/([\w-]+)$/.exec(pathname);
  if (helpMatch) {
    const article = HELP_ARTICLES.find((a) => a.id === helpMatch[1]);
    if (article) {
      return {
        path: pathname,
        title: `${article.title} | راهنمای سمپا نوت`,
        description: article.summary,
        robots: INDEXABLE,
        ogType: 'article',
        jsonLd: [
          {
            '@type': 'TechArticle',
            '@id': `${SITE}${pathname}#article`,
            headline: article.title,
            description: article.summary,
            inLanguage: 'fa-IR',
            mainEntityOfPage: abs(pathname),
            isPartOf: { '@id': `${SITE}/#website` },
            publisher: { '@id': `${SITE}/#organization` },
          },
          breadcrumbs([
            { name: 'خانه', path: '/' },
            { name: 'راهنما', path: '/help' },
            { name: article.title, path: pathname },
          ]),
        ],
      };
    }
  }

  // Signed-in surfaces and unknown URLs: keep them out of the index and links unfollowed.
  return {
    path: pathname,
    title: BRAND.nameFa,
    description: 'بخش خصوصی سمپا نوت.',
    robots: NOINDEX_PRIVATE,
  };
}

/**
 * The replaceable <head> block, bounded by the SEO markers in index.html.
 * It also re-emits the icon/manifest/apple tags that sit inside that region of
 * the shell, so replacing the region never drops them.
 */
function headBlock(meta: PageMeta): string {
  const url = abs(meta.path);
  const socialTitle = meta.path === '/' ? 'از صدای کلاس تا جزوهٔ آمادهٔ مرور | سمپا نوت' : meta.title;
  const socialDescription = meta.path === '/' ? 'صدای کلاس را به سمپا نوت بده تا با هوش مصنوعی پیش‌نویس جزوه‌ات را بسازی. با هم‌کلاسی‌هایت کاملش کن و PDF بگیر.' : meta.description;
  const tags = [
    `<title>${escapeHtml(meta.title)}</title>`,
    `<meta name="description" content="${escapeHtml(meta.description)}" />`,
    `<meta name="robots" content="${meta.robots}" />`,
    `<meta name="author" content="${BRAND.publisher}" />`,
    `<link rel="canonical" href="${url}" />`,
    `<link rel="alternate" hreflang="fa-IR" href="${url}" />`,
    `<link rel="alternate" hreflang="x-default" href="${url}" />`,
    `<link rel="icon" href="/brand/favicon.svg" type="image/svg+xml" />`,
    `<link rel="icon" href="/brand/icon-32.png" sizes="32x32" type="image/png" />`,
    `<link rel="icon" href="/brand/icon-192.png" sizes="192x192" type="image/png" />`,
    `<link rel="apple-touch-icon" href="/brand/apple-touch-icon.png" />`,
    `<link rel="manifest" href="/manifest.webmanifest" />`,
    `<link rel="alternate" type="text/plain" href="${SITE}/llms.txt" title="llms.txt — فهرست محتوا برای مدل‌های زبانی" />`,
    `<link rel="alternate" type="text/plain" href="${SITE}/llms-full.txt" title="متن کامل صفحه‌های عمومی" />`,
    `<link rel="alternate" type="application/rss+xml" href="${SITE}/rss.xml" title="${BRAND.nameFa} — خوراک RSS" />`,
    `<meta name="application-name" content="${BRAND.nameFa}" />`,
    `<meta name="apple-mobile-web-app-title" content="${BRAND.nameFa}" />`,
    `<meta name="apple-mobile-web-app-capable" content="yes" />`,
    `<meta name="apple-mobile-web-app-status-bar-style" content="default" />`,
    `<meta property="og:type" content="${meta.ogType ?? 'website'}" />`,
    `<meta property="og:site_name" content="${BRAND.nameFa}" />`,
    `<meta property="og:locale" content="fa_IR" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:title" content="${escapeHtml(socialTitle)}" />`,
    `<meta property="og:description" content="${escapeHtml(socialDescription)}" />`,
    `<meta property="og:image" content="${OG_IMAGE}" />`,
    `<meta property="og:image:type" content="image/png" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="${OG_ALT}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapeHtml(socialTitle)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(socialDescription)}" />`,
    `<meta name="twitter:image:alt" content="${OG_ALT}" />`,
    `<meta name="twitter:image" content="${OG_IMAGE}" />`,
  ];
  if (meta.jsonLd && meta.jsonLd.length > 0) {
    const graph = { '@context': 'https://schema.org', '@graph': meta.jsonLd };
    // Same id the client-side RouteMeta reuses, so a hydrated page replaces the
    // node instead of emitting a second, competing graph.
    tags.push(`<script type="application/ld+json" id="route-jsonld">${JSON.stringify(graph)}</script>`);
  }
  return tags.join('\n    ');
}

const SEO_START = '<!--seo:start-->';
const SEO_END = '<!--seo:end-->';

/**
 * The SPA shell ships one generic <noscript> block describing the homepage.
 * On every other route that block would hand a non-JS crawler the homepage's
 * H1 and copy under a different URL — duplicate content. Replace it with a
 * short, route-specific block instead.
 */
function noscriptFor(meta: PageMeta): string {
  const heading = meta.title.split('|')[0]?.trim() || meta.title;
  const style =
    'max-width:46rem;margin:3rem auto;padding:0 1.25rem;font-family:Tahoma,sans-serif;line-height:1.9;color:#1b1e23';
  return (
    `<noscript><div dir="rtl" style="${style}">` +
    `<h1>${escapeHtml(heading)}</h1>` +
    `<p>${escapeHtml(meta.description)}</p>` +
    '<p><a href="/">صفحهٔ اصلی</a> · <a href="/features">امکانات</a> · ' +
    '<a href="/jozve-nevisi">جزوه‌نویسی فارسی</a> · <a href="/pdf">PDF فارسی</a> · ' +
    '<a href="/ai">هوش مصنوعی</a> · <a href="/faq">سوالات متداول</a> · <a href="/help">راهنما</a></p>' +
    '<p>برای استفاده از سمپا نوت، جاوااسکریپت مرورگر را روشن کنید.</p>' +
    '</div></noscript>'
  );
}


/**
 * Non-JS crawlers (including OAI-SearchBot, PerplexityBot, Claude-SearchBot and
 * first-wave Googlebot) only see static HTML inside <div id="root">. Injecting
 * clean semantic HTML for public SPA routes (/, /help, /help/:id) gives them
 * the real H1, value proposition, FAQs, and internal links while React's
 * createRoot() seamlessly replaces it on client hydration.
 */
export function injectSsrRootFallback(html: string, meta: PageMeta): string {
  if (meta.robots.startsWith('noindex')) return html;
  if (meta.path === '/') {
    const faqHtml = HOME_FAQS.map(
      (f) => `<dt><strong>${escapeHtml(f.q)}</strong></dt><dd>${escapeHtml(f.a)}</dd>`,
    ).join('');
    const ssr =
      '<div id="root"><main dir="rtl" lang="fa" style="max-width:56rem;margin:2rem auto;padding:0 1.25rem;font-family:Sahel,Tahoma,sans-serif;line-height:1.9">' +
      '<h1>سمپا نوت — دفترچهٔ یادداشت و جزوهٔ دیجیتال فارسی</h1>' +
      '<p>سمپا نوت یک برنامهٔ وب فارسی برای نوشتن، سازمان‌دهی و مرور جزوه‌های درسی است: صفحه‌بندی واقعی A4، قلم و هایلایتر دست‌نویس، ورود و خروجی PDF فارسی، Word و .pnote، استودیوی تبدیل صدا به جزوه، همکاری گروهی زنده و دستیار هوش مصنوعی با پیش‌نمایش و تأیید کاربر.</p>' +
      '<h2>قابلیت‌های اصلی سمپا نوت</h2>' +
      '<ul>' +
      '<li>ویرایشگر جزوه راست‌به‌چپ با صفحهٔ A4، حاشیه، سربرگ و شمارهٔ صفحه</li>' +
      '<li>بلوک‌های آموزشی (تعریف، نکتهٔ مهم، نکتهٔ امتحانی، سؤال و جواب، فرمول KaTeX و نمودار درختی)</li>' +
      '<li>قلم، مداد، هایلایتر و پاک‌کن روی جزوه و فایل PDF بدون نیاز به نصب</li>' +
      '<li>ساخت جزوه از متن خام و تبدیل صدای استاد به جزوهٔ مرتب با هوش مصنوعی</li>' +
      '<li>خروجی یکسان PDF، Word، HTML و فایل پشتیبان .pnote</li>' +
      '</ul>' +
      `<h2>سوالات متداول</h2><dl>${faqHtml}</dl>` +
      '<nav aria-label="صفحه‌های معرفی"><p>' +
      '<a href="/features">امکانات</a> · <a href="/jozve-nevisi">جزوه‌نویسی فارسی</a> · ' +
      '<a href="/pdf">ساخت PDF فارسی</a> · <a href="/ai">هوش مصنوعی</a> · ' +
      '<a href="/notebook">دفتر دیجیتال</a> · <a href="/blog">وبلاگ و آموزش‌ها</a> · ' +
      '<a href="/help">راهنما</a> · <a href="/faq">پرسش‌ها</a> · <a href="/signup">ثبت‌نام رایگان</a>' +
      '</p></nav></main></div>';
    return html.replace('<div id="root"></div>', ssr);
  }
  if (meta.path === '/help' || meta.path.startsWith('/help/')) {
    const helpLinks = HELP_ARTICLES.map(
      (a) => `<li><a href="/help/${a.id}">${escapeHtml(a.title)}</a> — ${escapeHtml(a.summary)}</li>`,
    ).join('');
    const heading = meta.title.split('|')[0]?.trim() || meta.title;
    const ssr =
      '<div id="root"><main dir="rtl" lang="fa" style="max-width:56rem;margin:2rem auto;padding:0 1.25rem;font-family:Sahel,Tahoma,sans-serif;line-height:1.9">' +
      `<h1>${escapeHtml(heading)}</h1>` +
      `<p>${escapeHtml(meta.description)}</p>` +
      `<h2>فهرست راهنماها</h2><ul>${helpLinks}</ul>` +
      '<p><a href="/">بازگشت به صفحهٔ اصلی</a> · <a href="/features">امکانات</a> · <a href="/blog">وبلاگ</a></p>' +
      '</main></div>';
    return html.replace('<div id="root"></div>', ssr);
  }
  return html;
}

export function injectNoscript(html: string, meta: PageMeta): string {
  if (meta.path === '/') return html;
  return html.replace(/<noscript>[\s\S]*?<\/noscript>/, noscriptFor(meta));
}

/**
 * Replace the marked SEO region of the built index.html with this URL's tags.
 * If the markers are missing (older build) the shell is returned untouched —
 * worse metadata, but never a broken page.
 */
export function injectHead(html: string, meta: PageMeta): string {
  const start = html.indexOf(SEO_START);
  const end = html.indexOf(SEO_END);
  if (start === -1 || end === -1 || end < start) return html;
  return `${html.slice(0, start)}${SEO_START}\n    ${headBlock(meta)}\n    ${SEO_END}${html.slice(end + SEO_END.length)}`;
}

/** Small, dependency-free stylesheet for the static content pages. */
const CONTENT_CSS = `
:root{--bg:#f8f3f0;--bg-end:#ececeb;--card:#fff;--surface-2:#f4f7fb;--ink:#171717;--ink-600:#4b5563;--muted:#666;--line:rgba(1,63,143,.12);--line-strong:rgba(1,63,143,.22);--accent:#014baa;--accent-700:#013f8f;--accent-soft:#eef4fb;--radius:3px;--radius-sm:2px}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;min-height:100vh;background:linear-gradient(180deg,var(--bg) 0%,var(--bg-end) 100%) fixed;color:var(--ink);font-family:var(--pn-ui-font,'Sahel','Vazirmatn','Shabnam',Tahoma,sans-serif);line-height:1.9;font-size:1rem;-webkit-font-smoothing:antialiased}
a{color:var(--accent);text-decoration:none}
a:hover{text-decoration:underline}
a:focus-visible,button:focus-visible,summary:focus-visible{outline:2px solid rgba(1,75,170,.45);outline-offset:2px}
.wrap{max-width:52rem;margin:0 auto;padding:0 1.25rem}
header.site{background:rgba(255,255,255,.82);border-bottom:1px solid var(--line);position:sticky;top:0;z-index:5;-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px)}
header.site .wrap{display:flex;align-items:center;gap:.9rem;min-height:3.5rem;flex-wrap:wrap}
.brand{display:flex;align-items:center;gap:.45rem;font-weight:800;color:var(--ink);font-size:.98rem}
.brand img{width:1.4rem;height:1.4rem;border-radius:var(--radius-sm)}
nav.top{display:flex;flex-wrap:wrap;align-items:center;gap:.9rem;font-size:.78rem;color:var(--ink-600);margin-inline-start:auto;font-weight:600}
nav.top a{color:var(--ink-600);padding:.25rem .05rem;border-radius:var(--radius-sm)}
nav.top a:hover{color:var(--ink);text-decoration:none}
nav.top a[aria-current="page"]{color:var(--accent);font-weight:800}
main{padding:2rem 0 3.5rem}
.crumbs{font-size:.8rem;color:var(--muted);margin-bottom:1.2rem}
.crumbs a{color:var(--muted)}
.crumbs a:hover{color:var(--accent)}
h1{font-size:clamp(1.55rem,3.4vw,2.1rem);font-weight:800;line-height:1.55;letter-spacing:-.01em;margin:.2rem 0 .65rem;color:#111}
.lead{font-size:1.02rem;color:var(--ink-600);line-height:2;margin:0 0 1.5rem}
h2{font-size:1.18rem;font-weight:800;margin:2.4rem 0 .65rem;padding-top:1.1rem;border-top:1px solid var(--line)}
h3{font-size:1rem;font-weight:800;margin:1.5rem 0 .35rem}
p{margin:.75rem 0}
ul,ol{margin:.6rem 0;padding-inline-start:1.3rem}
li{margin:.35rem 0}
code{background:var(--surface-2);border:1px solid var(--line);border-radius:var(--radius-sm);padding:.05rem .35rem;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:.88em;direction:ltr;display:inline-block}
blockquote{margin:1rem 0;padding:.75rem 1rem;border:1px solid var(--line);border-inline-start:2px solid var(--accent);background:var(--card);border-radius:var(--radius-sm);color:var(--ink-600)}
.answer{margin:1.3rem 0 1.7rem;padding:.9rem 1.05rem;background:var(--accent-soft);border:1px solid rgba(1,75,170,.16);border-inline-start:2px solid var(--accent);border-radius:var(--radius-sm)}
.answer-label{margin:0 0 .35rem;font-size:.78rem;font-weight:800;color:var(--accent-700)}
.answer ul{margin:.2rem 0 0;padding-inline-start:1.15rem}
.answer li{margin:.3rem 0;font-size:.94rem;color:#2b3442}
.faq{margin-top:2.4rem}
.faq details{background:var(--card);border:1px solid var(--line);border-radius:var(--radius-sm);padding:.75rem .95rem;margin:.5rem 0}
.faq details[open]{background:var(--surface-2)}
.faq summary{cursor:pointer;font-weight:800;color:#1b1b1b}
.faq p{margin:.6rem 0 0;color:var(--ink-600)}
.cta{margin:2.6rem 0 0;background:var(--card);border:1px solid var(--line);border-radius:var(--radius);padding:1.35rem 1.4rem;box-shadow:0 18px 40px -36px rgba(1,63,143,.55)}
.cta h2{margin-top:0;padding-top:0;border-top:0;font-size:1.05rem}
.cta p{margin:.2rem 0 .9rem;color:var(--ink-600);font-size:.94rem}
.btn{display:inline-flex;align-items:center;background:var(--accent);color:#fff;font-weight:800;font-size:.92rem;border:1px solid rgba(0,0,0,.06);border-radius:var(--radius-sm);padding:.62rem 1.05rem;box-shadow:0 10px 22px -16px rgba(1,75,170,.9)}
.btn:hover{background:var(--accent-700);text-decoration:none}
.related{margin-top:2.2rem;border-top:1px solid var(--line);padding-top:1.1rem}
.related h2{font-size:1rem;margin-top:0;padding-top:0;border-top:0}
.related ul{list-style:none;padding:0;display:flex;flex-wrap:wrap;gap:.4rem .6rem}
.related li{margin:0}
.related a{display:inline-block;border:1px solid var(--line);background:var(--card);border-radius:var(--radius-sm);padding:.35rem .6rem;font-size:.85rem;font-weight:600;color:#2b3442}
.related a:hover{border-color:var(--line-strong);color:var(--accent);text-decoration:none}
.article-meta{font-size:.78rem;color:var(--muted);margin:-.9rem 0 1.2rem}
.note{font-size:.8rem;color:var(--muted);line-height:1.9}
.table-wrap{overflow-x:auto;margin:1.1rem 0;border:1px solid var(--line);border-radius:var(--radius-sm);background:var(--card)}
table{border-collapse:collapse;width:100%;font-size:.88rem}
.table-wrap table{min-width:36rem}
th,td{border:0;border-bottom:1px solid var(--line);padding:.55rem .7rem;text-align:start;vertical-align:top}
tr:last-child td{border-bottom:0}
th{background:var(--surface-2);font-weight:800;color:#1b1b1b;white-space:nowrap}
footer.site{border-top:1px solid var(--line);background:rgba(255,255,255,.5);padding:1.5rem 0 2rem;color:var(--muted);font-size:.8rem}
footer.site a{color:var(--ink-600)}
@media (max-width:640px){
  header.site .wrap{flex-wrap:nowrap;min-height:3.2rem;gap:.6rem}
  nav.top{flex-wrap:nowrap;overflow-x:auto;max-width:72%;gap:.8rem;font-size:.75rem;padding-block:.3rem;scrollbar-width:none;-ms-overflow-style:none}
  nav.top::-webkit-scrollbar{display:none}
  nav.top a{white-space:nowrap}
  h1{font-size:1.45rem}
  h2{font-size:1.08rem;margin-top:2rem}
  .answer{padding:.8rem .9rem}
  .cta{padding:1.1rem 1.05rem}
}
`;

const NAV_ITEMS: Array<{ path: string; label: string }> = [
  { path: '/', label: 'خانه' },
  { path: '/features', label: 'امکانات' },
  { path: '/jozve-nevisi', label: 'جزوه‌نویسی' },
  { path: '/pdf', label: 'PDF فارسی' },
  { path: '/ai', label: 'هوش مصنوعی' },
  { path: '/notebook', label: 'دفتر دیجیتال' },
  { path: '/faq', label: 'سوالات متداول' },
  { path: '/help', label: 'راهنما' },
  { path: '/blog', label: 'وبلاگ' },
  { path: '/about', label: 'درباره ما' },
];

function navHtml(current: string): string {
  return NAV_ITEMS.map(
    (item) =>
      `<a href="${item.path}"${item.path === current ? ' aria-current="page"' : ''}>${item.label}</a>`,
  ).join('');
}

function footerHtml(): string {
  return (
    '<footer class="site"><div class="wrap">' +
    `<p>${BRAND.nameFa} (${BRAND.nameEn}) — ${BRAND.tagline}؛ ناشر: <a href="${BRAND.publisherUrl}" rel="noopener">${BRAND.publisher}</a>.</p>` +
    '<p><a href="/">صفحهٔ اصلی</a> · <a href="/jozve-nevisi">جزوه‌نویسی</a> · <a href="/ai">هوش مصنوعی</a> · <a href="/pdf">PDF فارسی</a> · <a href="/notebook">دفتر دیجیتال</a> · <a href="/blog">وبلاگ</a> · <a href="/help">راهنمای استفاده</a> · <a href="/faq">سوالات متداول</a> · <a href="/about">درباره ما</a></p>' +
    '</div></footer>'
  );
}


/* The static content pages are plain HTML, so they need their own analytics
   contract: the same deferred GTM container as the SPA (client/index.html), and
   the same cta_click event for the /signup links. Without this, traffic that AI
   answers send to /features or /faq would never reach GA4. */
const GTM_ID = 'GTM-W3H3X3M3';

function gtmHeadScript(): string {
  return `<script>
window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());
(function(){function load(){var s=document.createElement('script');s.async=true;s.src='https://www.googletagmanager.com/gtm.js?id=${GTM_ID}';s.onload=function(){window.__pnGtmLoaded=true};document.head.appendChild(s)}
function schedule(){if('requestIdleCallback' in window){requestIdleCallback(load,{timeout:3000})}else{setTimeout(load,1)}}
if(document.readyState==='complete')schedule();else window.addEventListener('load',schedule,{once:true});})();
</script>`;
}

function gtmCtaScript(): string {
  return `<script>
document.addEventListener('click',function(e){
  var a=e.target&&e.target.closest?e.target.closest('a[href="/signup"]'):null;
  if(!a)return;
  (window.dataLayer=window.dataLayer||[]).push({event:'cta_click',cta:'signup'});
  if(!window.__pnGtmLoaded){e.preventDefault();var href=a.href;setTimeout(function(){window.location.href=href},300)}
},{passive:false});
</script>`;
}

/** Full static document for one content page. */
export function renderContentPage(page: ContentPage): string {
  const url = abs(page.path);
  const faqJsonLd =
    page.faqs.length > 0
      ? [
          {
            '@type': 'FAQPage',
            '@id': `${url}#faq`,
            inLanguage: 'fa-IR',
            mainEntity: page.faqs.map((f) => ({
              '@type': 'Question',
              name: f.q,
              acceptedAnswer: { '@type': 'Answer', text: f.a },
            })),
          },
        ]
      : [];
  const isArticle = page.kind === 'article';
  /* BlogPosting sits next to (not instead of) the WebPage node: the WebPage
     keeps the page identity that the rest of the graph already references. */
  const articleJsonLd = isArticle
    ? [
        {
          '@type': 'BlogPosting',
          '@id': `${url}#article`,
          headline: page.h1,
          name: page.title,
          description: page.description,
          url,
          mainEntityOfPage: { '@id': `${url}#webpage` },
          inLanguage: 'fa-IR',
          datePublished: page.published ?? page.updated,
          dateModified: page.updated,
          author: { '@type': 'Organization', name: page.author ?? BRAND.nameFa, url: SITE },
          image: OG_IMAGE,
          publisher: { '@id': `${SITE}/#organization` },
          articleSection: page.section,
          keywords: page.keywords?.join(', '),
          isPartOf: { '@id': `${SITE}/#website` },
        },
      ]
    : [];
  /* The site-wide graph in index.html only exists on the SPA shell; a static
     content page must carry its own product + publisher nodes, otherwise its
     WebPage.about/publisher references dangle for a crawler that reads just
     this document. */
  const organizationJsonLd = {
    '@type': 'Organization',
    '@id': `${SITE}/#organization`,
    name: BRAND.nameFa,
    alternateName: BRAND.nameEn,
    url: `${SITE}/`,
    logo: `${SITE}/brand/icon-512.png`,
  };
  const appJsonLd = {
    '@type': 'SoftwareApplication',
    '@id': `${SITE}/#app`,
    name: BRAND.nameFa,
    alternateName: BRAND.nameEn,
    applicationCategory: 'EducationalApplication',
    applicationSubCategory: 'Note-taking',
    operatingSystem: 'Web',
    url: `${SITE}/`,
    inLanguage: 'fa-IR',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'IRR', availability: 'https://schema.org/InStock' },
    publisher: { '@id': `${SITE}/#organization` },
    description: BRAND.tagline,
    featureList: [
      'نوشتن و تایپ فارسی راست‌چین روی صفحهٔ A4',
      'قلم و نوار ابزار: قلم، مداد، هایلایتر، ماژیک، پاک‌کن و نشانگر لیزری',
      'پشتیبانی از فشار قلم و نادیده‌گرفتن لمس کف دست',
      'ورود PDF با استخراج متن و تبدیل به جزوهٔ قابل ویرایش',
      'خروجی PDF، Word و HTML و پشتیبان .pnote',
      'دستیار هوش مصنوعی با تأیید پیش از اعمال تغییر',
      'گروه، ویرایش هم‌زمان و پیشنهادهای قابل بازبینی',
    ],
  };
  const graph = [
    {
      '@type': 'WebPage',
      '@id': `${url}#webpage`,
      url,
      name: page.title,
      description: page.description,
      inLanguage: 'fa-IR',
      isPartOf: { '@id': `${SITE}/#website` },
      about: { '@id': `${SITE}/#app` },
      publisher: { '@id': `${SITE}/#organization` },
      dateModified: page.updated,
    },
    organizationJsonLd,
    appJsonLd,
    ...articleJsonLd,
    breadcrumbs(
      isArticle
        ? [
            { name: 'خانه', path: '/' },
            { name: 'وبلاگ', path: '/blog' },
            { name: page.h1, path: page.path },
          ]
        : [
            { name: 'خانه', path: '/' },
            { name: page.h1, path: page.path },
          ],
    ),
    ...faqJsonLd,
  ];

  const labelFor = (target: string): string => {
    const navMatch = NAV_ITEMS.find((n) => n.path === target)?.label;
    if (navMatch) return navMatch;
    const contentMatch = CONTENT_PAGES.find((p) => p.path === target)?.label;
    if (contentMatch) return contentMatch;
    if (target === BLOG_INDEX.path) return BLOG_INDEX.h1;
    const articleMatch = ARTICLES.find((a) => a.path === target)?.h1;
    if (articleMatch) return articleMatch;
    if (target.startsWith('/help/')) {
      const helpId = target.slice('/help/'.length);
      const helpMatch = HELP_ARTICLES.find((h) => h.id === helpId)?.title;
      if (helpMatch) return helpMatch;
    }
    return target;
  };

  const related = page.related
    .map((target) => `<li><a href="${target}">${escapeHtml(labelFor(target))}</a></li>`)
    .join('');

  /* Inbound links from product pages to the articles that discuss them, so the
     cluster is crawlable without editing every page's copy by hand. */
  const crossLinks = ARTICLES.filter(
    (a) => a.relatedPages.includes(page.path) && a.path !== page.path,
  )
    .map((a) => `<li><a href="${a.path}">${escapeHtml(a.h1)}</a></li>`)
    .join('');

  const faqBlock =
    page.faqs.length > 0
      ? '<section class="faq" aria-labelledby="faq-title"><h2 id="faq-title">پرسش‌های متداول</h2>' +
        page.faqs
          .map((f) => `<details><summary>${escapeHtml(f.q)}</summary><p>${escapeHtml(f.a)}</p></details>`)
          .join('') +
        '</section>'
      : '';

  const answerBlock =
    page.keyFacts && page.keyFacts.length > 0
      ? '<div class="answer" data-ai-summary><p class="answer-label">پاسخ کوتاه</p><ul>' +
        page.keyFacts.map((fact) => `<li>${escapeHtml(fact)}</li>`).join('') +
        '</ul></div>'
      : '';

  const sections = page.sections
    .map((s) => `<section><h2>${escapeHtml(s.h2)}</h2>${s.html}</section>`)
    .join('\n');

  const head = [
    `<title>${escapeHtml(page.title)}</title>`,
    `<meta name="description" content="${escapeHtml(page.description)}" />`,
    '<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1" />',
    `<link rel="canonical" href="${url}" />`,
    `<link rel="alternate" hreflang="fa-IR" href="${url}" />`,
    `<link rel="alternate" hreflang="x-default" href="${url}" />`,
    `<link rel="alternate" type="text/plain" href="${SITE}/llms.txt" title="llms.txt — فهرست محتوا برای مدل‌های زبانی" />`,
    `<link rel="alternate" type="text/plain" href="${SITE}/llms-full.txt" title="متن کامل صفحه‌های عمومی" />`,
    `<link rel="alternate" type="application/rss+xml" href="${SITE}/rss.xml" title="${BRAND.nameFa} — خوراک RSS" />`,
    `<meta property="og:type" content="${isArticle ? 'article' : 'website'}" />`,
    `<meta property="og:site_name" content="${BRAND.nameFa}" />`,
    '<meta property="og:locale" content="fa_IR" />',
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:title" content="${escapeHtml(page.title)}" />`,
    `<meta property="og:description" content="${escapeHtml(page.description)}" />`,
    `<meta property="og:image" content="${OG_IMAGE}" />`,
    `<meta property="og:image:alt" content="${OG_ALT}" />`,
    '<meta property="og:image:type" content="image/png" />',
    '<meta property="og:image:width" content="1200" />',
    '<meta property="og:image:height" content="630" />',
    '<meta name="twitter:card" content="summary_large_image" />',
    `<meta name="twitter:title" content="${escapeHtml(page.title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(page.description)}" />`,
    `<meta name="twitter:image:alt" content="${OG_ALT}" />`,
    `<meta name="twitter:image" content="${OG_IMAGE}" />`,
    `<meta property="article:modified_time" content="${page.updated}" />`,
    ...(isArticle
      ? [
          `<meta property="article:published_time" content="${page.published ?? page.updated}" />`,
          `<meta property="article:section" content="${escapeHtml(page.section ?? '')}" />`,
          `<meta name="author" content="${escapeHtml(page.author ?? BRAND.nameFa)}" />`,
          `<meta name="keywords" content="${escapeHtml(page.keywords?.join('، ') ?? '')}" />`,
        ]
      : []),
    `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph })}</script>`,
  ].join('\n    ');

  return `<!doctype html>
<html lang="fa" dir="rtl">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <meta name="theme-color" content="#f8f3f0" />
    ${head}
    <link rel="icon" href="/brand/favicon.svg" type="image/svg+xml" />
    <link rel="icon" href="/brand/icon-32.png" sizes="32x32" type="image/png" />
    <link rel="apple-touch-icon" href="/brand/apple-touch-icon.png" />
    <link rel="stylesheet" href="/fonts.css" />
    <style>${CONTENT_CSS}</style>
    ${gtmHeadScript()}
  </head>
  <body>
    <header class="site">
      <div class="wrap">
        <a class="brand" href="/" aria-label="${BRAND.nameFa} — خانه">
          <img src="/brand/icon-192.png" alt="" width="26" height="26" />
          <span>${BRAND.nameFa}</span>
        </a>
        <nav class="top" aria-label="صفحه‌های اصلی">${navHtml(page.path)}</nav>
      </div>
    </header>
    <main class="wrap">
      <nav class="crumbs" aria-label="مسیر صفحه"><a href="/">خانه</a>${isArticle ? ' › <a href="/blog">وبلاگ</a>' : ''} › <span>${escapeHtml(page.h1)}</span></nav>
      <article>
        <h1>${escapeHtml(page.h1)}</h1>
        <p class="lead">${escapeHtml(page.lead)}</p>
        ${isArticle ? `<p class="article-meta">${escapeHtml(page.author ?? BRAND.nameFa)} · انتشار: ${page.published ?? page.updated} · آخرین بازبینی: ${page.updated}</p>` : ''}
        ${answerBlock}
        ${sections}
        ${faqBlock}
        <div class="cta">
          <h2 style="margin-top:0">اولین جزوه‌ات را همین حالا بنویس</h2>
          <p>ثبت‌نام رایگان است و بدون نصب شروع می‌شود؛ صفحه‌بندی A4، قلم و نوار ابزار دست‌نویس، بلوک‌های آموزشی و خروجی PDF از همان ابتدا در دسترس‌اند.</p>
          <a class="btn" href="/signup">ساخت حساب رایگان</a>
        </div>
        ${crossLinks ? `<div class="related"><h2>بیشتر بخوانید</h2><ul>${crossLinks}</ul></div>` : ''}
        ${related ? `<div class="related"><h2>صفحه‌های مرتبط</h2><ul>${related}</ul></div>` : ''}
      </article>
    </main>
    ${footerHtml()}
    ${gtmCtaScript()}
  </body>
</html>`;
}
