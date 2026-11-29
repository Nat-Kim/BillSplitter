# SplitIt — design

Calm, friendly, fast to use one-handed at a dinner table. Numbers are the hero.

## Signature: the receipt
Everyone at the table is holding the same object — the paper receipt — so the app ends on one.
- **Step 3 results are a printed slip:** torn zigzag edges top and bottom (CSS mask), centered letter-spaced heading, date/people/items line, a dashed rule, then each person as `Name ······ $51.54` (dot leaders, 28px total). Tapping a person "prints" their lines underneath, indented, also with leaders.
- **TOTAL under a double rule,** then the check line ("✓ Everyone's totals add up to …, exactly the bill.") as plain text on the paper — no tinted box.
- **The slip stays paper-light in dark mode** (`#ECEDE7`, a touch dimmer than white), like a real slip on a dark table. Everything inside uses the light palette.
- **Step 1's items card** has the same torn edge along the bottom (theme-colored, since it's an input surface). Step 2 stays plain — it's the working screen.
- Use the motif only in these two places. Everything else stays quiet.

## Principles
- Mobile-first (375px), single column, max content width 480px on larger screens.
- Primary action lives in a sticky bottom bar, reachable by thumb.
- **Tap targets ≥ 48×48px**, 8px minimum spacing between them.
- Money inputs use `inputmode="decimal"` so phones show a number pad.
- Step indicator at top: `1 Bill · 2 People · 3 Tip`. Back is always available.
- Respect `prefers-reduced-motion`; animations ≤ 200ms.
- WCAG AA contrast in both themes. Never rely on color alone (chips also show a check).

## Screens

### 1. Add bill
- Header: step indicator.
- Item list: receipt-style rows `[name] [$ price] [🗑]` with dashed dividers. Last row is always an empty "Add an item" row (dashed outline, + icon). Enter on name → price; Enter on price → next row.
- Prices tidy on blur (`$1200` → `1,200.00`). Errors show under the row after leaving the field, or for all fields when Next is tapped (focus jumps to the first one).
- Delete shows an "Undo" toast for 5s.
- No lede under the title — the screen is self-explanatory and the items need to be above the fold.
- "Tax & extras" card: Tax (with "Use a % instead" / "Enter the amount instead" link; in % mode the hint shows "13% of $98.50 = $12.81"), Service charge, and "+ Add a discount or coupon" (expands).
- "Receipt subtotal" card: optional; shows ✓ match or a warning with the difference.
- Sticky footer: subtotal + "with tax & extras" total on the left, **Next →** on the right (disabled with "Add an item to continue" until an item has a price).

### 2. Assign people
- "← Edit bill" link, title, lede.
- People card: name input + **Add** (Enter adds and keeps the keyboard up), then person chips: colored initials avatar, name, and running subtotal once it's above $0. Tap a chip → inline editor (rename / remove / cancel).
- "Just split evenly" switch card.
- "Who had what" card: one tappable row per item — name, price, and stacked avatars + names ("Alice & Bob", "Everyone"). Unassigned rows: thick warning-colored left border + "Needs someone". Header shows "3 of 5 assigned".
- **Assign tray**, docked above the footer when an item is selected: "Who had *Burger*? $15.00 ✕", then chips (Everyone + one per person; selected chips fill with the person's color and show a check), then "Split 2 ways · $7.50 each" and **Next item →** / **Done**. Opens itself on the first unassigned item once you leave the name field. Esc closes it.
- "Before tip" card once complete.
- Sticky footer: "Before tip $111.31" + **Next →**, or "Not ready yet / 2 items need someone" with a dimmed (still tappable) Next.
- Person palette: 8 colors per theme (`--pc0`…`--pc7`), white text on light-theme colors, dark text on dark-theme colors.

### 3. Tip & results
- "← Edit people", title "Here's the split".
- Tip card: tip in dollars top-right; segmented control 15% · 18% · 20% · 25% · Custom. Custom shows a [% | $] toggle + input. For percent tips, one line: "18% of $98.50 before tax" + a **Tip after tax** / **Tip before tax** link. Service-charge warning (warning tint) with a "Remove tip" link.
- The receipt slip (see Signature above).
- Below the slip: **Copy summary** (touch devices only — on desktop it's the footer button), then a row with "Preview summary" (left) and **Start new bill** (red, right, confirms).
- Sticky footer: "Bill total" + **Share** (touch devices) or **Copy summary**. Exactly one Copy button on screen at a time.

## Colors (CSS custom properties)
| Token | Light | Dark |
|---|---|---|
| `--bg` | `#FAFAF7` | `#121412` |
| `--surface` | `#FFFFFF` | `#1D201D` |
| `--text` | `#1B1F1B` | `#ECEFEA` |
| `--text-muted` | `#5D655D` | `#A3ABA2` |
| `--primary` (fresh green) | `#1F7A4D` | `#4CC58A` |
| `--on-primary` | `#FFFFFF` | `#0B1F14` |
| `--warning` | `#B45309` | `#F5A524` |
| `--danger` | `#B42318` | `#F97066` |
| `--border` | `#E3E5DF` | `#2E322E` |

Theme follows `prefers-color-scheme`; a toggle in the header overrides it (saved in `localStorage`).

## Typography
- UI: **Inter Variable**, self-hosted via `@fontsource-variable/inter` (bundled — no Google Fonts requests). Only the Latin file (~48 kB) loads for English text. Stylistic set `ss01` (open digits) for clearer prices. system-ui fallback.
- Numbers: Inter with `font-variant-numeric: tabular-nums` so columns align.
- Sizes: body 16px (prevents iOS zoom on inputs), labels 14px, person totals 24px/700, bill total 32px/700.

## Shape & spacing
- 4px spacing scale (8, 12, 16, 24, 32).
- Cards: 12px padding on both sides. Icon buttons at a card's edge use a negative margin so the 48px hit area overlaps the padding, not the content.
- Radius: 12px cards, 999px chips and buttons.
- Buttons: 52px tall, full width in the footer.
