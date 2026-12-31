import {useMobilePageBack} from "./MobilePageBack";
import { useEffect, useId, useLayoutEffect, useRef, ReactNode } from "react";
import { createPortal } from "react-dom";
import { AltArrowRightIcon } from "@solar-icons/react/bold-duotone";

// Disclosures keep the surrounding page usable, including keyboard navigation.
export function useDisclosure(open: boolean, close: () => void) {
  const id = useId(),
    trigger = useRef<HTMLButtonElement>(null),
    region = useRef<HTMLDivElement>(null);
  const dismiss = useRef(close);
  dismiss.current = close;
  useEffect(() => {
    if (!open) return;
    const button = trigger.current;
    const outside = (e: Event) => {
      if (
        e.target instanceof Node &&
        !region.current?.contains(e.target) &&
        !button?.contains(e.target)
      )
        dismiss.current();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        dismiss.current();
        button?.focus({ preventScroll: true });
      }
    };
    const reset = () => dismiss.current();
    const width = window.innerWidth;
    const resize = () => {
      if (window.innerWidth !== width) reset();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", key);
    window.addEventListener("popstate", reset);
    window.addEventListener("resize", resize);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", key);
      window.removeEventListener("popstate", reset);
      window.removeEventListener("resize", resize);
    };
  }, [open]);
  return {
    button: {
      ref: trigger,
      "aria-expanded": open,
      "aria-controls": open ? id : undefined,
    },
    panel: { id, ref: region },
  };
}

// Switch the content area, preserving the underlying editor and list in memory.
export function TaskPage({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null),
    id = useId(),
    dismiss = useRef(close);
  dismiss.current = close;
  const main = document.querySelector<HTMLElement>(".desk main#content");
  useLayoutEffect(() => {
    const trigger = document.activeElement,
      top = window.scrollY;
    const back = () => dismiss.current();
    const escape = (event: KeyboardEvent) => {
      if (
        event.key === "Escape" &&
        !event.defaultPrevented &&
        !document.querySelector("dialog[open],.deskMenu,.moreLinks")
      )
        back();
    };
    window.addEventListener("keydown", escape);
    window.addEventListener("popstate", back);
    heading.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "instant" });
    return () => {
      window.removeEventListener("popstate", back);
      window.removeEventListener("keydown", escape);
      // Wait until the portal has unmounted and the original controls are visible.
      queueMicrotask(() => {
        if (!(trigger instanceof HTMLElement) || !trigger.isConnected || main?.querySelector(".taskPage")) return;
        trigger.focus({ preventScroll: true });
        window.scrollTo({ top, behavior: "instant" });
      });
    };
  }, []);
  const sharedBack=useMobilePageBack({title,onBack:close,priority:50});
  const view = (
    <section className="taskPage panel stack" aria-labelledby={id}>
      <div className={sharedBack?"taskHeadingShared":"taskHeading"}>
        {!sharedBack&&<button type="button" onClick={close}>
          <AltArrowRightIcon />
          بازگشت
        </button>}
        <h2 className={sharedBack?"sr-only":undefined} tabIndex={-1} ref={heading} id={id}>
          {title}
        </h2>
      </div>
      {children}
    </section>
  );
  return main ? createPortal(view, main) : view;
}
