# SplitIt — roadmap

Each phase ends with passing tests and something you can try. Don't start a phase before the previous one is done.

## Phase 1 — Math + tests
- Scaffold Vite + React + TS + Vitest.
- `src/lib/money/`: `parseCents("12.34")`, `formatCents(1234)`, `allocate()`, `splitBill()`.
- Unit tests for all 5 CALCULATIONS.md examples, plus: sum invariant, all-zero weights, parsing edge cases.
- **Done when:** `npm test` is green; no UI yet.

## Phase 2 — Manual entry UI
- Screen 1: add/edit/delete items, tax, discount, running subtotal.
- Money input component with validation; theme tokens (light only; dark mode was dropped 2026-12-02).
- Save bill to `localStorage`.
- **Done when:** you can enter a full receipt on a phone and refresh without losing it.

## Phase 3 — Assign people
- Screen 2: add/rename/remove people, toggle chips per item, "Everyone" shortcut.
- Live per-person subtotals; block Next while items are unassigned.
- **Done when:** Example 1 can be entered end-to-end and subtotals match.

## Phase 4 — Tip & results & sharing
- Screen 3: tip presets/custom, per-person totals with expandable breakdown.
- Share via Web Share API; copy-to-clipboard fallback.
- "New bill" with confirm.
- **Done when:** all 5 examples produce the exact documented totals in the UI.

## Phase 5 — Deploy
- Static host (Netlify, Vercel, or GitHub Pages) with HTTPS.
- Add PWA manifest + icons so it can be added to the home screen; works offline.
- **Done when:** the app loads on a real phone from a public URL.

## Phase 6 — Receipt scanning
- Take/upload a photo → extract items + prices → pre-fill Screen 1 for review.
- Decide on approach first (on-device OCR vs. a vision API); privacy note if images leave the device.
- Manual entry stays the fallback; user always reviews before continuing.

## Phase 7 — Polish
- Accessibility pass (screen reader labels, focus order, contrast check).
- Micro-interactions, empty states, haptics where supported.
- Uneven item splits, per-person "paid" checkoffs, Lighthouse ≥ 95.
