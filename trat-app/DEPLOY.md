# Deploying $TRAT (Vercel)

The Vercel project is **hellostrat**. Every push to `main` deploys to hellostrat.com. The build command is `npm run test && tsc --noEmit && vite build`, so a failing test stops the deploy and the previous deployment stays live. Pull request branches get preview deployments; they are protected by Vercel login.

Keys live only in Vercel environment variables. Never put a value in a file in the repo, a chat or a commit. `.env.example` lists names only.

## 1. AI (needed for the agent)
| Variable | Where it is read | Notes |
|---|---|---|
| `AI_PROVIDER` | server | `openai` (default) or `anthropic` |
| `OPENAI_API_KEY` | server | sensitive |
| `OPENAI_MODEL` | server | the code does not guess a model |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` | server | only with `AI_PROVIDER=anthropic` |
| `AGENT_MAX_OUTPUT_TOKENS` | server | output cap per call, 200 to 3000 (default 1000) |
| `AGENT_USER_DAILY_CAP` | server | per-user daily calls (default 60). On main this is in memory, so only a speed bump |
| `AGENT_PAUSED` | server | `1` stops every AI call at once (global kill switch) |

`VITE_LIVE_AI` is no longer read by anything and can be deleted from Vercel. `/api/chat` is retired (410).

Set a monthly spend limit on the AI provider's dashboard.

Since Dec 17 the agent refuses every AI call with `sign_in_not_set_up` until sign-in (section 2) is set up, so nobody can run up the bill without an account. `AGENT_ALLOW_ANONYMOUS=1` turns that off; it exists for tests and must never be set in Vercel.

## 2. Sign-in and saved data (Supabase)
1. Create a Supabase project and run `supabase/schema.sql` in its SQL editor (run the whole file again after a PR that changes it; it is written to be re-run). Keep email confirmation on.
2. In Vercel, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (public-safe; security comes from row-level security in the schema). They are read at **build** time, so redeploy after adding them. The build also adds the Supabase origin to the Content-Security-Policy.
3. In Supabase, open Authentication, then URL Configuration. Set **Site URL** to `https://hellostrat.com` and add `https://hellostrat.com/**` under Redirect URLs. Without this, the confirmation and password reset emails send people to `localhost:3000`.
4. Sign-in emails (confirm account, reset password): Supabase's built-in sender sends only 2 emails an hour for the whole project, and only to members of your Supabase team. Before real users sign up, connect your own sender: Supabase > Authentication > Emails > SMTP Settings, turn on custom SMTP and enter a provider's SMTP details (Resend works: host `smtp.resend.com`, port 465, user `resend`, password your Resend API key, sender on your verified domain). Then raise the email rate limit under Authentication > Rate Limits.
5. With these set, sign-in appears, state syncs to the `app_state` table, and the agent works for signed-in people only. New people choose **Create account**, open the confirmation email, and land back on the site signed in.

## 3. Server-only keys
Mark each as sensitive. Never put them in a `VITE_` variable, because those are sent to the browser.
| Variable | Turns on | Without it |
|---|---|---|
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | the hard daily allowance, account deletion, the "For shops" request form and the phone lines | in-memory limit only; the request form says "not set up yet" |
| `GOOGLE_PLACES_API_KEY` | "Find shops for me" on the Shops page, ranked by fit. Enable "Places API (New)" in Google Cloud, restrict the key to that API, and set a daily quota and a budget alert. Each search asks for rating, review count and hours, which Google bills at its Text Search Enterprise rate | the finder says it is off and shops are added by hand |
| `CONNECTIONS_KEY` | the connections layer (MailerLite, parked with the Newsletter business) | not used by the live business |
| `LEADS_PAUSED` | `1` stops new shop requests | |
| `AGENT_RETRY_MAX_OUTPUT_TOKENS`, `AGENT_TIMEOUT_MS`, `OPENAI_REASONING_EFFORT`, `OPENAI_RETRY_REASONING_EFFORT` | optional tuning | safe defaults |

## 4. Missed-call recovery lines (Twilio)
The code is in `server/lines.ts` and stays off (404) until every step below is done. Each step is Sean's: it opens accounts, buys numbers or registers a business.
1. Supabase (section 2) with the service-role key, and run `supabase/schema.sql` again (it adds `shop_requests`, `recovery_lines`, `recovery_optouts`, `recovery_messages`).
2. A Twilio account, upgraded from trial, with a spend limit and usage alerts.
3. A2P 10DLC registration (brand and campaign) in Twilio before any business texts go out. Unregistered texts to US numbers are blocked or filtered.
4. One Twilio number per shop. On the number: "A call comes in" webhook `POST https://hellostrat.com/api/twilio?event=voice`, "A message comes in" webhook `POST https://hellostrat.com/api/twilio?event=sms`.
5. In Supabase, insert one `recovery_lines` row per shop: `owner_id` (the operator's user id), `twilio_number` (E.164, for example +14045550123), `enabled=true`. The operator then fills the shop's setup and alert phone in the app.
6. In Vercel: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `RECOVERY_WEBHOOK_BASE=https://hellostrat.com`, optional `RECOVERY_VOICE_NOTE_URL`, then `RECOVERY_LINES_ENABLED=1`. Redeploy.
7. The shop sets "forward when not answered" from its main line to the Twilio number. Test with a call from your own phone first.

Limits built in: Twilio's signature is checked on every request; STOP, START and HELP are handled; one greeting per caller per 10 minutes; 15 replies per caller and 300 per line per day, failing closed; the owner gets a text alert for each new need, marked urgent when it is.

## 5. Lead supply (shops asking for the service)
Shops fill in the public page `hellostrat.com/#/for-shops`. Requests land in `shop_requests` (consent recorded, IP stored only as a hash, 5 per IP per hour, a hidden field drops bots). To hand one to an operator, set `assigned_to` to their user id and `status` to `assigned` in Supabase. It then shows on their Leads page, which they can read only for their own rows. There is no admin screen yet.

## 5b. Cold email to shops (Resend), off until you turn it on
The AI drafts a first email and two follow-ups (day 3 and day 7) for each shop; that works as soon as the AI and sign-in are set up. Until sending is on, the app has you copy each email and send it from your own inbox, then press "I sent it".

To let $TRAT send, one email per click:
1. Make a Resend account and verify a sending domain. Use a subdomain such as `mail.hellostrat.com`, not your main domain, so cold email can't hurt your other mail. Add the SPF, DKIM and DMARC records Resend gives you.
2. Run `supabase/schema.sql` again in the SQL editor. It adds `outreach_messages` and `outreach_optouts` and changes nothing else.
3. In Vercel (Production), add:

| Variable | Value |
|---|---|
| `RESEND_API_KEY` | from Resend |
| `OUTREACH_FROM` | e.g. `Sean at $TRAT <sean@mail.hellostrat.com>`, on the verified domain. Must be honest about who is writing |
| `OUTREACH_ALLOWED_EMAILS` | the sign-in emails allowed to send, comma-separated. Nobody else can, even with sending on |
| `OUTREACH_DAILY_MAX` | optional, default 40 per person per day, at most 200 |
| `OUTREACH_SENDING` | `1` turns sending on. Remove it to turn sending off at once |

4. Redeploy, then fill in "Your email details" on the Shops page, including a real mailing address.

What the code enforces: every email ends with your name, business, mailing address, a line saying it is a business offer, and an unsubscribe link, plus one-click unsubscribe headers. Unsubscribes are kept as one-way hashes and apply to every sender; an unsubscribed address is never emailed again. Emails go in order, follow-ups wait their days, the same email never goes twice, and each send needs a click. Subjects can't start with Re: or Fwd: on a first email. Only the booking link survives in the AI's text. No cold texts and no AI calls.

What the law still asks of you (CAN-SPAM, a lawyer should confirm): honor unsubscribe replies too, within 10 business days; don't buy lists; send only to business addresses you found on the shop's own public pages. Google's terms limit storing Places data, so check that with the lawyer before relying on saved shops.

## 5c. Booking the 15-minute call
Run `supabase/schema.sql` again (adds `booking_pages` and `bookings`). Then on the Shops page open "Your booking page", pick a link name, days and hours, tick Open and save. Your link is `hellostrat.com/#/book/<link name>`; saving fills it into "Your email details" so the cold emails carry it. Shop owners need no account. Bookings show under "Your booking page"; nobody is emailed automatically, so confirm each call yourself. 5 bookings per address per hour, one booking per slot (a database rule), a hidden field drops bots. No new keys.

## 5d. Plans and payment (Stripe), off until you add the keys
Use Stripe's test mode first, then repeat with live keys.
1. Run `supabase/schema.sql` again (adds `stripe_customer`, `stripe_subscription`, `billing_status`, `billing_event_at` to `profiles`).
2. In Stripe, create one product per paid plan (Go, Plus, Pro) with a monthly recurring price. The app's prices in `src/lib/pricing.ts` are placeholders; Stripe charges what you set there, so decide real prices first.
3. Stripe > Developers > Webhooks > Add endpoint: `https://hellostrat.com/api/account?op=stripe-webhook`, events `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`. Copy its signing secret.
4. Stripe > Settings > Billing > Customer portal: turn it on and allow cancel, card updates and switching between your three prices.
5. Vercel env vars (Production): `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_GO`, `STRIPE_PRICE_PLUS`, `STRIPE_PRICE_PRO` (price ids, `price_...`; leave one out to hide that plan), and `PUBLIC_URL=https://hellostrat.com`. Redeploy.

Billing stays off until the secret key, the webhook secret, the service-role key and at least one price are all set; until then Settings shows the prototype plan switch. Once on, a plan changes only from Stripe's signed webhook, never from the browser. People pay and manage cards on Stripe's own pages. Deleting an account cancels its subscription first, and nothing is deleted if Stripe can't be reached. Vercel Hobby doesn't allow charging anyone: move to Pro first. Refund terms in `docs/legal/` still need the lawyer.

## 5e. The six AI desks, price per business, and fully automated sending (Dec 23, 2026)

Everything here is built and **off**. Nothing sends email, charges anyone or calls Google until you add the keys below. Do the steps in order; each one works on its own.

**Step 1. Database (Supabase).** Open the SQL editor and run the whole `supabase/schema.sql` again. It is safe to repeat. It adds the desk tables, per-business billing, monthly allowances and prospect claims, and raises the cap on running businesses from 3 to 25. Until you run it, the Clients page says it cannot load.

**Step 2. AI.** Already set if `/api/health` shows `aiConfigured: true` (`OPENAI_API_KEY`, `OPENAI_MODEL`). Put a monthly spending limit on the OpenAI account before step 4.

**Step 3. Google Maps search.** `GOOGLE_PLACES_API_KEY`, as in section 3. Set a daily quota in Google Cloud too; the app also caps searches per business each month.

**Step 4. Email (Resend), one account for both kinds of email.**
1. Resend Pro plan (needed above 3,000 emails a month or 100 a day).
2. Verify two subdomains in Resend: one for cold email (e.g. `mail.hellostrat.com`, already in 5b) and one for the desks, e.g. `desk.hellostrat.com`. Add the DNS records Resend shows (SPF, DKIM, and the **MX record for receiving** on the desk subdomain).
3. In Resend, turn on receiving for the desk subdomain and add a webhook for the event `email.received` pointing to `https://hellostrat.com/api/desk?op=inbound`. Copy its signing secret (starts with `whsec_`).
4. Vercel env vars:

| Variable | What it does |
|---|---|
| `RESEND_API_KEY` | sending and reading received email |
| `DESK_DOMAIN` | the desk subdomain, e.g. `desk.hellostrat.com`. Client lead addresses and prospect reply addresses live here |
| `RESEND_WEBHOOK_SECRET` | the `whsec_...` secret from the webhook |
| `DESK_SENDING` | `1` lets the desks email leads and owners. Remove it to stop all desk email at once |
| `OUTREACH_FROM`, `OUTREACH_SENDING`, `OUTREACH_ALLOWED_EMAILS` | cold email, as in 5b |
| `OUTREACH_PAID_OPERATORS` | optional. `1` lets anyone who owns a paid business send cold email, not only the allow-list. Leave it off until you have checked a few operators yourself |
| `OUTREACH_AUTOREPLY` | optional. `1` sends the AI's answers to interested prospects without waiting for the operator. Leave it off at first |

**Step 5. The daily run.** Vercel runs `/api/desk?op=tick` once a day (14:00 UTC, set in `vercel.json`) to send follow-ups and scheduled cold email. Add `CRON_SECRET` (any long random string) in Vercel; without it the run refuses to start. The Hobby plan allows one run a day; Vercel Pro allows more often (change the schedule then).

**Step 6. Price per business (Stripe).** In Stripe, create one Product per business, each with a monthly recurring price in US dollars that matches `BUSINESS_FEES` in `src/lib/pricing.ts`: commercial roofing $60, commercial maintenance $60, cleaning contracts $65, collision follow-up $79, med spa replies $95, paid-lead desk $105. Add each price id in Vercel next to the keys from 5d: `STRIPE_PRICE_ROOFING`, `STRIPE_PRICE_MAINTENANCE`, `STRIPE_PRICE_CLEANING`, `STRIPE_PRICE_COLLISION`, `STRIPE_PRICE_MED_SPA` (leave it out until the lawyer clears med spa), `STRIPE_PRICE_PAID_LEAD`. A business with no price id set can't be bought. In the Stripe billing portal settings, allow customers to change quantity. The webhook from 5d must also send `customer.subscription.created`, `.updated` and `.deleted`. If you ever change a price, change it in Stripe and in `BUSINESS_FEES` together. Rerun `supabase/schema.sql` first (adds `profiles.paid_by_business`).

**Step 7. Legal.** Have the lawyer review: the client terms each operator uses, CAN-SPAM handling, and the med spa desk (HIPAA business associate question). The med spa business cannot be bought until `needsLawyer` is removed from its profile in `src/lib/desk.ts`.

**What stays manual by design:** operators approve each cold email sequence before it is scheduled, and put each new client live after checking they paid. Their clients' payments go to the operator's own Stripe payment link, so $TRAT takes no cut of them yet (see the pricing doc).

## 6. Checks after a deploy
- `https://hellostrat.com/` loads.
- `GET /api/agent` returns 405. `GET /api/chat` returns 410.
- `POST /api/agent` with no sign-in returns 503 `sign_in_not_set_up` until Supabase is set up.
- `POST /api/leads` returns 503 `not_configured` until the service-role key is set. `POST /api/twilio?event=voice` returns 404 until the lines are on.
- `GET /api/leads?op=book-slots&slug=x` returns 404 (or 503 before the service key is set).
- `GET /api/leads?op=outreach-status` with no sign-in returns 401. `GET /api/leads?op=unsub&id=x` returns a "Link not recognized" page.
- `GET /api/account?op=billing` returns `{"enabled":false}` until Stripe is set up, then 401 without sign-in.
- `GET /api/health` returns `{ok, aiConfigured, paused, supabaseConfigured}` (booleans only).
- Headers: `curl -sI https://hellostrat.com/ | grep -i -E 'strict|frame|nosniff|referrer|permissions|content-security'`.

## 7. Reading usage and cost
Each AI call writes one `agent_call` line to the Vercel function logs with token counts, model, latency and result, never message text. Vercel > hellostrat > Logs, filter `/api/agent`, search `agent_call`. Field meanings and the cost formula are in `docs/usage-logs.md`; plan math is in `docs/cost-model.md`.

## 8. Kill switches
- Everyone: set `AGENT_PAUSED=1` and redeploy. Every AI call is refused before the provider is called.
- One user: Settings > "Pause all businesses".
- Phone lines: unset `RECOVERY_LINES_ENABLED` (all lines) or set `enabled=false` on one `recovery_lines` row. Forwarding on the shop's phone should be turned off too, so calls ring as before.
- Shop requests: `LEADS_PAUSED=1`.

## Before anyone else uses it or pays
Vercel Hobby is for non-commercial use only: move to Pro before charging anyone. Turn on sign-in before sharing the URL. Have a lawyer review the drafts in `docs/legal/` (see `docs/legal/lawyer-brief.md`).
