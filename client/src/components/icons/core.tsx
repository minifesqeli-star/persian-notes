/* The glyph factory and the light/dark-shell store, split out of the icon
 * catalogue.
 *
 * Why: a module can only live in one chunk, and the catalogue imports ~400
 * glyphs — so every page that used a single icon pulled all of them. With the
 * factory here, small icon sets (./landing.tsx) and the app-wide catalogue
 * (./index.tsx) can each import exactly what they render. */
import { useSyncExternalStore, type ComponentType } from 'react';
import { CloseIcon as CloseDuotoneIcon } from '@solar-icons/react/bold-duotone';
import { CloseIcon as CloseSolidIcon } from '@solar-icons/react/bold';
import type { IconProps } from '@solar-icons/react/lib/types';

/* shared type for icon-typed props */
export type IconComponent = ComponentType<IconProps>;

/* ── theme store: the `dark` class on <html> is the only source of truth ── */
const shellListeners = new Set<() => void>();
let darkShell =
  typeof document !== 'undefined' && document.documentElement.classList.contains('dark');

function readDarkShell() {
  const next = document.documentElement.classList.contains('dark');
  if (next === darkShell) return;
  darkShell = next;
  for (const notify of shellListeners) notify();
}

if (typeof document !== 'undefined' && typeof MutationObserver !== 'undefined') {
  new MutationObserver(readDarkShell).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class'],
  });
}

function subscribeToShell(notify: () => void) {
  shellListeners.add(notify);
  return () => {
    shellListeners.delete(notify);
  };
}

export function useDarkShell() {
  return useSyncExternalStore(
    subscribeToShell,
    () => darkShell,
    () => false,
  );
}

/**
 * Wrap one Solar glyph: Bold Duotone on the light shell, Bold on the dark
 * shell. Both children are the SAME icon, so size, colour and every prop are
 * identical in either theme; only the cut changes.
 */
export function icon(name: string, duotone: IconComponent, solidIcon: IconComponent): IconComponent {
  const Themed = (props: IconProps) => {
    const Base = useDarkShell() ? solidIcon : duotone;
    return <Base {...props} />;
  };
  Themed.displayName = name;
  return Themed;
}

/** The close glyph the global toaster (components/ui.tsx) needs — kept here so
 *  the toaster never imports the whole catalogue. */
export const CloseIcon = /* @__PURE__ */ icon('CloseIcon', CloseDuotoneIcon, CloseSolidIcon);
