# $TRAT

$TRAT ("strat") helps people run a missed-call recovery service for local home-service shops (HVAC, plumbing, electrical, roofing). When a shop misses a call, the caller gets a text from the shop, an AI answers from facts the shop approved, and the owner gets an alert with what the caller needs. $TRAT users ("operators") sell and set up the service for shops; $TRAT supplies shops that ask for it. The agent does the work it can, and the operator only acts when a person is needed. No earnings are promised, and the app shows no income projections.

The code is a shared core (sign-in, agent, lead supply, usage limits, dashboard) plus one module per industry. Missed-call recovery is the only live module; the Businesses page lists the next industries as "Coming soon".

Live at hellostrat.com. Vercel deploys every push to `main`.

## Run it
```
npm install
npm run dev      # development server
npm test         # every test script (see "Tests" below)
npm run build    # tests + tsc --noEmit + vite build (this is the Vercel build command)
```
A failing test blocks the Vercel build, and the previous deployment stays live.

## What is on main today (Dec 17, 2026)
- **One live business:** missed-call recovery (`src/data/businesses/missed-call-recovery.json`, playbook in `src/data/playbooks/missed-call-recovery.json`). Newsletter management and eight others are parked in `parked-blueprints/` and are not loaded.
- **Shops** (`src/pages/Shops.tsx`, `src/lib/shops.ts`): the operator's list of shops by stage, notes, each shop's setup (`src/lib/shopSetup.ts`) and a text-back test that sends nothing.
- **Lead supply:** public page `/#/for-shops` and `POST /api/leads` (`server/leads.ts`); operators see requests assigned to them on **Leads** (`GET /api/leads`).
- **Phone lines** (`server/lines.ts`, `server/recovery.ts`): Twilio missed-call and text webhooks, off until the steps in `DEPLOY.md` section 4 are done.
- **Agent endpoint:** `POST /api/agent`. It refuses every call until sign-in is set up. The text-back test uses the same endpoint with `mode: "textback"`.
- **Sign-in and saved state** through Supabase when `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are set at build time.
- **Legal drafts** (not reviewed by a lawyer): `/legal/privacy`, `/legal/terms`, `/legal/ai-use`.

`docs/status.md` lists every feature and whether it is built, tested, live or blocked.

## Where things live
- `src/pages`: Dashboard, Shops, Leads, ForShops, Businesses, BusinessDetail, Run, Settings, Legal.
- `src/lib/activity.ts`: real activity counts for the dashboard chart (`PerfChart`, `RangeBar`).
- `src/lib/work.ts`: per-business work model (thread, drafts, answers) and `splitDrafts`, which turns `<<<DRAFT: Title>>> ... <<<END>>>` blocks into Saved work.
- `src/lib/useAgent.ts`, `src/lib/agent.ts`: the browser side of the agent call. `src/lib/secrets.ts`: refuses text that looks like a password, key or card number before it is sent.
- `src/lib/store.tsx`: app state, saved to localStorage and (when signed in) to Supabase `app_state`.
- `src/lib/pricing.ts`: plan names and placeholder prices (not final).
- `src/lib/run.ts`, `src/lib/helper.ts`: the older step engine and rule-based helper. Still tested; the helper's secret refusal is reused.
- `server/`: agent prompt and checks (`agent.ts`), token verification (`auth.ts`), AI provider call (`provider.ts`), usage limits (`usage.ts`), missed-call recovery (`recovery.ts`, `lines.ts`), shop requests (`leads.ts`).
- `supabase/schema.sql`: tables and row-level security. Run it in the Supabase SQL editor.
- `src/index.css` and `DESIGN.md`: theme and design system (Sean's black and gold glass design).

## Add or bring back a business
A business is one JSON file. The shape is `Business` in `src/types.ts`; copy `missed-call-recovery.json`. To add an industry, add its file and playbook, move its entry out of `src/data/catalog.json`, and reuse Shops, Leads and the lines core. Live businesses also need a playbook in `src/data/playbooks/`. Drafts for the parked businesses are in `parked-blueprints/playbooks/`, with readiness notes in `parked-blueprints/readiness/`. Only one business is live until Sean says otherwise.

Business files describe effort, tools, costs to run and what the user must do. They never forecast income: `scripts/validate.mjs` and `scripts/test-honesty.mjs` fail the build on projection fields or income wording.

## Tests (all run in `npm run build`)
| Script | What it checks |
|---|---|
| `validate.mjs` | every business file, plan counts, required fields, forbidden projection fields |
| `test-honesty.mjs` | no income claims in data, UI, prompts, docs and playbooks |
| `test-run.mjs` | the step engine and helper, including secret refusal |
| `test-agent.mjs` | agent endpoint: method, kill switch, body checks, secret refusal, limits, prompt |
| `test-work.mjs` | work model and `splitDrafts` |
| `test-activity.mjs` | dashboard chart counts only real shop activity; still background; trimmed sidebar |
| `test-recovery.mjs` | shop setup, text-back prompt and alerts, shops list, shop requests, Twilio signature, STOP/HELP, caps, line edits |
| `test-fuzz.mjs` | random and hostile inputs to `parseAgentBody` and `splitDrafts` |
| `test-legal.mjs` | legal pages, links and data export |
| `test-secrets.mjs` | no key-like strings in the source tree, no server-only names in `src/` |
| `validate-playbooks.mjs` | the live playbook and the parked drafts |

## Deploying
See `DEPLOY.md`. Security model and what is and is not enforced: `SECURITY.md`. History: `CHANGELOG.md`.
