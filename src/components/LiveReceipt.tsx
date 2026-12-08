// Desktop-only read-only receipts that mirror the panel on the left (steps 1 and 2).
import { formatCents, formatPercent } from '../lib/money';
import type { AssignSummary } from '../state/assign';
import { isBlank, type BillDraft, type DraftSummary } from '../state/billDraft';
import { Avatar, AvatarStack } from './Avatar';
import { Paper, plain, ReceiptHeader, ReceiptLine, Rule, usePrintedAt } from './Receipt';

const TILT = 0.6;

/** SUBTOTAL / DISCOUNT / TAX / SERVICE lines shared by both receipts. */
function Charges({ summary }: { summary: DraftSummary }) {
  return (
    <div className="rgroup rgroup--muted">
      <ReceiptLine label="Subtotal" amount={plain(summary.subtotal)} />
      {summary.discount > 0 && <ReceiptLine label="Discount" amount={plain(-summary.discount)} />}
      {summary.tax > 0 && (
        <ReceiptLine label={summary.taxRate ? `Tax ${formatPercent(summary.taxRate)}` : 'Tax'} amount={plain(summary.tax)} />
      )}
      {summary.serviceCharge > 0 && <ReceiptLine label="Service" amount={plain(summary.serviceCharge)} />}
    </div>
  );
}

export function BillReceipt({ draft, summary, focusedId }: { draft: BillDraft; summary: DraftSummary; focusedId: string | null }) {
  const printedAt = usePrintedAt();
  const items = draft.items.filter((it) => !isBlank(it));

  return (
    <Paper label="Live receipt" tilt={TILT}>
      <ReceiptHeader meta={`Bill · ${printedAt}`} />
      <Rule />
      {items.length === 0 ? (
        <p className="rnote">Items print here as you type.</p>
      ) : (
        <div className="rgroup">
          {items.map((it, i) => {
            const cents = summary.itemCents[it.id];
            return (
              <ReceiptLine
                key={it.id}
                className={it.id === focusedId ? 'is-focus' : ''}
                label={it.name.trim() || `Item ${i + 1}`}
                amount={cents == null ? '--.--' : plain(cents)}
              />
            );
          })}
        </div>
      )}
      <Rule />
      <Charges summary={summary} />
      <Rule double />
      <ReceiptLine className="rline--total" label="Total" amount={formatCents(summary.totalBeforeTip)} />
      <Rule />
      <div className="rgroup rgroup--faint">
        <ReceiptLine label="Split between" amount="Step 2" />
        <ReceiptLine label="Tip" amount="Step 3" />
      </div>
      <p className="rfoot">Split fairly · to the cent</p>
    </Paper>
  );
}

export function AssignReceipt(props: { draft: BillDraft; summary: DraftSummary; assign: AssignSummary }) {
  const { draft, summary, assign } = props;
  const printedAt = usePrintedAt();
  const byId = new Map(draft.people.map((p) => [p.id, p]));
  const shares = new Map((assign.beforeTip?.shares ?? []).map((s) => [s.personId, s.total]));
  const n = draft.people.length;
  // Before anyone is added, items aren't "missing" anyone yet: print them plainly.
  const flagMissing = !draft.splitEvenly && n > 0;

  return (
    <Paper label="Live receipt" tilt={TILT}>
      <ReceiptHeader meta={`Bill · ${n} ${n === 1 ? 'person' : 'people'} · ${printedAt}`} />
      <Rule />
      <div className="rgroup">
        {assign.lines.map((line) => {
          const people = line.assignedTo.map((id) => byId.get(id)).filter((p) => p !== undefined);
          const lead = draft.splitEvenly || n === 0 ? undefined : line.needsSomeone ? (
            <span className="stamp-missing" aria-hidden="true">
              ?
            </span>
          ) : (
            <span className="rline__stamps">
              <AvatarStack people={people} max={3} />
            </span>
          );
          return (
            <div key={line.id} className={line.needsSomeone && flagMissing ? 'is-problem' : ''}>
              <ReceiptLine lead={lead} label={line.label} amount={plain(line.cents)} />
              {line.needsSomeone && flagMissing && <p className="rline__problem">** Needs someone **</p>}
            </div>
          );
        })}
      </div>
      <Rule />
      <Charges summary={summary} />
      <Rule double />
      <ReceiptLine className="rline--total" label="Before tip" amount={formatCents(summary.totalBeforeTip)} />
      <Rule />
      <p className="rlabel">{draft.splitEvenly ? 'Per person · split evenly' : 'Per person'}</p>
      {n === 0 ? (
        <p className="rnote">Add people to see their share.</p>
      ) : (
        <div className="rgroup">
          {draft.people.map((p) => {
            const total = shares.get(p.id);
            return (
              <ReceiptLine
                key={p.id}
                lead={<Avatar person={p} size="sm" />}
                label={p.name}
                amount={total === undefined ? '--.--' : plain(total)}
              />
            );
          })}
        </div>
      )}
      <p className="rfoot">{assign.beforeTip ? 'Next: pick a tip' : 'Prints when every item has someone'}</p>
    </Paper>
  );
}
