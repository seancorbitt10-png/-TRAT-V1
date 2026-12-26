import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/** Pixels a second: slow enough to read a card as it goes by. */
const SPEED = 30;
/** How long the row rests after a hand has moved it, before it goes on by itself. */
const REST = 4000;
const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * The row of cards under the chart. When there are more than fit, it glides along by itself and comes round again, like
 * the row of companies in Apple's Stocks. It stands still under the pointer, while a finger or the keyboard is on it,
 * while `hold` is set, and always for people whose device asks for less motion. The second round of cards is only for
 * the eye: screen readers and the Tab key meet each card once.
 */
export function CardRow({ keys, card, move, hold, label, back, on, onStep }: {
  keys: string[];
  /** Draws one card. `copy` is true in the second round, whose cards must stay out of the Tab order. */
  card: (key: string, copy: boolean) => ReactNode;
  move: boolean;
  hold: boolean;
  label: string;
  /** Words for the two arrows. */
  back: [string, string];
  /** The card that should be in view. */
  on: string;
  /** What an arrow does: the key of the card to bring into view, or null to move on by one card. */
  onStep: (n: 1 | -1) => string | null;
}) {
  const box = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(false);
  const [still, setStill] = useState(calm);
  const looping = wide && move && !still;
  const rest = useRef(0);
  const over = useRef(false);
  const list = keys.join('|');

  useEffect(() => {
    const m = matchMedia('(prefers-reduced-motion: reduce)');
    const f = () => setStill(m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, []);

  /** How far one round of cards is, from the first card to its copy. Without copies: the width of the cards and one gap. */
  const round = useCallback(() => {
    const t = track.current;
    const first = t?.children[0] as HTMLElement | undefined;
    const last = t?.children[keys.length - 1] as HTMLElement | undefined;
    if (!t || !first || !last) return 0;
    return last.offsetLeft + last.offsetWidth - first.offsetLeft + (parseFloat(getComputedStyle(t).columnGap) || 0);
  }, [keys.length]);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => setWide(round() - 20 > el.clientWidth);
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [round, list]);

  useEffect(() => {
    const el = box.current;
    const t = track.current;
    if (!el || !t) return;
    if (!looping) { t.style.transform = ''; return; }
    let at = el.scrollLeft;
    let last = 0;
    let moved = true;
    let id = requestAnimationFrame(function tick(now) {
      id = requestAnimationFrame(tick);
      const dt = Math.min(now - last, 50);
      last = now;
      if (hold || over.current || now < rest.current || document.hidden || el.matches(':has(:focus-visible)')) {
        // Stands on a whole pixel, and starts again from wherever the person leaves it.
        if (moved) t.style.transform = '';
        moved = false;
        return;
      }
      const one = round();
      if (!one) return;
      if (!moved) at = el.scrollLeft;
      moved = true;
      at += (SPEED * dt) / 1000;
      if (at >= one) at -= one;
      // Browsers scroll in whole pixels, so the part left over is drawn by moving the cards.
      el.scrollLeft = Math.floor(at);
      t.style.transform = `translateX(${(Math.floor(at) - at).toFixed(2)}px)`;
    });
    return () => { cancelAnimationFrame(id); t.style.transform = ''; };
  }, [looping, hold, round]);

  const nudge = () => { rest.current = performance.now() + REST; };
  /** Scrolling by hand past either end comes round to the same cards on the other side. */
  const wrap = (dir: 1 | -1, need: number) => {
    const el = box.current;
    if (!el || !looping) return;
    const one = round();
    if (dir > 0 && el.scrollLeft + need > el.scrollWidth - el.clientWidth && el.scrollLeft >= one) el.scrollLeft -= one;
    if (dir < 0 && el.scrollLeft - need < 0) el.scrollLeft += one;
  };
  const show = (key: string, dir: 0 | 1 | -1) => {
    const el = box.current;
    const i = keys.indexOf(key);
    const c = track.current?.children[i] as HTMLElement | undefined;
    if (!el || !c) return;
    const one = looping ? round() : 0;
    const w = el.clientWidth;
    // The same card stands in both rounds: take the place that is nearest the way the arrow points.
    const spots = (one ? [c.offsetLeft - one, c.offsetLeft, c.offsetLeft + one] : [c.offsetLeft]).filter((x) => x >= 0 && x + c.offsetWidth <= el.scrollWidth);
    const seen = spots.some((x) => x >= el.scrollLeft - 1 && x + c.offsetWidth <= el.scrollLeft + w + 1);
    if (seen) return;
    const go = spots.map((x) => (x < el.scrollLeft ? x - 1 : x + c.offsetWidth - w + 1)).sort((a, b) => cost(a) - cost(b))[0];
    function cost(x: number) { const d = x - el!.scrollLeft; return Math.abs(d) + (dir && Math.sign(d) !== dir ? 1e5 : 0); }
    if (go !== undefined) el.scrollTo({ left: go, behavior: dir && !calm() ? 'smooth' : 'auto' });
  };
  const step = (n: 1 | -1) => {
    const el = box.current;
    const c = track.current?.children[0] as HTMLElement | undefined;
    if (!el || !c) return;
    nudge();
    const far = c.offsetWidth + (parseFloat(getComputedStyle(track.current!).columnGap) || 0);
    wrap(n, far);
    const key = onStep(n);
    if (key) show(key, n);
    else el.scrollBy({ left: n * far, behavior: calm() ? 'auto' : 'smooth' });
  };

  // The business the message bar talks to starts in view.
  useEffect(() => { show(on, 0); }, [on, list, wide]);

  return (
    <div className="relative mt-[5px] flex items-center gap-1 lg:gap-0 lg:pl-[33px] lg:pr-[20px]">
      <Arrow side="left" label={back[0]} onClick={() => step(-1)} />
      <div
        ref={box}
        className="card-row scroll-none relative -my-3 min-w-0 flex-1 overflow-x-auto px-px py-3"
        role="group"
        aria-label={label}
        data-moving={looping || undefined}
        // "Over" and not "enter": when the row appears under a pointer that was already there, React sends no "enter".
        onPointerOver={(e) => { if (e.pointerType === 'mouse') over.current = true; }}
        onPointerLeave={() => { over.current = false; }}
        onPointerDown={nudge}
        onTouchStart={() => { rest.current = Infinity; }}
        onTouchEnd={nudge}
        onTouchCancel={nudge}
        onWheel={nudge}
      >
        <div ref={track} className="relative grid w-full grid-flow-col auto-cols-[232px] gap-4 lg:auto-cols-[max(205px,calc((100%-48px)/4))] 2xl:auto-cols-[calc((100%-64px)/5)]">
          {keys.map((k) => card(k, false))}
          {looping && keys.map((k) => card(k, true))}
        </div>
      </div>
      <Arrow side="right" label={back[1]} onClick={() => step(1)} />
    </div>
  );
}

function Arrow({ side, label, onClick }: { side: 'left' | 'right'; label: string; onClick: () => void }) {
  const I = side === 'left' ? ChevronLeft : ChevronRight;
  return <button type="button" className={`hidden h-[60px] w-[22px] flex-none lg:grid cursor-pointer place-items-center rounded-lg border-0 bg-transparent p-0 text-fg hover:text-purple-text ${side === 'left' ? 'lg:absolute lg:left-[-18px] lg:top-[26px]' : 'lg:absolute lg:right-[-7px] lg:top-[26px]'}`} aria-label={label} onClick={onClick}><I size={42} strokeWidth={2.4} className="flex-none" aria-hidden /></button>;
}
