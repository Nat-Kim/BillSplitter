# DivvyIt — roadmap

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
- Add PWA manifest + icons so it can be added to the home screen; works offline. *(Manifest, icons and link preview done 2026-12-03; offline support (service worker) not done — optional, scanning needs a connection anyway.)*
- **Done when:** the app loads on a real phone from a public URL.

## Phase 6 — Receipt scanning ✅ (shipped 2026-12-03)
- Take/upload a photo → extract items + prices → pre-fill Screen 1 for review.
- Approach decided 2026-12-02: a vision API (Claude, via one Vercel Function), not on-device OCR. Privacy note under the button. Details and reasoning: [PHASE6-PLAN.md](PHASE6-PLAN.md).
- Manual entry stays the fallback; user always reviews before continuing.
- **Follow-ups:**
  - Accuracy check on 10–20 varied receipts (only one tested so far); then decide effort level and whether Claude Haiku 5.5 is accurate enough (much cheaper).
  - 2026-12-08: switched Opus 5.5 → Haiku 5.5 (~40× cheaper) to test the cheapest option first on real receipts. If accuracy is poor, try Sonnet 5.5 next, then back to Opus.
  - 2026-12-08: Haiku 5.5 checked in real use on ~5 receipts — accurate enough; keeping it. Still worth watching hard cases (long or faded receipts, discounts, handwritten tips); if misses show up, try Sonnet 5.5.
  - ~~Vercel Firewall rate-limit rule on `/api/scan`~~ Done 2026-12-03: fixed window, 5 requests / 60 s per IP → 429 (app shows "Too many scans in a row…").
  - ~~Decide whether a tip written on the receipt should pre-fill Step 3~~ Done 2026-12-03: it pre-fills as a custom $ tip.

## Phase 7 — Polish
- ~~Accessibility pass (screen reader labels, focus order, contrast check).~~ Done 2026-12-08: every screen reviewed; focus moves to the new heading on page/step change, assign tray and name editor manage focus, tip presets are a real radio group, per-page titles, contrast ≥ 4.5:1 for text and ≥ 3:1 for field outlines. Not yet tried with a real screen reader.
- ~~Lighthouse ≥ 95~~ Done 2026-12-08 (mobile): landing 98 / 100 / 100 / 100; calculator (`#/split`) performance 95.
- ~~Micro-interactions, empty states, haptics where supported.~~ Done 2026-12-08: step 2's empty state guides adding people and doesn't flag items until there's someone to assign; stamps land on assign, new rows and person chips slide in, the register amount pulses on change, 10ms vibration on assign/copy (Android). All ≤ 200ms, off with reduced motion (DESIGN.md → Principles).
- ~~Phone layout: less above the fold~~ Done 2026-12-08: step 2's item list starts ~140px higher (no lede or switch hint on phones, name field folds into a "+ Add" chip, unassigned items are one line with a "?" stamp); step 1 drops the second wordmark and item names fit; step 3's date line stays on one line. Also fixed: the tray hid the selected row, and deleting an item or tapping Undo opened the keyboard over the toast. Checked in a 375px emulator and on desktop; not yet re-checked on a real phone.
- ~~Contact email~~ Done 2026-12-09: `hello@divvyit.ca` via Cloudflare Email Routing, forwarded to a separate DivvyIt Gmail (replies come from that Gmail; sending as `hello@` would need a paid mailbox or SMTP service). Shown as a Contact link in the landing footer and a Contact section on the Privacy page; the address lives in `src/lib/support.ts`. Keep auto-renew on for divvyit.ca — if the domain lapses, the address stops working.
- ~~Landing footer and header~~ Done 2026-12-09: the footer is a dashed rule with the brand on the left and a row of links (Privacy, Contact, Support DivvyIt), wrapping under the brand on phones; the header button is gone, since the bar isn't sticky and it duplicated the hero's "Split a bill".
- Uneven item splits.
  - ~~Per-person "paid" checkoffs~~ Dropped 2026-12-08: not needed; DivvyIt stops at the totals.
  - Uneven splits — not started.

## Growth
- Search engines: `public/robots.txt` and `public/sitemap.xml` added 2026-12-10 (one URL: hash routes are the same page to Google). Still to do by hand: verify divvyit.ca in Google Search Console (DNS TXT record in Cloudflare), submit the sitemap, then import into Bing Webmaster Tools. Add each new real page (not `#/` routes) to the sitemap.
- Search wording: done 2026-12-10. Tab title "DivvyIt — Bill Splitter & Tip Calculator" (og:title kept friendlier for chat previews), new meta description, hero eyebrow and lede, and step 1 now mentions scanning. 
- Structured data: done 2026-12-10. `WebSite` + `WebApplication` JSON-LD in `index.html` (site name, free web app). No ratings until there are real ones.
- Landing FAQ: done 2026-12-10. Eight questions in `src/lib/faq.ts`, shown as a `<details>` list and written into `index.html` as `FAQPage` structured data at build time (Google no longer shows FAQ rich results for most sites; this is for Bing and AI search).
- Later, not now: prerender the landing page (Google already renders it; helps non-JS crawlers), and content pages such as a tip calculator. First get real users (decided 2026-12-10). Before building: SPEC.md still lists them as out of scope for v1 (move them into scope), and decide how people enter them (shares like "3 slices vs 1", percentages, or dollar amounts). `allocate()` already splits by weights, so the math needs a new worked example + test, not a new rule.
