# $TRAT

$TRAT ("strat") lets people own a service business that an AI runs. A user picks a business (for example, answering a commercial roofer's bid requests), sets an area and a price, and approves the emails. The AI looks for companies, writes to them, answers their replies, and does the daily email work for the ones that become clients. Looking around is free; each business a user runs has a monthly price, and $TRAT keeps 10% of what clients pay. No earnings are promised, and the app shows no income projections.

Six businesses are open, all on one shared engine: commercial roofing, cleaning contracts, maintenance contracts, collision estimates, the paid-lead desk, and med spa replies (held until a lawyer has reviewed it).

Live at hellostrat.com. Vercel deploys every push to `main`.

- **Setting it up, key by key:** `DEPLOY.md`
- **What works today:** `docs/status.md`, or the Admin page in the app
- **Look and wording:** `DESIGN.md`

## Run it
```
npm install
npm run dev      # development server
npm test         # every test script (see "Tests" below)
npm run build    # tests + tsc --noEmit + vite build (this is the Vercel build command)
```
A failing test blocks the Vercel build, and the previous deployment stays live.

## Where things live
- `src/pages`: Dashboard (home), Businesses, BusinessDetail, Run (one business: setup, switches, agent), Shops (Prospects), Clients, Leads, Settings, Admin, and the public ones: ForShops, Book, Start, Legal, NotFound. The front page is `src/components/AuthScreen.tsx`.
- `src/lib/deskctx.tsx`, `deskApi.ts`: what the pages read from the server. `todo.ts`: what needs the person. `activity.ts`: the chart's numbers.
- `src/lib/pricing.ts`: prices, caps and unit costs. `campaign.ts`: email wording and rules. `desk.ts`: what differs per business.
- `src/lib/attach.ts`, `pdf.ts`, `attachBrowser.ts`: files for the message bar. `background.ts`, `photos.ts`, `backgroundctx.tsx`: the background and own photos. `src/components/CardRow.tsx`: the moving cards.
- `api/`: 11 thin Vercel functions. `api/desk.ts` holds most of the work.
- `server/`: `cold.ts` and `mailbox.ts` (sending inboxes), `outbox.ts` (queue, replies), `copies.ts` (a user's businesses), `pool.ts` (company list), `desk.ts` (clients' customers), `billing.ts` and `connect.ts` (Stripe), `supply.ts` and `leads.ts` (enquiries), `admin.ts` (key checks).
- `supabase/schema.sql`: tables and access rules, safe to run again. `cron.sql`: the 10-minute schedule. `emails/`: sign-in emails.
- `parked-blueprints/`, `archive-old-blueprints/`: earlier businesses, not loaded.

## Add a business
One JSON file in `src/data/businesses/` (the shape is `Business` in `src/types.ts`; copy `commercial-roofing.json`), a playbook in `src/data/playbooks/`, a profile in `src/lib/desk.ts`, its email wording in `src/lib/campaign.ts`, and a price in `src/lib/pricing.ts`.

Business files describe effort, tools, costs to run and what the user must do. They never forecast income: `scripts/validate.mjs` and `scripts/test-honesty.mjs` fail the build on projection fields or income wording.

## Tests (all run in `npm run build`)
| Script | What it checks |
|---|---|
| `validate.mjs` | every business file, plan counts, required fields, forbidden projection fields |
| `test-honesty.mjs` | no income claims in data, UI, prompts, docs and playbooks |
| `test-run.mjs` | the step engine and helper, including secret refusal |
| `test-agent.mjs` | agent endpoint: method, kill switch, body checks, secret refusal, limits, prompt |
| `test-work.mjs` | work model and `splitDrafts` |
| `test-activity.mjs` | the home chart counts only what really happened |
| `test-recovery.mjs` | shop setup, text-back prompt and alerts, shops list, shop requests, Twilio signature, STOP/HELP, caps, line edits |
| `test-fuzz.mjs` | random and hostile inputs to `parseAgentBody` and `splitDrafts` |
| `test-legal.mjs` | legal pages, links and data export |
| `test-secrets.mjs` | no key-like strings in the source tree, no server-only names in `src/` |
| `test-cold.mjs` | sending inboxes, email to new companies, replies, company list, Stripe Connect, enquiries, admin, database rules |
| `test-desk.mjs` | clients, their customers' requests, AI rules, prices against worst-case cost |
| `test-pipeline.mjs` | booking, billing, email sequence end to end |
| `test-attach.mjs` | text, PDF and Word files and pictures for the message bar, and their limits |
| `test-background.mjs` | what may be saved as a background, how dark a photo gets, who may see it |
| `test-todo.mjs` | what "Needs you" shows |
| `test-auth.mjs`, `test-account.mjs`, `test-usage.mjs` | sign-in, account deletion, daily limits |
| `test-contrast.mjs`, `test-a11y.mjs` | readable colors in both themes, labels, focus, plain error messages |
| `validate-playbooks.mjs` | the live playbook and the parked drafts |

`npm run test:e2e` clicks through the main pages in a real browser, signed out and signed in. The signed-in part runs a practice copy of the site (`e2e/server.mjs`) with sample people and stand-ins for Supabase and the AI, so it needs no keys. To use it by hand: `VITE_SUPABASE_URL=http://localhost:4320 VITE_SUPABASE_ANON_KEY=practice npx vite build --outDir .practice && node e2e/server.mjs`, then sign in at http://localhost:4320 as sam@example.com with any password. It is not part of the build, because Vercel has no browser.

## Deploying
See `DEPLOY.md`. Security model and what is and is not enforced: `SECURITY.md`. History: `CHANGELOG.md`.
