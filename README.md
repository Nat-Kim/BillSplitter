# DivvyIt

[![CI](https://github.com/Nat-Kim/BillSplitter/actions/workflows/ci.yml/badge.svg)](https://github.com/Nat-Kim/BillSplitter/actions/workflows/ci.yml)

A mobile-first web app for splitting a restaurant bill with friends: everyone pays for what they had, plus their fair share of tax and tip, and the totals always add up to the bill to the cent.

**Live:** https://billsplitter-lemon.vercel.app

## What it does

- Enter items by hand, or **scan a receipt photo** and review what the AI read
- Tap people onto each item; shared plates split evenly among the people who had them
- Discount, tax (as printed or as a rate), service charge, and tip by preset, custom % or custom amount
- Per-person totals with a breakdown, then share the summary to a group chat or copy each person's slip
- No sign-up: the current bill is saved on the device

## How it's built

- **Frontend:** React 19, TypeScript (strict), Vite, plain CSS
- **Receipt scanning:** a Vercel serverless function sends the photo to the Claude API (Anthropic), which returns structured JSON; the app checks it against the receipt total, and the user reviews it before using it. Photos are not stored or logged.
- **Money math:** pure functions in integer cents, with an allocation rule so per-person totals always sum exactly to the bill (see [CALCULATIONS.md](CALCULATIONS.md))
- **Tests:** Vitest unit tests, including every worked example in CALCULATIONS.md

## CI/CD

- **CI:** GitHub Actions ([ci.yml](.github/workflows/ci.yml)) runs the tests, type-check and production build on every push and pull request.
- **CD:** Vercel deploys every push: a preview URL for each branch, and production from `main`, which goes live only after CI passes.

## Run it locally

Requires Node.js 22+.

```sh
npm install
npm run dev     # http://localhost:5173
npm test        # unit tests
npm run build   # type-check + production build
```

Receipt scanning needs an Anthropic API key in `.env.local`:

```sh
ANTHROPIC_API_KEY=your-key-here
```

## Docs

[SPEC.md](SPEC.md) (features) · [CALCULATIONS.md](CALCULATIONS.md) (the math) · [DESIGN.md](DESIGN.md) (UI) · [ROADMAP.md](ROADMAP.md) (phases)
