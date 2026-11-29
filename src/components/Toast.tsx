import { useEffect, useRef } from 'react';

/**
 * Bottom toast with one action (e.g. Undo). Dismisses itself after `ms`.
 * Give it a `key` per event so a new event restarts the timer.
 */
export function Toast(props: { message: string; actionLabel: string; onAction: () => void; onDismiss: () => void; ms?: number }) {
  const { message, actionLabel, onAction, onDismiss, ms = 5000 } = props;
  const dismiss = useRef(onDismiss);
  dismiss.current = onDismiss;

  useEffect(() => {
    const t = window.setTimeout(() => dismiss.current(), ms);
    return () => window.clearTimeout(t);
  }, [ms]);

  return (
    <div className="toast" role="status">
      <span className="toast__text">{message}</span>
      <button type="button" className="toast__action" onClick={onAction}>
        {actionLabel}
      </button>
    </div>
  );
}
