'use client';

import React, { useEffect, useRef } from 'react';

function createPrng(seed: number) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function paintWatercolorBlob(
  c: CanvasRenderingContext2D,
  rnd: () => number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rgb: string,
  al: number,
  layers: number,
  rough: number,
  dpr: number
) {
  for (let l = 0; l < layers; l++) {
    const n = 22;
    const pts: [number, number][] = [];
    const j = (rnd() - 0.5) * rx * 0.08;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283;
      const r = 1 + (rnd() - 0.5) * rough;
      pts.push([
        cx + j + Math.cos(a) * rx * r * (0.92 + l * 0.03),
        cy + Math.sin(a) * ry * r * (0.92 + l * 0.03),
      ]);
    }
    c.beginPath();
    for (let k = 0; k < n; k++) {
      const p = pts[k];
      const q = pts[(k + 1) % n];
      const mx = (p[0] + q[0]) / 2;
      const my = (p[1] + q[1]) / 2;
      if (k === 0) c.moveTo(mx, my);
      else c.quadraticCurveTo(p[0], p[1], mx, my);
    }
    c.closePath();
    c.fillStyle = `rgba(${rgb},${al})`;
    c.fill();
    if (l === layers - 1) {
      c.strokeStyle = `rgba(${rgb},${al * 1.5})`;
      c.lineWidth = 1.1 * dpr;
      c.stroke();
    }
  }
}

interface SeedSprite {
  c: HTMLCanvasElement;
  ax: number;
  ay: number;
}

interface FloatingSeed {
  x: number;
  y: number;
  s: number;
  ph: number;
  sp: number;
  v: number;
  a: number;
  vx: number;
}

/**
 * Sunlit-amber adaptation of the Appooppan Thaadi Watercolor Panorama:
 * layered golden ridges, morning mist, bank silhouettes, rippling amber water
 * reflections, reeds/lily pads, paper grain, and ink-and-wash drifting seeds.
 */
export function SunlitWatercolorBackdrop() {
  const bgRef = useRef<HTMLCanvasElement>(null);
  const fgRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const bg = bgRef.current;
    const fg = fgRef.current;
    if (!bg || !fg) return;

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let W = 0;
    let H = 0;
    let D = 1;
    let HZ = 0;
    let seeds: FloatingSeed[] = [];
    let sprites: SeedSprite[] = [];
    let rafId = 0;
    let last = 0;
    let resizeTimer: ReturnType<typeof setTimeout> | null = null;
    let lastViewW = window.innerWidth;
    let lastViewH = window.innerHeight;

    const paint = (): boolean => {
      // Cap backdrop at 1x DPR for fast paint & low GPU fill-rate
      D = 1;
      W = Math.floor(window.innerWidth * D);
      H = Math.floor(window.innerHeight * D);
      if (W < 2 || H < 2) return false;
      bg.width = fg.width = W;
      bg.height = fg.height = H;
      HZ = Math.floor(H * 0.62);
      if (HZ < 1) return false;

      const rnd = createPrng(2026);
      const S = document.createElement('canvas');
      S.width = W;
      S.height = H;
      const c = S.getContext('2d');
      if (!c) return false;

      // Sunlit amber-gold watercolor sky & paper base
      c.fillStyle = '#FFE48F';
      c.fillRect(0, 0, W, H);
      const sg = c.createLinearGradient(0, 0, 0, HZ);
      sg.addColorStop(0, '#FFD23F');
      sg.addColorStop(0.55, '#FFE27A');
      sg.addColorStop(1, '#FFF1B8');
      c.fillStyle = sg;
      c.fillRect(0, 0, W, HZ);

      for (let i = 0; i < 12; i++) {
        paintWatercolorBlob(
          c,
          rnd,
          rnd() * W,
          rnd() * HZ * 0.72,
          W * (0.08 + rnd() * 0.16),
          H * (0.04 + rnd() * 0.07),
          rnd() < 0.5 ? '234,120,40' : '255,244,195',
          0.055,
          4,
          0.65,
          D
        );
      }

      // Warm morning sun glow
      const sx = W * 0.68;
      const sy = H * 0.25;
      const sgr = c.createRadialGradient(sx, sy, 0, sx, sy, H * 0.24);
      sgr.addColorStop(0, 'rgba(255,252,232,0.85)');
      sgr.addColorStop(0.45, 'rgba(255,236,160,0.42)');
      sgr.addColorStop(1, 'rgba(255,220,120,0)');
      c.fillStyle = sgr;
      c.fillRect(sx - H * 0.28, sy - H * 0.28, H * 0.56, H * 0.56);

      // Soft atmospheric ridges & warm cream mist
      const ridge = (yb: number, amp: number, rgb: string, al: number, fr: number) => {
        const ph = [rnd() * 9, rnd() * 9, rnd() * 9];
        for (let p = 0; p < 3; p++) {
          c.beginPath();
          c.moveTo(0, HZ);
          for (let x = 0; x <= W; x += 6 * D) {
            const y =
              yb -
              amp *
                (0.5 + 0.5 * Math.sin((x / W) * fr + ph[0])) *
                (0.6 + 0.4 * Math.sin((x / W) * fr * 2.3 + ph[1])) -
              Math.abs(Math.sin((x * 0.07) / D + ph[2])) * amp * 0.12 * (0.4 + rnd() * 0.6) -
              p * 2 * D;
            c.lineTo(x, y);
          }
          c.lineTo(W, HZ);
          c.closePath();
          const g = c.createLinearGradient(0, yb - amp, 0, HZ);
          g.addColorStop(0, `rgba(${rgb},${al})`);
          g.addColorStop(1, `rgba(${rgb},${al * 0.14})`);
          c.fillStyle = g;
          c.fill();
        }
      };

      const mist = (y: number, h: number, al: number) => {
        const g = c.createLinearGradient(0, y - h, 0, y + h);
        g.addColorStop(0, 'rgba(255,248,220,0)');
        g.addColorStop(0.5, `rgba(255,248,220,${al})`);
        g.addColorStop(1, 'rgba(255,248,220,0)');
        c.fillStyle = g;
        c.fillRect(0, y - h, W, h * 2);
      };

      ridge(HZ - H * 0.02, H * 0.28, '198,142,64', 0.24, 7);
      mist(HZ - H * 0.1, H * 0.07, 0.42);
      ridge(HZ - H * 0.005, H * 0.2, '168,112,46', 0.28, 9);
      mist(HZ - H * 0.05, H * 0.05, 0.38);
      ridge(HZ, H * 0.13, '134,82,34', 0.3, 12);
      mist(HZ - H * 0.01, H * 0.03, 0.48);

      // Distant bank trees along left & right edges
      const trees: { d: number; x: number; base: number }[] = [];
      for (let t = 0; t < 36; t++) {
        const d = Math.pow(rnd(), 0.8);
        const left = rnd() < 0.5;
        let xf = rnd() * 0.28;
        if (d < 0.22 && rnd() < 0.35) xf = 0.28 + rnd() * 0.44;
        trees.push({ d, x: (left ? xf : 1 - xf) * W, base: HZ + d * H * 0.03 });
      }
      trees.sort((a, b) => a.d - b.d);

      trees.forEach((T) => {
        const th = H * (0.15 + T.d * 0.44);
        const tw = D * (2.8 + T.d * 11);
        const dark = T.d > 0.55;
        const col = dark ? '110,72,30' : '152,108,48';
        const steps = 12;
        const pts: [number, number, number][] = [];
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          pts.push([
            T.x + Math.sin(u * 5 + T.x) * tw * 0.4 + (rnd() - 0.5) * tw * 0.15,
            T.base - th * u,
            tw * (1 - 0.55 * u),
          ]);
        }
        c.beginPath();
        for (let a = 0; a <= steps; a++) c.lineTo(pts[a][0] - pts[a][2] / 2, pts[a][1]);
        for (let b = steps; b >= 0; b--) c.lineTo(pts[b][0] + pts[b][2] / 2, pts[b][1]);
        c.closePath();
        c.fillStyle = `rgba(${col},${0.2 + T.d * 0.22})`;
        c.fill();

        const n = 5 + Math.floor(rnd() * 5);
        for (let j = 0; j < n; j++) {
          const ty = 0.42 + 0.58 * (j / n);
          const g = rnd() < 0.2 ? '218,166,64' : dark ? '118,98,42' : '156,134,58';
          paintWatercolorBlob(
            c,
            rnd,
            T.x + (rnd() - 0.5) * tw * 7.5,
            T.base - th * ty,
            tw * (2.6 + rnd() * 4),
            tw * (1.8 + rnd() * 2.8),
            g,
            0.075 + T.d * 0.03,
            3,
            0.55,
            D
          );
        }
      });
      mist(HZ - H * 0.005, H * 0.03, 0.42);

      // Compose with sunlit golden water reflections
      const b = bg.getContext('2d');
      if (!b) return false;
      const wg = b.createLinearGradient(0, HZ, 0, H);
      wg.addColorStop(0, '#FCE398');
      wg.addColorStop(0.5, '#F5BD42');
      wg.addColorStop(1, '#EAA024');
      b.fillStyle = wg;
      b.fillRect(0, 0, W, H);
      b.drawImage(S, 0, 0, W, HZ, 0, 0, W, HZ);

      const span = H - HZ;
      for (let y = HZ; y < H; y += 3) {
        const dd = y - HZ;
        const srcY = Math.max(0, Math.floor(HZ - dd * 0.9 - 2));
        const dx = Math.sin((dd * 0.11) / D + rnd() * 0.25) * (1 + (dd / H) * 6.5) * D;
        b.globalAlpha = 0.52 * (1 - (dd / span) * 0.55);
        b.drawImage(S, 0, srcY, W, 1, dx, y, W, 3);
      }
      b.globalAlpha = 1;

      for (let s = 0; s < 140; s++) {
        const yy = HZ + Math.pow(rnd(), 1.4) * span;
        const len = W * (0.04 + rnd() * 0.22);
        b.fillStyle = rnd() < 0.5 ? 'rgba(255,250,225,0.22)' : 'rgba(138,76,20,0.06)';
        b.fillRect(rnd() * W, yy, len, (1 + rnd() * 2.2) * D);
      }
      for (let k = 0; k < 75; k++) {
        const ky = HZ + rnd() * span;
        const kw = (8 + rnd() * 38 * (1 + (ky - HZ) / span)) * D;
        b.fillStyle = `rgba(255,244,190,${0.14 + rnd() * 0.26})`;
        b.fillRect(sx - kw / 2 + (rnd() - 0.5) * kw * 0.7, ky, kw, (1 + rnd() * 1.8) * D);
      }

      b.strokeStyle = 'rgba(255,252,236,0.34)';
      b.lineWidth = 1.2 * D;
      for (let r = 0; r < 6; r++) {
        const rx = W * (0.15 + rnd() * 0.7);
        const ry = HZ + span * (0.2 + rnd() * 0.7);
        const rr = (10 + rnd() * 28) * D;
        for (let q = 0; q < 3; q++) {
          b.beginPath();
          b.ellipse(rx, ry, rr * (1 + q * 0.6), rr * (1 + q * 0.6) * 0.28, 0, 0, 6.283);
          b.globalAlpha = 0.6 - q * 0.18;
          b.stroke();
        }
      }
      b.globalAlpha = 1;

      const hm = b.createLinearGradient(0, HZ - H * 0.02, 0, HZ + H * 0.05);
      hm.addColorStop(0, 'rgba(255,248,220,0)');
      hm.addColorStop(0.4, 'rgba(255,248,220,0.38)');
      hm.addColorStop(1, 'rgba(255,248,220,0)');
      b.fillStyle = hm;
      b.fillRect(0, HZ - H * 0.02, W, H * 0.07);

      // Subtle lily pads & reeds on outer corners
      for (let lp = 0; lp < 12; lp++) {
        const lx = (rnd() < 0.5 ? rnd() * 0.26 : 0.74 + rnd() * 0.26) * W;
        const ly = H * (0.82 + rnd() * 0.15);
        const lr = (12 + rnd() * 22) * D;
        paintWatercolorBlob(b, rnd, lx, ly, lr, lr * 0.32, '104,124,58', 0.14, 3, 0.2, D);
      }
      for (let e = 0; e < 34; e++) {
        const ex = (rnd() < 0.5 ? rnd() * 0.16 : 0.84 + rnd() * 0.16) * W;
        const eh = H * (0.12 + rnd() * 0.24);
        const bend = (rnd() - 0.5) * H * 0.09;
        b.beginPath();
        b.moveTo(ex, H + 4);
        b.quadraticCurveTo(ex + bend * 0.2, H - eh * 0.6, ex + bend, H - eh);
        b.strokeStyle = `rgba(${rnd() < 0.35 ? '136,118,52' : '94,104,48'},${0.28 + rnd() * 0.22})`;
        b.lineWidth = (1.4 + rnd() * 2.4) * D;
        b.lineCap = 'round';
        b.stroke();
      }

      // Soft warm watercolor paper grain via tiled 128x128 pattern (avoids 28k fillRects)
      const tile = document.createElement('canvas');
      tile.width = 128;
      tile.height = 128;
      const tc = tile.getContext('2d');
      if (tc) {
        for (let gI = 0; gI < 650; gI++) {
          tc.fillStyle = rnd() < 0.5 ? 'rgba(255,252,238,0.06)' : 'rgba(120,76,28,0.035)';
          tc.fillRect(rnd() * 128, rnd() * 128, 1 + rnd(), 1 + rnd());
        }
        const pat = b.createPattern(tile, 'repeat');
        if (pat) {
          b.fillStyle = pat;
          b.fillRect(0, 0, W, H);
        }
      }

      // Ink-and-wash Appuppan Taadi sprites
      sprites = [];
      for (let v = 0; v < 3; v++) {
        const sr = createPrng(40 + v * 9);
        const sw = Math.floor(240 * D);
        const sh = Math.floor(280 * D);
        const sp = document.createElement('canvas');
        sp.width = sw;
        sp.height = sh;
        const x = sp.getContext('2d');
        if (!x) continue;
        x.scale(D, D);
        const ax = 120;
        const ay = 112;
        x.lineCap = 'round';

        for (let hI = 0; hI < 68; hI++) {
          const an = -1.3 + (hI / 67) * 2.6 + (sr() - 0.5) * 0.08;
          const L = 62 + sr() * 54;
          const ex2 = ax + Math.sin(an) * L;
          const ey2 = ay - Math.cos(an) * L + L * 0.12 * Math.abs(Math.sin(an));
          x.beginPath();
          x.moveTo(ax + (sr() - 0.5) * 3.5, ay);
          x.quadraticCurveTo(ax + Math.sin(an) * L * 0.5, ay - Math.cos(an) * L * 0.7, ex2, ey2);
          x.strokeStyle = `rgba(${sr() < 0.35 ? '255,252,240' : '152,110,64'},${0.22 + sr() * 0.26})`;
          x.lineWidth = 0.55 + sr() * 0.4;
          x.stroke();
        }

        const gr = x.createRadialGradient(ax, ay - 26, 0, ax, ay - 26, 64);
        gr.addColorStop(0, 'rgba(255,252,238,0.48)');
        gr.addColorStop(1, 'rgba(255,252,238,0)');
        x.fillStyle = gr;
        x.fillRect(ax - 72, ay - 90, 144, 128);

        x.fillStyle = 'rgba(138,82,38,0.8)';
        x.beginPath();
        x.ellipse(ax, ay + 20, 9.5, 16.5, 0, 0, 6.283);
        x.fill();
        x.strokeStyle = 'rgba(98,54,22,0.85)';
        x.lineWidth = 1.2;
        x.stroke();

        x.fillStyle = 'rgba(228,186,126,0.65)';
        x.beginPath();
        x.ellipse(ax - 2.5, ay + 16, 3.5, 8.5, 0.1, 0, 6.283);
        x.fill();

        sprites.push({ c: sp, ax: ax * D, ay: ay * D });
      }

      seeds = [];
      const sc = Math.max(0.55, Math.min(1.25, W / D / 1500));
      for (let n = 0; n < 6; n++) {
        const near = n < 2;
        seeds.push({
          x: rnd() * W,
          y: H * (0.1 + rnd() * 0.48),
          s: (near ? 0.8 + rnd() * 0.3 : 0.32 + rnd() * 0.42) * sc * D,
          ph: rnd() * 6.28,
          sp: 0.5 + rnd() * 0.85,
          v: n % Math.max(1, sprites.length),
          a: near ? 0.55 : 0.3 + rnd() * 0.25,
          vx: (near ? 9 : 14 + rnd() * 10) * D,
        });
      }
      return true;
    };

    const lowPower =
      window.innerWidth < 768 ||
      (typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 4) ||
      (typeof (navigator as { deviceMemory?: number }).deviceMemory === 'number' &&
        ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 4);

    let lastFrameDraw = 0;
    let isScrolling = false;
    let scrollTimer: ReturnType<typeof setTimeout> | null = null;

    const draw = (now: number) => {
      if (document.visibilityState === 'visible') {
        rafId = requestAnimationFrame(draw);
      }
      if (isScrolling) return;
      // Throttle foreground watercolor seed drift (~15fps, ~10fps on lowPower) to keep scrolling & UI snappy
      const minInterval = lowPower ? 100 : 64;
      if (now - lastFrameDraw < minInterval) return;
      lastFrameDraw = now;

      const f = fg.getContext('2d');
      if (!f) return;
      const t = now / 1000;
      const dt = last ? Math.min(t - last, 0.06) : 0.016;
      last = t;

      f.clearRect(0, 0, W, H);
      const speedFactor = reduce ? 0.45 : 1;
      seeds.forEach((sd) => {
        sd.x += dt * sd.vx * sd.sp * speedFactor;
        if (sd.x > W + 180 * D) sd.x = -180 * D;
        const py =
          sd.y + Math.sin(t * 0.4 * sd.sp + sd.ph) * H * 0.025 + Math.sin(t * 0.13 + sd.ph) * H * 0.035;
        const rot = Math.sin(t * 0.5 * sd.sp + sd.ph) * 0.26 + 0.1;
        const sp = sprites[sd.v];
        if (!sp) return;

        f.save();
        f.translate(sd.x, py);
        f.rotate(rot);
        f.scale(sd.s, sd.s);
        f.globalAlpha = sd.a;
        f.drawImage(sp.c, -sp.ax, -sp.ay);
        f.restore();

        if (py < HZ - 8 * D) {
          f.save();
          f.translate(sd.x, 2 * HZ - py);
          f.rotate(-rot);
          f.scale(sd.s, -sd.s * 0.88);
          f.globalAlpha = sd.a * 0.22;
          f.drawImage(sp.c, -sp.ax, -sp.ay);
          f.restore();
        }
      });
    };

    let retryCount = 0;
    const start = () => {
      cancelAnimationFrame(rafId);
      last = 0;
      let painted = false;
      try {
        painted = paint();
      } catch {
        painted = false;
      }
      if (!painted) {
        if (retryCount < 10) {
          retryCount += 1;
          rafId = requestAnimationFrame(start);
        }
        return;
      }
      retryCount = 0;
      rafId = requestAnimationFrame(draw);
    };

    const onResize = () => {
      const dw = Math.abs(window.innerWidth - lastViewW);
      const dh = Math.abs(window.innerHeight - lastViewH);
      // Ignore small mobile browser chrome height changes
      if (dw < 20 && dh < 80) return;
      lastViewW = window.innerWidth;
      lastViewH = window.innerHeight;
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(start, 220);
    };

    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible') {
        cancelAnimationFrame(rafId);
      } else {
        last = 0;
        rafId = requestAnimationFrame(draw);
      }
    };

    const onScroll = () => {
      isScrolling = true;
      if (scrollTimer) clearTimeout(scrollTimer);
      scrollTimer = setTimeout(() => {
        isScrolling = false;
      }, 160);
    };

    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('visibilitychange', onVisibilityChange);
    start();

    return () => {
      cancelAnimationFrame(rafId);
      if (resizeTimer) clearTimeout(resizeTimer);
      if (scrollTimer) clearTimeout(scrollTimer);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none opacity-85 mix-blend-normal will-change-transform"
    >
      <canvas ref={bgRef} className="absolute inset-0 w-full h-full block" />
      <canvas ref={fgRef} className="absolute inset-0 w-full h-full block" />
    </div>
  );
}
