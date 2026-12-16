# Brief for the lawyer

Draft — not yet reviewed by a lawyer. Prepared Dec 16, 2026 to make the first review short and cheap. Nothing here is legal advice; it lists what we need a lawyer to decide.

## The product in one paragraph

$TRAT is a web app (Vite + React, hosted on Vercel, accounts and saved data in Supabase) that gives a person a step-by-step plan to run one small online service business and an AI agent (OpenAI or Anthropic through their APIs) that drafts the work. Today one business is live: newsletter management for small businesses and creators. The agent only writes text; it cannot send, post or pay. Planned: the person connects their own MailerLite account, and the agent can propose actions (for example scheduling a campaign) that run only after the person approves each one. Paid plans are planned at proposed prices of $0 / $19 / $49 / $99 a month (not final), plus a proposed share of verified revenue above $200 a month on paid plans (not final). Billing is not live.

## Drafts to review

- `docs/legal/privacy.md` — privacy policy
- `docs/legal/terms.md` — terms of use
- `docs/legal/ai-use.md` — how the app uses AI
- The refund rule in `src/lib/pricing.ts` (shown in the app under Finance)

All are shown in the app at `/legal/privacy`, `/legal/terms` and `/legal/ai-use` with a "Draft — not yet reviewed by a lawyer" banner.

## Questions we need answered

1. **FTC Business Opportunity Rule.** Does selling plans that help people start a business make $TRAT a "business opportunity" seller? If so, what disclosure document and waiting period apply? How does the FTC's proposal to widen the rule affect us? We have removed every income projection and earnings figure from the app and its data on purpose; is the remaining copy safe?
2. **Revenue share.** Is a share of the person's verified revenue allowed and how must it be disclosed? Does it change the answer to question 1?
3. **Earnings claims.** Our rule is: no income claims or projections anywhere. Please confirm the wording on the business pages ("No guarantees. Nothing here predicts what you will earn…") and the Results page is enough, and list anything else to remove.
4. **Minimum age.** We ask people to confirm they are 13 or older. Should the minimum be 18 for an app about running a business and, later, paying for plans?
5. **Privacy laws.** Which state laws (for example California's CCPA/CPRA) and, if we allow EU/UK users, GDPR duties apply at our size? Do we need a data processing agreement with Supabase, Vercel and the AI provider, and what must the policy say about the AI provider's data retention?
6. **AI disclosures.** Is `ai-use.md` enough? Any state AI disclosure laws that apply to an assistant that drafts marketing emails?
7. **Anti-spam.** The person sends newsletters from their own email platform account. What is our exposure under CAN-SPAM if a user sends non-compliant email drafted by our agent? What should the terms say?
8. **Connected accounts.** When the person connects MailerLite with their own API token, and approves actions the agent proposes, who is responsible for those sends? What should the approval screen and terms say?
9. **Subscriptions.** Auto-renewal disclosures, cancellation flow (for example the FTC's negative-option rules and state auto-renewal laws), and the cost-based refund rule.
10. **Entity and merchant of record.** What entity should run this, and who is the merchant of record once billing starts?
11. **Limitation of liability and governing law** clauses in the terms.

## Facts to have at hand

- Data stored: email, profile answers, chat, drafts, progress, settings (Supabase, per-user access enforced by row-level security). Usage counts per hashed user ID (tokens, model, latency; no message content). Standard Vercel request logs.
- Data sent to the AI provider: the message, the last few chat turns (capped in code), and the business and step details. No email address or password.
- No passwords, card numbers or API keys for other services are collected in chat; the chat refuses them.
- Kill switches: a per-user pause in Settings and a global switch on the server.
- No business in the app is described with prices per client, income, timelines to revenue or break-even. A test fails the build if those come back.
