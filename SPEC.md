# DivvyIt — spec

Split a restaurant bill fairly: everyone pays for what they had, plus their proportional share of tax and tip. Totals always match the bill to the cent.

## Features (v1)
- Enter receipt items manually (name + price), or **scan a receipt photo** to fill them in (see "Receipt scanning").
- Add people by name (2–20).
- Assign each item to one or more people; shared items split evenly among them.
- Optional bill-level discount (e.g. "$10 off" coupon).
- Enter tax as printed on the receipt, or as a rate ("Use a % instead": up to 3 decimals, e.g. 14.975; applied after discount, rounded half up — see CALCULATIONS.md). Switching back to an amount carries the computed value over.
- Optional service charge / auto-gratuity as printed on the receipt.
- Optional receipt subtotal, used only to warn if the items don't add up to it.
- Tip: presets 0% (default) / 15% / 18% / 20% / 25%, custom whole-number %, or custom dollar amount. Percent tips can be on the pre-tax or post-tax amount.
- Results: per-person total in large text; tap to expand the breakdown (each item with "split N ways", discount, tax, service charge, tip).
- Check line: everyone's totals add up to exactly the bill (items − discount + tax + service + tip).
- Warning when the receipt has a service charge and a tip is also set, with a one-tap "Remove tip".
- "Copy summary" (plain text for group chats; clipboard fallback for non-https pages; preview shown if copying fails) and a native Share button on touch devices that support it (https only).
- "Copy <name>'s slip": plain text of one person's breakdown (their items, discount, tax, service charge, tip and total), to send to just that person.
- "Start new bill" clears everything (with confirm).
- Bill is saved in `localStorage` so a refresh doesn't lose it. "New bill" clears it.
- Privacy page (`#/privacy`), linked from the landing footer and the scan note: what stays on the phone, what scanning sends (to Anthropic) and what isn't kept, and hosting (Vercel; IP used for the scan rate limit). Update it whenever that changes. It ends with a Contact section: `hello@divvyit.ca` (also a Contact link in the landing footer).
- Link preview (Open Graph image + text) and app icons, so the link looks right in group chats and "Add to Home Screen" gets a proper icon (opens at `#/split`).

## The 3-step flow

### 1. Add bill
- "Scan a receipt" at the top (a big button while the bill is empty, a small "Scan a receipt instead" link once it has items).
- Add items: name (optional, defaults to "Item 1"…) and price.
- Edit or delete any item (with Undo). Running subtotal shown at the bottom.
- Enter tax, service charge, optional discount, and optional receipt subtotal check.
- "Start over" clears the bill (with confirm).
- **Next** is enabled once there's at least one item with price > $0.

### 2. Assign people
- Add people (name required, unique ignoring case, max 24 chars, 2–20 people). Tap a person to rename or remove (with Undo).
- Tap an item, then tap who had it in the tray; tap several people for a shared item. Shortcut: "Everyone". "Next item" walks the list.
- "Just split evenly" toggle: ignores per-item assignments (they're kept for when it's turned off).
- Each person shows a live item subtotal; once everything is assigned, a "Before tip" card shows each person's total with tax & extras.
- Unassigned items are flagged "Needs someone". **Next** needs 2+ people and every item (over $0) assigned; tapping it while blocked jumps to the problem.

### 3. Tip & results
- Pick a tip option; tip amount shown in dollars, with "18% of $98.50 (before tax)".
- Each person's total, tap to expand the breakdown.
- Check line confirms the totals match the bill; footer shows the bill total.
- Copy summary / Share, plus a copy button per person for their own slip. "Edit people" to go back, "Start new bill" to start over.

## Receipt scanning
- Tap "Scan a receipt" → the phone offers the camera or the photo library. The photo is shrunk in the browser (1600px long side, JPEG) and sent to `/api/scan`, which asks Claude (Anthropic's API) to read it. Under the button: "Your photo is sent to our AI provider to read it." The photo isn't stored or logged by us.
- While reading (~5 s): "Reading your receipt…" with **Cancel**.
- A scan **replaces** the items and charges (tax, service charge, discount, receipt subtotal). People are kept; who-had-what is cleared. The tip choice is kept unless the receipt has a tip written on it (see edge cases). If the bill already has items, it asks first.
- Afterwards: "Scanned N items. Check them against your receipt.", the total check (✓ or a warning — see CALCULATIONS.md Example 6), any warnings, and an **Undo** toast (8 s) that restores the bill as it was.
- The user always reviews Step 1 before Next; manual entry is the fallback for everything.
- Cost: well under 0.1¢ per scan (Claude Haiku 5.5, low effort; was ~2¢ on Opus 5.5). Spending is capped by the prepaid Anthropic credit balance.

## Edge cases
| Case | Behavior |
|---|---|
| Item with no one assigned | Block step 3; highlight the item. |
| Person assigned nothing | Allowed; owes $0.00 (no tax/tip share). |
| Shared item doesn't divide evenly | Extra pennies go to earlier people in the list (see CALCULATIONS.md). |
| Discount > subtotal | Rejected with inline error. |
| Tax or tip of $0 | Allowed. |
| $0 item | Allowed (e.g. comped dish); contributes nothing. |
| Price input | Accepts `12`, `12.3`, `12.34`, `$12.34`, `1,234.56` (commas only as thousands separators); rejects negatives, letters, >2 decimals, and `12,50` ("use a dot for cents"). Max $10,000 per item, $100,000 for bill-level amounts. |
| Item with a name but no price | Blocks Next ("Add a price"). |
| Items don't match receipt subtotal | Warning only; doesn't block. |
| Removing a person | Their items become unassigned (or reassigned if others share them). |
| Duplicate person name | Rejected. |
| Scan: "2 × Beer 14.00" | Two "Beer" items of 7.00; uneven amounts split with `allocate` (3 × 10.00 → 3.34 / 3.33 / 3.33). More than 10 units → one item, "12× Wings". |
| Scan: several tax lines (GST + PST) | Added together into the tax amount. |
| Scan: a price or charge it can't read | Price kept as printed so the normal price error shows; an unreadable charge is left empty with a warning ("Couldn't read the tax…"). |
| Scan: items don't add up to the printed total | Warning with both amounts; doesn't block. |
| Scan: tip written on the receipt | Pre-fills Step 3 as a custom $ tip; the scan note says "Tip of $X from the receipt is set for step 3." Undo restores the previous tip choice. A total that includes the tip still counts as a match. Suggested-tip guides ("18% = $12.50") are not a tip. No tip, a $0 tip, or an unreadable one (with a warning) keep the current tip choice. |
| Scan: not a receipt / too blurry | "Couldn't read that receipt. Try a flat, well-lit photo…"; bill unchanged. |
| Scan: offline, scanner busy or not set up | A clear message under the button; bill unchanged. |
| Scan: more than 5 scans a minute from one IP | Vercel Firewall answers 429 → "Too many scans in a row. Wait a few minutes…"; bill unchanged. |
| Scan: photo the browser can't open (e.g. HEIC on desktop Chrome) | "Couldn't open that photo. Try a JPEG or PNG." |
| Very long names | Truncated with ellipsis in chips; full name in breakdown. |

## Out of scope (v1)
- Accounts, login, sync, or a database (the only server code is the receipt scanner, `api/scan`)
- Ads, or analytics beyond Vercel Web Analytics' anonymous visit counts (may be added if the app goes public; don't claim "no ads" or "no tracking" in the UI)
- Payment integrations (Venmo, e-Transfer, etc.)
- Multiple currencies or currency conversion
- Itemized tax rates (e.g. alcohol taxed differently) — one tax amount per bill
- Uneven splits of a single item (e.g. 70/30) — shared items split evenly
- Bill history beyond the current bill
