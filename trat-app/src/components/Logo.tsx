import { useEffect, useState } from 'react';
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

/** The "$" mark followed by TRAT. */
export function Logo({ size = 30 }: { size?: number }) {
  const l = useLogo();
  return (
    <span className="inline-flex items-center leading-none" aria-label="$TRAT">
      <span
        aria-hidden
        style={{ width: size * 0.7, height: size * 1.15, background: l ? `url(${l.gold}) center/contain no-repeat` : undefined, filter: 'drop-shadow(0 0 10px rgba(243,210,149,.25))' }}
      />
      <span aria-hidden className="gold-text font-extrabold tracking-[0.01em]" style={{ fontSize: size }}>TRAT</span>
    </span>
  );
}
