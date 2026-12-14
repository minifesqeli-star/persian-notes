import { CompactSearch } from '@/components/CompactSearch';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeftIcon, ArrowRightIcon, ClockCircleIcon, MagnifierIcon, StarsIcon } from '@/components/icons';
import {
  GUIDE_CATEGORIES,
  WIKI_ARTICLES,
  categoryLabel,
  findArticle,
  searchArticles,
  type WikiArticle,
} from '@/wiki/articles';
import { faDigits } from '@/utils/fa';
import { GuideMotion } from './GuideMotion';
import './guide.css';

interface GuideExperienceProps {
  articleId?: string;
  standalone?: boolean;
}

function StandaloneBar() {
  return (
    <nav className="g-standalone-bar" aria-label="بازگشت به برنامه">
      <Link to="/">
        <ArrowRightIcon size={16} aria-hidden="true" />
        بازگشت به سمپا نوت
      </Link>
      <span>مرکز راهنما</span>
    </nav>
  );
}

export function GuideExperience({ articleId, standalone = false }: GuideExperienceProps) {
  const article = articleId ? findArticle(articleId) : undefined;
  const hubHref = standalone ? '/help' : '/settings?tab=guide';
  const articleHref = (id: string) => (standalone ? `/help/${id}` : `/settings?tab=guide&topic=${id}`);
  const Heading = standalone ? 'h1' : 'h2';

  useEffect(() => {
    const main = document.querySelector('main');
    if (main) main.scrollTo({ top: 0, behavior: 'auto' });
    else window.scrollTo(0, 0);
  }, [articleId]);

  if (article) {
    const index = WIKI_ARTICLES.findIndex((item) => item.id === article.id);
    const previous = WIKI_ARTICLES[index - 1];
    const next = WIKI_ARTICLES[index + 1];
    const related = WIKI_ARTICLES
      .filter((item) => item.category === article.category && item.id !== article.id)
      .slice(0, 3);

    return (
      <div className={`pn-guide ${standalone ? 'pn-guide-standalone' : 'pn-guide-embedded'}`} dir="rtl">
        {standalone && <StandaloneBar />}
        <nav className="g-breadcrumb" aria-label="مسیر راهنما">
          <Link to={hubHref}>
            <ArrowRightIcon size={16} aria-hidden="true" />
            مرکز راهنما
          </Link>
          <span aria-hidden="true">/</span>
          <span>{categoryLabel(article.category)}</span>
        </nav>

        <header className="g-article-head">
          <span className="g-kicker">{article.section}</span>
          <Heading className="g-article-title">{article.title}</Heading>
          <p className="g-article-summary">{article.summary}</p>
          <div className="g-article-meta">
            <span><ClockCircleIcon size={16} aria-hidden="true" /> {faDigits(article.readMinutes)} دقیقه مطالعه</span>
            <span>{faDigits(article.steps.length)} گام عملی</span>
            <span className="g-meta-motion"><StarsIcon size={16} aria-hidden="true" /> راهنمای تصویری</span>
          </div>
        </header>

        <nav className="g-mobile-toc" aria-label="گام‌های این راهنما">
          <span>در این راهنما</span>
          <ol>
            {article.steps.map((step, stepIndex) => (
              <li key={step.title}>
                <a href={`#${article.id}-step-${stepIndex + 1}`}>
                  {faDigits(stepIndex + 1)}. {step.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <GuideMotion scene={article.scene} title={article.title} />

        <div className="g-article-layout">
          <aside className="g-toc" aria-label="فهرست گام‌ها">
            <p>در این راهنما</p>
            <ol>
              {article.steps.map((step, stepIndex) => (
                <li key={step.title}>
                  <a href={`#${article.id}-step-${stepIndex + 1}`}>
                    <span>{faDigits(stepIndex + 1)}</span>
                    {step.title}
                  </a>
                </li>
              ))}
            </ol>
            {related.length > 0 && (
              <div className="g-related">
                <p>راهنمای مرتبط</p>
                {related.map((item) => (
                  <Link key={item.id} to={articleHref(item.id)}>{item.title}</Link>
                ))}
              </div>
            )}
          </aside>

          <div className="g-article-body">
            {article.steps.map((step, stepIndex) => (
              <section key={step.title} id={`${article.id}-step-${stepIndex + 1}`} className="g-step">
                <span className="g-step-number">{faDigits(stepIndex + 1)}</span>
                <div>
                  <h3>{step.title}</h3>
                  <p>{step.body}</p>
                </div>
              </section>
            ))}

            {article.tips && article.tips.length > 0 && (
              <aside className="g-tips" aria-label="نکته‌های مهم">
                <span className="g-tips-label">نکته</span>
                <ul>
                  {article.tips.map((tip) => <li key={tip}>{tip}</li>)}
                </ul>
              </aside>
            )}

            <nav className="g-pager" aria-label="مقالهٔ قبل و بعد">
              {previous ? (
                <Link to={articleHref(previous.id)} className="g-pager-link">
                  <span>مقالهٔ قبل</span>
                  <strong>{previous.title}</strong>
                </Link>
              ) : <span />}
              {next ? (
                <Link to={articleHref(next.id)} className="g-pager-link isNext">
                  <span>مقالهٔ بعد</span>
                  <strong>{next.title}</strong>
                </Link>
              ) : <span />}
            </nav>

            <Link to={hubHref} className="g-back-hub">
              <ArrowRightIcon size={16} aria-hidden="true" />
              بازگشت به مرکز راهنما
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <GuideHub standalone={standalone} articleHref={articleHref} Heading={Heading} />;
}

function GuideHub({
  standalone,
  articleHref,
  Heading,
}: {
  standalone: boolean;
  articleHref: (id: string) => string;
  Heading: 'h1' | 'h2';
}) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const searchRef = useRef<{ focus(): void }>(null);
  const indexRef = useRef<HTMLElement>(null);
  const pendingScroll = useRef<'hero' | 'filter' | null>(null);

  const chooseCategory = (id: string, from: 'hero' | 'filter') => {
    pendingScroll.current = from;
    setCategory(id);
  };

  useEffect(() => {
    const from = pendingScroll.current;
    if (!from) return;
    pendingScroll.current = null;
    const scroller = document.querySelector('main');
    const index = indexRef.current;
    if (!index) return;
    const target = (from === 'filter'
      ? index.querySelector('.g-list .g-row, .g-empty')
      : index.querySelector('.g-section-head')) as HTMLElement | null;
    const header = document.querySelector('.sticky.top-0') as HTMLElement | null;
    const filter = index.querySelector('.g-mobile-filter') as HTMLElement | null;
    if (!target) return;
    const viewTop = scroller ? scroller.getBoundingClientRect().top : 0;
    const scrollTop = scroller ? scroller.scrollTop : window.scrollY;
    const offset = (header?.offsetHeight ?? 0) + (from === 'filter' ? (filter?.offsetHeight ?? 0) : 0) + 8;
    const top = Math.max(0, target.getBoundingClientRect().top - viewTop + scrollTop - offset);
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    if (scroller) scroller.scrollTo({ top, behavior });
    else window.scrollTo({ top, behavior });
  }, [category]);

  useEffect(() => {
    const focusSearch = (event: KeyboardEvent) => {
      if (event.key !== '/') return;
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      event.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener('keydown', focusSearch);
    return () => window.removeEventListener('keydown', focusSearch);
  }, []);

  const filtered = useMemo(() => {
    const matched = searchArticles(query);
    return category === 'all' ? matched : matched.filter((item) => item.category === category);
  }, [query, category]);

  const grouped = useMemo(() => {
    if (query.trim() || category !== 'all') return [{ id: '', items: filtered }];
    return GUIDE_CATEGORIES.map((item) => ({
      id: item.id,
      items: WIKI_ARTICLES.filter((article) => article.category === item.id),
    }));
  }, [filtered, query, category]);

  return (
    <div className={`pn-guide ${standalone ? 'pn-guide-standalone' : 'pn-guide-embedded'}`} dir="rtl" id="pn-guide-root">
      {standalone && <StandaloneBar />}
      <header className="g-hero">
        <div className="g-hero-grid" aria-hidden="true" />
        <div className="g-hero-copy">
          <span className="g-kicker">مرکز راهنما / نسخهٔ ۲.۰</span>
          <Heading className="g-hero-title">از اولین صفحه تا همکاری زنده.</Heading>
          <p className="g-hero-lede">
            راهنمای کامل سمپا نوت؛ با توضیح گام‌به‌گام و موشن‌گرافیک‌های کوتاه برای دیدن آنچه در برنامه اتفاق می‌افتد.
          </p>

          <div className="g-search">
            <MagnifierIcon size={18} aria-hidden="true" />
            <span className="g-search-label">جستجو در راهنما</span>
            <CompactSearch
              ref={searchRef}
              onClear={() => setQuery('')}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="مثلاً هوش مصنوعی، خروجی، گروه…"
              aria-label="جستجو در راهنما"
            />
            <kbd aria-hidden="true">/</kbd>
          </div>

          <div className="g-categories" role="group" aria-label="دسته‌بندی راهنما">
            <button type="button" className={category === 'all' ? 'isActive' : ''} aria-pressed={category === 'all'} onClick={() => chooseCategory('all', 'hero')}>
              همه
            </button>
            {GUIDE_CATEGORIES.map((item) => (
              <button
                key={item.id}
                type="button"
                className={category === item.id ? 'isActive' : ''}
                aria-pressed={category === item.id}
                onClick={() => chooseCategory(item.id, 'hero')}
              >
                {item.label}
              </button>
            ))}
          </div>

          <Link to={articleHref('start')} className="g-hero-start">
            <ArrowLeftIcon size={16} aria-hidden="true" />
            شروع سریع
          </Link>
        </div>

        <div className="g-hero-art" aria-hidden="true">
          <span className="g-hero-orbit" />
          <span className="g-hero-page gh-a"><b>۱</b><i /><i /><i /></span>
          <span className="g-hero-page gh-b"><b>۲</b><i /><i /></span>
          <span className="g-hero-page gh-c"><b>/</b><i /><i /><i className="short" /></span>
          <span className="g-hero-caret" />
          <span className="g-hero-tag">متن + حرکت</span>
        </div>
      </header>

      <section className="g-feature" aria-labelledby="g-feature-title">
        <div className="g-section-head">
          <div>
            <span className="g-kicker">تور سریع</span>
            <h3 id="g-feature-title">راهنما را ببینید، بعد بخوانید.</h3>
          </div>
          <p>سه فصل کوتاه، پشت سر هم و خودکار نمایش داده می‌شوند؛ متن کامل هر موضوع پایین همین صفحه است.</p>
        </div>
        <GuideMotion scene="overview" title="از صفحهٔ خالی تا جزوهٔ منظم" />
      </section>

      <section className="g-index" aria-labelledby="g-index-title" ref={indexRef}>
        <div className="g-section-head">
          <div>
            <span className="g-kicker">فهرست کامل</span>
            <h3 id="g-index-title" aria-live="polite">{filtered.length} مقاله</h3>
          </div>
          <p>جستجو کنید یا از دسته‌بندی‌ها استفاده کنید. همهٔ مقاله‌ها متن کامل و راهنمای تصویری دارند.</p>
        </div>

        <div className="g-mobile-filter" role="group" aria-label="فیلتر سریع راهنما">
          <button type="button" className={category === 'all' ? 'isActive' : ''} aria-pressed={category === 'all'} onClick={() => chooseCategory('all', 'filter')}>
            همه
          </button>
          {GUIDE_CATEGORIES.map((item) => (
            <button
              key={item.id}
              type="button"
              className={category === item.id ? 'isActive' : ''}
              aria-pressed={category === item.id}
              onClick={() => chooseCategory(item.id, 'filter')}
            >
              {item.label}
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <div className="g-empty">
            <strong>مقاله‌ای با این عبارت پیدا نشد.</strong>
            <p>عبارت کوتاه‌تری امتحان کنید یا دسته‌بندی را روی «همه» بگذارید.</p>
            <button type="button" onClick={() => { setQuery(''); setCategory('all'); }}>پاک کردن جستجو</button>
          </div>
        ) : (
          grouped.map((group) => (
            <div key={group.id || 'results'} className="g-group">
              {group.id && (
                <div className="g-group-title">
                  <h4>{categoryLabel(group.id)}</h4>
                  <span>{GUIDE_CATEGORIES.find((item) => item.id === group.id)?.description}</span>
                </div>
              )}
              <div className="g-list">
                {group.items.map((item) => {
                  const number = WIKI_ARTICLES.indexOf(item) + 1;
                  return (
                    <Link key={item.id} to={articleHref(item.id)} className="g-row">
                      <span className="g-row-number">{faDigits(number)}</span>
                      <span className="g-row-main">
                        <strong>{item.title}</strong>
                        <span>{item.summary}</span>
                      </span>
                      <span className="g-row-meta">{faDigits(item.readMinutes)} دقیقه</span>
                      <ArrowLeftIcon size={16} aria-hidden="true" />
                    </Link>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </section>

      <footer className="g-hub-footer">
        <StarsIcon size={16} aria-hidden="true" />
        <span>این راهنما همراه با خود برنامه به‌روز می‌شود؛ اگر جایی مبهم بود، از تنظیمات همان بخش کمک بگیرید.</span>
        {standalone && <Link to="/">بازگشت به سمپا نوت</Link>}
        {!standalone && <Link to="/help">نمایش در صفحهٔ مستقل</Link>}
      </footer>
    </div>
  );
}
