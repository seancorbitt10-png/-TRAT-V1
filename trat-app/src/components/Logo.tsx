import { useEffect, useId, useState } from 'react';
import logoSrc from '../assets/logo.webp';

// The logo file is a gold "$" on a black square. Make the black transparent and crop to the glyph once,
// then share the result with every <Logo /> and the card mark.
let cached: { gold: string; dark: string } | null = null;
let pending: Promise<{ gold: string; dark: string } | null> | null = null;

function process(): Promise<{ gold: string; dark: string } | null> {
  if (cached) return Promise.resolve(cached);
  if (pending) return pending;
  pending = new Promise((resolve) => {
    const im = new Image();
    im.onload = () => {
      const w = im.naturalWidth, h = im.naturalHeight;
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const x = c.getContext('2d', { willReadFrequently: true })!;
      x.drawImage(im, 0, 0);
      let d: ImageData;
      try {
        d = x.getImageData(0, 0, w, h);
      } catch {
        return resolve(null);
      }
      const p = d.data;
      let x0 = w, y0 = h, x1 = 0, y1 = 0;
      for (let i = 0; i < w * h; i++) {
        const m = Math.max(p[i * 4], p[i * 4 + 1], p[i * 4 + 2]);
        const a = Math.max(0, Math.min(1, (m - 28) / 150));
        if (a > 0) {
          const s = 255 / m;
          p[i * 4] = Math.min(255, p[i * 4] * s);
          p[i * 4 + 1] = Math.min(255, p[i * 4 + 1] * s);
          p[i * 4 + 2] = Math.min(255, p[i * 4 + 2] * s);
        }
        p[i * 4 + 3] = Math.round(a * 255);
        if (a > 0.3) {
          const px = i % w, py = (i - px) / w;
          if (px < x0) x0 = px;
          if (px > x1) x1 = px;
          if (py < y0) y0 = py;
          if (py > y1) y1 = py;
        }
      }
      x.putImageData(d, 0, 0);
      const cw = x1 - x0 + 5, ch = y1 - y0 + 5;
      const make = (dark: boolean) => {
        const o = document.createElement('canvas');
        o.width = cw;
        o.height = ch;
        const ox = o.getContext('2d')!;
        ox.drawImage(c, x0 - 2, y0 - 2, cw, ch, 0, 0, cw, ch);
        if (dark) {
          ox.globalCompositeOperation = 'source-in';
          ox.fillStyle = '#1b1407';
          ox.fillRect(0, 0, cw, ch);
        }
        return o.toDataURL('image/png');
      };
      cached = { gold: make(false), dark: make(true) };
      resolve(cached);
    };
    im.onerror = () => resolve(null);
    im.src = logoSrc;
  });
  return pending;
}

export function useLogo() {
  const [l, setL] = useState(cached);
  useEffect(() => {
    if (!cached) void process().then((r) => r && setL(r));
  }, []);
  return l;
}

/** TRAT in the logo's own letters (Lexend, extra bold), drawn as a shape so the app does not have to load that font. */
const WORD = { w: 2819, h: 700, em: 1000, d: 'M243 700V171H31V0H660V171H441V700ZM784 700V0H1107Q1178 0 1234 29Q1290 58 1321 108Q1353 158 1353 223Q1353 293 1321 347Q1290 401 1234 432Q1178 462 1107 462H970V700ZM1159 700 981 384 1184 359 1382 700ZM970 320H1080Q1106 320 1124 309Q1141 299 1150 281Q1160 262 1160 237Q1160 213 1150 195Q1140 178 1121 169Q1101 159 1072 159H970ZM1404 700 1683 0H1843L2120 700H1923L1803 375Q1793 348 1785 325Q1777 302 1770 280Q1763 258 1757 235Q1750 212 1745 185L1777 184Q1771 213 1764 236Q1758 259 1751 280Q1744 301 1735 324Q1727 347 1717 375L1597 700ZM1540 584 1599 444H1923L1978 584ZM2361 700V171H2149V0H2778V171H2559V700Z' };

/** The gold "$" mark followed by TRAT, exactly as Sean set it. It is made for a dark ground, so it always sits on pine. */
export function Logo({ size = 30 }: { size?: number }) {
  const l = useLogo();
  const id = useId();
  const k = size / WORD.em;
  return (
    <span className="inline-flex items-center leading-none" role="img" aria-label="$TRAT">
      <span aria-hidden style={{ width: size * 0.7, height: size * 1.15, background: l ? `url(${l.gold}) center/contain no-repeat` : undefined }} />
      <svg aria-hidden width={WORD.w * k} height={WORD.h * k} viewBox={`0 0 ${WORD.w} ${WORD.h}`}>
        <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#f3d295" /><stop offset="1" stopColor="#e5bc75" /></linearGradient></defs>
        <path d={WORD.d} fill={`url(#${id})`} />
      </svg>
    </span>
  );
}
