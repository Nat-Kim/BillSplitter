import { useEffect, useMemo, useReducer } from 'react';
import { draftReducer, summarize } from './billDraft';
import { loadDraft, saveDraft } from './storage';

/** Bill draft state, loaded from and auto-saved to localStorage. */
export function useBillDraft() {
  const [draft, dispatch] = useReducer(draftReducer, undefined, () => loadDraft());
  const summary = useMemo(() => summarize(draft), [draft]);

  useEffect(() => {
    saveDraft(draft);
  }, [draft]);

  return { draft, dispatch, summary };
}
