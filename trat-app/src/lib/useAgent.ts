import { useCallback } from 'react';
import { useApp } from './store';
import { useAuth } from './authctx';
import { getBusiness } from './businesses';
import { getPlaybook } from './playbook';
import { addActions, addArtifact, addMsg, emptyWork, splitDrafts } from './work';
import { AgentError, askAgent, plainAgentError } from './agent';
import { looksLikeSecret, SECRET_REPLY } from './secrets';
import { setBusy } from './busy';
import type { Instance } from './instances';
import { isOnline } from './online';
import type { AgentFile } from './attach';

const KICKOFF =
  'The person just started this business. Introduce yourself in one sentence. Then do the first piece of real work from the plan yourself, now, and save it as a draft. Then tell them the one thing you need from them next, if anything.';

/** Talks to the agent for one running copy of a business. Saves the chat, and any drafts the agent writes, to that copy. */
export function useAgent() {
  const { state, patchWork } = useApp();
  const auth = useAuth();

  const run = useCallback(
    async (instanceId: string, message: string, o: { hidden?: boolean; instruction?: string; answers?: Record<string, string>; inst?: Instance; file?: AgentFile } = {}) => {
      // A copy started a moment ago is not in state yet, so the caller can pass it in.
      const inst = state.started[instanceId] ?? o.inst;
      const bizId = inst?.bizId ?? instanceId;
      const b = getBusiness(bizId);
      if (!b) return;
      const now = () => new Date().toISOString();
      const say = (text: string, note?: string) => patchWork(instanceId, (x) => addMsg(x, { role: 'agent', text, note }, now()));
      // A pasted secret is never saved to the chat, the device or the database. Only the warning is.
      if (!o.hidden && (looksLikeSecret(message) || (o.file && looksLikeSecret(o.file.text)))) return say(SECRET_REPLY);
      if (state.paused) return say('Everything is paused by your kill switch. Turn it off in Settings to continue.');
      // Offline: say so instead of sending. The message is not lost; the person can send it again.
      if (!isOnline()) return say("You're offline, so I couldn't send that. Your work is saved on this device. Send it again once you're back online.");
      const w = state.work[instanceId] ?? emptyWork();
      if (!o.hidden) patchWork(instanceId, (x) => addMsg(x, { role: 'user', text: o.file ? `${message}\n(with ${o.file.name})` : message }, now()));
      setBusy(instanceId, true);
      try {
        const pb = getPlaybook(bizId);
        const { reply, actions } = await askAgent(await auth.token(), {
          message,
          file: o.file && (o.file.image ? { name: o.file.name, text: '', image: o.file.image } : { name: o.file.name, text: o.file.text }),
          instanceId,
          instruction: o.instruction,
          history: w.thread,
          b,
          instance: inst ? { name: inst.name, niche: inst.niche } : undefined,
          answers: o.answers ?? w.answers,
          plan: pb?.tasks.map((t) => `${t.title}: ${t.focus}`),
          saved: w.artifacts.map((a) => a.title),
        });
        const { text, drafts } = splitDrafts(reply);
        patchWork(instanceId, (x) => {
          let y = addMsg(x, { role: 'agent', text: text || 'Done. I saved it under Saved work.', note: drafts.length ? `Saved under Saved work: ${drafts.map((d) => d.title).join(', ')}. Review before you use it.` : undefined }, now());
          for (const d of drafts) y = addArtifact(y, { taskId: 'agent', title: d.title, body: d.body }, now());
          return addActions(y, actions, now());
        });
      } catch (e) {
        say(plainAgentError(e instanceof AgentError ? e.code : 'failed'));
      } finally {
        setBusy(instanceId, false);
      }
    },
    [state, patchWork, auth],
  );

  const send = useCallback((instanceId: string, text: string, file?: AgentFile) => run(instanceId, text, { file }), [run]);
  const kickoff = useCallback((instanceId: string, answers?: Record<string, string>, inst?: Instance) => run(instanceId, 'Get started.', { hidden: true, instruction: KICKOFF, answers, inst }), [run]);
  return { send, kickoff };
}
