import { W, rng } from '../config';
import { R, ctx } from './draw';

const INTERVAL = 0.6;
const DURATION = 1.8;
const COLORS = ['#ff2bd6', '#2bf0ff', '#ffe14a', '#ff634e', '#b57aff', '#ffffff'];

/** Draw a repeatable, song-timed display without keeping frame-dependent particles. */
export function drawFireworks(t: number, startedAt: number, endAt: number): void {
  const elapsed = t - startedAt;
  if (elapsed < 0 || t >= endAt) return;
  const last = Math.floor(elapsed / INTERVAL);
  ctx.save();
  for (let i = Math.max(0, last - Math.ceil(DURATION / INTERVAL)); i <= last; i++) {
    const age = elapsed - i * INTERVAL;
    if (age >= DURATION) continue;
    const random = rng(i + 417);
    const x = 25 + random() * (W - 50), y = 24 + random() * 70;
    const color = COLORS[Math.floor(random() * COLORS.length)];
    const rotation = random() * Math.PI * 2;
    const radius = 8 + random() * 13;
    const expansion = 1 - Math.exp(-age * 3);
    ctx.globalAlpha = Math.min(1, (DURATION - age) * 1.5);
    for (let j = 0; j < 20; j++) {
      const angle = rotation + j * Math.PI * 2 / 20;
      const distance = radius * expansion * (j % 2 ? 0.7 : 1);
      const px = x + Math.cos(angle) * distance;
      const py = y + Math.sin(angle) * distance + age * age * 5;
      R(px, py, 2, 2, j % 4 === 0 ? '#ffffff' : color);
      if (age < 1.2) R(x + Math.cos(angle) * distance * 0.7, y + Math.sin(angle) * distance * 0.7 + age * age * 5, 1, 1, color);
    }
    if (age < 0.2) R(x - 2, y - 2, 5, 5, '#ffffff');
  }
  ctx.restore();
}
