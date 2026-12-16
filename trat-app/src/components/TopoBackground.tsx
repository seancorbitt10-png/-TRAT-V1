import { useEffect, useRef } from 'react';
import bg from '../assets/bg.webp';

/**
 * The topographic map behind the app. On load it finds the separate "layers" between the contour lines
 * (flood fill on a small copy of the image). The layer under the cursor rises a few pixels, casts a soft
 * shadow and its lines turn faintly gold, then settles back when the cursor leaves it.
 * Very large or very dense areas lift a local patch around the cursor instead.
 */
export function TopoBackground() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const img = new Image();
    img.src = bg;

    let W = 0, H = 0, dpr = 1, k = 1, ox = 0, oy = 0;
    let base: HTMLCanvasElement | null = null;
    let GW = 0, GH = 0;
    let labels: Int32Array | null = null;
    let area: number[] = [];
    let ok = false;
    const cache = new Map<string, { L: HTMLCanvasElement; S: HTMLCanvasElement }>();
    let layers: { key: string; v: number }[] = [];
    let hoverKey: string | null = null;
    let raf = 0;
    let alive = true;

    const canvas = (w: number, h: number) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return c;
    };

    function analyze() {
      GW = 420;
      GH = Math.round((img.naturalHeight * GW) / img.naturalWidth);
      const c = canvas(GW, GH);
      const x = c.getContext('2d', { willReadFrequently: true })!;
      x.drawImage(img, 0, 0, GW, GH);
      let d: Uint8ClampedArray;
      try {
        d = x.getImageData(0, 0, GW, GH).data;
      } catch {
        return false;
      }
      const N = GW * GH;
      const lum = new Float32Array(N);
      let sum = 0, sq = 0;
      for (let i = 0; i < N; i++) {
        const v = 0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2];
        lum[i] = v;
        sum += v;
        sq += v * v;
      }
      const mean = sum / N;
      const sd = Math.sqrt(sq / N - mean * mean);
      // Try progressively stronger line detection until no single region swallows the map.
      for (const [kk, dil] of [[0.55, 1], [0.35, 1], [0.35, 2], [0.2, 2]]) {
        const T = mean + kk * sd;
        const wall = new Uint8Array(N);
        for (let y = 0; y < GH; y++)
          for (let xx = 0; xx < GW; xx++) {
            if (lum[y * GW + xx] <= T) continue;
            for (let dy = -dil; dy <= dil; dy++)
              for (let dx = -dil; dx <= dil; dx++) {
                const X = xx + dx, Y = y + dy;
                if (X >= 0 && Y >= 0 && X < GW && Y < GH) wall[Y * GW + X] = 1;
              }
          }
        const lab = new Int32Array(N).fill(-1);
        const ar: number[] = [];
        let id = 0;
        const st: number[] = [];
        for (let i = 0; i < N; i++) {
          if (wall[i] || lab[i] >= 0) continue;
          let a = 0;
          st.push(i);
          lab[i] = id;
          while (st.length) {
            const p = st.pop()!;
            a++;
            const px = p % GW, py = (p - px) / GW;
            if (px > 0 && !wall[p - 1] && lab[p - 1] < 0) { lab[p - 1] = id; st.push(p - 1); }
            if (px < GW - 1 && !wall[p + 1] && lab[p + 1] < 0) { lab[p + 1] = id; st.push(p + 1); }
            if (py > 0 && !wall[p - GW] && lab[p - GW] < 0) { lab[p - GW] = id; st.push(p - GW); }
            if (py < GH - 1 && !wall[p + GW] && lab[p + GW] < 0) { lab[p + GW] = id; st.push(p + GW); }
          }
          ar.push(a);
          id++;
        }
        labels = lab;
        area = ar;
        if (Math.max(...ar) / N < 0.22) break;
      }
      // Give line pixels to a neighbouring layer so a layer's own contour lines lift with it.
      const L = labels!;
      for (let pass = 0; pass < 6; pass++) {
        let ch = 0;
        for (let i = 0; i < N; i++) {
          if (L[i] >= 0) continue;
          const px = i % GW;
          const n =
            px > 0 && L[i - 1] >= 0 ? L[i - 1]
            : px < GW - 1 && L[i + 1] >= 0 ? L[i + 1]
            : i >= GW && L[i - GW] >= 0 ? L[i - GW]
            : i < N - GW && L[i + GW] >= 0 ? L[i + GW]
            : -1;
          if (n >= 0) { L[i] = n; ch++; }
        }
        if (!ch) break;
      }
      return true;
    }

    function resize() {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = window.innerWidth;
      H = window.innerHeight;
      cv!.width = W * dpr;
      cv!.height = H * dpr;
      if (!img.naturalWidth) return;
      k = Math.max(W / img.naturalWidth, H / img.naturalHeight) * 1.04;
      ox = (W - img.naturalWidth * k) / 2;
      oy = (H - img.naturalHeight * k) / 2;
      base = canvas(cv!.width, cv!.height);
      const b = base.getContext('2d')!;
      b.setTransform(dpr, 0, 0, dpr, 0, 0);
      b.drawImage(img, ox, oy, img.naturalWidth * k, img.naturalHeight * k);
      cache.clear();
      layers = [];
      hoverKey = null;
      draw();
    }

    function buildLayer(key: string, cells: [number, number][]) {
      const m = canvas(GW, GH);
      const mx = m.getContext('2d')!;
      const id = mx.createImageData(GW, GH);
      for (const [i, a] of cells) id.data[i * 4 + 3] = a;
      mx.putImageData(id, 0, 0);
      const iw = img.naturalWidth * k, ih = img.naturalHeight * k;
      const Lc = canvas(cv!.width, cv!.height);
      const l = Lc.getContext('2d')!;
      l.setTransform(dpr, 0, 0, dpr, 0, 0);
      l.drawImage(m, ox, oy, iw, ih);
      l.globalCompositeOperation = 'source-in';
      l.fillStyle = '#030303';
      l.fillRect(0, 0, W, H);
      l.globalCompositeOperation = 'lighter';
      l.filter = 'brightness(2.1) sepia(.7) saturate(1.7) hue-rotate(-6deg)';
      l.drawImage(img, ox, oy, iw, ih);
      l.filter = 'none';
      l.globalCompositeOperation = 'destination-in';
      l.drawImage(m, ox, oy, iw, ih);
      const Sc = canvas(cv!.width, cv!.height);
      const s = Sc.getContext('2d')!;
      s.setTransform(dpr, 0, 0, dpr, 0, 0);
      s.filter = 'blur(10px)';
      s.drawImage(m, ox, oy, iw, ih);
      s.filter = 'none';
      s.globalCompositeOperation = 'source-in';
      s.fillStyle = 'rgba(0,0,0,.95)';
      s.fillRect(0, 0, W, H);
      cache.set(key, { L: Lc, S: Sc });
      if (cache.size > 24) cache.delete(cache.keys().next().value!);
    }

    function layerAt(cx: number, cy: number): string | null {
      if (!labels) return null;
      const gx = Math.floor((((cx - ox) / k) * GW) / img.naturalWidth);
      const gy = Math.floor((((cy - oy) / k) * GH) / img.naturalHeight);
      if (gx < 0 || gy < 0 || gx >= GW || gy >= GH) return null;
      const id = labels[gy * GW + gx];
      if (id < 0) return null;
      const N = GW * GH, a = area[id];
      if (a >= 40 && a <= N * 0.05) {
        const key = 'r' + id;
        if (!cache.has(key)) {
          const cells: [number, number][] = [];
          for (let i = 0; i < N; i++) if (labels[i] === id) cells.push([i, 255]);
          buildLayer(key, cells);
        }
        return key;
      }
      const R = a < 40 ? 14 : 34;
      const qx = Math.round(gx / 8) * 8, qy = Math.round(gy / 8) * 8;
      const key = `p${id}:${qx},${qy}`;
      if (!cache.has(key)) {
        const cells: [number, number][] = [];
        for (let y = Math.max(0, qy - R); y < Math.min(GH, qy + R); y++)
          for (let x = Math.max(0, qx - R); x < Math.min(GW, qx + R); x++) {
            const dd = Math.hypot(x - qx, y - qy) / R;
            if (dd >= 1) continue;
            const i = y * GW + x;
            if (a >= 40 && labels[i] !== id) continue;
            cells.push([i, Math.round(255 * Math.min(1, (1 - dd) * 2.2))]);
          }
        buildLayer(key, cells);
      }
      return key;
    }

    function draw() {
      ctx!.setTransform(1, 0, 0, 1, 0, 0);
      ctx!.clearRect(0, 0, cv!.width, cv!.height);
      if (base) ctx!.drawImage(base, 0, 0);
      for (const ly of layers) {
        const o = cache.get(ly.key);
        if (!o || ly.v < 0.002) continue;
        ctx!.globalAlpha = ly.v * 0.9;
        ctx!.drawImage(o.S, 0, 5 * dpr * ly.v);
        ctx!.globalAlpha = Math.min(1, ly.v * 1.4);
        ctx!.drawImage(o.L, 0, -8 * dpr * ly.v);
        ctx!.globalAlpha = 1;
      }
    }

    function tick() {
      raf = 0;
      let moving = false;
      for (const ly of layers) {
        const t = ly.key === hoverKey ? 1 : 0;
        ly.v += (t - ly.v) * (reduced ? 1 : 0.14);
        if (Math.abs(t - ly.v) > 0.003) moving = true;
        else ly.v = t;
      }
      layers = layers.filter((l) => l.v > 0 || l.key === hoverKey);
      draw();
      if (moving) raf = requestAnimationFrame(tick);
    }
    const kick = () => { if (!raf) raf = requestAnimationFrame(tick); };

    const onMove = (e: PointerEvent) => {
      if (!ok || document.documentElement.dataset.depth === 'off') return;
      const key = layerAt(e.clientX, e.clientY);
      if (key === hoverKey) return;
      hoverKey = key;
      if (key && !layers.find((l) => l.key === key)) layers.push({ key, v: 0 });
      kick();
    };
    const onLeave = () => { hoverKey = null; kick(); };
    let t: number | undefined;
    const onResize = () => { clearTimeout(t); t = window.setTimeout(resize, 150); };

    img.onload = () => { if (!alive) return; ok = analyze(); resize(); };
    window.addEventListener('resize', onResize);
    window.addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('mouseleave', onLeave);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('mouseleave', onLeave);
    };
  }, []);

  return (
    <>
      <canvas ref={ref} className="app-bg" aria-hidden />
      <div className="app-shade" aria-hidden />
    </>
  );
}
