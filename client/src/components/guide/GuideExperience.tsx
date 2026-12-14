import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { SampaWordmark } from '@/components/brand/BrandLogo';
import { CompactSearch } from '@/components/CompactSearch';
import {
  AltArrowDownIcon, AltArrowLeftIcon, ArrowLeftIcon, ArrowRightIcon, BoltIcon, Book2Icon,
  CheckIcon, ClockCircleIcon, CloseIcon, CopyIcon, FileDownloadIcon, FolderOpenIcon,
  KeyboardIcon, ListIcon, MagnifierIcon, PenIcon, ShieldCheckIcon, StarsIcon, UsersGroupRoundedIcon,
} from '@/components/icons';
import { faDigits } from '@/utils/fa';
import {
  GUIDE_CATEGORIES, WIKI_ARTICLES, articlesInCategory, categoryLabel, findArticle, guidePath, readingLinks, searchArticles,
  type WikiArticle,
} from '@/wiki/articles';
import { GuideMotion } from './GuideMotion';
import './guide.css';

const categoryIcons: Record<string, typeof BoltIcon> = {
  start: BoltIcon, write: PenIcon, organize: FolderOpenIcon,
  collab: UsersGroupRoundedIcon, account: ShieldCheckIcon, reference: KeyboardIcon,
};

function GuideBar({ signedIn }: { signedIn: boolean }) {
  return (
    <header className="r-bar">
      <div className="r-container">
        <Link to="/" aria-label="سمپا نوت — خانه"><SampaWordmark className="r-logo" height={18} /></Link>
        <nav aria-label="منوی اصلی">
          <Link to="/">خانه</Link><a href="/blog">وبلاگ</a><Link to="/help" aria-current="page">راهنما</Link>
        </nav>
        {signedIn ? <Link className="r-button g-home" to="/">جزوه‌هایم <ArrowLeftIcon size={18} /></Link> : <>
          <Link className="r-login" to="/login">ورود</Link>
          <Link className="r-button" to="/signup">شروع رایگان <ArrowLeftIcon size={18} /></Link>
        </>}
      </div>
    </header>
  );
}

function GuideIndex() {
  const [params, setParams] = useSearchParams();
  const search = useRef<{ focus(): void }>(null);
  const query = params.get('q') ?? '';
  const category = GUIDE_CATEGORIES.find(c => c.id === params.get('category'))?.id ?? '';
  const filtered = Boolean(query.trim() || category);
  const results = searchArticles(query).filter(item => !category || item.category === category);
  const state = { guideFilters: params.toString() };

  function filter(q: string, group: string) {
    const next = new URLSearchParams(params);
    if (q) next.set('q', q); else next.delete('q');
    if (group) next.set('category', group); else next.delete('category');
    setParams(next, { replace: true });
  }

  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey || event.isComposing ||
          (event.target as HTMLElement).closest('input, textarea, [contenteditable=true]')) return;
      event.preventDefault();
      search.current?.focus();
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);

  return (
    <div className="r-container r-hub">
      <section className="r-guide-hero">
        <div className="g-intro">
          <h1>راهنمای <em>سمپا نوت</em></h1>
          <div className="r-search" role="search" hidden={import.meta.env.SSR}>
            <MagnifierIcon size={21} aria-hidden="true" />
            <CompactSearch ref={search} type="search" dir="rtl" aria-label="جستجو در راهنما"
              placeholder="در چه زمینه‌ای کمک می‌خواهی؟" value={query} onClear={() => filter('', category)}
              onChange={event => filter(event.target.value, category)}
              onKeyDown={event => {
                if (event.key === 'Escape' && !event.nativeEvent.isComposing && !event.currentTarget.closest('.pn-compact-search')) {
                  filter('', category);
                }
              }} />
            {query ? <button type="button" aria-label="پاک کردن جستجو" onClick={() => {
              filter('', category);
              search.current?.focus();
            }}><CloseIcon size={18} /></button> : <kbd aria-hidden="true">/</kbd>}
          </div>
          <nav className="g-quick" aria-label="دسترسی سریع">
            <Link to={guidePath('start')} state={state}><BoltIcon size={18} />شروع سریع</Link>
            <Link to={guidePath('ai')} state={state}><StarsIcon size={18} />هوش مصنوعی</Link>
            <Link to={guidePath('export')} state={state}><FileDownloadIcon size={18} />خروجی PDF</Link>
          </nav>
        </div>
        <div className="g-noti" aria-hidden="true">
          <img alt="" src="/brand/noti/noti-mobile.webp" />
        </div>
      </section>

      <div className="r-filters" hidden={import.meta.env.SSR} role="group" aria-label="موضوع راهنما">
        {[{ id: '', label: 'همه' }, ...GUIDE_CATEGORIES].map(({ id, label }) => (
          <button type="button" key={id} onClick={() => filter(query, id)} aria-pressed={category === id}>{label}</button>
        ))}
      </div>

      <div role="status" className={filtered ? 'r-match' : 'sr-only'}>
        {filtered && <>
          <span>{results.length ? `${faDigits(results.length)} راهنما` : 'راهنمایی پیدا نشد'}
            {query.trim() && <> برای «<bdi>{query.trim()}</bdi>»</>}</span>
          <button type="button" onClick={() => filter('', '')}>نمایش همه</button>
        </>}
      </div>

      {filtered ? (
        <div className="g-results">
          {results.map(item => (
            <Link key={item.id} to={guidePath(item.id)} state={state}>
              <div>
                <span className="r-meta">{categoryLabel(item.category)} · {faDigits(item.readMinutes)} دقیقه</span>
                <h3>{item.title}</h3>
                <p>{item.summary}</p>
              </div>
              <AltArrowLeftIcon size={20} />
            </Link>
          ))}
          {!results.length && <div className="g-empty">
            <MagnifierIcon size={32} />
            <h3>یک عبارت کوتاه‌تر را امتحان کن</h3>
            <p>مثلاً «قالب»، «اشتراک‌گذاری» یا «چاپ»</p>
            <button type="button" className="r-read" onClick={() => {
              filter('', '');
              search.current?.focus();
            }}>جستجوی دوباره <ArrowLeftIcon size={17} /></button>
          </div>}
        </div>
      ) : <>
        <div className="g-groups">
          {GUIDE_CATEGORIES.map(group => {
            const Icon = categoryIcons[group.id];
            const articles = articlesInCategory(group.id);
            return (
              <section key={group.id} className="g-group">
                <header>
                  <span><Icon size={25} aria-hidden="true" /></span>
                  <div><h3>{group.label}</h3><p>{group.description}</p></div>
                </header>
                {articles.length === 1 && <p className="g-teaser">{articles[0].summary}</p>}
                <ul>
                  {articles.map(item => <li key={item.id}>
                    <Link to={guidePath(item.id)}>{item.title}<AltArrowLeftIcon size={17} /></Link>
                  </li>)}
                </ul>
              </section>
            );
          })}
        </div>
        <section className="g-overview">
          <div>
            <span className="r-eyebrow"><Book2Icon size={20} />راهنمای تصویری</span>
            <h2>از صفحهٔ خالی تا اولین جزوه</h2>
            <Link to={guidePath('start')} className="r-read">آموزش قدم‌به‌قدم <ArrowLeftIcon size={19} /></Link>
          </div>
          <GuideMotion scene="overview" />
        </section>
      </>}
    </div>
  );
}

function CopyGuide({ id }: { id: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timeout = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timeout);
  }, [copied]);

  async function copy() {
    const url = new URL(guidePath(id), location.origin).href;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      window.prompt('لینک راهنما را کپی کن', url);
    }
  }
  return <button type="button" className="r-copy" aria-live="polite" onClick={copy}>
    {copied ? <><CheckIcon size={16} />کپی شد</> : <><CopyIcon size={16} />کپی لینک</>}
  </button>;
}

function GuideContents({ article }: { article: WikiArticle }) {
  const details = useRef<HTMLDetailsElement>(null);
  const [active, setActive] = useState(0);
  useEffect(() => {
    const media = matchMedia('(max-width: 900px)');
    const resize = () => { if (details.current) details.current.open = !media.matches; };
    const steps = article.steps.map((_, i) => document.getElementById(`${article.id}-step-${i + 1}`));
    const onScroll = () => {
      const current = steps.filter(node => node && node.getBoundingClientRect().top <= 130).length;
      setActive(Math.max(0, current - 1));
    };
    resize();
    onScroll();
    media.addEventListener('change', resize);
    document.addEventListener('scroll', onScroll, true);
    return () => {
      media.removeEventListener('change', resize);
      document.removeEventListener('scroll', onScroll, true);
    };
  }, [article]);

  return (
    <aside className="r-aside">
      <details className="r-toc" open={import.meta.env.SSR} ref={details}>
        <summary><ListIcon size={22} />در این راهنما <AltArrowDownIcon size={19} /></summary>
        <nav aria-label="فهرست مراحل">
          {article.steps.map((step, index) => (
            <a key={step.title} href={`#${article.id}-step-${index + 1}`}
              aria-current={index === active ? 'location' : undefined}
              onClick={() => {
                if (details.current && matchMedia('(max-width: 900px)').matches) details.current.open = false;
              }}>{faDigits(index + 1)}. {step.title}</a>
          ))}
        </nav>
      </details>
      <Link to={guidePath()} className="r-aside-link">
        <Book2Icon size={19} />همهٔ راهنماها <ArrowLeftIcon size={17} />
      </Link>
    </aside>
  );
}

function GuideArticle({ article }: { article: WikiArticle }) {
  const { state } = useLocation();
  const filters = state?.guideFilters;
  const hub = filters ? `/help?${filters}` : guidePath();
  const stories = readingLinks.filter(story => story.guides.includes(article.id));
  const index = WIKI_ARTICLES.indexOf(article);
  const previous = WIKI_ARTICLES[index - 1];
  const next = WIKI_ARTICLES[index + 1];
  const related = articlesInCategory(article.category).filter(item => ![article, previous, next].includes(item));

  return (
    <article className="r-container r-article">
      <nav className="r-crumb" aria-label="مسیر راهنما">
        <Link to={hub}><ArrowRightIcon size={17} />راهنما</Link>
        <AltArrowLeftIcon size={15} />{categoryLabel(article.category)}
      </nav>
      <header className="r-article-head">
        <h1>{article.title}</h1>
        <p>{article.summary}</p>
        <div className="r-byline">
          <div className="r-meta">
            <span><ClockCircleIcon size={17} />{faDigits(article.readMinutes)} دقیقه</span>
            <span><ListIcon size={17} />{faDigits(article.steps.length)} مرحله</span>
          </div>
          {!import.meta.env.SSR && <CopyGuide id={article.id} />}
        </div>
      </header>
      <div className="r-reading-layout">
        <GuideContents article={article} />
        <div className="g-body">
          <GuideMotion scene={article.scene} title={article.title} />
          <div className="r-prose">
            {article.steps.map((step, i) => (
              <section className="g-step" id={`${article.id}-step-${i + 1}`} key={step.title}>
                <h2><span>{faDigits(i + 1)}</span>{step.title}</h2>
                <p>{step.body}</p>
              </section>
            ))}
            {!!article.tips?.length && <aside className="answer">
              <strong className="answer-label">نکته‌ها</strong>
              <ul>{article.tips.map(tip => <li key={tip}>{tip}</li>)}</ul>
            </aside>}
          </div>
          {related.length > 0 && <section className="r-related">
            <h2>راهنماهای مرتبط</h2>
            <ul>{related.map(item => <li key={item.id}>
              <Link to={guidePath(item.id)} state={state}>{item.title}</Link>
            </li>)}</ul>
          </section>}
          {stories.length > 0 && <section className="r-related">
            <h2>از وبلاگ سمپا نوت</h2>
            <ul>{stories.map(story => <li key={story.path}>
              <a href={story.path}>{story.label}</a>
            </li>)}</ul>
          </section>}
          <nav className="g-pager" aria-label="مرور راهنماها">
            {previous && <Link to={guidePath(previous.id)} state={state} rel="prev">
              <span><ArrowRightIcon size={17} />قبلی</span>{previous.title}
            </Link>}
            {next && <Link to={guidePath(next.id)} state={state} rel="next">
              <span>بعدی <ArrowLeftIcon size={17} /></span>{next.title}
            </Link>}
          </nav>
          <Link className="r-read" to={hub}><ArrowRightIcon size={18} />بازگشت به راهنما</Link>
        </div>
      </div>
    </article>
  );
}

export function GuideExperience({ articleId, signedIn = false }: { articleId?: string; signedIn?: boolean }) {
  const article = articleId ? findArticle(articleId) : undefined;
  useEffect(() => {
    const anchor = document.getElementById(location.hash.slice(1));
    if (anchor) anchor.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [articleId]);

  return (
    <div className="pn-reading pn-guide" dir="rtl">
      <a href="#guide" className="r-skip">رفتن به راهنما</a>
      <GuideBar signedIn={signedIn} />
      <main id="guide">
        {article ? <GuideArticle article={article} key={article.id} /> : <GuideIndex />}
      </main>
      <footer className="r-footer">
        <nav className="r-container" aria-label="صفحه‌های سایت">
          <Link to="/">خانه</Link><a href="/blog">وبلاگ</a><Link to="/help">راهنما</Link>
          <a href="/rss.xml">RSS</a><a href="https://aghasalar.ir/" rel="noopener">aghasalar.ir</a>
        </nav>
      </footer>
    </div>
  );
}
