import { useEffect, useId, useRef, useState, type Dispatch, type FormEvent } from 'react';
import { ActionBar, BarAmount, PanelFooter } from '../components/ActionBar';
import { Avatar, AvatarStack } from '../components/Avatar';
import { Icon } from '../components/Icon';
import { haptic, prefersReducedMotion, STAMP_IN, useEnterAnimation } from '../components/motion';
import { AssignReceipt } from '../components/LiveReceipt';
import { Toast } from '../components/Toast';
import { useIsWide } from '../components/useIsWide';
import { formatCents } from '../lib/money';
import { shareText, validatePersonName, type AssignSummary, type BillLine } from '../state/assign';
import {
  MAX_NAME_LENGTH,
  MAX_PEOPLE,
  type BillDraft,
  type DraftAction,
  type DraftPerson,
  type DraftSummary,
} from '../state/billDraft';

interface Props {
  draft: BillDraft;
  summary: DraftSummary;
  assign: AssignSummary;
  dispatch: Dispatch<DraftAction>;
  onBack: () => void;
  onNext: () => void;
}

interface RemovedPerson {
  person: DraftPerson;
  index: number;
  itemIds: string[];
}

export function AssignPeople({ draft, summary, assign, dispatch, onBack, onNext }: Props) {
  const { people, splitEvenly } = draft;
  const byId = new Map(people.map((p) => [p.id, p]));

  const nameInput = useRef<HTMLInputElement>(null);
  const [newName, setNewName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  /** Phones: once 2+ people are in, the name field folds into a "+ Add" chip to free up room. */
  const [adding, setAdding] = useState(people.length < 2);
  const [editing, setEditing] = useState<{ id: string; name: string; error: string | null } | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [removed, setRemoved] = useState<RemovedPerson | null>(null);
  const autoSelected = useRef(false);
  /** Where to put focus once the tray for the newly selected item has rendered. */
  const trayFocus = useRef<'first-chip' | 'next-button' | null>(null);
  const lastSelected = useRef<string | null>(null);
  const lastEditing = useRef<string | null>(null);
  const wide = useIsWide();
  const showNameField = wide || adding || people.length < 2 || newName !== '' || !!nameError;
  const enterChip = useEnterAnimation();
  const stampIn = useEnterAnimation(STAMP_IN, 200);

  const selected = !splitEvenly ? assign.lines.find((l) => l.id === selectedId) ?? null : null;
  const canAssign = people.length > 0 && !splitEvenly;
  /** No one to assign yet: show the items calmly instead of flagging every one as a problem. */
  const waitingForPeople = people.length === 0 && !splitEvenly;

  // When they're done adding names (leave the name field with 2+ people), open the
  // tray on the first item that needs someone. Only once, and never while typing.
  const maybeAutoSelect = () => {
    if (autoSelected.current || splitEvenly || people.length < 2 || selectedId) return;
    const first = assign.lines.find((l) => l.needsSomeone);
    if (!first) return;
    autoSelected.current = true;
    setSelectedId(first.id);
  };

  // Keep the selected item visible above the tray, and manage focus for keyboard and
  // screen-reader users: the tray sits at the bottom of the page on phones, far from the row.
  useEffect(() => {
    if (selectedId) {
      lastSelected.current = selectedId;
      document
        .getElementById(`line-${selectedId}`)
        ?.scrollIntoView({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
      const target = trayFocus.current;
      trayFocus.current = null;
      if (target) {
        const selector = target === 'first-chip' ? '.tray .chip' : '.tray__foot .btn';
        document.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
      }
      return;
    }
    // The tray closed. If focus was inside it, it's now lost: put it back on the item's row.
    const last = lastSelected.current;
    lastSelected.current = null;
    if (last && focusIsLost()) document.getElementById(`line-${last}`)?.focus();
  }, [selectedId]);

  // Same for the name editor: when it closes, go back to the person's chip (or the name field if
  // they were removed).
  const editingId = editing?.id ?? null;
  useEffect(() => {
    if (editingId) {
      lastEditing.current = editingId;
      return;
    }
    const last = lastEditing.current;
    lastEditing.current = null;
    if (last && focusIsLost()) (document.getElementById(`person-${last}`) ?? nameInput.current)?.focus();
  }, [editingId]);

  /** Fold the name field away once they've moved on to assigning (never mid-name). */
  const foldNameField = () => {
    if (newName === '') setAdding(false);
  };

  /** Opens the tray on an item because the user asked to, and moves focus into it. */
  const openTray = (id: string) => {
    trayFocus.current = 'first-chip';
    setSelectedId(id);
    // Only on a tap (the click has already landed), so nothing shifts under their finger.
    foldNameField();
  };

  // Escape closes the tray or the name editor.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (editing) setEditing(null);
      else setSelectedId(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [editing]);

  const addPerson = (e: FormEvent) => {
    e.preventDefault();
    const error = validatePersonName(draft, newName);
    setNameError(error);
    if (error) return;
    dispatch({ type: 'addPerson', name: newName });
    setNewName('');
    nameInput.current?.focus(); // keep the keyboard up for the next name
  };

  const saveEdit = (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const error = validatePersonName(draft, editing.name, editing.id);
    if (error) return setEditing({ ...editing, error });
    dispatch({ type: 'renamePerson', id: editing.id, name: editing.name });
    setEditing(null);
  };

  const removePerson = (id: string) => {
    const index = people.findIndex((p) => p.id === id);
    const person = people[index];
    if (!person) return;
    const itemIds = Object.entries(draft.assignments)
      .filter(([, ids]) => ids.includes(id))
      .map(([itemId]) => itemId);
    dispatch({ type: 'removePerson', id });
    setRemoved({ person, index, itemIds });
    setEditing(null);
  };

  const goToNextItem = () => {
    const i = assign.lines.findIndex((l) => l.id === selectedId);
    const next = assign.lines[i + 1];
    // On desktop the tray moves to the next row (a new element), so focus has to follow it.
    if (next) trayFocus.current = 'next-button';
    setSelectedId(next ? next.id : null);
    foldNameField();
  };

  const tryNext = () => {
    if (assign.canContinue) return onNext();
    if (people.length < 2) return nameInput.current?.focus();
    const first = assign.lines.find((l) => l.needsSomeone);
    if (first) openTray(first.id);
    else onBack(); // the bill itself has a problem
  };

  const isLast = selected ? assign.lines[assign.lines.length - 1]?.id === selected.id : false;
  const assignedCount = assign.lines.length - assign.unassignedCount;

  const tray =
    selected && (
      <AssignTray
        line={selected}
        people={people}
        onToggle={(personId) => {
          haptic();
          dispatch({ type: 'toggleAssignee', itemId: selected.id, personId });
        }}
        onEveryone={(on) => {
          haptic();
          dispatch({ type: 'setEveryone', itemId: selected.id, on });
        }}
        onNext={goToNextItem}
        onClose={() => setSelectedId(null)}
        isLast={isLast}
      />
    );

  const footer = (
    <>
      <div className="action-bar__sum" aria-live="polite">
        {assign.beforeTip ? (
          <>
            <span className="action-bar__label">Before tip</span>
            <BarAmount cents={assign.beforeTip.total} />
          </>
        ) : (
          <>
            <span className="action-bar__label">Not ready yet</span>
            <span className="action-bar__blocker">{assign.blocker}</span>
          </>
        )}
      </div>
      <button
        type="button"
        className={`btn btn--primary ${assign.canContinue ? '' : 'is-blocked'}`}
        aria-disabled={!assign.canContinue}
        onClick={tryNext}
      >
        Next <Icon name="arrowRight" />
      </button>
    </>
  );

  return (
    <>
      <div className="layout">
        <main className="screen sheet">
          <button type="button" className="text-btn text-btn--muted back-link" onClick={onBack}>
            <Icon name="arrowLeft" size={18} /> Edit bill
          </button>
          <h1 className="screen__title" tabIndex={-1}>Who's splitting?</h1>
          <p className="screen__lede only-wide">Add everyone at the table, then tap an item and pick who had it.</p>

          {/* ---- People ---- */}
          <section className="card" aria-labelledby="people-heading">
            <div className="card__head">
              <h2 id="people-heading" className="card__title">
                People
              </h2>
              {people.length > 0 && <span className="card__meta">{people.length}</span>}
            </div>

            {showNameField && (
              <form className="add-person" onSubmit={addPerson} noValidate>
                <input
                  ref={nameInput}
                  autoFocus={adding && people.length >= 2} /* opened from the "+ Add" chip */
                  className="field"
                  type="text"
                  value={newName}
                  placeholder={
                    people.length >= MAX_PEOPLE ? `Up to ${MAX_PEOPLE} people` : people.length === 0 ? 'Your name' : 'Add a name'
                  }
                  aria-label="Person's name"
                  aria-invalid={!!nameError || undefined}
                  aria-describedby={nameError ? 'name-error' : undefined}
                  autoComplete="off"
                  autoCapitalize="words"
                  enterKeyHint="done"
                  maxLength={MAX_NAME_LENGTH}
                  disabled={people.length >= MAX_PEOPLE}
                  onBlur={(e) => {
                    // Not when focus is just moving to the Add button.
                    if (!e.currentTarget.form?.contains(e.relatedTarget as Node | null)) maybeAutoSelect();
                  }}
                  onChange={(e) => {
                    setNewName(e.target.value);
                    if (nameError) setNameError(null);
                  }}
                />
                <button type="submit" className="btn btn--primary btn--compact" disabled={people.length >= MAX_PEOPLE}>
                  <Icon name="plus" size={18} /> Add
                </button>
              </form>
            )}
            {nameError && (
              <p id="name-error" className="field-error" role="alert">
                <Icon name="alert" size={14} /> {nameError}
              </p>
            )}
            {!nameError && people.length < 2 && (
              <p className="card__note">
                {people.length === 0
                  ? 'Start with your name, then add everyone else at the table.'
                  : 'Now add who else is at the table.'}
              </p>
            )}

            {people.length > 0 && (
              <ul className="person-chips" aria-label="People at the table">
                {people.map((p) => (
                  <li key={p.id} ref={enterChip}>
                    <button
                      type="button"
                      id={`person-${p.id}`}
                      className={`person-chip ${editing?.id === p.id ? 'is-editing' : ''}`}
                      aria-label={`${p.name}, ${formatCents(assign.subtotals[p.id] ?? 0)}. Edit`}
                      aria-expanded={editing?.id === p.id}
                      onClick={() => setEditing(editing?.id === p.id ? null : { id: p.id, name: p.name, error: null })}
                    >
                      <Avatar person={p} />
                      <span className="person-chip__text">
                        <span className="person-chip__name">{p.name}</span>
                        {(assign.subtotals[p.id] ?? 0) > 0 && (
                          <span className="person-chip__amount">{formatCents(assign.subtotals[p.id]!)}</span>
                        )}
                      </span>
                    </button>
                  </li>
                ))}
                {!showNameField && people.length < MAX_PEOPLE && (
                  <li>
                    <button type="button" className="person-chip person-chip--add" onClick={() => setAdding(true)}>
                      <Icon name="plus" size={18} /> Add
                    </button>
                  </li>
                )}
              </ul>
            )}

            {editing && (
              <form className="person-editor" onSubmit={saveEdit} noValidate>
                <label htmlFor="edit-name" className="person-editor__label">
                  Edit name
                </label>
                <div className="person-editor__row">
                  <input
                    id="edit-name"
                    className="field"
                    type="text"
                    value={editing.name}
                    maxLength={MAX_NAME_LENGTH}
                    autoComplete="off"
                    autoFocus
                    enterKeyHint="done"
                    aria-invalid={!!editing.error || undefined}
                    aria-describedby={editing.error ? 'edit-name-error' : undefined}
                    onChange={(e) => setEditing({ ...editing, name: e.target.value, error: null })}
                  />
                  <button type="submit" className="btn btn--primary btn--compact">
                    Save
                  </button>
                </div>
                {editing.error && (
                  <p id="edit-name-error" className="field-error" role="alert">
                    <Icon name="alert" size={14} /> {editing.error}
                  </p>
                )}
                <div className="person-editor__actions">
                  <button type="button" className="text-btn text-btn--danger" onClick={() => removePerson(editing.id)}>
                    <Icon name="trash" size={18} /> Remove {byId.get(editing.id)?.name}
                  </button>
                  <button type="button" className="text-btn text-btn--muted" onClick={() => setEditing(null)}>
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </section>

          {/* ---- Split evenly ---- */}
          <section className="card">
            <button
              type="button"
              role="switch"
              aria-checked={splitEvenly}
              className="switch-row"
              onClick={() => {
                dispatch({ type: 'setSplitEvenly', on: !splitEvenly });
                setSelectedId(null);
              }}
            >
              <span className="switch-row__text">
                <span className="switch-row__title">Just split evenly</span>
                <span className="switch-row__hint only-wide">Everyone pays the same share of the whole bill</span>
              </span>
              <span className="switch" aria-hidden="true">
                <span className="switch__thumb" />
              </span>
            </button>
          </section>

          {/* ---- Items ---- */}
          <section className={`card ${splitEvenly ? 'is-muted' : ''}`} aria-labelledby="assign-heading">
            <div className="card__head">
              <h2 id="assign-heading" className="card__title">
                Who had what
              </h2>
              {canAssign && assign.lines.length > 0 && (
                <span className={`card__meta ${assign.unassignedCount ? 'is-warn' : 'is-ok'}`}>
                  {assignedCount} of {assign.lines.length} assigned
                </span>
              )}
            </div>
            {waitingForPeople && assign.lines.length > 0 && (
              <p className="card__note">Once people are added, tap each item to pick who had it.</p>
            )}
            {canAssign && people.length >= 2 && assignedCount === 0 && assign.lines.length > 0 && (
              <p className="card__note only-narrow">Tap an item to pick who had it.</p>
            )}
            {assign.lines.length === 0 ? (
              <p className="card__note">No items yet. Go back and add some.</p>
            ) : (
              <ul className="lines">
                {assign.lines.map((line) => (
                  <li key={line.id}>
                    <LineRow
                      line={line}
                      people={line.assignedTo.map((id) => byId.get(id)!).filter(Boolean)}
                      everyone={people.length > 1 && line.assignedTo.length === people.length}
                      selected={selected?.id === line.id}
                      interactive={canAssign}
                      waiting={waitingForPeople}
                      stampIn={stampIn}
                      onSelect={() => (selected?.id === line.id ? setSelectedId(null) : openTray(line.id))}
                    />
                    {wide && selected?.id === line.id && tray}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* ---- Running totals (from the calculation module) ---- */}
          {assign.beforeTip && (
            <section className="card only-narrow" aria-labelledby="totals-heading">
              <div className="card__head">
                <h2 id="totals-heading" className="card__title">
                  Before tip
                </h2>
              </div>
              <ul className="totals">
                {assign.beforeTip.shares.map((share) => {
                  const p = byId.get(share.personId)!;
                  return (
                    <li key={p.id} className="totals__row">
                      <Avatar person={p} />
                      <span className="totals__name">{p.name}</span>
                      <span className="totals__amount">{formatCents(share.total)}</span>
                    </li>
                  );
                })}
              </ul>
              <p className="card__note">Includes tax &amp; extras. You'll add the tip next.</p>
            </section>
          )}
          {wide && <PanelFooter>{footer}</PanelFooter>}
        </main>

        <aside className="receipt-col only-wide" aria-label="Receipt preview">
          <AssignReceipt draft={draft} summary={summary} assign={assign} />
        </aside>
      </div>

      {removed && (
        <Toast
          key={removed.person.id}
          message={`Removed ${removed.person.name}`}
          actionLabel="Undo"
          onDismiss={() => setRemoved(null)}
          onAction={() => {
            dispatch({ type: 'restorePerson', ...removed });
            setRemoved(null);
          }}
        />
      )}

      {!wide && <ActionBar tray={tray}>{footer}</ActionBar>}
    </>
  );
}

function LineRow(props: {
  line: BillLine;
  people: DraftPerson[];
  everyone: boolean;
  selected: boolean;
  interactive: boolean;
  /** No people yet: don't flag the item as a problem. */
  waiting: boolean;
  /** Animates a stamp when someone is assigned. */
  stampIn: (el: HTMLSpanElement | null) => void;
  onSelect: () => void;
}) {
  const { line, people, everyone, selected, interactive, waiting, stampIn, onSelect } = props;
  const flagged = line.needsSomeone && !waiting;
  const who = everyone ? 'Everyone' : joinNames(people.map((p) => p.name));
  const body = (
    <>
      <span className="line__top">
        {flagged && (
          <span className="stamp-missing line__missing" aria-hidden="true">
            ?
          </span>
        )}
        <span className="line__name">{line.label}</span>
        <span className="leader" aria-hidden="true" />
        <span className="line__price">{formatCents(line.cents)}</span>
      </span>
      <span className="line__who">
        {waiting ? null : flagged ? (
          <span className="line__flag">
            <Icon name="alert" size={14} /> Needs someone
          </span>
        ) : people.length > 0 ? (
          <>
            <AvatarStack people={people} avatarRef={stampIn} />
            <span className="line__names">{who}</span>
          </>
        ) : (
          <span className="line__names">Free — no one needed</span>
        )}
      </span>
    </>
  );

  const className = `line ${flagged ? 'needs-someone' : ''} ${selected ? 'is-selected' : ''}`;
  if (!interactive) {
    return (
      <div id={`line-${line.id}`} className={className}>
        {body}
      </div>
    );
  }
  return (
    <button
      type="button"
      id={`line-${line.id}`}
      className={className}
      aria-pressed={selected}
      aria-label={`${line.label}, ${formatCents(line.cents)}, ${line.needsSomeone ? 'needs someone' : who}`}
      onClick={onSelect}
    >
      {body}
    </button>
  );
}

function AssignTray(props: {
  line: BillLine;
  people: DraftPerson[];
  onToggle: (personId: string) => void;
  onEveryone: (on: boolean) => void;
  onNext: () => void;
  onClose: () => void;
  isLast: boolean;
}) {
  const { line, people, onToggle, onEveryone, onNext, onClose, isLast } = props;
  const on = new Set(line.assignedTo);
  const allOn = people.length > 0 && people.every((p) => on.has(p.id));
  const n = line.assignedTo.length;
  const titleId = useId();

  return (
    <div className="tray" role="group" aria-labelledby={titleId}>
      <div className="tray__head">
        {/* Live, so "Next item" announces the new item. */}
        <p id={titleId} className="tray__title" aria-live="polite">
          Who had <strong>{line.label}</strong>?
        </p>
        <span className="tray__price">{formatCents(line.cents)}</span>
        <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
          <Icon name="close" />
        </button>
      </div>

      <div className="tray__chips">
        {people.length > 1 && (
          <button
            type="button"
            className={`chip chip--everyone ${allOn ? 'is-on' : ''}`}
            aria-pressed={allOn}
            onClick={() => onEveryone(!allOn)}
          >
            {allOn && <Icon name="check" size={18} />} Everyone
          </button>
        )}
        {people.map((p) => {
          const isOn = on.has(p.id);
          return (
            <button
              key={p.id}
              type="button"
              className={`chip pc-${p.color} ${isOn ? 'is-on' : ''}`}
              aria-pressed={isOn}
              onClick={() => onToggle(p.id)}
            >
              {isOn ? (
                <span className="chip__check">
                  <Icon name="check" size={16} />
                </span>
              ) : (
                <Avatar person={p} size="sm" />
              )}
              <span className="chip__name">{p.name}</span>
            </button>
          );
        })}
      </div>

      <div className="tray__foot">
        <span className="tray__share" aria-live="polite">
          {n === 0
            ? line.cents === 0
              ? 'Free item — optional'
              : 'Tap everyone who shared it'
            : n === 1
              ? `${people.find((p) => on.has(p.id))?.name} pays ${formatCents(line.cents)}`
              : `Split ${n} ways · ${shareText(line.cents, n)}`}
        </span>
        <button type="button" className="btn btn--secondary btn--compact" onClick={onNext}>
          {isLast ? 'Done' : 'Next item'} {!isLast && <Icon name="arrowRight" size={18} />}
        </button>
      </div>
    </div>
  );
}

/** True when the focused element was just removed from the page (focus falls back to <body>). */
function focusIsLost(): boolean {
  return !document.activeElement || document.activeElement === document.body;
}

/** "Ana", "Ana & Bo", "Ana, Bo & Cy". */
function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`;
}
