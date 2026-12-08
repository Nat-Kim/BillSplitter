import { useEffect, useRef, useState } from 'react';

/**
 * Bottom toast with one action (e.g. Undo). Dismisses itself after `ms`.
 * The timer pauses while the toast is hovered or has keyboard focus, and restarts when you leave,
 * so keyboard and screen-reader users have time to reach the action (WCAG 2.2.1).
 * Give it a `key` per event so a new event restarts the timer.
 */
export function Toast(props: { message: string; actionLabel: string; onAction: () => void; onDismiss: () => void; ms?: number }) {
  const { message, actionLabel, onAction, onDismiss, ms = 5000 } = props;
  const dismiss = useRef(onDismiss);
  dismiss.current = onDismiss;
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const paused = hovered || focused;

  useEffect(() => {
    if (paused) return;
    const t = window.setTimeout(() => dismiss.current(), ms);
    return () => window.clearTimeout(t);
  }, [ms, paused]);

  return (
    <div
      className="toast"
      role="status"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
    >
      <span className="toast__text">{message}</span>
      <button type="button" className="toast__action" onClick={onAction}>
        {actionLabel}
      </button>
    </div>
  );
}
