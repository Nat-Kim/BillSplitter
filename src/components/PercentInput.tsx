import type { InputHTMLAttributes } from 'react';
import { formatPercent, parsePercent } from '../lib/money';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> & {
  value: string;
  onValueChange: (value: string) => void;
  invalid?: boolean;
};

/** Rate input with a "%" suffix and a decimal keypad. Tidies on blur ("13.50%" → "13.5"). */
export function PercentInput({ value, onValueChange, invalid, onBlur, className, ...rest }: Props) {
  return (
    <span className={`money money--percent ${invalid ? 'is-invalid' : ''} ${className ?? ''}`}>
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        spellCheck={false}
        placeholder="13"
        {...rest}
        value={value}
        aria-invalid={invalid || undefined}
        onChange={(e) => onValueChange(e.target.value)}
        onBlur={(e) => {
          const rate = value.trim() === '' ? null : parsePercent(value);
          if (rate !== null) {
            const tidy = formatPercent(rate).slice(0, -1); // drop "%" — the suffix shows it
            if (tidy !== value) onValueChange(tidy);
          }
          onBlur?.(e);
        }}
      />
      <span className="money__suffix" aria-hidden="true">
        %
      </span>
    </span>
  );
}
