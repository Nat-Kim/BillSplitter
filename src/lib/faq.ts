/**
 * The landing page FAQ. One source for both the visible section (Landing.tsx) and the FAQPage
 * structured data that vite.config.ts writes into index.html at build time, so they never drift.
 * Keep answers true to the app (SPEC.md, CALCULATIONS.md) and plain text (no markup).
 * Never promise "no ads" or "no tracking".
 */
export interface FaqItem {
  question: string;
  answer: string;
  /** Optional link shown after the answer on the page (not in the structured data). */
  link?: { href: string; label: string };
}

export const FAQ: readonly FaqItem[] = [
  {
    question: 'How do I split a bill by what each person ordered?',
    answer:
      "Scan the receipt or type in the items, add everyone’s names, then tap who had each item. DivvyIt adds up each person’s food and drinks and gives them their share of tax and tip, so everyone gets one exact total.",
  },
  {
    question: 'How should tax and tip be split?',
    answer:
      'In proportion to what each person ordered. If you had a $12 salad and your friend had a $36 steak, your friend pays three times as much tax and tip as you. Splitting tax and tip evenly means the light eater pays for part of everyone else’s meal. DivvyIt does this for you.',
  },
  {
    question: 'Should the tip be on the amount before or after tax?',
    answer:
      "Either is common. Many people tip on the pre-tax amount, so DivvyIt does that by default, and you can switch to after tax with one tap. If the restaurant added a service charge, it’s split separately and never tipped on.",
  },
  {
    question: 'How do I split a shared appetizer or a bottle of wine?',
    answer:
      'Tap the item and choose everyone who shared it, or tap “Everyone.” The price is split evenly among them. If it doesn’t divide evenly, the leftover cents are handed out so the totals still match the bill.',
  },
  {
    question: 'Will everyone’s totals add up to the bill?',
    answer:
      "Yes, always, to the cent. Rounding each person’s share on its own usually leaves the total a few cents off, and someone ends up covering the gap. DivvyIt hands out leftover pennies one at a time, so nothing is lost or added.",
  },
  {
    question: 'How does the receipt scanner work?',
    answer:
      "Take a photo of the receipt and DivvyIt reads the items, tax, service charge and discounts. Scans can misread a smudged or crumpled receipt, so check the items against the paper before you split. The photo is only used to read the receipt and isn’t stored.",
    link: { href: '#/privacy', label: 'How scanning handles your photo' },
  },
  {
    question: 'Is DivvyIt free? Do I need an account or an app?',
    answer:
      "It’s free, with no sign-up and nothing to install. It runs in any phone or computer browser, and your bill is saved on your device in case you close the tab. Share the totals to your group chat when you’re done.",
  },
  {
    question: 'How many people can split a bill?',
    answer: 'From 2 to 20.',
  },
];

/** schema.org FAQPage for the given items (see https://schema.org/FAQPage). */
export function faqJsonLd(items: readonly FaqItem[] = FAQ) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: { '@type': 'Answer', text: item.answer },
    })),
  };
}

/** JSON for a <script type="application/ld+json">, with "<" escaped so text can't end the tag early. */
export function faqJsonLdScript(items: readonly FaqItem[] = FAQ): string {
  return JSON.stringify(faqJsonLd(items)).replace(/</g, '\\u003c');
}
