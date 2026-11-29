import { GROUND, W } from './config';
import { VICE, type ViceKind } from './schedule';
import { createEnemy, enemyHeight, enemyX, type Enemy, type GameState } from './state';
import { belowSurface, VALKYRIEN_FLOOR } from './valkyrien';

export function viceColumn(kind: ViceKind, e: Enemy, t: number): number {
  if (kind === 'suitcase_fly') return Math.floor(Math.max(0, t - (e.flight?.at ?? 0)) * VICE[kind].fps) % VICE[kind].frames;
  if (kind === 'vice_scooter') {
    const sp = VICE[kind];
    return sp.anims.ride[Math.floor(t * sp.fps.ride) % sp.anims.ride.length];
  }
  const sp = VICE.vice_thrower;
  if (e.vice) {
    const age = Math.max(0, t - e.vice.throwAt);
    const index = Math.floor((age + 1e-9) * sp.fps.throw);
    if (index < sp.anims.throw.length) return sp.anims.throw[index];
    return sp.anims.walkEmpty[Math.floor(Math.max(0, age - sp.anims.throw.length / sp.fps.throw) * sp.fps.walkEmpty) % sp.anims.walkEmpty.length];
  }
  return sp.anims.walk[Math.floor(t * sp.fps.walk) % sp.anims.walk.length];
}

export function updateVice(s: GameState, t: number): void {
  for (const e of s.enemies) {
    if (e.dead) continue;
    if (e.type === 'suitcase_fly') {
      e.flight ??= {
        x: enemyX(e, t), y: GROUND - e.y, vx: -e.rel, vy: -120, at: t,
        floor: e.y < 0 ? VALKYRIEN_FLOOR : GROUND,
      };
      const x = enemyX(e, t), bottom = GROUND - enemyHeight(e, t);
      if (bottom >= e.flight.floor || x < -16 || x > W + 120) { e.dead = true; e.gone = true; }
      continue;
    }
    if (e.type !== 'vice_thrower') continue;
    const x = enemyX(e, t), distance = x - s.p.x;
    if (!e.vice && s.down <= 0 && (e.y < 0) === belowSurface(s) && distance > 25 && distance <= 180) {
      e.vice = { x, throwAt: t, released: false };
    }
    if (!e.vice || e.vice.released) continue;
    const sp = VICE.vice_thrower;
    // The case disappears in the frame immediately after releaseCol.
    const releaseAt = e.vice.throwAt + (sp.anims.throw.indexOf(sp.releaseCol) + 1) / sp.fps.throw;
    if (t + 1e-9 < releaseAt) continue;
    e.vice.released = true;
    const cx = enemyX(e, releaseAt) + sp.release[0], cy = GROUND - e.y - 1 - sp.release[1];
    const duration = Math.max(0.25, Math.min(0.5, (cx - s.p.x) / 360));
    const projectile = createEnemy({ type: 'suitcase_fly', arr: releaseAt, y: GROUND - cy - VICE.suitcase_fly.h / 2 });
    projectile.flight = {
      x: cx, y: cy + VICE.suitcase_fly.h / 2, at: releaseAt,
      vx: Math.min(-40, (s.p.x - cx) / duration),
      vy: (s.p.y - 12 - cy) / duration - 450 * duration,
      floor: e.y < 0 ? VALKYRIEN_FLOOR : GROUND,
    };
    s.enemies.push(projectile);
  }
}
