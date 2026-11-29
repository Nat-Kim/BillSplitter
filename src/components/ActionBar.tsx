import { useLayoutEffect, useRef, type ReactNode } from 'react';

/**
 * Sticky bottom bar. Publishes its height as --footer-h so page padding, the toast,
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
    return () => ro.disconnect();
  }, []);

  return (
    <footer ref={ref} className="action-bar">
      {tray}
      <div className="action-bar__inner">{children}</div>
    </footer>
  );
}
