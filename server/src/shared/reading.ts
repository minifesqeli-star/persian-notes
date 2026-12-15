import { findArticle, WIKI_ARTICLES } from './guide.js';

/** Canonical routes. The blog is served as HTML and requires a document navigation. */
export function guidePath(id?: string) {
  return id ? `/help/${id}` : '/help';
}

/** Keep bookmarks from the former settings tab public, even before sign-in. */
export function legacyGuideTarget(pathname: string, params: URLSearchParams) {
  const fromSettings = pathname === '/settings' && params.get('tab') === 'guide';
  if (!fromSettings && !(pathname === '/help' && params.has('topic'))) return null;
  const article = findArticle(params.get('topic') ?? '');
  const filters = new URLSearchParams();
  if (!article) {
    for (const key of ['q', 'category']) {
      const value = params.get(key);
      if (value) filters.set(key, value);
    }
  }
  return guidePath(article?.id) + (filters.size ? '?' + filters.toString() : '');
}

// A single relationship supplies both the article's practical guide and the
// guide's further reading. Only the link labels go into the browser bundle.
export const readingLinks = [
  { path: '/blog/tabdil-seda-be-jozve', label: 'تبدیل صدای کلاس به جزوه', guides: ['ai'] },
  { path: '/blog/kholase-nevisi-ba-hoosh-masnooi', label: 'خلاصه‌نویسی با هوش مصنوعی', guides: ['ai', 'editor'] },
  { path: '/blog/neveshtan-rooy-pdf-farsi', label: 'نوشتن روی PDF فارسی', guides: ['export', 'pages'] },
  { path: '/blog/jozve-nevisi-tablet-qalam', label: 'جزوه‌نویسی با قلم روی تبلت', guides: ['editor', 'pages'] },
  { path: '/blog/jaygozin-goodnotes-windows', label: 'انتخاب ابزار جزوه‌نویسی در ویندوز', guides: ['notes'] },
  { path: '/blog/behtarin-barname-jozve-nevisi', label: 'انتخاب برنامهٔ جزوه‌نویسی', guides: ['start', 'subjects'] },
];

// Keep the server head and in-app navigation in sync, including breadcrumbs.
export function guideMeta(path: string, site: string) {
  const article = path.startsWith('/help/') ? findArticle(path.slice(6)) : undefined;
  if (!article && path !== '/help') return;
  const title = article ? `${article.title} | راهنمای سمپا نوت` : 'راهنمای استفاده از سمپا نوت | دفترچهٔ جزوهٔ فارسی';
  const description = article?.summary ??
    `راهنمای گام‌به‌گام سمپا نوت در ${WIKI_ARTICLES.length} بخش: ساخت جزوه، ویرایشگر، صفحه‌بندی، هوش مصنوعی، خروجی، همکاری، امنیت و میانبرها.`;
  const trail = [{ name: 'خانه', path: '/' }, { name: 'راهنما', path: '/help' }];
  if (article) trail.push({ name: article.title, path });
  const jsonLd = [
    {
      ...(article ? {
        '@type': 'TechArticle', '@id': `${site}${path}#article`,
        headline: article.title, mainEntityOfPage: site + path,
        publisher: { '@id': `${site}/#organization` },
      } : {
        '@type': 'CollectionPage', '@id': `${site}/help#page`, name: 'راهنمای سمپا نوت',
        hasPart: WIKI_ARTICLES.map(a => ({ '@id': site + guidePath(a.id) + '#article' })),
      }),
      url: site + path,
      breadcrumb: { '@id': site + path + '#breadcrumb' },
      description, inLanguage: 'fa-IR', isPartOf: { '@id': `${site}/#website` },
    },
    {
      '@type': 'BreadcrumbList', '@id': `${site}${path}#breadcrumb`,
      itemListElement: trail.map(({ name, path }, i) => ({
        '@type': 'ListItem', position: i + 1, name, item: site + path,
      })),
    },
  ];
  return { title, description, jsonLd };
}
