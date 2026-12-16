# $TRAT

$TRAT ("strat") starts and runs small online businesses for its users with an AI agent. A user picks a business, presses **Start business**, and the agent does the work it can (plans, drafts, scripts, emails), saving finished pieces as drafts. The user only acts when the agent needs something only a person can do: create an account, enter billing, verify identity, or approve anything public or customer-facing. No earnings are promised, and the app shows no income projections.

Live at hellostrat.com. Vercel deploys every push to `main`.

## Run it
```
npm install
npm run dev      # development server
npm test         # every test script (see "Tests" below)
npm run build    # tests + tsc --noEmit + vite build (this is the Vercel build command)
```
A failing test blocks the Vercel build, and the previous deployment stays live.

## What is on main today (Dec 16, 2026)
- **One live business:** Newsletter management (`src/data/businesses/newsletter-management.json`) with its internal playbook (`src/data/playbooks/newsletter-management.json`). The other eight are parked in `parked-blueprints/` and are not loaded. Older blueprints are in `archive-old-blueprints/` and are not loaded.
- **Business page:** description, "Who do you want to serve?", and Start. After Start the button turns gray ("Started"), a "<Business> Chat" box appears, the agent speaks first and saves work to **Saved work** (edit, copy, approve, delete). Approve only marks a draft as reviewed; nothing is sent.
- **Bottom chat bar** on every page, talking to the business in view or the most recently started one.
- **Agent endpoint:** `POST /api/agent` (`api/agent.ts` -> `server/agent.ts` -> `server/provider.ts`). `GET /api/agent` returns 405. `/api/chat` is retired and returns 410.
- **Sign-in and saved state** through Supabase REST when `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are set at build time. Without them the app works on this device only and the agent accepts anonymous calls (see `SECURITY.md`).
- **Honest numbers:** Dashboard, Finance, Results and charts show real data or an empty state. Sample numbers appear only with Settings > Demo data on (off by default), and are labeled.
- **Legal drafts** (not reviewed by a lawyer): `/legal/privacy`, `/legal/terms`, `/legal/ai-use`, from the sign-in screen and Settings. Sources in `docs/legal/`, plus `docs/legal/lawyer-brief.md`.
- **Export my data** in Settings (JSON download of this device's state).
- **Security headers** in `vercel.json`, and a Content-Security-Policy meta tag built by `vite.config.ts`.

## Waiting in pull requests (not on main, not live)
- **PR #1** (WS1, WS2): reliable live AI call (one bounded retry on an empty reasoning reply), usage log lines with no message content (`docs/usage-logs.md`), `GET /api/health`, distinct error codes, and a hard per-user daily allowance stored in Supabase (`docs/cost-model.md`).
- **PR #2** (WS3, WS5, WS6, WS7 part 2, WS9; includes PR #1): up to 3 businesses per user with duplicates, platform connections (MailerLite first) with approval cards and an audit log, prospect search behind a Google Places key, "Delete my account and data", offline and paused states, accessibility and contrast checks, Playwright end-to-end specs.

`docs/status.md` lists every feature and whether it is built, tested, live or blocked.

## Where things live
- `src/pages`: Dashboard, Businesses, BusinessDetail, Automation, Results, Content, Finance, Settings, Legal, ComingSoon (Agents and Analytics).
- `src/lib/work.ts`: per-business work model (thread, drafts, answers) and `splitDrafts`, which turns `<<<DRAFT: Title>>> ... <<<END>>>` blocks into Saved work.
- `src/lib/useAgent.ts`, `src/lib/agent.ts`: the browser side of the agent call. `src/lib/secrets.ts`: refuses text that looks like a password, key or card number before it is sent.
- `src/lib/store.tsx`: app state, saved to localStorage and (when signed in) to Supabase `app_state`.
- `src/lib/pricing.ts`: plan names and placeholder prices (not final).
- `src/lib/series.ts`: demo-only chart data, used only when Demo data is on.
- `src/lib/run.ts`, `src/lib/helper.ts`: the older step engine and rule-based helper. Still tested; the helper's secret refusal is reused.
- `server/`: agent prompt and checks (`agent.ts`), token verification (`auth.ts`), AI provider call (`provider.ts`).
- `supabase/schema.sql`: tables and row-level security. Run it in the Supabase SQL editor.
- `src/index.css` and `DESIGN.md`: theme and design system (Sean's black and gold glass design).

## Add or bring back a business
A business is one JSON file. The shape is `Business` in `src/types.ts`; copy `newsletter-management.json`. Live businesses also need a playbook in `src/data/playbooks/`. Drafts for the parked businesses are in `parked-blueprints/playbooks/`, with readiness notes in `parked-blueprints/readiness/`. Only one business is live until Sean says otherwise.

Business files describe effort, tools, costs to run and what the user must do. They never forecast income: `scripts/validate.mjs` and `scripts/test-honesty.mjs` fail the build on projection fields or income wording.

## Tests (all run in `npm run build`)
| Script | What it checks |
|---|---|
| `validate.mjs` | every business file, plan counts, required fields, forbidden projection fields |
| `test-honesty.mjs` | no income claims in data, UI, prompts, docs and playbooks |
| `test-run.mjs` | the step engine and helper, including secret refusal |
| `test-agent.mjs` | agent endpoint: method, kill switch, body checks, secret refusal, limits, prompt |
| `test-work.mjs` | work model and `splitDrafts` |
| `test-fuzz.mjs` | random and hostile inputs to `parseAgentBody` and `splitDrafts` |
| `test-legal.mjs` | legal pages, links and data export |
| `test-secrets.mjs` | no key-like strings in the source tree, no server-only names in `src/` |
| `validate-playbooks.mjs` | the live playbook and the parked drafts |

## Deploying
See `DEPLOY.md`. Security model and what is and is not enforced: `SECURITY.md`. History: `CHANGELOG.md`.
