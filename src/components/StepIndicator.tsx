const STEPS = ['Bill', 'People', 'Tip'] as const;

export function StepIndicator({ current }: { current: 1 | 2 | 3 }) {
  return (
    <nav aria-label="Progress" className="steps">
      <ol>
        {STEPS.map((label, i) => {
          const n = i + 1;
          const state = n < current ? 'done' : n === current ? 'current' : 'todo';
          return (
            <li key={label} className={`steps__item is-${state}`} aria-current={state === 'current' ? 'step' : undefined}>
              <span className="steps__num">{n}</span>
              <span className="steps__label">{label}</span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
