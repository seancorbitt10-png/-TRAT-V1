import { Target } from 'lucide-react';
import type { Business } from '../types';
import { range } from '../lib/businesses';

/** What the work asks of you. Time and requirements only. No income figures, on purpose. */
export function WhatItTakes({ b }: { b: Business }) {
  return (
    <section className="glass p-7" aria-labelledby="wit-title">
      <h2 id="wit-title" className="flex items-center gap-2 text-xl"><Target size={20} aria-hidden /> What it takes</h2>
      <ul className="m-0 mt-3 flex list-disc flex-col gap-1.5 pl-5 text-muted">
        <li>Plan on about {range(b.userHoursPerWeek)} hours a week from you once you have clients.</li>
        {b.whatItTakes.needs.map((n) => <li key={n}>{n}</li>)}
      </ul>
    </section>
  );
}
