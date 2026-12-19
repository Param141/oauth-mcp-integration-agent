import type { Issue, Repo, User } from '../types'

// ---------------------------------------------------------------------------
// Sample data for the offline fallback.
//
// The app talks to the live Nango backend by default. When the backend is not
// running (or has no connection yet), api.ts falls back to this data so the UI
// still opens cleanly. The shapes match the records produced by the
// fetch-issues-and-pull-requests sync, so nothing downstream changes.
// ---------------------------------------------------------------------------

const users: Record<string, User> = {
  maya: { login: 'maya-l', color: '#e5534b' },
  devon: { login: 'devon.kp', color: '#3b82f6' },
  priya: { login: 'priya-rao', color: '#10b981' },
  sam: { login: 'samuelw', color: '#f59e0b' },
  liang: { login: 'liang-z', color: '#8b5cf6' },
  fatima: { login: 'fatima.h', color: '#ec4899' },
  oss: { login: 'tom-c', color: '#14b8a6' },
  bot: { login: 'dependabot', color: '#475569' },
  noah: { login: 'noah-bk', color: '#f97316' },
}

// helper: ISO string `n` hours/days ago, computed relative to load time
const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000).toISOString()
const daysAgo = (d: number) => hoursAgo(d * 24)

export const mockRepos: Repo[] = [
  { id: 'acme/checkout-web', fullName: 'acme/checkout-web', private: true, openIssues: 9 },
  { id: 'acme/payments-api', fullName: 'acme/payments-api', private: true, openIssues: 23 },
  { id: 'acme/design-system', fullName: 'acme/design-system', private: false, openIssues: 5 },
]

export const mockIssues: Issue[] = [
  {
    id: 4821,
    number: 482,
    type: 'issue',
    state: 'open',
    title: 'Checkout button unresponsive on Safari 17 after applying a promo code',
    body: `## Steps to reproduce
1. Add any item to the cart
2. Apply promo code \`SPRING24\`
3. Click **Complete purchase**

## Expected
Order is submitted and the confirmation screen appears.

## Actual
Nothing happens. The button shows the spinner for ~1s then resets. No network request is fired. Console shows:

\`\`\`
Uncaught TypeError: Cannot read properties of undefined (reading 'total')
    at applyDiscount (checkout.bundle.js:1142)
\`\`\`

Only reproduces on Safari 17.x — Chrome and Firefox are fine. ~30% of our checkout traffic is Safari so this is hurting conversion.`,
    author: users.maya,
    labels: [],
    createdAt: hoursAgo(2),
    commentCount: 1,
    comments: [
      {
        id: 'c-4821-1',
        author: users.devon,
        body: 'Confirmed on Safari 17.2 / macOS 14.3. Reproes 100% when a percentage-based promo is applied. Fixed promos are fine.',
        createdAt: hoursAgo(1),
      },
    ],
    needsTriage: true,
    ai: {
      summary:
        'Safari-only crash in applyDiscount when a percentage promo is applied — discount object is undefined, blocking checkout for ~30% of traffic.',
      suggestedLabels: ['bug', 'checkout', 'priority: high', 'safari'],
      priority: 'urgent',
      confidence: 0.92,
      draftComment: `Thanks for the detailed report @maya-l — and for the repro @devon.kp 🙏

This looks like \`applyDiscount\` reading \`discount.total\` before the promo lookup resolves, which only surfaces on Safari because of its stricter optional-chaining behaviour on the older bundle. We're treating this as a checkout-blocking regression and a fix is going up now.

I'll link the PR here shortly.`,
      canOpenFixPR: true,
      fixPrTitle: 'fix(checkout): guard discount.total for percentage promos on Safari',
      fixPrSummary:
        'Add a null-guard in applyDiscount() and default the discount object before reading total. Adds a Safari regression test for percentage promos.',
    },
  },
  {
    id: 4820,
    number: 479,
    type: 'issue',
    state: 'open',
    title: 'Add Apple Pay as an express checkout option',
    body: `Lots of mobile users drop off at the card-entry step. Apple Pay would let them check out in one tap.

Would be great to surface it as an express button above the normal card form, similar to how we already show PayPal. Happy to help test on device.`,
    author: users.priya,
    labels: [{ name: 'enhancement', color: '0e8a16' }],
    createdAt: daysAgo(1),
    commentCount: 2,
    comments: [
      {
        id: 'c-4820-1',
        author: users.sam,
        body: 'Big +1. Our mobile conversion is ~40% lower than desktop and the card form is the biggest drop-off.',
        createdAt: hoursAgo(20),
      },
      {
        id: 'c-4820-2',
        author: users.liang,
        body: 'We already have the payment-token plumbing from the PayPal work, so this is mostly a front-end + merchant-config task.',
        createdAt: hoursAgo(18),
      },
    ],
    needsTriage: true,
    ai: {
      summary:
        'Feature request: add Apple Pay express checkout button to reduce mobile card-entry drop-off. Backend token plumbing reportedly already exists.',
      suggestedLabels: ['enhancement', 'checkout', 'mobile', 'priority: medium'],
      priority: 'medium',
      confidence: 0.81,
      draftComment: `Love this @priya-rao — express wallets are consistently our highest-leverage mobile conversion lever.

Since the payment-token plumbing from the PayPal integration is reusable (thanks @liang-z), the bulk of this is the front-end express button + merchant configuration. I'll size it for an upcoming cycle and post the spec here.`,
      canOpenFixPR: false,
    },
  },
  {
    id: 4819,
    number: 477,
    type: 'pull_request',
    state: 'open',
    title: 'fix(cart): debounce quantity stepper to stop duplicate line items',
    body: `Closes #471.

The +/- stepper fired an update per click, and rapid clicks created duplicate line items because each request raced the previous one's response.

This debounces the stepper at 250ms and makes the update idempotent by line id.

- [x] Unit test for rapid increment
- [x] Manual test on staging`,
    author: users.devon,
    labels: [
      { name: 'bug', color: 'd73a4a' },
      { name: 'cart', color: '5319e7' },
    ],
    createdAt: hoursAgo(6),
    commentCount: 1,
    comments: [
      {
        id: 'c-4819-1',
        author: users.fatima,
        body: 'Diff looks clean. Can we also clamp quantity to the available stock count while we are here?',
        createdAt: hoursAgo(4),
      },
    ],
    needsTriage: false,
    ai: {
      summary:
        'PR debouncing the cart quantity stepper to eliminate duplicate line items from request races. Has tests; one review comment about clamping to stock.',
      suggestedLabels: ['bug', 'cart', 'ready for review'],
      priority: 'high',
      confidence: 0.74,
      draftComment: `Nice fix @devon.kp. The idempotent-by-line-id approach is the right call.

Re @fatima.h's note: clamping to available stock is worth doing but is arguably a separate concern from the race fix — suggest we ship this and track the stock clamp as a fast-follow so we don't expand the PR scope.`,
      canOpenFixPR: false,
    },
  },
  {
    id: 4818,
    number: 474,
    type: 'issue',
    state: 'open',
    title: 'Order confirmation email shows the wrong currency symbol for EUR orders',
    body: `Customers in the EU are seeing "$" instead of "€" in the confirmation email, even though the in-app total is correct.

Example: order #A-90412 charged €48.00 but the email said "$48.00". The amount is right, just the symbol is wrong. Probably the email template hard-codes the locale.`,
    author: users.fatima,
    labels: [{ name: 'bug', color: 'd73a4a' }],
    createdAt: daysAgo(2),
    commentCount: 0,
    comments: [],
    needsTriage: true,
    ai: {
      summary:
        'Confirmation email hard-codes "$" instead of using the order currency, so EUR orders show the wrong symbol. Amount is correct; template-only bug.',
      suggestedLabels: ['bug', 'emails', 'i18n', 'priority: medium'],
      priority: 'medium',
      confidence: 0.88,
      draftComment: `Thanks @fatima.h — you're right, this is in the email template. It's formatting the amount with a hard-coded \`$\` rather than deriving the symbol from \`order.currency\`.

Good news is the charged amount is unaffected, so this is presentation-only. Fix incoming to use the order currency for the symbol.`,
      canOpenFixPR: true,
      fixPrTitle: 'fix(emails): derive currency symbol from order.currency in confirmation template',
      fixPrSummary:
        'Replace the hard-coded "$" in the order-confirmation template with Intl.NumberFormat keyed on order.currency. Adds a snapshot test for EUR and GBP.',
    },
  },
  {
    id: 4817,
    number: 470,
    type: 'issue',
    state: 'open',
    title: 'How do I configure a sandbox merchant account for local testing?',
    body: `New on the team 👋 I want to run checkout end-to-end locally against a test merchant but I can't find where the sandbox keys go. Is there a doc for this? The README mentions \`MERCHANT_KEY\` but not where to get a test one.`,
    author: users.noah,
    labels: [],
    createdAt: hoursAgo(9),
    commentCount: 0,
    comments: [],
    needsTriage: true,
    ai: {
      summary:
        'Onboarding question: new teammate needs docs for obtaining and configuring sandbox merchant keys for local checkout testing.',
      suggestedLabels: ['question', 'documentation', 'good first response'],
      priority: 'low',
      confidence: 0.7,
      draftComment: `Welcome aboard @noah-bk! 🎉

You can mint a sandbox \`MERCHANT_KEY\` from the dashboard under **Settings → Developers → Sandbox**, then drop it into \`.env.local\`. There's a short walkthrough in \`docs/local-checkout.md\`.

I'll also add a "Sandbox setup" link to the README since this trips up most new folks — flagging it as a docs gap.`,
      canOpenFixPR: false,
    },
  },
  {
    id: 4816,
    number: 468,
    type: 'pull_request',
    state: 'open',
    title: 'chore(deps): bump stripe from 14.18.0 to 14.21.0',
    body: `Bumps [stripe](https://github.com/stripe/stripe-node) from 14.18.0 to 14.21.0.

Release notes and changelog attached. No breaking changes flagged.`,
    author: users.bot,
    labels: [
      { name: 'dependencies', color: '0366d6' },
    ],
    createdAt: hoursAgo(14),
    commentCount: 0,
    comments: [],
    needsTriage: false,
    ai: {
      summary:
        'Dependabot patch bump for stripe (14.18.0 → 14.21.0). No breaking changes; CI green. Safe to merge.',
      suggestedLabels: ['dependencies', 'automerge candidate'],
      priority: 'low',
      confidence: 0.95,
      draftComment: `Patch-level bump with no breaking changes and green CI — safe to merge. Approving.`,
      canOpenFixPR: false,
    },
  },
  {
    id: 4815,
    number: 463,
    type: 'issue',
    state: 'open',
    title: 'Discount code field accepts leading/trailing spaces and then rejects the code',
    body: `If you paste a promo code with a trailing space (easy to do from an email), the field keeps the space and the code is rejected as invalid even though it's correct.

We should trim whitespace before validating. Minor but it generates support tickets.`,
    author: users.sam,
    labels: [],
    createdAt: daysAgo(3),
    commentCount: 1,
    comments: [
      {
        id: 'c-4815-1',
        author: users.maya,
        body: 'Support sees this a few times a week. Easy win.',
        createdAt: daysAgo(2),
      },
    ],
    needsTriage: true,
    ai: {
      summary:
        'Promo code input does not trim whitespace, so pasted codes with trailing spaces are wrongly rejected. Small, well-localized fix.',
      suggestedLabels: ['bug', 'checkout', 'good first issue', 'priority: low'],
      priority: 'low',
      confidence: 0.9,
      draftComment: `Agreed, this is a clean win @samuelw. We should \`.trim()\` the promo input before validation (and probably uppercase it to match how codes are stored).

Putting up a small fix.`,
      canOpenFixPR: true,
      fixPrTitle: 'fix(checkout): trim and normalize promo code input before validation',
      fixPrSummary:
        'Trim whitespace and uppercase the promo code before the validity check. Adds tests for padded and lowercase codes.',
    },
  },
  {
    id: 4814,
    number: 459,
    type: 'issue',
    state: 'open',
    title: 'Cart total flickers to $0.00 for a frame on slow connections',
    body: `On a throttled connection the order summary briefly renders "$0.00" before the real total hydrates. Looks broken/alarming to users even though the final value is correct.

Probably we're rendering before the totals query resolves — should show a skeleton instead of a zero.`,
    author: users.liang,
    labels: [{ name: 'bug', color: 'd73a4a' }, { name: 'ux', color: 'fbca04' }],
    createdAt: daysAgo(4),
    commentCount: 0,
    comments: [],
    needsTriage: true,
    ai: {
      summary:
        'Order summary renders a placeholder "$0.00" before totals hydrate on slow connections — should render a skeleton/loading state instead.',
      suggestedLabels: ['bug', 'ux', 'checkout', 'priority: low'],
      priority: 'low',
      confidence: 0.83,
      draftComment: `Good catch @liang-z. The summary is rendering before the totals query resolves. Swapping the initial \`0\` for a skeleton row removes the flash and reads as "loading" rather than "broken".

Fix going up.`,
      canOpenFixPR: true,
      fixPrTitle: 'fix(checkout): show skeleton instead of $0.00 while totals load',
      fixPrSummary:
        'Gate the order-summary total behind the totals query loading state and render a skeleton placeholder until it resolves.',
    },
  },
  {
    id: 4813,
    number: 455,
    type: 'pull_request',
    state: 'open',
    title: 'feat(checkout): persist guest cart across refresh via localStorage',
    body: `Closes #441.

Guests currently lose their cart on refresh. This persists the cart to localStorage and rehydrates on load, with a 7-day TTL.

- [x] Tests
- [ ] Needs design review on the "restored your cart" toast copy`,
    author: users.priya,
    labels: [{ name: 'enhancement', color: '0e8a16' }, { name: 'cart', color: '5319e7' }],
    createdAt: daysAgo(5),
    commentCount: 1,
    comments: [
      {
        id: 'c-4813-1',
        author: users.devon,
        body: 'Should we namespace the localStorage key by environment so staging and prod carts do not collide during local dev?',
        createdAt: daysAgo(4),
      },
    ],
    needsTriage: false,
    ai: {
      summary:
        'PR persisting guest carts to localStorage with a 7-day TTL. Tests present; pending design review on toast copy and an open question about namespacing the storage key.',
      suggestedLabels: ['enhancement', 'cart', 'needs design review'],
      priority: 'medium',
      confidence: 0.72,
      draftComment: `Solid quality-of-life win @priya-rao.

@devon.kp's namespacing point is worth addressing before merge — prefixing the key with the environment avoids cross-env collisions during local dev. Otherwise this is close; just needs the design sign-off on the restore toast copy.`,
      canOpenFixPR: false,
    },
  },
]

// A small pool of "incoming" issues that drives the realtime affordance in the
// offline fallback. When live, new issues arrive over Nango webhooks instead.
export const incomingIssues: Issue[] = [
  {
    id: 4830,
    number: 489,
    type: 'issue',
    state: 'open',
    title: 'Payment fails silently when billing ZIP contains a hyphen (US ZIP+4)',
    body: `Entering a ZIP+4 like \`94107-1234\` makes the pay button do nothing — no error, no charge. A plain 5-digit ZIP works. Our address autofill returns ZIP+4 so this hits a lot of users.`,
    author: users.maya,
    labels: [],
    createdAt: hoursAgo(0.02),
    commentCount: 0,
    comments: [],
    needsTriage: true,
    ai: {
      summary:
        'ZIP+4 billing codes (with a hyphen) cause a silent payment failure; only 5-digit ZIPs succeed. Likely over-strict ZIP validation.',
      suggestedLabels: ['bug', 'checkout', 'payments', 'priority: high'],
      priority: 'urgent',
      confidence: 0.86,
      draftComment: `Thanks @maya-l — this is a checkout blocker for anyone whose autofill returns ZIP+4. The validation regex is almost certainly rejecting the hyphenated form. Loosening it to accept \`#####\` and \`#####-####\`. Fix incoming.`,
      canOpenFixPR: true,
      fixPrTitle: 'fix(checkout): accept ZIP+4 billing codes in postal validation',
      fixPrSummary:
        'Widen the postal-code regex to accept both 5-digit and ZIP+4 formats and surface a real error instead of failing silently.',
    },
  },
  {
    id: 4831,
    number: 490,
    type: 'issue',
    state: 'open',
    title: 'Gift-card balance not deducted when combined with a credit card',
    body: `Split tender: applying a $25 gift card plus a credit card charges the full amount to the card and leaves the gift-card balance untouched.`,
    author: users.sam,
    labels: [],
    createdAt: hoursAgo(0.02),
    commentCount: 0,
    comments: [],
    needsTriage: true,
    ai: {
      summary:
        'Split-tender bug: gift-card balance is not decremented when paired with a credit card; the card is charged the full total.',
      suggestedLabels: ['bug', 'payments', 'priority: high'],
      priority: 'high',
      confidence: 0.8,
      draftComment: `Thanks @samuelw. Split tender should decrement the gift card first and only charge the remainder to the card — sounds like the gift-card leg isn't being committed. Investigating now.`,
      canOpenFixPR: false,
    },
  },
]
