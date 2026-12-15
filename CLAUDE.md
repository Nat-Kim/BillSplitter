# DivvyIt — project rules

Mobile-first web app that splits a restaurant bill among friends. No login, no database. The only server code is one Vercel Function, `api/scan`, which reads receipt photos with the Claude API. Ads may come later if it goes public, so never promise "no ads" or "no tracking" in user-facing copy.

Read before working: [SPEC.md](SPEC.md) (what), [CALCULATIONS.md](CALCULATIONS.md) (math), [DESIGN.md](DESIGN.md) (UI), [ROADMAP.md](ROADMAP.md) (current phase).

## Tech stack
- React 19 + Vite 8 + TypeScript 7 (strict, `noUncheckedIndexedAccess`)
- Plain CSS with custom properties (no UI framework); Inter via `@fontsource-variable/inter`. Light theme only — no dark mode.
- Vitest for tests (add React Testing Library in Phase 2)
- State: React state + `localStorage` for the current bill. Analytics: Vercel Web Analytics only (cookie-free; two script tags in `index.html`, no npm package). Nothing else.
- Receipt scanning: `api/scan.ts` (Vercel Function) → Claude API via `@anthropic-ai/sdk` (server only — never import it from `src/`). Model `claude-haiku-5-5` (switched from Opus 5.5 on 2026-12-08 to cut cost; no server-side fallback on Haiku), low effort, structured JSON output. Needs `ANTHROPIC_API_KEY` (Vercel env vars for Preview + Production; `.env.local` locally, git-ignored). Billing is prepaid credit in the Anthropic Console; auto-reload off, so the balance caps spending.

## Rules
- **All money is integer cents (`number`, always an integer).** Never store or compute money as floats. Convert to/from `"12.34"` strings only at the input/display edge.
- All bill math lives in `src/lib/money/` as pure functions with no React imports. UI never does arithmetic on money.
- Per-person totals must **always** sum exactly to the bill total. Use the allocation rule in CALCULATIONS.md; never `Math.round` each share independently.
- Every worked example in CALCULATIONS.md must exist as a unit test. Change the doc and the test together.
- The scanner returns money as printed strings ("12.34"); only `src/state/scan.ts` turns them into a draft, via `parseCents`/`allocate`. Never trust the model's arithmetic — the user always reviews a scan, and the total check is a warning, never a block.
- `api/scan` must not store or log photos or receipt contents (log only outcome, timing, token counts), and must reject bad uploads before calling Claude.
- Mobile-first: design at 375px wide first. Tap targets ≥ 48px.
- Keep dependencies minimal; ask before adding one. No UI framework or component library — plain React + CSS (decided 2026-11-29; revisit only for complex widgets, e.g. Radix for dialogs).
- Only build what the current ROADMAP phase needs.

## Commands
```sh
npm install        # install deps
npm run dev        # dev server at http://localhost:5173 (also serves /api/scan; key from .env.local)
npm run dev:phone  # same, exposed on your LAN for testing on a phone
npm test           # run Vitest once
npm run test:watch # Vitest in watch mode
npm run build      # type-check + production build to dist/
npm run preview    # serve the production build
```

## Layout
```
api/
  scan.ts      # POST /api/scan (Vercel Function) — thin wrapper
  _lib/        # scanReceipt: upload checks, Claude call, prompt + JSON schema + tests
src/
  lib/money/   # cents parsing/formatting, allocate(), splitBill() + tests
  lib/         # image.ts (shrink photo), scanApi.ts (call /api/scan) + tests
  state/       # bill draft reducer, derived totals/errors, localStorage, scan → draft + tests
  screens/     # Landing (#/), AddBill, AssignPeople, TipResults (#/split)
  components/  # shared UI (MoneyInput, StepIndicator, TopBar, Icon, ScanReceipt, ScreenCarousel)
  screens/Privacy.tsx # #/privacy — keep it true whenever what we send or store changes
  styles.css   # all styles; theme tokens at the top
public/        # favicon.svg (icon source), generated PNG icons + og-image.png, manifest.webmanifest, screens/ (landing screenshots)
scripts/       # make-icons.ps1 regenerates the PNGs from favicon.svg and og-image.html (uses Edge headless);
               # capture-screens.mjs retakes public/screens/*.webp from the running dev server
vite.config.ts # also a dev-only plugin serving /api/scan
.github/workflows/ci.yml # GitHub Actions CI: npm test + npm run build on every push and PR (no secrets)
```
