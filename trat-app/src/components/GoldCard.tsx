import { useRef, useState } from 'react';
import { useLogo } from './Logo';

/**
 * The gold $TRAT business card. It tilts toward the cursor with a moving light sheen, and flips on click
 * (or Enter/Space). No card exists yet, so the number stays masked and the back says so.
 */
export function GoldCard({ holder, plan }: { holder: string; plan: string }) {
  const logo = useLogo();
  const ref = useRef<HTMLDivElement>(null);
  const [flipped, setFlipped] = useState(false);
  const [tilt, setTilt] = useState<{ rx: number; ry: number } | null>(null);
  const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const onMove = (e: React.PointerEvent) => {
    if (reduced || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    setTilt({ rx: (0.5 - y) * 16, ry: (x - 0.5) * (flipped ? -18 : 18) });
    ref.current.style.setProperty('--sx', `${(flipped ? 1 - x : x) * 100}%`);
    ref.current.style.setProperty('--sy', `${y * 100}%`);
  };
  const flip = () => {
    setTilt(null);
    setFlipped((f) => !f);
  };
  const transform = `rotateY(${(flipped ? 180 : 0) + (tilt?.ry ?? 0)}deg) rotateX(${tilt?.rx ?? 0}deg)`;
  const mark = logo ? `url(${logo.dark}) center/contain no-repeat` : undefined;

  return (
    <div className="cc-stage">
      <div
        ref={ref}
        className={`cc ${tilt ? 'tilting' : ''}`}
        style={{ transform }}
        role="button"
        tabIndex={0}
        aria-label={flipped ? 'Business card, back. Press to flip to the front.' : 'Business card. Press to flip.'}
        onPointerMove={onMove}
        onPointerLeave={() => setTilt(null)}
        onClick={flip}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            flip();
          }
        }}
      >
        <div className="cc-face flex flex-col justify-between p-6">
          <div className="cc-sheen" />
          <div className="relative flex items-start justify-between">
            <span className="flex items-center gap-px text-[22px] font-extrabold">
              <i aria-hidden style={{ width: 17, height: 25, background: mark }} />TRAT
            </span>
            <span className="cc-chip" />
          </div>
          <div className="relative text-[19px] font-medium tracking-[0.14em]">•••• •••• •••• ••••</div>
          <div className="relative flex items-end justify-between text-[11px] font-semibold uppercase tracking-[0.14em]">
            <span>Card holder<b className="block text-[15px] tracking-[0.1em]">{holder.toUpperCase()}</b></span>
            <span className="text-right">Plan<b className="block text-[15px] tracking-[0.1em]">{plan}</b></span>
          </div>
        </div>
        <div className="cc-face cc-back flex flex-col gap-4 py-6">
          <div className="cc-sheen" />
          <div className="relative h-11 bg-[#1b1407]" />
          <div className="relative mx-6 flex h-[38px] items-center justify-end rounded-md bg-[repeating-linear-gradient(-45deg,#f6ead0_0_6px,#efe0bd_6px_12px)] pr-3 font-semibold tracking-[0.2em]">•••</div>
          <p className="relative mx-6 m-0 text-[11px] leading-snug opacity-80">
            Preview of the $TRAT business card. No card has been issued: billing isn't connected in this prototype.
          </p>
        </div>
      </div>
    </div>
  );
}
