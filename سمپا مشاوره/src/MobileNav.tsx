import { MenuDotsIcon, Book2Icon } from "@solar-icons/react/bold-duotone";
import { useState } from "react";
import { Modal } from "./ui";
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
          aria-haspopup="dialog"
          aria-expanded={more}
          onClick={() => show(true)}
        >
          <MenuDotsIcon />
          بیشتر
        </button>
      )}
      {more && (
        <Modal title="بخش‌های دیگر" close={() => show(false)}>
          {buttons.slice(4)}
        </Modal>
      )}
    </nav>
  );
}
