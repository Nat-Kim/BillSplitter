import { useLayoutEffect, useRef, type ReactNode } from 'react';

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

  return (
    <footer ref={ref} className="action-bar">
      {tray}
      <div className="action-bar__inner">{children}</div>
    </footer>
  );
}
