/**
 * Split `total` cents across recipients in proportion to `weights`, so that
 * the parts always sum exactly to `total`. See CALCULATIONS.md "allocation rule".
 *
 * - Each part starts at floor(total * w / W).
 * - Leftover cents go one each to the largest remainders.
 * - Ties go to the recipient with the lower index (earlier in the people list).
 * - If every weight is 0, every part is 0 (callers must handle total > 0 there).
 */
export function allocate(total: number, weights: readonly number[]): number[] {
  assertCents(total, 'total');
  weights.forEach((w, i) => assertCents(w, `weights[${i}]`));

  const W = weights.reduce((a, b) => a + b, 0);
  if (W === 0) return weights.map(() => 0);
  if (!Number.isSafeInteger(total * W)) {
    throw new RangeError('allocate: amounts too large for exact integer math');
  }

  const parts = weights.map((w) => Math.floor((total * w) / W));
  const leftover = total - parts.reduce((a, b) => a + b, 0);

  const byRemainder = weights
    .map((w, index) => ({ index, remainder: (total * w) % W }))
    .sort((a, b) => b.remainder - a.remainder || a.index - b.index);

  for (let k = 0; k < leftover; k++) {
    parts[byRemainder[k]!.index]! += 1;
  }
  return parts;
}

/** Throws unless `value` is a non-negative safe integer (a valid cents amount). */
export function assertCents(value: number, label = 'amount'): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${label} must be a non-negative integer number of cents, got ${value}`);
  }
}
