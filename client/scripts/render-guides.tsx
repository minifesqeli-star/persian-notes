/** Build the no-JS HTML from the same React tree as the interactive public guide. */
import { readFileSync, writeFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom/server.js';
import { IconProvider } from '@/components/icons/provider';
import { GuideExperience } from '@/components/guide/GuideExperience';
import { renderRobots, renderSitemap } from '../../server/src/seo/feeds';
import { guidePath, WIKI_ARTICLES } from '@/wiki/articles';

const manifest = JSON.parse(readFileSync('dist/.vite/manifest.json', 'utf8'));
const entry = manifest['src/pages/HelpPage.tsx'];
const styles = new Set<string>();
const visited = new Set<string>();
function collectStyles(chunk: { css?: string[]; imports?: string[] }) {
  for (const id of chunk.imports ?? []) {
    if (visited.has(id)) continue;
    visited.add(id);
    collectStyles(manifest[id]);
  }
  for (const css of chunk.css ?? []) styles.add(css);
}
collectStyles(entry);
for (const css of manifest['index.html'].css ?? []) styles.delete(css);
const head = [...styles].map(file => `<link rel="stylesheet" href="/${file}">`).join('') +
  `<link rel="modulepreload" href="/${entry.file}">`;
const pages = Object.fromEntries([undefined, ...WIKI_ARTICLES.map(a => a.id)].map(articleId => {
  const path = guidePath(articleId);
  const html = renderToStaticMarkup(
    <StaticRouter location={path}>
      <IconProvider><GuideExperience articleId={articleId} /></IconProvider>
    </StaticRouter>,
  );
  return [path, html];
}));
writeFileSync('dist/.vite/guide.json', JSON.stringify({ head, pages }));

// Serve the same discovery files behind a static proxy and Express.
writeFileSync('dist/robots.txt', renderRobots());
writeFileSync('dist/sitemap.xml', renderSitemap());
