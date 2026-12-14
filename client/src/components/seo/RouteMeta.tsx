import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { findArticle, WIKI_ARTICLES } from '@/wiki/articles';
import { LANDING_FAQS } from '@/content/faqs';

/**
 * Per-route document metadata.
 *
 * The app is a single-page bundle, so index.html carries the site-wide defaults
 * and this component republishes the <head> facts that change with the route:
 * title, description, canonical, Open Graph and the robots directive. Public
 * pages are indexable; everything behind sign-in is noindex so the crawler
 * spends its budget on the marketing page and the help articles.
 */
const SITE = 'https://sampanote.ir';

const BRAND_TITLE = 'سمپا نوت | جزوه‌نویسی فارسی و تبدیل صدا به جزوه با هوش مصنوعی';
const BRAND_DESCRIPTION =
  'صدای کلاس یا یادداشت‌های پراکنده‌ات را با هوش مصنوعی به جزوهٔ فارسی تبدیل کن. با هم‌کلاسی‌هایت هم‌زمان ویرایش کن و خروجی PDF یا Word بگیر.';

type PageMeta = { title: string; description: string; indexable: boolean; follow?: boolean };

function metaFor(pathname: string): PageMeta {
  if (pathname === '/') {
    return { title: BRAND_TITLE, description: BRAND_DESCRIPTION, indexable: true };
  }
  if (pathname === '/login') {
    return {
      title: 'ورود به سمپا نوت | دفترچهٔ یادداشت و جزوهٔ دیجیتال فارسی',
      description:
        'به حساب سمپا نوت وارد شوید و جزوه‌هایتان را از هر دستگاهی ادامه دهید؛ فایل‌ها در حساب شما ذخیره می‌شوند.',
      indexable: false,
      follow: true,
    };
  }
  if (pathname === '/signup') {
    return {
      title: 'ثبت‌نام در سمپا نوت | ساخت حساب رایگان',
      description:
        'در چند ثانیه حساب رایگان سمپا نوت را بسازید و جزوه‌هایتان را در مرورگر بنویسید و سازمان‌دهی کنید.',
      indexable: false,
      follow: true,
    };
  }
  const help = pathname.match(/^\/help(?:\/([\w-]+))?$/);
  if (help) {
    const article = help[1] ? findArticle(help[1]) : undefined;
    if (article) {
      return {
        title: `${article.title} | راهنمای سمپا نوت`,
        description: article.summary,
        indexable: true,
      };
    }
    return {
      title: 'راهنمای استفاده از سمپا نوت | دفترچهٔ جزوهٔ فارسی',
      description: `راهنمای گام‌به‌گام سمپا نوت در ${WIKI_ARTICLES.length} بخش: ساخت جزوه، ویرایشگر، صفحه‌بندی، هوش مصنوعی، خروجی، همکاری، امنیت و میانبرها.`,
      indexable: true,
    };
  }
  return {
    title: BRAND_TITLE,
    description: BRAND_DESCRIPTION,
    indexable: false,
  };
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(href: string) {
  let el = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!el) {
    el = document.createElement('link');
    el.rel = 'canonical';
    document.head.appendChild(el);
  }
  el.href = href;
}

function routeJsonLd(pathname: string, meta: PageMeta): object | null {
  if (pathname === '/') {
    return {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      inLanguage: 'fa-IR',
      mainEntity: LANDING_FAQS.map(({ q, a }) => ({
        '@type': 'Question',
        name: q,
        acceptedAnswer: { '@type': 'Answer', text: a },
      })),
    };
  }
  const article = pathname.startsWith('/help/') ? findArticle(pathname.slice(6)) : undefined;
  if (!article) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'TechArticle',
    headline: article.title,
    description: meta.description,
    inLanguage: 'fa-IR',
    mainEntityOfPage: `${SITE}${pathname}`,
    isPartOf: { '@type': 'WebSite', name: 'سمپا نوت', url: `${SITE}/` },
    publisher: { '@type': 'Organization', name: 'سمپا نوت', url: `${SITE}/` },
  };
}

function upsertRouteJsonLd(pathname: string, meta: PageMeta) {
  const id = 'route-jsonld';
  const existing = document.getElementById(id) as HTMLScriptElement | null;
  const data = routeJsonLd(pathname, meta);
  if (!data) {
    existing?.remove();
    return;
  }
  const script = existing ?? document.createElement('script');
  script.id = id;
  script.type = 'application/ld+json';
  script.textContent = JSON.stringify(data);
  if (!existing) document.head.appendChild(script);
}

export function RouteMeta() {
  const { pathname } = useLocation();

  useEffect(() => {
    const meta = metaFor(pathname);
    const canonical = `${SITE}${pathname === '/' ? '/' : pathname}`;

    const socialTitle = pathname === '/' ? 'از صدای کلاس تا جزوهٔ آمادهٔ مرور | سمپا نوت' : meta.title;
    const socialDescription = pathname === '/' ? 'صدای کلاس را به سمپا نوت بده تا با هوش مصنوعی پیش‌نویس جزوه‌ات را بسازی. با هم‌کلاسی‌هایت کاملش کن و PDF بگیر.' : meta.description;
    document.title = meta.title;
    upsertMeta('name', 'description', meta.description);
    upsertMeta('name', 'robots', meta.indexable ? 'index, follow, max-image-preview:large, max-snippet:-1' : meta.follow ? 'noindex, follow, max-image-preview:large' : 'noindex, nofollow');
    upsertMeta('property', 'og:title', socialTitle);
    upsertMeta('property', 'og:description', socialDescription);
    upsertMeta('property', 'og:url', canonical);
    upsertMeta('name', 'twitter:title', socialTitle);
    upsertMeta('name', 'twitter:description', socialDescription);
    upsertCanonical(canonical);
    upsertRouteJsonLd(pathname, meta);
  }, [pathname]);

  return null;
}
