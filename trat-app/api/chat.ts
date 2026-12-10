// Retired. The old open chat endpoint was replaced by /api/agent.
// This stub only exists so the old route answers with a refusal.
export default function handler(_req: unknown, res: { status: (n: number) => { json: (b: unknown) => void } }) {
  res.status(410).json({ error: 'gone' })
}
