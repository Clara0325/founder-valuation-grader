/*
 * ValuLens runtime configuration.
 * ------------------------------------------------------------
 * Paste your live checkout links here. The moment a URL is set,
 * clicking that product's checkout button opens it in a new tab.
 * While a URL is empty, the button shows the "Checkout link
 * connecting…" flow (email lead capture + prefilled request mail).
 *
 * Works with any hosted checkout: Lemon Squeezy, Gumroad, PayPal,
 * Stripe Payment Links, Paddle, etc.
 */
window.VALU_LENS_CONFIG = {
  // $49 Full Investor-Grade Valuation & 10-Point Red-Flag Memo
  // e.g. "https://your-store.lemonsqueezy.com/checkout/buy/xxxxxxxx"
  CHECKOUT_URL_MEMO: "https://yukyong.gumroad.com/l/valulens-memo?wanted=true",

  // $199 1:1 Async Deal-Advisor Deck & Financial Model Review
  // e.g. "https://gumroad.com/l/valu-lens-review" or a PayPal link
  CHECKOUT_URL_ADVISOR: "https://yukyong.gumroad.com/l/valulens-advisor-review?wanted=true",

  // Optional lead form endpoint (Formspree, Basin, Google Apps Script, etc.).
  // When empty, the modal falls back to a prefilled request email.
  LEAD_ENDPOINT: "",

  // Where request emails and customer questions go
  CONTACT_EMAIL: "clara@starion.partners"
};
