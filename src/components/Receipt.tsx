import { useState, type CSSProperties, type ReactNode } from 'react';
import { formatCents } from '../lib/money';

/** Receipt-style amount: "1,234.56" (no "$"), "−5.00" for negatives. */
export const plain = (cents: number) => formatCents(cents).replace('$', '').replace('-', '−');

const stampNow = () =>
  new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(
    new Date(),
  );

/** The moment the receipt was "printed" (fixed for the component's lifetime). */
export function usePrintedAt(): string {
  const [stamp] = useState(stampNow);
  return stamp;
}

/**
 * A paper slip with torn edges. Always the light palette, whatever the theme.
 * `tilt` rotates it a little, like paper dropped on a table.
 */
export function Paper(props: { label?: string; labelledBy?: string; tilt?: number; className?: string; children: ReactNode }) {
  const { label, labelledBy, tilt = 0, className = '', children } = props;
  return (
    <div className={`paper-wrap ${className}`} style={{ '--tilt': `${tilt}deg` } as CSSProperties}>
      <section className="paper" aria-label={label} aria-labelledby={labelledBy}>
        {children}
      </section>
    </div>
  );
}

/** Centered "SPLITIT" + a muted meta line. */
export function ReceiptHeader({ meta }: { meta: string }) {
  return (
    <header className="rhead">
      <p className="rhead__brand">SplitIt</p>
      <p className="rhead__meta">{meta}</p>
    </header>
  );
}

/** One receipt line: [lead] LABEL ········ AMOUNT */
export function ReceiptLine(props: { label: ReactNode; amount: ReactNode; lead?: ReactNode; className?: string }) {
  const { label, amount, lead, className = '' } = props;
  return (
    <div className={`rline ${className}`}>
      {lead}
      <span className="rline__label">{label}</span>
      <span className="leader" aria-hidden="true" />
      <span className="rline__amount">{amount}</span>
    </div>
  );
}

export function Rule({ double }: { double?: boolean }) {
  return <hr className={`rule ${double ? 'rule--double' : ''}`} />;
}
