# Phase 6 — Receipt scanning: plan

> **Status (2026-12-03): built and live.** Kept as the design record. Where the build differs from the plan below:
> - Open questions answered: `@anthropic-ai/sdk` added; model Opus 5.5 at low effort (first real scan: 2,941 in / 250 out tokens ≈ 1.7¢); "2 × Beer" expands into separate items; a scan **replaces** the items; a tip written on the receipt was at first only used by the total check; since 2026-12-03 it **pre-fills Step 3** as a custom $ tip.
> - The photo picker has no `capture` attribute, so phones offer both camera and library.
> - Errors show under the scan button (not in a toast); success shows an Undo toast.
> - Not done yet: the accuracy check (§5, only one receipt tested) and the Vercel rate-limit rule (§4) — see ROADMAP.md follow-ups.

**Approach (decided 2026-12-02):** the phone sends a photo to one Vercel Function, which asks a Claude vision model to read it and returns structured JSON. That JSON fills in Screen 1, and the user reviews it before continuing. Manual entry stays as the fallback.

## How it works

```
[Screen 1] "Scan receipt" → pick/take photo
   → shrink in browser (canvas, ~1600px long side, JPEG ~0.8 → ~200–500 KB)
   → POST /api/scan  { image: base64, mediaType: "image/jpeg" }
[api/scan.ts]  check size + origin → Claude (vision + structured output) → JSON
[browser]  scanToDraft(json) → dispatch applyScan → Screen 1 filled in, "Check against your receipt" banner + Undo
```

## 1. Server: `api/scan.ts` (Vercel Function)

- A standard Web handler (`export async function POST(request: Request)`), Node runtime. Vercel deploys anything under `api/` automatically, so no `vercel.json` is needed.
- **Dependency:** `@anthropic-ai/sdk`, used only in this function and never bundled into the client. *(Needs your OK per CLAUDE.md.)* No zod: the output schema is a plain JSON Schema object.
- **API key:** `ANTHROPIC_API_KEY` in Vercel's project env vars (Production + Preview), and `.env.local` for local dev (already ignored by git via `*.local`).
- **Checks before calling the model** (each returns a 4xx without spending anything):
  - The image must be under ~1.5 MB and be JPEG, PNG or WebP.
  - The `Origin` header must be our domain or localhost. This only stops casual misuse.
- **Model call:**
  - Model `claude-opus-5-5` with `output_config: { effort: "low", format: { type: "json_schema", schema } }`. Thinking is always on with this model; effort decides how much. Start at `low` and raise it only if the sample receipts show errors (§5).
  - `max_tokens: 16000`, non-streaming.
  - Server-side refusal fallback on (`betas: ["server-side-fallback-2026-07-01"]`, `fallbacks: "default"`). It's unlikely to fire on receipts; check `stop_reason` before reading the JSON.
- **Prompt (system):** "You read restaurant receipts…", with these rules:
  - Write prices exactly as printed, normalized to `1234.56` form (dot for decimals, no currency sign).
  - One entry per printed line; put the quantity in `quantity`.
  - Leave out subtotal, total, payment and change lines from `items`.
  - Each tax line goes in `taxes`.
  - Gratuity or service charge added by the restaurant goes in `serviceCharge`; a tip the customer wrote goes in `tip`.
  - Discounts, comps and coupons go in `discounts` as positive amounts.
  - If it isn't a receipt, or can't be read, set `readable: false`.
- **Response schema:**
  ```jsonc
  {
    "readable": true,
    "items": [{ "name": "Margherita", "quantity": 1, "lineTotal": "18.00" }],
    "taxes": ["2.34"],            // GST + PST etc. → summed in cents on the client
    "serviceCharge": "",          // "" = none
    "discounts": [],
    "tip": "",                    // a tip already written on the receipt, if any
    "subtotal": "36.00",          // printed, for the existing cross-check
    "total": "42.10"              // printed, for the new "matches receipt" check
  }
  ```
  Money comes back as **strings**, not numbers. The draft already stores raw strings, and `parseCents` checks every value, so no float ever touches money.
- **Privacy:**
  - The function doesn't store or log the image.
  - Logs contain only the outcome, how long it took and token counts, never receipt contents.

## 2. Client: pure logic in `src/state/scan.ts` (+ tests)

`scanToDraft(result, draft)` is a pure function that returns the new draft. It does no React work and no money arithmetic outside `src/lib/money`.

- Check every money string with `parseCents`. Items that fail keep their text but end up blank-priced, so the existing "Add a price" error points the user at them.
- **Quantities:**
  - `quantity > 1`: expand into N items of the same name ("Beer", "Beer"), so different people can be assigned each one.
  - Unit prices come from `allocate(lineTotal, [1,1,…])`, so the expanded items always add up exactly to the line total.
  - Cap at 10: above that, keep the line as one item.
- **Charges:**
  - `taxes`: add up in cents, then set `tax` with `taxMode: 'amount'`.
  - `discounts`: add up into `discount`.
  - `subtotal` goes into `receiptSubtotal`, which reuses the existing warning.
- **Tip written on the receipt:** pre-fill tip as `customAmount`. *(Open question 3.)*
- **Total check:** compare the printed `total` with what the scan adds up to: items − discount + tax + service + tip, computed with `src/lib/money`.
  - If they match, show "✓ Matches the receipt total."
  - If not, show a warning. Like the subtotal warning, it doesn't block.
- **Tests:**
  - Quantity expansion adds up exactly (e.g. 3 × for $10.00 → 3.34/3.33/3.33).
  - Several tax lines are added up.
  - Bad or empty strings are handled.
  - `readable: false` is handled.
  - A huge quantity stays as one line.
  - The total check passes and fails as expected.
  - Plus a fixture or two from real scans.

## 3. Client: UI (Screen 1, `AddBill.tsx`)

- **"Scan receipt" button:**
  - Most prominent when the bill is empty; a smaller secondary action once items exist.
  - Uses `<input type="file" accept="image/*" capture="environment">`. On phones this offers camera or library; on desktop, a file picker.
- **If the bill already has items:** ask "Replace current items?" Scanning always replaces items and charges and keeps the people and the tip choice.
- **Shrinking the photo** happens in `src/lib/image.ts`: `createImageBitmap` with `imageOrientation: 'from-image'` fixes phone rotation, then a canvas makes the JPEG.
- **Loading state:** the receipt sheet shows a skeleton with "Reading your receipt…" (~5–15 s). There's a Cancel button (AbortController).
- **Errors** show a toast, and the bill is left untouched:
  - Network error: "Couldn't reach the scanner. Check your connection."
  - Not a receipt or unreadable: "Couldn't read that receipt. Try a flatter, well-lit photo."
  - Rate limited: "Too many scans, try again in a minute."
- **After a successful scan:**
  - A banner says: "Check the items against your receipt." It's dismissable.
  - Undo restores the previous draft. The reducer gets an `applyScan` action that keeps the previous draft so Undo can restore it.
- **Privacy line** near the button: "Your photo is sent to our AI provider to read the items." It promises nothing about ads or tracking (CLAUDE.md rule).
- **Offline:** the PWA is offline-capable, so when `navigator.onLine` is false, hide or disable Scan.

## 4. Cost & abuse protection (no login, so the endpoint is public)

- **Hard cap:** set a monthly spend limit on the Anthropic Console workspace that holds this key. This is the real backstop.
- **Rate limit per IP:** use a Vercel Firewall rate-limit rule on `/api/scan`, e.g. 10 requests/min and 50/day. Check what your plan includes.
- **Cheap rejections:** the size cap, type check and Origin check above all reject before any tokens are spent.
- **Rough cost:**
  - Each scan uses about 2–3k input tokens (image + prompt) and about 1–2k output tokens, thinking included.
  - On Opus 5.5 ($4/$20 per million tokens) that's about **4–5¢ per scan**.
  - Haiku 5.5 would be a fraction of a cent. It's worth comparing on the sample set (§5) before going public.

## 5. Checking accuracy

- Collect about 10–20 of your own receipt photos: good and bad lighting, long receipts, tax-inclusive receipts, a non-English one if possible. For each, hand-enter the correct answer as JSON.
- Keep them in a git-ignored folder (`fixtures-private/`), since real receipts are personal.
- `scripts/eval-scan.ts` runs every photo through the same prompt and reports:
  - how many items match exactly
  - whether the tax is right
  - whether the scan matches the printed total
- Each run costs real money (about $1 for 20 photos on Opus), so we run it only with your OK. Use it to pick the effort level, and Opus vs Haiku.

## 6. Local dev

`npm run dev` (Vite) doesn't run `api/` functions. Two ways to fix that:
- **Recommended:** a small dev-only Vite plugin in `vite.config.ts` that routes `/api/scan` to the same handler. `npm run dev:phone` keeps working for testing the camera on a real phone, and there's no new tool to install.
- Or use `vercel dev`, which needs the Vercel CLI.

## 7. Doc updates (same change)

- CLAUDE.md: replace "No server" with "One serverless function (`api/scan`), no database". Add `api/` to the layout and the env var to the commands section.
- SPEC.md: a scanning section (flow, replace vs. append, errors) and the edge cases (quantity expansion, multiple taxes, total mismatch).
- CALCULATIONS.md: a worked example of quantity expansion, with its unit test (CLAUDE.md rule).
- ROADMAP.md: mark the Phase 6 approach as decided and link this plan.

## Build order

1. `src/state/scan.ts` + tests, using hand-written JSON fixtures (no API needed).
2. `api/scan.ts` + the dev Vite plugin. Try it with a couple of photos.
3. Shrinking the image + the UI on Screen 1 (button, loading, errors, banner, Undo).
4. Spend limit + Vercel rate-limit rule, then deploy to a Preview URL and test on a phone.
5. Accuracy run (§5) to settle effort and model, then docs, then production.

## Open questions

1. **OK to add `@anthropic-ai/sdk`** (server-only)?
2. **Model:** start on Opus 5.5 (~4–5¢/scan) and compare with Haiku 5.5 on your sample set, or go straight to the cheaper one?
3. **A tip written on the receipt:** pre-fill it on Screen 3, or ignore it? Usually the tip is decided at the table, after the receipt is printed.
4. **Quantity lines:** expand "2 × Beer" into two items (better for assigning people), or keep it as one line?
5. **Scan when items already exist:** replace (proposed), or offer "add to bill" too?
