import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import express from 'express';
import request from 'supertest';
import { registerSeoRoutes } from '../seo/routes.js';
import { renderRobots, renderSitemap } from '../seo/feeds.js';
import { SITE, HELP_ARTICLES, PRIVATE_PATHS } from '../seo/site.js';
import { CONTENT_PAGES } from '../seo/content.js';
import { ARTICLES, BLOG_INDEX } from '../seo/articles.js';

const app = express();
const client = new URL('../../../client/', import.meta.url);
registerSeoRoutes(app, fileURLToPath(client));

test('public URLs are canonical, indexable, distinct and carry valid JSON-LD', async () => {
  const xml = renderSitemap();
  assert.equal(xml, renderSitemap('2099-01-01'));
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  const paths = ['/', '/help', ...HELP_ARTICLES.map(a => '/help/' + a.id),
    ...[...CONTENT_PAGES, BLOG_INDEX, ...ARTICLES].map(p => p.path)];
  assert.deepEqual(urls.sort(), paths.map(path => SITE + path).sort());
  const titles = new Set<string>();
  for (const path of paths) {
    const { text } = await request(app).get(path).expect(200);
    assert.ok(text.includes('rel="canonical" href="' + SITE + path + '"'), path);
    assert.match(text, /name="robots" content="index, follow/);
    const title = text.match(/<title>(.*?)<\/title>/)?.[1];
    assert.ok(title && !titles.has(title), path);
    titles.add(title);
    const data = [...text.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)];
    assert.ok(data.length, path);
    for (const match of data) JSON.parse(match[1]);
  }
});

test('static robots matches the server and AI search uses the same exclusions', async () => {
  const robots = renderRobots();
  assert.equal(robots, readFileSync(new URL('public/robots.txt', client), 'utf8'));
  for (const bot of ['OAI-SearchBot', 'Claude-SearchBot', 'PerplexityBot', '*'])
    assert.ok(robots.includes('User-agent: ' + bot + '\n'));
  for (const path of PRIVATE_PATHS) {
    const base = path.replace(/\/$/, '');
    assert.ok(robots.includes('Disallow: ' + base + '/\n'));
    await request(app).get(base).expect('X-Robots-Tag', /noindex/);
  }
  await request(app).get('/robots.txt').expect(200, robots);
  await request(app).get('/sitemap.xml').expect('Content-Type', /xml/).expect(200, renderSitemap());
  for (const endpoint of ['/llms.txt', '/llms-full.txt']) {
    const res = await request(app).get(endpoint).expect(200);
    assert.ok(res.text.includes(SITE + '/help/ai'));
  }
});

test('canonical redirects and missing public pages', async () => {
  for (const [from, to] of [['/index.html', '/'], ['/wiki/ai', '/help/ai'], ['/pdf.html', '/pdf']])
    await request(app).get(from).expect(301).expect('Location', to);
  for (const path of ['/blog/unknown', '/help/unknown'])
    await request(app).get(path).expect(404).expect('X-Robots-Tag', /noindex/);
});
