import { guideMeta } from '../shared/reading.js';
import { readingBody } from './blog.js';
import { escapeHtml } from './html.js';
import { SITE, BRAND, HOME_FAQS, HELP_ARTICLES } from './site.js';
import { CONTENT_PAGES, type ContentPage } from './content.js';
import { ARTICLES, BLOG_INDEX } from './articles.js';

export { escapeHtml };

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

  const guide = guideMeta(pathname, SITE);
  if (guide) {
    return { ...guide, path: pathname, robots: INDEXABLE, ogType: pathname === '/help' ? 'website' : 'article' };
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
  const url = escapeHtml(abs(meta.path));
  const socialTitle = meta.path === '/' ? 'از صدای کلاس تا جزوهٔ آمادهٔ مرور | سمپا نوت' : meta.title;
  const socialDescription = meta.path === '/' ? 'صدای کلاس را به سمپا نوت بده تا با هوش مصنوعی پیش‌نویس جزوه‌ات را بسازی. با هم‌کلاسی‌هایت کاملش کن و PDF بگیر.' : meta.description;
  const tags = [
    `<title>${escapeHtml(meta.title)}</title>`,
    `<meta name="description" content="${escapeHtml(meta.description)}" />`,
    `<meta name="robots" content="${meta.robots}" />`,
    `<meta name="author" content="${BRAND.publisher}" />`,
    ...(meta.path === '/' ? ['<meta name="keywords" content="سمپا نوت، جزوه‌نویسی فارسی، تبدیل صدای کلاس به جزوه، جزوه‌نویسی با هوش مصنوعی" />'] : []),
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
    `<meta name="twitter:card" content="summary" />`,
    `<meta name="twitter:title" content="${escapeHtml(socialTitle)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(socialDescription)}" />`,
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
    '<a href="/ai">هوش مصنوعی</a> · <a href="/faq">سوالات متداول</a> · <a href="/help">راهنما</a> · <a href="/blog">وبلاگ</a></p>' +
    '<p>برای استفاده از سمپا نوت، جاوااسکریپت مرورگر را روشن کنید.</p>' +
    '</div></noscript>'
  );
}


/**
 * Non-JS crawlers (including OAI-SearchBot, PerplexityBot, Claude-SearchBot and
 * first-wave Googlebot) only see static HTML inside <div id="root">. Injecting
 * semantic HTML for the homepage gives them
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
      '<li>ویرایشگر جزوه راست‌به‌چپ با صفحه‌های A4 و A5، حاشیه، سربرگ و شمارهٔ صفحه</li>' +
      '<li>بلوک‌های آموزشی (تعریف، نکتهٔ مهم، نکتهٔ امتحانی، سؤال و جواب، فرمول KaTeX و نمودار درختی)</li>' +
      '<li>قلم، مداد، هایلایتر و پاک‌کن روی جزوه و فایل PDF بدون نیاز به نصب</li>' +
      '<li>ساخت جزوه از متن خام و تبدیل صدای استاد به جزوهٔ مرتب با هوش مصنوعی</li>' +
      '<li>خروجی PDF، Word، HTML و فایل پشتیبان .pnote</li>' +
      '</ul>' +
      `<h2>سوالات متداول</h2><dl>${faqHtml}</dl>` +
      '<nav aria-label="صفحه‌های معرفی"><p>' +
      '<a href="/features">امکانات</a> · <a href="/jozve-nevisi">جزوه‌نویسی فارسی</a> · ' +
      '<a href="/pdf">ساخت PDF فارسی</a> · <a href="/ai">هوش مصنوعی</a> · ' +
      '<a href="/notebook">دفتر دیجیتال</a> · <a href="/blog">وبلاگ و آموزش‌ها</a> · ' +
      '<a href="/help">راهنما</a> · <a href="/faq">پرسش‌ها</a> · <a href="/signup">ثبت‌نام رایگان</a>' +
      '</p></nav></main></div>';
    if (!html.includes('<div id="root"></div>')) return html;
    return html.replace(/<noscript>[\s\S]*?<\/noscript>/, '')
      .replace('<div id="root"></div>', () => ssr);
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
      '@type': page.path === BLOG_INDEX.path ? 'CollectionPage' : page.path === '/about' ? 'AboutPage' : 'WebPage',
      ...(page.path === BLOG_INDEX.path ? {
        mainEntity: {
          '@type': 'ItemList',
          itemListElement: ARTICLES.map((item, index) => ({
            '@type': 'ListItem', position: index + 1, url: abs(item.path), name: item.h1,
          })),
        },
      } : {}),
      keywords: page.keywords,
      breadcrumb: { '@id': `${url}#breadcrumb` },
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
    {
      '@type': 'WebSite', '@id': `${SITE}/#website`, url: SITE + '/',
      name: BRAND.nameFa, alternateName: BRAND.nameEn, inLanguage: 'fa-IR',
      publisher: { '@id': `${SITE}/#organization` },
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
    '<meta name="twitter:card" content="summary" />',
    `<meta name="twitter:title" content="${escapeHtml(page.title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(page.description)}" />`,
    ...(page.keywords?.length ? [`<meta name="keywords" content="${escapeHtml(page.keywords.join('، '))}" />`] : []),
    ...(isArticle
      ? [
          `<meta property="article:modified_time" content="${page.updated}" />`,
          `<meta property="article:published_time" content="${page.published ?? page.updated}" />`,
          `<meta property="article:section" content="${escapeHtml(page.section ?? '')}" />`,
          `<meta name="author" content="${escapeHtml(page.author ?? BRAND.nameFa)}" />`,
        ]
      : []),
    `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph })}</script>`,
  ].join('\n    ');

  return `<!doctype html>
<html lang="fa" dir="rtl">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <meta name="theme-color" content="#f5f5f7" />
    ${head}
    <link rel="icon" href="/brand/favicon.svg" type="image/svg+xml" />
    <link rel="icon" href="/brand/icon-32.png" sizes="32x32" type="image/png" />
    <link rel="apple-touch-icon" href="/brand/apple-touch-icon.png" />
    <link rel="stylesheet" href="/vendor/cdn.jsdelivr.net/gh/rastikerdar/sahel-font@v3.4.0/dist/font-face.css" />
    <link rel="stylesheet" href="/reading/reading.css" />
    <link rel="stylesheet" href="/reading/blog.css" />
    ${gtmHeadScript()}
  </head>
  <body class="pn-reading r-blog">
    ${readingBody(page, answerBlock, faqBlock, related, crossLinks, navHtml(page.path))}
    ${gtmCtaScript()}
  </body>
</html>`;
}
