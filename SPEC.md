# SplitIt — spec

Split a restaurant bill fairly: everyone pays for what they had, plus their proportional share of tax and tip. Totals always match the bill to the cent.

## Features (v1)
- Enter receipt items manually (name + price).
- Add people by name (2–20).
- Assign each item to one or more people; shared items split evenly among them.
- Optional bill-level discount (e.g. "$10 off" coupon).
- Enter tax as printed on the receipt, or as a rate ("Use a % instead": up to 3 decimals, e.g. 14.975; applied after discount, rounded half up — see CALCULATIONS.md). Switching back to an amount carries the computed value over.
- Optional service charge / auto-gratuity as printed on the receipt.
- Optional receipt subtotal, used only to warn if the items don't add up to it.
- Tip: presets 15% / 18% (default) / 20% / 25%, custom whole-number %, or custom dollar amount. Percent tips can be on the pre-tax or post-tax amount.
- Results: per-person total in large text; tap to expand the breakdown (each item with "split N ways", discount, tax, service charge, tip).
- Check line: everyone's totals add up to exactly the bill (items − discount + tax + service + tip).
- Warning when the receipt has a service charge and a tip is also set, with a one-tap "Remove tip".
- "Copy summary" (plain text for group chats; clipboard fallback for non-https pages; preview shown if copying fails) and a native Share button on touch devices that support it (https only).
- "Copy <name>'s slip": plain text of one person's breakdown (their items, discount, tax, service charge, tip and total), to send to just that person.
- "Start new bill" clears everything (with confirm).
- Bill is saved in `localStorage` so a refresh doesn't lose it. "New bill" clears it.

## The 3-step flow

### 1. Add bill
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
| Very long names | Truncated with ellipsis in chips; full name in breakdown. |

## Out of scope (v1)
- Accounts, login, sync, or a backend
- Ads, tracking, analytics (not in v1, but may be added if the app goes public; don't claim "no ads" or "no tracking" in the UI)
- Receipt photo scanning (Phase 6)
- Payment integrations (Venmo, e-Transfer, etc.)
- Multiple currencies or currency conversion
- Itemized tax rates (e.g. alcohol taxed differently) — one tax amount per bill
- Uneven splits of a single item (e.g. 70/30) — shared items split evenly
- Bill history beyond the current bill
