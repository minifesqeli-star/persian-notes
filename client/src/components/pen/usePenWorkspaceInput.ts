import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { flushSync } from 'react-dom';
import { createTouchNavigation, routePenInput, type Position, type TouchMotion } from './penInput';
import { penStore } from './penStore';

type InputEvent = ReactPointerEvent<HTMLDivElement>;
type MenuPoint = Position & { trigger?: HTMLElement };

function stop(event: InputEvent) {
  event.preventDefault();
  event.stopPropagation();
}

function capture(element: HTMLElement, id: number) {
  try { element.setPointerCapture(id); } catch { /* A cancelled contact may already be gone. */ }
}

export function usePenWorkspaceInput(enabled: boolean, zoom: number, setZoom: (zoom: number) => void, activatePage: (pageId: string) => void) {
  const [navigator] = useState(createTouchNavigation);
  const [menu, setMenu] = useState<MenuPoint | null>(null);
  const pen = useRef<number | null>(null);
  const frame = useRef<number | null>(null);
  const pending = useRef<TouchMotion | null>(null);
  const currentZoom = useRef(zoom);
  currentZoom.current = zoom;

  function cancelFrame() {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    pending.current = null;
  }

  useEffect(() => {
    if (!enabled) setMenu(null);
    function reset() {
      navigator.clear();
      pen.current = null;
      cancelFrame();
    }
    window.addEventListener('blur', reset);
    return () => { window.removeEventListener('blur', reset); reset(); };
  }, [enabled, navigator]);

  function queueNavigation(scroller: HTMLDivElement, motion: TouchMotion) {
    const previous = pending.current;
    pending.current = previous ? { ...motion, dx: previous.dx + motion.dx, dy: previous.dy + motion.dy, scale: previous.scale * motion.scale } : motion;
    if (frame.current !== null) return;
    frame.current = requestAnimationFrame(() => {
      const queued = pending.current;
      frame.current = null;
      pending.current = null;
      if (!queued || !scroller.isConnected || pen.current !== null) return;
      const nextZoom = Math.min(3, Math.max(0.25, currentZoom.current * queued.scale));
      const originX = queued.x - queued.dx, originY = queued.y - queued.dy;
      const anchor = document.elementFromPoint(originX, originY)?.closest('[data-page-id]')
        ?? scroller.querySelector('.document-pages');
      if (anchor && Math.abs(nextZoom - currentZoom.current) > 0.001) {
        const before = anchor.getBoundingClientRect();
        if (before.width && before.height) {
          const fx = (originX - before.left) / before.width;
          const fy = (originY - before.top) / before.height;
          flushSync(() => setZoom(nextZoom));
          const after = anchor.getBoundingClientRect();
          scroller.scrollLeft += after.left + after.width * fx - queued.x;
          scroller.scrollTop += after.top + after.height * fy - queued.y;
          return;
        }
      }
      scroller.scrollLeft -= queued.dx;
      scroller.scrollTop -= queued.dy;
    });
  }

  function cancelFingerInk(scroller: HTMLElement) {
    for (const surface of scroller.querySelectorAll('.pn-pen-surface--active')) {
      surface.dispatchEvent(new Event('pn:cancel-touch-ink'));
    }
  }

  function onPointerDownCapture(event: InputEvent) {
    if (!enabled || !(event.target instanceof Element) || event.target.closest('button, input, textarea, select, [role="dialog"]')) return;
    const scroller = event.currentTarget;
    const surface = event.target.closest('.pn-pen-surface--active');
    const { inputMode, sideButton } = penStore.get();
    const route = routePenInput(event, inputMode, sideButton);
    if (event.pointerType === 'touch') {
      const wideContact = inputMode !== 'pen-touch' && Math.min(event.width, event.height) >= 44;
      const action = navigator.begin(event.pointerId, { x: event.clientX, y: event.clientY }, !!surface && route === 'draw', pen.current !== null || wideContact);
      if (action.cancelInk) cancelFingerInk(scroller);
      for (const id of action.capture) capture(scroller, id);
      if (action.consume) stop(event);
      return;
    }
    if (!surface || event.pointerType !== 'pen') return;
    if (pen.current !== null && pen.current !== event.pointerId) {
      stop(event);
      return;
    }
    const interruptedFinger = navigator.interrupt();
    if (interruptedFinger) cancelFingerInk(scroller);
    cancelFrame();
    if (route === 'menu') {
      stop(event);
      // On phones the pen menu is the only entry to ink controls.
      if (pen.current !== null || window.matchMedia('(max-width: 767px)').matches) return;
      const page = surface.closest('[data-page-id]')?.getAttribute('data-page-id');
      if (page) activatePage(page);
      setMenu({ x: event.clientX, y: event.clientY });
      return;
    }
    if (route === 'draw' || route === 'erase') pen.current = event.pointerId;
    else stop(event);
  }

  function onPointerMoveCapture(event: InputEvent) {
    if (!enabled || event.pointerType !== 'touch') return;
    const result = navigator.move(event.pointerId, { x: event.clientX, y: event.clientY });
    if (result.consume) stop(event);
    if (result.motion && pen.current === null) queueNavigation(event.currentTarget, result.motion);
  }

  function endPointer(event: InputEvent) {
    if (pen.current === event.pointerId) pen.current = null;
    if (event.pointerType === 'touch' && navigator.finish(event.pointerId)) stop(event);
  }

  return {
    menu,
    openFromRail(trigger: HTMLElement) {
      const rect = trigger.getBoundingClientRect();
      setMenu({ x: rect.right + 8, y: rect.top, trigger });
    },
    closeMenu() {
      menu?.trigger?.focus({ preventScroll: true });
      setMenu(null);
    },
    events: {
      onPointerDownCapture,
      onPointerMoveCapture,
      onPointerUpCapture: endPointer,
      onPointerCancelCapture: endPointer,
      onLostPointerCaptureCapture(event: InputEvent) {
        if (event.pointerType !== 'touch' || event.target === event.currentTarget) endPointer(event);
      },
    },
  };
}
