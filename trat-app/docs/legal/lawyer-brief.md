# Brief for the lawyer

Draft — not yet reviewed by a lawyer. Prepared Dec 16, 2026 to make the first review short and cheap. Nothing here is legal advice; it lists what we need a lawyer to decide.

## The product in one paragraph

$TRAT is a web app that lets a person ("user") run an AI-run service for local companies ("shop owners"), for example answering a commercial roofer's bid requests by email. The user picks an area and a price and approves the emails. $TRAT then sends cold email to companies in the user's name, answers replies, and does the daily email work for the clients who sign up. The user pays $TRAT a monthly fee for each business, and clients pay the user through Stripe Connect, with 10% going to $TRAT. Nothing that sends or charges is on yet. Six businesses are open; the med spa one is blocked in code until you have reviewed it.

## Drafts to review

- `docs/legal/privacy.md` — privacy policy
- `docs/legal/terms.md` — terms of use
- `docs/legal/ai-use.md` — how the app uses AI

All are shown in the app at `/legal/privacy`, `/legal/terms` and `/legal/ai-use` with a "Draft — not yet reviewed by a lawyer" banner.

## Questions we need answered

1. **FTC Business Opportunity Rule.** Does selling plans that help people start a business make $TRAT a "business opportunity" seller? If so, what disclosure document and waiting period apply? How does the FTC's proposal to widen the rule affect us? We have removed every income projection and earnings figure from the app and its data on purpose; is the remaining copy safe?
2. **Revenue share.** Is a share of the person's verified revenue allowed and how must it be disclosed? Does it change the answer to question 1?
3. **Earnings claims.** Our rule is: no income claims or projections anywhere. Please confirm the wording on the business pages ("No guarantees. Nothing here predicts what you will earn…") and the Results page is enough, and list anything else to remove.
4. **Minimum age.** We ask people to confirm they are 13 or older. Should the minimum be 18 for an app about running a business and, later, paying for plans?
5. **Privacy laws.** Which state laws (for example California's CCPA/CPRA) and, if we allow EU/UK users, GDPR duties apply at our size? Do we need a data processing agreement with Supabase, Vercel and the AI provider, and what must the policy say about the AI provider's data retention?
6. **AI disclosures.** Is `ai-use.md` enough? Any state AI disclosure laws that apply to an assistant that drafts marketing emails?
7. **Anti-spam.** $TRAT sends cold email to businesses from inboxes it owns, in the user's name, with their mailing address and an unsubscribe link, up to 30 a day per inbox. Addresses come from open listings (Overture Maps) and from the companies' own websites, found automatically. Who is the sender under CAN-SPAM, and is that way of finding addresses allowed? Which states add rules?
8. **AI answering in someone's name.** The AI answers a client's customers by email as the business's automated assistant, and says so if asked. Is that enough, and in which states is more needed? Who is responsible for a wrong answer? What must the user's agreement with a client say?
9. **Subscriptions.** Auto-renewal disclosures, cancellation flow (for example the FTC's negative-option rules and state auto-renewal laws), and the cost-based refund rule.
10. **Entity and merchant of record.** What entity should run this, and who is the merchant of record once billing starts?
11. **Med spa replies.** Does answering a med spa's enquiries make $TRAT or the user a business associate under HIPAA? What would have to change before this can be sold?
12. **Paid enquiries.** Users can pay for enquiries from shop owners who filled in our page. Any rules on selling leads, and is the consent wording on that page enough?
13. **Limitation of liability and governing law** clauses in the terms.

## Facts to have at hand

- Data stored: account email, business set-up, chat, drafts, companies written to and their replies, clients and their customers' requests, booked calls, payment records without card numbers (Supabase, per-user access enforced by row-level security).
- Data sent to the AI provider: the message, the recent conversation, and the business or client details needed to answer. No password or card.
- An unsubscribe applies to every user of $TRAT and is kept as a one-way hash.
- Kill switches: a per-user pause in Settings, and separate switches on the server for AI, cold email and service email.
- No business in the app is described with income, timelines to revenue or break-even. A test fails the build if those come back.
