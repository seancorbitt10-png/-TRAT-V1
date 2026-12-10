export type ActionKind = 'ai' | 'link' | 'locked';
export interface PlayAction {
  id: string;
  label: string;
  kind: ActionKind;
  /** ai: what the agent should do now. */
  instruction?: string;
  /** ai: when set, the answer is also saved under Saved work with this title. */
  saveAs?: string;
  /** link: https address opened in a new tab. */
  url?: string;
  /** locked: honest reason the action is not available yet. */
  reason?: string;
}
export interface PlayTask {
  id: string;
  title: string;
  who: 'you' | 'agent' | 'both';
  gate?: 'account' | 'billing' | 'approval' | 'info';
  blurb: string;
  /** Show these blueprint steps' directions to the agent and the person. */
  fromSteps?: string[];
  focus: string;
  actions: PlayAction[];
}
export interface Playbook {
  intro: string;
  tasks: PlayTask[];
}

// One playbook per business, matched by file name: data/playbooks/<business id>.json
const mods = import.meta.glob<{ default: Playbook }>('../data/playbooks/*.json', { eager: true });
const byId: Record<string, Playbook> = {};
for (const [path, m] of Object.entries(mods)) byId[path.split('/').pop()!.replace('.json', '')] = m.default;

export const getPlaybook = (id: string): Playbook | undefined => byId[id];
