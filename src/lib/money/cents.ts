/** Largest price accepted for one item: $10,000.00 (SPEC.md). */
export const MAX_ITEM_CENTS = 1_000_000;
/** Largest bill-level amount (tax, service charge, discount, receipt subtotal): $100,000.00. */
export const MAX_BILL_CENTS = 10_000_000;

// Optional "$", then either plain digits or comma-grouped thousands ("1,234,567"),
// then an optional "." with up to 2 decimals.
const MONEY_PATTERN = /^\$?\s*(\d{1,3}(?:,\d{3})+|\d*)(?:\.(\d{0,2}))?$/;

/**
 * Parse user input like "12", "12.3", "$12.34", "1,234.56", ".5" into integer cents.
 * Commas are only accepted as thousands separators in groups of 3 ("12,50" is rejected
 * as ambiguous). Returns null for anything invalid: empty, negative, letters,
 * >2 decimals, over max. Never goes through floating point.
 */
export function parseCents(input: string, max: number = MAX_ITEM_CENTS): number | null {
  const match = MONEY_PATTERN.exec(input.trim());
  if (!match) return null;
  const dollars = (match[1] ?? '').replace(/,/g, '');
  const fraction = match[2];
  if (dollars === '' && (fraction === undefined || fraction === '')) return null;

  const cents = Number(dollars || '0') * 100 + Number((fraction ?? '').padEnd(2, '0'));
  if (!Number.isSafeInteger(cents) || cents > max) return null;
  return cents;
}

/** Format integer cents as "$1,234.56"; negatives as "-$6.00". */
export function formatCents(cents: number): string {
  return formatCentsPlain(cents, true);
}

/** Format integer cents without "$" or commas, for putting back into an input: "1234.56". */
export function centsToInput(cents: number): string {
  return formatCentsPlain(cents, false);
}

function formatCentsPlain(cents: number, pretty: boolean): string {
  if (!Number.isSafeInteger(cents)) throw new RangeError(`not integer cents: ${cents}`);
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  const whole = Math.floor(abs / 100);
  const rest = String(abs % 100).padStart(2, '0');
  return pretty ? `${sign}$${whole.toLocaleString('en-US')}.${rest}` : `${sign}${whole}.${rest}`;
}
