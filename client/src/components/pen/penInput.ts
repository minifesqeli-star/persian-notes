export type PenInputMode = 'auto' | 'pen' | 'pen-touch';
export type PenButtonAction = 'menu' | 'eraser' | 'off';
export type InputRoute = 'draw' | 'erase' | 'navigate' | 'menu' | 'ignore';

export function routePenInput(event: Pick<PointerEvent, 'pointerType' | 'button' | 'buttons'>, mode: PenInputMode, sideButton: PenButtonAction): InputRoute {
  if (event.pointerType === 'pen') {
    if (event.button === 5 || (event.buttons & 32) !== 0) return 'erase';
    if (event.button === 2 || (event.buttons & 2) !== 0) {
      if (sideButton === 'eraser') return 'erase';
      if (sideButton === 'menu') return 'menu';
      return (event.buttons & 1) !== 0 ? 'draw' : 'ignore';
    }
    return 'draw';
  }
  if (event.pointerType === 'touch') return mode === 'pen-touch' ? 'draw' : 'navigate';
  return mode !== 'pen' && event.button === 0 ? 'draw' : 'ignore';
}

export function hasPenContact(event: Pick<PointerEvent, 'pressure' | 'buttons'>): boolean {
  return event.pressure > 0 || (event.buttons & 1) !== 0;
}

export type Position = { x: number; y: number };
export type TouchMotion = Position & { dx: number; dy: number; scale: number };

const PAN_THRESHOLD = 8;

export function createTouchNavigation() {
  const contacts = new Map<number, Position>();
  const ignored = new Set<number>();
  let claimed = false;
  let moving = false;
  let last: (Position & { distance: number }) | null = null;

  function pose() {
    const [a, b] = contacts.values();
    if (!a) return null;
    if (!b) return { ...a, distance: 0 };
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) };
  }

  return {
    begin(id: number, position: Position, mayDraw: boolean, reject: boolean) {
      if (reject || contacts.size === 2) {
        ignored.add(id);
        return { consume: true, cancelInk: false, capture: [id] };
      }
      const cancelInk = contacts.size === 1 && !claimed;
      contacts.set(id, position);
      if (contacts.size === 1) {
        claimed = !mayDraw;
        moving = false;
      } else {
        claimed = true;
        moving = true;
      }
      last = pose();
      return { consume: claimed, cancelInk, capture: claimed ? [...contacts.keys()] : [] };
    },
    move(id: number, position: Position): { consume: boolean; motion?: TouchMotion } {
      if (ignored.has(id)) return { consume: true };
      if (!contacts.has(id)) return { consume: false };
      contacts.set(id, position);
      if (!claimed) return { consume: false };
      const next = pose();
      if (!last || !next) return { consume: true };
      const dx = next.x - last.x, dy = next.y - last.y;
      if (!moving && Math.hypot(dx, dy) < PAN_THRESHOLD) return { consume: true };
      moving = true;
      const scale = last.distance > 8 && next.distance > 8 ? next.distance / last.distance : 1;
      last = next;
      return { consume: true, motion: { x: next.x, y: next.y, dx, dy, scale } };
    },
    finish(id: number) {
      if (ignored.delete(id)) return true;
      if (!contacts.delete(id)) return false;
      last = pose();
      return claimed;
    },
    interrupt() {
      const wasDrawing = !claimed && contacts.size > 0;
      for (const id of contacts.keys()) ignored.add(id);
      contacts.clear();
      last = null;
      return wasDrawing;
    },
    clear() {
      contacts.clear();
      ignored.clear();
      claimed = false;
      moving = false;
      last = null;
    },
  };
}
