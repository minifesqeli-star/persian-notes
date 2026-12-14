import type { SelectHTMLAttributes } from 'react';

/** React 18 predates customizable selects. Add the native, inert label only
 * in supporting engines so long values can ellipsize without hiding the arrow.
 * The browser keeps selectedcontent in sync and owns keyboard/touch handling. */
function attachLabel(select: HTMLSelectElement | null) {
  if (!select || select.multiple || select.hasAttribute('size') ||
      !('HTMLSelectedContentElement' in window) || !CSS.supports('appearance', 'base-select') ||
      select.firstElementChild?.matches('button')) return;
  const label = document.createElement('button');
  label.type = 'button';
  label.tabIndex = -1;
  label.append(document.createElement('selectedcontent'));
  select.prepend(label);
}

export function Dropdown(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...props} ref={attachLabel} onKeyDown={event => {
      // Escape dismisses the picker, leaving the underlying drawer or dialog open.
      if (event.target instanceof HTMLOptionElement) event.stopPropagation();
      props.onKeyDown?.(event);
    }} />
  );
}
