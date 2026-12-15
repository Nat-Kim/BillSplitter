# DivvyIt — design

Calm, friendly, fast to use one-handed at a dinner table. Numbers are the hero.

## Direction: receipt-flavored
Everyone at the table is holding the same object — the paper receipt — so the app *is* one: a receipt that fills in as you go. Receipt-flavored, not a costume: a modern app underneath, with a few strong signatures.

**The four signatures** (use these; don't add more motifs):
1. **Paper** — warm off-white thermal paper with zigzag torn edges.
2. **Mono receipt type** — JetBrains Mono for receipt lines, prices and receipt labels (`ITEMS`, `TAX`, `TOTAL`, letter-spaced caps). Inter for everything you read as UI: buttons, hints, errors, headings.
3. **Rules and leaders** — dashed rules between sections, a double rule above totals, dot leaders between a label and its amount.
4. **Stamps** — people appear as rubber-stamp initials (outlined circle, slightly rotated) beside receipt lines.

**Three surfaces, never mixed up:**
- **Table** — the page background: linen.
- **Paper** — receipts and the phone input sheet. Warm off-white; everything on paper uses the paper palette.
- **Register** — the sticky bottom bar on phones. **Always dark** — the one dark surface. It's the machine the paper comes out of; the primary button is its "print" key. Desktop has no register (see Layout).

Thermal red is used for problems printed on paper ("NEEDS SOMEONE"). Green is for actions.

## Layout
### Phone (< 960px) — you're holding the receipt
- Single column, content max 520px, centered.
- Table band at top: the app icon (`public/favicon.svg`, 28px; 32px on desktop) beside the wordmark (`DIVVYIT`, mono, letter-spaced; both link to the landing page) and a muted **← Home** link on the right, then the step indicator as pills.
- Each screen is **one paper sheet** with a torn top edge. Sections inside it are separated by dashed rules (no cards).
- Inputs are written straight on the paper: transparent, mono, with a dotted baseline; focus shows a light green wash and a solid green underline.
- The register is docked at the bottom; the assign tray (step 2) rises out of it.

### Desktop (≥ 960px) — the receipt lies on the table
- Two columns, max 1200px: a **white panel** on the left (normal Inter form fields, 10px-radius filled inputs) and **the receipt** on the right.
- The receipt column is sticky so it stays in view while you scroll the panel. It's tilted slightly (0.6°) with a soft shadow and torn edges top and bottom. It is a read-only mirror of the panel — never an input surface.
- **No register on desktop.** Its content (totals + the primary button) sits at the end of the panel, under a divider. Nothing is docked to the bottom of the window.

## Principles
- Mobile-first (375px).
- Primary action lives in the register, reachable by thumb.
- **Tap targets ≥ 48×48px**, 8px minimum spacing between them. Receipt lines that are tappable are ≥ 48px tall even though real receipts are denser.
- Money inputs use `inputmode="decimal"` so phones show a number pad.
- Back is always available.
- Respect `prefers-reduced-motion`; animations ≤ 200ms.
- Motion is feedback, not decoration (`src/components/motion.ts`): rows and person chips slide in when *added* (never when a screen opens), a stamp lands when someone is assigned, and the register's amount pulses when it changes. A 10ms vibration (Android only) when assigning someone or copying a summary. Don't add more without a reason.
- WCAG AA contrast in every surface (paper, table, panel, register). Never rely on color alone (stamps show initials; selected chips show a check; problems also show text).

## Screens

### 0. Landing (`#/`)
Hash routes: `#/` is the landing page, `#/split` is the calculator (works on any static host, Back works). The wordmark links home.
- On the table, max 1120px. Header: wordmark only. It isn't sticky, so a header button would only duplicate the hero's **Split a bill** right below it. The hero and closing buttons read **Continue your bill** when a draft has a price or a person.
- Hero: headline + lede + **Split a bill →**, and a tilted paper receipt of the sample dinner (`src/state/sample.ts`, computed by `splitBill`, so the numbers are real) with stamps, totals and the per-person block.
- The problem: three pain cards (napkin math, "split it evenly", pennies that don't add up), then an "Even isn't fair" slip comparing the even split to DivvyIt's for the same dinner.
- The fix: the three steps, then a carousel of real screenshots, one per step (`src/components/ScreenCarousel.tsx`). Phones see phone shots in a black phone frame; from 960px, desktop shots in a simple browser frame (`<picture>` at the app's breakpoint, so each device downloads only its own set). It advances every 5s and can be swiped; it pauses on hover, keyboard focus, off screen and in a hidden tab, stops for good once someone swipes or taps a dot (no pause button), and doesn't start with reduced motion. Regenerate the shots with `node scripts/capture-screens.mjs` (dev server running) whenever the screens change.
- Why it works: six features with a green left rule.
- FAQ: questions as native `<details>` rows between dashed rules (whole row tappable, ≥ 48px, chevron turns when open). From 960px the heading sits in a left column (1/3) and the questions fill the rest, so the row spans the full width like the sections above. Text lives in `src/lib/faq.ts`, which also feeds the `FAQPage` structured data written into `index.html` at build time; keep answers true to the app.
- Closing call to action in register colors, then a footer under a dashed rule: wordmark and "No login. Your bill is saved on your device." on the left, a row of **Privacy**, **Contact** (mailto `hello@divvyit.ca`) and, if set, **Support DivvyIt** links (on the right from 720px; wrapped under the brand on phones).

### Privacy (`#/privacy`)
Table background with one paper sheet (max 640px) of plain-language text: sections under dashed rules, links in green, "Split a bill →" at the end. "← Home" in the top bar.

### Icon & link preview
Icon: a paper receipt torn into two halves on DivvyIt green (`public/favicon.svg`). Link preview (`og-image.png`, 1200×630): headline on linen with a tilted per-person receipt. Regenerate PNGs with `scripts/make-icons.ps1`.

### 1. Add bill
**Phone (paper sheet):**
- Sheet header: `BILL · <date> · <time>` in muted mono, centered (no second wordmark: the top band has it).
- `ITEMS` label with the count on the right. Each row: name input, price input (right-aligned, tabular), delete (48px hit area overlapping the paper padding). Last row is always the dashed "ADD AN ITEM" row. Enter on name → price; Enter on price → next row.
- Prices tidy on blur (`$1200` → `1,200.00`). Errors show under the row after leaving the field, or for all fields when Next is tapped (focus jumps to the first one).
- Delete shows an "Undo" toast for 5s.
- Dashed rule, then `TAX` (with "Use a % instead" / "Enter the amount instead"; in % mode the hint shows "13% of $98.50 = $12.81"), `SERVICE CHARGE`, and "+ Add a discount or coupon" (expands).
- Dashed rule, then `RECEIPT SUBTOTAL` (optional): ✓ match or a warning with the difference.
- "Start over" (muted, centered) at the end of the sheet.
- Register: subtotal + "with tax & extras" total on the left, **Next →** on the right (disabled with "Add an item to continue" until an item has a price).

**Desktop:** the panel is titled "What's on the bill?". Items sit on a grid (Item | Price 150px | delete) under "Item" / "Price" column headings. Tax & extras are side-by-side fields with the label above and the hint below; the discount field and receipt subtotal follow the same two-column grid. The subtotal and **Next →** end the panel. The receipt prints the items with dot leaders, then SUBTOTAL / DISCOUNT / TAX / SERVICE, a double rule, TOTAL, and faded placeholder lines `SPLIT BETWEEN ··· STEP 2` and `TIP ··· STEP 3`.

### 2. Assign people
**Phone (paper sheet):**
- "← Edit bill" link, title "Who's splitting?" (no lede on phones; the empty-state notes guide instead).
- `PEOPLE` section: name input + **Add** (Enter adds and keeps the keyboard up), then person chips: stamp, name, and running subtotal once above $0. Tap a chip → inline editor (rename / remove / cancel). With 2+ people, the name field folds into a dashed **+ Add** chip at the end of the chips when you tap an item or **Next item** (never while a name is typed), and starts folded when you come back to the step; tapping **+ Add** opens it with the keyboard up.
- "Just split evenly" switch, one line (its description shows on desktop only).
- **Empty state (no people yet):** a muted hint under the name field ("Start with your name, then add everyone else at the table."; with one person: "Now add who else is at the table."), a note in `WHO HAD WHAT` ("Once people are added, tap each item to pick who had it."), no "3 of 5" count, and no NEEDS SOMEONE flags — on the desktop receipt either. Items only become problems once there's someone to assign.
- `WHO HAD WHAT` with "3 of 5" on the right, and "Tap an item to pick who had it." until the first one is assigned. One tappable row per item: item name + leaders + price, with stamps (overlapping) and names ("Alice & Bob", "Everyone") underneath. Unassigned rows are one line in thermal red with a dashed "?" stamp before the name (the "3 of 5" count and the register say what's missing; desktop rows also say **Needs someone**). The selected row gets the green wash.
- **Assign tray** in the register (dark), when an item is selected: "Who had *Burger*? $15.00 ✕", chips (Everyone + one per person; selected chips fill with the person's register-palette color and show a check), "Split 2 ways · $7.50 each" and **Next item →** / **Done**. Opens itself on the first unassigned item once you leave the name field. Esc closes it.
- `BEFORE TIP` section (each person's total with tax & extras) once complete.
- Register: "Before tip $111.31" + **Next →**, or "Not ready yet / 2 items need someone" with a dimmed (still tappable) Next.

**Desktop:** the assign tray opens inline, attached under the selected item (green outline around both), instead of in a register. "Before tip" / "Not ready yet" and **Next →** end the panel. The receipt shows each item with its stamps (or the red NEEDS SOMEONE line), SUBTOTAL / TAX, a double rule, BEFORE TIP total, then a `PER PERSON` block: each person's before-tip total once everything is assigned, `--.--` until then.

### 3. Tip & results
**Phone (paper sheet = the final slip):**
- "← Edit people", title "Here's the split".
- `TIP` line with the amount on the right; segmented control 0% · 15% · 18% · 20% · 25% · Custom (0% is the default). Custom shows a [% | $] toggle + input. For percent tips, one line: "18% of $98.50 before tax" + **Tip after tax** / **Tip before tax**. Service-charge warning with "Remove tip".
- Dashed rule, then one row per person: stamp, NAME, leaders, total (24px bold mono). Tapping a person "prints" their lines underneath, indented (items with "split N ways", discount, tax, service, tip), plus **Copy <name>'s slip**.
- Double rule, `TOTAL`, then the check line ("✓ Everyone's totals add up to …, exactly the bill.") as plain text on the paper.
- Below: **Copy summary** (touch devices only — elsewhere it's the register button), then "Preview summary" (left) and **Start new bill** (red, right, confirms).
- Register: "Bill total" + **Share** (touch devices) or **Copy summary**.

**Desktop:** the panel has the tip, a bill summary (Items, Discount, Tax, Service, Tip, **Bill total**), a full-width **Copy summary** (or **Share** on touch screens), then "Preview summary" / **Start new bill**. The right column shows **one torn-off slip per person**, side by side and each tilted a little differently: stamp + NAME, their lines, a double rule, `OWES $19.00`, and **Copy <name>'s slip** under it. Below the slips, a dashed proof strip: `19.00 + 22.27 + 2.62 = $43.89 ✓ Exactly the bill, to the cent`.

**Copy buttons:** **Copy summary** copies everyone's totals (one per screen: in the register or below the slip, never both). Each **Copy <name>'s slip** copies just that person's breakdown.

## Colors (CSS custom properties)
| Token | Value | Use |
|---|---|---|
| `--bg` (table) | `#E6E1D3` | Page background |
| `--surface` | `#FFFFFF` | Desktop panel |
| `--field` | `#F3F4EF` | Filled inputs (desktop) |
| `--text` | `#1B1F1B` | |
| `--text-muted` | `#4F5549` | On the table / panel |
| `--primary` | `#1F7A4D` | |
| `--warning` | `#B45309` | |
| `--danger` | `#B42318` | |
| `--border` | `#D9D5C8` | |

**Paper**: `--paper #F7F4EC`, ink `#1B1F1B`, muted ink `#5D6359`, rule `#A9ADA3`, green `#1F7A4D`, thermal red `#B42318`.

**Register**: background `#161916`, text `#F2EFE6`, muted `#B7BDB4`, button `#4CC58A` with `#0B1F14` text.

**People:** 8 colors (`--pc0`…`--pc7`). Light-palette colors for stamps on paper and avatars on the panel; brighter register-palette colors for filled chips in the register.

Light only — there is no dark mode (removed 2026-12-02). The register is the only dark surface.

## Typography
- UI: **Inter Variable** (`@fontsource-variable/inter`), stylistic set `ss01` (open digits). system-ui fallback.
- Receipt: **JetBrains Mono Variable** (`@fontsource-variable/jetbrains-mono`). ui-monospace fallback. Both self-hosted; only the Latin files load for English text.
- Numbers: `font-variant-numeric: tabular-nums` everywhere so columns align.
- Sizes: body 16px (prevents iOS zoom on inputs), labels 14px, receipt labels 12–13px with 0.14em letter-spacing, person totals 24px/700, bill total 22–24px/700.

## Shape & spacing
- 4px spacing scale (8, 12, 16, 24, 32).
- Paper: no radius; torn edges via CSS mask (14px teeth). Paper padding 18px on phone, 28px on the desktop receipt.
- Desktop panel: 16px radius, 32px padding. Fields: 10px radius. Chips and buttons: 999px.
- Buttons: 52px tall.
