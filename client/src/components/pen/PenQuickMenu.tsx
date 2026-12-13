import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { UndoLeftIcon } from '@/components/icons';
import { readPenRailPreferences } from './PenRail';
import { PenToolArt } from './PenToolArt';
import { penStore, usePen, type PenTool } from './penStore';

const TOOLS: { id: PenTool; name: string }[] = [
  { id: 'pen', name: 'خودنویس' }, { id: 'highlighter', name: 'هایلایتر' }, { id: 'eraser', name: 'پاک‌کن' },
];

export function PenQuickMenu({ x, y, onClose, onUndo, canUndo }: {
  x: number; y: number; onClose: () => void; onUndo: () => void; canUndo: boolean;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const [widthOpen, setWidthOpen] = useState(false);
  const pen = usePen();
  const colors = readPenRailPreferences().colors;

  useLayoutEffect(() => {
    const element = panel.current;
    if (!element) return;
    function reposition() {
      if (!element) return;
      const bounds = element.getBoundingClientRect();
      const left = Math.max(8, Math.min(x, document.documentElement.clientWidth - bounds.width - 8));
      const top = Math.max(8, Math.min(y, document.documentElement.clientHeight - bounds.height - 8));
      element.style.left = `${left}px`;
      element.style.top = `${top}px`;
    }
    reposition();
    window.addEventListener('resize', reposition);
    return () => window.removeEventListener('resize', reposition);
  }, [x, y, widthOpen]);

  useLayoutEffect(() => {
    panel.current?.focus({ preventScroll: true });
    function keydown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        closeRef.current();
      } else if (event.key === 'Tab') {
        const controls = panel.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)');
        if (!controls?.length) return;
        const first = controls[0]!, last = controls[controls.length - 1]!;
        if (event.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }
    window.addEventListener('keydown', keydown, true);
    return () => window.removeEventListener('keydown', keydown, true);
  }, []);

  function selectTool(tool: PenTool) {
    penStore.set({ tool });
    onClose();
  }

  return createPortal(<>
    <div className="pn-pen-quick-dismiss" aria-hidden="true" onPointerDown={event => {
      event.preventDefault();
      event.stopPropagation();
      onClose();
    }} />
    <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label="منوی سریع قلم" className="pn-pen-quick-menu" dir="rtl">
      <div className="pn-pen-quick-row">
        {TOOLS.map(({ id, name }) => <button key={id} type="button" aria-pressed={pen.tool === id} onClick={() => selectTool(id)}><PenToolArt tool={id} />{name}</button>)}
      </div>
      <div className="pn-pen-quick-row">
        {colors.map((color, i) => <button key={i} type="button" aria-label={`رنگ ${i + 1}، ${color}`} aria-pressed={pen.color.toUpperCase() === color} onClick={() => { penStore.set({ color }); onClose(); }}>
          <span className="pn-pen-rail-swatch" style={{ backgroundColor: color }} />
        </button>)}
      </div>
      <div className="pn-pen-quick-row">
        <button type="button" disabled={!canUndo} onClick={() => { onUndo(); onClose(); }}><UndoLeftIcon />واگرد</button>
        <button type="button" aria-expanded={widthOpen} onClick={() => setWidthOpen(value => !value)}>{pen.tool === 'eraser' ? 'اندازه' : 'ضخامت'}</button>
        <button type="button" onClick={() => selectTool(penStore.previousTool())}>ابزار قبلی</button>
      </div>
      {widthOpen && <label className="pn-pen-quick-width">{pen.width.toFixed(1)}
        <input aria-label={pen.tool === 'eraser' ? 'اندازهٔ پاک‌کن' : 'ضخامت قلم'} type="range" min={1} max={24} step={0.5} value={pen.width} onChange={event => penStore.set({ width: Number(event.target.value) })} />
      </label>}
      <button type="button" className="pn-pen-quick-close" onClick={onClose}>بستن</button>
    </div>
  </>, document.body);
}
