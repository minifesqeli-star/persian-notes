import { MenuDotsIcon, Book2Icon } from "@solar-icons/react/bold-duotone";
import { useState, type CSSProperties } from "react";
import "./mobileNotch.css";
import { useDisclosure } from "./Navigation";
export function MobileNav({
  items,
  page,
  go,
}: {
  items: [string, typeof Book2Icon][];
  page: string;
  go: (p: string) => void;
}) {
  const [more, show] = useState(false);
  const menu = useDisclosure(more, () => show(false));
  const count = Math.min(items.length, 5);
  const selected = items.findIndex(([name]) => name === page);
  const position = selected < 0 ? -1 : Math.min(selected, 4);
  // RTL order: the first item is the rightmost slot. Keep the notch aligned
  // with the active icon even when a locked account only has two destinations.
  const geometry = {
    "--nav-count": count,
    "--nav-notch-x": position < 0 ? "-100px" : `${100 - (position + 0.5) * 100 / count}%`,
  } as CSSProperties;
  const buttons = items.map(([name, Icon]) => (
    <button
      key={name}
      aria-current={page === name ? "page" : undefined}
      onClick={() => {
        show(false);
        go(name);
        window.scrollTo({ top: 0 });
      }}
    >
      <span className="mobileTabIcon"><Icon aria-hidden="true" /></span>
      <span className="mobileTabText">{name}</span>
    </button>
  ));
  return (
    <nav className="mobile-tabs" aria-label="بخش‌های پنل" style={geometry}>
      {buttons.slice(0, 4)}
      {items.length > 4 && (
        <button
          aria-current={
            items.slice(4).some(([t]) => t === page) ? "page" : undefined
          }
          {...menu.button}
          onClick={() => show(!more)}
        >
          <span className="mobileTabIcon"><MenuDotsIcon aria-hidden="true" /></span>
          <span className="mobileTabText">بیشتر</span>
        </button>
      )}
      {more && (
        <div
          {...menu.panel}
          className="moreLinks"
          role="group"
          aria-label="بخش‌های دیگر"
        >
          {buttons.slice(4)}
        </div>
      )}
    </nav>
  );
}
