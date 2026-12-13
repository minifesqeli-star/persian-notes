import katex from 'katex';

/** True when exported HTML still contains formula/equation SOURCE markers.
 *  Callers can use this before loading this module, so notes without math
 *  never pay the KaTeX download/parse cost. */
export function hasFormulaMarkup(html: string): boolean {
  return (
    html.includes('class="edu-katex-src"') ||
    html.includes('data-type="equation"') ||
    html.includes('data-type="equationInline"')
  );
}

const escapeHtml = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Replaces formula sources in exported HTML with rendered KaTeX so the
 * print/PDF output shows real math. This module intentionally depends on
 * KaTeX only — it is dynamically imported by lightweight views (thumbnails)
 * instead of pulling the editor extension bundle.
 */
export function renderFormulasInHtml(html: string): string {
  return html.replace(
    /<div class="edu-katex-src"[^>]*>([\s\S]*?)<\/div>/g,
    (_m, latex: string) => {
      const decoded = latex
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>');
      try {
        return katex.renderToString(decoded, { displayMode: true, throwOnError: false });
      } catch {
        return `<code>${decoded}</code>`;
      }
    },
  );
}

/**
 * Renders STRUCTURED EQUATIONS (data-type="equation" / equationInline) for
 * print/PDF/HTML export: the exported HTML carries the LaTeX source as text
 * content (the round-trip), and this pass replaces it with real KaTeX
 * markup — professionally typeset fractions, radicals, scripts, matrices.
 * Display equations wrap in a centered block; inline stays inline.
 */
export function renderEquationsInHtml(html: string): string {
  const decode = (s: string) => s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");

  /* display: <div ... data-type="equation" ...>SOURCE</div> (no nested divs in the payload) */
  html = html.replace(
    /<div ([^>]*data-type="equation"[^>]*)>([\s\S]*?)<\/div>/g,
    (_m, attrStr: string, src: string) => {
      const latex = decode(src).trim();
      const align = /data-align="(\w+)"/.exec(attrStr)?.[1] ?? 'center';
      const numbered = /data-numbered="(\w+)"/.exec(attrStr)?.[1] ?? 'none';
      let rendered: string;
      try {
        rendered = katex.renderToString(latex, { displayMode: false, throwOnError: false, output: 'html' });
      } catch {
        rendered = `<code>${latex}</code>`;
      }
      const no = numbered === 'auto' ? '(n)' : numbered !== 'none' ? numbered : '';
      return `<div class="mq-export-display mq-export-align-${align}">${rendered}${no ? `<span class="mq-export-no">${no}</span>` : ''}</div>`;
    },
  );

  /* inline: <span ... data-type="equationInline" ...>SOURCE</span> */
  html = html.replace(
    /<span ([^>]*data-type="equationInline"[^>]*)>([\s\S]*?)<\/span>/g,
    (_m, _attrStr: string, src: string) => {
      const latex = decode(src).trim();
      try {
        return katex.renderToString(latex, { displayMode: false, throwOnError: false, output: 'html' });
      } catch {
        return `<code>${latex}</code>`;
      }
    },
  );

  return html;
}

/** render a LaTeX formula to HTML with KaTeX; falls back to plain code on error */
export function renderFormula(latex: string, displayMode = true): string {
  try {
    return katex.renderToString(latex, { displayMode, throwOnError: false, output: 'html' });
  } catch {
    return `<code>${escapeHtml(latex)}</code>`;
  }
}
