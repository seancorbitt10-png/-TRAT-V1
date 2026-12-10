import { useCallback } from 'react';
import { useApp } from './store';
import { useAuth } from './authctx';
import { getBusiness } from './businesses';
import { getPlaybook } from './playbook';
import { addArtifact, addMsg, emptyWork, splitDrafts } from './work';
import { AgentError, askAgent, plainAgentError } from './agent';
import { looksLikeSecret, SECRET_REPLY } from './secrets';
import { setBusy } from './busy';

const KICKOFF =
  'The person just started this business. Introduce yourself in one sentence. Then do the first piece of real work from the plan yourself, now, and save it as a draft. Then tell them the one thing you need from them next, if anything.';

/** Talks to the agent for one business. Saves the chat, and any drafts the agent writes, to that business. */
export function useAgent() {
  const { state, patchWork } = useApp();
  const auth = useAuth();

  const run = useCallback(
    async (bizId: string, message: string, o: { hidden?: boolean; instruction?: string; answers?: Record<string, string> } = {}) => {
      const b = getBusiness(bizId);
      if (!b) return;
      const now = () => new Date().toISOString();
      const say = (text: string, note?: string) => patchWork(bizId, (x) => addMsg(x, { role: 'agent', text, note }, now()));
      // A pasted secret is never saved to the chat, the device or the database. Only the warning is.
      if (!o.hidden && looksLikeSecret(message)) return say(SECRET_REPLY);
      if (state.paused) return say('Everything is paused by your kill switch. Turn it off in Settings to continue.');
      const w = state.work[bizId] ?? emptyWork();
      if (!o.hidden) patchWork(bizId, (x) => addMsg(x, { role: 'user', text: message }, now()));
      setBusy(bizId, true);
      try {
        const pb = getPlaybook(bizId);
        const reply = await askAgent(await auth.token(), {
          message,
          instruction: o.instruction,
          history: w.thread,
          b,
          answers: o.answers ?? w.answers,
          plan: pb?.tasks.map((t) => `${t.title}: ${t.focus}`),
          saved: w.artifacts.map((a) => a.title),
        });
        const { text, drafts } = splitDrafts(reply);
        patchWork(bizId, (x) => {
          let y = addMsg(x, { role: 'agent', text: text || 'Done. I saved it under Saved work.', note: drafts.length ? `Saved under Saved work: ${drafts.map((d) => d.title).join(', ')}. Review before you use it.` : undefined }, now());
          for (const d of drafts) y = addArtifact(y, { taskId: 'agent', title: d.title, body: d.body }, now());
          return y;
        });
      } catch (e) {
        say(plainAgentError(e instanceof AgentError ? e.code : 'failed'));
      } finally {
        setBusy(bizId, false);
      }
    },
    [state, patchWork, auth],
  );

  const send = useCallback((bizId: string, text: string) => run(bizId, text), [run]);
  const kickoff = useCallback((bizId: string, answers?: Record<string, string>) => run(bizId, 'Get started.', { hidden: true, instruction: KICKOFF, answers }), [run]);
  return { send, kickoff };
}
