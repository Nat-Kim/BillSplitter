import { useEffect, useRef, useState, type Dispatch, type KeyboardEvent, type ReactNode } from 'react';
import { ActionBar, BarAmount, PanelFooter } from '../components/ActionBar';
import { useEnterAnimation } from '../components/motion';
import { Icon } from '../components/Icon';
import { BillReceipt } from '../components/LiveReceipt';
import { ReceiptHeader, usePrintedAt } from '../components/Receipt';
import { MoneyInput } from '../components/MoneyInput';
import { useIsWide } from '../components/useIsWide';
import { PercentInput } from '../components/PercentInput';
import { ScanNotice, ScanReceipt } from '../components/ScanReceipt';
import { Toast } from '../components/Toast';
import { formatCents, formatPercent, MAX_BILL_CENTS } from '../lib/money';
import { applyScan, type ScanResult, type ScanWarning, type TotalCheck } from '../state/scan';
import {
  canContinue,
  isBlank,
  type BillDraft,
  type ChargeField,
  type DraftAction,
  type DraftItem,
  type DraftSummary,
} from '../state/billDraft';

interface Props {
  draft: BillDraft;
  summary: DraftSummary;
  dispatch: Dispatch<DraftAction>;
  onNext: () => void;
}

type FieldRefs = Map<string, { name: HTMLInputElement | null; price: HTMLInputElement | null }>;

export function AddBill({ draft, summary, dispatch, onNext }: Props) {
  const refs = useRef<FieldRefs>(new Map());
  const [touched, setTouched] = useState<Set<string>>(() => new Set());
  const [showAllErrors, setShowAllErrors] = useState(false);
  const [pendingFocus, setPendingFocus] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ item: DraftItem; index: number } | null>(null);
  const [discountOpen, setDiscountOpen] = useState(() => draft.discount.trim() !== '');
  const [focusedId, setFocusedId] = useState<string | null>(null);
  /** The bill as it was before the last scan, for the Undo toast. */
  const [scanUndo, setScanUndo] = useState<BillDraft | null>(null);
  const [scanNotice, setScanNotice] = useState<{
    itemCount: number;
    totalCheck: TotalCheck | null;
    warnings: ScanWarning[];
    tipFromReceipt: number | null;
  } | null>(null);
  const printedAt = usePrintedAt();
  const wide = useIsWide();
  const enterRow = useEnterAnimation();

  const touch = (key: string) => setTouched((t) => (t.has(key) ? t : new Set(t).add(key)));
  const shows = (key: string) => showAllErrors || touched.has(key);

  // After a delete or an Undo, keep keyboard users in place by focusing a row's delete button
  // once React has rendered it. Not a text field: on phones that would open the keyboard and
  // cover the Undo toast. No such button (only the add row left) → the Items heading.
  useEffect(() => {
    if (!pendingFocus) return;
    (document.getElementById(`delete-${pendingFocus}`) ?? document.getElementById('items-heading'))?.focus();
    setPendingFocus(null);
  }, [pendingFocus, draft.items]);

  const setRef = (id: string, field: 'name' | 'price') => (el: HTMLInputElement | null) => {
    const entry = refs.current.get(id) ?? { name: null, price: null };
    entry[field] = el;
    if (!entry.name && !entry.price) refs.current.delete(id);
    else refs.current.set(id, entry);
  };

  const removeItem = (index: number) => {
    const item = draft.items[index]!;
    const next = draft.items[index + 1];
    const nextIsAddRow = !!next && index + 1 === draft.items.length - 1 && isBlank(next);
    const target = next && !nextIsAddRow ? next : draft.items[index - 1];
    dispatch({ type: 'removeItem', id: item.id });
    setUndo({ item, index });
    setScanUndo(null);
    setPendingFocus(target?.id ?? 'none');
  };

  const onEnter = (e: KeyboardEvent<HTMLInputElement>, go: () => void) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      go();
    }
  };

  const tryNext = () => {
    if (canContinue(summary)) return onNext();
    setShowAllErrors(true);
    // Focus the first field with a problem.
    const badItem = draft.items.find((it) => summary.itemErrors[it.id]);
    if (badItem) return refs.current.get(badItem.id)?.price?.focus();
    const badCharge = (['tax', 'taxPercent', 'serviceCharge', 'discount', 'receiptSubtotal'] as const).find(
      (f) => summary.chargeErrors[f],
    );
    if (badCharge) {
      if (badCharge === 'discount') setDiscountOpen(true);
      document.getElementById(`charge-${badCharge}`)?.focus();
    }
  };

  const startOver = () => {
    if (window.confirm('Clear this bill and start over?')) {
      dispatch({ type: 'reset' });
      setTouched(new Set());
      setShowAllErrors(false);
      setDiscountOpen(false);
      setUndo(null);
      setScanUndo(null);
      setScanNotice(null);
    }
  };

  const onScanned = (result: ScanResult) => {
    const { draft: scanned, totalCheck, warnings, tipFromReceipt } = applyScan(draft, result);
    dispatch({ type: 'replaceDraft', draft: scanned });
    setScanUndo(draft);
    setUndo(null);
    setScanNotice({
      itemCount: scanned.items.filter((it) => !isBlank(it)).length,
      totalCheck,
      warnings,
      tipFromReceipt,
    });
    // Show problems (e.g. a price that couldn't be read) right away, not after leaving the field.
    setTouched(new Set(scanned.items.map((it) => it.id)));
    setShowAllErrors(false);
    setDiscountOpen(scanned.discount !== '');
  };

  const undoScan = () => {
    if (!scanUndo) return;
    dispatch({ type: 'replaceDraft', draft: scanUndo });
    setDiscountOpen(scanUndo.discount.trim() !== '');
    setScanUndo(null);
    setScanNotice(null);
  };

  const taxIsPercent = draft.taxMode === 'percent';
  const taxField = taxIsPercent ? 'taxPercent' : 'tax';
  const taxHint = !taxIsPercent
    ? 'Total tax on the receipt'
    : summary.taxRate && !summary.chargeErrors.taxPercent
      ? `${formatPercent(summary.taxRate)} of ${formatCents(summary.taxBase)} = ${formatCents(summary.tax)}`
      : 'Rate, e.g. 13 for 13%';

  const switchTaxMode = () => {
    if (taxIsPercent) {
      // Carry the computed amount over so switching back doesn't lose it.
      if (draft.taxPercent.trim() && !summary.chargeErrors.taxPercent) {
        dispatch({ type: 'setCharge', field: 'tax', value: formatCents(summary.tax).slice(1) });
      }
      dispatch({ type: 'setTaxMode', mode: 'amount' });
    } else {
      dispatch({ type: 'setTaxMode', mode: 'percent' });
    }
    const nextId = taxIsPercent ? 'charge-tax' : 'charge-taxPercent';
    requestAnimationFrame(() => document.getElementById(nextId)?.focus());
  };

  const hasCharges = summary.tax > 0 || summary.serviceCharge > 0 || summary.discount > 0;
  const itemCount = summary.filledItemCount;
  let filledNumber = 0;

  const footer = (
    <>
      <div className="action-bar__sum" aria-live="polite">
        <span className="action-bar__label">Subtotal</span>
        <BarAmount cents={summary.subtotal} />
        {!summary.hasPricedItem ? (
          <span className="action-bar__sub">Add an item to continue</span>
        ) : (
          hasCharges && (
            <span className="action-bar__sub">{formatCents(summary.totalBeforeTip)} with tax &amp; extras</span>
          )
        )}
      </div>
      <button type="button" className="btn btn--primary" disabled={!summary.hasPricedItem} onClick={tryNext}>
        Next <Icon name="arrowRight" />
      </button>
    </>
  );

  return (
    <>
      <div className="layout">
        <main className="screen sheet">
          <ReceiptHeader meta={`Bill · ${printedAt}`} />
          <h1 className="screen__title screen__title--wide" tabIndex={-1}>What's on the bill?</h1>

          <ScanReceipt hasItems={itemCount > 0} onScanned={onScanned} />
          {scanNotice && <ScanNotice {...scanNotice} onDismiss={() => setScanNotice(null)} />}

          <section className="card" aria-labelledby="items-heading">
            <div className="card__head">
              <h2 id="items-heading" className="card__title" tabIndex={-1}>
                Items
              </h2>
              {itemCount > 0 && (
                <span className="card__meta">{itemCount === 1 ? '1 item' : `${itemCount} items`}</span>
              )}
            </div>
  
            <div className="item-cols only-wide" aria-hidden="true">
              <span>Item</span>
              <span>Price</span>
            </div>
            <ol className="item-list">
              {draft.items.map((item, index) => {
                const isAddRow = index === draft.items.length - 1 && isBlank(item);
                if (!isBlank(item)) filledNumber += 1;
                const label = isAddRow ? 'New item' : `Item ${filledNumber || index + 1}`;
                const error = summary.itemErrors[item.id];
                const showError = !!error && shows(item.id);
                const errorId = `item-error-${item.id}`;
                const next = draft.items[index + 1];
                return (
                  <li
                    key={item.id}
                    ref={enterRow}
                    className={`item-row ${isAddRow ? 'is-add' : ''} ${showError ? 'has-error' : ''}`}
                    onFocus={() => setFocusedId(item.id)}
                    onBlur={() => setFocusedId(null)}
                  >
                    <div className="item-row__fields">
                      {isAddRow && (
                        <span className="item-row__plus" aria-hidden="true">
                          <Icon name="plus" size={18} />
                        </span>
                      )}
                      <input
                        ref={setRef(item.id, 'name')}
                        className="field item-row__name"
                        type="text"
                        value={item.name}
                        placeholder={isAddRow ? 'Add an item' : label}
                        aria-label={`${label} name`}
                        autoComplete="off"
                        autoCapitalize="sentences"
                        enterKeyHint="next"
                        maxLength={60}
                        onChange={(e) => dispatch({ type: 'updateItem', id: item.id, patch: { name: e.target.value } })}
                        onKeyDown={(e) => onEnter(e, () => refs.current.get(item.id)?.price?.focus())}
                      />
                      <MoneyInput
                        ref={setRef(item.id, 'price')}
                        className="item-row__price"
                        value={item.price}
                        aria-label={`${label} price`}
                        aria-describedby={showError ? errorId : undefined}
                        invalid={showError}
                        enterKeyHint="next"
                        onValueChange={(price) => dispatch({ type: 'updateItem', id: item.id, patch: { price } })}
                        onBlur={() => touch(item.id)}
                        onKeyDown={(e) => onEnter(e, () => next && refs.current.get(next.id)?.name?.focus())}
                      />
                      {isAddRow ? (
                        <span className="icon-btn-spacer" aria-hidden="true" />
                      ) : (
                        <button
                          type="button"
                          id={`delete-${item.id}`}
                          className="icon-btn icon-btn--danger"
                          aria-label={`Delete ${item.name.trim() || label}`}
                          onClick={() => removeItem(index)}
                        >
                          <Icon name="trash" />
                        </button>
                      )}
                    </div>
                    {showError && (
                      <p id={errorId} className="field-error" role="alert">
                        <Icon name="alert" size={14} /> {error}
                      </p>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>

          <section className="card charges" aria-labelledby="charges-heading">
            <div className="card__head">
              <h2 id="charges-heading" className="card__title">
                Tax &amp; extras
              </h2>
            </div>

            <ChargeRow
              field={taxField}
              label="Tax"
              hint={taxHint}
              percent={taxIsPercent}
              draft={draft}
              summary={summary}
              dispatch={dispatch}
              showError={shows(`charge-${taxField}`)}
              onBlur={() => touch(`charge-${taxField}`)}
              extra={
                <button type="button" className="text-btn text-btn--small" onClick={switchTaxMode}>
                  {taxIsPercent ? 'Enter the amount instead' : 'Use a % instead'}
                </button>
              }
            />
            <ChargeRow
              field="serviceCharge"
              label="Service charge"
              hint="Auto-gratuity or fee, if any"
              draft={draft}
              summary={summary}
              dispatch={dispatch}
              showError={shows('charge-serviceCharge')}
              onBlur={() => touch('charge-serviceCharge')}
            />
            {discountOpen ? (
              <ChargeRow
                field="discount"
                label="Discount"
                hint="Taken off before tax"
                draft={draft}
                summary={summary}
                dispatch={dispatch}
                showError={shows('charge-discount')}
                onBlur={() => touch('charge-discount')}
                autoFocus={draft.discount === ''}
              />
            ) : (
              <button type="button" className="text-btn" onClick={() => setDiscountOpen(true)}>
                <Icon name="plus" size={18} /> Add a discount or coupon
              </button>
            )}
          </section>

          <section className="card charges" aria-labelledby="check-heading">
            <ChargeRow
              field="receiptSubtotal"
              label={<span id="check-heading">Receipt subtotal</span>}
              hint="Optional — checks your items add up"
              draft={draft}
              summary={summary}
              dispatch={dispatch}
              showError={shows('charge-receiptSubtotal')}
              onBlur={() => touch('charge-receiptSubtotal')}
            />
            {/* Always rendered, so screen readers announce the check when it appears or changes. */}
            <div aria-live="polite">
              <ReceiptCheck difference={summary.receiptDifference} hasItems={summary.hasPricedItem} />
            </div>
          </section>

          {(itemCount > 0 || draft.tax || draft.serviceCharge || draft.discount || draft.receiptSubtotal) && (
            <button type="button" className="text-btn text-btn--muted start-over" onClick={startOver}>
              Start over
            </button>
          )}
          {wide && <PanelFooter>{footer}</PanelFooter>}
        </main>

        <aside className="receipt-col only-wide" aria-label="Receipt preview">
          <BillReceipt draft={draft} summary={summary} focusedId={focusedId} />
        </aside>
      </div>

      {scanUndo && !undo && (
        <Toast
          key={`scan-${scanUndo.items[0]?.id ?? ''}`}
          message="Receipt scanned"
          actionLabel="Undo"
          ms={8000}
          onDismiss={() => setScanUndo(null)}
          onAction={undoScan}
        />
      )}

      {undo && (
        <Toast
          key={undo.item.id}
          message={`Removed ${undo.item.name.trim() ? `“${undo.item.name.trim()}”` : 'item'}`}
          actionLabel="Undo"
          onDismiss={() => setUndo(null)}
          onAction={() => {
            dispatch({ type: 'restoreItem', item: undo.item, index: undo.index });
            setUndo(null);
            setPendingFocus(undo.item.id);
          }}
        />
      )}

      {!wide && <ActionBar>{footer}</ActionBar>}
    </>
  );
}

function ChargeRow(props: {
  field: ChargeField;
  label: ReactNode;
  hint: string;
  /** Rate input (with "%") instead of a money input. */
  percent?: boolean;
  /** Shown under the row, e.g. a mode switch. */
  extra?: ReactNode;
  draft: BillDraft;
  summary: DraftSummary;
  dispatch: Dispatch<DraftAction>;
  showError: boolean;
  onBlur: () => void;
  autoFocus?: boolean;
}) {
  const { field, label, hint, percent, extra, draft, summary, dispatch, showError, onBlur, autoFocus } = props;
  const id = `charge-${field}`;
  const error = summary.chargeErrors[field];
  const visible = showError && !!error;
  return (
    <div className={`charge-row ${visible ? 'has-error' : ''}`}>
      <div className="charge-row__main">
        <label htmlFor={id} className="charge-row__label">
          <span className="charge-row__name">{label}</span>
          <span className="charge-row__hint" aria-live={percent ? 'polite' : undefined}>
            {hint}
          </span>
        </label>
        {percent ? (
          <PercentInput
            id={id}
            className="charge-row__input"
            value={draft[field]}
            invalid={visible}
            aria-describedby={visible ? `${id}-error` : undefined}
            enterKeyHint="done"
            onValueChange={(value) => dispatch({ type: 'setCharge', field, value })}
            onBlur={onBlur}
          />
        ) : (
          <MoneyInput
            id={id}
            className="charge-row__input"
            value={draft[field]}
            max={MAX_BILL_CENTS}
            invalid={visible}
            aria-describedby={visible ? `${id}-error` : undefined}
            autoFocus={autoFocus}
            enterKeyHint="done"
            onValueChange={(value) => dispatch({ type: 'setCharge', field, value })}
            onBlur={onBlur}
          />
        )}
      </div>
      {visible && (
        <p id={`${id}-error`} className="field-error" role="alert">
          <Icon name="alert" size={14} /> {error}
        </p>
      )}
      {extra}
    </div>
  );
}

function ReceiptCheck({ difference, hasItems }: { difference: number | null; hasItems: boolean }) {
  if (difference === null || !hasItems) return null;
  if (difference === 0) {
    return (
      <p className="check check--ok">
        <Icon name="check" size={16} /> Matches your items
      </p>
    );
  }
  const amount = formatCents(Math.abs(difference));
  return (
    <p className="check check--warn">
      <Icon name="alert" size={16} />
      {difference > 0
        ? `Your items are ${amount} less than the receipt. Missing something?`
        : `Your items are ${amount} more than the receipt. Check for a typo.`}
    </p>
  );
}
