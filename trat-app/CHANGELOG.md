# Changelog

Newest first. "Open PR" means built and tested on a branch but not merged or live.

## Dec 27, 2026 (Background behind the logo)
- On phones and tablets the background now runs to the top of the page, behind the logo, bell, calendar and menu. The dark bar a photo used to get there is gone; the logo has a soft dark edge of its own instead, so it stays clear on a light photo.
- Browsers that let a page colour their own bar get the colour of the background's upper edge instead of black.

## Dec 27, 2026 (See details)
- Every box on the Businesses page has a purple "See details" button under the price, so it is plain that it can be pressed. The whole box still opens the details.

## Dec 27, 2026 (The message bar says what unlocks it)
- Before the first business, pressing the message bar, its file button, microphone or Send opens "Start a business to unlock the agent" with a button to Businesses. Before, all four did nothing and said nothing.
- Small windows (this one, the bell, the calendar, the account menu) now take the keyboard's focus when they open, so Tab goes straight to what is in them.

## Dec 26, 2026 (Moving cards, backgrounds, files)
- **Business cards glide** along under the chart when there are more than fit, like the companies in Apple's Stocks. They stop under the pointer, a finger or the keyboard, and can be switched off in Settings.
- **Background picker** in Settings: the mountain lines stay the default, with three other looks and up to four photos of the user's own, darkened so words stay readable and visible only to them.
- **Message bar reads PDFs, Word files (.docx) and pictures** as well as text files. The browser reads them, so only the words or a smaller picture are sent, at no more cost than a text file. Anything it can't read is said plainly.
- **Database file fixed for Supabase's new rule** that a new table is closed to everyone, the site's own server included. Until the file is run again, saving goes through the server (`/api/account?op=state`). Leads are read with the server's key for the same reason.
- The browser tests now cover the signed-in pages too, on a practice copy of the site.

## Dec 25, 2026 (Black, white and purple)
- **New look on every page**, built from Sean's picture of the dashboard and measured against it: black ground with faint map lines, glass panels, one purple. New "$" logo, browser icon and app icons. Replaces the green, paper and marigold look. One dark look, no light one.
- **Dashboard:** what clients paid the user, with the change against the period before, line, candles or bars, 1D to All or any two days from the calendar, and a card for each business. Pressing a card shows that business alone.
- **Menu:** Dashboard, Businesses, Prospects, Clients, Leads, Analytics, Settings. Only pages that exist.
- **Analytics** is a page of its own with the six counts that were on the home page.
- **Bell** shows what needs the user and the agent's notes. **Date** opens a calendar with booked calls and what happened each day.
- **Message bar** on every page, with a text file (TXT, CSV, Markdown and the like, first 6,000 characters) and speech turned into text by the browser (Chrome, Edge and Safari).
- Your businesses and the to-do list moved from the home page to Businesses.
- Sign-in emails, the unsubscribe page and password reset match.

## Dec 24, 2026 (The rest of the platform, and a new look)
- **New look on every page:** dark pine and warm paper, with marigold only where something is to be pressed or waits for you. Same logo. Light and dark, phone and desktop, public pages, password reset and sign-in emails included. See DESIGN.md.
- **Home** shows six live numbers with a chart (line, candles or bars, 1D to All) from what really happened, then what needs you.
- **Set-up in five steps** for each business, with a clear choice: a 15-minute call from you (recommended) or fully by AI.
- **Email to new companies** goes out from inboxes of its own, not through Resend, whose rules forbid it. One inbox is in the fee and more can be added at cost. New inboxes wait two weeks, then work up from 5 to 30 emails a day.
- **Company list** of 206,491 US companies from open data, so nothing depends on Google Maps. The AI picks new companies every weekday, and no company is written to by two users of the same business within 180 days, or by anyone within 30.
- **Clients pay through $TRAT** into the user's own Stripe account, and the 10% is taken from each payment. A client goes live by itself once paid.
- **Enquiries from shop owners** are passed to users in turn. Paid ones are billed at cost. Off, and no ads run.
- **Admin page** for the site owner: tests every key, loads inboxes and companies, hands out enquiries.
- Works with Supabase's newer secret keys and Stripe's newer Accounts API.
- "Operators" are now called users everywhere.
- Needs `supabase/schema.sql` run again. Until then the site works and says what waits.

## Dec 23, 2026 (Six AI desks, price per business, automation)
- The six businesses that passed the fully-AI screen are open: fast replies for med spas, commercial roofing follow-up, cleaning contract follow-up, maintenance contract follow-up, collision estimate follow-up and the paid-lead reply desk. The home-service recovery suite and missed-call recovery moved to Coming soon, with four other ideas.
- Each open business runs on one AI desk: a client forwards leads to its own address (or a webhook), the AI answers within minutes from the client's own details, alerts the owner, and follows up on a schedule until the person books, says no or unsubscribes.
- Prospects page (was Shops): per business, Google Maps search for that kind of company, AI-written cold email, and "Approve and let $TRAT send them": the first email goes at once, follow-ups on day 3 and 7, and any reply or unsubscribe stops it. Replies are sorted by the AI with an answer for the operator to approve.
- Clients page: sign-up link for new clients, client details, putting a client live, lead addresses, a test lead, and every lead with what the AI sent.
- Pricing: browsing is free; each business copy is billed monthly at its own price (roofing $60, maintenance $60, cleaning $65, collision $79, med spa $95, paid-lead desk $105), set at a 60% margin floor on each copy's worst-case cost, with hard caps per copy. The paid-lead desk stops AI replies past 50 leads a client a month. A 10% cut of client payments is planned and needs Stripe Connect. Up to 25 copies, including several of the same business. Options in docs/pricing-per-business.md.
- One operator per company per business: emailing a company claims it for 60 days.
- Everything that sends or charges stays off until the keys in DEPLOY.md section 5e are added.

## Dec 22, 2026 (Platform of AI-run businesses)
- The product now reads as "launch and own an AI-run service business". The sign-in screen is a front page: what $TRAT is, how it works (you set it up, the AI runs it, you own it), which business is open and which are coming, then the sign-in form.
- The one open business is renamed Home-service recovery suite. Missed-call recovery is its running part; estimate recovery, maintenance plans and review requests are listed as planned and are not built.
- Coming soon now lists the six other businesses that passed the fully-AI screen: fast replies for med spas, commercial roofing follow-up, cleaning contract follow-up, maintenance contract follow-up, collision estimate follow-up and the paid-lead reply desk. Each opens only after a real customer has paid for it.
- Business pages say who does what: you create accounts, handle billing and approve what goes out in your name; the AI does the rest of the daily work.
- No income claims were added. Nothing that sends or charges was switched on.

## Dec 22, 2026 (Reset email errors)
- Forgot password now says when no email went out (the sign-in service's hourly email limit, a one-minute wait between requests, or an address it won't send to) instead of always saying a link is on its way.
- DEPLOY.md step 2 explains Supabase's built-in sender (2 emails an hour) and how to connect your own.

## Dec 21, 2026 (Password reset)
- Opening a password reset link now shows "Choose a new password" and saves it. Before, the link only signed you in and never asked for a new password.
- The reset email still needs Supabase's Site URL and Redirect URLs set to hellostrat.com, or its link goes to localhost (DEPLOY.md step 2).

## Dec 18, 2026 (Billing)
- Settings > Plan can take payment through Stripe once the site owner adds the keys (DEPLOY.md 5d). People choose a plan, pay on Stripe's own page, and use Manage billing to change plan, update a card or cancel. Until then the prototype plan switch stays.
- A plan changes only when Stripe's signed notice arrives. Out-of-order or replayed notices and unknown prices change nothing.
- Deleting an account cancels its paid plan first; if Stripe can't be reached, nothing is deleted.
- Prices shown are still placeholders, and the page says so.
- Fixed: email details from the Shops page now load on every device you sign in on.

## Dec 18, 2026 (Booking page)
- "Your booking page" on the Shops page: pick days, hours and a time zone, and shop owners book a 15-minute call at hellostrat.com/#/book/your-name with no account. Times show in your zone, with at least 12 hours' notice, two weeks ahead.
- Saving the page puts its link into your email details, so cold emails carry it.
- Booked calls are listed with the owner's name, shop, email and phone, and can be cancelled. Nothing is emailed automatically yet.

## Dec 18, 2026 (Cold email)
- Each shop on the Shops page has a Cold email section. The AI writes a first email and two short follow-ups (day 3 and day 7) asking for a 15-minute call. It is told not to make up facts, results or prices, and any link except your booking link is removed.
- "Your email details" at the top of Shops: your name, business, mailing address, reply-to and booking link. Every email ends with these and an unsubscribe line, added by code.
- Sending from $TRAT is off until the site owner connects Resend and turns it on (DEPLOY.md 5b). Until then you copy each email, send it yourself and press "I sent it". When on, each email goes only on your click, in order and on time, with an unsubscribe link and one-click unsubscribe headers. Unsubscribed addresses are never emailed again.
- They replied, Call booked and Not interested stop the follow-ups.

## Dec 18, 2026 (Find shops)
- "Find shops for me" on the Shops page searches Google Maps for a trade and town and puts the best fits first. Fit (0 to 100) is a rough guess from the listing: size by review count, urgent trade, closed evenings or weekends, phone and website. Each shop shows why it scored what it did. Closed businesses are dropped.
- Add to my shops puts a result straight into To contact with a note of where it came from.
- Off until a Google Places key is added; until then it says so.

## Dec 18, 2026 (Shops opens straight away)
- Shops and Leads no longer ask you to start missed-call recovery first. The shop list is set up on the first visit; the old "Which copy" picker is gone.
- The text-back test says plainly when sign-in is missing or which setup fields still need filling in, and its Send button stays off until sign-in works.

## Dec 18, 2026 (sign-up fix)
- The sign-in screen opened on Sign in, with Create account as a small link at the bottom, so a new email got "That email and password do not match." It now shows Create account and Sign in side by side, and opens on Create account on a device that has never signed in.
- Each Supabase answer gets its own plain message: no account yet, email not confirmed, account already exists, weak password, refused address, too many tries.
- After Create account, the screen moves to Sign in and says to open the confirmation email. The email's link now brings people back to hellostrat.com and signs them in.
- Show-password button, to catch typos.
- DEPLOY.md section 2: set the Site URL and Redirect URLs in Supabase, and add a mail sender before other people sign up.

## Dec 17, 2026 (design pass, Sean)
- Dashboard chart is back in its old format (big number, change, Line / Candles / Bar) with a stock-app style range bar under it (1D, 1W, 1M, 3M, YTD, ALL). It counts real activity from the shop list (shops added, contacted, demos set, live) and shows an empty state when there is nothing yet. No money or made-up numbers.
- Background is a still image, a little stronger; the layer that rose and glowed under the cursor is gone.
- Sidebar: Dashboard, Shops, Leads, Businesses, and Settings from the name card. Automation, Results, Content and Finance pages removed (the pause switch is in Settings).

## Dec 17, 2026 (missed-call recovery rebuild)
- **One business:** the product is now missed-call recovery for HVAC, plumbing, electrical and roofing shops. Newsletter management is parked in `parked-blueprints/`. The Businesses page shows other industries as "Coming soon".
- **Brand:** gold sampled from Sean's logo (#f3d295 to #e5bc75), logo in the header, favicon and app icons.
- **Shops:** a pipeline per running copy (To contact, Contacted, Demo set, Setting up, Live, Not now), notes, each shop's setup, and a text-back test that plays a missed caller and sends nothing.
- **Lead supply:** public "For shops" page and form (`POST /api/leads`, consent, bot field, per-IP limit) and a Leads page (`/api/leads`) for requests assigned to an operator.
- **Phone lines (off until set up):** `/api/twilio?event=voice` and `?event=sms` (one function, to stay under the Hobby plan's 12) with Twilio signature checks, STOP/START/HELP, daily caps that fail closed and owner alerts; `/api/lines` lets an operator edit their own line's setup.
- **Database:** `shop_requests`, `recovery_lines`, `recovery_optouts`, `recovery_messages`, all with row-level security.
- **Safety:** the agent now refuses AI calls until sign-in is set up (`sign_in_not_set_up`), so the live site no longer allows anonymous paid calls.
- **Removed from the app:** the sample revenue chart and Demo data switch, the Agents and Analytics placeholders, the Connections panel (MailerLite stays in the code, parked with Newsletter).
- **Merged:** PR #1 (reliable AI call, usage logs, daily allowance) and PR #2 (3 copies, connections, prospects, account deletion, accessibility).
- Tests: `scripts/test-recovery.mjs` (78 checks). Playwright specs updated, not run.

## Dec 16, 2026 (overnight build from the master brief)
### On main (live on hellostrat.com)
- **WS4, no projections:** removed income, profit, per-client, timeline and break-even fields from every business file (live, parked and archived data), the types and the UI. `scripts/validate.mjs` fails on those fields; `scripts/test-honesty.mjs` fails on income wording across data, UI, prompts, docs and playbooks. Dashboard, Finance and Results show an honest empty state for a new user; sample numbers only with Settings > Demo data (off by default) and labeled. "No guarantees" and "AI can be wrong" notices where businesses and the chat are shown.
- **WS8, security:** response headers in `vercel.json` (HSTS, nosniff, no-referrer, frame denial, Permissions-Policy); `scripts/test-secrets.mjs` (source tree, plus `--history` for every commit, clean); `scripts/test-fuzz.mjs` for `parseAgentBody` and `splitDrafts`, which found and fixed two `splitDrafts` bugs.
- **WS7 part 1, legal drafts:** `docs/legal/` privacy, terms, AI use and a lawyer brief; in-app pages at `/legal/privacy`, `/legal/terms`, `/legal/ai-use`, linked from sign-in and Settings; Settings > Export my data. All marked "Draft, not yet reviewed by a lawyer". `scripts/test-legal.mjs`.
- **WS10, next businesses (docs only):** draft playbooks for the eight parked businesses in `parked-blueprints/playbooks/`, readiness notes with sources in `parked-blueprints/readiness/`. Not loaded by the app. `validate-playbooks.mjs` checks them.
- **WS11, housekeeping:** rewrote `README.md` and `DEPLOY.md`, brought `SECURITY.md` up to date, added this file, `docs/status.md` and `docs/build-report-2026-12-16.md`. Removed `src/lib/live.ts`, which nothing imported (it read the retired `VITE_LIVE_AI` switch).

### Open PR #1 (WS1, WS2)
- One bounded retry when a reasoning model returns an empty reply cut off by the output cap; optional reasoning effort setting; distinct error codes (`not_configured`, `upstream_refused`, `upstream_busy`, `timeout`, `empty_reply`, `upstream_error`) with plain messages; 6 history turns; output cap 1,000 by default.
- One usage log line per call, no message content. `GET /api/health` (booleans only).
- Hard daily allowance in Supabase (`profiles`, `usage_daily`, `increment_usage`), per plan from `src/lib/pricing.ts`, fail-closed; `docs/cost-model.md`, `docs/usage-logs.md`. Tests: `test-provider.mjs`, `test-usage.mjs`.

### Open PR #2 (WS3, WS5, WS6, WS7 part 2, WS9; includes PR #1)
- Up to 3 businesses per user, the same one more than once, with a migration from the old saved shape; separate chats and drafts per copy; remove with confirm; database trigger for the cap.
- Connections layer: encrypted MailerLite key from a Settings form, propose-only agent actions, approval cards, server-side execution with an audit log, pause cancels pending actions.
- Prospect search behind `GOOGLE_PLACES_API_KEY` (off without it; mock in tests).
- Delete my account and data (server route with the service-role key; off without it).
- Offline and paused states, contrast fixes in the light theme, accessibility checks, Playwright specs (not yet run in a browser).

## Dec 15, 2026
- Black and gold glass design (Sean).

## Dec 9, 2026
- Business page with Start, per-business chat, always-visible chat bar, Saved work, secret refusal, daily caps, `AGENT_PAUSED`, Supabase sign-in code, `/api/agent`; `/api/chat` retired.

## Dec 8, 2026
- Repository created; first upload of the app.
