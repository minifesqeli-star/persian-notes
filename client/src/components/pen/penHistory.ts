import type { PenStroke } from './penStore';

export type InkHistoryDirection = 'undo' | 'redo';
type Location = { stroke: PenStroke; index: number; before?: string; after?: string };
type Change = { id: string; from?: Location; to?: Location };
type Gesture = Change[];
type History = Record<InkHistoryDirection, Gesture[]>;

const HISTORY_LIMIT = 60;

function equalStroke(a?: PenStroke, b?: PenStroke) {
  return a === b || (!!a && !!b && JSON.stringify(a) === JSON.stringify(b));
}

function locations(strokes: PenStroke[]) {
  return new Map(strokes.map((stroke, index) => [stroke.id, {
    stroke,
    index,
    before: strokes[index - 1]?.id,
    after: strokes[index + 1]?.id,
  }]));
}

export function createInkHistory() {
  const pages = new Map<string, History>();
  return {
    record(pageId: string, before: PenStroke[], after: PenStroke[]) {
      const from = locations(before), to = locations(after);
      const ids = new Set([...from.keys(), ...to.keys()]);
      const changes: Gesture = [];
      for (const id of ids) {
        const a = from.get(id), b = to.get(id);
        if (!equalStroke(a?.stroke, b?.stroke)) changes.push({ id, from: a, to: b });
      }
      if (!changes.length) return;
      const history = pages.get(pageId) ?? { undo: [], redo: [] };
      history.undo.push(changes);
      if (history.undo.length > HISTORY_LIMIT) history.undo.shift();
      history.redo = [];
      pages.set(pageId, history);
    },

    can(pageId: string, direction: InkHistoryDirection) {
      return (pages.get(pageId)?.[direction].length ?? 0) > 0;
    },

    step(pageId: string, direction: InkHistoryDirection, current: PenStroke[]): 'conflict' | PenStroke[] | null {
      const history = pages.get(pageId);
      const gesture = history?.[direction].pop();
      if (!gesture || !history) return null;
      const [source, target] = direction === 'undo' ? ['to', 'from'] as const : ['from', 'to'] as const;
      const live = new Map(current.map(stroke => [stroke.id, stroke]));
      if (gesture.some(change => !equalStroke(live.get(change.id), change[source]?.stroke))) return 'conflict';

      const byId = new Map(gesture.map(change => [change.id, change]));
      const next = current.flatMap(stroke => {
        const change = byId.get(stroke.id);
        return change ? (change[target] ? [change[target]!.stroke] : []) : [stroke];
      });
      const additions = gesture
        .filter(change => !live.has(change.id) && change[target])
        .map(change => change[target]!)
        .sort((a, b) => a.index - b.index);
      // A clear-page undo commonly restores every prior stroke in one run.
      if (additions.length && !next.length) next.push(...additions.map(location => location.stroke));
      else for (const location of additions) {
        const before = location.before ? next.findIndex(stroke => stroke.id === location.before) : -1;
        const after = location.after ? next.findIndex(stroke => stroke.id === location.after) : -1;
        const index = before !== -1 ? before + 1 : after !== -1 ? after : Math.min(location.index, next.length);
        next.splice(index, 0, location.stroke);
      }
      history[direction === 'undo' ? 'redo' : 'undo'].push(gesture);
      return next;
    },

    clear() { pages.clear(); },
    retain(pageIds: string[]) {
      const keep = new Set(pageIds);
      for (const id of pages.keys()) if (!keep.has(id)) pages.delete(id);
    },
  };
}
