import { useEffect, useState } from 'react';

// Hash routes, so any static host works without rewrite rules and Back just works.
export type Route = 'home' | 'split' | 'privacy';
export const SPLIT_HREF = '#/split';
export const HOME_HREF = '#/';
export const PRIVACY_HREF = '#/privacy';

const read = (): Route => {
  const hash = window.location.hash;
  if (hash.startsWith(SPLIT_HREF)) return 'split';
  if (hash.startsWith(PRIVACY_HREF)) return 'privacy';
  return 'home';
};

export function useRoute(): Route {
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const onChange = () => {
      setRoute(read());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
