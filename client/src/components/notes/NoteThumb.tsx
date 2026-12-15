import { safeNoteHtml } from '@/utils/safeNoteHtml';
import { useEffect, useMemo, useState } from 'react';
import { DEFAULT_BORDER_SETTINGS } from '@/types';
import { pageBorderSvgString, bookletSvgString } from '@/components/border/PageBorder';
import { useApp } from '@/store/AppProvider';
import type { Note } from '@/types';

/** A4 @96dpi — same constants the editor sheets use */
const A4_W = 794;
const A4_H = 1123;

const PAGE_KINDS = ['framed', 'blank', 'notebook', 'cover', 'toc', 'booklet', 'cornell', 'grid', 'exam', 'timeline', 'planner'];

/** True when HTML still carries formula/equation SOURCE markers. Kept local
 *  (duplicated three string checks) so the KaTeX module is never imported for
 *  the common note without math. */
function hasFormulaSource(html: string): boolean {
  return (
    html.includes('class="edu-katex-src"') ||
    html.includes('data-type="equation"') ||
    html.includes('data-type="equationInline"')
  );
}

/** split the merged note content into its FIRST page — pageBreak marks the
 *  boundary (the same contract splitDocIntoPages uses in the editor), so the
 *  thumbnail shows exactly what sheet 1 of the note looks like */
function firstPageOf(content: Record<string, unknown> | null | undefined): {
  doc: Record<string, unknown>;
  kind: string;
} {
  const attrs = ((content?.attrs ?? {}) as Record<string, unknown>);
  const rawKind = attrs.pageKind;
  const kind = typeof rawKind === 'string' && PAGE_KINDS.includes(rawKind) ? rawKind : 'framed';
  const blocks = Array.isArray(content?.content) ? (content.content as Record<string, unknown>[]) : [];
  const nodes: Record<string, unknown>[] = [];
  for (const b of blocks) {
    if ((b as { type?: string }).type === 'pageBreak') break;
    nodes.push(b);
  }
  return { doc: { type: 'doc', attrs, content: nodes }, kind };
}

/** The saved `html` is the editor's own serialization — use its first page
 *  directly instead of rebuilding the whole ProseMirror schema. Notes saved
 *  before `html` existed still use the lazily-loaded static serializer below. */
function firstPageOfHtml(html: string | null | undefined): string {
  const raw = typeof html === 'string' ? html : '';
  if (!raw) return '';
  const match = /<div\b[^>]*\bdata-type=["']page-break["'][^>]*>/i.exec(raw);
  return match ? raw.slice(0, match.index) : raw;
}

/** Text of a JSON node (no editor import). */
function textOf(node: Record<string, unknown>): string {
  let out = typeof node.text === 'string' ? node.text : '';
  if (Array.isArray(node.content)) {
    for (const child of node.content) out += ' ' + textOf(child as Record<string, unknown>);
  }
  return out;
}

/** A dependency-free preview for the most common legacy shape: plain
 *  paragraphs/headings with no saved HTML. Avoids loading the full editor
 *  schema just to draw an empty or one-line old note. Returns null for any
 *  document that contains richer blocks, which still gets the exact static
 *  serializer on demand. */
function simpleDocHtml(doc: Record<string, unknown>): string | null {
  const nodes = Array.isArray(doc.content) ? (doc.content as Record<string, unknown>[]) : [];
  if (!nodes.length) return '';
  if (!nodes.every((n) => n.type === 'paragraph' || n.type === 'heading')) return null;
  const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return nodes
    .map((n) => {
      const text = textOf(n).replace(/\s+/g, ' ').trim();
      if (!text) return '';
      const attrs = n.attrs as Record<string, unknown> | undefined;
      const level = n.type === 'heading' ? Number(attrs?.level ?? 2) : 0;
      const tag = level >= 1 && level <= 6 ? `h${level}` : 'p';
      return `<${tag}>${escape(text)}</${tag}>`;
    })
    .join('');
}

/**
 * NoteThumb — a scaled-down A4 sheet preview of the note's FIRST page.
 * Content HTML comes from the note's saved editor HTML when available;
 * otherwise the static schema is loaded on demand. KaTeX is loaded only when
 * the HTML actually contains a formula marker. The real frame chrome
 * (framed/booklet SVG) rides on top, so the thumb reads as "this is what page
 * 1 looks like". Purely presentational: pointer-events none, aria-hidden.
 */
export function NoteThumb({ note, width = 84, chrome = true }: {
  note: Note;
  /** rendered width in px — height follows the A4 ratio */
  width?: number;
  /** draw the page frame chrome (framed/booklet templates) */
  chrome?: boolean;
}) {
  const { settings } = useApp();

  const base = useMemo(() => {
    const { doc, kind } = firstPageOf(note.content as Record<string, unknown> | undefined);
    const saved = firstPageOfHtml(note.html);
    const simple = saved ? null : simpleDocHtml(doc);
    const preview = saved || simple || '';
    const needsStatic = !preview && simple === null;
    return { html: preview, staticDoc: needsStatic ? doc : null, kind };
  }, [note.content, note.html]);

  const [html, setHtml] = useState(base.html);

  useEffect(() => {
    let alive = true;
    setHtml(base.html);

    const run = async () => {
      let next = base.html;

      /* Old notes (or notes created through the API) may have JSON content
         but no saved HTML. Load the exact editor-schema serializer only in
         that rare case. */
      if (!next && base.staticDoc) {
        try {
          const { docJsonToHtml } = await import('@/utils/staticSchema');
          if (!alive) return;
          next = docJsonToHtml(base.staticDoc);
          if (alive) setHtml(next);
        } catch {
          return;
        }
      }

      /* Formulas are source markers in the saved HTML. Load KaTeX only when
         this note actually has one; the thumbnail updates in place. */
      if (!next || !hasFormulaSource(next)) return;
      try {
        const { renderEquationsInHtml, renderFormulasInHtml } = await import('@/utils/formulaHtml');
        if (!alive) return;
        const rendered = renderFormulasInHtml(renderEquationsInHtml(next));
        if (alive) setHtml(rendered);
      } catch {
        /* keep the readable source text */
      }
    };

    void run();
    return () => {
      alive = false;
    };
  }, [base]);

  const empty = !html;

  const svg = useMemo(() => {
    if (!chrome || empty) return '';
    const border = { ...DEFAULT_BORDER_SETTINGS, ...(settings?.border ?? {}) } as typeof DEFAULT_BORDER_SETTINGS;
    if (base.kind === 'booklet') return bookletSvgString(border, 1);
    if (base.kind === 'framed') return pageBorderSvgString(border, undefined, undefined, 1, 1);
    return '';
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base.kind, settings?.border, chrome, empty]);

  const scale = width / A4_W;

  return (
    <div
      className="pn-note-thumb shrink-0"
      style={{ width, height: Math.round(width * (A4_H / A4_W)) }}
      aria-hidden="true"
    >
      {svg ? <div className="pn-note-thumb-chrome" dangerouslySetInnerHTML={{ __html: svg }} /> : null}
      {html ? (
        <div
          className="ProseMirror pn-note-thumb-content"
          style={{ width: A4_W, height: A4_H, transform: `scale(${scale})` }}
          dangerouslySetInnerHTML={{ __html: safeNoteHtml(html) }}
        />
      ) : (
        <span className="absolute inset-0 z-[2] flex items-center justify-center text-lg text-ink-300 dark:text-ink-600">▬</span>
      )}
    </div>
  );
}
