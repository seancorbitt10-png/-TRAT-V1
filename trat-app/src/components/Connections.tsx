import { useEffect, useState } from 'react';
import { Plug } from 'lucide-react';
import { useAuth } from '../lib/authctx';
import { getConnections, removeConnection, saveConnection, type ConnectionsInfo } from '../lib/agent';

const KEY_HELP: Record<string, string> = {
  mailerlite: 'In MailerLite: Integrations, then API, then Generate new token. Copy it and paste it here.',
};

/**
 * Settings → Connections. The only place a platform key is ever typed. It goes straight to the server, which checks it
 * with a read-only call, encrypts it and never sends it back. Keys are never typed into the chat.
 */
export function Connections() {
  const auth = useAuth();
  const [info, setInfo] = useState<ConnectionsInfo | null | 'loading'>('loading');
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [sure, setSure] = useState('');

  const load = async () => setInfo(await getConnections(await auth.token()));
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.session]);

  if (info === 'loading') return <p className="m-0 text-muted" role="status">Checking connections...</p>;
  if (!info) return <p className="m-0 text-muted">Couldn't check your connections. Check your internet connection and reload the page.</p>;
  if (!info.enabled) return <p className="m-0 text-muted">Not available yet. Connections turn on once sign-in and secure key storage are set up for this site.</p>;
  if (auth.enabled && !auth.session) return <p className="m-0 text-muted">Sign in to connect a platform.</p>;

  return (
    <div className="flex flex-col gap-4">
      {info.providers.map((p) => {
        const c = info.connections.find((x) => x.provider === p.id && x.connected);
        const submit = async () => {
          if (!key.trim() || busy) return;
          setBusy(true);
          setMsg('');
          const r = await saveConnection(await auth.token(), p.id, key.trim());
          setKey('');
          setBusy(false);
          setMsg(r.ok ? `${p.name} is connected.` : r.j.error === 'invalid_key' ? `${p.name} didn't accept that key. Check you copied all of it and try again.` : r.j.error === 'provider_unreachable' ? `Couldn't reach ${p.name} to check the key. Try again in a minute.` : 'Saving failed. Nothing was stored. Try again later.');
          if (r.ok) void load();
        };
        const disconnect = async () => {
          setBusy(true);
          const r = await removeConnection(await auth.token(), p.id);
          setBusy(false);
          setSure('');
          setMsg(r.ok ? `${p.name} is disconnected. The saved key was deleted and anything waiting for approval was cancelled.` : 'Disconnecting failed. Try again.');
          void load();
        };
        return (
          <div key={p.id} className="tile flex flex-col gap-3 p-4">
            <div className="flex items-center gap-2 font-bold"><Plug size={16} aria-hidden /> {p.name} <span className="text-sm font-normal text-muted">{c ? 'Connected' : 'Not connected'}</span></div>
            {c ? (
              sure === p.id ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm text-muted">This deletes the saved key and cancels anything waiting for approval.</span>
                  <button className="btn" disabled={busy} onClick={() => void disconnect()}>Yes, disconnect</button>
                  <button className="btn" onClick={() => setSure('')}>Cancel</button>
                </div>
              ) : (
                <button className="btn w-fit" onClick={() => setSure(p.id)}>Disconnect {p.name}</button>
              )
            ) : (
              <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
                <label className="flex flex-col gap-1.5">
                  <span className="text-sm font-semibold">{p.name} API key</span>
                  <input className="field max-w-[420px]" type="password" autoComplete="off" spellCheck={false} value={key} maxLength={2000} onChange={(e) => setKey(e.target.value)} aria-describedby={`help-${p.id}`} />
                </label>
                <p id={`help-${p.id}`} className="m-0 max-w-[60ch] text-sm text-muted">{KEY_HELP[p.id] ?? ''} The key is checked with a read-only request, stored encrypted and never shown again. Never paste keys into the chat.</p>
                <button type="submit" className="btn btn-primary w-fit" disabled={busy || !key.trim()}>{busy ? 'Checking...' : `Connect ${p.name}`}</button>
              </form>
            )}
          </div>
        );
      })}
      {msg && <p className="m-0" role="status" aria-live="polite">{msg}</p>}
    </div>
  );
}
