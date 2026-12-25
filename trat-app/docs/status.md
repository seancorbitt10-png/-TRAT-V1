# $TRAT feature status

Living file. Last updated Dec 25, 2026. States: **live** (works on hellostrat.com now), **waiting** (built and tested, needs a key or a set-up step from DEPLOY.md), **parked** (code kept, not offered).

The Admin page in the app shows the same thing live: every key, whether it works, and the name of what is missing.

| Feature | State | Tested by | What it waits for |
|---|---|---|---|
| Black, white and purple look on every page, phone and desktop | live | test-contrast, test-a11y, screenshots | |
| Front page, sign-up, sign-in, password reset | live | test-auth | sign-in email to anyone outside the team needs DEPLOY step 5 |
| Dashboard: money chart (line, candles, bars; 1D to All or own dates), a card for each business | live | test-activity | |
| Analytics: six counts with the same chart | live | test-activity | |
| Bell (what needs you, agent notes) and date calendar | live | test-todo, e2e | booked calls show once DEPLOY step 1 is done |
| Message bar: text files and speech to text | live | test-attach, test-agent, e2e | speech needs Chrome, Edge or Safari |
| Businesses, details, free browsing | live | validate, test-honesty | |
| Set-up in five steps, with the choice of a 15-minute call or fully AI | waiting | test-cold | DEPLOY step 1 |
| Company list: find companies by state, city or ZIP | waiting | test-cold | steps 1 and 6 |
| Cold email from inboxes of its own, follow-ups, unsubscribe | waiting | test-cold | step 7 |
| Replies sorted and answered, by hand or by itself | waiting | test-cold | step 7 |
| Client sign-up page | waiting | test-desk, test-cold | step 1 |
| AI answers clients' customers, alerts, follow-ups | waiting | test-desk | step 4 |
| Monthly price per business, extra inboxes | waiting | test-desk, test-pipeline | step 8 |
| Clients pay through $TRAT, 10% kept (Stripe Connect) | waiting | test-cold | step 9 |
| Enquiries from shop owners, passed to users in turn | waiting | test-cold | step 10; no ads run |
| Booking page for 15-minute calls | waiting | test-pipeline | step 1 |
| Admin page: key checks, inboxes, company list, enquiries | waiting | test-cold | step 2 |
| Med spa replies | parked for a lawyer | test-desk | `MED_SPA_REVIEWED=1` after the review |
| Missed-call recovery and the recovery suite | parked, shown as coming soon | test-recovery | a later update |
| Legal pages | live, marked as drafts | test-legal | lawyer review |

Not built: PDFs, Word files and pictures in the message bar, ads for shop owners (they cost money), texting, a team or staff login, refunds from inside the app (do them in Stripe).
