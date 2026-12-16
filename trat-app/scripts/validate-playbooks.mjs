// Checks every live business's playbook: required fields, references to blueprint steps, https links, honest wording.
import { readdirSync, readFileSync } from 'node:fs';
const liveDir = new URL('../src/data/businesses/', import.meta.url);
const files = readdirSync(liveDir).filter((f) => f.endsWith('.json')).map((f) => ({ dir: liveDir, f, live: true }));
const errs = [];
const err = (id, m) => errs.push(`${id}: ${m}`);
const urlOK = (u) => { try { return new URL(u).protocol === 'https:'; } catch { return false; } };

// Playbooks: every live business needs one, and every reference in it must resolve.
// Parked businesses may have draft playbooks in parked-blueprints/playbooks/; they get the same checks but are never loaded by the app.
const parkedDir = new URL('../parked-blueprints/', import.meta.url);
const parkedPbDir = new URL('../parked-blueprints/playbooks/', import.meta.url);
const parkedPb = readdirSync(parkedPbDir).filter((f) => f.endsWith('.json'));
for (const f of parkedPb) files.push({ dir: parkedDir, f, live: false, pbDir: parkedPbDir });
{
  const pbDir = new URL('../src/data/playbooks/', import.meta.url);
  const pbFiles = new Set(readdirSync(pbDir).filter((f) => f.endsWith('.json')));
for (const { dir, f, live, pbDir: draftDir } of files) {
    if (!live && !draftDir) continue;
    const biz = JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
    if (live && !pbFiles.has(f)) { err(biz.id ?? f, 'live business has no playbook in src/data/playbooks'); continue; }
    const pb = JSON.parse(readFileSync(new URL(f, draftDir ?? pbDir), 'utf8'));
    const stepIds = new Set((biz.steps ?? []).map((s) => s.id));
    const tids = new Set();
    if (!pb.intro || !Array.isArray(pb.tasks) || pb.tasks.length < 3) err(biz.id, 'playbook needs an intro and at least 3 tasks');
    for (const t of pb.tasks ?? []) {
      if (!/^[\w-]+$/.test(t.id ?? '')) err(biz.id, `playbook task id "${t.id}" must be letters, numbers, - or _`);
      if (tids.has(t.id)) err(biz.id, `duplicate playbook task ${t.id}`); tids.add(t.id);
      if (!t.title || !t.blurb || !t.focus) err(biz.id, `playbook task ${t.id} needs title, blurb and focus`);
      if (!['you', 'agent', 'both'].includes(t.who)) err(biz.id, `playbook task ${t.id} has bad who`);
      for (const sid of t.fromSteps ?? []) if (!stepIds.has(sid)) err(biz.id, `playbook task ${t.id} points to missing step ${sid}`);
      const aids = new Set();
      if (!t.actions?.length) err(biz.id, `playbook task ${t.id} has no actions`);
      for (const a of t.actions ?? []) {
        if (!/^[\w-]+$/.test(a.id ?? '')) err(biz.id, `action id "${a.id}" in ${t.id} is invalid`);
        if (aids.has(a.id)) err(biz.id, `duplicate action ${t.id}.${a.id}`); aids.add(a.id);
        if (!a.label) err(biz.id, `action ${t.id}.${a.id} needs a label`);
        if (a.kind === 'ai' && !a.instruction) err(biz.id, `ai action ${t.id}.${a.id} needs an instruction`);
        if (a.kind === 'link' && !urlOK(a.url ?? '')) err(biz.id, `link action ${t.id}.${a.id} needs an https url`);
        if (a.kind === 'locked' && !a.reason) err(biz.id, `locked action ${t.id}.${a.id} must say why`);
        if (!['ai', 'link', 'locked'].includes(a.kind)) err(biz.id, `action ${t.id}.${a.id} has bad kind`);
      }
    }
    // the agent may never be told to promise results, and must not be told to send or post anything
    const all = JSON.stringify(pb);
    if (/\b(guarantee|passive income|get rich|you will earn|earn \$)/i.test(all)) err(biz.id, 'playbook contains earnings or guarantee wording');
    if (/\b(send it for me|post it for me|publish it automatically|auto-?send)\b/i.test(all)) err(biz.id, 'playbook implies the agent sends or posts by itself');
  }
}

if (errs.length) { console.error('PLAYBOOK PROBLEMS:\n' + errs.map((e) => ' - ' + e).join('\n')); process.exit(1); }
console.log(`playbooks ok: ${files.filter((x) => x.live).length} live, ${parkedPb.length} parked drafts checked (drafts are not loaded by the app)`);
