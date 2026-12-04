# DivvyIt — calculation rules

All amounts are **integer cents**. No floats, ever. `$12.34` → `1234`.

## The allocation rule (`allocate(total, weights)`)
Used everywhere money is divided. Splits `total` cents across people in proportion to `weights` so the parts sum exactly to `total`.

1. If all weights are 0, everyone gets 0.
2. Each person gets `floor(total × wᵢ / W)` where `W = Σ weights`.
3. Leftover cents `r = total − Σ floors` (always `< number of people`).
4. Give 1 cent each to the `r` people with the largest remainder `(total × wᵢ) mod W`.
5. **Ties go to the person who appears earlier in the people list.**

Integer math only: `total × wᵢ` stays well inside `Number.MAX_SAFE_INTEGER` for bills under $10M.

## Order of operations
1. **Item split** — each item's price is `allocate(price, [1,1,…])` across its assignees. Sum per person → **subtotal sᵢ**.
2. **Discount** — `allocate(discount, s)` → dᵢ. **Net nᵢ = sᵢ − dᵢ**. (Discount is pre-tax.)
3. **Tax** — `allocate(tax, n)` → tᵢ. Tax is the amount printed on the receipt, or computed from a rate:
   rate is stored as an integer in thousandths of a percent (13% = 13000, 14.975% = 14975), applied to the **discounted** subtotal Σn, rounded half up:
   `tax = floor((Σn × rate + 50,000) / 100,000)`.
   e.g. 13% of $98.50 = $12.805 → **$12.81**; 14.975% of $50.00 = $7.4875 → **$7.49**; 13% of $40.00 (Example 4, after discount) = **$5.20**.
   If the receipt rounded differently, enter the printed amount instead — the receipt wins.
   **Service charge** (auto-gratuity / fee printed on the receipt) — `allocate(service, n)` → cᵢ, same as tax. It is not part of the tip base.
4. **Tip** — tip base = `Σ n` (pre-tax, after discount), or `Σ n + tax` when the user picks **After tax**. The service charge is never in the tip base. Example 1 at 18% after tax: 18% of $111.31 = $20.0358 → **$20.04**. Percent tip = `round_half_up(base × pct / 100)` = `floor((base × pct + 50) / 100)`, pct a whole number. Custom-dollar tip is used as entered. Then `allocate(tip, n)` → pᵢ.
5. **Person total = nᵢ + tᵢ + cᵢ + pᵢ.**

**"Just split evenly":** the whole items subtotal is treated as one item shared by everyone (not each item split separately), so nobody's item share differs by more than 1¢. Discount, tax, service and tip then follow the normal rules.

**$0 items** nobody claimed are given to everyone; they change nothing.

**Zero-net fallback:** if everyone's net is 0 (e.g. a coupon covered the whole subtotal) but there's tax, service charge or tip, split them by pre-discount subtotals sᵢ instead; if those are all 0 too, split evenly across everyone. This keeps the invariant true.

Invariant (tested on every example): `Σ totals = Σ items − discount + tax + service + tip`.

---

## Example 1 — Shared items
People: Alice, Bob, Cara. Tax $12.81 (13%). Tip 18%.

| Item | Price | Shared by |
|---|---|---|
| Burger | 15.00 | Alice |
| Pasta | 18.50 | Bob |
| Salad | 12.00 | Cara |
| Nachos | 13.00 | Alice, Bob, Cara |
| Wine | 40.00 | Alice, Bob |

- Nachos 1300 ÷ 3 = 433 r1 → Alice 434, Bob 433, Cara 433 (tie → Alice, first in list).
- Subtotals: Alice 3934, Bob 4283, Cara 1633 = **9850**.
- Tip = floor((9850 × 18 + 50) / 100) = **1773**.
- Tax 1281: floors 511 / 557 / 212 = 1280, 1 left → Alice (largest remainder) → **512 / 557 / 212**.
- Tip 1773: floors 708 / 770 / 293 = 1771, 2 left → Bob & Cara (exact tie, both get one) → **708 / 771 / 294**.

| Person | Subtotal | Tax | Tip | **Total** |
|---|---|---|---|---|
| Alice | 39.34 | 5.12 | 7.08 | **51.54** |
| Bob | 42.83 | 5.57 | 7.71 | **56.11** |
| Cara | 16.33 | 2.12 | 2.94 | **21.39** |
| **Bill** | 98.50 | 12.81 | 17.73 | **129.04** |

## Example 2 — Even split
People: A, B, C, D. Pizza $60.00 and Drinks $40.00, both shared by everyone. Tax $13.00. Tip 15%.

- Subtotals: 2500 each = 10000. Tip = 1500. Tax 325 each, tip 375 each.

| Person | Subtotal | Tax | Tip | **Total** |
|---|---|---|---|---|
| A, B, C, D (each) | 25.00 | 3.25 | 3.75 | **32.00** |
| **Bill** | 100.00 | 13.00 | 15.00 | **128.00** |

## Example 3 — A $0 person (and a tie-break)
People: Eve, Finn, Gus. Gus had nothing. Tax $6.37. Tip 20%.

| Item | Price | Shared by |
|---|---|---|
| Steak | 22.00 | Eve |
| Fish | 18.00 | Finn |
| Fries | 9.00 | Eve, Finn |

- Fries 900 ÷ 2 = 450 each. Subtotals: Eve 2650, Finn 2250, Gus 0 = 4900.
- Tip = 980.
- Tax 637: exact shares 344.5 / 292.5 / 0 → floors 344 / 292 / 0, 1 left, tie → Eve (earlier) → **345 / 292 / 0**.
- Tip 980: exactly 530 / 450 / 0.

| Person | Subtotal | Tax | Tip | **Total** |
|---|---|---|---|---|
| Eve | 26.50 | 3.45 | 5.30 | **35.25** |
| Finn | 22.50 | 2.92 | 4.50 | **29.92** |
| Gus | 0.00 | 0.00 | 0.00 | **0.00** |
| **Bill** | 49.00 | 6.37 | 9.80 | **65.17** |

## Example 4 — Discount
People: Hana, Ivan. Curry $30.00 (Hana), Noodles $20.00 (Ivan). $10.00-off coupon. Tax $5.20 (13% of discounted $40.00). Tip 15%.

- Subtotals 3000 / 2000. Discount 1000 → 600 / 400. Net 2400 / 1600 = 4000.
- Tip = floor((4000 × 15 + 50) / 100) = 600 → 360 / 240. Tax 520 → 312 / 208.

| Person | Subtotal | Discount | Tax | Tip | **Total** |
|---|---|---|---|---|---|
| Hana | 30.00 | −6.00 | 3.12 | 3.60 | **30.72** |
| Ivan | 20.00 | −4.00 | 2.08 | 2.40 | **20.48** |
| **Bill** | 50.00 | −10.00 | 5.20 | 6.00 | **51.20** |

## Example 5 — Penny rounding
People: Jo, Kai, Lee share one $10.00 platter. Tax $1.30. Tip 15%.

- Platter 1000 ÷ 3 = 333 r1 → Jo 334, Kai 333, Lee 333.
- Tip = 150.
- Tax 130: exact 43.42 / 43.29 / 43.29 → floors 43 each = 129, 1 left → Jo (largest remainder) → **44 / 43 / 43**.
- Tip 150: exact 50.10 / 49.95 / 49.95 → floors 50 / 49 / 49 = 148, 2 left → Kai & Lee → **50 / 50 / 50**.

| Person | Subtotal | Tax | Tip | **Total** |
|---|---|---|---|---|
| Jo | 3.34 | 0.44 | 0.50 | **4.28** |
| Kai | 3.33 | 0.43 | 0.50 | **4.26** |
| Lee | 3.33 | 0.43 | 0.50 | **4.26** |
| **Bill** | 10.00 | 1.30 | 1.50 | **12.80** |

## Example 6 — Scanned receipt (quantity lines and the total check)
The scanner returns amounts as printed text; each goes through `parseCents` (`src/state/scan.ts`).
Receipt: `3 × Taco 10.00`, `1 × Beer 7.00`, GST `0.85`, PST `1.36`, subtotal `17.00`, total `19.21`.

- **Quantity lines** become one item per unit so different people can be assigned each one: `allocate(1000, [1,1,1])` → **3.34 / 3.33 / 3.33** (sums to exactly 10.00). Lines with more than 10 units stay as one item, e.g. `12× Wings`.
- **Several tax lines** are added in cents: 85 + 136 = **2.21**, entered as the tax amount.
- **Total check:** items − discounts + taxes + service charge = 1700 − 0 + 221 + 0 = **19.21** = printed total → "✓ Adds up to the receipt total". If the printed total includes a tip written on the receipt, `scanned + tip = printed` also counts as a match.
- If one price is misread (Beer `7.10`), the check gives 19.31 ≠ 19.21 → "Adds up to $19.31, but the receipt total is $19.21. Look for a misread price." Warning only; it never blocks.

| Item | Price |
|---|---|
| Taco | 3.34 |
| Taco | 3.33 |
| Taco | 3.33 |
| Beer | 7.00 |
| **Subtotal** | 17.00 |
| Tax | 2.21 |
| **Total** | **19.21** ✓ |
