# SplitIt — project rules

Mobile-first web app that splits a restaurant bill among friends. No login, no backend. Ads may come later if it goes public, so never promise "no ads" or "no tracking" in user-facing copy.

Read before working: [SPEC.md](SPEC.md) (what), [CALCULATIONS.md](CALCULATIONS.md) (math), [DESIGN.md](DESIGN.md) (UI), [ROADMAP.md](ROADMAP.md) (current phase).

## Tech stack
- React 19 + Vite 8 + TypeScript 7 (strict, `noUncheckedIndexedAccess`)
- Plain CSS with custom properties (no UI framework); Inter via `@fontsource-variable/inter`. Light theme only — no dark mode.
- Vitest for tests (add React Testing Library in Phase 2)
- State: React state + `localStorage` for the current bill. No server; no analytics for now.

## Rules
- **All money is integer cents (`number`, always an integer).** Never store or compute money as floats. Convert to/from `"12.34"` strings only at the input/display edge.
- All bill math lives in `src/lib/money/` as pure functions with no React imports. UI never does arithmetic on money.
- Per-person totals must **always** sum exactly to the bill total. Use the allocation rule in CALCULATIONS.md; never `Math.round` each share independently.
- Every worked example in CALCULATIONS.md must exist as a unit test. Change the doc and the test together.
- Mobile-first: design at 375px wide first. Tap targets ≥ 48px.
- Keep dependencies minimal; ask before adding one. No UI framework or component library — plain React + CSS (decided 2026-11-29; revisit only for complex widgets, e.g. Radix for dialogs).
- Only build what the current ROADMAP phase needs.

## Commands
```sh
npm install        # install deps
npm run dev        # dev server at http://localhost:5173
npm run dev:phone  # same, exposed on your LAN for testing on a phone
npm test           # run Vitest once
npm run test:watch # Vitest in watch mode
npm run build      # type-check + production build to dist/
npm run preview    # serve the production build
```

## Layout
```
src/
  lib/money/   # cents parsing/formatting, allocate(), splitBill() + tests
  state/       # bill draft reducer, derived totals/errors, localStorage + tests
  screens/     # Landing (#/), AddBill, AssignPeople, TipResults (#/split)
  components/  # shared UI (MoneyInput, StepIndicator, TopBar, Icon)
  styles.css   # all styles; theme tokens at the top
```
