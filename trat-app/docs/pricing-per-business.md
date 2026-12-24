# Price per business

**Current, Dec 24, 2026.** Prices and caps are in `src/lib/pricing.ts` (`BUSINESS_FEES`, `DESK_CAPS`, `EXTRA_INBOX_FEE`). `scripts/test-desk.mjs` fails the build if the worst case of any business goes above 40% of its fee.

- One sending inbox is in every fee: budgeted at $4.35 a month (mailbox, a share of its domain, warm-up). It replaced the Google Maps searches, which are no longer needed.
- Extra inboxes are $4.50 a month each, which is what they cost with the domain share and Stripe's fee. No margin.
- Paid enquiries are billed at cost, whatever `LEAD_PRICE_USD` says. No margin.
- $TRAT's 10% of client payments is taken by Stripe Connect as each payment happens. Stripe bills its card fees to the user, and charges $TRAT nothing for Connect in this set-up (docs.stripe.com/connect/saas, "Stripe-owned pricing model").

Everything below is the earlier working, kept as history. Where it differs, the lines above win.

## History: three options for Sean

Status: **decided by Sean, Dec 23, 2026: a 60% margin floor per business, plus a planned 10% cut.** Prices are in `src/lib/pricing.ts` (`BUSINESS_FEES`, `DESK_CAPS`). The options and the 75% table below are kept as history.

## The rule
Browsing is free. Each business copy a user runs is billed monthly, and a user can run as many as they like. The fee must cover the worst case of what one copy can cost $TRAT, so every copy has hard caps, checked on the server before the cost happens:

| Cap per copy | Option A | Option B | Option C |
|---|---|---|---|
| Agent chat and drafting calls a day | 8 | 5 | 16 |
| Desk AI messages a month (lead replies, follow-ups, reply sorting) | 400 | 250 | 900 |
| Cold emails a day | 30 | 20 | 60 |
| Google Maps searches a month | 60 | 40 | 120 |
| Clients served at once | 5 | 3 | 12 |

The shared caps (agent calls, cold email, searches, clients) are in `BUSINESS_CAPS`; desk AI caps differ by business (`DESK_CAPS`).

## Unit costs (worst case, checked Dec 23, 2026)
| Item | Cost | Source |
|---|---|---|
| Agent call at the size the server allows | $0.024 | docs/cost-model.md (model price is an assumption) |
| Desk message, about 3,000 tokens in and 400 out | $0.010 | same model price |
| Email past Resend Pro's included 50,000 a month | $0.0009 | resend.com/pricing (Pro $20 a month for 50,000; received mail counts too) |
| Google Places Text Search with phone, website and hours | $0.035 | Google Maps Platform pricing (Enterprise fields, $35 per 1,000 past the free 1,000) |
| Stripe card fee plus Stripe Billing | 3.6% + $0.30 a charge | stripe.com/pricing (2.9% + 30 cents, Billing 0.7%) |
| Stripe Connect, only if $TRAT collects a cut | about $2.50 a month per user | stripe.com/connect/pricing ($2 per active account, 0.25% + 25 cents per payout) |

## The three options, at every cap used in full
| | A: flat | B: lower fee plus a cut | C: bigger copies |
|---|---|---|---|
| Fee a month for each business | $39 | $32, plus 10% of what the user's clients pay through $TRAT | $79 |
| Agent AI | $5.76 | $3.60 | $11.52 |
| Desk AI | $4.00 | $2.50 | $9.00 |
| Email | $1.80 | $1.26 | $3.51 |
| Google search | $2.10 | $1.40 | $4.20 |
| Stripe on the fee | $1.70 | $1.45 | $3.14 |
| Stripe Connect | none | $2.50 | none |
| **Worst-case cost** | **$15.36** | **$12.71** | **$31.37** |
| Share of the fee left after the worst case | 61% | 60% (before the cut) | 60% |
| Copies needed to cover the shared $65 a month (Vercel Pro, Supabase Pro, Resend Pro) | 3 | 4 | 2 |

`scripts/test-desk.mjs` fails the build if option A's worst case ever goes above 40% of its fee.

### What each option means
- **A (recommended to start).** One number, easy to explain, and nothing to build. The fee alone covers every cost with room to spare. No cut, because users collect from their clients through their own Stripe payment links, so $TRAT never sees those payments.
- **B.** A lower door price, and $TRAT shares in what users collect. It only works if client payments run through $TRAT (Stripe Connect), which is **not built**. It adds a monthly Connect cost, onboarding (identity checks) for every user, and payout handling. The fee still covers the worst case on its own, so the cut is extra.
- **C.** For users who want more clients per copy. Same margin as A, fewer copies to manage. Could sit next to A later as a bigger size.

## In the code: 60% margin floor per business (Sean, Dec 23)
| Business | Fee a month per copy | Desk AI cap per copy | Worst-case cost per copy (caps hit, Stripe included) | Margin before fixed costs |
|---|---|---|---|---|
| Commercial roofing | $60 | 550 | $17.89 | 70% |
| Commercial maintenance | $60 | 550 | $17.89 | 70% |
| Cleaning contracts | $65 | 750 | $20.43 | 69% |
| Collision follow-up | $79 | 1,250 | $26.83 | 66% |
| Med spa replies (not for sale until legal review) | $95 | 1,850 | $34.49 | 64% |
| Paid-lead desk (AI replies stop past 50 leads a client a month) | $105 | 1,550 | $31.31 | 70% |

`scripts/test-desk.mjs` fails the build if any business's worst case goes above 40% of its fee. The shared $65 a month (Vercel Pro, Supabase Pro, Resend Pro) is not in these figures; at 10 paid copies it takes about $6.50 a copy, so the thinnest one (med spa) would sit near 57% until there are more copies. Stripe Connect for the cut (about $2.50 per user a month) is not built and not in the figures either.

The 10% cut is planned on top. On the prices the businesses were simulated at, one client would bring roughly $70 to $155 a month. That is where most of $TRAT's income would come from, so Stripe Connect is the next thing to build.

## Earlier proposal: 75% margin on the fee plus a 10% cut (Dec 23)
Proposal only; Sean chose the 60% prices below instead.

Rule used: worst-case cost (every cap hit, Stripe 3.6% + $0.30 on the fee, Stripe Connect $2.50, a share of the $65 fixed costs assuming only 10 paid copies) stays at or under 25% of the fee.

Workload per copy: 5 clients. Each lead takes about 5.5 AI messages (read it, first reply, the follow-ups, half a back-and-forth) plus 10% for sorting replies. User side is the same for every business: 8 agent calls a day, 30 cold emails a day, 60 searches a month ($8.67).

| Business | Leads per client a month | Desk AI cap per copy | Worst-case cost | Lowest fee at 75% | Proposed fee | Fee margin |
|---|---|---|---|---|---|---|
| Med spa replies | 60 | 1,850 | $38.06 | $179 | $179 | 75% |
| Commercial roofing | 15 | 550 | $23.71 | $112 | $119 | 77% |
| Cleaning contracts | 20 | 750 | $25.89 | $122 | $129 | 76% |
| Commercial maintenance | 15 | 550 | $23.71 | $112 | $119 | 77% |
| Collision follow-up | 40 | 1,250 | $31.43 | $148 | $149 | 75% |
| Paid-lead desk | 80 | 2,450 | $44.69 | $210 | $199 or lower the cap | 74% at $199 |

The 10% cut is on top and needs Stripe Connect, which is not built. On the prices these businesses were simulated at, one client would add roughly: med spa $125, roofing $150, cleaning $155, maintenance $150, collision $120, paid-lead $70 a month. These are planning figures for $TRAT only, never shown to users.

## Two copies of the same business in one area
Built now:
- **One user per company, per business.** When a user approves a cold email sequence, the company (by website or email domain) is claimed for that business for 60 days, and for as long as it stays their client. Other users running the same business see it marked "Taken by another user" in search and cannot email it. A different business may still contact the same company.
- A user's own copies of the same business are meant for different areas (the start question asks where).

Possible later, if crowding shows up: limit each business to a set number of users per county or ZIP code.

## What is not covered by the fee rule
- Support time, refunds and chargebacks.
- Twilio texting, which none of the six open businesses use. It returns with the missed-call business, which needs its own price because every client line costs a number and carrier registration.
- Lawyer review, needed before launch.

## Honesty
No option is described to users with income figures. The business pages say plainly that nothing promises income and that users still need clients who decide to pay.
