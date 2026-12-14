# DivvyIt — manual test script

Start the app with `npm run dev` (computer) or `npm run dev:phone` (phone on the same Wi-Fi).
Every expected number below is checked by the automated tests too (`npm test`).

---

## Test 1 — Dinner for three (shared items, tip options, breakdown)

**Step 1 — Bill.** Enter:

| Item | Price |
|---|---|
| Burger | 15 |
| Pasta | 18.50 |
| Salad | 12 |
| Nachos | 13 |
| Wine | 40 |

Tax: `12.81`. Receipt subtotal (optional): `98.50`.

- [ ] Footer: Subtotal **$98.50**, "$111.31 with tax & extras"
- [ ] Receipt check: "✓ Matches your items"

**Step 2 — People.** Add `Alice`, `Bob`, `Cara`. Tap out of the name field; the tray opens on Burger.

| Item | Tap |
|---|---|
| Burger | Alice |
| Pasta | Bob |
| Salad | Cara |
| Nachos | Everyone |
| Wine | Alice, Bob |

- [ ] Nachos tray says "Split 3 ways · $4.34 / $4.33"
- [ ] People chips: Alice **$39.34**, Bob **$42.83**, Cara **$16.33**
- [ ] Before tip: Alice **$44.46**, Bob **$48.40**, Cara **$18.45**, footer **$111.31** (phone: "Before tip" section; desktop ≥ 960px: PER PERSON on the receipt)
- [ ] Desktop: while an item is unassigned, the receipt prints it in red with "NEEDS SOMEONE" and per-person totals show `--.--`

**Step 3 — Tip.** It opens on 0% (tip $0.00). Tap 18%:

| Tip setting | Alice | Bob | Cara | Bill total |
|---|---|---|---|---|
| 18%, before tax | **$51.54** | **$56.11** | **$21.39** | **$129.04** |
| 20%, before tax | $52.33 | $56.97 | $21.71 | $131.01 |
| 18%, **after tax** | $52.46 | $57.12 | $21.77 | $131.35 |
| Custom → $ → `30` | $56.44 | $61.45 | $23.42 | $141.31 |

- [ ] Check line always says "…exactly the bill." (desktop: the proof strip under the slips says "Exactly the bill, to the cent")
- [ ] Tap Alice (at 18% before tax): Burger $15.00 · Nachos split 3 ways $4.34 · Wine split 2 ways $20.00 · Tax $5.12 · Tip $7.08 · Total $51.54 (desktop: the same lines are on Alice's slip)
- [ ] Copy Alice's slip (in her breakdown on a phone, under her slip on desktop), paste somewhere:
  ```
  Alice owes $51.54

  • Burger: $15.00
  • Nachos (split 3 ways): $4.34
  • Wine (split 2 ways): $20.00
  • Tax: $5.12
  • Tip: $7.08

  Bill total $129.04 · Split with DivvyIt · divvyit.ca
  ```
- [ ] Custom → % → `17.5` shows "Use a whole number from 0 to 100"
- [ ] Copy summary (back on 18%), paste somewhere:
  ```
  Bill split — $129.04 total

  • Alice: $51.54
  • Bob: $56.11
  • Cara: $21.39

  Items $98.50 + tax $12.81 + tip $17.73 (18%)
  Split with DivvyIt · divvyit.ca
  ```

**Service charge warning.** Go back to Step 1, set Service charge `15`, return to Step 3 (18%).

- [ ] Warning: "This receipt already includes a $15.00 service charge…"
- [ ] Bill total **$144.04** (Alice $57.53, Bob $62.63, Cara $23.88)
- [ ] Tap **Remove tip** → tip $0.00, warning gone, bill total **$126.31**

---

## Test 2 — Coupon + tax as a % (two people)

Step 1: Curry `30`, Noodles `20`. Add a discount: `10`. Tax → **Use a % instead** → `13`.

- [ ] Tax hint: "13% of $40.00 = $5.20" (tax is on the discounted amount)

Step 2: Hana had Curry, Ivan had Noodles. Step 3: tip **15%**.

- [ ] Hana **$30.72**, Ivan **$20.48**, bill **$51.20**
- [ ] Hana's breakdown shows Discount −$6.00, Ivan's −$4.00

---

## Test 3 — Just split evenly (four people)

Step 1: Pizza `60`, Drinks `40`, Tax `13`. Step 2: add A, B, C, D and turn on **Just split evenly** (no tapping needed). Step 3: tip **15%**.

- [ ] Everyone pays **$32.00**, bill **$128.00**
- [ ] Turn the switch off in Step 2: items show "Needs someone" again (your earlier taps are kept)

---

## Test 4 — Penny rounding

Step 1: Platter `10`, Tax `1.30`. Step 2: Jo, Kai, Lee, Platter → Everyone. Step 3: **15%**.

- [ ] Jo **$4.28**, Kai **$4.26**, Lee **$4.26** = **$12.80** (the extra pennies go to the first person in the list)

---

## Quick input checks (Step 1)

- [ ] `$1,200` tidies to `1,200.00` when you leave the field
- [ ] `12,50` → "Use a dot for cents, like 12.50"
- [ ] Item with a name but no price → "Add a price" when you tap Next
- [ ] Delete an item → **Undo** brings it back in the same spot
- [ ] Refresh the page at any step → everything is still there
- [ ] Tax % `14.975` on $50.00 → $7.49 (Québec, rounds half up)

## Test 5 — Scan a receipt (Step 1)

Needs `ANTHROPIC_API_KEY` in `.env.local` (local) or in Vercel's env vars (preview/production). Each scan costs about 2¢.

- [ ] Empty bill → big **Scan a receipt** button with the privacy line under it
- [ ] Pick a clear receipt photo → "Reading your receipt…" (~5 s) → items, tax and receipt subtotal filled in; "Scanned N items. Check them against your receipt."; "✓ Adds up to the receipt total"
- [ ] A "2 × …" line becomes two items whose prices add up to the line
- [ ] A receipt with a tip written on it → "Tip of $X from the receipt is set for step 3"; Step 3 shows Custom $ with that amount. A receipt with only suggested-tip lines ("18% = …") leaves the tip alone
- [ ] **Undo** in the toast puts the bill back exactly as it was
- [ ] Scan again with items on the bill → asks "Replace the items…?"; Cancel keeps them
- [ ] **Cancel** while reading → back to the button, bill unchanged
- [ ] A photo that isn't a receipt → "Couldn't read that receipt…"; bill unchanged
- [ ] Phone: take a new photo with the camera (comes out upright) and pick one from the library
- [ ] Airplane mode → "Couldn't reach the scanner…"
