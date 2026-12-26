# Setting up $TRAT: every key, in order

Everything in this file is built. Each part stays off until its key is in Vercel, and says so on screen. Do the steps in order: each one works on its own, so you can stop after any of them.

Never put a real key in this file, in the repository or in a chat. Keys go into Vercel only.

**How to add a setting in Vercel.** vercel.com, project **hellostrat**, **Environment Variables** in the sidebar. Type the name and the value, choose **Production**, press **Save**. New settings only work after a new deployment: **Deployments**, the three dots next to the newest one, **Redeploy**.

**How to tell that it worked.** After step 2, sign in at hellostrat.com and open **Admin** in the menu. It tests every key and names what is missing.

**Already set on Dec 24, 2026:** `AI_PROVIDER`, `OPENAI_API_KEY`, `OPENAI_MODEL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.

| Step | Turns on | Cost | First real test? |
|---|---|---|---|
| 1. Database update | set-up, the chart, clients, prospects | free | yes, first |
| 2. Admin and secrets | the Admin page, the scheduled run | free | yes |
| 3. OpenAI spending limit | a ceiling on the AI bill | free | yes |
| 4. Service email (Resend) | AI answers to clients' customers, alerts | free up to 100 emails a day | yes |
| 5. Sign-in emails | anyone can make an account; the new email look | free | yes |
| 6. Company list | companies to write to | free | yes |
| 7. Sending inboxes | email to new companies | about $58 the first month, then $30 a month | yes; start it early, it needs 2 weeks |
| 8. Payments from users (Stripe) | monthly fees, extra inboxes | Stripe's fee per charge; Vercel Pro $20 a month | before anyone else pays |
| 9. Clients pay through $TRAT | the 10% cut | nothing extra | before the first client pays |
| 10. Enquiries from shop owners | passing enquiries to users | free; ads cost money | can wait |
| 11. Med spa | selling the med spa business | a lawyer | can wait |

## 1. Database update (Supabase)
1. Open `supabase/schema.sql` in this repository on GitHub and press the copy button.
2. supabase.com, your $TRAT project, **SQL Editor**, new query. Paste the whole file and press **Run**. It is safe to run again at any time and deletes nothing.
3. Check: `https://hellostrat.com/api/health` shows `"databaseReady":true`.

Until this is done the site works, but set-up and the chart say they are waiting for an update.

**Run it again after Dec 26, 2026.** Supabase no longer lets anyone, not even the site's own server, use a new table by default. The file now gives the server the access it needs, also for tables added later, lets each signed-in person save their own data directly, and adds the table that carries background photos between a person's devices. The site works without it: saving goes through the server, and photos stay on the device they were added on.

If you ever replace the Supabase key: **Settings**, **API Keys**. Both the older `service_role` key and the newer secret key (`sb_secret_...`) work in `SUPABASE_SERVICE_ROLE_KEY`. Supabase plans to retire the older ones in early 2027.

## 2. Admin page and the scheduled run
| Name | Value |
|---|---|
| `ADMIN_EMAILS` | the email address you sign in to hellostrat.com with |

Redeploy, sign in, open **Admin**. Press **Make one** under "Make a random secret" twice, once for each of these:

| Name | Value |
|---|---|
| `CRON_SECRET` | the first random secret |
| `CONNECTIONS_KEY` | the second one. It protects the inbox passwords. If you change it later, load the inboxes again |

Vercel's free plan starts the scheduled run once a day, at 9 AM Eastern in winter. To send through the day and answer replies quickly, let the database start it every 10 minutes: open `supabase/cron.sql`, put your `CRON_SECRET` where it says `PASTE_CRON_SECRET_HERE`, and run it in the Supabase SQL Editor. Do this before step 7.

## 3. A spending limit on the AI
platform.openai.com, **Settings**, **Organization**, **Limits**, **Edit spend limit**. Enter a monthly amount, turn on **Enforce a hard limit** and save. $20 is plenty for a first test.

## 4. Service email (Resend)
This sends the AI's answers to clients' customers and the alerts. It never sends email to new companies: Resend's rules forbid that.
1. Make an account at resend.com. The free plan covers 3,000 emails a month and 100 a day.
2. **Domains**, **Add domain**: `desk.hellostrat.com`. Turn on **Enable Receiving**.
3. Resend lists DNS records. hellostrat.com's DNS is at Porkbun: porkbun.com, your domain, **DNS**. Add each record. In **Host**, leave out `.hellostrat.com`, so `send.desk.hellostrat.com` becomes `send.desk`. Copy the receiving (MX) record exactly as Resend shows it.
4. Back in Resend press **Verify DNS Records**. It often takes minutes, sometimes a few hours.
5. **API Keys**, **Create API key**, with **Full access** (a sending-only key can't read incoming email).
6. **Webhooks**, **Add Webhook**. Address `https://hellostrat.com/api/desk?op=inbound`, event `email.received`. Open it and copy the signing secret.

| Name | Value |
|---|---|
| `RESEND_API_KEY` | the key from 5 (`re_...`) |
| `DESK_DOMAIN` | `desk.hellostrat.com` |
| `RESEND_WEBHOOK_SECRET` | the signing secret from 6 (`whsec_...`) |
| `DESK_SENDING` | `1` |

Check: both email lines on Admin have a tick.

## 5. Sign-in emails and their look (Supabase)
Supabase's own sender reaches only your team and sends 2 emails an hour, so nobody else can confirm an account until this is done.
1. **Authentication**, **URL Configuration**. Site URL `https://hellostrat.com`, Redirect URLs `https://hellostrat.com/**`.
2. **Authentication**, **Emails**, **SMTP Settings**. Turn on custom SMTP. Sender `hello@desk.hellostrat.com`, name `$TRAT`, host `smtp.resend.com`, port `465`, user `resend`, password: your Resend key.
3. **Authentication**, **Emails**, **Templates**. Paste each file over the matching template:

| Template | File | Subject |
|---|---|---|
| Confirm signup | `supabase/emails/confirm-signup.html` | Confirm your $TRAT email |
| Reset password | `supabase/emails/reset-password.html` | Choose a new $TRAT password |
| Change email address | `supabase/emails/change-email.html` | Confirm your new $TRAT email |

New projects on Supabase's free plan can edit templates only after step 2 here. The limit is then 30 emails an hour; raise it under **Rate Limits** when you need to.

Check: make an account with another address of yours. The dark green email arrives and its button signs you in.

## 6. Company list
Admin, **Company list**, **Choose the company file**. The file is kept with the project's files, not in this public repository. Pick the states to load; start with one. Loading a file again updates it.

The list holds 206,491 companies from Overture Maps' open data (release 2026-12-16), which may be stored and used. No Google key is needed. The whole list takes about 80 MB of the 500 MB in Supabase's free plan.

## 7. Sending inboxes, for email to new companies
Start this early. New inboxes need about two weeks before they may send.
1. Make an account at mailforge.ai. The smallest order is 10 mailboxes at $3 a month each, plus $14 a year for each domain. Two domains with five mailboxes each is a good start: $58 the first month, $30 after.
2. Choose domains close to your name but not hellostrat.com, so a spam complaint can't hurt the main one. Mailforge sets up their DNS.
3. In Mailforge open **Mailboxes**, **Export**, **Export to Salesforge**, **Download CSV**.
4. Admin, **Sending inboxes**: choose that file, leave 14 days and add them. Press **Check** on one.
5. Ask Mailforge how they want new mailboxes warmed up. Their site lists warm-up as a separate product. $TRAT also starts each inbox at 5 emails a day and works up to 30.

| Name | Value | When |
|---|---|---|
| `OUTREACH_ALLOWED_EMAILS` | your own sign-in email | now. It lets you send before billing is on |
| `OUTREACH_SENDING` | `1` | when Admin says an inbox is ready |

Maildoso (from $3.50 a mailbox, at least 10) works the same way: **Email accounts**, **Export accounts**. Any provider that gives SMTP and IMAP sign-in details works.

The law (CAN-SPAM) asks for a real name, a real mailing address and a working unsubscribe in every email. $TRAT adds all three and stops for good when someone unsubscribes. A lawyer should still look at it before other people use it: see `docs/legal/lawyer-brief.md`.

## 8. Users pay for their businesses (Stripe)
Vercel's free plan is for personal, non-commercial use, so move the project to **Pro** ($20 a month) before you charge anyone.

Do it in a Stripe **sandbox** first, with test cards, then once more in live mode.
1. Make an account at stripe.com and finish the business details. Stripe tells you if it needs anything more before live payments.
2. **Product catalog**, **Add product**. One product for each row, a recurring monthly price in US dollars. Open the price and copy its id (`price_...`).

| Name | Product | Price |
|---|---|---|
| `STRIPE_PRICE_ROOFING` | Commercial roofing follow-up | $60 |
| `STRIPE_PRICE_MAINTENANCE` | Maintenance contract follow-up | $60 |
| `STRIPE_PRICE_CLEANING` | Cleaning contract follow-up | $65 |
| `STRIPE_PRICE_COLLISION` | Collision estimate follow-up | $79 |
| `STRIPE_PRICE_PAID_LEAD` | Paid-lead reply desk | $105 |
| `STRIPE_PRICE_INBOX` | Extra sending inbox | $4.50 |

3. **Developers**, **API keys**, **Create secret key**, with **Full access**. Step 9 needs it, because the smaller choice can't create accounts for users. Stripe shows a live key only once.
4. **Developers**, **Webhooks**, **Create new destination**. Choose **Events on your account** and the events `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`. Choose **Webhook**, address `https://hellostrat.com/api/account?op=stripe-webhook`. Copy its signing secret.
5. **Settings**, **Billing**, **Customer portal**. Keep cancelling and updating the card on, keep **Switch plan** and **Update quantities** off (people add and remove businesses in $TRAT), and save.

| Name | Value |
|---|---|
| `STRIPE_SECRET_KEY` | the key from 3 (`sk_...`) |
| `STRIPE_WEBHOOK_SECRET` | the signing secret from 4 (`whsec_...`) |

Check: Admin says the prices match the app. In a sandbox, buy a business with card 4242 4242 4242 4242, any later date and any code. If you change a price, change it in Stripe and in `src/lib/pricing.ts` together.

Once billing is on, new users can no longer start a business for free.

## 9. Clients pay through $TRAT, and the 10%
1. Stripe, **Connect**, **Get started**. Register as a **platform**, where your users collect payments directly and pay Stripe's fees. Complete the platform profile and accept Stripe's Connect terms. Add your name, icon and color under the Connect branding settings.
2. **Developers**, **Webhooks**, **Create new destination** again. This time choose **Events on connected accounts** and the events `account.updated`, `account.application.deauthorized`, `checkout.session.completed`, `invoice.paid`, `invoice.payment_failed`, `customer.subscription.updated`, `customer.subscription.deleted`. Address `https://hellostrat.com/api/desk?op=connect-webhook`.

| Name | Value |
|---|---|
| `STRIPE_CONNECT_WEBHOOK_SECRET` | the signing secret of this second webhook |

Check: on **Clients**, **Getting paid** offers to connect Stripe. In a sandbox, connect, open your own sign-up page and pay with the test card. The payment shows under **Getting paid**, and the 10% shows in your Stripe under **Collected fees**.

From then on a new client goes live only after paying through $TRAT.

## 10. Enquiries from shop owners
Shop owners can already ask on `hellostrat.com/#/for-shops`, and requests wait on Admin.

| Name | Value |
|---|---|
| `LEADS_ENGINE` | `1` passes each new request to a user who runs that business in that state, in turn |
| `LEAD_PRICE_USD` | only if you run ads: what one enquiry costs you, for example `80`. Users who switched it on pay exactly this for each one |

Ad links end in `?ad=1`, for example `hellostrat.com/#/for-shops/commercial-roofing?ad=1`. Only those are billed.

## 11. Med spa
Off until a lawyer has answered question 11 in `docs/legal/lawyer-brief.md`. Then add `STRIPE_PRICE_MED_SPA` ($95) and `MED_SPA_REVIEWED` = `1`.

## Turning things off
Remove the setting or change it, then redeploy.
- Everything the AI does: `AGENT_PAUSED` = `1`.
- Email to new companies: remove `OUTREACH_SENDING`.
- Answers to clients' customers: remove `DESK_SENDING`.
- The shop owners' form: `LEADS_PAUSED` = `1`. Booking pages: `BOOKING_PAUSED` = `1`.
- One user: they have **Pause everything** in Settings.

## For developers
Every push to `main` deploys to hellostrat.com. The build runs every test, so a failing test stops the deployment and the last one stays live. The Hobby plan allows 12 server functions; 11 are used, and new endpoints go into `api/desk.ts`.

After a deployment: `/` loads, `/api/health` returns `{ok, aiConfigured, paused, supabaseConfigured, databaseReady}`, `GET /api/agent` returns 405, and `GET /api/desk?op=desk` without signing in returns 401.

Optional settings: `AGENT_MAX_OUTPUT_TOKENS`, `AGENT_USER_DAILY_CAP`, `AGENT_TIMEOUT_MS`, `AGENT_RETRY_MAX_OUTPUT_TOKENS`, `OPENAI_REASONING_EFFORT`, `OPENAI_RETRY_REASONING_EFFORT`, `PUBLIC_URL`. `AGENT_ALLOW_ANONYMOUS` is for tests and must never be set in Vercel. `VITE_LIVE_AI` is no longer read and can be deleted. Usage logs: `docs/usage-logs.md`.

Missed-call recovery (Twilio) is parked. Its code is in `server/lines.ts` and stays off without `RECOVERY_LINES_ENABLED` and the `TWILIO_` settings.
