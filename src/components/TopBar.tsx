import type { ReactNode } from 'react';
import { HOME_HREF } from '../useRoute';

export function TopBar({ actions, className = '' }: { actions?: ReactNode; className?: string }) {
  return (
    <header className={`topbar ${className}`}>
      <a className="wordmark" href={HOME_HREF} aria-label="DivvyIt home">
        DivvyIt
      </a>
      {actions && <div className="topbar__actions">{actions}</div>}
    </header>
  );
}
