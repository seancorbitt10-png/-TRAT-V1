# $TRAT prototype

Clickable front end for $TRAT. No AI, no real accounts, no billing. All data is local.

## Run it
```
npm install
npm run dev      # development
npm run build    # tests + type-check + single-file build in dist/index.html
npm test         # blueprint validator, honesty guard, run engine, agent and chat helper tests
```

## Add a business
Drop a JSON file in `src/data/businesses/`. It appears in the catalog automatically, with its own detail page.
The shape is defined in `src/types.ts` (`Business`). Copy `newsletter-management.json` as a starting point.

- `plan`: `free`, `go`, `plus` or `pro`. Sets the box color and which plan unlocks it.
- `status`: `planned`, `in-testing` or `setup-tested`. Set `demandSignal` to true only after a real early demand indicator.
- `placeholder`: true while the blueprint is unwritten. The detail page then says so instead of showing steps.
- `steps`: the blueprint. Each step says who does it (`you` or `trat`), how long it takes, how automated it can be, the instructions, and a "done when" check.
- `niches`: optional. Adds the niche picker to the detail page.

## Where things live
- `src/pages`: Dashboard, Businesses, BusinessDetail, Content, Settings, ComingSoon
- `src/lib/series.ts`: demo-only chart data (made-up numbers, modest on purpose)
- `src/lib/recommend.ts`: "Recommended for you" scoring from the Settings profile
- `src/data/content.json`: the Content page library
- `src/index.css`: theme variables for dark and light (black + gold). See `DESIGN.md` for the design system.
- Settings has a Demo data switch: on shows sample numbers, off shows what a new user sees.

## How a run works (Dec 7, 2026)
A person picks a business and starts it. The agent works through the blueprint's steps in order. When it reaches a step marked `who: "you"`, it stops, a notification goes to the inbox (the bell), and the business page shows a "Your turn" card with plain numbered directions. When the person presses "I did it, continue", the agent carries on. The chat bar answers questions about the step they are on.

- `src/lib/run.ts`: the run engine. Pure functions, tested by `scripts/test-run.mjs` (also runs the real Newsletter blueprint start to finish).
- `src/lib/helper.ts`: the chat helper. It matches the question to the step's `faq` and directions. It is NOT an AI model, and the chat says so. A live agent replaces `askAgent` later.
- `src/lib/store.tsx`: holds runs, the inbox, the chat thread, and the simulated agent runner.
- `src/components/Handoff.tsx`, `RunPanel.tsx`, `RunsSummary.tsx`, `Inbox.tsx`, `ChatBar.tsx`: the screens.
- Steps the user must do carry `gate` (`account`, `billing`, `approval`, `info`), a `why` sentence, 2 to 7 short direction lines, and a link when the user has to go somewhere. `scripts/validate.mjs` enforces this.
- Newsletter management is the first business written this way. The other eight still have plain steps, so their handoff cards show a generic "Information" label until each gets gates, `why` lines, directions and FAQs.

## Preview limits (read before trusting any screen)
- The agent's work is simulated: each agent step finishes by itself after 3 seconds and produces nothing. `PREVIEW_AGENT_SECONDS` in `run.ts`.
- Nothing is sent anywhere. Notifications are in-app, plus optional browser alerts while the tab is open. Email and phone alerts need accounts.
- There is no secure connect box for API tokens yet. The Newsletter "connect" step says so. Never enter a real token in this build.
- State is in the browser (localStorage). Clearing site data clears runs.

## Not built yet
Accounts, billing, real analytics, a live agent behind the chat, a backend, and every integration. The sidebar pages Agents and Analytics show Coming soon.

## Catalog (9 businesses, Dec 1, 2026)
Free: resume-linkedin-rewrites. Go: gbp-management, social-media-management, virtual-staging. Plus: newsletter-management, website-care-plan. Pro: klaviyo-shopify, google-ads-management, database-reactivation.
Plus has 2 because no third candidate passed the screening. `scripts/validate.mjs` expects 1/3/2/3 until one is added.
Batch 1 (in testing): newsletter-management, website-care-plan, klaviyo-shopify, google-ads-management, database-reactivation. Batch 2: the other four.
The previous ten blueprints are kept in `archive-old-blueprints/` and are not loaded.
Each business is one JSON file in `src/data/businesses/`. `npm test` validates every file and rejects income projections.
Plan fees (proposed, not final): Free $0, Go $19 + 8%, Plus $49 + 5%, Pro $99 + 3%, with the share charged on verified revenue above $200 a month. They live in `src/lib/pricing.ts`. See `SECURITY.md`.
Blueprints describe costs, steps and what the work takes. They never forecast income: price-per-client, timeline and break-even fields were removed, and `scripts/validate.mjs` plus `scripts/test-honesty.mjs` fail the build if they come back.

## One business at a time (Dec 7)
Only `src/data/businesses/newsletter-management.json` is live. The other eight are complete and still checked by `npm test`, but parked in `parked-blueprints/` (outside `src`, so the app never loads them). To bring one back, move its JSON into `src/data/businesses/` and add handoff gates, `why` lines, directions and FAQs. New users now start with demo data off.

## Live AI assistant (Dec 8)
`server/ai.ts` and `api/chat.ts` call OpenAI or Claude from the server only. Settings are environment variables (see `.env.example` and `DEPLOY.md`). `npm test` includes `scripts/test-ai.mjs` (33 checks against a fake provider). Not yet tested against a real provider key. The browser build only uses it when built with `VITE_LIVE_AI=1`, and otherwise the rule-based helper answers.
