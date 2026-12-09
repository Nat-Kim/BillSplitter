import { Icon } from '../components/Icon';
import { CONTACT_EMAIL, CONTACT_HREF, SUPPORT_URL } from '../lib/support';
import { TopBar } from '../components/TopBar';
import { HOME_HREF, SPLIT_HREF } from '../useRoute';

// Plain-language privacy page (#/privacy). Keep it accurate: update it whenever what we
// send or store changes (e.g. ads or analytics). Don't promise "no ads" or "no tracking".
export function Privacy() {
  return (
    <div className="landing">
      <TopBar
        className="landing__bar"
        actions={
          <a className="text-btn text-btn--muted home-link" href={HOME_HREF}>
            <Icon name="arrowLeft" size={18} /> Home
          </a>
        }
      />
      <main className="prose">
        <h1 tabIndex={-1}>Privacy</h1>
        <p className="prose__updated">Last updated December 9, 2026</p>

        <p>
          DivvyIt splits a restaurant bill. There's no account or sign-up, and we don't have a database of bills or
          users. Here's what happens to your information.
        </p>

        <h2>Your bill stays on your phone</h2>
        <p>
          The items, prices, names and tip you enter are saved in your browser's storage on your device, so a refresh
          doesn't lose them. They aren't sent to us. "Start over" or "Start new bill" clears them, and so does clearing
          your browser's site data.
        </p>

        <h2>Scanning a receipt</h2>
        <p>Scanning is optional. If you tap "Scan a receipt":</p>
        <ul>
          <li>
            Your photo is shrunk on your phone, then sent to our server and on to <strong>Anthropic</strong> (the
            company that makes the Claude AI), which reads the items and prices and sends them back.
          </li>
          <li>
            We don't store your photo or what's on the receipt. Our server logs only whether the scan worked, how long
            it took and how much processing it used.
          </li>
          <li>
            Anthropic processes the photo under its own terms and{' '}
            <a href="https://www.anthropic.com/legal/privacy" target="_blank" rel="noreferrer">
              privacy policy<span className="sr-only"> (opens in a new tab)</span>
            </a>
            .
          </li>
          <li>Receipts can show things like the restaurant, date and time, or a server's name. If you'd rather not send that, type the items in instead.</li>
        </ul>

        <h2>Hosting</h2>
        <p>
          DivvyIt is hosted by{' '}
          <a href="https://vercel.com/legal/privacy-policy" target="_blank" rel="noreferrer">
            Vercel<span className="sr-only"> (opens in a new tab)</span>
          </a>
          . Like any website, its servers receive basic request information such as your IP address and browser type.
          We use the IP address to limit how many scans one network can make in a minute, to prevent abuse.
        </p>

        <h2>Visit counts</h2>
        <p>
          We use Vercel Web Analytics to count visits and see which pages are viewed, along with things like the
          country, browser and type of device. It doesn't use cookies, and we see totals, not individual people. Your
          bill's items, prices and names are never included.
        </p>

        {SUPPORT_URL && (
          <>
            <h2>Buying me a coffee</h2>
            <p>
              The "Buy me a coffee" link is optional and opens a payment page run by{' '}
              <a href="https://stripe.com/privacy" target="_blank" rel="noreferrer">
                Stripe<span className="sr-only"> (opens in a new tab)</span>
              </a>
              . You enter your card details on Stripe's page, not in DivvyIt, and we never see your full card number.
              Stripe shares with us what it shares with any seller, such as the amount, your name and email address. It
              isn't a charitable donation, so there's no tax receipt.
            </p>
          </>
        )}

        <h2>Contact</h2>
        <p>
          Questions, feedback or a refund for a coffee? Email <a href={CONTACT_HREF}>{CONTACT_EMAIL}</a>. If you write to
          us, we see your email address and what you send, and use them only to reply.
        </p>

        <h2>Changes</h2>
        <p>If what we collect changes, we'll update this page and the date at the top.</p>

        <p>
          <a className="btn btn--primary btn--compact" href={SPLIT_HREF}>
            Split a bill <Icon name="arrowRight" />
          </a>
        </p>
      </main>
    </div>
  );
}
