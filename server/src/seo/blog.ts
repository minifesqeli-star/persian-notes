import { ARTICLES, BLOG_INDEX, type ArticlePage } from './articles.js';
import type { ContentPage } from './content.js';
import { findArticle } from '../shared/guide.js';
import { guidePath, readingLinks } from '../shared/reading.js';
import { escapeHtml as esc } from './html.js';

const fa = new Intl.NumberFormat('fa-IR');
const date = new Intl.DateTimeFormat('fa-IR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const icon = (id: string) => `<svg class="r-icon" aria-hidden="true"><use href="/reading/marks.svg#${id}"/></svg>`;

const topics = { ai: 'هوش مصنوعی', pen: 'قلم و PDF', tools: 'انتخاب ابزار' };
const covers: Record<string, { topic: keyof typeof topics; style: string; icon: string; text: string }> = {
  '/blog/tabdil-seda-be-jozve': {
    topic: 'ai', style: 'voice', icon: 'Microphone',
    text: 'از فایل صوتی کلاس تا جزوهٔ آمادهٔ مرور، ببین چطور متن پیاده‌شده را بازبینی کنی و از آن تیتر، نکته و سؤال بسازی.',
  },
  '/blog/kholase-nevisi-ba-hoosh-masnooi': {
    topic: 'ai', style: 'ai', icon: 'Stars',
    text: 'یادداشت‌های پراکنده را به یک جزوهٔ ساختاریافته تبدیل کن و قبل از ثبت، پیشنهادهای دستیار را بررسی کن.',
  },
  '/blog/neveshtan-rooy-pdf-farsi': {
    topic: 'pen', style: 'pdf', icon: 'DocumentText',
    text: 'از حاشیه‌نویسی و هایلایت تا استخراج متن، برای هر نوع PDF راه مناسب را انتخاب کن.',
  },
  '/blog/jozve-nevisi-tablet-qalam': {
    topic: 'pen', style: 'ink', icon: 'Pen',
    text: 'قلم، ضخامت خط و تنظیمات لمس را برای نوشتن روی تبلت یا لپ‌تاپ آماده کن.',
  },
  '/blog/jaygozin-goodnotes-windows': {
    topic: 'tools', style: 'desktop', icon: 'Laptop',
    text: 'امکانات برنامه‌های جزوه‌نویسی در ویندوز را برای دست‌نویس، تایپ فارسی و چاپ مقایسه کن.',
  },
  '/blog/behtarin-barname-jozve-nevisi': {
    topic: 'tools', style: 'book', icon: 'Book2',
    text: 'برای انتخاب دفترچهٔ دیجیتال، از راست‌چین بودن متن تا صفحه‌بندی و خروجی چاپی را بسنج.',
  },
};
const featured = '/blog/tabdil-seda-be-jozve';

function minutes(page: ContentPage) {
  const text = [page.lead, ...(page.keyFacts ?? []), ...page.sections.map(s => s.h2 + ' ' + s.html),
    ...page.faqs.map(f => f.q + ' ' + f.a)].join(' ').replace(/<[^>]*>/g, ' ');
  return fa.format(Math.ceil(text.trim().split(/\s+/).length / 190));
}

function metadata(page: ContentPage) {
  return `<div class="r-meta">
    <span>${icon('Calendar')}<time datetime="${page.updated}">${date.format(new Date(page.updated))}</time></span>
    <span>${icon('ClockCircle')}${minutes(page)} دقیقه مطالعه</span>
  </div>`;
}

/** Illustration layers stay decorative. All titles and article links are real HTML. */
function art({ style, icon: glyph }: typeof covers[string]) {
  const wave = [8,14,9,20,30,17,9,18,28,40,25,11,15,22,10,19,32,18,26,14,8,17,23,12,8]
    .map(h => `<i style="height:${h * 2}%"></i>`).join('');
  return `<div class="r-cover r-${style}" aria-hidden="true">
    <div class="r-art">
      <span class="r-leaf r-leaf-back"></span>
      <span class="r-leaf"><b></b><i></i><i></i><i></i><i></i><i></i><i></i></span>
      ${style === 'voice' ? `<img src="/brand/noti/noti-hero-mobile.webp" alt="" width="435" height="291" />
        <span class="r-sound">${icon('Play')}${wave}</span>` : ''}
      ${style === 'ink' ? '<svg class="r-scribble" viewBox="0 0 160 60" fill="none"><path d="M7 32Q28 4 66 8C84 11 26 41 35 48S115 10 101 26S85 52 148 18" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg>' : ''}
      ${style === 'pdf' ? '<b class="r-pdf-tag">PDF</b>' : ''}
      <span class="r-stamp">${icon(glyph)}</span>
    </div>
  </div>`;
}

function story(item: ArticlePage) {
  const cover = covers[item.path] ?? { topic: 'tools', style: 'book', icon: 'Book2', text: item.description };
  const main = item.path === featured;
  return `<article class="r-story${main ? ' r-feature' : ''}" data-topic="${cover.topic}"
     data-keywords="${esc(item.keywords.join(' '))}">
    <a class="r-story-link" href="${item.path}" aria-labelledby="story-${item.path.split('/').pop()}">
      ${art(cover)}
      <div class="r-story-body">
        <div class="r-eyebrow">${main ? icon('Stars') + ' پیشنهاد سردبیر' : icon(cover.icon) + esc(item.section)}</div>
        <h2 id="story-${item.path.split('/').pop()}">${esc(item.h1)}</h2>
        <p>${esc(cover.text)}</p>
        ${metadata(item)}
        <span class="r-read">مطالعهٔ مقاله ${icon('ArrowLeft')}</span>
      </div>
    </a>
  </article>`;
}

function indexHtml() {
  const ordered = [...ARTICLES].sort((a, b) =>
    Number(b.path === featured) - Number(a.path === featured) || b.published.localeCompare(a.published));
  return `<div class="r-container r-hub">
    <div class="r-index-head">
      <h1>وبلاگ <em>سمپا نوت</em></h1>
      <div class="r-search" role="search" hidden>
        <button type="button" class="r-search-trigger" aria-label="جستجو در وبلاگ" aria-controls="blog-search" aria-expanded="false">${icon('Magnifier')}</button>
        <input id="blog-search" type="search" placeholder="جستجو در مقاله‌ها" aria-label="جستجو در مقاله‌ها" />
        <button type="button" class="r-clear" aria-label="پاک کردن جستجو" hidden>${icon('CloseCircle')}</button>
        <kbd aria-hidden="true">/</kbd>
      </div>
    </div>
    <div class="r-filters" role="group" aria-label="موضوع مقاله‌ها" hidden>
      <button type="button" data-filter="all" aria-pressed="true">همه</button>
      ${Object.entries(topics).map(([id, name]) => `<button type="button" data-filter="${id}" aria-pressed="false">${name}</button>`).join('')}
    </div>
    <div class="r-match" role="status" hidden><span></span><button type="button">نمایش همه</button></div>
    <div class="r-stories">${ordered.map(story).join('')}</div>
    <details class="r-policy"><summary>چطور می‌نویسیم؟ ${icon('AltArrowDown')}</summary>
      <div class="r-prose"><p>${esc(BLOG_INDEX.lead)}</p>${BLOG_INDEX.sections.map(s => s.html).join('')}</div>
    </details>
  </div>`;
}

function articleHtml(page: ContentPage, answer: string, faq: string) {
  const isPost = page.kind === 'article';
  const guides = readingLinks.find(story => story.path === page.path)?.guides ?? [];
  const guideLinks = guides.map(id => {
    const guide = findArticle(id);
    return guide ? `<li><a href="${guidePath(guide.id)}">${esc(guide.title)}</a></li>` : '';
  }).join('');
  const links = page.sections.map((s, i) => `<a href="#section-${i + 1}">${esc(s.h2)}</a>`).join('');
  const sections = page.sections.map((s, i) =>
    `<section id="section-${i + 1}"><h2>${esc(s.h2)}</h2>${s.html.replaceAll('<div class="table-wrap">', '<div class="table-wrap" tabindex="0" role="region" aria-label="جدول مقایسه">')}</section>`).join('');
  return `<article class="r-container r-article">
    <nav class="r-crumb" aria-label="مسیر صفحه"><a href="${isPost ? '/blog' : '/'}">${icon('ArrowRight')} ${isPost ? 'وبلاگ' : 'خانه'}</a>${icon('AltArrowLeft')}${esc(page.section ?? page.label)}</nav>
    <header class="r-article-head">
      <h1>${esc(page.h1)}</h1>
      <div class="r-byline">${isPost ? `<span>${esc(page.author ?? 'سمپا نوت')}</span>` : ''}${metadata(page)}
        <button type="button" class="r-copy" hidden>${icon('Copy')}<span aria-live="polite">کپی لینک</span></button>
      </div>
    </header>
    <div class="r-reading-layout">
      <aside class="r-aside">
        <details class="r-toc" open>
          <summary>${icon('List')} فهرست ${isPost ? 'مقاله' : 'صفحه'} ${icon('AltArrowDown')}</summary>
          <nav aria-label="فهرست ${isPost ? 'مقاله' : 'صفحه'}">${links}${faq ? '<a href="#faq-title">پرسش‌های متداول</a>' : ''}</nav>
        </details>
        <a class="r-aside-link" href="/help">${icon('Book2')} راهنمای سمپا نوت ${icon('ArrowLeft')}</a>
      </aside>
      <div class="r-prose">
        <p class="r-lead">${esc(page.lead)}</p>
        ${answer}${sections}${faq}
        ${guideLinks ? `<section class="r-related"><h2>راهنمای گام‌به‌گام</h2><ul>${guideLinks}</ul></section>` : ''}
        <p class="r-dates">${page.published ? `انتشار <time datetime="${page.published}">${date.format(new Date(page.published))}</time> · ` : ''}آخرین بازبینی <time datetime="${page.updated}">${date.format(new Date(page.updated))}</time></p>
        <a href="/blog" class="r-read">${icon('ArrowRight')} ${isPost ? 'همهٔ مقاله‌ها' : 'وبلاگ سمپا نوت'}</a>
      </div>
    </div>
  </article>`;
}

export function readingBody(page: ContentPage, answer: string, faq: string, related: string, crossLinks: string, nav: string) {
  const isIndex = page.path === BLOG_INDEX.path;
  return `<a class="r-skip" href="#main">رفتن به محتوا</a>
    <header class="r-bar">
      <div class="r-container">
        <a href="/" aria-label="سمپا نوت — خانه"><svg class="r-logo" aria-hidden="true"><use href="/reading/marks.svg#sampa"/></svg></a>
        <nav aria-label="منوی اصلی"><a href="/">خانه</a><a href="/blog"${isIndex || page.kind === 'article' ? ' aria-current="page"' : ''}>وبلاگ</a><a href="/help">راهنما</a></nav>
        <a class="r-login" href="/login">ورود</a><a class="r-button" href="/signup">شروع رایگان ${icon('ArrowLeft')}</a>
      </div>
      ${isIndex ? '' : '<div class="r-progress"></div>'}
    </header>
    <main id="main">
      ${isIndex ? indexHtml() : articleHtml(page, answer, faq)}
      <div class="r-container">
        ${crossLinks ? `<section class="r-related"><h2>بیشتر بخوانید</h2><ul>${crossLinks}</ul></section>` : ''}
        ${related ? `<section class="r-related"><h2>صفحه‌های مرتبط</h2><ul>${related}</ul></section>` : ''}
        <div class="r-cta"><div><h2>اولین جزوه‌ات را همین حالا بنویس</h2>
          <p>با یک حساب رایگان در مرورگر شروع کن و از جزوه‌ات PDF بگیر.</p></div>
          <a class="r-button" href="/signup">ساخت حساب رایگان ${icon('ArrowLeft')}</a>
        </div>
      </div>
    </main>
    <footer class="r-footer"><nav class="r-container" aria-label="صفحه‌های سایت">${nav}<a href="/rss.xml">RSS</a><a href="https://aghasalar.ir/" rel="noopener">aghasalar.ir</a></nav></footer>
    <script defer src="/reading/blog.js"></script>`;
}
