import { Icon } from './Icon';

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
              <span className="steps__num">{state === 'done' ? <Icon name="check" size={14} /> : n}</span>
              <span className="steps__label">
                {label}
                {state === 'done' && <span className="sr-only"> (done)</span>}
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
