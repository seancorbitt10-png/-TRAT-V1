# Changelog

Newest first. "Open PR" means built and tested on a branch but not merged or live.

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
