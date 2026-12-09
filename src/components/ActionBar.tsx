import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { formatCents } from '../lib/money';
import { usePulse } from './motion';

/** The big amount in the bar; pulses when it changes so you notice it moved. */
export function BarAmount({ cents }: { cents: number }) {
  const ref = usePulse<HTMLSpanElement>(cents);
  return (
    <span ref={ref} className="action-bar__amount">
      {formatCents(cents)}
    </span>
  );
}

/** Desktop: the same actions as the bottom bar, at the end of the panel. */
export function PanelFooter({ children }: { children: ReactNode }) {
  return <div className="panel-foot">{children}</div>;
}

/**
 * Sticky bottom bar (phones). Publishes its height as --footer-h so page padding, the toast,
 * and scroll-into-view margins always clear it (it grows when a tray is open).
 */
export function ActionBar({ tray, children }: { tray?: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = document.documentElement;
    const update = () => root.style.setProperty('--footer-h', `${el.offsetHeight}px`);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.style.setProperty('--footer-h', '0px'); // no bar (e.g. desktop): nothing to clear
    };
  }, []);

  // Also on every render: when the tray opens, the page's scroll-into-view (a later, passive
  // effect) must already see the taller bar, and the ResizeObserver can report too late.
  useLayoutEffect(() => {
    if (ref.current) document.documentElement.style.setProperty('--footer-h', `${ref.current.offsetHeight}px`);
  });

  return (
    <footer ref={ref} className="action-bar">
      {tray}
      <div className="action-bar__inner">{children}</div>
    </footer>
  );
}
