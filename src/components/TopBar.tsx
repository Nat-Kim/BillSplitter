import { useEffect, useState, type ReactNode } from 'react';
import { HOME_HREF } from '../useRoute';
import { loadTheme, saveTheme, type ThemePref } from '../state/storage';
import { Icon } from './Icon';

const darkQuery = () => window.matchMedia('(prefers-color-scheme: dark)');

function useTheme() {
  const [pref, setPref] = useState<ThemePref>(() => loadTheme());
  const [systemDark, setSystemDark] = useState(() => darkQuery().matches);

  useEffect(() => {
    const mq = darkQuery();
    const onChange = () => setSystemDark(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const effective = pref ?? (systemDark ? 'dark' : 'light');

  useEffect(() => {
    const root = document.documentElement;
    if (pref) root.dataset.theme = pref;
    else delete root.dataset.theme;
    saveTheme(pref);
    // Keep the mobile browser chrome in step with the page.
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
      m.setAttribute('content', effective === 'dark' ? '#121412' : '#E6E1D3');
    });
  }, [pref, effective]);

  // Toggling back to the system's own theme clears the override.
  const toggle = () => {
    const next = effective === 'dark' ? 'light' : 'dark';
    setPref(next === (systemDark ? 'dark' : 'light') ? null : next);
  };
  return { effective, toggle };
}

export function TopBar({ actions, className = '' }: { actions?: ReactNode; className?: string }) {
  const { effective, toggle } = useTheme();
  const toDark = effective === 'light';
  return (
    <header className={`topbar ${className}`}>
      <a className="wordmark" href={HOME_HREF} aria-label="SplitIt home">
        SplitIt
      </a>
      <div className="topbar__actions">
        {actions}
        <button
          type="button"
          className="icon-btn"
          onClick={toggle}
          aria-label={toDark ? 'Switch to dark mode' : 'Switch to light mode'}
        >
          <Icon name={toDark ? 'moon' : 'sun'} />
        </button>
      </div>
    </header>
  );
}
