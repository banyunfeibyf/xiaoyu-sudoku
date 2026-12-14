/**
 * Lightweight petal/confetti celebration overlay on puzzle completion.
 */

const PALETTES = {
  ivory: ['#C86D5B', '#E3A857', '#E6B8A2', '#5B8E7D', '#FFFDF9'],
  blush: ['#C96B84', '#F0B6C5', '#E2A76F', '#8E6C88', '#FFFFFF'],
  celadon: ['#4C8577', '#95C4B6', '#D9A066', '#6D9DC5', '#FBFDFC'],
  midnight: ['#D9A066', '#E8C58E', '#7CB7D8', '#6AA893', '#ECE6DC'],
};

export function launchConfetti(theme = 'ivory') {
  const canvas = document.getElementById('confetti-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const colors = PALETTES[theme] || PALETTES.ivory;
  const particles = Array.from({ length: 58 }, () => ({
    x: w * (0.2 + Math.random() * 0.6),
    y: h * 0.28 + (Math.random() - 0.5) * 40,
    vx: (Math.random() - 0.5) * 8.5,
    vy: -Math.random() * 9 - 2.5,
    size: 5 + Math.random() * 6,
    rot: Math.random() * Math.PI * 2,
    vrot: (Math.random() - 0.5) * 0.18,
    color: colors[Math.floor(Math.random() * colors.length)],
    alpha: 1,
    shape: Math.random() < 0.5 ? 'petal' : 'rect',
  }));

  const start = performance.now();
  const duration = 2600;

  function frame(now) {
    const elapsed = now - start;
    ctx.clearRect(0, 0, w, h);

    let alive = false;
    for (const p of particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.22; // gravity
      p.vx *= 0.99;
      p.rot += p.vrot;
      if (elapsed > 1500) {
        p.alpha = Math.max(0, 1 - (elapsed - 1500) / 1100);
      }
      if (p.alpha > 0.02 && p.y < h + 30) alive = true;

      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      if (p.shape === 'petal') {
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 0.75, p.size * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
      }
      ctx.restore();
    }

    if (alive && elapsed < duration) {
      requestAnimationFrame(frame);
    } else {
      ctx.clearRect(0, 0, w, h);
    }
  }

  requestAnimationFrame(frame);
}
