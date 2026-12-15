import { useMemo, useState, type CSSProperties } from 'react';
import { Avatar } from '../components/Avatar';
import { Icon } from '../components/Icon';
import { ScreenCarousel } from '../components/ScreenCarousel';
import { TopBar } from '../components/TopBar';
import { FAQ } from '../lib/faq';
import { formatCents } from '../lib/money';
import { CONTACT_HREF, SUPPORT_URL } from '../lib/support';
import { SAMPLE_ITEMS, SAMPLE_PEOPLE, sampleSplit } from '../state/sample';
import { loadDraft } from '../state/storage';
import { PRIVACY_HREF, SPLIT_HREF } from '../useRoute';

const person = (id: string) => SAMPLE_PEOPLE.find((p) => p.id === id)!;

function StartButton({ resume }: { resume: boolean }) {
  return (
    <a className="btn btn--primary btn--hero" href={SPLIT_HREF}>
      {resume ? 'Continue your bill' : 'Split a bill'}
      <Icon name="arrowRight" />
    </a>
  );
}

export function Landing() {
  const sample = useMemo(sampleSplit, []);
  // Pick up an unfinished bill rather than pretend it's gone.
  const [resume] = useState(() => {
    const d = loadDraft();
    return d.people.length > 0 || d.items.some((i) => i.price.trim() !== '');
  });
  const { fair, even, overpay } = sample;
  const josh = SAMPLE_PEOPLE.findIndex((p) => p.id === 'josh');

  return (
    <div className="landing">
      <TopBar />

      <main>
        {/* ---------- Hero ---------- */}
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero__copy">
            <p className="eyebrow">Bill splitter &amp; tip calculator</p>
            <h1 id="hero-title" className="hero__title" tabIndex={-1}>
              Everyone pays for what <em>they</em> ordered.
            </h1>
            <p className="hero__lede">
              Snap a photo of the receipt, tap who had what, and DivvyIt splits the bill into an exact total for each
              person — shared plates, tax and tip included. Right in your browser, at the table.
            </p>
            <div className="hero__cta">
              <StartButton resume={resume} />
              <p className="hero__fine">Free · No sign-up · Nothing to install</p>
            </div>
          </div>

          <figure className="hero__receipt" aria-label="Example: a dinner for three, split by who had what">
            <div className="paper-wrap" style={{ '--tilt': '1.4deg' } as CSSProperties}>
              <div className="paper">
                <div className="rhead">
                  <span className="rhead__brand">DivvyIt</span>
                  <span className="rhead__meta">Table 4 · Friday · 8:42 PM</span>
                </div>
                <hr className="rule" />
                <div className="rgroup">
                  {SAMPLE_ITEMS.map((it) => (
                    <div className="rline" key={it.id}>
                      <span className="avatar-stack rline__stamps">
                        {it.assignedTo.map((id) => (
                          <Avatar key={id} person={person(id)} size="sm" />
                        ))}
                      </span>
                      <span className="rline__label">{it.name}</span>
                      <span className="leader" aria-hidden="true" />
                      <span className="rline__amount">{formatCents(it.priceCents)}</span>
                      {/* The stamps are visual only; say who had it. */}
                      <span className="sr-only">, {it.assignedTo.map((id) => person(id).name).join(' & ')}</span>
                    </div>
                  ))}
                </div>
                <hr className="rule" />
                <div className="rgroup rgroup--muted">
                  <ReceiptLine label="Tax 13%" cents={fair.tax} />
                  <ReceiptLine label="Tip 18%" cents={fair.tip} />
                </div>
                <hr className="rule rule--double" />
                <div className="rline rline--total">
                  <span className="rline__label">Total</span>
                  <span className="leader" aria-hidden="true" />
                  <span className="rline__amount">{formatCents(fair.total)}</span>
                </div>
                <hr className="rule" />
                <p className="rlabel">Per person</p>
                <div className="rgroup">
                  {SAMPLE_PEOPLE.map((p, i) => (
                    <div className="rline rline--person" key={p.id}>
                      <Avatar person={p} size="sm" />
                      <span className="rline__label">{p.name}</span>
                      <span className="leader" aria-hidden="true" />
                      <span className="rline__amount">{formatCents(fair.shares[i]!.total)}</span>
                    </div>
                  ))}
                </div>
                <p className="rcheck">
                  <Icon name="check" size={16} /> Adds up to {formatCents(fair.total)}, to the cent
                </p>
              </div>
            </div>
          </figure>
        </section>

        {/* ---------- Problem ---------- */}
        <section className="lsection" aria-labelledby="problem-title">
          <p className="eyebrow">The problem</p>
          <h2 id="problem-title" className="lsection__title">
            The check arrives. The table goes quiet.
          </h2>
          <p className="lsection__lede">
            Dinner was great. Now one person is squinting at a receipt, another has a calculator open, and everyone
            else is pretending to check their phone.
          </p>

          <div className="pains">
            <article className="pain">
              <span className="pain__num" aria-hidden="true">01</span>
              <h3>Napkin math</h3>
              <p>
                Someone adds up items, divides the tax, guesses the tip — and gets a different answer than the person
                next to them. So it gets done twice. Then a third time.
              </p>
            </article>
            <article className="pain">
              <span className="pain__num" aria-hidden="true">02</span>
              <h3>“Let’s just split it evenly”</h3>
              <p>
                Easy, until the person who ordered a salad is quietly paying for someone else’s steak. Nobody wants to
                be the one who says it.
              </p>
            </article>
            <article className="pain">
              <span className="pain__num" aria-hidden="true">03</span>
              <h3>Pennies that don’t add up</h3>
              <p>
                Round each share and the totals come out a few cents short of the bill. Someone covers the gap, every
                time — usually the person who paid.
              </p>
            </article>
          </div>

          <div className="compare">
            <div className="compare__text">
              <h3 className="compare__title">Even isn’t fair.</h3>
              <p>
                Same dinner as above. Josh just had a salad and a lemonade. Split evenly, Josh pays{' '}
                <strong>{formatCents(overpay[josh]!)}</strong> more than that order cost.
              </p>
            </div>
            <div className="paper-wrap compare__slip" style={{ '--tilt': '-0.8deg' } as CSSProperties}>
              <div className="paper">
                <div className="compare__grid" role="table" aria-label="Split evenly versus split by what each person had">
                  <div className="compare__row compare__row--head" role="row">
                    <span role="columnheader">Person</span>
                    <span role="columnheader">Evenly</span>
                    <span role="columnheader">DivvyIt</span>
                  </div>
                  {SAMPLE_PEOPLE.map((p, i) => {
                    const diff = overpay[i]!;
                    return (
                      <div className="compare__row" role="row" key={p.id}>
                        <span role="cell" className="compare__who">
                          <Avatar person={p} size="sm" />
                          {p.name}
                        </span>
                        <span role="cell" className={diff > 0 ? 'is-over' : undefined}>
                          {formatCents(even.shares[i]!.total)}
                        </span>
                        <span role="cell" className="compare__fair">
                          {formatCents(fair.shares[i]!.total)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ---------- How it works ---------- */}
        <section className="lsection" aria-labelledby="how-title">
          <p className="eyebrow">The fix</p>
          <h2 id="how-title" className="lsection__title">
            From receipt to everyone’s total in three steps.
          </h2>
          <ol className="steps-how">
            <li>
              <span className="steps-how__num" aria-hidden="true">1</span>
              <h3>Scan or type the bill</h3>
              <p>
                Take a photo of the receipt and DivvyIt reads the items, tax and any coupons for you. Or type them in.
                Either way, check them against the paper.
              </p>
            </li>
            <li>
              <span className="steps-how__num" aria-hidden="true">2</span>
              <h3>Tap who had what</h3>
              <p>Add names, then tap people onto each item. Shared plates split themselves; “Everyone” is one tap.</p>
            </li>
            <li>
              <span className="steps-how__num" aria-hidden="true">3</span>
              <h3>Pick a tip and send it</h3>
              <p>Choose 15–25% or a custom amount. Share the totals to the group chat, or copy each person’s slip.</p>
            </li>
          </ol>
          <ScreenCarousel />
        </section>

        {/* ---------- Features ---------- */}
        <section className="lsection" aria-labelledby="why-title">
          <p className="eyebrow">Why it works</p>
          <h2 id="why-title" className="lsection__title">
            Fair math, without anyone doing math.
          </h2>
          <ul className="features">
            <li>
              <h3>Exact to the cent</h3>
              <p>Everyone’s totals always add up to the bill. Leftover pennies are handed out fairly, not lost.</p>
            </li>
            <li>
              <h3>Tax and tip in proportion</h3>
              <p>A $7 side doesn’t pay the same tip as a $34 steak. Each person’s share follows what they ordered.</p>
            </li>
            <li>
              <h3>Shared plates, handled</h3>
              <p>Split an appetizer two ways or the whole table — or flip “split evenly” when that really is fair.</p>
            </li>
            <li>
              <h3>No account needed</h3>
              <p>No sign-up. Your bill is saved on your phone in case you close the tab. Scanning sends only the photo you pick, to be read.</p>
            </li>
            <li>
              <h3>Made for one hand</h3>
              <p>Big buttons, a number pad for prices and the main action right under your thumb.</p>
            </li>
            <li>
              <h3>Nothing to install</h3>
              <p>Open it in any browser. The friend who doesn’t have “the app” sees the same numbers you do.</p>
            </li>
          </ul>
        </section>

        {/* ---------- FAQ (text in src/lib/faq.ts, also used for the FAQPage structured data) ---------- */}
        <section className="lsection lsection--faq" aria-labelledby="faq-title">
          <div className="lsection__head">
            <p className="eyebrow">FAQ</p>
            <h2 id="faq-title" className="lsection__title">
              Questions, answered.
            </h2>
          </div>
          <div className="faq">
            {FAQ.map((item) => (
              <details className="faq__item" key={item.question}>
                <summary className="faq__q">
                  <h3>{item.question}</h3>
                  <Icon name="chevronDown" />
                </summary>
                <div className="faq__a">
                  <p>{item.answer}</p>
                  {item.link && (
                    <p>
                      <a href={item.link.href}>{item.link.label}</a>
                    </p>
                  )}
                </div>
              </details>
            ))}
          </div>
        </section>

        {/* ---------- Final CTA ---------- */}
        <section className="lcta" aria-labelledby="cta-title">
          <h2 id="cta-title" className="lcta__title">Next time the check comes, you’ve got it.</h2>
          <p className="lcta__lede">Free, no sign-up, and ready before the server comes back with the card machine.</p>
          <StartButton resume={resume} />
        </section>
      </main>

      <footer className="lfooter">
        <div className="lfooter__brand">
          <span className="wordmark wordmark--sm">DivvyIt</span>
          <span>No login. Your bill is saved on your device.</span>
        </div>
        <nav className="lfooter__links" aria-label="Footer">
          <a className="lfooter__link" href={PRIVACY_HREF}>
            Privacy
          </a>
          <a className="lfooter__link" href={CONTACT_HREF}>
            Contact
          </a>
          {SUPPORT_URL && (
            <a className="lfooter__link" href={SUPPORT_URL} target="_blank" rel="noreferrer">
              Support DivvyIt<span className="sr-only"> (opens in a new tab)</span>
            </a>
          )}
        </nav>
      </footer>
    </div>
  );
}

function ReceiptLine({ label, cents }: { label: string; cents: number }) {
  return (
    <div className="rline">
      <span className="rline__label">{label}</span>
      <span className="leader" aria-hidden="true" />
      <span className="rline__amount">{formatCents(cents)}</span>
    </div>
  );
}
