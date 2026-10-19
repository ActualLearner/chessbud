export interface ConfettiOptions {
  particleCount?: number;
  spreadDeg?: number;
  origin?: { x?: number; y?: number };
  colors?: string[];
  durationMs?: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rotation: number;
  vr: number;
  tiltAngle: number;
  alpha: number;
  shape: 'rect' | 'circle';
}

const DEFAULT_COLORS = ['#f59e0b', '#fbbf24', '#10b981', '#38bdf8', '#f43f5e', '#f8fafc'];

export function launchConfetti(options: ConfettiOptions = {}): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  const reducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reducedMotion) {
    return () => {};
  }

  const count = options.particleCount ?? 75;
  const spreadRad = ((options.spreadDeg ?? 70) * Math.PI) / 180;
  const colors = options.colors ?? DEFAULT_COLORS;
  const durationMs = options.durationMs ?? 2400;

  const canvas = document.createElement('canvas');
  canvas.style.position = 'fixed';
  canvas.style.inset = '0';
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.pointerEvents = 'none';
  canvas.style.zIndex = '9999';
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  document.body.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.remove();
    return () => {};
  }

  const originX = (options.origin?.x ?? 0.5) * canvas.width;
  const originY = (options.origin?.y ?? 0.35) * canvas.height;

  const particles: Particle[] = Array.from({ length: count }, (_, idx) => {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * spreadRad;
    const speed = 6 + Math.random() * 10;
    return {
      x: originX,
      y: originY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: 5 + Math.random() * 5,
      color: colors[idx % colors.length] ?? '#f59e0b',
      rotation: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.25,
      tiltAngle: Math.random() * Math.PI,
      alpha: 1,
      shape: idx % 3 === 0 ? 'circle' : 'rect',
    };
  });

  const startTime = performance.now();
  let rafId = 0;
  let cancelled = false;

  const cleanup = () => {
    cancelled = true;
    if (rafId) cancelAnimationFrame(rafId);
    canvas.remove();
  };

  const tick = (now: number) => {
    if (cancelled) return;
    const elapsed = now - startTime;
    const progress = Math.min(1, elapsed / durationMs);

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    let alive = false;
    for (const p of particles) {
      p.vy += 0.28; // gravity
      p.vx *= 0.985; // drag
      p.vy *= 0.985;
      p.x += p.vx;
      p.y += p.vy;
      p.rotation += p.vr;
      p.tiltAngle += 0.1;
      p.alpha = Math.max(0, 1 - Math.pow(progress, 1.8));

      if (p.alpha > 0.01 && p.y <= canvas.height + 40) {
        alive = true;
        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        if (p.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.45, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-p.size / 2, (-p.size * Math.cos(p.tiltAngle)) / 2, p.size, p.size * 0.6);
        }
        ctx.restore();
      }
    }

    if (alive && progress < 1) {
      rafId = requestAnimationFrame(tick);
    } else {
      cleanup();
    }
  };

  rafId = requestAnimationFrame(tick);
  return cleanup;
}
