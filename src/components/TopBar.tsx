import type { ReactNode } from 'react';
import { HOME_HREF } from '../useRoute';

export function TopBar({ actions, className = '' }: { actions?: ReactNode; className?: string }) {
  return (
    <header className={`topbar ${className}`}>
      <a className="wordmark" href={HOME_HREF} aria-label="DivvyIt home">
        <img className="wordmark__logo" src="/favicon.svg" alt="" width={28} height={28} />
        DivvyIt
      </a>
      {actions && <div className="topbar__actions">{actions}</div>}
    </header>
  );
}
