import { useIsPhone } from '@/hooks/useIsPhone';
import { forwardRef, useEffect, useId, useImperativeHandle, useRef, useState, type InputHTMLAttributes } from 'react';
import { flushSync } from 'react-dom';
import { CheckIcon, CloseIcon, MagnifierIcon } from '@/components/icons';
import './compactSearch.css';

type Props = InputHTMLAttributes<HTMLInputElement> & {
  'aria-label': string;
  onClear: () => void;
  submitOnDone?: boolean;
};

/** Filters keep their value when collapsed. The dashboard also submits a search form. */
export const CompactSearch = forwardRef<{ focus(): void }, Props>(function CompactSearch(
  { onClear, submitOnDone, onKeyDown, ...props }, ref,
) {
  const phone = useIsPhone();
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const uid = useId();
  const id = props.id ?? uid;
  const label = props['aria-label'];
  const query = String(props.value ?? '').trim();

  useEffect(() => {
    if (!phone) setOpen(false);
  }, [phone]);

  function focus() {
    // Make the field visible and focus it in this tap, including on iOS.
    if (phone) flushSync(() => setOpen(true));
    input.current?.focus();
  }
  useImperativeHandle(ref, () => ({ focus }));

  // Keep the original desktop control, including its form and keyboard behaviour.
  if (!phone) return <input {...props} ref={input} onKeyDown={onKeyDown} />;

  function finish() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }
  return (
    <span className="pn-compact-search" data-open={open} data-filled={!!query}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={event => {
        if (open && event.key === 'Escape' && !event.nativeEvent.isComposing) {
          event.preventDefault();
          event.stopPropagation();
          finish();
        }
      }}>
      <button ref={trigger} className="pn-search-trigger" type="button"
        aria-label={open ? (submitOnDone ? 'اجرای جست‌وجو' : 'پایان تایپ') : label}
        aria-description={!open && query ? `جست‌وجوی فعال برای ${query}` : undefined}
        aria-controls={id} aria-expanded={open} disabled={props.disabled}
        onPointerDown={event => event.preventDefault()}
        onClick={() => {
          if (open) {
            if (submitOnDone) input.current?.form?.requestSubmit();
            finish();
            return;
          }
          focus();
        }}>
        {open && !submitOnDone ? <CheckIcon size={20} aria-hidden="true" /> : <MagnifierIcon size={20} aria-hidden="true" />}
      </button>
      <input {...props} id={id} ref={input}
        enterKeyHint={props.enterKeyHint ?? (submitOnDone ? 'search' : 'done')}
        onKeyDown={event => {
          if (event.nativeEvent.isComposing) return;
          onKeyDown?.(event);
          if (event.key === 'Enter' && !event.defaultPrevented) {
            // Let implicit submission happen before moving focus.
            requestAnimationFrame(() => { if (document.activeElement === input.current) finish(); });
          }
        }} />
      {open && props.value !== '' && (
        <button type="button" className="pn-search-clear" aria-label={`پاک کردن ${label}`}
          onPointerDown={event => event.preventDefault()}
          onClick={() => { onClear(); input.current?.focus(); }}>
          <CloseIcon size={17} aria-hidden="true" />
        </button>
      )}
    </span>
  );
});
