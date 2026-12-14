import { useEffect, useRef, type ClipboardEvent, type KeyboardEvent } from 'react';
import { DangerCircleIcon } from '@/components/icons';

/**
 * Six separate boxes for the 6-digit code mailed to the user.
 *
 * One box made people type ten digits into a field that silently kept six, and
 * a pasted code either landed entirely in box one or nowhere at all. Each
 * digit now owns a box:
 *
 *  • pasting anywhere distributes the digits across the boxes, starting at the
 *    box that was pasted into (a full code always starts at the first box);
 *  • typing advances, Backspace on an empty box clears the previous one;
 *  • ← → move between boxes, Home/End jump to the ends;
 *  • filling the last box calls onComplete, so Enter is not required;
 *  • a single hidden <input> is not used — each box is a real input, which is
 *    what mobile OTP autofill and screen readers already understand.
 *
 * The row is LTR even though the page is RTL: a code is a sequence of digits,
 * read 1→6 left to right, and «first box» must be the one on the left.
 *
 * `disabled` keeps the boxes on screen (the layout must not jump when a code
 * is requested) but removes them from the tab order and mutes the surface.
 */
const LEN = 6;

// Normalize Persian and Arabic-Indic digits from keyboards, SMS and paste.
function codeDigits(text: string) {
  return text.replace(/[۰-۹٠-٩]/g, (digit) => String(digit.charCodeAt(0) & 15)).replace(/\D/g, '');
}

export function CodeInput({
  value,
  onChange,
  onComplete,
  disabled,
  invalid,
  autoFocus,
  label = 'کد تأیید',
  error,
}: {
  value: string;
  onChange: (next: string) => void;
  onComplete?: (complete: string) => void;
  disabled?: boolean;
  invalid?: boolean;
  autoFocus?: boolean;
  label?: string;
  error?: string;
}) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = value.padEnd(LEN, ' ').slice(0, LEN).split('');

  const focusBox = (index: number) => {
    const node = refs.current[Math.max(0, Math.min(LEN - 1, index))];
    if (!node) return;
    node.focus();
    node.select();
  };

  useEffect(() => {
    if (autoFocus) focusBox(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoFocus]);

  const commit = (next: string) => {
    onChange(next);
    if (/^\d{6}$/.test(next)) onComplete?.(next);
  };

  /** write `text`'s digits starting at `start`, advancing the caret */
  const fill = (text: string, start: number) => {
    const incoming = codeDigits(text);
    if (!incoming) return;
    /* a full-length paste replaces the whole code instead of shifting the
       tail — people paste «123456» into box 3 and still expect 123456 */
    const from = incoming.length >= LEN ? 0 : start;
    const chars = value.padEnd(LEN, ' ').slice(0, LEN).split('');
    let cursor = from;
    for (const digit of incoming.slice(0, LEN - from)) {
      chars[cursor] = digit;
      cursor += 1;
    }
    const next = chars.join('').replace(/\s+$/, '');
    commit(next);
    focusBox(cursor);
  };

  const handleChange = (index: number, raw: string) => {
    const incoming = codeDigits(raw);
    if (!incoming) {
      /* the digit was deleted in place: clear just this box */
      const chars = value.padEnd(LEN, ' ').slice(0, LEN).split('');
      chars[index] = ' ';
      commit(chars.join('').replace(/\s+$/, ''));
      return;
    }
    fill(incoming, index);
  };

  const handleKeyDown = (index: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      e.preventDefault();
      const chars = value.padEnd(LEN, ' ').slice(0, LEN).split('');
      if (chars[index] && chars[index] !== ' ') {
        chars[index] = ' ';
        commit(chars.join('').replace(/\s+$/, ''));
        focusBox(index);
      } else {
        chars[index - 1] = ' ';
        commit(chars.join('').replace(/\s+$/, ''));
        focusBox(index - 1);
      }
      return;
    }
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      focusBox(index - 1);
      return;
    }
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      focusBox(index + 1);
      return;
    }
    if (e.key === 'Home') {
      e.preventDefault();
      focusBox(0);
      return;
    }
    if (e.key === 'End') {
      e.preventDefault();
      focusBox(LEN - 1);
    }
  };

  const handlePaste = (index: number, e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text');
    if (!codeDigits(text)) return;
    e.preventDefault();
    fill(text, index);
  };

  return (
    <div>
      <span id="auth-code-label" className="mb-1.5 block text-[0.8125rem] leading-6 font-medium text-[#4A4A4F]">
        {label}
      </span>
      <div dir="ltr" role="group" aria-labelledby="auth-code-label" className="flex items-center gap-2">
        {Array.from({ length: LEN }, (_, i) => (
          <input
            key={i}
            ref={(node) => {
              refs.current[i] = node;
            }}
            value={digits[i] === ' ' ? '' : digits[i]}
            onChange={(e) => handleChange(i, e.target.value)}
            onKeyDown={(e) => handleKeyDown(i, e)}
            onPaste={(e) => handlePaste(i, e)}
            onFocus={(e) => e.target.select()}
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete={i === 0 ? 'one-time-code' : 'off'}
            maxLength={i === 0 ? LEN : 1}
            disabled={disabled}
            aria-label={`رقم ${i + 1} از ${LEN}`}
            aria-invalid={invalid || undefined}
            aria-describedby={error ? 'auth-code-err' : undefined}
            className={`h-12 w-full min-w-0 rounded-[12px] bg-white text-center text-xl font-bold tabular-nums text-[#1D1D1F] shadow-[inset_0_0_0_1px_#E7E7EC] transition-[box-shadow,background-color,color] duration-150 placeholder:text-[#AAAAAA] focus-visible:outline-none focus-visible:shadow-[inset_0_0_0_2px_#007AFF] disabled:bg-[#F5F5F7] disabled:text-[#AAAAAA] ${
              invalid ? 'shadow-[inset_0_0_0_1.5px_#DC2626]' : ''
            }`}
          />
        ))}
      </div>
      {/* same reserved message line as AuthInput, so the buttons never jump */}
      <div className="mt-1 min-h-6">
        {error && (
          <p
            id="auth-code-err"
            role="alert"
            className="flex items-start gap-1 text-xs leading-6 text-red-600"
          >
            <DangerCircleIcon className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </p>
        )}
      </div>
    </div>
  );
}
