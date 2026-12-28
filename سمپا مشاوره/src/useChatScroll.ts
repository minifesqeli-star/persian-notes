import { useLayoutEffect, useRef, useState } from "react";

type Anchor = { top: number; id?: string; offset: number; near: boolean };
type Snapshot = { key: string; all: Set<string>; last?: string };
const bottomDistance = 60;

function readAnchor(el: HTMLElement): Anchor {
  const bounds = el.getBoundingClientRect();
  const visible = Array.from(el.querySelectorAll<HTMLElement>("[data-chat-id]"))
    .find(node => node.getBoundingClientRect().bottom > bounds.top + 1);
  return {
    top: el.scrollTop,
    id: visible?.dataset.chatId,
    offset: visible ? visible.getBoundingClientRect().top - bounds.top : 0,
    near: el.scrollHeight - el.scrollTop - el.clientHeight < bottomDistance,
  };
}

function restoreAnchor(el: HTMLElement, saved?: Anchor) {
  if (!saved) { el.scrollTop = 0; return; }
  const item = saved.id && Array.from(el.querySelectorAll<HTMLElement>("[data-chat-id]"))
    .find(node => node.dataset.chatId === saved.id);
  const target = item
    ? el.scrollTop + item.getBoundingClientRect().top - el.getBoundingClientRect().top - saved.offset
    : saved.top;
  el.scrollTop = Math.max(0, Math.min(target, el.scrollHeight - el.clientHeight));
}

/** A filtered result is not a newly delivered message. A late insertion in
 * history must not trigger the same behaviour as a newly appended event. */
export function hasNewChatTail(previous: Snapshot, all: string[], visible: string[]) {
  const last = visible.at(-1);
  if (!last || previous.all.has(last) || !all.includes(last)) return false;
  if (!previous.last) return true;
  return visible.indexOf(previous.last) >= 0 && visible.indexOf(previous.last) < visible.length - 1;
}

/** One independent viewport, one saved anchor per channel/search view.
 * Focus changes and DOM reflows do not count as new messages.
 */
export function useChatScroll(enabled: boolean, viewKey: string, all: string[], visible: string[]) {
  const log = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const saved = useRef<Anchor>();
  const previous = useRef<Snapshot>();
  const views = useRef(new Map<string, Anchor>());
  const newByView = useRef(new Set<string>());
  const [away, mark] = useState(false);
  const currentKey = useRef(viewKey);
  const allKey = JSON.stringify(all);
  const visibleKey = JSON.stringify(visible);

  function remember() {
    if (!enabled || !log.current) return;
    const anchor = readAnchor(log.current);
    saved.current = anchor;
    views.current.set(currentKey.current, anchor);
  }

  function jumpToBottom() {
    const el = log.current;
    if (!enabled || !el) return;
    el.scrollTop = el.scrollHeight;
    remember();
    newByView.current.delete(currentKey.current);
    mark(false);
  }

  function onScroll() {
    if (!enabled) return;
    remember();
    if (saved.current?.near) {
      newByView.current.delete(currentKey.current);
      mark(false);
    }
  }

  useLayoutEffect(() => {
    const el = log.current;
    if (!enabled || !el) return;
    const next: Snapshot = { key: viewKey, all: new Set(all), last: visible.at(-1) };
    const before = previous.current;
    currentKey.current = viewKey;
    if (!before) {
      // Initial entry shows the latest conversation once, as before.
      el.scrollTop = el.scrollHeight;
    } else if (before.key !== viewKey) {
      // Restore the previously read point in that channel. A new filtered
      // view opens at its beginning rather than jumping to its last result.
      const enteringSearch = viewKey.endsWith(":search") && before.key === viewKey.slice(0, -7);
      const view = enteringSearch ? saved.current : views.current.get(viewKey);
      if (!view && ["all", "exam", "private"].includes(viewKey)) el.scrollTop = el.scrollHeight;
      else restoreAnchor(el, view);
    } else {
      const anchor = saved.current;
      const appended = hasNewChatTail(before, all, visible);
      if (appended && anchor?.near) {
        el.scrollTop = el.scrollHeight;
        newByView.current.delete(viewKey);
      } else {
        restoreAnchor(el, anchor);
        if (appended) newByView.current.add(viewKey);
      }
    }
    previous.current = next;
    remember();
    if (saved.current?.near) newByView.current.delete(viewKey);
    mark(newByView.current.has(viewKey));
  // These stable signatures intentionally exclude body typing, pin/seen
  // metadata and React object identity after refresh.
  }, [enabled, viewKey, allKey, visibleKey]);

  useLayoutEffect(() => {
    const el = log.current, inner = content.current;
    if (!enabled || !el || !inner || typeof ResizeObserver === "undefined") return;
    let lastHeight = el.clientHeight, lastContentHeight = inner.getBoundingClientRect().height;
    const observer = new ResizeObserver(() => {
      const height = el.clientHeight, contentHeight = inner.getBoundingClientRect().height;
      if (height === lastHeight && contentHeight === lastContentHeight) return;
      lastHeight = height; lastContentHeight = contentHeight;
      // Preserve the visible message when keyboard/layout/media geometry
      // changes; never reinterpret a resize as arrival of a message.
      restoreAnchor(el, saved.current);
      remember();
    });
    observer.observe(el);
    observer.observe(inner);
    return () => observer.disconnect();
  }, [enabled, viewKey]);

  return { log, content, away, remember, onScroll, jumpToBottom };
}
