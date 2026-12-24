import { useMemo } from 'react';

/**
 * The engraved rosette on banknotes and share certificates, drawn from a business's own name, so every business has a
 * pattern of its own. Decoration only: it says nothing a reader has to know.
 */
function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
function curves(seed: string, rings: number): string[] {
  const h = hash(seed);
  const petals = 6 + (h % 7);
  const inner = 11 + ((h >> 4) % 9);
  const depth = 0.16 + ((h >> 9) % 10) / 70;
  const twist = ((h >> 14) % 12) / 12;
  return Array.from({ length: rings }, (_, r) => {
    const t = r / rings;
    const N = 240;
    let d = '';
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2;
      const wave = Math.sin(petals * a + t * Math.PI * 2 * (1 + twist)) * depth + Math.sin(inner * a - t * Math.PI * 3) * depth * 0.32;
      const R = 96 * (0.44 + 0.56 * (1 - t * 0.72)) * (1 - depth * 0.9 + wave);
      d += (i ? 'L' : 'M') + (100 + R * Math.cos(a)).toFixed(1) + ' ' + (100 + R * Math.sin(a)).toFixed(1);
    }
    return d + 'Z';
  });
}
export function Rosette({ seed, className = '', rings = 14, weight = 0.55 }: { seed: string; className?: string; rings?: number; weight?: number }) {
  const paths = useMemo(() => curves(seed, rings), [seed, rings]);
  return (
    <svg viewBox="0 0 200 200" className={`engrave ${className}`} aria-hidden focusable="false">
      {paths.map((d, i) => <path key={i} d={d} fill="none" stroke="currentColor" strokeWidth={weight} vectorEffect="non-scaling-stroke" />)}
    </svg>
  );
}
