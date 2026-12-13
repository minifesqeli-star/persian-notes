import type { Express, NextFunction, Request, Response } from 'express';
import path from 'node:path';
import { existsSync, readFileSync, statSync } from 'node:fs';

import { CONTENT_PAGES } from './content.js';
import { ARTICLES, BLOG_INDEX } from './articles.js';
import { renderLlmsFullTxt, renderLlmsTxt, renderRobots, renderRssFeed, renderSitemap } from './feeds.js';
import { injectHead, injectNoscript, injectSsrRootFallback, metaForPath, renderContentPage } from './render.js';

/** Paths served by express.static or the API — never rewritten here. */
const BYPASS = /^\/(?:api\/|assets\/|brand\/|vendor\/)/;

/**
 * Register the crawlable surface BEFORE express.static:
 *  - /robots.txt, /sitemap.xml, /llms.txt generated from the registries
 *  - the static Persian content pages
 *  - a per-URL <head> for every SPA navigation (real title/description/canonical
 *    for public routes, X-Robots-Tag: noindex for the signed-in app)
 *
 * Everything is read-only and cheap: index.html is cached by mtime, the feeds
 * are generated in memory, content pages are constant strings.
 */
export function registerSeoRoutes(app: Express, clientDist: string): void {
  const indexPath = path.join(clientDist, 'index.html');
  let shell: { mtimeMs: number; html: string } | null = null;

  const readShell = (): string | null => {
    if (!existsSync(indexPath)) return null;
    const { mtimeMs } = statSync(indexPath);
    if (!shell || shell.mtimeMs !== mtimeMs) {
      shell = { mtimeMs, html: readFileSync(indexPath, 'utf8') };
    }
    return shell.html;
  };

  /** Date the served markup last changed — the honest lastmod for SPA routes. */
  const siteUpdated = (): string => {
    try {
      return statSync(indexPath).mtime.toISOString().slice(0, 10);
    } catch {
      return new Date().toISOString().slice(0, 10);
    }
  };

  app.get('/robots.txt', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.type('text/plain; charset=utf-8').send(renderRobots());
  });

  app.get('/sitemap.xml', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.type('application/xml; charset=utf-8').send(renderSitemap(siteUpdated()));
  });

  app.get('/llms.txt', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.type('text/plain; charset=utf-8').send(renderLlmsTxt());
  });

  app.get('/llms-full.txt', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.type('text/plain; charset=utf-8').send(renderLlmsFullTxt());
  });

  app.get('/rss.xml', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.type('application/rss+xml; charset=utf-8').send(renderRssFeed());
  });

  /* One canonical spelling per URL: /features/ → /features. */
  app.use((req: Request, res: Response, next: NextFunction) => {
    const isRead = req.method === 'GET' || req.method === 'HEAD';
    if (!isRead || req.path.length <= 1 || !req.path.endsWith('/')) return next();
    const queryIndex = req.originalUrl.indexOf('?');
    const suffix = queryIndex === -1 ? '' : req.originalUrl.slice(queryIndex);
    res.redirect(301, req.path.replace(/\/+$/, '') + suffix);
  });

  const staticPages = [...CONTENT_PAGES, BLOG_INDEX, ...ARTICLES];
  for (const page of staticPages) {
    const html = renderContentPage(page);
    app.get(page.path, (_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.type('text/html; charset=utf-8').send(html);
    });
  }

  /* SPA navigations: serve the built shell with this URL's real <head>. */
  app.get(/^\/(?!api\/|assets\/|brand\/|vendor\/).*/, (req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (BYPASS.test(req.path)) return next();
    if (path.extname(req.path)) return next();
    if (!req.accepts('html')) return next();

    const html = readShell();
    if (!html) return next();

    const meta = metaForPath(req.path);
    if (meta.robots.startsWith('noindex')) {
      // Defense in depth: keep X-Robots-Tag aligned with HTML robots meta
      // (noindex, follow for /login & /signup; noindex, nofollow for private routes).
      res.setHeader('X-Robots-Tag', meta.robots.includes('nofollow') ? 'noindex, nofollow' : 'noindex, follow');
    }
    res.setHeader('Vary', 'Accept');
    res.type('text/html; charset=utf-8').send(injectSsrRootFallback(injectNoscript(injectHead(html, meta), meta), meta));
  });
}
