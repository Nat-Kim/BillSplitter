import { useEffect, useState } from 'react';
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
      m.setAttribute('content', effective === 'dark' ? '#121412' : '#FAFAF7');
    });
  }, [pref, effective]);

  // Toggling back to the system's own theme clears the override.
  const toggle = () => {
    const next = effective === 'dark' ? 'light' : 'dark';
    setPref(next === (systemDark ? 'dark' : 'light') ? null : next);
  };
  return { effective, toggle };
}

export function TopBar() {
  const { effective, toggle } = useTheme();
  const toDark = effective === 'light';
  return (
    <header className="topbar">
      <span className="wordmark">
        <span className="wordmark__icon">
          <Icon name="receipt" size={18} />
        </span>
        <span>
          Split<span className="wordmark__accent">It</span>
        </span>
      </span>
      <button
        type="button"
        className="icon-btn"
        onClick={toggle}
        aria-label={toDark ? 'Switch to dark mode' : 'Switch to light mode'}
      >
        <Icon name={toDark ? 'moon' : 'sun'} />
      </button>
    </header>
  );
}
