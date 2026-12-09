// "Buy me a coffee" link: a Stripe Payment Link (made in the Stripe Dashboard, so no
// payment code or card details ever touch this app). Leave empty to hide the link everywhere.
export const SUPPORT_URL: string = 'https://buy.stripe.com/3cI9AM78d9u3dmrfX6cbC00';

// Contact address: hello@divvyit.ca is forwarded by Cloudflare Email Routing to the app's own
// inbox, so it can move to another mailbox without changing the app.
export const CONTACT_EMAIL = 'hello@divvyit.ca';
export const CONTACT_HREF = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('DivvyIt feedback')}`;
