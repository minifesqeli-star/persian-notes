import { Dropdown } from '@/components/Dropdown';
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { ArrowDownIcon, ArrowUpIcon, BoltIcon, MenuDotsIcon, KeyboardIcon, MaximizeIcon, SettingsMinimalisticIcon, UndoLeftIcon, WaterdropIcon } from '@/components/icons';
import { ColorPalette } from '@/components/editor/ColorPalette';
import { penStore, usePen, type PenTool } from './penStore';
import { PenToolArt } from './PenToolArt';
import './PenRail.css';

const labels: Record<PenTool, string> = {
  ballpoint: 'خودکار', pen: 'خودنویس', pencil: 'مداد', highlighter: 'هایلایتر', marker: 'ماژیک', eraser: 'پاک‌کن', laser: 'نشانگر',
};
const tools = Object.keys(labels) as PenTool[];
const defaults = { version: 1, order: tools, hidden: ['laser'] as PenTool[], colors: ['#171717', '#0070F3', '#DC2626'] };
const preferenceKey = 'pn-pen-rail-v1';

export function readPenRailPreferences(): typeof defaults {
  try {
    const saved = JSON.parse(localStorage.getItem(preferenceKey) ?? 'null');
    if (saved?.version !== 1) return defaults;
    const validTool = (value: PenTool) => tools.includes(value);
    const order: PenTool[] = Array.isArray(saved.order) ? saved.order.filter(validTool) : [];
    const hidden: PenTool[] = Array.isArray(saved.hidden) ? saved.hidden.filter(validTool) : defaults.hidden;
    const colors = defaults.colors.map((color, i) => /^#[0-9a-f]{6}$/i.test(saved.colors?.[i]) ? String(saved.colors[i]).toUpperCase() : color);
    return { version: 1, order: [...new Set([...order, ...tools])], hidden: hidden.includes('pen') ? hidden.filter(id => id !== 'pen') : hidden, colors };
  } catch {
    return defaults;
  }
}

export function PenRail({ phone = false, immersive, onExit, onExitImmersive, onSettings, settingsOpen, onUndo, onRedo, onClear, canUndo, canRedo, canClear, onQuickMenu, documentControls, children }: {
  phone?: boolean;
  immersive: boolean;
  onExit: () => void;
  onExitImmersive: () => void;
  onSettings: () => void;
  settingsOpen: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onClear: () => void;
  canUndo: boolean;
  canRedo: boolean;
  canClear: boolean;
  onQuickMenu: (trigger: HTMLElement) => void;
  documentControls: ReactNode;
  children: ReactNode;
}) {
  const pen = usePen();
  const [preferences, setPreferences] = useState(readPenRailPreferences);
  const [panel, setPanel] = useState<'width' | 'more' | 'customize' | null>(null);
  const [colorOpen, setColorOpen] = useState(false);
  const colorAnchor = useRef<HTMLButtonElement>(null);
  const panelAnchor = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const visible = preferences.order.filter(id => id === pen.tool || !preferences.hidden.includes(id));

  const hold = useRef<{ timer: number; x: number; y: number; pointerId: number } | null>(null);
  const consumed = useRef<HTMLButtonElement | null>(null);
  function cancelHold() {
    if (hold.current) window.clearTimeout(hold.current.timer);
    hold.current = null;
  }
  useEffect(() => cancelHold, []);
  function holdHandlers(next: 'width' | 'customize') {
    return {
      onPointerDown(event: PointerEvent<HTMLButtonElement>) {
        if (!event.isPrimary || event.button !== 0) return;
        cancelHold();
        consumed.current = null;
        const button = event.currentTarget;
        hold.current = {
          x: event.clientX, y: event.clientY, pointerId: event.pointerId,
          timer: window.setTimeout(() => {
            consumed.current = button;
            panelAnchor.current = button;
            setPanel(next);
            hold.current = null;
          }, 500),
        };
      },
      onPointerMove(event: PointerEvent<HTMLButtonElement>) {
        const start = hold.current;
        if (start?.pointerId === event.pointerId && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 8) cancelHold();
      },
      onPointerUp: cancelHold,
      onPointerCancel: cancelHold,
      onPointerLeave: cancelHold,
      onLostPointerCapture: cancelHold,
    };
  }
  function consumeHold(button: HTMLButtonElement, detail: number) {
    if (detail === 0 || consumed.current !== button) return false;
    consumed.current = null;
    return true;
  }

  function updatePreferences(next: typeof defaults) {
    setPreferences(next);
    try { localStorage.setItem(preferenceKey, JSON.stringify(next)); } catch {}
  }

  function move<T,>(items: T[], index: number, step: number) {
    const reordered = [...items];
    [reordered[index], reordered[index + step]] = [reordered[index + step]!, reordered[index]!];
    return reordered;
  }

  useEffect(() => {
    if (!panel) return;
    panelRef.current?.focus({ preventScroll: true });
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.target instanceof HTMLOptionElement) return;
      event.stopImmediatePropagation();
      setPanel(null);
      panelAnchor.current?.focus();
    }
    window.addEventListener('keydown', closeOnEscape, true);
    return () => window.removeEventListener('keydown', closeOnEscape, true);
  }, [panel]);

  return (
    <aside className="pn-pen-rail" aria-label="ابزار قلم" dir="rtl">
      {immersive && <button type="button" title="خروج از حالت تمرکز (Esc)" aria-label="خروج از حالت تمرکز" onClick={onExitImmersive}><MaximizeIcon /></button>}
      <button type="button" title="بازگشت به تایپ" aria-label="بازگشت به تایپ" onClick={onExit}><KeyboardIcon /></button>
      <div className="pn-pen-rail-tools">
        {visible.map(id => (
          <button type="button" key={id} title={labels[id]} aria-label={labels[id]} aria-pressed={pen.tool === id} {...holdHandlers('width')} onClick={event => {
            if (consumeHold(event.currentTarget, event.detail)) return;
            if (pen.tool === id) { panelAnchor.current = event.currentTarget; setPanel('width'); }
            else penStore.set({ tool: id });
          }}><PenToolArt tool={id} /></button>
        ))}
        <hr />
        {preferences.colors.map((color, index) => (
          <button type="button" key={index} title={color} aria-label={`رنگ ${index + 1}، ${color}`} aria-pressed={pen.color.toUpperCase() === color} {...holdHandlers('customize')} onClick={event => {
            if (!consumeHold(event.currentTarget, event.detail)) penStore.set({ color });
          }}>
            <span className="pn-pen-rail-swatch" style={{ backgroundColor: color }} />
          </button>
        ))}
        <button type="button" ref={colorAnchor} title="رنگ سفارشی" aria-label="رنگ سفارشی" aria-expanded={colorOpen} onClick={() => setColorOpen(open => !open)}><WaterdropIcon /></button>
        <button type="button" title="ضخامت قلم" aria-label="ضخامت قلم" aria-expanded={panel === 'width'} onClick={event => { panelAnchor.current = event.currentTarget; setPanel('width'); }}><span className="pn-pen-rail-width" style={{ height: Math.min(12, pen.width) }} /></button>
        <hr />
        <button type="button" title="واگرد" aria-label="واگرد" onClick={onUndo} disabled={!canUndo}><UndoLeftIcon /></button>
        <button type="button" title="انجام دوباره" aria-label="انجام دوباره" onClick={onRedo} disabled={!canRedo}><UndoLeftIcon style={{ transform: "scaleX(-1)" }} /></button>
      </div>
      <button type="button" title="منوی سریع قلم" aria-label="منوی سریع قلم" aria-haspopup="dialog" onClick={event => onQuickMenu(event.currentTarget)}>{phone ? <BoltIcon /> : 'ϟ'}</button>
      <button type="button" title="ابزارهای بیشتر" aria-label="ابزارهای بیشتر" aria-expanded={panel === 'more'} onClick={event => { panelAnchor.current = event.currentTarget; setPanel('more'); }}>{phone ? <MenuDotsIcon /> : '⋯'}</button>
      <button type="button" title="تنظیمات قلم" aria-label="تنظیمات قلم" aria-pressed={settingsOpen} onClick={onSettings}><SettingsMinimalisticIcon /></button>
      <ColorPalette anchorRef={colorAnchor} open={colorOpen} onClose={() => setColorOpen(false)} value={pen.color} onPick={color => penStore.set({ color })} />
      {panel && <>
        <div className="pn-pen-rail-dismiss" aria-hidden="true" onPointerDown={event => { event.preventDefault(); setPanel(null); panelAnchor.current?.focus(); }} />
        <div className="pn-pen-rail-panel" role="dialog" aria-label={panel === 'width' ? 'ضخامت قلم' : 'ابزارهای قلم'} tabIndex={-1} ref={panelRef}>
          <button type="button" className="pn-pen-rail-close" onClick={() => { setPanel(null); panelAnchor.current?.focus(); }}>بستن</button>
          {panel === 'width' && <>
            <label>{pen.tool === 'eraser' ? 'اندازهٔ پاک‌کن' : 'ضخامت قلم'} ({pen.width}) <input type="range" min={1} max={24} step={0.5} value={pen.width} onChange={event => penStore.set({ width: Number(event.target.value) })} /></label>
            {pen.tool === 'eraser'
              ? <label>روش پاک‌کردن <Dropdown value={pen.eraserMode} onChange={event => penStore.set({ eraserMode: event.target.value === 'stroke' ? 'stroke' : 'precise' })}>
                  <option value="precise">پاک‌کن دقیق</option><option value="stroke">پاک‌کن کامل</option>
                </Dropdown></label>
              : <label>شفافیت جوهر <input type="range" min={0.1} max={1} step={0.02} value={pen.opacity} onChange={event => penStore.set({ opacity: Number(event.target.value) })} /></label>}
          </>}
          {panel === 'more' && <>
            <button type="button" onClick={() => { penStore.set({ tool: 'laser' }); setPanel(null); }}>نشانگر</button>
            <button type="button" onClick={() => setPanel('customize')}>شخصی‌سازی نوار ابزار</button>
            <button type="button" disabled={!canClear} onClick={() => { onClear(); setPanel(null); }}>پاک‌کردن جوهر این صفحه (قابل واگرد)</button>
            {children}
            {immersive && documentControls}
          </>}
          {panel === 'customize' && <>
            <strong>شخصی‌سازی نوار ابزار</strong>
            {preferences.order.map((id, index) => <div key={id} className="pn-pen-rail-option">
              <label><input type="checkbox" checked={!preferences.hidden.includes(id)} disabled={id === 'pen'} onChange={event => {
                if (!event.target.checked && pen.tool === id) penStore.set({ tool: 'pen' });
                updatePreferences({ ...preferences, hidden: event.target.checked ? preferences.hidden.filter(tool => tool !== id) : [...preferences.hidden, id] });
              }} /> {labels[id]}</label>
              <button type="button" aria-label={`انتقال ${labels[id]} به بالا`} disabled={index === 0} onClick={() => updatePreferences({ ...preferences, order: move(preferences.order, index, -1) })}>{phone ? <ArrowUpIcon size={18} /> : '↑'}</button>
              <button type="button" aria-label={`انتقال ${labels[id]} به پایین`} disabled={index === preferences.order.length - 1} onClick={() => updatePreferences({ ...preferences, order: move(preferences.order, index, 1) })}>{phone ? <ArrowDownIcon size={18} /> : '↓'}</button>
            </div>)}
            {preferences.colors.map((color, index) => <div key={index} className="pn-pen-rail-option">
              <label>رنگ {index + 1} <input type="color" value={color} onChange={event => updatePreferences({ ...preferences, colors: preferences.colors.map((current, position) => position === index ? event.target.value.toUpperCase() : current) })} /></label>
              <button type="button" aria-label={`انتقال رنگ ${index + 1} به بالا`} disabled={index === 0} onClick={() => updatePreferences({ ...preferences, colors: move(preferences.colors, index, -1) })}>{phone ? <ArrowUpIcon size={18} /> : '↑'}</button>
              <button type="button" aria-label={`انتقال رنگ ${index + 1} به پایین`} disabled={index === preferences.colors.length - 1} onClick={() => updatePreferences({ ...preferences, colors: move(preferences.colors, index, 1) })}>{phone ? <ArrowDownIcon size={18} /> : '↓'}</button>
            </div>)}
            <button type="button" onClick={() => updatePreferences(defaults)}>بازیابی پیش‌فرض‌ها</button>
          </>}
        </div>
      </>}
    </aside>
  );
}
