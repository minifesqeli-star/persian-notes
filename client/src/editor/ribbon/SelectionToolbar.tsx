import { useEffect, useState } from 'react';
import type { Editor } from '@tiptap/core';
import { HighlighterIcon, LinkIcon, PenIcon, StarsIcon, TextBoldIcon, TextItalicIcon, TextUnderlineIcon } from '@/components/icons';
import {
  RibbonButton, RibbonSelect, FontSizeCombo, RibbonColorButton,
} from './RibbonUI';
import { DEFAULT_HIGHLIGHT_COLOR, isDefaultHighlightColor } from '@/utils/highlight';

/* ══════════════════════════════════════════════════════════════════════════
   SelectionToolbar — the CONTENT of the horizontal quick-format card that
   the ContextMenu renders directly above the vertical menu (one floating
   unit, like the mockup). Only the CONTENT lives here; positioning and
   dismissal belong to ContextMenu so the two cards open/close together.

   Uses the same primitives as the Ribbon tool rows (RibbonSelect /
   FontSizeCombo / RibbonButton / RibbonColorButton) — no new visuals.
   بازنویسی با هوش مصنوعی lives ONLY here; quick formatting lives ONLY here,
   so the vertical menu stays a calm action list.
   ══════════════════════════════════════════════════════════════════════════ */

import { DOC_FONTS } from '@/theme/fonts';

/* the font catalogue lives in ONE module (theme/fonts.ts) so the editor
   ribbon, the selection toolbar and the settings picker can never drift */
const FONTS = DOC_FONTS;

export interface SelectionToolbarProps {
  editor: Editor;
  /** run an AI action on the current selection (بازنویسی با هوش مصنوعی) */
  onRunAI: (action: { id: string; label: string }) => void;
  /** register the selection as a review proposal (roles without direct edit) */
  onPropose?: () => void;
  /** the caller may read but not format this note — offer the proposal
   *  action only, never formatting that the server would reject */
  readOnly?: boolean;
}

export function SelectionToolbar({ editor, onRunAI, onPropose, readOnly = false }: SelectionToolbarProps) {
  const ch = () => editor.chain().focus();

  /* live active states — every transaction (bold toggled from THIS bar,
     caret moved by the menu's keyboard nav…) re-renders the row */
  const [, bump] = useState(0);
  useEffect(() => {
    const h = () => bump((n) => n + 1);
    editor.on('transaction', h);
    return () => { editor.off('transaction', h); };
  }, [editor]);

  const fontSize = (() => {
    const raw = editor.getAttributes('textStyle').fontSize as string | undefined;
    const n = raw ? parseInt(raw, 10) : NaN;
    return Number.isFinite(n) ? n : 16;
  })();
  const sizeOptions = Array.from(new Set([fontSize, 12, 14, 16, 18, 20, 24]))
    .sort((a, b) => a - b)
    .map((s) => ({ value: String(s), label: String(s) }));

  const setLink = () => {
    const prev = (editor.getAttributes('link').href as string) || '';
    const url = window.prompt('آدرس لینک (خالی = حذف):', prev);
    if (url === null) return;
    if (url === '') { editor.chain().focus().extendMarkRange('link').unsetLink().run(); return; }
    editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
  };

  /* #171717 is the default marker: persisted as-is, but themed by CSS
     (see utils/highlight.ts) — explicit swatches keep their own hex. */
  const highlightValue = editor.isActive('highlight')
    ? ((editor.getAttributes('highlight').color as string) || DEFAULT_HIGHLIGHT_COLOR)
    : DEFAULT_HIGHLIGHT_COLOR;

  return (
    <>
      {readOnly ? (
        onPropose ? (
          <RibbonButton
            title="ثبت پیشنهاد اصلاح"
            icon={<PenIcon className="h-4 w-4" />}
            onClick={onPropose}
          />
        ) : null
      ) : (
        <>
      <RibbonSelect
        title="فونت"
        width={104}
        value={editor.getAttributes('textStyle').fontFamily || 'Sahel'}
        onChange={(v) => ch().setFontFamily(v).run()}
        options={FONTS.map((f) => ({ value: f.value, label: f.label, style: { fontFamily: f.value } }))}
      />
      <FontSizeCombo
        title="اندازه فونت"
        value={fontSize}
        onChange={(v) => ch().setFontSize(`${v}px`).run()}
        options={sizeOptions}
        width={56}
      />
      <RibbonButton title="بولد (Ctrl+B)" active={editor.isActive('bold')} icon={<TextBoldIcon className="h-4 w-4 font-black" />} onClick={() => ch().toggleBold().run()} />
      <RibbonButton title="ایتالیک (Ctrl+I)" active={editor.isActive('italic')} icon={<TextItalicIcon className="h-4 w-4" />} onClick={() => ch().toggleItalic().run()} />
      <RibbonButton title="زیرخط (Ctrl+U)" active={editor.isActive('underline')} icon={<TextUnderlineIcon className="h-4 w-4" />} onClick={() => ch().toggleUnderline().run()} />
      <RibbonColorButton
        title="رنگ متن"
        icon={<span className="text-[0.6875rem] font-black">A</span>}
        value={(editor.getAttributes('textStyle').color as string) || '#171717'}
        onChange={(v) => (v ? ch().setColor(v).run() : ch().unsetColor().run())}
      />
      <RibbonColorButton
        title="هایلایت"
        icon={<HighlighterIcon className="h-4 w-4" />}
        value={highlightValue}
        previewColor={isDefaultHighlightColor(highlightValue) ? 'var(--pn-mark-bg)' : highlightValue}
        onChange={(v) => (v ? ch().toggleHighlight({ color: v }).run() : ch().unsetHighlight().run())}
      />
      <RibbonButton title="لینک (Ctrl+K)" active={editor.isActive('link')} icon={<LinkIcon className="h-4 w-4" />} onClick={setLink} />
      {onPropose && (
        <RibbonButton
          title="ثبت پیشنهاد اصلاح"
          icon={<PenIcon className="h-4 w-4" />}
          onClick={onPropose}
        />
      )}
      <RibbonButton
        title="بازنویسی با هوش مصنوعی"
        icon={<StarsIcon className="h-4 w-4" />}
        onClick={() => onRunAI({ id: 'proofread', label: 'اصلاح نگارشی' })}
      />
        </>
      )}
    </>
  );
}
