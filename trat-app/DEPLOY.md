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
| `AGENT_MAX_OUTPUT_TOKENS` | server | output cap per call, 200 to 3000 (default 1500 on main, 1000 after PR #1) |
| `AGENT_USER_DAILY_CAP` | server | per-user daily calls (default 60). On main this is in memory, so only a speed bump |
| `AGENT_PAUSED` | server | `1` stops every AI call at once (global kill switch) |

`VITE_LIVE_AI` is no longer read by anything and can be deleted from Vercel. `/api/chat` is retired (410).

Set a monthly spend limit on the AI provider's dashboard. Until sign-in is on, that limit is the real cap.

## 2. Sign-in and saved data (Supabase)
1. Create a Supabase project and run `supabase/schema.sql` in its SQL editor (run the whole file again after a PR that changes it; it is written to be re-run). Keep email confirmation on.
2. In Vercel, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (public-safe; security comes from row-level security in the schema). They are read at **build** time, so redeploy after adding them. The build also adds the Supabase origin to the Content-Security-Policy.
3. With these set, sign-in appears, state syncs to the `app_state` table, and anonymous AI calls are refused.

## 3. Server-only keys added by the open pull requests
These do nothing on main. They turn features on once PR #1 or PR #2 is merged. Mark each as sensitive. Never put them in a `VITE_` variable, because those are sent to the browser.
| Variable | Turns on | Without it |
|---|---|---|
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | the hard daily allowance in the database (PR #1), account deletion and connections (PR #2) | in-memory limit only; delete account says "not available" |
| `CONNECTIONS_KEY` | Settings > Connections (PR #2). 32 random bytes, base64, for example `openssl rand -base64 32` | Connections says "Not available yet" |
| `GOOGLE_PLACES_API_KEY` | "Find prospects" (PR #2). Set a quota and budget alert in Google Cloud | the action stays locked with a plain explanation |
| `AGENT_RETRY_MAX_OUTPUT_TOKENS`, `AGENT_TIMEOUT_MS`, `OPENAI_REASONING_EFFORT`, `OPENAI_RETRY_REASONING_EFFORT` | optional tuning (PR #1) | safe defaults |

## 4. Checks after a deploy
- `https://hellostrat.com/` loads.
- `GET /api/agent` returns 405. `GET /api/chat` returns 410.
- After PR #1 is merged: `GET /api/health` returns `{ok, aiConfigured, paused, supabaseConfigured}` (booleans only).
- Headers: `curl -sI https://hellostrat.com/ | grep -i -E 'strict|frame|nosniff|referrer|permissions|content-security'`.

## 5. Reading usage and cost (after PR #1)
Each AI call writes one `agent_call` line to the Vercel function logs with token counts, model, latency and result, never message text. Vercel > hellostrat > Logs, filter `/api/agent`, search `agent_call`. Field meanings and the cost formula are in `docs/usage-logs.md`; plan math is in `docs/cost-model.md`.

## 6. Kill switches
- Everyone: set `AGENT_PAUSED=1` and redeploy. Every AI call is refused before the provider is called.
- One user: Settings > "Pause all businesses". On main this stops agent calls from that browser (a client-side check). After PR #2 it is also stored on the server, cancels pending actions and blocks execution; Disconnect deletes a stored connection key.

## Before anyone else uses it or pays
Vercel Hobby is for non-commercial use only: move to Pro before charging anyone. Turn on sign-in before sharing the URL. Have a lawyer review the drafts in `docs/legal/` (see `docs/legal/lawyer-brief.md`).
