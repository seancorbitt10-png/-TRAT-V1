# $TRAT feature status

Living file. Last updated Dec 16, 2026. States: **live** (on hellostrat.com), **built** (code on main, not switched on), **PR** (built and tested in an open pull request, not merged), **blocked** (waiting on the named thing), **not built**.

| Feature | State | Tested by | What blocks it |
|---|---|---|---|
| Newsletter management business page, Start, gray "Started" | live | test-work, test-agent | |
| "<Business> Chat", agent speaks first, Saved work | live | test-work, test-fuzz | a confirmed real AI reply (Sean sends one message) |
| Bottom chat bar on every page | live | test-a11y (PR #2) | |
| Agent endpoint `POST /api/agent`, 405 on GET | live | test-agent (36) | |
| Old `/api/chat` returns 410 | live | | |
| Secret refusal before the provider is called | live | test-agent, test-run | |
| Global kill switch `AGENT_PAUSED` | live | test-agent | |
| Per-user "Pause all businesses" (browser check) | live | | server-side version is in PR #2 |
| Reliable reasoning-model call (retry once on empty reply), error codes | PR #1 | test-provider (50) | merge; real-model check after Sean's first message |
| Usage log lines, `GET /api/health` | PR #1 | test-provider | merge |
| Hard daily allowance in Supabase, plan from server | PR #1 | test-usage (27, incl. 20 parallel) | merge, Supabase project, `SUPABASE_SERVICE_ROLE_KEY` |
| In-memory per-IP and per-user limits | live | test-agent | only a speed bump on serverless |
| Sign-in, saved state in Supabase | built | test-agent | Supabase project and `VITE_SUPABASE_*` in Vercel |
| Anonymous AI calls refused | built | test-agent | same as sign-in |
| Up to 3 businesses, duplicates allowed, migration | PR #2 | test-instances (29) | merge; DB trigger to verify in a live Supabase |
| Niche exclusivity (`slotRule`) | not built | | Sean's decision (open conflict) |
| No income projections in data/UI/prompts/docs | live | validate, test-honesty | |
| Honest empty states, Demo data toggle (off by default) | live | no automated test; seen on the live dashboard Dec 16 | |
| "No guarantees" and "AI can be wrong" notices | live | test-honesty allows the wording; presence not tested | |
| Connections (MailerLite), encrypted keys, approval cards, audit log | PR #2 | test-connections (73), test-injection (28) | merge, `CONNECTIONS_KEY`, service-role key, a MailerLite API key; MailerLite auth to verify against a real account |
| Stripe, Gmail connections | not built | | Sean's LLC, bank and Stripe set-up |
| Prospect search (Google Places) | PR #2 | test-prospects (23) | merge, `GOOGLE_PLACES_API_KEY` |
| Legal draft pages, links from sign-in and Settings | live | test-legal | lawyer review |
| Export my data | live | test-legal | |
| Delete my account and data | PR #2 | test-account (38) | merge, service-role key |
| Security headers | live | | |
| Secret scan (tree and history) | live | test-secrets | |
| Fuzz tests | live | test-fuzz | |
| Prompt-injection wrapping of untrusted text | PR #2 | test-injection | merge |
| Offline, paused and error states | PR #2 | test-a11y | merge |
| Contrast fixes (light theme), accessibility checks | PR #2 | test-contrast (18), test-a11y (50) | merge |
| End-to-end browser tests | PR #2 (specs only) | not run | a machine with a browser: `npx playwright install chromium && npm run test:e2e` |
| Parked businesses (8) | parked, playbook drafts written | validate, validate-playbooks | Sean's go-ahead, one at a time |
| Billing, plans, refunds | not built | | LLC, Stripe, final prices, lawyer |
| Agents and Analytics pages | "Coming soon" | | |
