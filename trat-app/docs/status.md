# $TRAT feature status

Living file. Last updated Dec 23, 2026. States: **live** (on hellostrat.com), **built** (code on main, waiting on a setup step), **blocked** (waiting on the named thing), **not built**.

Since Dec 23 six AI desks are open (med spa replies, commercial roofing, cleaning contracts, commercial maintenance, collision, paid-lead desk), billed per business copy. The recovery suite and missed-call recovery are parked as Coming soon. Sending, receiving, search and billing are built and off until the keys in DEPLOY.md 5e are added.

| Feature | State | Tested by | What blocks it |
|---|---|---|---|
| Brand: gold sampled from the logo, favicon and app icons | live | test-contrast | |
| Missed-call recovery business page, steps, Start | live | validate, test-run, test-honesty | |
| Businesses page: recovery suite with its parts, six Coming soon businesses | live | test-a11y | |
| Public front page on the sign-in screen (how it works, open and coming businesses) | live | test-auth, test-legal | |
| Shops list: stages, notes, per-shop setup, remove | live (this device; synced once sign-in is on) | test-recovery | |
| Text-back test (play a missed caller against a shop's setup) | built | test-recovery, test-agent | sign-in (every AI call needs it) |
| Owner alerts in the test and on real lines | built | test-recovery | as above |
| Public "For shops" page | live | test-a11y | |
| Shop request form saving to `shop_requests` | built | test-recovery | Supabase, service-role key, schema |
| Leads page (requests assigned to an operator) | built | test-recovery | as above, plus assigning rows in Supabase |
| "Find shops for me" (Google Places) | built | test-prospects | `GOOGLE_PLACES_API_KEY` |
| Phone lines: missed-call webhook, text replies, STOP/START/HELP, caps, alerts | built, off | test-recovery | Twilio account, numbers, A2P 10DLC, envs (DEPLOY.md section 4) |
| Agent refuses AI calls without sign-in | live | test-agent | |
| Sign-in, saved state in Supabase | built | test-agent | Supabase project and `VITE_SUPABASE_*` |
| Hard daily allowance per user | built | test-usage | service-role key |
| Up to 3 running copies of a business | built | test-instances | |
| Dashboard chart (Line / Candles / Bar, stock-style range bar under it) counting real shop activity; empty state with no data | live | test-activity | |
| Still background (hover lift and glow removed), sidebar: Dashboard, Shops, Leads, Businesses, Settings | live | test-activity | |
| No income projections in data, UI, prompts, docs | live | validate, test-honesty | |
| Legal draft pages | live | test-legal | lawyer review |
| Export my data / Delete my account | live / built | test-legal, test-account | service-role key for delete |
| Security headers, secret scan, fuzz tests | live | test-secrets, test-fuzz | |
| End-to-end browser tests | specs only | not run | `npx playwright install chromium && npm run test:e2e` on a machine with a browser |
| Newsletter business and the eight other online businesses | parked | validate-playbooks | |
| AI desk: leads in, AI replies, owner alerts, follow-ups, unsubscribes | built, off | test-desk | DESK_DOMAIN, Resend receiving, DESK_SENDING, schema |
| Scheduled cold email and AI-sorted prospect replies | built, off | test-desk | OUTREACH_SENDING, Resend, CRON_SECRET |
| Price per business (one Stripe price each, bought in quantity), caps per copy | built, off | test-desk | STRIPE_PRICE_ROOFING and the five others (DEPLOY 5e step 6) |
| Prospect claims (one operator per company per business) | built | test-desk | schema |
| Revenue share on clients' payments | not built | | needs Stripe Connect; see docs/pricing-per-business.md |
| Admin screen to assign leads | not built | | assign in Supabase for now |
