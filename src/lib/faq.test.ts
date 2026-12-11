import { describe, expect, it } from 'vitest';
import { FAQ, faqJsonLd, faqJsonLdScript } from './faq';

describe('FAQ structured data', () => {
  it('has one Question per FAQ item, with the same text as the page', () => {
    const data = faqJsonLd();
    expect(data['@type']).toBe('FAQPage');
    expect(data.mainEntity).toHaveLength(FAQ.length);
    data.mainEntity.forEach((q, i) => {
      expect(q.name).toBe(FAQ[i]!.question);
      expect(q.acceptedAnswer.text).toBe(FAQ[i]!.answer);
    });
  });

  it('produces valid JSON that cannot close the script tag', () => {
    const script = faqJsonLdScript([{ question: 'Q</script>?', answer: 'A <b>' }]);
    expect(script).not.toContain('<');
    expect(JSON.parse(script).mainEntity[0].name).toBe('Q</script>?');
  });

  it('has no empty or duplicate questions', () => {
    const questions = FAQ.map((f) => f.question);
    expect(new Set(questions).size).toBe(questions.length);
    for (const f of FAQ) {
      expect(f.question.trim()).not.toBe('');
      expect(f.answer.trim()).not.toBe('');
    }
  });
});
