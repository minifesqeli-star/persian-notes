import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Editor } from '@tiptap/core';
import { AllSelection, TextSelection } from '@tiptap/pm/state';
import {
  AddIcon, AltArrowDownIcon, CloseIcon, DocumentTextIcon, HighlighterIcon, LinkIcon,
  MaximizeIcon, MenuDotsIcon, MinusIcon, PanelsTopLeftIcon, TextBoldIcon,
  TextUnderlineIcon, UndoLeftIcon, UndoRightIcon, UnlinkIcon,
} from '@/components/icons';
import { SaveStatusBadge } from '@/components/editor/SaveStatusBadge';
import { faDigits } from '@/utils/fa';
import { DEFAULT_HIGHLIGHT_COLOR } from '@/utils/highlight';
import { FileMenu, usePanelOpenToken } from './RibbonUI';
import type { RibbonProps } from './ribbonCommands';
import type { ContextualTab } from './contextual/types';

type Props = Pick<RibbonProps, 'phonePen' | 'saveState' | 'zoom' | 'zoomIsManual' |
  'onZoomChange' | 'onZoomFit' | 'onToggleFocus'> & {
  editor: Editor;
  fileItems: ReactNode;
  minZoom: number;
  writable: boolean;
  floating: boolean;
  objectTab?: ContextualTab;
  openTab?: string;
  toggleTab: (tab: string) => void;
  closeTray: () => void;
};

type Popup = 'file' | 'zoom' | 'link';
const percent = (z: number) => faDigits(Math.round(z * 100)) + '٪';

function LinkForm({ editor, close }: { editor: Editor; close: () => void }) {
  const previous = editor.getAttributes('link').href || '';
  const [value, setValue] = useState<string>(previous);
  const [error, setError] = useState(false);
  return (
    <form className="pn-link-form" onSubmit={event => {
      event.preventDefault();
      const url = value.trim();
      if (!url) return;
      const href = /^([a-z][a-z0-9+.-]*:|[#/?])/i.test(url) ? url : 'https://' + url;
      if (!editor.chain().extendMarkRange('link').setLink({ href }).run()) {
        setError(true);
        return;
      }
      close();
      editor.commands.focus();
    }}>
      <label htmlFor="pn-link-url">نشانی پیوند</label>
      <input id="pn-link-url" autoFocus dir="ltr" inputMode="url" autoCapitalize="none"
        spellCheck={false} autoComplete="off" placeholder="https://example.com" value={value}
        onChange={event => { setError(false); setValue(event.target.value); }} />
      {error && <span role="alert">نشانی پیوند معتبر نیست.</span>}
      <div>
        <button type="submit" className="pn-action" disabled={!value.trim()}>ثبت پیوند</button>
        {previous && <button type="button" onClick={() => {
          editor.chain().focus().extendMarkRange('link').unsetLink().run();
          close();
        }}><UnlinkIcon />حذف پیوند</button>}
        <button type="button" onClick={close}>انصراف</button>
      </div>
    </form>
  );
}

export function PhoneWritingHeader({
  editor, fileItems, minZoom, zoom, zoomIsManual, onZoomChange, onZoomFit, onToggleFocus,
  phonePen, writable, floating, objectTab, saveState, openTab, toggleTab, closeTray,
}: Props) {
  const { selection } = editor.state;
  const hasText = !phonePen && writable && !floating && !selection.empty &&
    (selection instanceof TextSelection || selection instanceof AllSelection);
  const [popup, setPopup] = useState<Popup | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = () => setPopup(null);
  const toggle = (id: Popup) => {
    closeTray();
    setPopup(current => current === id ? null : id);
  };

  // FileMenu manages its own outside click and panel token.
  const inline = popup === 'zoom' || popup === 'link';
  usePanelOpenToken(inline);
  useEffect(() => { setPopup(null); }, [editor, hasText, phonePen]);
  useEffect(() => {
    if (!inline) return;
    const dismiss = (event: Event) => {
      const target = event.target as Node;
      if (!panel.current?.contains(target) && !trigger.current?.contains(target)) setPopup(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setPopup(null);
      trigger.current?.focus({ preventScroll: true });
    };
    document.addEventListener('mousedown', dismiss);
    document.addEventListener('focusin', dismiss);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', dismiss);
      document.removeEventListener('focusin', dismiss);
      document.removeEventListener('keydown', onKey);
    };
  }, [inline]);

  const changeZoom = (value: number) => onZoomChange(Math.max(minZoom, Math.min(1.5, Math.round(value * 100) / 100)));
  const preset = (value?: number) => {
    if (value === undefined) onZoomFit?.();
    else changeZoom(value);
    close();
    trigger.current?.focus({ preventScroll: true });
  };
  const focusZoomControls = () => {
    requestAnimationFrame(() => panel.current?.querySelector<HTMLButtonElement>('button:enabled')?.focus());
  };
  const zoomButton = (
    <button type="button" ref={trigger} className="pn-zoom-trigger" aria-expanded={popup === 'zoom'}
      onKeyDown={event => {
        if (event.key !== 'ArrowDown') return;
        event.preventDefault();
        if (popup !== 'zoom') toggle('zoom');
        focusZoomControls();
      }}
      aria-label={`بزرگ‌نمایی صفحه، ${percent(zoom)}`} onClick={event => {
        toggle('zoom');
        if (event.detail === 0) focusZoomControls();
      }}>
      <bdi>{percent(zoom)}</bdi><AltArrowDownIcon aria-hidden="true" />
    </button>
  );

  return (
    <>
      <div className="pn-writing-quick" dir="rtl" role="toolbar"
        aria-label={hasText ? 'قالب‌بندی متن انتخاب‌شده' : 'ابزارهای سریع'}
        onMouseDown={event => {
          // A press on an editing command must not collapse the selection or dismiss the keyboard.
          if ((event.target as Element).closest('.pn-writing-quick button')) event.preventDefault();
        }}
        onKeyDown={event => {
          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
          const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled'));
          const index = items.indexOf(event.target as HTMLButtonElement);
          if (index < 0) return;
          event.preventDefault();
          const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1
            : (index + (event.key === 'ArrowLeft' ? 1 : -1) + items.length) % items.length;
          items[next].focus({ preventScroll: true });
        }}>
        {hasText ? <>
          <button type="button" data-clear-selection="" aria-label="لغو انتخاب متن" onClick={() => {
            closeTray();
            editor.chain().focus().setTextSelection(selection.to).run();
          }}><CloseIcon /></button>
          <div className="pn-format-group" role="group" aria-label="قالب‌بندی">
            <button type="button" aria-label="ضخیم" aria-pressed={editor.isActive('bold')}
              onClick={() => editor.chain().focus().toggleBold().run()}><TextBoldIcon /></button>
            <button type="button" aria-label="زیرخط" aria-pressed={editor.isActive('underline')}
              onClick={() => editor.chain().focus().toggleUnderline().run()}><TextUnderlineIcon /></button>
            <button type="button" aria-label="هایلایت" aria-pressed={editor.isActive('highlight')}
              onClick={() => editor.chain().focus().toggleHighlight({ color: DEFAULT_HIGHLIGHT_COLOR }).run()}><HighlighterIcon /></button>
            <button type="button" aria-label="پیوند" ref={trigger} aria-expanded={popup === 'link'}
              aria-pressed={editor.isActive('link')} onClick={() => toggle('link')}><LinkIcon /></button>
          </div>
          <button type="button" className="pn-quick-more" aria-label="بیشتر، ابزارهای متن"
            aria-expanded={openTab === 'home'} onClick={() => toggleTab('home')}>
            <MenuDotsIcon aria-hidden="true" />بیشتر
          </button>
        </> : <>
          <FileMenu icon={<DocumentTextIcon aria-hidden="true" />} items={fileItems} open={popup === 'file'}
            onToggle={() => toggle('file')} onClose={close} />
          {zoomButton}
          {phonePen ? <>
            <SaveStatusBadge state={saveState} />
            <button type="button" aria-label="حالت تمرکز" onClick={onToggleFocus}><MaximizeIcon /></button>
          </> : writable ? <>
            <div className="pn-history-pair" role="group" aria-label="تاریخچهٔ ویرایش">
              <button type="button" aria-label="واگرد" title="واگرد" aria-keyshortcuts="Control+z"
                disabled={!editor.can().undo()} onClick={() => editor.chain().focus().undo().run()}><UndoRightIcon /><span>واگرد</span></button>
              <button type="button" aria-label="انجام دوباره" title="انجام دوباره" aria-keyshortcuts="Control+Shift+z"
                disabled={!editor.can().redo()} onClick={() => editor.chain().focus().redo().run()}><UndoLeftIcon /><span>دوباره</span></button>
            </div>
            {objectTab ? (
              <button type="button" className="pn-current-object" aria-expanded={openTab === objectTab.id}
                onClick={() => toggleTab(objectTab.id)}>{objectTab.icon}<span>{objectTab.label}</span></button>
            ) : (
              <button type="button" className="pn-action pn-quick-add" aria-expanded={openTab === 'insert'}
                onClick={() => toggleTab('insert')}><AddIcon aria-hidden="true" />افزودن</button>
            )}
          </> : <span className="pn-reader">فقط خواندنی</span>}
        </>}
      </div>
      {inline && <div ref={panel} data-phone-picker="inline" role="group"
        aria-label={popup === 'link' ? 'ویرایش پیوند' : 'اندازه نمایش صفحه'}>
        {popup === 'link' ? <LinkForm editor={editor} close={close} /> : <>
          <div className="pn-zoom-step">
            <button type="button" aria-label="کوچک‌تر" disabled={zoom <= minZoom}
              onClick={() => changeZoom(zoom - .1)}><MinusIcon /></button>
            <output dir="rtl">بزرگ‌نمایی {percent(zoom)}</output>
            <button type="button" aria-label="بزرگ‌تر" disabled={zoom >= 1.5}
              onClick={() => changeZoom(zoom + .1)}><AddIcon /></button>
          </div>
          <div className="pn-zoom-presets">
            {[.5, .65, .8, 1].map(value => (
              <button key={value} type="button" aria-pressed={Boolean(zoomIsManual) && Math.abs(zoom - value) < .005}
                onClick={() => preset(value)}>{percent(value)}</button>
            ))}
          </div>
          {onZoomFit && <button className="pn-fit-width" type="button" aria-pressed={!zoomIsManual}
            onClick={() => preset()}><PanelsTopLeftIcon aria-hidden="true" />تناسب با عرض صفحه</button>}
        </>}
      </div>}
    </>
  );
}
