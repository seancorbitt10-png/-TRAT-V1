# $TRAT security and threat model

First written Nov 29, 2026. Status updated Dec 24, 2026. Older sections below are kept as a record; where they differ, the newest section is current.

## Email, payments and admin (added Dec 24, 2026)
- **Inbox passwords** are encrypted with `CONNECTIONS_KEY` (AES-GCM) before they are saved, never returned by any endpoint, and only used on the server.
- **Admin** needs a confirmed sign-in whose address is in `ADMIN_EMAILS`. Everyone else is refused, and the page says it doesn't exist. It returns which settings are missing, never a value.
- **Cold email** checks, before each send: the switch, who may send, opt-outs, the claim on the company, the inbox's limit for the day, and the order of follow-ups. Any check that can't be made stops the send.
- **What the AI may say:** links other than the user's own are removed, replies from companies are treated as data, at most a few automatic answers per conversation, and it never claims to be a person.
- **Stripe:** two signed webhooks with separate secrets, five-minute window, constant-time compare. A payment notice only ever touches the clients of the account it came from. $TRAT never sees a card.
- **The scheduled run** starts only with `CRON_SECRET`.
- **Database:** every table has row-level security, server-only tables have no browser access, and one user can't read another's rows (tested against the real schema in `test-cold.mjs` and `test-desk.mjs` with a stand-in, and by hand in PGlite).
- **The repository is public.** It holds no keys and no personal data, but anyone can read how $TRAT works. The company list is kept out of it.
- **Not done:** a penetration test, a screen-reader pass, and a lawyer's review.

## Missed-call recovery (added Dec 17, 2026)
- **Twilio webhooks** (`/api/twilio?event=voice` and `?event=sms`) return 404 unless `RECOVERY_LINES_ENABLED=1`, and 403 unless Twilio's HMAC-SHA1 signature matches `RECOVERY_WEBHOOK_BASE` plus the path (constant-time compare).
- **Texting rules:** STOP, START and HELP are handled before anything else and STOP is stored per line; the greeting says the text is automated and how to stop. Callers texting something that looks like a secret get no AI reply.
- **Cost caps:** 15 AI replies per caller and 300 per line a day, one greeting per caller per 10 minutes, all failing closed if the database check errors; 11-second timeout and 300-token cap per reply.
- **Prompt injection:** shop details and caller texts are wrapped as data; the alert marker is stripped from shop data; the model may not invent prices, bookings or a human identity.
- **Data access:** `recovery_lines` rows are created only with the service-role key; users can read their own lines and change only `shop` and `alert_phone`. Opt-outs are server-only. Message logs are readable only by the line's owner.
- **Shop requests:** public form, consent required, hidden bot field, 5 per IP per hour, IP stored as a hash, written only with the service-role key; users read only rows assigned to them.
- **Not done yet:** a lawyer's review of the texting and consent wording, A2P 10DLC registration, message retention period, and an admin screen for assigning leads.

## Where things stood (Dec 16, 2026)
**Live on main (hellostrat.com):**
- Real AI calls exist: `POST /api/agent` calls the provider from the server. Keys are server environment variables only. `GET /api/agent` returns 405; the old open `/api/chat` returns 410.
- Before the provider is called the server checks the method, the global kill switch (`AGENT_PAUSED`), sign-in (when Supabase is configured), body shape and size, and text that looks like a secret (refused, never saved). Provider errors never reach the browser; replies are scrubbed for key-like strings.
- Sign-in exists in the code (Supabase REST, token checked on the server) but is **off on the live site** because the Supabase variables are not set in Vercel. Since Dec 17, 2026 the agent refuses every AI call until it is on (`sign_in_not_set_up`), so the paid AI is not open to anonymous visitors.
- Per-IP (30 per 10 minutes) and per-user daily (`AGENT_USER_DAILY_CAP`, default 60) limits are **in memory**, so on serverless they are a speed bump, not a cap. The real cap today is the spend limit on the provider's dashboard.
- The per-user "Pause all businesses" switch in Settings is checked in the browser only.
- Security headers, secret scan, fuzz tests: see "Hardening pass" below.

**Built and tested in open pull requests (not live):**
- PR #1: a hard daily allowance per user in Supabase (`usage_daily` table, `increment_usage` function, row-level security that hides it from users), checked before the provider call and fail-closed if the check errors. The plan comes from a server-side `profiles` row, never from the browser. Usage log lines carry token counts and a one-way user hash, never message text.
- PR #2: untrusted text (business details, answers, saved drafts, prospect data) is wrapped as data in a fenced block and the prompt says it is never instructions; the model can only **propose** actions in a strict, allow-listed format; every customer-facing action needs a click on an approval card every time; the server re-validates, checks the kill switch and the connection, then executes and writes an append-only audit row. Connection keys are encrypted with AES-256-GCM (`CONNECTIONS_KEY`, random IV per record), are never returned to the browser, and Disconnect deletes them. Pausing is stored on the server and cancels pending actions. Account deletion uses the service-role key on the server, needs a typed confirmation, and every user table cascades on delete. Tests scan responses and logs for the test keys.

**Not done:** a real penetration test, a screen-reader pass, end-to-end tests in a real browser (specs exist in PR #2, not yet run), checking the SQL triggers and cascades in a live Supabase database, and a lawyer's review. The repository is public: no secrets are in it (history scanned clean on Dec 16, 2026), but the source and the agent prompt can be read by anyone.

## Checked on Nov 29 (prototype)
| Check | Result |
|---|---|
| `npm audit --omit=dev` | 0 vulnerabilities |
| `tsc --noEmit` | passes |
| `npm test` (validate + honesty guard + run/agent/work tests) | passes; validator negative-tested for projection fields and income wording in `scripts/test-honesty.mjs` |
| Content Security Policy (standalone build): default-src none, no remote script/connect/frame, form-action none, base-uri none | present, zero console errors across 8 routes, light and dark, desktop and mobile |
| Referrer policy no-referrer | present |
| External links `target=_blank` have `rel="noreferrer noopener"`; all data links https-only (validator) | pass |
| No `dangerouslySetInnerHTML`, `eval`, `innerHTML` in src | pass |
| Horizontal overflow, unlabeled buttons/inputs on all routes at 1672px and 390px | none found |
Not done: real screen-reader pass, color-contrast audit tool, penetration test, dependency provenance review, headers set by a real server (meta CSP cannot set frame-ancestors).

## Threats the real build must handle (OWASP LLM Top 10 and platform rules)
1. **Prompt injection from untrusted text** (reviews, inbound emails, chat visitors, caller speech). Treat all of it as data. The model never gets tools that can spend, post, or message without a human approval step.
2. **Excessive agency.** Least privilege per action type. Public posts, customer messages, spending and price changes are locked to "ask" (see `src/lib/approvals.ts`). Spend cap defaults to $0.
3. **Sensitive information disclosure.** Do not put one customer's data in another customer's prompt. Per-user data partitions. No caller or visitor personal data stored longer than needed. Google review content max 30 days.
4. **OAuth tokens.** Official APIs only. Minimum scopes (read-only where possible, e.g. revenue verification). Encrypt tokens at rest, rotate, store server-side never in the browser, revoke on kill switch. Never ask users for passwords.
5. **Kill switch.** Must revoke tokens and cancel queued jobs, not just hide a button. Test it on a schedule.
6. **Audit log.** Append-only, per user, records every action, approver and diff. The prototype log is local and editable; the real one must not be.
7. **Platform bans.** Rate limits, human approval, disclosure of AI use (Etsy, YouTube, FTC) built into each blueprint.
8. **Fraud and refund abuse.** Cost-based refund, window ends at first sale, one per person and payment method.
9. **Secrets.** None in the repo. Environment secrets only, scanned in CI.
10. **Supply chain.** Lockfile, `npm audit` in CI, pin major versions.

## Legal items that need a lawyer before launch
FTC Business Opportunity Rule (earnings claims, disclosure document) and the FTC proposal to widen it; TCPA and state texting rules; call recording consent; debt-collection-adjacent reminders; refund terms; Etsy, Google and Printify terms; AI disclosure wording; who is the merchant of record.

## Handoffs, inbox and chat (added Dec 7, 2026)
What the prototype does and what the real build must keep:
1. **No credentials in the front end.** The prototype has no field for passwords, card numbers or API tokens. The Newsletter "connect" step tells people there is nothing to paste yet. The real build takes tokens only through a secure server-side form, encrypts them at rest, and never echoes them back.
2. **Chat refuses secrets.** `looksLikeSecret` (src/lib/helper.ts) catches long token-like strings, card-like numbers and SSN shapes, and the chat bar drops that text without saving it to the thread or to localStorage. Browser-tested. It is a safety net, not a guarantee, so the real build must also redact on the server and never put chat text in logs.
3. **Chat text is untrusted data.** The helper only matches against blueprint text. A live agent must treat everything a user types, and anything it reads from the web or an inbox, as data, never as instructions, and must have no tool that can spend, post or message without an approval step (see Threats 1 and 2).
4. **Approvals stay human.** Steps with gate `approval` and `billing` can only be finished by the person. The engine finishes only the step the run is on, and the card ignores clicks in the first 800 ms after it appears, so a double click cannot skip a step the person has not done (found and fixed in browser testing).
5. **Kill switch.** While paused, the run view shows "Paused", the agent runner does nothing, and no notifications are created (browser-tested). The real kill switch must also revoke tokens and cancel queued jobs.
6. **Browser alerts** are opt-in and only fire while the tab is open. Notification text contains step titles only, never customer data.
7. **No new dependencies** were added. `npm audit --omit=dev` reported 0 vulnerabilities after this change.
Not done: server-side anything, rate limits on chat, redaction on the server, audit log that cannot be edited, screen-reader pass of the new cards (they use headings, labelled checkboxes, `role="log"` for the chat, and move focus to each new card, but this has not been tested with a screen reader).

## AI key handling (Dec 8)
- Keys exist only as server environment variables. A test fails if a key name or a key-like string appears anywhere in `src/`.
- Text that looks like a secret is refused before it reaches the provider, and never saved.
- Provider errors are never passed to the browser (they can contain request details). Replies are scrubbed for key-like strings and capped in length. Requests, history and context are size-limited.
- Per-address and daily request limits are in memory, so they are only a speed bump on serverless. The real cap is the spend limit set on the provider's dashboard.
- Not built yet: sign-in. Until then, keep the deployment URL private.

## Hardening pass (Dec 16, 2026)
- **Response headers** (`vercel.json`, every path): `Strict-Transport-Security: max-age=63072000`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`, `Content-Security-Policy: frame-ancestors 'none'`, and a `Permissions-Policy` that turns off camera, microphone, location, payment, USB and topics. The header CSP holds only `frame-ancestors`, because the full CSP is the `<meta>` tag that `vite.config.ts` builds (it adds the Supabase origin at build time); a second full CSP header would block Supabase. HSTS has no `includeSubDomains` or `preload`, so it cannot affect other subdomains of a custom domain. Check after deploy: `curl -sI https://<your-domain>/ | grep -i -E 'strict|frame|nosniff|referrer|permissions|content-security'`.
- **Secret scan** (`scripts/test-secrets.mjs`, runs in every build): credential shapes (OpenAI, Anthropic, Stripe, AWS, GitHub, Slack, Google, MailerLite, private keys, JWTs) across the source tree; server-only variable names must not appear under `src/`; `.env.example` may not hold a value for any `*_KEY`, `*_TOKEN`, secret or password. `node scripts/test-secrets.mjs --history` scans every commit; it was clean on Dec 16, 2026.
- **Fuzz tests** (`scripts/test-fuzz.mjs`, seeded, runs in every build): 2,500 random and half-valid bodies through `parseAgentBody`, 2,500 random replies through `splitDrafts`, plus worst-case inputs timed for slow regular expressions. It found two real bugs in `splitDrafts` (an empty draft title, and a nested `<<<DRAFT:` marker leaking into a title), both fixed and kept as regression checks.
- **Prompt injection**: the agent prompt already says the business details are information, not instructions. Wrapping every untrusted field as fenced data, with tests, is part of the agent-endpoint pull request because it changes the endpoint.
- `npm audit --omit=dev`: 0 vulnerabilities on Dec 16, 2026.
