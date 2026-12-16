# Reading the AI usage logs (Vercel)

Every call to `/api/agent` that reaches the AI provider writes one line to the Vercel function logs. The line never contains message text, drafts, answers, names or keys. It looks like this:

```json
{"evt":"agent_call","ok":true,"provider":"openai","model":"gpt-6.2-sol","attempts":1,"inputTokens":2140,"outputTokens":812,"reasoningTokens":420,"cachedTokens":1024,"finishReason":"stop","latencyMs":6120,"user":"3f2a9c0d1e4b5a67"}
```

| Field | Meaning |
|---|---|
| `ok` | `true` if a reply went back to the person. |
| `code` | Only on failures: `empty_reply`, `timeout`, `upstream_refused` (bad model name, bad parameter or bad key), `upstream_busy` (the provider said 429), `upstream_error`. |
| `attempts` | 1 normally. 2 means the first reply came back empty because the output cap ran out (reasoning models spend hidden tokens against it), and the server retried once with a higher cap. 0 means the provider never answered (timeout or network). |
| `inputTokens` | Tokens sent, summed over attempts. Includes `cachedTokens`. |
| `outputTokens` | Tokens produced, summed over attempts. Includes `reasoningTokens`. You pay for all of them. |
| `reasoningTokens` | Hidden reasoning tokens, when the provider reports them. |
| `cachedTokens` | Input tokens the provider served from its cache (billed cheaper). |
| `user` | Only when sign-in is on: a one-way hash of the user id, so you can count calls per person without knowing who it is. |

## How to find them
1. Vercel dashboard > project **hellostrat** > **Logs**.
2. Filter by the function `/api/agent` and search for `agent_call`.
3. Copy the lines you need (or use Vercel's log drains later) and work out the cost:

```
cost of one call = (inputTokens - cachedTokens) x input price + cachedTokens x cached price + outputTokens x output price
```

At the brief's prices for `gpt-6.2-sol` ($2.00 per 1M input, $0.10 per 1M cached input, $10.00 per 1M output; assumption, check OpenAI's pricing page) the example above costs about (1116 x 2.00 + 1024 x 0.10 + 812 x 10.00) / 1,000,000 = **$0.0105**.

## What to look for after the first real message
- `ok:false` with `code:"upstream_refused"`: the model name or a parameter is wrong for this account. Check `OPENAI_MODEL`.
- `attempts:2` often: the model spends most of the cap on hidden reasoning. Either set `OPENAI_REASONING_EFFORT=low` (only if the model supports `reasoning_effort`) or raise `AGENT_MAX_OUTPUT_TOKENS`.
- `code:"timeout"`: the model is slow for long drafts. `AGENT_TIMEOUT_MS` (default 50000) is the budget for both attempts together; Vercel stops the function at 60 s.

## Settings that shape cost (environment variables, names only)
| Variable | Default | What it does |
|---|---|---|
| `AGENT_MAX_OUTPUT_TOKENS` | 1000 | Output cap per call (200-3000). |
| `AGENT_RETRY_MAX_OUTPUT_TOKENS` | 4000 | Cap for the single retry after an empty, cut-off reply (never above 4000). |
| `OPENAI_REASONING_EFFORT` | unset | Sent as `reasoning_effort` on every call when set. Leave unset unless the model supports it. |
| `OPENAI_RETRY_REASONING_EFFORT` | unset | Sent as `reasoning_effort` only on the retry. |
| `AGENT_TIMEOUT_MS` | 50000 | Time budget for one request, both attempts. |

The chat sends at most the last 6 turns of history with each message, and the fixed instructions come first so the provider can cache them.

## Quick checks
- `GET https://hellostrat.com/api/health` returns only booleans: `{"ok":true,"aiConfigured":true,"paused":false,"supabaseConfigured":false}`.
- `GET https://hellostrat.com/api/agent` must return 405.
