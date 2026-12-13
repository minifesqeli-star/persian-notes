import type { ProposalOperation } from '@/types';

/* ═══════════════════════════════════════════════════════════════════════
   Anchor helpers for «پیشنهاد ویرایش».

   The document model has no block ids, so a proposal is anchored by the
   PATH of the target node plus the EXACT quoted text inside it. This file
   only offers blocks whose content is inline text (the same restriction the
   server enforces) so the user can never build an unusable proposal.
   ═══════════════════════════════════════════════════════════════════════ */

export interface DocBlock {
  path: number[];
  type: string;
  text: string;
}

const MAX_DEPTH = 12;
const MAX_BLOCKS = 400;
const MAX_TEXT = 3000;

type AnyNode = Record<string, unknown>;

const isObj = (v: unknown): v is AnyNode => !!v && typeof v === 'object' && !Array.isArray(v);

function inlineText(node: AnyNode): string | null {
  const content = node.content;
  if (!Array.isArray(content)) return '';
  let out = '';
  for (const child of content) {
    if (isObj(child) && typeof child.text === 'string') {
      out += child.text;
      continue;
    }
    if (isObj(child) && child.type === 'hardBreak') {
      out += '\n';
      continue;
    }
    if (isObj(child) && Array.isArray(child.content)) return null; /* container */
    if (isObj(child)) continue; /* icon / inline atom */
    return null;
  }
  return out;
}

/** every text block that can carry a text/mark operation, in document order */
export function textBlocks(doc: unknown): DocBlock[] {
  const out: DocBlock[] = [];
  const walk = (node: unknown, path: number[], depth: number) => {
    if (!isObj(node) || depth > MAX_DEPTH || out.length >= MAX_BLOCKS) return;
    const content = node.content;
    if (!Array.isArray(content)) return;
    for (let i = 0; i < content.length; i++) {
      const child = content[i];
      if (!isObj(child)) continue;
      const nextPath = [...path, i];
      const text = inlineText(child);
      if (text !== null) {
        const trimmed = text.trim();
        if (trimmed) {
          out.push({ path: nextPath, type: String(child.type ?? ''), text: trimmed.slice(0, MAX_TEXT) });
        }
      } else {
        walk(child, nextPath, depth + 1);
      }
      if (out.length >= MAX_BLOCKS) return;
    }
  };
  walk(doc, [], 0);
  return out;
}

export type ProposalMode =
  | 'replace'
  | 'insert-after'
  | 'insert-before'
  | 'delete'
  | 'bold'
  | 'align-right'
  | 'align-center'
  | 'align-justify';

export const PROPOSAL_MODE_LABELS: Record<ProposalMode, string> = {
  replace: 'جایگزینی عبارت انتخاب‌شده',
  'insert-after': 'افزودن متن بعد از عبارت',
  'insert-before': 'افزودن متن قبل از عبارت',
  delete: 'حذف عبارت',
  bold: 'پررنگ کردن عبارت',
  'align-right': 'تراز راست برای این بلوک',
  'align-center': 'تراز وسط برای این بلوک',
  'align-justify': 'تراز دوطرفه برای این بلوک',
};

export const needsAnchorText = (mode: ProposalMode): boolean => mode !== 'align-right' && mode !== 'align-center' && mode !== 'align-justify';
export const needsReplacement = (mode: ProposalMode): boolean => mode === 'replace' || mode === 'insert-after' || mode === 'insert-before';

/** build the typed operation; returns an error string for invalid input */
export function buildOperation(
  mode: ProposalMode,
  path: number[],
  quote: string,
  replacement: string
): { operation: ProposalOperation } | { error: string } {
  if (mode.startsWith('align-')) {
    const align = mode === 'align-center' ? 'center' : mode === 'align-justify' ? 'justify' : 'right';
    return { operation: { kind: 'node.setAttrs', path, attrs: { textAlign: align } } };
  }
  const target = { path, quote };
  if (!quote.trim()) return { error: 'عبارت هدف را مشخص کنید.' };
  switch (mode) {
    case 'replace':
      if (replacement === quote) return { error: 'متن جایگزین با عبارت فعلی یکسان است.' };
      return { operation: { kind: 'text.replace', target, text: replacement } };
    case 'insert-after':
      if (!replacement.trim()) return { error: 'متنی برای افزودن بنویسید.' };
      return { operation: { kind: 'text.insert', target, side: 'after', text: replacement } };
    case 'insert-before':
      if (!replacement.trim()) return { error: 'متنی برای افزودن بنویسید.' };
      return { operation: { kind: 'text.insert', target, side: 'before', text: replacement } };
    case 'delete':
      return { operation: { kind: 'text.delete', target } };
    case 'bold':
      return { operation: { kind: 'mark.add', target, mark: { type: 'bold' } } };
    default:
      return { error: 'نوع تغییر پشتیبانی نمی‌شود.' };
  }
}
