import { useEffect, useMemo, useRef } from 'react';
import { Icon } from './components/Icon';
import { StepIndicator } from './components/StepIndicator';
import { TopBar } from './components/TopBar';
import { AddBill } from './screens/AddBill';
import { AssignPeople } from './screens/AssignPeople';
import { Landing } from './screens/Landing';
import { Privacy } from './screens/Privacy';
import { TipResults } from './screens/TipResults';
import { summarizeAssignments } from './state/assign';
import { canContinue, type Step } from './state/billDraft';
import { useBillDraft } from './state/useBillDraft';
import { HOME_HREF, useRoute } from './useRoute';

const HOME_TITLE = 'DivvyIt — Bill Splitter & Tip Calculator'; // same as index.html
const STEP_NAMES = ['Bill', 'People', 'Tip'] as const;

export function App() {
  const route = useRoute();

  // Each page gets its own tab title, and when you move between pages focus goes to the new
  // page's heading, so screen readers announce where you are (not on first load).
  const shownRoute = useRef(route);
  useEffect(() => {
    if (route === 'home') document.title = HOME_TITLE;
    if (route === 'privacy') document.title = 'Privacy — DivvyIt';
    if (shownRoute.current === route) return;
    shownRoute.current = route;
    document.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
  }, [route]);

  if (route === 'split') return <Calculator />;
  if (route === 'privacy') return <Privacy />;
  return <Landing />;
}

function Calculator() {
  const { draft, dispatch, summary } = useBillDraft();
  const assign = useMemo(() => summarizeAssignments(draft, summary), [draft, summary]);

  // Never show a step whose prerequisites aren't met (e.g. after a reload or edit).
  const step: Step = draft.step >= 2 && !canContinue(summary) ? 1 : draft.step === 3 && !assign.canContinue ? 2 : draft.step;

  // When the step changes, move focus to the new screen's heading so screen readers announce it
  // (the button that was tapped is gone). Not on first load: focus stays where the browser put it.
  useEffect(() => {
    document.title = `${STEP_NAMES[step - 1]} (step ${step} of 3) — DivvyIt`;
  }, [step]);

  const shownStep = useRef(step);
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    document.querySelector<HTMLElement>('.screen__title')?.focus({ preventScroll: true });
  }, [step]);

  const go = (s: Step) => {
    dispatch({ type: 'setStep', step: s });
    window.scrollTo({ top: 0 });
  };

  return (
    <div className={`app app--step${step}`}>
      <TopBar
        actions={
          <a className="text-btn text-btn--muted home-link" href={HOME_HREF}>
            <Icon name="arrowLeft" size={18} /> Home
          </a>
        }
      />
      <StepIndicator current={step} />
      {step === 1 && <AddBill draft={draft} summary={summary} dispatch={dispatch} onNext={() => go(2)} />}
      {step === 2 && (
        <AssignPeople draft={draft} summary={summary} assign={assign} dispatch={dispatch} onBack={() => go(1)} onNext={() => go(3)} />
      )}
      {step === 3 && (
        <TipResults
          draft={draft}
          summary={summary}
          dispatch={dispatch}
          onBack={() => go(2)}
          onNewBill={() => {
            dispatch({ type: 'reset' });
            window.scrollTo({ top: 0 });
          }}
        />
      )}
    </div>
  );
}
