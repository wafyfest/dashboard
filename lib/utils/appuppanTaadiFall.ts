/**
 * Imperative canvas-based Appuppan Taadi (milkweed/dandelion fluff) seed shower
 * used in place of confetti poppers on celebration screens.
 */

interface SeedParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  angle: number;
  spin: number;
  opacity: number;
  delayMs: number;
}

function drawAppuppanTaadiSeed(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  angle: number,
  opacity: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(size, size);
  ctx.globalAlpha = opacity;

  // Soft golden-cream halo around the feathery crown
  const halo = ctx.createRadialGradient(0, -10, 1, 0, -10, 18);
  halo.addColorStop(0, 'rgba(255, 253, 245, 0.55)');
  halo.addColorStop(0.55, 'rgba(255, 214, 102, 0.22)');
  halo.addColorStop(1, 'rgba(255, 184, 0, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, -10, 18, 0, Math.PI * 2);
  ctx.fill();

  // Feathery pappus crown filaments
  const tips: Array<[number, number, number, number]> = [
    [-13, -15, -6, -11],
    [-9, -20, -4, -13],
    [-4.5, -23, -2, -14],
    [0, -24, 0, -14],
    [4.5, -23, 2, -14],
    [9, -20, 4, -13],
    [13, -15, 6, -11],
  ];

  ctx.strokeStyle = 'rgba(255, 250, 232, 0.94)';
  ctx.lineWidth = 1.05;
  ctx.lineCap = 'round';
  ctx.shadowColor = 'rgba(138, 75, 8, 0.28)';
  ctx.shadowBlur = 2;

  for (const [tx, ty, cx, cy] of tips) {
    ctx.beginPath();
    ctx.moveTo(0, -2);
    ctx.quadraticCurveTo(cx, cy, tx, ty);
    ctx.stroke();
  }

  // Fine side fluff
  ctx.lineWidth = 0.7;
  ctx.strokeStyle = 'rgba(255, 248, 220, 0.7)';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(0, -2);
    ctx.quadraticCurveTo(side * 8, -7, side * 15, -9);
    ctx.stroke();
  }

  // Tip dots
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#FFFDF5';
  for (const [tx, ty] of tips) {
    ctx.beginPath();
    ctx.arc(tx, ty, 0.95, 0, Math.PI * 2);
    ctx.fill();
  }

  // Slender stem
  ctx.strokeStyle = '#FFF3C4';
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  ctx.moveTo(0, -2);
  ctx.lineTo(0, 11);
  ctx.stroke();

  // Warm amber-brown achene seed body
  ctx.fillStyle = '#8A4B08';
  ctx.strokeStyle = '#FDE68A';
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  ctx.moveTo(0, 9.5);
  ctx.bezierCurveTo(-2.4, 12, -2.6, 17, 0, 20.5);
  ctx.bezierCurveTo(2.6, 17, 2.4, 12, 0, 9.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Knot at crown base
  ctx.fillStyle = '#FFFDF5';
  ctx.beginPath();
  ctx.arc(0, -2, 1.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

export function launchAppuppanTaadiFall(options?: { count?: number; durationMs?: number }): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const count = options?.count ?? 28;
  const maxDurationMs = options?.durationMs ?? 18000;

  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, {
    position: 'fixed',
    inset: '0',
    width: '100vw',
    height: '100vh',
    pointerEvents: 'none',
    zIndex: '9999',
  });
  document.body.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.remove();
    return;
  }

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener('resize', resize);

  const w = window.innerWidth;

  const seeds: SeedParticle[] = Array.from({ length: count }, (_, idx) => ({
    x: Math.random() * w,
    y: -30 - Math.random() * 120,
    vx: (Math.random() - 0.42) * 0.45,
    vy: 1.85 + Math.random() * 1.65,
    size: 0.72 + Math.random() * 0.58,
    swayAmp: 0.55 + Math.random() * 0.85,
    swayFreq: 0.0018 + Math.random() * 0.0015,
    phase: Math.random() * Math.PI * 2,
    angle: (Math.random() - 0.5) * 0.35,
    spin: (Math.random() - 0.5) * 0.004,
    opacity: 0.88 + Math.random() * 0.12,
    delayMs: idx * 45 + Math.random() * 180,
  }));

  const start = performance.now();
  let last = start;
  let rafId = 0;

  const frame = (now: number) => {
    const elapsed = now - start;
    const dt = Math.min(34, now - last);
    last = now;

    const currentH = window.innerHeight;
    ctx.clearRect(0, 0, window.innerWidth, currentH);

    const endFadeRatio =
      elapsed > maxDurationMs - 1000 ? Math.max(0, (maxDurationMs - elapsed) / 1000) : 1;

    let anyVisible = false;
    for (const s of seeds) {
      if (elapsed < s.delayMs) {
        anyVisible = true;
        continue;
      }
      const sway = Math.sin(elapsed * s.swayFreq + s.phase) * s.swayAmp;
      s.x += (s.vx + sway) * (dt / 16.67);
      s.y += s.vy * (dt / 16.67);
      s.angle += s.spin * (dt / 16.67) + sway * 0.008;

      if (s.y < currentH + 60 && endFadeRatio > 0.01) {
        anyVisible = true;
        // Stay visible all the way down, softly fading only as each seed exits past the bottom edge
        const bottomFade = s.y > currentH - 40 ? Math.max(0, (currentH + 60 - s.y) / 100) : 1;
        drawAppuppanTaadiSeed(ctx, s.x, s.y, s.size, s.angle, s.opacity * bottomFade * endFadeRatio);
      }
    }

    if (elapsed < maxDurationMs && anyVisible) {
      rafId = requestAnimationFrame(frame);
    } else {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      canvas.remove();
    }
  };

  rafId = requestAnimationFrame(frame);
}
