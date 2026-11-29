// Step 2 derived state: turns the draft into a calculation-module Bill and reports
// who has what. All money math is delegated to src/lib/money.
import { allocate, formatCents, itemSubtotals, splitBill, type Bill, type Item, type SplitResult, type Tip } from '../lib/money';
import { canContinue as billComplete, cleanName, isBlank, MAX_PEOPLE, MIN_PEOPLE, type BillDraft, type DraftSummary } from './billDraft';

export interface BillLine {
  id: string;
  label: string; // name, or "Item 3" if unnamed
  cents: number;
  /** Person ids, in people-list order. */
  assignedTo: string[];
  needsSomeone: boolean;
}

export interface AssignSummary {
  lines: BillLine[];
  unassignedCount: number;
  /** Each person's share of the items so far, by person id. */
  subtotals: Record<string, number>;
  /** Everyone's totals with discount/tax/service but no tip; null until step 2 is complete. */
  beforeTip: SplitResult | null;
  canContinue: boolean;
  /** Why Next is blocked, for the footer. */
  blocker: string | null;
}

export const EVERYTHING_ID = '__everything__';

/** Valid, non-blank items from step 1 with their assignments. */
export function billLines(draft: BillDraft, summary: DraftSummary): BillLine[] {
  const order = new Map(draft.people.map((p, i) => [p.id, i]));
  const everyone = draft.people.map((p) => p.id);
  const lines: BillLine[] = [];
  let n = 0;
  for (const item of draft.items) {
    if (isBlank(item)) continue;
    n += 1;
    const cents = summary.itemCents[item.id];
    if (cents === null || cents === undefined) continue;
    const assignedTo = draft.splitEvenly
      ? everyone
      : [...new Set(draft.assignments[item.id] ?? [])]
          .filter((id) => order.has(id))
          .sort((a, b) => order.get(a)! - order.get(b)!);
    lines.push({
      id: item.id,
      label: item.name.trim() || `Item ${n}`,
      cents,
      assignedTo,
      needsSomeone: !draft.splitEvenly && cents > 0 && assignedTo.length === 0,
    });
  }
  return lines;
}

/**
 * Build the Bill for the calculation module.
 * - "Just split evenly": the whole subtotal becomes one item shared by everyone, so
 *   nobody pays more than 1¢ extra (splitting item by item could stack pennies).
 * - A $0 item nobody claimed is given to everyone (it changes nothing).
 */
export function draftToBill(draft: BillDraft, summary: DraftSummary, tip: Tip): Bill {
  const everyone = draft.people.map((p) => p.id);
  const lines = billLines(draft, summary);
  const items: Item[] = draft.splitEvenly
    ? [{ id: EVERYTHING_ID, name: 'Everything', priceCents: summary.subtotal, assignedTo: everyone }]
    : lines.map((l) => ({
        id: l.id,
        name: l.label,
        priceCents: l.cents,
        assignedTo: l.assignedTo.length === 0 && l.cents === 0 ? everyone : l.assignedTo,
      }));
  return {
    people: draft.people.map(({ id, name }) => ({ id, name })),
    items,
    discountCents: summary.discount,
    taxCents: summary.tax,
    serviceChargeCents: summary.serviceCharge,
    tip,
  };
}

export function summarizeAssignments(draft: BillDraft, summary: DraftSummary): AssignSummary {
  const lines = billLines(draft, summary);
  const unassignedCount = lines.filter((l) => l.needsSomeone).length;
  const bill = draftToBill(draft, summary, { kind: 'amount', cents: 0 });
  const shares = itemSubtotals(bill.people, bill.items);
  const subtotals = Object.fromEntries(draft.people.map((p, i) => [p.id, shares[i]!]));

  let blocker: string | null = null;
  if (!billComplete(summary)) blocker = 'Finish the bill first';
  else if (draft.people.length < MIN_PEOPLE)
    blocker = draft.people.length === 0 ? 'Add at least 2 people' : 'Add 1 more person';
  else if (unassignedCount > 0) blocker = unassignedCount === 1 ? '1 item needs someone' : `${unassignedCount} items need someone`;

  const canContinue = blocker === null;
  return {
    lines,
    unassignedCount,
    subtotals,
    beforeTip: canContinue ? splitBill(bill) : null,
    canContinue,
    blocker,
  };
}

/** Error for a name being added (or renamed, with exceptId), or null if fine. */
export function validatePersonName(draft: BillDraft, name: string, exceptId?: string): string | null {
  const clean = cleanName(name);
  if (!clean) return 'Enter a name';
  if (!exceptId && draft.people.length >= MAX_PEOPLE) return `Up to ${MAX_PEOPLE} people`;
  const taken = draft.people.find((p) => p.id !== exceptId && p.name.toLocaleLowerCase() === clean.toLocaleLowerCase());
  return taken ? `${taken.name} is already added` : null;
}

/** "$7.50 each", or "$4.34 / $4.33" when pennies don't divide evenly. */
export function shareText(cents: number, ways: number): string {
  if (ways <= 0) return '';
  if (ways === 1) return formatCents(cents);
  const parts = allocate(cents, Array.from({ length: ways }, () => 1));
  const hi = parts[0]!;
  const lo = parts[parts.length - 1]!;
  return hi === lo ? `${formatCents(hi)} each` : `${formatCents(hi)} / ${formatCents(lo)}`;
}

/** Up to 2 initials: "Ana Lee" → "AL", "bob" → "B". */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? [words[0]!, words[words.length - 1]!] : words;
  return letters.map((w) => [...w][0]!.toLocaleUpperCase()).join('');
}
