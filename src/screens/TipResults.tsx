import { useEffect, useMemo, useRef, useState, type Dispatch, type KeyboardEvent, type ReactNode } from 'react';
import { ActionBar, BarAmount, PanelFooter } from '../components/ActionBar';
import { Avatar } from '../components/Avatar';
import { Icon } from '../components/Icon';
import { haptic } from '../components/motion';
import { MoneyInput } from '../components/MoneyInput';
import { PercentInput } from '../components/PercentInput';
import { useIsWide } from '../components/useIsWide';
import { Paper, plain, ReceiptLine, Rule } from '../components/Receipt';
import { formatCents, MAX_BILL_CENTS, type ItemShare, type PersonShare, type SplitResult } from '../lib/money';
import { canWebShare, copyText, webShare } from '../lib/share';
import { SUPPORT_URL } from '../lib/support';
import type { BillDraft, DraftAction, DraftPerson, DraftSummary, TipFields } from '../state/billDraft';
import { computeResults, personSlipText, summaryText, TIP_PRESETS } from '../state/results';

interface Props {
  draft: BillDraft;
  summary: DraftSummary;
  dispatch: Dispatch<DraftAction>;
  onBack: () => void;
  onNewBill: () => void;
}

type CopyState = 'idle' | 'copied' | 'failed';

/** How much each desktop slip is rotated, cycling: paper dropped on a table. */
const SLIP_TILTS = [-1.2, 0.8, -0.4, 1, -0.7, 0.5];

const printedAt = () =>
  new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date());

export function TipResults({ draft, summary, dispatch, onBack, onNewBill }: Props) {
  const r = useMemo(() => computeResults(draft, summary), [draft, summary]);
  const { result } = r;
  const text = useMemo(() => summaryText(draft, r), [draft, r]);
  const byId = new Map(draft.people.map((p) => [p.id, p]));
  const itemCount = Object.values(summary.itemCents).filter((c) => c !== null).length;

  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [copyState, setCopyState] = useState<CopyState>('idle');
  const [showPreview, setShowPreview] = useState(false);
  const [slipCopy, setSlipCopy] = useState<{ personId: string; ok: boolean } | null>(null);
  const shareable = useMemo(canWebShare, []);
  const wide = useIsWide();
  const stamp = useMemo(printedAt, []);

  // Reset the "Copied!" label after a moment.
  useEffect(() => {
    if (copyState === 'idle') return;
    const t = window.setTimeout(() => setCopyState('idle'), 2500);
    return () => window.clearTimeout(t);
  }, [copyState]);

  useEffect(() => {
    if (!slipCopy) return;
    const t = window.setTimeout(() => setSlipCopy(null), 2500);
    return () => window.clearTimeout(t);
  }, [slipCopy]);

  const isCustom = draft.tipChoice === 'customPercent' || draft.tipChoice === 'customAmount';
  const isPercent = r.tip.percent !== null;
  const postTax = draft.tipBase === 'postTax';
  const setTip = (patch: Partial<TipFields>) => dispatch({ type: 'setTip', patch });

  const copy = async () => {
    const ok = await copyText(text);
    if (ok) haptic();
    setCopyState(ok ? 'copied' : 'failed');
    if (!ok) setShowPreview(true); // let them copy it by hand
  };

  const copySlip = async (index: number, personId: string) => {
    const ok = await copyText(personSlipText(draft, r, index));
    if (ok) haptic();
    setSlipCopy({ personId, ok });
  };

  const slipLabel = (person: DraftPerson) =>
    slipCopy?.personId === person.id ? (slipCopy.ok ? 'Copied!' : "Couldn't copy") : `Copy ${person.name}'s slip`;
  const slipIcon = (person: DraftPerson) => (slipCopy?.personId === person.id && slipCopy.ok ? 'check' : 'copy');

  const share = async () => {
    const outcome = await webShare({ title: 'Bill split', text });
    if (outcome === 'failed') await copy();
  };

  const newBill = () => {
    if (window.confirm('Start a new bill? This clears the items, people and tip.')) onNewBill();
  };

  const toggle = (id: string) =>
    setExpanded((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const copyLabel = copyState === 'copied' ? 'Copied!' : copyState === 'failed' ? "Couldn't copy" : 'Copy summary';
  const copyIcon = copyState === 'copied' ? 'check' : 'copy';

  const footer = (
    <>
      <div className="action-bar__sum">
        <span className="action-bar__label">Bill total</span>
        <BarAmount cents={result.total} />
      </div>
      {shareable ? (
        <button type="button" className="btn btn--primary" onClick={share}>
          <Icon name="share" /> Share
        </button>
      ) : (
        <button type="button" className="btn btn--primary" onClick={copy} aria-live="polite">
          <Icon name={copyIcon} /> {copyLabel}
        </button>
      )}
    </>
  );

  return (
    <>
      <div className="layout layout--results">
        <main className="screen sheet">
          <button type="button" className="text-btn text-btn--muted back-link" onClick={onBack}>
            <Icon name="arrowLeft" size={18} /> Edit people
          </button>
          <h1 className="screen__title" tabIndex={-1}>Here's the split</h1>

          {/* ---- Tip ---- */}
          <section className="card" aria-labelledby="tip-heading">
            <div className="card__head">
              <h2 id="tip-heading" className="card__title">
                Tip
              </h2>
              <span className="card__meta card__meta--strong">{formatCents(result.tip)}</span>
            </div>

            <RadioSeg
              className="seg--5"
              label="Tip amount"
              options={[
                ...TIP_PRESETS.map((p) => ({
                  key: String(p),
                  label: `${p}%`,
                  on: draft.tipChoice === p,
                  select: () => setTip({ tipChoice: p }),
                })),
                {
                  key: 'custom',
                  label: 'Custom',
                  on: isCustom,
                  select: (how: SelectedBy) => {
                    if (!isCustom) setTip({ tipChoice: draft.tipAmount ? 'customAmount' : 'customPercent' });
                    // A tap on Custom means "let me type one": go to the field. Arrow keys stay in the group.
                    if (how === 'click') requestAnimationFrame(() => document.getElementById('tip-custom')?.focus());
                  },
                },
              ]}
            />

            {isCustom && (
              <div className="tip-custom">
                <RadioSeg
                  className="seg--2"
                  label="Custom tip as"
                  options={[
                    {
                      key: 'percent',
                      label: '%',
                      ariaLabel: 'Percent',
                      on: draft.tipChoice === 'customPercent',
                      select: () => setTip({ tipChoice: 'customPercent' }),
                    },
                    {
                      key: 'amount',
                      label: '$',
                      ariaLabel: 'Dollar amount',
                      on: draft.tipChoice === 'customAmount',
                      select: () => setTip({ tipChoice: 'customAmount' }),
                    },
                  ]}
                />
                {draft.tipChoice === 'customPercent' ? (
                  <PercentInput
                    id="tip-custom"
                    className="tip-custom__input"
                    value={draft.tipPercent}
                    placeholder="22"
                    aria-label="Custom tip percent"
                    invalid={!!r.tip.error}
                    aria-describedby={r.tip.error ? 'tip-error' : undefined}
                    enterKeyHint="done"
                    onValueChange={(v) => setTip({ tipPercent: v })}
                  />
                ) : (
                  <MoneyInput
                    id="tip-custom"
                    className="tip-custom__input"
                    value={draft.tipAmount}
                    max={MAX_BILL_CENTS}
                    aria-label="Custom tip amount"
                    invalid={!!r.tip.error}
                    aria-describedby={r.tip.error ? 'tip-error' : undefined}
                    enterKeyHint="done"
                    onValueChange={(v) => setTip({ tipAmount: v })}
                  />
                )}
              </div>
            )}
            {r.tip.error && (
              <p id="tip-error" className="field-error" role="alert">
                <Icon name="alert" size={14} /> {r.tip.error}
              </p>
            )}

            {isPercent ? (
              <div className="tip-line">
                <span className="tip-line__text">
                  {r.tip.percent}% of {formatCents(r.tipBaseCents)} {postTax ? 'after tax' : 'before tax'}
                </span>
                <button type="button" className="inline-btn" onClick={() => setTip({ tipBase: postTax ? 'preTax' : 'postTax' })}>
                  {postTax ? 'Tip before tax' : 'Tip after tax'}
                </button>
              </div>
            ) : (
              <p className="tip-line__text tip-line--solo">A fixed amount, shared by what each person ordered</p>
            )}

            {result.serviceCharge > 0 && result.tip > 0 && (
              <div className="check check--warn service-warning" role="note">
                <Icon name="alert" size={16} />
                <span>
                  This receipt already includes a {formatCents(result.serviceCharge)} service charge. You might be tipping
                  twice.
                  <button
                    type="button"
                    className="inline-btn"
                    onClick={() => setTip({ tipChoice: 'customAmount', tipAmount: '0.00' })}
                  >
                    Remove tip
                  </button>
                </span>
              </div>
            )}
          </section>

          {/* ---- The slip (phones; desktop shows one slip per person instead) ---- */}
          <section className="card slip only-narrow" aria-labelledby="slip-title">
            <header className="slip__head">
              <h2 id="slip-title" className="slip__title">
                Each person pays
              </h2>
              <p className="slip__meta">
                <span className="nowrap">{stamp}</span> ·{' '}
                <span className="nowrap">
                  {draft.people.length} people · {itemCount} {itemCount === 1 ? 'item' : 'items'}
                </span>
              </p>
            </header>

            <ul className="payers">
              {result.shares.map((share, i) => {
                const person = byId.get(share.personId)!;
                const open = expanded.has(person.id);
                return (
                  <li key={person.id} className={`payer ${open ? 'is-open' : ''}`}>
                    <button
                      type="button"
                      className="payer__row"
                      aria-expanded={open}
                      aria-controls={`breakdown-${person.id}`}
                      onClick={() => toggle(person.id)}
                    >
                      <Avatar person={person} />
                      <span className="payer__name">{person.name}</span>
                      <span className="leader" aria-hidden="true" />
                      <span className="payer__total">{formatCents(share.total)}</span>
                      <span className="payer__chev" aria-hidden="true">
                        <Icon name="chevronDown" />
                      </span>
                    </button>
                    {open && (
                      <Breakdown id={`breakdown-${person.id}`} share={share} items={r.items[i]!} person={person}>
                        <button
                          type="button"
                          className="text-btn copy-slip"
                          aria-live="polite"
                          onClick={() => copySlip(i, person.id)}
                        >
                          <Icon name={slipIcon(person)} size={18} /> {slipLabel(person)}
                        </button>
                      </Breakdown>
                    )}
                  </li>
                );
              })}
            </ul>

            <footer className="slip__total">
              <div className="slip__total-row">
                <span className="slip__total-label">Total</span>
                <span className="leader" aria-hidden="true" />
                <span className="slip__total-amount">{formatCents(result.total)}</span>
              </div>
              <CheckLine sum={r.sumOfTotals} result={result} />
            </footer>
          </section>

          {/* ---- Bill summary (desktop panel) ---- */}
          <section className="card only-wide" aria-labelledby="sum-heading">
            <div className="card__head">
              <h2 id="sum-heading" className="card__title">
                Bill
              </h2>
            </div>
            <dl className="bill-sum">
              <SumRow label="Items" cents={result.subtotal} />
              {result.discount > 0 && <SumRow label="Discount" cents={-result.discount} />}
              {result.tax > 0 && <SumRow label="Tax" cents={result.tax} />}
              {result.serviceCharge > 0 && <SumRow label="Service charge" cents={result.serviceCharge} />}
              <SumRow label="Tip" cents={result.tip} />
              <SumRow label="Bill total" cents={result.total} total />
            </dl>
          </section>

          {wide && <PanelFooter>{footer}</PanelFooter>}

          {/* ---- After the slip ---- */}
          <div className="after-slip">
            {shareable && !wide && (
              <button type="button" className="btn btn--secondary" onClick={copy} aria-live="polite">
                <Icon name={copyIcon} /> {copyLabel}
              </button>
            )}
            <div className="after-slip__row">
              <button
                type="button"
                className="text-btn text-btn--muted"
                aria-expanded={showPreview}
                onClick={() => setShowPreview((v) => !v)}
              >
                {showPreview ? 'Hide summary' : 'Preview summary'}
              </button>
              <button type="button" className="text-btn text-btn--danger new-bill" onClick={newBill}>
                Start new bill
              </button>
            </div>
            {showPreview && (
              <pre className="summary-preview" aria-label="Summary text">
                {text}
              </pre>
            )}
            {SUPPORT_URL && (
              <p className="support-note">
                Saved you some math?{' '}
                <a className="support-note__link" href={SUPPORT_URL} target="_blank" rel="noreferrer">
                  Support DivvyIt<span className="sr-only"> (opens in a new tab)</span>
                </a>
              </p>
            )}
          </div>
        </main>

        {/* ---- Desktop: one torn-off slip per person ---- */}
        <section className="slips-col only-wide" aria-labelledby="slips-heading">
          <div className="slips-col__head">
            <h2 id="slips-heading" className="slips-col__title">
              Each person's slip
            </h2>
            <span className="slips-col__hint">Copy one to send it to that person</span>
          </div>
          <ul className="slips">
            {result.shares.map((share, i) => {
              const person = byId.get(share.personId)!;
              return (
                <li key={person.id} className="slips__item">
                  <PersonSlip person={person} share={share} items={r.items[i]!} tilt={SLIP_TILTS[i % SLIP_TILTS.length]!} />
                  <button type="button" className="text-btn copy-slip" aria-live="polite" onClick={() => copySlip(i, person.id)}>
                    <Icon name={slipIcon(person)} size={18} /> {slipLabel(person)}
                  </button>
                </li>
              );
            })}
          </ul>
          <p className={`proof ${r.sumOfTotals === result.total ? 'is-ok' : 'is-warn'}`} role="status">
            <span className="proof__sum">
              {result.shares.map((s) => plain(s.total)).join(' + ')} = <strong>{formatCents(r.sumOfTotals)}</strong>
            </span>
            <span className="proof__verdict">
              <Icon name={r.sumOfTotals === result.total ? 'check' : 'alert'} size={18} />
              {r.sumOfTotals === result.total ? 'Exactly the bill, to the cent' : `But the bill is ${formatCents(result.total)}`}
            </span>
          </p>
        </section>
      </div>

      {!wide && <ActionBar>{footer}</ActionBar>}
    </>
  );
}

type SelectedBy = 'click' | 'key';

interface SegOption {
  key: string;
  label: string;
  /** Spoken name, when the visible label is just a symbol. */
  ariaLabel?: string;
  on: boolean;
  select: (how: SelectedBy) => void;
}

/**
 * Segmented control that behaves like a radio group (WAI-ARIA pattern): one Tab stop, on the
 * selected option; arrow keys (and Home/End) move between options and select as they go.
 */
function RadioSeg({ label, options, className }: { label: string; options: SegOption[]; className: string }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const current = options.findIndex((o) => o.on);
  const tabStop = current === -1 ? 0 : current;

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const last = options.length - 1;
    const from = refs.current.findIndex((el) => el === document.activeElement);
    if (from === -1) return;
    let to: number;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') to = from === last ? 0 : from + 1;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') to = from === 0 ? last : from - 1;
    else if (e.key === 'Home') to = 0;
    else if (e.key === 'End') to = last;
    else return;
    e.preventDefault();
    refs.current[to]?.focus();
    options[to]?.select('key');
  };

  return (
    <div className={`seg ${className}`} role="radiogroup" aria-label={label} onKeyDown={onKeyDown}>
      {options.map((o, i) => (
        <button
          key={o.key}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="button"
          role="radio"
          aria-checked={o.on}
          aria-label={o.ariaLabel}
          tabIndex={i === tabStop ? 0 : -1}
          className={`seg__btn ${o.on ? 'is-on' : ''}`}
          onClick={() => o.select('click')}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Breakdown(props: { id: string; share: PersonShare; items: ItemShare[]; person: DraftPerson; children?: ReactNode }) {
  const { id, share, items, person, children } = props;
  return (
    <div id={id} className="breakdown">
      <dl className="breakdown__list" aria-label={`${person.name}'s breakdown`}>
      {items.length === 0 && <Row label="No items" cents={0} />}
      {items.map((it) => (
        <Row
          key={it.itemId}
          label={
            <>
              {it.name}
              {it.ways > 1 && <span className="breakdown__ways"> · split {it.ways} ways</span>}
            </>
          }
          cents={it.cents}
        />
      ))}
      {share.discount > 0 && <Row label="Discount" cents={-share.discount} extra />}
      {share.tax > 0 && <Row label="Tax" cents={share.tax} extra />}
      {share.serviceCharge > 0 && <Row label="Service charge" cents={share.serviceCharge} extra />}
      {share.tip > 0 && <Row label="Tip" cents={share.tip} extra />}
      <Row label="Total" cents={share.total} className="breakdown__row--total" />
      </dl>
      {children}
    </div>
  );
}

/** A torn-off slip for one person (desktop step 3). */
function PersonSlip(props: { person: DraftPerson; share: PersonShare; items: ItemShare[]; tilt: number }) {
  const { person, share, items, tilt } = props;
  return (
    <Paper label={`${person.name}'s slip`} tilt={tilt} className="stub">
      <p className="stub__head">
        <Avatar person={person} />
        <span className="stub__name">{person.name}</span>
      </p>
      <Rule />
      <div className="rgroup">
        {items.length === 0 && <ReceiptLine label="No items" amount="0.00" />}
        {items.map((it) => (
          <ReceiptLine key={it.itemId} label={it.ways > 1 ? `${it.name} 1/${it.ways}` : it.name} amount={plain(it.cents)} />
        ))}
      </div>
      <div className="rgroup rgroup--muted">
        {share.discount > 0 && <ReceiptLine label="Discount" amount={plain(-share.discount)} />}
        {share.tax > 0 && <ReceiptLine label="Tax" amount={plain(share.tax)} />}
        {share.serviceCharge > 0 && <ReceiptLine label="Service" amount={plain(share.serviceCharge)} />}
        {share.tip > 0 && <ReceiptLine label="Tip" amount={plain(share.tip)} />}
      </div>
      <Rule double />
      <ReceiptLine className="rline--total" label="Owes" amount={formatCents(share.total)} />
    </Paper>
  );
}

function SumRow({ label, cents, total }: { label: string; cents: number; total?: boolean }) {
  return (
    <div className={`bill-sum__row ${total ? 'is-total' : ''}`}>
      <dt>{label}</dt>
      <dd>{formatCents(cents)}</dd>
    </div>
  );
}

function Row({ label, cents, extra, className }: { label: ReactNode; cents: number; extra?: boolean; className?: string }) {
  return (
    <div className={`breakdown__row ${extra ? 'breakdown__row--extra' : ''} ${className ?? ''}`}>
      {/* The leader sits inside <dt>: a <dl> row may only hold <dt> and <dd>. */}
      <dt>
        <span className="breakdown__label">{label}</span>
        <span className="leader" aria-hidden="true" />
      </dt>
      <dd>{formatCents(cents)}</dd>
    </div>
  );
}

function CheckLine({ sum, result }: { sum: number; result: SplitResult }) {
  const parts = [`items ${formatCents(result.subtotal)}`];
  if (result.discount) parts.push(`− discount ${formatCents(result.discount)}`);
  if (result.tax) parts.push(`+ tax ${formatCents(result.tax)}`);
  if (result.serviceCharge) parts.push(`+ service ${formatCents(result.serviceCharge)}`);
  if (result.tip) parts.push(`+ tip ${formatCents(result.tip)}`);
  const ok = sum === result.total;
  return (
    <p className={`check-line ${ok ? 'is-ok' : 'is-warn'}`} role="status">
      <Icon name={ok ? 'check' : 'alert'} size={18} />
      <span>
        <strong>
          {ok
            ? `Everyone's totals add up to ${formatCents(result.total)}, exactly the bill.`
            : `Totals add up to ${formatCents(sum)}, but the bill is ${formatCents(result.total)}.`}
        </strong>
        <span className="check-line__parts">{parts.join(' ').replace(/^items/, 'Items')}</span>
      </span>
    </p>
  );
}
