import { Dropdown } from '@/components/Dropdown';
/* ════════════════════════════════════════════════════════════════════════
   ELEMENT DESIGN CARD — "استایل همین بلوک".

   It lives at the top of the right panel and edits the top-level block that
   holds the caret. Each row shows the value the resolver actually returns
   and where it comes from (inherited / manual / locked). A value is stored
   only after the user changes it; the reset button deletes that one key and
   the block falls back to the inherited value.
   ════════════════════════════════════════════════════════════════════════ */

import { useEffect, useMemo, useState } from 'react';
import type { Editor } from '@tiptap/core';
import type { NoteDesign } from '@/types';
import { COMPONENT_BY_KIND, PROPERTY_BY_NAME, isPropertySupported } from '@/theme/designCatalog';
import { resolveDesignProperty } from '@/utils/designResolver';
import {
  clearElementOverride,
  clearElementProperty,
  overrideFor,
  setElementProperty,
} from '@/utils/elementOverrides';
import { ELEMENT_ID_ATTR } from '@/editor/extensions/ElementId';
import { elementContrastWarning } from '@/utils/designContrast';

interface Props {
  editor?: Editor | null;
  noteDesign: NoteDesign | null;
  onChange: (design: NoteDesign) => void;
  readOnly?: boolean;
}

interface SelectionInfo {
  elementId: string | null;
  kind: string;
  nodeType: string;
}

/** node type → catalog kind (only the kinds the editor really renders) */
const KIND_BY_NODE: Record<string, string> = {
  paragraph: 'paragraph',
  bulletList: 'paragraph',
  orderedList: 'paragraph',
  taskList: 'paragraph',
  blockquote: 'quote',
  codeBlock: 'quote',
  table: 'table',
  image: 'image',
  horizontalRule: 'divider',
  calloutBlock: 'callout',
  keyTermBlock: 'definition',
  exampleBlock: 'example',
  questionBlock: 'exercise',
  highlightBox: 'important',
  referenceBlock: 'quote',
  formulaBlock: 'formula',
  treeDiagram: 'tree',
};

const HEADING_KIND: Record<number, string> = { 1: 'h1', 2: 'h2', 3: 'h3', 4: 'h4' };

const CONTROLS = [
  'backgroundColor',
  'textColor',
  'borderColor',
  'borderWidth',
  'borderStyle',
  'radius',
  'padding',
  'fontSize',
  'fontWeight',
  'alignment',
  'opacity',
] as const;

const LABELS: Record<string, string> = {
  backgroundColor: 'پس‌زمینه',
  textColor: 'رنگ متن',
  borderColor: 'رنگ حاشیه',
  borderWidth: 'ضخامت حاشیه',
  borderStyle: 'نوع حاشیه',
  radius: 'گردی گوشه',
  padding: 'فاصلهٔ داخلی',
  fontSize: 'اندازهٔ قلم',
  fontWeight: 'وزن قلم',
  alignment: 'تراز',
  opacity: 'شفافیت',
};

function selectionOf(editor: Editor | null | undefined): SelectionInfo | null {
  if (!editor || editor.isDestroyed) return null;
  const { selection } = editor.state;
  const $from = selection.$from;
  if ($from.depth < 1) return null;
  const node = $from.node(1);
  const id = node.attrs?.[ELEMENT_ID_ATTR];
  const elementId = typeof id === 'string' && id.startsWith('el-') ? id : null;
  const kind = node.type.name === 'heading'
    ? HEADING_KIND[Number(node.attrs?.level ?? 1)] ?? 'h1'
    : KIND_BY_NODE[node.type.name] ?? 'paragraph';
  return { elementId, kind, nodeType: node.type.name };
}

export function ElementDesignCard({ editor, noteDesign, onChange, readOnly }: Props) {
  const [info, setInfo] = useState<SelectionInfo | null>(() => selectionOf(editor));

  useEffect(() => {
    if (!editor || editor.isDestroyed) {
      setInfo(null);
      return;
    }
    const update = () => setInfo(selectionOf(editor));
    update();
    editor.on('selectionUpdate', update);
    editor.on('transaction', update);
    return () => {
      editor.off('selectionUpdate', update);
      editor.off('transaction', update);
    };
  }, [editor]);

  const component = info ? COMPONENT_BY_KIND[info.kind] : undefined;
  const stored = useMemo(
    () => (info?.elementId ? overrideFor(noteDesign, info.elementId) : undefined),
    [noteDesign, info?.elementId],
  );
  const contrast = useMemo(() => {
    if (!info?.elementId) return null;
    const scope = { kind: 'element' as const, component: info.kind, elementId: info.elementId };
    const text = resolveDesignProperty({ design: noteDesign, scope, property: 'textColor' }).value;
    /* the sheet is the assumed background when the element has no explicit
       one; the ratio is still measured from real resolved colours */
    const background = resolveDesignProperty({ design: noteDesign, scope, property: 'backgroundColor' }).value ?? '#ffffff';
    const fontSize = resolveDesignProperty({ design: noteDesign, scope, property: 'fontSize' }).value;
    const fontWeight = resolveDesignProperty({ design: noteDesign, scope, property: 'fontWeight' }).value;
    if (!text || !background) return null;
    return elementContrastWarning({ textColor: text, backgroundColor: background, fontSize, fontWeight });
  }, [noteDesign, info?.elementId, info?.kind]);

  if (!component) return null;

  const id = info?.elementId ?? null;

  const change = (property: string, value: unknown) => {
    if (!id) return;
    const next = setElementProperty(noteDesign, id, info!.kind, property, value, 'manual');
    if (next.ok) onChange(next.design);
  };

  const reset = (property: string) => {
    if (!id) return;
    onChange(clearElementProperty(noteDesign, id, property));
  };

  const resetAll = () => {
    if (!id) return;
    onChange(clearElementOverride(noteDesign, id));
  };

  return (
    <div className="rounded-xl border border-ink-200/70 bg-surface-2/60 p-2.5 dark:border-ink-700 dark:bg-surface-2/40" aria-label="استایل عنصر انتخاب‌شده">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="text-[0.6875rem] font-bold text-ink-700 dark:text-ink-200">
          استایل همین بلوک — {component.label}
        </span>
        {stored && !readOnly && (
          <button
            type="button"
            onClick={resetAll}
            className="rounded-md px-1.5 py-0.5 text-[0.65rem] font-medium text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
          >
            حذف همهٔ استایل‌ها
          </button>
        )}
      </div>

      {!id ? (
        <p className="text-[0.65rem] leading-5 text-ink-500 dark:text-ink-400">
          این بلوک هنوز شناسهٔ پایدار ندارد. یک‌بار روی آن کلیک کنید تا شناسه بگیرد.
        </p>
      ) : (
        <div className="space-y-1">
          {CONTROLS.filter((name) => isPropertySupported(info!.kind, name)).map((name) => {
            const spec = PROPERTY_BY_NAME[name];
            const resolution = resolveDesignProperty({ design: noteDesign, scope: { kind: 'element', component: info!.kind, elementId: id }, property: name });
            const own = stored?.styles ? (stored.styles as Record<string, unknown>)[name] : undefined;
            const disabled = readOnly || resolution.locked;
            const badge = resolution.locked ? 'قفل' : own !== undefined ? 'دستی' : 'ارثی';
            const value = resolution.value;
            return (
              <div key={name} className="flex items-center gap-1.5">
                <span className="w-20 shrink-0 text-[0.65rem] text-ink-600 dark:text-ink-300">{LABELS[name] ?? spec.name}</span>
                {spec.type === 'color' ? (
                  <input
                    type="color"
                    aria-label={LABELS[name] ?? spec.name}
                    disabled={disabled}
                    value={typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value) ? value : typeof own === 'string' && /^#[0-9a-fA-F]{6}$/.test(own) ? own : '#1f2937'}
                    onChange={(e) => change(name, e.target.value)}
                    className="h-6 w-8 shrink-0 cursor-pointer rounded border border-ink-200 bg-transparent disabled:cursor-not-allowed disabled:opacity-50 dark:border-ink-700"
                  />
                ) : spec.type === 'enum' ? (
                  <Dropdown
                    aria-label={LABELS[name] ?? spec.name}
                    disabled={disabled}
                    value={String(value ?? '')}
                    onChange={(e) => change(name, e.target.value)}
                    className="h-6 flex-1 rounded border border-ink-200 bg-surface-1 px-1 text-[0.65rem] text-ink-700 disabled:opacity-50 dark:border-ink-700 dark:bg-surface-2 dark:text-ink-200"
                  >
                    {(spec.values ?? []).map((v) => (
                      <option key={v} value={v}>{v}</option>
                    ))}
                  </Dropdown>
                ) : (
                  <input
                    type="number"
                    aria-label={LABELS[name] ?? spec.name}
                    disabled={disabled}
                    min={spec.min}
                    max={spec.max}
                    step={spec.name === 'opacity' ? 0.05 : 1}
                    value={typeof value === 'number' ? value : ''}
                    onChange={(e) => change(name, Number(e.target.value))}
                    className="h-6 w-14 flex-1 rounded border border-ink-200 bg-surface-1 px-1 text-[0.65rem] text-ink-700 disabled:opacity-50 dark:border-ink-700 dark:bg-surface-2 dark:text-ink-200"
                  />
                )}
                <span
                  className={`shrink-0 rounded px-1 text-[0.6rem] font-semibold ${
                    badge === 'دستی'
                      ? 'bg-accent-600/10 text-accent-800 dark:text-accent-200'
                      : badge === 'قفل'
                        ? 'bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400'
                        : 'bg-surface-1 text-ink-400 dark:bg-surface-3 dark:text-ink-500'
                  }`}
                >
                  {badge}
                </span>
                <button
                  type="button"
                  onClick={() => reset(name)}
                  disabled={disabled || own === undefined}
                  title="بازگشت به مقدار ارثی"
                  className="shrink-0 rounded px-1 text-[0.65rem] text-ink-400 transition-colors enabled:hover:text-ink-800 disabled:opacity-30 dark:enabled:hover:text-ink-100"
                >
                  ↺
                </button>
              </div>
            );
          })}
          {contrast && (
            <p className="rounded-md bg-amber-50 px-1.5 py-1 text-[0.6rem] leading-4 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
              {contrast.message}
            </p>
          )}
          {resolutionHint(info!.kind) && (
            <p className="pt-1 text-[0.6rem] leading-4 text-ink-400 dark:text-ink-500">
              فقط propertyهای پشتیبانی‌شدهٔ این نوع در کاتالوگ نمایش داده می‌شوند.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function resolutionHint(kind: string): boolean {
  return Boolean(COMPONENT_BY_KIND[kind]);
}
