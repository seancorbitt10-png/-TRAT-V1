import { useState } from 'react';
import { FACT_FIELDS, parseFacts, type ClientFacts } from '../lib/desk';
import { Label } from './ui';

/** A client's details: the only facts the AI may use when it answers for them. Used by the client's own page and by the user. */
export function FactsForm({ initial, onSubmit, submitLabel, busy, needAll = false }: { initial: Partial<ClientFacts>; onSubmit: (f: Partial<ClientFacts>) => void; submitLabel: string; busy?: boolean; needAll?: boolean }) {
  const [f, setF] = useState<Partial<ClientFacts>>(initial);
  const { missing } = parseFacts(f);
  const left = missing.map((k) => FACT_FIELDS.find((x) => x.key === k)?.label.toLowerCase());
  return (
    <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); onSubmit(f); }}>
      {FACT_FIELDS.map((x) => (
        <Label key={x.key} className={x.max > 300 ? 'sm:col-span-2' : ''} text={<>{x.label}{!x.required && <span className="font-normal text-muted"> (optional)</span>}</>} hint={x.hint}>
          {x.max > 300 ? (
            <textarea className="field w-full" rows={3} value={f[x.key] ?? ''} maxLength={x.max} onChange={(e) => setF({ ...f, [x.key]: e.target.value })} />
          ) : (
            <input className="field w-full" value={f[x.key] ?? ''} maxLength={x.max} inputMode={x.key === 'phone' ? 'tel' : x.key.toLowerCase().includes('email') ? 'email' : undefined} onChange={(e) => setF({ ...f, [x.key]: e.target.value })} />
          )}
        </Label>
      ))}
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <button className="btn btn-primary btn-lg" disabled={busy || (needAll && missing.length > 0)}>{busy ? 'Saving…' : submitLabel}</button>
        {left.length > 0 && <span className="text-sm text-muted" role="status">Still needed: {left.join(', ')}.</span>}
      </div>
    </form>
  );
}
