import { useSyncExternalStore } from 'react';

/** Matches the desktop breakpoint in styles.css (panel + receipt, no bottom register). */
const QUERY = '(min-width: 960px)';

function subscribe(onChange: () => void) {
  const mq = window.matchMedia(QUERY);
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
}

/** True on desktop layouts. Actions live inside the panel there, not in a bar at the bottom. */
export function useIsWide(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
}
