# Cost model and the 60% margin floor

Status: **every number below is an assumption** until the real usage logs (`docs/usage-logs.md`) have a few weeks of data. Prices are placeholders (`src/lib/pricing.ts`, `PRICES_ARE_PLACEHOLDERS = true`).

## The rule
```
monthly AI cost per user  = calls per day x 30 x cost per call
required plan price       = monthly cost / 0.4          (60% margin floor: cost may be at most 40% of the price)
```
Costs are sized for the worst case: the top allowance used every day, every call as large as the server allows.

## Model prices (assumption, from the brief; check OpenAI's pricing page)
| Model | Input | Cached input | Output |
|---|---|---|---|
| `gpt-6.2-sol` | $2.00 / 1M tokens | $0.10 / 1M | $10.00 / 1M |

## Size of one call after WS1
The server clips every field (`AL` in `server/agent.ts`). Tokens are estimated at 4 characters each.

| Part | Max characters | About tokens |
|---|---|---|
| Fixed instructions (`AGENT_PROMPT`) | 2,676 | 669 |
| Business details, plan, saved titles, answers, instruction | 15,400 | 3,850 |
| History (6 turns x 1,500) | 9,000 | 2,250 |
| The message | 1,500 | 375 |
| **Input, worst case** | **28,060** | **about 7,000** |
| Output cap (`AGENT_MAX_OUTPUT_TOKENS`) | | 1,000 |

| Case | Cost per call |
|---|---|
| Worst case, no retry: 7,000 in + 1,000 out | **$0.024** |
| Worst case with the one empty-reply retry: 14,000 in + 5,000 out | **$0.078** |
| Typical (estimate): about 1,700 in + 600 out | $0.009 |

The brief's starting figure was $0.022 per call. The clipped worst case is a little higher ($0.024). The retry (WS1) can more than triple a single call, so **watch `attempts:2` in the logs**: if it is common, either set `OPENAI_REASONING_EFFORT`, lower `AGENT_RETRY_MAX_OUTPUT_TOKENS`, or lower the allowances.

Not included: Vercel Pro ($20/month per seat at the time of writing, assumption), Supabase, Stripe fees, email, Google Places, support time. These are shared costs, not per-user, but they must be covered before the margin is real.

## Files and pictures
A message can bring one file. PDFs and Word files are read in the browser and only their words are sent, cut at the same 6,000 characters (about 1,500 tokens) as any text file. A picture, or a scanned PDF's first page, is made smaller in the browser to at most 1,200 squares of 32 by 32 pixels. OpenAI counts a square as 1.2 tokens for this kind of model, so a picture is at most 1,440 tokens, less than the longest text. The server measures the picture again and refuses a larger one. With any file only 2 earlier turns go along instead of 6, which saves 1,500 tokens, so **the worst case per call does not change**. A file counts as one message against the daily limit.

If the AI model is ever changed, check its picture price first: older and "mini" models count pictures differently.

## Allowances by plan (starting values, `PLAN_DAILY_CALLS`)
At $0.022 per call (the brief's figure):

| Plan | Placeholder price | Calls/day | Worst AI cost/month | Price needed at 60% margin | Meets the floor? |
|---|---|---|---|---|---|
| Free (1-week trial) | $0 | 10 | $1.54 for the 7 days | n/a | Cost of acquisition |
| Go | $19 | 12 | $7.92 | $19.80 | **No, short by $0.80** |
| Plus | $49 | 30 | $19.80 | $49.50 | **No, short by $0.50** |
| Pro | $99 | 60 | $39.60 | $99.00 | Just |

At $0.024 (clipped worst case) every paid plan is short by about 9%. At $0.078 (every call retried) the allowances would need to be about a third of these.

`npm test` prints a note for each plan that misses the floor. It does not fail the build, because the prices are placeholders.

## What decides the final numbers (for Sean)
1. Send real messages and read `agent_call` lines for a week: average input, output, reasoning tokens, and how often `attempts` is 2.
2. Put the real 95th-percentile call cost in `WORST_CALL_USD` and recompute the table.
3. Then pick one: raise Go/Plus prices slightly, lower their allowances, or cut call size further (for example fewer history turns or a smaller plan list in the context).
4. The 3-businesses-per-user cap shares one daily allowance per person, so three busy businesses on Go share 12 calls a day. See Part 5 of the brief (open decision 2).

## Where it is enforced
- `server/usage.ts`: the cap is checked and counted before the AI is called, atomically in Supabase (`public.increment_usage`) when `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are set. Tokens are added after the call.
- Without the service-role key the server falls back to the per-instance memory counter (a speed bump only, `AGENT_USER_DAILY_CAP`, default 60).
- The plan comes from `public.profiles` on the server. A new sign-up gets `free`. Nothing the browser sends can change it.
