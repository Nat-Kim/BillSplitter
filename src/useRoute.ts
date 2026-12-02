import { useEffect, useState } from 'react';

// Hash routes, so any static host works without rewrite rules and Back just works.
export type Route = 'home' | 'split';
export const SPLIT_HREF = '#/split';
export const HOME_HREF = '#/';

const read = (): Route => (window.location.hash.startsWith(SPLIT_HREF) ? 'split' : 'home');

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
