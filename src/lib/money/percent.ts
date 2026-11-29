// Tax rates as integers: "milli-percent" (thousandths of a percent), so 13% = 13000
// and Québec's 14.975% = 14975. No floats anywhere.
import { assertCents } from './allocate';

/** Highest rate accepted: 100%. */
export const MAX_RATE_MILLI = 100_000;

const RATE_PATTERN = /^(\d*)(?:\.(\d{0,3}))?\s*%?$/;

/**
 * Parse "13", "13.5", "14.975", "13%", ".5" into milli-percent.
 * Returns null for empty, negative, letters, >3 decimals, commas, or over 100%.
 */
export function parsePercent(input: string): number | null {
  const match = RATE_PATTERN.exec(input.trim());
  if (!match) return null;
  const [, whole = '', fraction] = match;
  if (whole === '' && (fraction === undefined || fraction === '')) return null;
  const milli = Number(whole || '0') * 1000 + Number((fraction ?? '').padEnd(3, '0'));
  return Number.isSafeInteger(milli) && milli <= MAX_RATE_MILLI ? milli : null;
}

/**
 * Tax on `baseCents` at `rateMilli`, rounded half up to the cent (same rule as tips):
 * floor((base × rate + 50,000) / 100,000). 13% of $98.50 = $12.805 → $12.81.
 */
export function taxFromPercent(baseCents: number, rateMilli: number): number {
  assertCents(baseCents, 'tax base');
  assertCents(rateMilli, 'tax rate');
  const scaled = baseCents * rateMilli;
  if (!Number.isSafeInteger(scaled)) throw new RangeError('taxFromPercent: amount too large');
  return Math.floor((scaled + 50_000) / 100_000);
}

/** 13000 → "13%", 14975 → "14.975%", 13500 → "13.5%". */
export function formatPercent(rateMilli: number): string {
  const whole = Math.floor(rateMilli / 1000);
  const frac = String(rateMilli % 1000).padStart(3, '0').replace(/0+$/, '');
  return `${whole}${frac ? `.${frac}` : ''}%`;
}
