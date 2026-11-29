// Step 3 derived state: the tip from what the user picked, the final split, and the
// text summary for group chats. All money math is delegated to src/lib/money.
import {
  formatCents,
  itemBreakdown,
  MAX_BILL_CENTS,
  parseCents,
  splitBill,
  type ItemShare,
  type SplitResult,
  type Tip,
} from '../lib/money';
import { draftToBill } from './assign';
import type { BillDraft, DraftSummary } from './billDraft';

export const TIP_PRESETS = ['15', '18', '20', '25'] as const;

export interface TipState {
  tip: Tip;
  /** The percent in use (presets / custom %), or null for a dollar tip. */
  percent: number | null;
  error: string | null;
}

/** Read the tip from the draft. Blank custom fields mean no tip; bad ones flag an error and tip $0. */
export function tipFromDraft(draft: BillDraft): TipState {
  const base = draft.tipBase;
  switch (draft.tipChoice) {
    case 'customPercent': {
      const text = draft.tipPercent.trim();
      if (text === '') return { tip: { kind: 'percent', percent: 0, base }, percent: 0, error: null };
      const m = /^(\d{1,3})\s*%?$/.exec(text);
      const pct = m ? Number(m[1]) : NaN;
      if (!(pct >= 0 && pct <= 100)) {
        return { tip: { kind: 'amount', cents: 0 }, percent: null, error: 'Use a whole number from 0 to 100' };
      }
      return { tip: { kind: 'percent', percent: pct, base }, percent: pct, error: null };
    }
    case 'customAmount': {
      if (draft.tipAmount.trim() === '') return { tip: { kind: 'amount', cents: 0 }, percent: null, error: null };
      const cents = parseCents(draft.tipAmount, MAX_BILL_CENTS);
      if (cents === null) return { tip: { kind: 'amount', cents: 0 }, percent: null, error: 'Enter an amount like 20.00' };
      return { tip: { kind: 'amount', cents }, percent: null, error: null };
    }
    default: {
      const pct = Number(draft.tipChoice);
      return { tip: { kind: 'percent', percent: pct, base }, percent: pct, error: null };
    }
  }
}

export interface Results {
  result: SplitResult;
  /** Per person (same order as result.shares): their share of each item. */
  items: ItemShare[][];
  tip: TipState;
  /** What a percent tip was calculated on (cents). */
  tipBaseCents: number;
  /** Sum of everyone's totals; always equals result.total (checked, and shown to the user). */
  sumOfTotals: number;
}

/** Final split. Call only once step 2 is complete. */
export function computeResults(draft: BillDraft, summary: DraftSummary): Results {
  const tip = tipFromDraft(draft);
  const bill = draftToBill(draft, summary, tip.tip);
  const result = splitBill(bill);
  return {
    result,
    items: itemBreakdown(bill.people, bill.items),
    tip,
    tipBaseCents: result.net + (draft.tipBase === 'postTax' ? result.tax : 0),
    sumOfTotals: result.shares.reduce((a, s) => a + s.total, 0),
  };
}

/** Plain-text summary for pasting into a group chat. */
export function summaryText(draft: BillDraft, r: Results): string {
  const { result } = r;
  const names = new Map(draft.people.map((p) => [p.id, p.name]));
  const lines = [`Bill split — ${formatCents(result.total)} total`, ''];
  for (const s of result.shares) lines.push(`• ${names.get(s.personId)}: ${formatCents(s.total)}`);

  const parts = [`items ${formatCents(result.subtotal)}`];
  if (result.discount) parts.push(`discount −${formatCents(result.discount)}`);
  if (result.tax) parts.push(`tax ${formatCents(result.tax)}`);
  if (result.serviceCharge) parts.push(`service ${formatCents(result.serviceCharge)}`);
  if (result.tip) {
    const pct = r.tip.percent !== null ? ` (${r.tip.percent}%${draft.tipBase === 'postTax' ? ' after tax' : ''})` : '';
    parts.push(`tip ${formatCents(result.tip)}${pct}`);
  }
  lines.push('', capitalize(parts.join(' + ')), 'Split with SplitIt');
  return lines.join('\n');
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
