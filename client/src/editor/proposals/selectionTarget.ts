import type { Editor } from '@tiptap/core';
import { TextSelection } from '@tiptap/pm/state';
import type { ProposalTarget } from '@/types';

/* ═══════════════════════════════════════════════════════════════════════
   Turn the CURRENT editor selection into a server ProposalTarget
   ({ path, quote, occurrence }).

   In the stored §4 document, pages are flattened into doc.content with
   `pageBreak` nodes between them. Therefore a block at local index `i` on
   page `k` sits at global index `offset(page k) + i`.
   ═══════════════════════════════════════════════════════════════════════ */

export interface CapturedSelection {
  pageId: string;
  target: ProposalTarget;
  /** selected text ('' when the caret is an insertion point inside a block) */
  text: string;
  mode: 'replace' | 'insert';
  blockType: 'paragraph' | 'heading';
}

export type CaptureResult =
  | { ok: true; selection: CapturedSelection }
  | { ok: false; error: string };

const TEXT_BLOCKS = new Set(['paragraph', 'heading']);

export interface PageLike {
  id: string;
  content: Record<string, unknown> | null;
}

function computePageBlockOffset(pages: PageLike[] | undefined, pageId: string): number {
  if (!pages || pages.length === 0) return 0;
  let offset = 0;
  for (let i = 0; i < pages.length; i++) {
    const p = pages[i];
    if (i > 0) offset += 1; // pageBreak separator
    if (p.id === pageId) return offset;
    const arr = Array.isArray(p.content?.content)
      ? (p.content!.content as Array<{ type?: string }>)
      : [];
    offset += arr.filter((n) => n?.type !== 'pageBreak').length;
  }
  return 0;
}

function countOccurrencesBefore(haystack: string, needle: string, endPos: number): number {
  if (!needle) return 0;
  let count = 0;
  let idx = 0;
  while (idx < endPos) {
    const found = haystack.indexOf(needle, idx);
    if (found === -1 || found >= endPos) break;
    count += 1;
    idx = found + 1;
  }
  return count;
}

export function captureProposalSelection(
  editor: Editor | null,
  pageId: string,
  pages?: PageLike[]
): CaptureResult {
  if (!editor || editor.isDestroyed) {
    return { ok: false, error: 'برای ثبت پیشنهاد، ابتدا یک بخش از جزوه را انتخاب کنید.' };
  }
  if (!pageId) {
    return { ok: false, error: 'صفحهٔ هدف مشخص نیست.' };
  }

  const selection = editor.state.selection;
  if (!(selection instanceof TextSelection)) {
    return { ok: false, error: 'برای پیشنهاد، متن یک پاراگراف یا عنوان را انتخاب کنید.' };
  }
  if (!selection.$from.sameParent(selection.$to)) {
    return { ok: false, error: 'انتخاب باید داخل یک پاراگراف یا عنوان باشد؛ چند بخش را جدا پیشنهاد کنید.' };
  }

  const { $from, $to } = selection;
  const block = $from.parent;
  const blockType = block.type.name;
  if (!TEXT_BLOCKS.has(blockType)) {
    return { ok: false, error: 'پیشنهاد متنی فقط روی پاراگراف یا عنوان ممکن است.' };
  }
  if (block.content.content.some((node) => !node.isText)) {
    return {
      ok: false,
      error: 'این بخش عنصر غیرمتنی دارد؛ پیشنهاد متنی فقط برای متن ساده ممکن است.',
    };
  }

  const from = $from.parentOffset;
  const to = $to.parentOffset;
  const fullText = block.textContent;
  const localPath: number[] = [];
  for (let depth = 0; depth < $from.depth; depth++) localPath.push($from.index(depth));
  if (localPath.length === 0) {
    return { ok: false, error: 'مسیر بلوک قابل تشخیص نیست.' };
  }

  const pageOffset = computePageBlockOffset(pages, pageId);
  const path = [pageOffset + localPath[0], ...localPath.slice(1)];

  if (selection.empty) {
    const trimmed = fullText.trim();
    if (!trimmed) {
      return { ok: false, error: 'برای ثبت پیشنهاد در پاراگراف خالی، ابتدا کمی متن بنویسید یا بخش دیگری را انتخاب کنید.' };
    }
    return {
      ok: true,
      selection: {
        pageId,
        target: { path, quote: trimmed, occurrence: 0 },
        text: '',
        mode: 'insert',
        blockType: blockType as 'paragraph' | 'heading',
      },
    };
  }

  const quote = fullText.slice(from, to);
  const selected = block.textBetween(from, to);
  if (!quote || selected !== quote) {
    return {
      ok: false,
      error: 'محدودهٔ انتخاب با متن این بخش هم‌خوان نیست؛ دوباره انتخاب کنید.',
    };
  }

  const occurrence = countOccurrencesBefore(fullText, quote, from);

  return {
    ok: true,
    selection: {
      pageId,
      target: { path, quote, ...(occurrence > 0 ? { occurrence } : {}) },
      text: quote,
      mode: 'replace',
      blockType: blockType as 'paragraph' | 'heading',
    },
  };
}
