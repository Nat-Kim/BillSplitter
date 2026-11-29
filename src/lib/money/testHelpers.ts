import type { Bill, SplitResult, Tip } from './splitBill';

/** Compact bill builder for tests: people are referenced by name (used as id). */
export function makeBill(opts: {
  people: string[];
  items: [name: string, priceCents: number, assignedTo: string[]][];
  discountCents?: number;
  taxCents?: number;
  serviceChargeCents?: number;
  tip?: Tip;
}): Bill {
  return {
    people: opts.people.map((name) => ({ id: name, name })),
    items: opts.items.map(([name, priceCents, assignedTo], i) => ({
      id: `item${i + 1}`,
      name,
      priceCents,
      assignedTo,
    })),
    discountCents: opts.discountCents ?? 0,
    taxCents: opts.taxCents ?? 0,
    serviceChargeCents: opts.serviceChargeCents ?? 0,
    tip: opts.tip ?? { kind: 'percent', percent: 0 },
  };
}

/** Per-person { total, ... } keyed by person id, for readable assertions. */
export function byPerson(result: SplitResult) {
  return Object.fromEntries(
    result.shares.map(({ personId, ...rest }) => [personId, rest]),
  );
}

/** Small deterministic PRNG (mulberry32) so randomized tests are reproducible. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
