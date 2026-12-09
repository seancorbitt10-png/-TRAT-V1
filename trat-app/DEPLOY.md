# Putting the AI assistant online (Vercel)

The AI key lives only on the server function in `api/chat.ts`. The browser never sees it.

1. Put this folder in a private GitHub repository.
2. In Vercel: Add New > Project > import the repository. The framework is detected as Vite.
3. Before deploying, add Environment Variables (Project > Settings > Environment Variables):
   - `AI_PROVIDER` = `openai` (or `anthropic`)
   - `OPENAI_API_KEY` = your key (mark it sensitive if Vercel offers it)
   - `OPENAI_MODEL` = a model name from OpenAI's models page (the code does not guess one)
   - `VITE_LIVE_AI` = `1` (build-time switch: it turns the live chat on)
4. Deploy. Open the site, start the business, and ask the chat a question.
5. If the chat label still says "Preview helper", `VITE_LIVE_AI` was not set when it was built. Set it and redeploy.
6. If an answer starts with "(The AI assistant is unavailable...", the server function failed. Check Vercel > Logs, the key, the model name, and the provider's spend limit.

Before real customers: Vercel's Hobby plan is for non-commercial use only (move to Pro), add real sign-in (right now anyone with the URL can use your credits, capped only by the provider's spend limit and the per-address limits in the code), and keep the URL private until then.
