import { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react';
import { DangerCircleIcon } from '@/components/icons';

/**
 * Auth-screen input: like `Input` from components/ui, plus the affordances the
 * login/signup form needs — a leading icon, a trailing action (show/hide
 * password), an error ring and an error line wired to aria-describedby.
 *
 * The form is Persian RTL, so the leading icon sits on the RIGHT (inline start)
 * and the trailing action on the LEFT (inline end); the text itself runs
 * right-to-left and the caret starts where a Persian reader looks first.
 *
 * The field follows the signup spec: 12px radius, 48px tall, white surface,
 * a hairline #E7E7EC border and #AAAAAA placeholder/icons. The visible label
 * of the reference is the placeholder, so the real <label> is kept in the DOM
 * for screen readers only — the form still has a name for every field.
 *
 * Two rules come from mobile-form research:
 *  • the text is 16px on phones (`text-base sm:text-sm`) — anything smaller
 *    makes iOS Safari zoom the whole page when the field gets focus;
 *  • the control is 48px tall, comfortably above the 44px touch target.
 */
const FIELD =
  'w-full min-h-12 rounded-[12px] bg-white px-3.5 text-base text-[#1D1D1F] ' +
  'shadow-[inset_0_0_0_1px_#E7E7EC] placeholder:text-[#AAAAAA] ' +
  'transition-[box-shadow,background-color] duration-150 sm:text-sm ' +
  'focus-visible:outline-none focus-visible:shadow-[inset_0_0_0_2px_#007AFF] ' +
  'disabled:bg-[#F5F5F7] disabled:text-[#AAAAAA]';

const FIELD_INVALID =
  'shadow-[inset_0_0_0_1.5px_#DC2626] focus-visible:shadow-[inset_0_0_0_2px_#DC2626]';

export type AuthInputProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  icon?: ReactNode;
  trailing?: ReactNode;
  error?: string;
  /** An optional field is signalled by a lighter label (weight + colour). */
  labelMuted?: boolean;
  /** ...plus an explicit «اختیاری» pill next to the label. Style alone asked
   *  the reader to notice a difference; the pill states it, so nobody sits on
   *  a field wondering whether it blocks the final step. */
  optional?: boolean;
  /** Drop the reserved error line. Use it on the last field of a step: there is
   *  no button below that a jump could steal the click from, and the reserved
   *  band read as empty space above «ادامه». */
  compact?: boolean;
};

export const AuthInput = forwardRef<HTMLInputElement, AuthInputProps>(function AuthInput(
  { label, icon, trailing, error, optional = false, compact = false, id, className = '', ...rest },
  ref,
) {
  const fieldId = id ?? rest.name;
  const errId = error ? `${fieldId}-err` : undefined;
  const placeholder = rest.placeholder ?? (optional ? `${label} (اختیاری)` : label);

  return (
    <div>
      <label htmlFor={fieldId} className="sr-only">
        {label}
        {optional ? ' (اختیاری)' : ''}
      </label>

      <div className="relative">
        {icon && (
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 ${
              error ? 'text-red-400' : 'text-[#AAAAAA]'
            }`}
          >
            {icon}
          </span>
        )}

        <input
          ref={ref}
          id={fieldId}
          placeholder={placeholder}
          aria-invalid={error ? true : undefined}
          aria-describedby={errId}
          aria-required={rest.required ? true : undefined}
          className={`${FIELD} ${icon ? 'pr-11' : ''} ${trailing ? 'pl-12' : ''} ${
            error ? FIELD_INVALID : ''
          } ${className}`}
          {...rest}
        />

        {trailing && <div className="absolute left-2 top-1/2 -translate-y-1/2">{trailing}</div>}
      </div>

      {/* The message line keeps its height whether or not there is a message.
          Without that reservation the error appears *between* mousedown and
          mouseup of the button underneath, the button jumps down, and the
          click is swallowed — the first press of «ادامه» would do nothing. */}
      <div className={compact && !error ? 'hidden' : 'mt-1 min-h-6'}>
        {error && (
          <p
            id={errId}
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
});
