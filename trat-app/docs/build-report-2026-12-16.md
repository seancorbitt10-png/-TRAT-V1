# $TRAT overnight build report, Dec 16, 2026

Built from Sean's master brief (Dec 15). No money spent, no accounts created, no environment variables, DNS, billing or account settings changed, no real third-party API calls, no secrets handled.

## Summary
- **Live on hellostrat.com (main):** WS4 (no projections, honest empty states), WS8 (security headers, secret scan, fuzz tests), WS7 part 1 (legal drafts, export), WS10 (parked playbook drafts and readiness notes, not loaded), WS11 (docs). `npm run build` is green on main.
- **Open, unmerged pull requests** (the brief puts auth, the agent endpoint and state migration behind a PR):
  - PR #1 https://github.com/seancorbitt10-png/-TRAT-V1/pull/1: WS1 and WS2.
  - PR #2 https://github.com/seancorbitt10-png/-TRAT-V1/pull/2: WS3, WS5, WS6, WS7 part 2, WS9. It contains PR #1, so merging PR #2 alone is enough (then close PR #1). Its Vercel build passed.

## What changed, by workstream
| WS | Where | What | Tests added |
|---|---|---|---|
| 1 Reliable AI call | PR #1 | Reads `finish_reason`; one retry (never more) when a reasoning model returns an empty reply cut off by the cap, with a higher cap bounded at 4,000 and an optional lower reasoning effort; usage log line per call with token counts, model, latency, result and a user hash, never message text; error codes `not_configured`, `upstream_refused`, `upstream_busy`, `timeout`, `empty_reply`, `upstream_error` with plain messages; 6 history turns; output cap 1,000; static prompt first; `GET /api/health` (booleans only); `docs/usage-logs.md` | test-provider.mjs (50) |
| 2 Hard cost controls | PR #1 | `profiles`, `usage_daily`, `increment_usage` (atomic, SECURITY DEFINER, users cannot read or write usage); `server/usage.ts` with Supabase and in-memory backends; check before the call, tokens after; fail-closed if the check errors; `PLAN_DAILY_CALLS` (Free 10, Go 12, Plus 30, Pro 60) in `src/lib/pricing.ts`; `docs/cost-model.md` | test-usage.mjs (27, incl. 20 parallel calls at the boundary) |
| 3 Three businesses | PR #2 | Instance ids, `MAX_BUSINESSES = 3`, migration of old local and Supabase state, "n of 3 in use", Start at the cap is gray with how to free a slot, duplicates with separate chats and drafts, remove with confirm, agent context names the instance, sync clamps to 3, database trigger enforces 3 | test-instances.mjs (29) |
| 4 Honest numbers | main | Projection fields removed from all business data and types; validator and honesty guard fail the build if they return; empty states for new users; Demo data off by default and labeled; "No guarantees" and "AI can be wrong" notices | test-honesty.mjs (24 checks over 90 files) |
| 5 Connections | PR #2 | `connections`, `pending_actions`, `audit_log` (append-only) with row-level security; AES-256-GCM with `CONNECTIONS_KEY`; `/api/connections` (key checked with a read-only call, never returned), `/api/actions` approve/reject, `/api/pause`; MailerLite adapter (list/create group, import approved list, campaign draft, schedule/send, stats) plus a mock; propose-only `<<<ACTION>>>` blocks with an allow-list; approval cards; pause cancels pending actions; feature off and "Not available yet" without the key | test-connections.mjs (73), test-injection.mjs (28) |
| 6 Prospects | PR #2 | `ProspectSource` interface, mock, Google Places adapter that makes no call without `GOOGLE_PLACES_API_KEY`; results passed to the agent as data with CAN-SPAM, TCPA and do-not-call reminders; action stays locked without the key | test-prospects.mjs (23) |
| 7 Legal | main + PR #2 | Main: privacy, terms, AI-use drafts and lawyer brief in `docs/legal/`, pages at `/legal/*`, links from sign-in and Settings, Export my data. PR #2: Delete my account and data (server route using the service-role key, typed confirmation, off without the key; every user table cascades) | test-legal.mjs (22), test-account.mjs (38) |
| 8 Security | main | Headers in `vercel.json`; secret scan of the tree and of every commit (clean); fuzz tests that found and fixed two `splitDrafts` bugs; `npm audit --omit=dev`: 0 vulnerabilities | test-secrets.mjs (425), test-fuzz.mjs (5,006) |
| 9 UX quality | PR #2 | Offline banner and disabled chat when offline or paused; Escape closes the mobile menu; light-theme colors adjusted to pass contrast; reduced motion on card hover; Playwright config and specs for 1280, 768 and 390 px | test-contrast.mjs (18), test-a11y.mjs (50); e2e specs written, not run |
| 10 Next businesses | main | Draft playbooks for all eight parked businesses and readiness notes (connection, human steps, rules, ban risks, sources marked read or not read). Not loaded | validate-playbooks.mjs now checks the drafts |
| 11 Housekeeping | main | README, DEPLOY, SECURITY rewritten to match reality; CHANGELOG, `docs/status.md`, this report; removed unused `src/lib/live.ts` | |

## Decisions I made, and why
1. **Two PRs, with PR #2 built on PR #1.** WS3 and WS5 change the same agent endpoint and state, so stacking avoided conflicts. Merge PR #2 and close PR #1.
2. **Every MailerLite action needs approval in V1**, even reads that change nothing, because the brief says no "always allow" and it is the safest default.
3. **The 3-business cap is enforced by a database trigger** rather than a read inside the agent endpoint, so it holds even if the browser is changed.
4. **A prospect search counts as one AI call** of the daily allowance. Google may charge more per search than one AI call costs; see risks.
5. **The header CSP holds only `frame-ancestors`.** The full CSP stays in the meta tag because it adds the Supabase origin at build time; a second full CSP header would block Supabase.
6. **HSTS without `includeSubDomains` or `preload`**, so it cannot affect other subdomains of hellostrat.com. Adding them is an easy later change.
7. **Light theme colors changed** (`--pos`, `--neg`, `--gold`, `--accent-fg`) only where they failed contrast. The dark theme, Sean's main design, is unchanged. This is in PR #2 so Sean can review it.
8. **Playwright added as a dev dependency only** (exact version), not imported by the app and not part of the Vercel build.
9. **Projections removed from parked and archived data too**, so nothing can come back by moving a file. Archived prose still has old wording and is never loaded.

## What I could not do, and why
- **No real AI call, Supabase, MailerLite or Google call.** These need Sean's accounts and keys; the brief forbids calling them. Everything runs against mocks.
- **End-to-end tests not run.** This machine has no browser and the Playwright browser download was blocked. The specs are in PR #2.
- **No screenshots at 390 px.** I took the live dashboard at 1280, 768 and 500 px (the narrowest my browser allows). I could not open the PR #2 preview, because Vercel protects previews with a login.
- **`GET /api/health` is not on the live site yet.** It arrives with PR #1 or #2, so the health check in the definition of done applies after the merge.
- **GitHub's own secret-scanning alerts** were not checked (that is an account page); the local scan of every commit was clean.
- **SQL not run in a real database.** The schema, triggers, row-level security and cascades are tested as text and with mocks only.

## Risks to know about
1. Anyone with the URL can use the AI today, because sign-in is off on the live site. The real cap is the OpenAI spend limit.
2. At the assumed prices Go ($19) and Plus ($49) are slightly below the 60% floor (needed $19.80 and $49.50), and the retry can triple the cost of a call. Every cost figure is an assumption until the usage logs have data.
3. Whether `gpt-6.2-sol` accepts `reasoning_effort` is unknown; it stays off unless the setting is added.
4. MailerLite authentication (a Bearer key) is assumed from its public docs; check it with a free test account.
5. Google's terms limit storing Places data; prospects should not be kept long.
6. The Google Ads parked blueprint describes a developer-token step that Google says is being retired (readiness note has the source). Rewrite it before that business is used.
7. The repository is public, so the prompt and code are readable.
8. The legal drafts are not reviewed; they say "last few chat turns" where the code now sends 6 turns.
9. The live page shows some browser console messages I could not read.

## Open decisions for Sean (flagged, not decided)
1. Same business more than once vs. `slotRule: "One user per niche"`: not enforced anywhere.
2. Three businesses on Go share 12 calls a day, which may feel tight.
3. Placeholder prices and revenue shares.
4. Revenue share and the no-income-claims rule need the lawyer.
5. Calls stay the user's job (TCPA, do-not-call, recording consent).
6. Name and trademark.
7. Users aged 13 to 17 and the AI provider's own age rules.

## What Sean can do next, in order
1. Send one real message on hellostrat.com (Businesses > Newsletter management > Start business) and note what appears.
2. Set a low monthly spend limit in the OpenAI dashboard.
3. Review PR #2 (it includes PR #1). If it looks right, merge it and close PR #1.
4. Create the free Supabase project, run the whole `supabase/schema.sql`, keep email confirmation on, then add in Vercel: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and as sensitive `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`. Redeploy.
5. Generate `CONNECTIONS_KEY` (`openssl rand -base64 32` or a password manager) and add it in Vercel as sensitive.
6. Optional: delete `VITE_LIVE_AI` from Vercel (nothing reads it).
7. After a week of real use, read the `agent_call` log lines and set final prices (`docs/cost-model.md`).
8. On a computer with a browser: `npm install && npx playwright install chromium && npm run test:e2e`.
9. Before anyone else uses or pays: LLC and EIN, business bank, Stripe; Vercel Pro; one lawyer consult with `docs/legal/lawyer-brief.md`; trademark check; decide whether the repo should be private; check Porkbun auto-renew.
10. Later: a MailerLite test account and key (entered in Settings > Connections), a Google Places key with a quota if prospect search is wanted, and header-box design assets.
