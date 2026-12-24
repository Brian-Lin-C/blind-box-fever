import React, { useEffect, useRef } from 'react';

export interface FxEvent {
  type: 'burst' | 'confetti' | 'coins' | 'starBurst';
  x?: number;
  y?: number;
  color?: string;
  count?: number;
}

type Particle = {
  kind: 'confetti' | 'star' | 'coin' | 'sparkle' | 'ring';
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  rot: number;
  vr: number;
  sx?: number;
  sy?: number;
  cx?: number;
  cy?: number;
};

export function emitFx(e: FxEvent) {
  window.dispatchEvent(new CustomEvent<FxEvent>('blindbox-fx', { detail: e }));
}

function drawFourStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha: number, rot: number) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.rotate(rot);
  // 柔和光晕底
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
  ctx.globalAlpha = alpha * 0.22;
  ctx.fill();
  ctx.globalAlpha = alpha;
  // 四芒星主体（尖角 + 内凹弧）
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.quadraticCurveTo(r * 0.16, -r * 0.16, r, 0);
  ctx.quadraticCurveTo(r * 0.16, r * 0.16, 0, r);
  ctx.quadraticCurveTo(-r * 0.16, r * 0.16, -r, 0);
  ctx.quadraticCurveTo(-r * 0.16, -r * 0.16, 0, -r);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  // 白色高光内芯
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.55);
  ctx.quadraticCurveTo(r * 0.1, -r * 0.1, r * 0.55, 0);
  ctx.quadraticCurveTo(r * 0.1, r * 0.1, 0, r * 0.55);
  ctx.quadraticCurveTo(-r * 0.1, r * 0.1, -r * 0.55, 0);
  ctx.quadraticCurveTo(-r * 0.1, -r * 0.1, 0, -r * 0.55);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export const ParticleLayer: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let particles: Particle[] = [];
    let raf = 0;
    let coinTarget = { x: 120, y: 40 };

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const onFx = (ev: Event) => {
      const detail = (ev as CustomEvent<FxEvent>).detail;
      if (!detail) return;
      const colors = ['#fbbf24', '#f472b6', '#38bdf8', '#34d399', '#c084fc', '#fde047'];

      if (detail.type === 'starBurst') {
        // 宝可梦式捕捉星闪：双圈光环扩散 + 大量四芒星向外飘闪
        const cx = detail.x ?? window.innerWidth / 2;
        const cy = detail.y ?? window.innerHeight / 2;
        particles.push({ kind: 'ring', x: cx, y: cy, vx: 0, vy: 0, life: 0, maxLife: 0.55, size: 150, color: '#ffffff', rot: 0, vr: 0 });
        particles.push({ kind: 'ring', x: cx, y: cy, vx: 0, vy: 0, life: -0.08, maxLife: 0.65, size: 190, color: '#fde047', rot: 0, vr: 0 });
        const n = detail.count ?? 26;
        const starColors = ['#fde047', '#ffffff', '#fbbf24', '#fffbeb', detail.color ?? '#f472b6'];
        for (let i = 0; i < n; i++) {
          const a = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.5;
          const sp = 80 + Math.random() * 260;
          particles.push({
            kind: 'sparkle',
            x: cx + Math.cos(a) * 20,
            y: cy + Math.sin(a) * 20,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp - 30,
            life: -Math.random() * 0.08,
            maxLife: 0.8 + Math.random() * 0.6,
            size: 9 + Math.random() * 12,
            color: starColors[Math.floor(Math.random() * starColors.length)],
            rot: Math.random() * Math.PI,
            vr: (Math.random() - 0.5) * 4,
          });
        }
      } else if (detail.type === 'confetti') {
        const n = detail.count ?? 160;
        for (let i = 0; i < n; i++) {
          particles.push({
            kind: 'confetti',
            x: window.innerWidth * (0.1 + Math.random() * 0.8),
            y: -20 - Math.random() * 120,
            vx: (Math.random() - 0.5) * 160,
            vy: 160 + Math.random() * 220,
            life: 0,
            maxLife: 2.4 + Math.random() * 1.4,
            size: 5 + Math.random() * 6,
            color: colors[Math.floor(Math.random() * colors.length)],
            rot: Math.random() * Math.PI * 2,
            vr: (Math.random() - 0.5) * 8,
          });
        }
      } else if (detail.type === 'burst') {
        const cx = detail.x ?? window.innerWidth / 2;
        const cy = detail.y ?? window.innerHeight / 2;
        const n = detail.count ?? 18;
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 90 + Math.random() * 260;
          particles.push({
            kind: 'sparkle',
            x: cx,
            y: cy,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp,
            life: 0,
            maxLife: 0.6 + Math.random() * 0.4,
            size: 7 + Math.random() * 8,
            color: detail.color ?? '#fde047',
            rot: Math.random() * Math.PI,
            vr: (Math.random() - 0.5) * 5,
          });
        }
      } else if (detail.type === 'coins') {
        const anchor = document.getElementById('coin-counter-anchor');
        const rect = anchor?.getBoundingClientRect();
        coinTarget = rect ? { x: rect.left + rect.width * 0.45, y: rect.top + rect.height * 0.4 } : { x: 120, y: 40 };
        const sx = detail.x ?? window.innerWidth * 0.55;
        const sy = detail.y ?? window.innerHeight * 0.55;
        const n = Math.min(18, detail.count ?? 5);
        for (let i = 0; i < n; i++) {
          particles.push({
            kind: 'coin',
            x: sx,
            y: sy,
            vx: 0,
            vy: 0,
            sx: sx + (Math.random() - 0.5) * 50,
            sy: sy + (Math.random() - 0.5) * 40,
            cx: (sx + coinTarget.x) / 2 + (Math.random() - 0.5) * 160,
            cy: Math.min(sy, coinTarget.y) - 120 - Math.random() * 100,
            life: -i * 0.03,
            maxLife: 0.6,
            size: 8,
            color: '#fbbf24',
            rot: 0,
            vr: 0,
          });
        }
      }
    };

    window.addEventListener('blindbox-fx', onFx);

    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life += dt;
        if (p.life < 0) continue;
        if (p.life >= p.maxLife) {
          particles.splice(i, 1);
          continue;
        }
        const t = p.life / p.maxLife;

        if (p.kind === 'ring') {
          const ease = 1 - Math.pow(1 - t, 3);
          const r = 20 + ease * p.size;
          ctx.save();
          ctx.globalAlpha = (1 - t) * 0.85;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 7 * (1 - t) + 1;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        } else if (p.kind === 'sparkle') {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vx *= 0.94;
          p.vy = p.vy * 0.94 - 12 * dt; // 微微向上飘的魔法感
          p.rot += p.vr * dt;
          const pulse = Math.sin(Math.PI * Math.min(1, t * 1.15));
          drawFourStar(ctx, p.x, p.y, p.size * (0.45 + pulse * 0.75), p.color, 1 - t * t, p.rot);
        } else if (p.kind === 'coin') {
          const u = 1 - t;
          const x = u * u * p.sx! + 2 * u * t * p.cx! + t * t * coinTarget.x;
          const y = u * u * p.sy! + 2 * u * t * p.cy! + t * t * coinTarget.y;
          const r = 9 * (1 - t * 0.35);
          ctx.save();
          ctx.translate(x, y);
          ctx.fillStyle = '#f59e0b';
          ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#fde047';
          ctx.beginPath(); ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        } else if (p.kind === 'confetti') {
          p.x += (p.vx + Math.sin(p.life * 6 + p.rot) * 70) * dt;
          p.y += p.vy * dt;
          p.rot += p.vr * dt;
          ctx.save();
          ctx.globalAlpha = Math.min(1, (1 - t) * 1.5);
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size * 0.3, p.size, p.size * 0.6 * Math.cos(p.rot * 2));
          ctx.restore();
        } else {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          ctx.globalAlpha = 1 - t;
          ctx.fillStyle = p.color;
          ctx.fillRect(p.x, p.y, p.size, p.size);
          ctx.globalAlpha = 1;
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('blindbox-fx', onFx);
    };
  }, []);

  return <canvas ref={canvasRef} className="pointer-events-none fixed inset-0 z-[95] h-full w-full" />;
};
