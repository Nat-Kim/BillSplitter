// Receipt scanning, client side: turn what the scanner read into a bill draft.
// The scanner (api/scan.ts) returns money as strings exactly as printed ("12.34");
// every amount goes through parseCents here, and any splitting uses allocate(),
// so no float ever touches money.
import { allocate, centsToInput, MAX_BILL_CENTS, parseCents } from '../lib/money';
import { newId, normalize, type BillDraft, type DraftItem } from './billDraft';

/** What the scanner returns. Shared with api/scan.ts, which asks the model for exactly this shape. */
export interface ScanResult {
  /** false when the photo isn't a receipt or can't be read. */
  readable: boolean;
  items: ScanItem[];
  /** One entry per printed tax line (e.g. GST and PST). */
  taxes: string[];
  /** Service charge / auto-gratuity added by the restaurant; "" if none. */
  serviceCharge: string;
  /** Discounts, comps and coupons, as positive amounts. */
  discounts: string[];
  /** A tip already written on the receipt; "" if none. Pre-fills step 3 as a custom $ tip. */
  tip: string;
  /** Printed subtotal; "" if none. */
  subtotal: string;
  /** Printed total; "" if none. */
  total: string;
}

export interface ScanItem {
  name: string;
  quantity: number;
  /** Price for the whole line (quantity × unit price), as printed. */
  lineTotal: string;
}

/** Lines with more than this many units stay as one item ("12× Wings") instead of 12 rows. */
export const MAX_EXPAND_QUANTITY = 10;
const MAX_SCANNED_NAME = 60;

export type ScanWarning =
  | 'unreadable-tax'
  | 'unreadable-service'
  | 'unreadable-discount'
  | 'unreadable-tip'
  | 'no-items';

export interface ScanOutcome {
  draft: BillDraft;
  warnings: ScanWarning[];
  /** How the scan compares with the printed total; null if no total was printed or readable. */
  totalCheck: TotalCheck | null;
  /** Tip written on the receipt, in cents, now set as the step 3 tip; null if there was none. */
  tipFromReceipt: number | null;
}

export interface TotalCheck {
  printed: number;
  /** items − discounts + taxes + service charge, in cents. */
  scanned: number;
  matches: boolean;
}

/**
 * Replace the draft's items and charges with what was scanned. People are kept; assignments
 * are cleared because the items are all new. A tip written on the receipt becomes the step 3
 * tip (custom $); otherwise the user's tip choice is kept.
 */
export function applyScan(draft: BillDraft, scan: ScanResult): ScanOutcome {
  const warnings: ScanWarning[] = [];
  const items = scan.items.flatMap(expandItem);
  if (items.length === 0) warnings.push('no-items');

  const tax = sumAmounts(scan.taxes);
  if (tax === null) warnings.push('unreadable-tax');
  const service = sumAmounts([scan.serviceCharge]);
  if (service === null) warnings.push('unreadable-service');
  const discount = sumAmounts(scan.discounts);
  if (discount === null) warnings.push('unreadable-discount');
  const tip = sumAmounts([scan.tip]);
  if (tip === null) warnings.push('unreadable-tip');
  const tipFromReceipt = tip !== null && tip > 0 ? tip : null;

  const next = normalize({
    ...draft,
    items,
    assignments: {},
    tax: amountField(tax),
    taxMode: 'amount',
    taxPercent: '',
    serviceCharge: amountField(service),
    discount: amountField(discount),
    receiptSubtotal: parseCents(scan.subtotal, MAX_BILL_CENTS) === null ? '' : scan.subtotal.trim(),
    ...(tipFromReceipt !== null && { tipChoice: 'customAmount', tipAmount: centsToInput(tipFromReceipt) }),
    step: 1,
  });

  return {
    draft: next,
    warnings,
    totalCheck: checkTotal(scan, items, { tax, service, discount }),
    tipFromReceipt,
  };
}

/** "2 × Beer $14.00" → two "Beer" rows of 7.00; uneven splits use allocate() so they sum exactly. */
export function expandItem(item: ScanItem): DraftItem[] {
  const name = item.name.trim().replace(/\s+/g, ' ').slice(0, MAX_SCANNED_NAME);
  const price = item.lineTotal.trim();
  const qty = item.quantity;
  const cents = parseCents(price);

  if (!Number.isInteger(qty) || qty <= 1 || cents === null) {
    // Single item, or a price we can't read: keep it as one row. A bad price stays as
    // printed so the normal "invalid price" error points the user at it.
    return [{ id: newId(), name: qty > 1 && Number.isInteger(qty) ? `${qty}× ${name}` : name, price }];
  }
  if (qty > MAX_EXPAND_QUANTITY) {
    return [{ id: newId(), name: `${qty}× ${name}`, price: centsToInput(cents) }];
  }
  return allocate(cents, Array.from({ length: qty }, () => 1)).map((part) => ({
    id: newId(),
    name,
    price: centsToInput(part),
  }));
}

function checkTotal(
  scan: ScanResult,
  items: DraftItem[],
  charges: { tax: number | null; service: number | null; discount: number | null },
): TotalCheck | null {
  const printed = parseCents(scan.total, MAX_BILL_CENTS);
  if (printed === null || charges.tax === null || charges.service === null || charges.discount === null) {
    return null;
  }
  let itemSum = 0;
  for (const item of items) {
    const cents = parseCents(item.price);
    if (cents === null) return null; // can't compare until the user fixes that price
    itemSum += cents;
  }
  const scanned = itemSum - charges.discount + charges.tax + charges.service;
  // Some receipts print the total with the tip already added.
  const tip = parseCents(scan.tip, MAX_BILL_CENTS);
  const matches = printed === scanned || (tip !== null && printed === scanned + tip);
  return { printed, scanned, matches };
}

/** Sum amounts in cents. Blank entries are skipped ([] → 0); any unreadable entry → null. */
function sumAmounts(amounts: string[]): number | null {
  let total = 0;
  for (const amount of amounts) {
    if (amount.trim() === '') continue;
    const cents = parseCents(amount, MAX_BILL_CENTS);
    if (cents === null) return null;
    total += cents;
  }
  return total <= MAX_BILL_CENTS ? total : null;
}

/** 0 or unreadable → empty field (the user fills it in); otherwise "12.34". */
const amountField = (cents: number | null) => (cents === null || cents === 0 ? '' : centsToInput(cents));
