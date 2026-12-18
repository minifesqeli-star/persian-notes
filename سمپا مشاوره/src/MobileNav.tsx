import { MenuDotsIcon, Book2Icon } from "@solar-icons/react/bold-duotone";
import { useState } from "react";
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
      <Icon />
      {name}
    </button>
  ));
  return (
    <nav className="mobile-tabs" aria-label="بخش‌های پنل">
      {buttons.slice(0, 4)}
      {items.length > 4 && (
        <button
          aria-current={
            items.slice(4).some(([t]) => t === page) ? "page" : undefined
          }
          {...menu.button}
          onClick={() => show(!more)}
        >
          <MenuDotsIcon />
          بیشتر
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
