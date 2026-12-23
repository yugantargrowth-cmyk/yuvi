# YUVI — SUBSCRIPTION & BILLING SPECIFICATION (`SUBSCRIPTION_BILLING_SPEC.md`)

## 1. Configurable Plans (`lib/billing/subscriptionEngine.ts`)
- **Starter** (₹1,999/mo or ₹19,990/yr, 14-day trial): 3 users, 500 leads, 25 knowledge docs, 1,000 AI calls/mo.
- **Professional** (₹4,999/mo or ₹49,990/yr, 14-day trial): 15 users, 5,000 leads, 250 knowledge docs, 10,000 AI calls/mo, Hybrid RAG, custom skills, pitch decks.
- **Enterprise** (₹14,999/mo or ₹149,990/yr, 14-day trial): 100 users, 50,000 leads, 2,500 knowledge docs, 100,000 AI calls/mo, API access.
- All plan prices, limits, and feature lists are configurable via `updatePlanConfig()` / Super Admin Control Center (`adminUpdatePlan()`).

## 2. Payment Provider & Webhook Verification (`api/billing/webhook.js`)
- Provider abstraction supports Razorpay (India) with strict separation between `mode: "test"` and `mode: "live"`.
- `POST /api/billing/webhook` verifies HMAC-SHA256 signature (`x-razorpay-signature`) against server-side `RAZORPAY_WEBHOOK_SECRET` using `crypto.timingSafeEqual`.
- Fails closed (`503` if secret unconfigured, `401` on signature mismatch).
- Paid entitlements are NEVER activated from frontend success messages. Card details are NEVER stored.
