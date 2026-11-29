import { forwardRef, type InputHTMLAttributes } from 'react';
import { formatCents, MAX_ITEM_CENTS, parseCents } from '../lib/money';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> & {
  value: string;
  onValueChange: (value: string) => void;
  /** Max cents accepted when tidying the value on blur. */
  max?: number;
  invalid?: boolean;
};

/**
 * Text input for money with a "$" prefix and a decimal keypad on phones.
 * Keeps whatever the user types; on blur, tidies valid input ("$1200" → "1,200.00").
 */
export const MoneyInput = forwardRef<HTMLInputElement, Props>(function MoneyInput(
  { value, onValueChange, max = MAX_ITEM_CENTS, invalid, onBlur, className, ...rest },
  ref,
) {
  return (
    <span className={`money ${invalid ? 'is-invalid' : ''} ${className ?? ''}`}>
      <span className="money__prefix" aria-hidden="true">
        $
      </span>
      <input
        ref={ref}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        spellCheck={false}
        placeholder="0.00"
        {...rest}
        value={value}
        aria-invalid={invalid || undefined}
        onChange={(e) => onValueChange(e.target.value)}
        onBlur={(e) => {
          const cents = value.trim() === '' ? null : parseCents(value, max);
          if (cents !== null) {
            const tidy = formatCents(cents).slice(1); // drop "$" — the prefix shows it
            if (tidy !== value) onValueChange(tidy);
          }
          onBlur?.(e);
        }}
      />
    </span>
  );
});
