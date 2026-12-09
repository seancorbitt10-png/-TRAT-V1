import { useEffect, useRef, useState } from 'react';
import { CreditCard, ExternalLink, Info, KeyRound, MessageCircleQuestion, ShieldCheck, Check } from 'lucide-react';
import type { Business, Gate, Step } from '../types';
import { useApp } from '../lib/store';
import { GATE_LABEL, GATE_WHY } from '../lib/run';

const GATE_ICON = { account: KeyRound, billing: CreditCard, approval: ShieldCheck, info: Info } as const satisfies Record<Gate, unknown>;

/** Ask the chat bar to take focus. The bar listens for this. */
export const focusChat = () => window.dispatchEvent(new Event('trat:focus-chat'));

/** A real "I did it" never comes within this long of the card appearing. Clicks sooner than this are accidents, such as a double click landing on the next step. */
export const ACCIDENTAL_CLICK_MS = 800;

/**
 * The card a person sees when the agent has stopped and needs them.
 * One step, in plain lines, with why it needs them, where to go, and a way to ask for help.
 * Passwords, card numbers and tokens are never typed here: people enter those on the platform's own site.
 */
export function Handoff({ biz, step, position, total }: { biz: Business; step: Step; position: number; total: number }) {
  const { completeStep, setDraft } = useApp();
  const [ticked, setTicked] = useState<number[]>([]);
  // The parent gives this card key={step.id}, so every step gets a fresh card, fresh ticks and a fresh clock.
  const [shownAt] = useState(() => Date.now());

  // Bring the new step into view and tell screen readers about it. Skipped while the person is typing,
  // so a step finishing in the background never pulls them out of the chat box.
  const card = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const a = document.activeElement;
    if (a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement) return;
    card.current?.scrollIntoView({ block: 'start' });
    heading.current?.focus({ preventScroll: true });
  }, []);

  const gate = step.gate ?? 'info';
  const Icon = GATE_ICON[gate];
  const why = step.why ?? GATE_WHY[gate];
  const toggle = (i: number) => setTicked((t) => (t.includes(i) ? t.filter((x) => x !== i) : [...t, i]));

  return (
    <section
      ref={card}
      className="glass scroll-mt-2 p-6 sm:p-8"
      aria-labelledby={`handoff-${step.id}`}
      style={{ borderColor: 'color-mix(in srgb, var(--pos) 55%, var(--line))' }}
    >
      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-muted">
        <span className="rounded-full border border-line px-2.5 py-1 text-fg">{biz.name}</span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-fg"><Icon size={13} aria-hidden /> {GATE_LABEL[gate]}</span>
        <span className="rounded-full border border-line px-2.5 py-1">About {step.minutes} min</span>
        <span className="rounded-full border border-line px-2.5 py-1">Step {position} of {total}</span>
      </div>

      <h2 ref={heading} tabIndex={-1} id={`handoff-${step.id}`} className="mt-4 text-[clamp(24px,3vw,34px)] leading-tight outline-none">Your turn: {step.title}</h2>
      <p className="mt-2 max-w-[62ch] text-muted"><span className="font-bold text-fg">Why we need you:</span> {why}</p>

      <ol className="m-0 mt-6 flex list-none flex-col gap-2 p-0">
        {step.instructions.map((line, i) => {
          const on = ticked.includes(i);
          return (
            <li key={i}>
              <label className="tile flex cursor-pointer items-start gap-4 p-4">
                <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-[var(--fg)]" checked={on} onChange={() => toggle(i)} aria-label={`Line ${i + 1}: ${line}`} />
                <span className={`min-w-0 flex-1 text-[17px] leading-snug ${on ? 'text-muted line-through' : ''}`}>
                  <span className="mr-2 font-bold text-faint tabular-nums">{i + 1}.</span>{line}
                </span>
                {on && <Check size={18} className="mt-0.5 shrink-0 text-pos" aria-hidden />}
              </label>
            </li>
          );
        })}
      </ol>
      <p className="m-0 mt-2 text-sm text-faint" aria-live="polite">{ticked.length} of {step.instructions.length} lines ticked. Ticking is just for you.</p>

      {step.link && (
        <a className="btn mt-5" href={step.link.url} target="_blank" rel="noreferrer noopener">{step.link.label} <ExternalLink size={14} aria-hidden /></a>
      )}

      <p className="m-0 mt-5"><span className="font-bold">Done when:</span> <span className="text-muted">{step.doneWhen}</span></p>
      {step.note && (
        <p className="m-0 mt-3 flex gap-2 rounded-2xl border border-line p-3 text-sm text-muted"><Info size={16} className="mt-0.5 shrink-0" aria-hidden /> <span>{step.note}</span></p>
      )}
      {(gate === 'account' || gate === 'billing') && (
        <p className="m-0 mt-3 text-sm text-muted">Enter passwords and card details only on the platform's own website. $TRAT never asks for them, and please don't type them in the chat.</p>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button
          className="btn btn-primary"
          onClick={() => {
            if (Date.now() - shownAt < ACCIDENTAL_CLICK_MS) return;
            completeStep(biz.id, step.id);
          }}
        >
          I did it, continue
        </button>
        <button
          className="btn"
          onClick={() => {
            setDraft(`I'm stuck on "${step.title}": `);
            focusChat();
          }}
        >
          <MessageCircleQuestion size={16} aria-hidden /> I'm stuck, ask the agent
        </button>
      </div>
    </section>
  );
}
