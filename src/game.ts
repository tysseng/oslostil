// Game rules: spawning, physics, combat, scoring and keyboard controls.
import { AudioEngine } from './audio';
import { BEAT, CELEBRATE_SECONDS, FINAL_HIT, GROUND, H, PH, PLAYER_MAX_HP, PX, W, WIN_AT, WIN_SECONDS, barT } from './config';
import { BLOB_POP, LAMPS, NEON_STREET_PROPS, PROPS, isBackgroundBuilding, isFlame, isGhost, isLamp, isNeonCar, isNeonLighthouse, isNeonStreetProp, isPowerup, isProp, isTree, isStationAsset, TRAM_EDGE, TRAM_LEN, TRAM_ROOF, TYPES, type PowerupKind } from './schedule';
import { loadDefaultLevel } from './level';
import { ASSET_STATS, BOSS_STATS, MONSTER_STATS, defaultAssetStats } from './asset-stats';
import { BOSS_KILL_POP_LIFE, GUM_BUBBLE_HEIGHT, GUM_BUBBLE_WIDTH, boardImpactAt, boardTop, createEnemy, createState, enemyBodyHeight, enemyHeight, enemyExitX, enemyX, gumBubblePosition, hopPose, spawnTime, type Enemy, type GameState, type GumBubble, type Star } from './state';
import firecrackersJson from '../assets/sprites/firecrackers.json';
import { isFighter, isNinjaKind, ninjaJump } from './ninjas';
import { GUM, GUM_BLOW_DURATION } from './gum';
import { PASSENGERS, PASSENGER_CELL_H, PASSENGER_CELL_W } from './passengers';
import { RAINBOW_BOOST_LABEL_DURATION, machinePosition, ribbonContact, seekRainbow, updateRainbow } from './rainbow';
import { EXIT_HOUSE_ROOF, VALKYRIEN_FLOOR, belowSurface, clampStationY, enterValkyrien, playerFloor, resolveValkyrien, routeControlsPlayer } from './valkyrien';
import { updateGhosts } from './ghosts';
import { updateVice } from './vice';
import { ACTORS, ACTOR_MONSTER, KAOS_END, KAOS_PARALLAX, KAOS_START, MONSTER_HP, monsterPose } from './kaos';
import { MACHINE_HEIGHT, MACHINE_WIDTH, RAINBOW_T0, RAINBOW_T1, STATION_VX, VICTORIA_WAKE_T, WAKE_HOPS, bossVisible, bossX, isNinja, machineCenter, platformMachines, scrollAt, sectionAt, subwayTaggerX } from './timeline';
import { advanceBossDeath, createBossDeath } from './kaostrikken-death';

/** seconds she is gone after losing her last heart */
const DEATH_TIME = 0.85;
/** seconds of white flashing (and invincibility) after she drops back in */
const RESPAWN_FLASH = 1.2;
/** she drops back in from this height (screen y of her feet) */
const DROP_Y = GROUND - 100;
const SLIDE_DURATION = 0.6;
const SLIDE_BURST = 0.15;
const SLIDE_SPEED = 220;
const RAINBOW_BOOST_SPEED = 420;
const RAINBOW_BOOST_COOLDOWN = 1.5;
const OFFSCREEN_RECOVERY_TIME = 2;

function slideDistance(remaining: number, dt: number): number {
  const start = SLIDE_DURATION - remaining;
  const end = Math.min(SLIDE_DURATION, start + dt);
  const distanceAt = (t: number) => t <= SLIDE_BURST ? SLIDE_SPEED * t
    : SLIDE_SPEED * (SLIDE_BURST + (t - SLIDE_BURST)
      - (t - SLIDE_BURST) ** 2 / (2 * (SLIDE_DURATION - SLIDE_BURST)));
  return distanceAt(end) - distanceAt(start);
}

function segmentBox(x: number, y: number, dx: number, dy: number, left: number, top: number, right: number, bottom: number): number | null {
  let enter = 0, exit = 1;
  for (const [position, delta, min, max] of [[x, dx, left, right], [y, dy, top, bottom]]) {
    if (delta === 0) {
      if (position < min || position > max) return null;
      continue;
    }
    const a = (min - position) / delta, b = (max - position) / delta;
    enter = Math.max(enter, Math.min(a, b));
    exit = Math.min(exit, Math.max(a, b));
    if (enter > exit) return null;
  }
  return enter;
}

/** 'highscore' enters initials after a run; 'scores' is the top-ten table the intro cycles to. */
export type Mode = 'loading' | 'title' | 'play' | 'pause' | 'celebrate' | 'win' | 'editor' | 'highscore' | 'scores';
const BEST_KEY = 'oslostil-best';

/** A run's lifecycle, reported to the scoreboard (the global one tells the score server). */
export interface RunEvents {
  started(): void;
  paused(): void;
  resumed(): void;
  /** the final hit landed; the end screens follow */
  finished(): void;
}

export class Game {
  level = loadDefaultLevel();
  s: GameState;
  mode: Mode = 'loading';
  cleanPause = false;
  private winReturnAt = 0;
  readonly keys = new Set<string>();
  /** seconds left of the on-screen sync readout */
  syncToast = 0;
  /** seconds left of the on-screen music on/off readout */
  musicToast = 0;
  /** called by the development time-mark shortcut */
  onMark: (t: number) => void = () => {};
  run: RunEvents = { started() {}, paused() {}, resumed() {}, finished() {} };

  constructor(readonly audio: AudioEngine, readonly debug = __DEV_MODE_DEFAULT__) {
    this.s = createState(this.level, this.debug);
  }

  start(): void {
    this.seek(0);
    this.run.started();
  }

  intro(): void {
    this.audio.pause();
    this.keys.clear();
    this.cleanPause = false;
    this.winReturnAt = 0;
    this.mode = 'title';
  }

  showScores(): void {
    if (this.mode !== 'title') return;
    this.keys.clear();
    this.mode = 'scores';
  }

  private showWin(now: number): void {
    this.mode = 'win';
    this.winReturnAt = now + WIN_SECONDS * 1000;
  }

  tickWin(now: number, dt = 0): void {
    if (this.mode === 'celebrate' && this.s.celebration) {
      const c = this.s.celebration;
      c.elapsed += dt;
      this.s.shake = Math.max(0, this.s.shake - dt);
      this.updateParticles(dt);
      if (this.s.bossDeath) advanceBossDeath(this.s.bossDeath, Math.max(this.s.lastT, FINAL_HIT + c.elapsed));
      const braking = Math.min(1, c.elapsed / 0.25);
      this.s.bgx = c.bgx + sectionAt(FINAL_HIT).speed * 0.25 / 3 * (1 - (1 - braking) ** 3);
      if (c.elapsed >= CELEBRATE_SECONDS) {
        this.showWin(now);
      }
      return;
    }
    if (this.mode !== 'win') return;
    if (this.s.celebration) this.s.celebration.elapsed += dt;
    if (now < this.winReturnAt) return;
    this.audio.pause();
    this.keys.clear();
    this.mode = 'highscore';
  }

  /** Jump the song and the game to time t (also used by the debug panel). */
  seek(t: number): void {
    t = Math.max(0, Math.min(WIN_AT - 0.5, t));
    this.s = createState(this.level, this.debug);
    this.s.lastT = t;
    this.s.bgx = scrollAt(t);
    seekRainbow(this.s, t);
    this.audio.play(t);
    this.mode = 'play';
    this.cleanPause = false;
  }

  edit(t = this.s.lastT): void {
    if (!__DEV_MODE_DEFAULT__) return;
    this.audio.pause();
    this.keys.clear();
    this.s = createState(this.level, this.debug);
    this.s.lastT = Math.max(0, Math.min(WIN_AT - 0.5, t));
    this.s.bgx = scrollAt(this.s.lastT);
    this.mode = 'editor';
  }

  pause(clean = false): void {
    if (this.mode !== 'play' && this.mode !== 'pause') return;
    if (this.mode === 'pause' && !clean) return;
    this.cleanPause = __DEV_MODE_DEFAULT__ && clean;
    if (this.mode === 'play') { this.mode = 'pause'; this.audio.pause(); this.run.paused(); }
  }
  resume(): void {
    if (this.mode === 'pause') { this.mode = 'play'; this.cleanPause = false; this.audio.resume(); this.run.resumed(); }
  }

  // ---------- input ----------
  keyDown(e: KeyboardEvent): void {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    if (this.keys.has(e.code)) return;
    this.keys.add(e.code);
    const c = e.code;
    if (this.mode === 'title' && (c === 'Enter' || c === 'Space')) return this.start();
    if (this.mode === 'celebrate' && c === 'Enter') return this.showWin(performance.now());
    if (this.mode === 'win' && c === 'Enter') {
      this.audio.pause();
      this.keys.clear();
      this.mode = 'highscore';
      return;
    }
    if (c === 'KeyM') { this.audio.toggleMusic(); this.musicToast = 1.5; }
    if (this.mode === 'play' && (c === 'KeyP' || c === 'Escape')) return this.pause();
    if (this.mode === 'pause' && c === 'Escape') return this.cleanPause ? this.resume() : this.intro();
    if (this.mode === 'pause' && (c === 'KeyP' || c === 'Enter')) return this.resume();
    if (this.mode !== 'play' || this.s.down > 0) return; // no control while dead
    if (routeControlsPlayer(this.s)) return;
    const p = this.s.p;
    if (c === 'Space' || c === 'ArrowUp' || c === 'KeyW') {
      if (p.jumps < 2) { p.vy = p.jumps ? -250 : -300; p.jumps++; p.slide = 0; this.audio.sfx('jump'); }
    }
    if (c === 'ArrowDown' || c === 'KeyS') {
      if (enterValkyrien(this.s)) return;
      if (p.y >= playerFloor(this.s) || p.ride || p.propRide || p.machineRide !== undefined) {
        p.slide = SLIDE_DURATION;
        p.slideDirection = this.keys.has('ArrowLeft') || this.keys.has('KeyA') ? -1 : 1;
      } else p.vy = 340;
    }
    if ((c === 'KeyX' || c === 'KeyJ') && p.cd <= 0) { p.atk = 0.18; p.cd = 0.22; this.audio.sfx('slash'); this.attack(); }
    if ((c === 'KeyC' || c === 'KeyK') && p.star <= 0) this.throwStar();
    if ((c === 'KeyV' || c === 'KeyL') && p.star <= 0) this.throwFirecracker();
  }

  keyUp(e: KeyboardEvent): void { this.keys.delete(e.code); }

  // ---------- combat ----------
  private attack(): void {
    const { s } = this, p = s.p, reach = isNinja(s.lastT) ? 30 : 20;
    for (const bubble of s.gums) {
      if (bubble.poppedAt !== undefined || s.lastT < bubble.bornAt) continue;
      const { x, y } = gumBubblePosition(bubble, s.lastT);
      if (x + GUM_BUBBLE_WIDTH / 2 >= p.x - 4 && x - GUM_BUBBLE_WIDTH / 2 <= p.x + reach + 8
        && Math.abs(y - (p.y - 12)) <= GUM_BUBBLE_HEIGHT / 2 + 12) this.popGum(bubble, s.lastT, x, y);
    }
    for (const e of s.enemies) {
      const ty = TYPES[e.type];
      if (e.dead || ty.pickup || ty.solid || (e.y < 0) !== belowSurface(s)) continue;
      const ex = enemyX(e, s.lastT), ey = GROUND - enemyHeight(e, s.lastT);
      if (ex > p.x - 4 && ex < p.x + reach + 8 && Math.abs(ey - enemyBodyHeight(e, s.lastT) / 2 - (p.y - 12)) < 26) {
        this.hitEnemy(e, ex, ey, isNinjaKind(e.type) ? 1 : 2);
      }
    }
  }

  private throwStar(): void {
    const { s } = this, p = s.p, powered = s.power > s.lastT;
    if (s.ammo <= 0) { // out of tickets
      p.star = 0.3;
      s.pops.push({ x: p.x, y: p.y - 34, txt: 'TOM!', life: 0.6, c: '#ff8080' });
      return;
    }
    s.ammo--;
    p.star = powered ? 0.14 : 0.3;
    this.audio.sfx('star');
    for (const vy of powered ? [-60, 0, 60] : [0]) {
      s.stars.push({ x: p.x + 8, y: p.y - (p.slide > 0 ? 6 : 14), vx: 300, vy, a: 0, ninja: isNinja(s.lastT) });
    }
  }

  private hitEnemy(e: Enemy, x: number, y: number, dmg: number): void {
    e.hp -= dmg;
    this.audio.sfx('hit');
    if (e.hp <= 0) { this.killEnemy(e, x, y); this.award(x, y - 8, ASSET_STATS[e.type].points, 1, true); }
    else {
      if (isNinjaKind(e.type)) e.parryUntil = this.s.lastT + 0.35;
      this.burst(x, y - 8, '#fff', 4);
    }
  }

  private throwFirecracker(): void {
    const { s } = this, p = s.p;
    p.star = 0.3;
    if (s.firecrackers <= 0) {
      s.pops.push({ x: p.x, y: p.y - 34, txt: 'TOM!', life: 0.6, c: '#ff8080' });
      return;
    }
    s.firecrackers--;
    s.stars.push({ x: p.x + 8, y: p.y - (p.slide > 0 ? 6 : 14), vx: 300, vy: 0, a: 0, ninja: false, firecracker: true });
    this.audio.sfx('star');
  }

  private consumeProjectile(star: Star, parallax?: number): void {
    star.gone = true;
    if (star.firecracker) {
      const speed = belowSurface(this.s) ? 145 : sectionAt(this.s.lastT).speed;
      this.s.firecrackerBlasts.push({ x: star.x, y: star.y, vx: -speed, age: 0, parallax });
      this.audio.sfx('hit');
    }
  }

  private popGum(bubble: GumBubble, t: number, x: number, y: number): void {
    if (bubble.poppedAt !== undefined || t < bubble.bornAt) return;
    bubble.poppedAt = t;
    bubble.popX = x;
    bubble.popY = y;
    this.s.score += 25;
    this.s.pops.push({ x, y: y - 8, txt: '+25', life: 0.8, c: '#ffb8ec' });
    this.audio.sfx('hit');
  }

  private updateChildGum(e: Enemy, t: number): void {
    if (e.gumNext === undefined) {
      if (enemyX(e, t) > W) return;
      e.gumNext = t;
    }
    if (e.gumNext > t || e.gumNext > e.arr + 0.1) return;
    const start = e.gumNext;
    e.gumStart = start;
    e.gumNext = Infinity;
    const bornAt = start + GUM_BLOW_DURATION;
    const idleFrame = Math.floor(GUM_BLOW_DURATION * PASSENGERS.fps.idle) % PASSENGERS.anims.idle.length;
    const [mouthX, mouthY] = GUM.child_mouth[`idle${idleFrame}` as keyof typeof GUM.child_mouth];
    const childX = enemyX(e, bornAt);
    const childTop = GROUND - enemyHeight(e, bornAt) - PASSENGER_CELL_H;
    this.s.gums.push({
      x: Math.round(childX - PASSENGER_CELL_W / 2) + mouthX,
      y: Math.round(childTop) + mouthY,
      bornAt,
      speed: e.rel * 1.1,
    });
  }

  private killEnemy(e: Enemy, x: number, y: number): void {
    e.dead = true;
    if (e.type === 'blob_hop') this.s.blobPops.push({ x, y, age: 0 });
  }

  private collectHealth(kind: PowerupKind, x: number, y: number): void {
    const s = this.s, previousHp = s.hp, stats = ASSET_STATS[kind];
    if (kind === 'flexus') {
      s.score += stats.points;
      s.pops.push({ x, y: y - 8, txt: `+${stats.points}`, life: 0.8, c: '#fff2b0' });
      return;
    }
    if (previousHp >= PLAYER_MAX_HP) s.score += stats.points;
    else s.hp = kind === 'neon_heart' && nearBeat(s.lastT) ? PLAYER_MAX_HP
      : Math.min(PLAYER_MAX_HP, previousHp + stats.healing);
    s.healFlash = 0.15;
    s.pops.push({ x, y: y - 8, txt: previousHp >= PLAYER_MAX_HP ? `+${stats.points}` : `+${Number((s.hp - previousHp).toFixed(2))} ♥`, life: 0.8, c: '#fff' });
  }

  private contactReward(e: Enemy, x: number, y: number): void {
    if (e.contactRewarded || ASSET_STATS[e.type].points <= 0) return;
    e.contactRewarded = true;
    const points = ASSET_STATS[e.type].points;
    this.s.score += points;
    this.s.pops.push({ x, y: y - 8, txt: `+${points}`, life: 0.8, c: '#fff2b0' });
  }

  private award(x: number, y: number, base: number, bounceMultiplier = 1, showPoints = false): void {
    const { s } = this;
    s.combo++;
    const pts = base * bounceMultiplier * (1 + Math.min(4, Math.floor(s.combo / 8)));
    s.score += pts; s.kills++;
    const txt = showPoints ? `+${pts}`
      : bounceMultiplier > 1 ? `BOUNCE x${bounceMultiplier} +${pts}` : '+' + pts;
    s.pops.push({ x, y, txt, life: 0.7, c: '#fff' });
    this.burst(x, y, '#ff5ad1', 10);
  }

  burst(x: number, y: number, c: string, n: number): void {
    for (let i = 0; i < n; i++) {
      this.s.parts.push({ x, y, vx: (Math.random() - 0.5) * 160, vy: (Math.random() - 0.8) * 140, life: 0.4 + Math.random() * 0.3, c });
    }
  }

  private hurt(damage = 1): void {
    if (damage <= 0) return;
    const { s } = this;
    s.bounceChain = 0;
    s.hp = Math.max(0, s.hp - damage);
    if (s.hp <= 0) return this.die();
    s.inv = 1.2; s.combo = 0; s.shake = 0.25;
    this.audio.sfx('hurt');
    this.burst(s.p.x, s.p.y - 12, '#f44', 12);
  }

  /** Tram hits fling her offscreen before the ordinary respawn delay. */
  private die(tramHit = false): void {
    const { s } = this, p = s.p;
    s.bounceChain = 0;
    s.hp = 0; s.down = DEATH_TIME; s.combo = 0; s.shake = 0.35; s.continues++;
    s.score = Math.max(0, s.score - 1000);
    this.audio.sfx('die');
    if (tramHit) s.deathFlight = { x: p.x, y: p.y, vx: -520, vy: -240, angle: 0 };
    for (const c of ['#fff', '#ff3b6b', '#ffd84a', '#2bf0ff']) this.burst(p.x, p.y - 14, c, 8);
    s.pops.push({ x: p.x, y: p.y - 30, txt: '-1000', life: 0.9, c: '#ff3b6b' });
    p.ride = undefined; p.propRide = undefined; p.machineRide = undefined; p.vy = 0; p.slide = 0; p.atk = 0;
  }

  /** She drops in from above (onto a tram roof if one is passing) and flashes white while invincible. */
  private respawn(): void {
    const { s } = this, p = s.p;
    p.x = Math.max(p.x, PX); p.y = clampStationY(s, playerFloor(s) - 100, 32); p.vy = 0; p.jumps = 1;
    if (s.deathFlight) {
      if (s.deathFlight.friend) {
        s.fx = p.x - 22; s.friend.yHist = [DROP_Y]; s.friend.atk = 0;
      }
      if (s.deathFlight.machine) s.mx = p.x - 46;
      s.deathFlight = undefined;
    }
    s.hp = PLAYER_MAX_HP; s.inv = s.respawn = RESPAWN_FLASH;
    this.audio.sfx('respawn');
  }

  /**
   * Trams: land on the roof (and ride it), or get hit by the side and die at once (unless invincible: then she
   * passes through).
   * Runs after gravity moved the player from prevY to p.y.
   */
  private tram(t: number, prevY: number): void {
    const { s } = this, p = s.p;
    let ride: Enemy | undefined;
    for (const e of s.enemies) {
      if (e.type !== 'tram' || e.dead || (e.y < 0) !== belowSurface(s)) continue;
      const x = enemyX(e, t), base = GROUND - e.y, roof = base - TRAM_ROOF;
      if (p.x + 4 < x || p.x - 4 > x + TRAM_LEN) continue;
      if (p.vy >= 0 && prevY <= roof + 0.5 && p.y >= roof) ride = e; // feet came down on (or stayed on) the roof
      else if (p.y > roof + 2 && p.y - (p.slide > 0 ? 10 : 24) < base && s.inv <= 0) {
        const damage = ASSET_STATS.tram.damage;
        if (damage > 0 && damage >= s.hp) this.die(true);
        else this.hurt(damage);
        return;
      }
    }
    if (ride) { p.y = GROUND - ride.y - TRAM_ROOF; p.vy = 0; p.jumps = 0; s.bounceChain = 0; }
    p.ride = ride;
  }

  private machines(t: number, prevY: number): void {
    const { s } = this, p = s.p, roof = GROUND - MACHINE_HEIGHT;
    p.machineRide = undefined;
    if (s.down > 0 || p.ride || p.propRide || p.vy < 0 || prevY > roof + 0.5 || p.y < roof) return;
    for (const k of platformMachines(t)) {
      if (Math.abs(p.x - machineCenter(t, k)) >= MACHINE_WIDTH / 2 + 4) continue;
      p.y = roof; p.vy = 0; p.jumps = 0; p.machineRide = k; s.bounceChain = 0;
      break;
    }
  }

  private props(t: number, prevT: number, prevY: number, prevX = this.s.p.x): void {
    const { s } = this, p = s.p;
    const previousRide = p.propRide;
    p.propRide = undefined;
    if (s.down > 0 || p.ride || p.vy < 0) return;
    let highest = Infinity;
    for (const e of s.enemies) {
      if (e.dead || (e.y < 0) !== belowSurface(s) || (!isProp(e.type) && !isLamp(e.type) && !isNeonStreetProp(e.type) && e.type !== 'board_broken')) continue;
      const height = e.type === 'board_broken' ? boardTop(e, t) : isLamp(e.type) ? LAMPS[e.type].top : isNeonStreetProp(e.type) ? NEON_STREET_PROPS[e.type].top : PROPS[e.type].top;
      if (!height) continue;
      const x = enemyX(e, t);
      // The lantern rope follows the parabola drawn in tools/sprites/tokyo_props.py.
      const surface = (playerX: number, enemyPos: number, h: number) => {
        const offset = Math.max(-42, Math.min(42, playerX - enemyPos));
        return GROUND - e.y - (e.type === 'lanterns' ? h - 7 * (1 - (offset / 42) ** 2) : h);
      };
      const top = surface(p.x, x, height);
      const previousHeight = e.type === 'board_broken' ? boardTop(e, prevT) : height;
      const previousTop = surface(prevX, enemyX(e, prevT), previousHeight);
      const riding = e === previousRide && Math.abs(prevY - previousTop) < 0.5;
      const [left, right] = isLamp(e.type) ? LAMPS[e.type].top_span : isNeonStreetProp(e.type) ? NEON_STREET_PROPS[e.type].top_span : e.type === 'lanterns' ? [-42, 42] : [-TYPES[e.type].w / 2, TYPES[e.type].w / 2];
      if (p.x + 4 <= x + left || p.x - 4 >= x + right
        || (!riding && (prevY > previousTop + 0.5 || p.y < top)) || top >= highest) continue;
      highest = top; p.propRide = e;
    }
    if (p.propRide) {
      if (p.propRide.type === 'board_broken') p.propRide.crumbledAt ??= t;
      p.y = highest; p.vy = 0; p.jumps = 0; p.machineRide = undefined; s.bounceChain = 0;
      this.contactReward(p.propRide, enemyX(p.propRide, t), highest);
    }
  }

  private boardImpacts(t: number, prevT: number): void {
    const { s } = this, p = s.p;
    for (const e of s.enemies) {
      if (e.dead || (e.y < 0) !== belowSurface(s) || e.type !== 'board_broken' || prevT >= boardImpactAt(e) || t < boardImpactAt(e)) continue;
      const x = enemyX(e, t), half = TYPES[e.type].w / 2, bottom = GROUND - e.y;
      if (x + half < 0 || x - half > W) continue;
      s.boardShake = 0.1;
      if (s.down > 0) continue;
      if (p.propRide === e) {
        p.vy = -120; p.jumps = 1; p.slide = 0; p.propRide = undefined;
        this.audio.sfx('jump');
      } else if (Math.abs(p.x - x) < half + 4 && p.y > bottom - boardTop(e, t)
        && p.y - (p.slide > 0 ? 10 : 24) < bottom) {
        const left = x - half - 4, right = x + half + 4;
        p.x = left < TRAM_EDGE ? right : right > W - 30 ? left : p.x < x ? left : right;
      }
    }
  }

  // ---------- update ----------
  update(t: number, dt: number): void {
    const { s } = this, p = s.p;
    const prevT = s.lastT, prevX = p.x, prevY = p.y, prevBgx = s.bgx, wasRouteControlled = routeControlsPlayer(s);
    s.lastT = t;
    s.bgx += sectionAt(t).speed * dt;
    s.boardShake = Math.max(0, s.boardShake - dt);
    for (const effect of s.rainbowBoosts) effect.age += dt;
    s.rainbowBoosts = s.rainbowBoosts.filter(effect => effect.age < RAINBOW_BOOST_LABEL_DURATION);
    for (const pop of s.blobPops) { pop.x -= sectionAt(t).speed * dt; pop.age += dt; }
    s.blobPops = s.blobPops.filter(pop => pop.age < BLOB_POP.frames / BLOB_POP.fps);
    for (const blast of s.firecrackerBlasts) {
      blast.x += blast.parallax === undefined ? blast.vx * dt : -(s.bgx - prevBgx) * blast.parallax;
      blast.age += dt;
    }
    const explosion = firecrackersJson.sprites.firecracker_blow;
    s.firecrackerBlasts = s.firecrackerBlasts.filter(blast => blast.age < explosion.frames / explosion.fps);
    this.syncToast = Math.max(0, this.syncToast - dt);
    this.musicToast = Math.max(0, this.musicToast - dt);

    // spawn everything that is about to scroll in
    while (s.ei < s.ev.length) {
      const e = s.ev[s.ei];
      if (spawnTime(e) > t) break;
      s.ei++;
      const enemy = createEnemy(e);
      if (e.type !== 'tomato_train' && e.type !== 'burning_tram' && enemyX(enemy, t) + TYPES[e.type].w < 0) continue;
      s.enemies.push(enemy);
    }

    // player: gone for a moment after dying, then dropped back in
    if (s.down > 0) {
      if (s.deathFlight) {
        const flight = s.deathFlight;
        for (const member of [flight, flight.friend, flight.machine]) {
          if (!member) continue;
          member.x += member.vx * dt;
          member.vy += 500 * dt;
          member.y += member.vy * dt;
          member.angle -= dt * 12;
        }
      }
      const flight = s.deathFlight;
      if (!flight || [flight, flight.friend, flight.machine].every(member => !member || member.x < -32)) {
        s.down -= dt;
        if (s.down <= 0) this.respawn();
      }
    } else {
      // a tram roof carries her back towards the left edge
      if (p.ride) p.x = Math.max(TRAM_EDGE, p.x - p.ride.rel * dt);
      if (s.valkyrien.roofRide && s.valkyrien.phase === 'surface' && p.vy >= 0 && Math.abs(p.y - EXIT_HOUSE_ROOF) < 0.5) {
        p.x -= 145 * dt;
      }
      if (p.propRide && p.vy >= 0) p.x = Math.max(TRAM_EDGE, p.x - p.propRide.rel * dt);
      if (p.machineRide !== undefined && p.vy >= 0 && platformMachines(t).includes(p.machineRide)) {
        p.x = Math.max(TRAM_EDGE, p.x - STATION_VX * dt);
      }
      if (!routeControlsPlayer(s)) {
        if (p.slide > 0) {
          p.x = Math.max(TRAM_EDGE, Math.min(W - 30, p.x + p.slideDirection * slideDistance(p.slide, dt)));
        } else {
          if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) {
            const backwardSpeed = sectionAt(t).speed + 80;
            p.x = Math.max(TRAM_EDGE, p.x - backwardSpeed * dt);
          }
          if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) p.x = Math.min(W - 30, p.x + 130 * dt);
        }
      }
      p.vy += 900 * dt; p.y += p.vy * dt;
      if (!routeControlsPlayer(s)) {
        this.tram(t, prevY);
        this.props(t, prevT, prevY, prevX);
        this.machines(t, prevY);
      }
    }
    this.boardImpacts(t, prevT);
    if (s.deathFlight) {
      const companions = [
        { key: 'friend' as const, x: s.fx, y: s.friend.yHist[0] ?? GROUND, active: true },
        { key: 'machine' as const, ...machinePosition(s, t), active: t >= VICTORIA_WAKE_T && !(t >= RAINBOW_T0 && t < RAINBOW_T1 + 1) },
      ];
      for (const companion of companions) {
        if (!companion.active || s.deathFlight[companion.key]) continue;
        if (s.enemies.some(e => {
          if (e.type !== 'tram' || e.dead) return false;
          const nose = enemyX(e, t), previousNose = enemyX(e, prevT), base = GROUND - e.y;
          return nose <= companion.x + 4 && previousNose >= companion.x - 4
            && companion.y > base - TRAM_ROOF + 2 && companion.y - 24 < base;
        })) s.deathFlight[companion.key] = { x: companion.x, y: companion.y, vx: -520, vy: -240, angle: 0 };
      }
    }
    s.fx += (p.x - 22 - s.fx) * Math.min(1, dt * 4);
    // Automat Victoria stands on the platform until the girls reach her, then follows them
    if (t < VICTORIA_WAKE_T + WAKE_HOPS) s.mx = machineCenter(t); // stays put while she wakes up and hops
    else s.mx += (p.x - 46 - s.mx) * Math.min(1, dt * 2.5);
    updateRainbow(s, t, dt);
    p.rainbowCooldown = Math.max(0, p.rainbowCooldown - dt);
    if (s.rainbow && s.down <= 0 && p.jumps > 0 && !routeControlsPlayer(s)) {
      const contact = ribbonContact(s.rainbow, t, { x: prevX, y: prevY }, p);
      if (contact.hit && contact.point && !p.rainbowContact && p.rainbowCooldown === 0) {
        p.vy = Math.min(p.vy, -RAINBOW_BOOST_SPEED);
        p.y = Math.min(p.y, playerFloor(s));
        p.rainbowCooldown = RAINBOW_BOOST_COOLDOWN;
        s.rainbowBoosts.push({ ...contact.point, age: 0 });
        this.audio.sfx('jump');
      }
      p.rainbowContact = contact.overlapping;
    } else p.rainbowContact = false;
    const dec = (v: number) => Math.max(0, v - dt);
    p.slide = dec(p.slide); p.atk = dec(p.atk); p.cd = dec(p.cd); p.star = dec(p.star);
    s.inv = dec(s.inv); s.shake = dec(s.shake); s.respawn = dec(s.respawn);
    s.healFlash = dec(s.healFlash);

    // friend follows with a delay and helps from chorus 1
    const f = s.friend;
    if (!s.deathFlight) {
      f.yHist.push(s.down > 0 ? GROUND : p.y); if (f.yHist.length > 9) f.yHist.shift();
    }
    f.cd -= dt; f.atk = dec(f.atk);

    for (const st of s.stars) { st.x += st.vx * dt; st.y += st.vy * dt; st.a += dt * 20; }
    const movedStars = s.stars;
    s.stars = s.stars.filter((st) => !st.gone && (st.firecracker || st.x < W + 10 && st.y > 0 && st.y < H + s.valkyrien.camera));
    const taggerX = subwayTaggerX(t), previousTaggerX = subwayTaggerX(prevT) ?? taggerX;
    if (!belowSurface(s) && s.taggerStoppedAt === undefined && taggerX !== null && previousTaggerX !== null) {
      for (const star of s.stars) {
        const previousX = star.x - star.vx * dt, previousY = star.y - star.vy * dt;
        const relative = star.x - taggerX, previousRelative = previousX - previousTaggerX;
        if (star.gone || Math.min(relative, previousRelative) > 13 || Math.max(relative, previousRelative) < -13
          || Math.max(star.y, previousY) < GROUND - 30 || Math.min(star.y, previousY) > GROUND) continue;
        this.consumeProjectile(star);
        s.taggerStoppedAt = t;
        this.audio.sfx('hit');
        this.award(taggerX, GROUND - 30, 300, 1, true);
        break;
      }
    }

    for (const q of s.knocked) {
      if (q.squash !== undefined) {
        q.squash -= dt;
        q.x += q.vx * dt;
        continue;
      }
      q.vy += 900 * dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      const floor = q.enemy.y < 0 ? VALKYRIEN_FLOOR : GROUND;
      if (q.splash && q.y >= floor) {
        q.y = floor;
        this.audio.sfx('hit');
        for (let i = 0; i < 14; i++) s.parts.push({
          x: q.x, y: floor - 1, vx: (Math.random() - 0.5) * 180,
          vy: -20 - Math.random() * 70, life: 0.3 + Math.random() * 0.25,
          c: q.enemy.type === 'pigeon' ? '#a9b8ce' : q.enemy.type === 'gull' ? '#f4f8ff' : '#2bf0ff',
        });
      }
    }
    s.knocked = s.knocked.filter((q) => (q.squash !== undefined ? q.squash > 0 : q.y < (q.enemy.y < 0 ? VALKYRIEN_FLOOR : GROUND)) && q.x > -40 && q.x < W + 40);

    // Droppings remain hazardous after their gull has left or been defeated.
    const ph = p.slide > 0 ? 10 : 24;
    for (const drop of s.droppings) {
      const previousY = drop.y;
      const floor = drop.floor ?? GROUND;
      drop.x -= sectionAt(t).speed * dt;
      if (!drop.landed) {
        drop.vy += 500 * dt;
        drop.y += drop.vy * dt;
        if (drop.y >= floor) { drop.y = floor; drop.landed = true; }
      } else drop.life -= dt;
      if ((floor > GROUND) === belowSurface(s) && drop.life > 0 && s.down <= 0 && s.inv <= 0
        && Math.abs(drop.x - p.x) < (drop.landed ? 9 : 6)
        && Math.max(previousY, drop.y) + 2 >= Math.min(prevY, p.y) - ph
        && Math.min(previousY, drop.y) - 2 <= Math.max(prevY, p.y)) this.hurt(0.25);
    }
    s.droppings = s.droppings.filter(drop => drop.life > 0 && drop.x > -12);

    for (const bubble of s.gums) {
      if (bubble.poppedAt !== undefined || t < bubble.bornAt) continue;
      const current = gumBubblePosition(bubble, t), previous = gumBubblePosition(bubble, prevT);
      for (const star of movedStars) {
        if (star.gone) continue;
        const previousX = star.x - star.vx * dt, previousY = star.y - star.vy * dt;
        const hit = segmentBox(previousX - previous.x, previousY - previous.y,
          (star.x - previousX) - (current.x - previous.x), (star.y - previousY) - (current.y - previous.y),
          -GUM_BUBBLE_WIDTH / 2, -GUM_BUBBLE_HEIGHT / 2, GUM_BUBBLE_WIDTH / 2, GUM_BUBBLE_HEIGHT / 2);
        if (hit !== null) {
          if (star.firecracker) {
            star.x = previousX + star.vx * dt * hit;
            star.y = previousY + star.vy * dt * hit;
          }
          this.consumeProjectile(star);
          this.popGum(bubble, t, current.x, current.y);
          break;
        }
      }
      if (bubble.poppedAt === undefined && s.down <= 0 && s.inv <= 0) {
        const contact = segmentBox(prevX - previous.x, prevY - ph / 2 - previous.y,
          (p.x - prevX) - (current.x - previous.x),
          (p.y - prevY) - (current.y - previous.y),
          -GUM_BUBBLE_WIDTH / 2 - 4, -GUM_BUBBLE_HEIGHT / 2 - ph / 2,
          GUM_BUBBLE_WIDTH / 2 + 4, GUM_BUBBLE_HEIGHT / 2 + ph / 2);
        if (contact !== null) this.hurt(ASSET_STATS.child.damage);
      }
    }
    const popDuration = GUM.sprites.gum_pop.frames / GUM.sprites.gum_pop.fps;
    s.gums = s.gums.filter(bubble => bubble.poppedAt === undefined
      ? t - bubble.bornAt < 6
      : t - bubble.poppedAt < popDuration);

    updateGhosts(s, t, dt);
    updateVice(s, t);
    // enemies
    for (const e of s.enemies) {
      if (e.dead) continue;
      if (e.type === 'child') this.updateChildGum(e, t);
      if (isFighter(e.type)) {
        e.y0 ??= e.y;
        const jump = ninjaJump(e.type, t - e.arr);
        if (isNinjaKind(e.type)) {
          if (!e.fighter) e.fighter = { x: enemyX(e, t), at: t };
          else {
            const distance = e.fighter.x - p.x;
            const fencing = jump.lift === 0 && e.y0 === 0 && p.y >= playerFloor(s) - 0.5
              && distance >= 60 && distance <= 100 && t < e.arr - 0.3;
            e.fighter.x -= e.rel * (fencing ? 0.35 : 1) * Math.max(0, t - e.fighter.at);
            e.fighter.at = t;
          }
        }
        e.y = e.y0 + jump.lift;
      }
      if (e.type === 'tomato_train' || e.type === 'burning_tram') continue;
      const ty = TYPES[e.type], x = enemyX(e, t), ey = GROUND - enemyHeight(e, t);
      if (e.type === 'gull' && x >= 0 && x <= W) {
        e.dropIn = (e.dropIn ?? (0.2 + Math.random() * 0.4)) - dt;
        if (e.dropIn <= 0) {
          s.droppings.push({ x, y: ey, vy: 30, life: 6, landed: false, floor: e.y < 0 ? VALKYRIEN_FLOOR : GROUND });
          e.dropIn = 0.45 + Math.random() * 0.55;
        }
      }
      if (x < enemyExitX(e)) { e.dead = true; e.gone = true; continue; }
      if ((e.y < 0) !== belowSurface(s)) continue;
      if (e.type === 'vintage_scale' && s.down <= 0 && !routeControlsPlayer(s) && p.vy > 0) {
        const top = ey - 6;
        if (prevY <= top && p.y >= top) {
          const crossing = (top - prevY) / (p.y - prevY);
          const playerX = prevX + (p.x - prevX) * crossing;
          const scaleX = enemyX(e, prevT) + (x - enemyX(e, prevT)) * crossing;
          if (Math.abs(playerX - scaleX) < ty.w / 2 + 4) {
            p.y = top; p.vy = -260; p.jumps = 1; p.slide = 0;
            p.ride = undefined; p.propRide = undefined; p.machineRide = undefined;
            this.audio.sfx('ding');
            if (!e.weighed) {
              e.weighed = true;
              this.contactReward(e, x, top);
            }
          }
        }
      }
      if (e.type === 'tram') continue;
      if (isFlame(e.type)) {
        const top = ey - ty.h, previousTop = GROUND - enemyHeight(e, prevT) - ty.h;
        const overlapX = Math.abs(x - p.x) < ty.w / 2 + 4;
        const landing = p.vy > 0 && prevY <= previousTop && p.y >= top;
        const groundedContact = p.jumps === 0 && ey > p.y - ph && top < p.y;
        if (s.down <= 0 && s.inv <= 0 && overlapX && (landing || groundedContact)) this.hurt(ASSET_STATS[e.type].damage);
        continue;
      }
      if (e.type === 'board_broken' || isProp(e.type) || isLamp(e.type) || isTree(e.type) || isStationAsset(e.type) || isNeonCar(e.type) || isNeonLighthouse(e.type) || isNeonStreetProp(e.type) || isBackgroundBuilding(e.type)) {
        if (s.down <= 0 && Math.abs(x - p.x) < ty.w / 2 + 4 && ey > p.y - ph && ey - ty.h < p.y) {
          if (e.type !== 'vintage_scale') this.contactReward(e, x, ey);
          if (s.inv <= 0) this.hurt(ASSET_STATS[e.type].damage);
        }
        continue;
      }
      const h = enemyBodyHeight(e, t), top = ey - h;
      const previousTop = GROUND - enemyHeight(e, prevT) - enemyBodyHeight(e, prevT);
      if ((e.type === 'pigeon' || e.type === 'drone' || e.type === 'gull' || e.type === 'suitcase' || e.type === 'suitcase_fly' || e.type === 'blob_hop') && s.down <= 0 && p.vy > 0 && prevY <= previousTop && p.y >= top) {
        const crossing = (previousTop - prevY) / ((p.y - prevY) - (top - previousTop));
        const playerX = prevX + (p.x - prevX) * crossing;
        const ex = enemyX(e, prevT) + (x - enemyX(e, prevT)) * crossing;
        if (Math.abs(ex - playerX) < ty.w / 2 + 4) {
          if (e.type === 'pigeon' || e.type === 'gull') {
            this.killEnemy(e, x, ey);
            s.knocked.push({ enemy: e, x, y: ey, vx: -e.rel, vy: 90, splash: true });
            p.y = top; p.vy = -300; p.jumps = 1; p.slide = 0;
            p.ride = undefined; p.propRide = undefined; p.machineRide = undefined;
            this.audio.sfx('jump');
            this.award(x, top, ASSET_STATS[e.type].points, ++s.bounceChain, true);
            continue;
          }
          if (e.type === 'suitcase') {
            this.killEnemy(e, x, ey);
            s.knocked.push({ enemy: e, x, y: ey, vx: -e.rel, vy: 0, splash: false, squash: 0.6 });
            p.y = top; p.vy = -300; p.jumps = 1; p.slide = 0;
            p.ride = undefined; p.propRide = undefined; p.machineRide = undefined;
            this.audio.sfx('jump');
            this.award(x, top, ASSET_STATS[e.type].points, ++s.bounceChain, true);
            continue;
          }
          if (s.inv <= 0) this.hurt(ASSET_STATS[e.type].damage);
        }
      }
      if (e.type === 'suitcase' && p.slide > 0 && s.down <= 0
        && Math.abs(x - p.x) < ty.w / 2 + 4 && ey > p.y - 10 && top < p.y) {
        e.dead = true;
        s.knocked.push({ enemy: e, x, y: ey, vx: p.slideDirection * 260, vy: -240, splash: false });
        this.audio.sfx('hit');
        this.award(x, top, ASSET_STATS[e.type].points, 1, true);
        continue;
      }
      for (const st of s.stars) {
        if (e.dead || ty.pickup || ty.solid || st.gone) continue;
        const hit = st.firecracker
          ? segmentBox(st.x - st.vx * dt, st.y - st.vy * dt, st.vx * dt, st.vy * dt,
            x - ty.w / 2 - 4, ey - h - 3, x + ty.w / 2 + 4, ey + 3)
          : Math.abs(st.x - x) < ty.w / 2 + 4 && st.y > ey - h - 3 && st.y < ey + 3 ? 1 : null;
        if (hit !== null) {
          if (st.firecracker) { st.x -= st.vx * dt * (1 - hit); st.y -= st.vy * dt * (1 - hit); }
          this.consumeProjectile(st); this.hitEnemy(e, x, ey, e.hp);
        }
      }
      if (e.dead) continue;
      if (!s.deathFlight?.friend && t > barT(34) && f.cd <= 0 && !ty.pickup && !ty.solid && x > s.fx - 8 && x < s.fx + 16 && e.y === 0) {
        f.cd = 1.1; f.atk = 0.18; this.killEnemy(e, x, ey);
        this.award(x, ey - 8, Math.round(ASSET_STATS[e.type].points * 75 / defaultAssetStats(e.type).points), 1, true);
      }
      if (e.dead) continue;
      const overlapX = Math.abs(x - p.x) < ty.w / 2 + 4, overlapY = ey > p.y - ph && ey - h < p.y;
      if (overlapX && overlapY && s.down <= 0) {
        if (ty.pickup) {
          e.dead = true; this.audio.sfx('coin');
          const stats = ASSET_STATS[e.type];
          if (e.type === 'firecracker') s.firecrackers += stats.ammo;
          else s.ammo += stats.ammo;
          if (stats.powerSeconds > 0) {
            s.power = t + stats.powerSeconds;
            s.pops.push({ x, y: ey - 20, txt: 'PIP! ★★★', life: 1.2, c: '#7cf' });
          }
          if (isPowerup(e.type)) this.collectHealth(e.type, x, ey);
          else {
            if (e.type !== 'terminal' && e.type !== 'firecracker') s.tickets++;
            s.score += stats.points;
            s.hp = Math.min(PLAYER_MAX_HP, s.hp + stats.healing);
            if (stats.points > 0) s.pops.push({ x, y: ey - 8, txt: `+${stats.points}`, life: 0.5, c: '#ffd84a' });
          }
        } else if (s.inv <= 0 && !e.ghost?.gaveUp && !(e.type === 'blob_hop' && hopPose(e, t).frame < 2)) {
          this.hurt(ASSET_STATS[e.type].damage);
          if (isGhost(e.type) && ASSET_STATS[e.type].damage > 0) {
            e.ghost ??= { x, base: ey, vx: -e.rel, following: false };
            e.ghost.gaveUp = true;
            e.ghost.following = false;
          }
        }
      }
    }
    if (!belowSurface(s) && t >= KAOS_START && t < KAOS_END) {
      for (const st of movedStars) {
        if (st.gone) continue;
        const previousX = st.x - st.vx * dt, previousY = st.y - st.vy * dt;
        const targets = ACTORS.flatMap(actor => {
          if (s.monsters[actor]?.defeatedAt !== undefined) return [];
          const pose = monsterPose(actor, t, s.bgx);
          const previous = monsterPose(actor, Math.max(KAOS_START, prevT), prevBgx);
          const hit = segmentBox(previousX - previous.x, previousY - previous.y,
            st.x - previousX - (pose.x - previous.x), st.y - previousY - (pose.y - previous.y),
            4, 1, 44, 48);
          return hit === null ? [] : [{ actor, pose, hit }];
        }).sort((a, b) => a.hit - b.hit);
        const target = targets[0];
        if (!target) continue;
        if (st.firecracker) {
          st.x = previousX + st.vx * dt * target.hit;
          st.y = previousY + st.vy * dt * target.hit;
        }
        this.consumeProjectile(st, KAOS_PARALLAX);
        const monster = s.monsters[target.actor] ??= { hp: MONSTER_HP };
        monster.hp = Math.max(0, monster.hp - (st.firecracker ? firecrackersJson.boss_damage : 1));
        monster.hitAt = t;
        this.audio.sfx('hit');
        if (monster.hp === 0) {
          monster.defeatedAt = t;
          this.award(target.pose.x + 24, target.pose.y, MONSTER_STATS[ACTOR_MONSTER[target.actor]].points, 1, true);
        } else {
          this.burst(st.x, st.y, '#fff', 4);
        }
      }
    }
    // Resolve stomp crossings before landing, including fast falls that cross an enemy and the ground in one frame.
    resolveValkyrien(s, t, dt, prevY);
    const screenY = p.y - s.valkyrien.camera;
    const offscreen = p.x + 16 <= 0 || p.x - 16 >= W || screenY <= 0 || screenY - 32 >= H;
    p.offscreenTime = s.down <= 0 && !wasRouteControlled && !routeControlsPlayer(s) && offscreen ? p.offscreenTime + dt : 0;
    if (p.offscreenTime >= OFFSCREEN_RECOVERY_TIME) {
      p.x = PX;
      p.y = clampStationY(s, playerFloor(s) - 35, 32);
      p.vy = 0; p.jumps = 1; p.slide = 0; p.offscreenTime = 0;
      p.ride = undefined; p.propRide = undefined; p.machineRide = undefined;
      s.valkyrien.roofRide = false;
      s.fx = p.x - 22; s.mx = p.x - 46; s.friend.yHist = [p.y];
    }
    s.enemies = s.enemies.filter((e) => !e.gone && !(e.dead && enemyX(e, t) < enemyExitX(e)));
    if (p.ride?.dead) p.ride = undefined;

    // boss
    if (bossVisible(t) && s.boss.hp > 0) {
      const bx = bossX(t);
      for (const st of s.stars) {
        const hit = st.firecracker
          ? segmentBox(st.x - st.vx * dt, st.y - st.vy * dt, st.vx * dt, st.vy * dt,
            bx - 42, GROUND - 124, bx + 42, GROUND)
          : st.x > bx - 42 && st.x < bx + 42 && st.y > GROUND - 124 && st.y < GROUND ? 1 : null;
        if (!st.gone && s.boss.hp > 0 && hit !== null) {
          if (st.firecracker) { st.x -= st.vx * dt * (1 - hit); st.y -= st.vy * dt * (1 - hit); }
          this.consumeProjectile(st);
          s.boss.hp = Math.max(0, s.boss.hp - 2 * (st.firecracker ? firecrackersJson.boss_damage : 1)); s.boss.hit = 0.1; s.score += 30;
          s.pops.push({ x: st.x, y: st.y - 8, txt: '+30', life: 0.7, c: '#ffe14a' });
          this.burst(st.x, st.y, '#ff0', 5);
        }
      }
      s.boss.hit = dec(s.boss.hit);
    }
    if (bossVisible(t) && s.boss.hp === 0 && !s.bossDeath) {
      s.bossDeath = createBossDeath(t);
      s.score += BOSS_STATS.points;
      s.pops.push({ x: bossX(s.bossDeath.boomAt), y: GROUND - 90, txt: `+${BOSS_STATS.points}`, life: BOSS_KILL_POP_LIFE, c: '#ffe14a', bossKill: { startsAt: s.bossDeath.boomAt } });
    }
    if (s.bossDeath) advanceBossDeath(s.bossDeath, t, s.valkyrien.camera);
    s.stars = s.stars.filter(st => !st.firecracker || !st.gone && st.x < W + 24 && st.y > -24 && st.y < H + s.valkyrien.camera + 24);
    if (t >= FINAL_HIT && !s.final) {
      s.final = true; s.shake = 0.6;
      const points = 2000;
      s.score += points;
      const popupY = GROUND - (s.pops.some(pop => pop.bossKill && t >= pop.bossKill.startsAt && t < pop.bossKill.startsAt + pop.life) ? 72 : 90);
      s.pops.push({ x: bossX(t), y: popupY, txt: `+${points}`, life: 1.2, c: '#ffe14a' });
      for (let i = 0; i < 6; i++) this.burst(bossX(t) + (Math.random() - 0.5) * 60, GROUND - 40 + (Math.random() - 0.5) * 50, ['#ff0', '#f5d', '#6ff', '#fff'][i % 4], 24);
      s.enemies.forEach((e) => (e.dead = true));
    }
    if (t >= FINAL_HIT && !s.won) {
      s.won = true; this.mode = 'celebrate';
      this.keys.clear();
      this.run.finished();
      s.celebration = {
        elapsed: 0, bgx: s.bgx,
        victoria: { x: p.x, y: p.y },
        friend: { x: s.fx, y: s.friend.yHist[0] ?? GROUND },
        machine: machinePosition(s, t),
      };
      try { s.best = Math.max(Number(localStorage.getItem(BEST_KEY)) || 0, s.score); localStorage.setItem(BEST_KEY, String(s.best)); }
      catch { s.best = s.score; }
    }

    this.updateParticles(dt);
    for (const q of s.pops) if (!q.bossKill) { q.y -= 20 * dt; q.life -= dt; }
    s.pops = s.pops.filter(q => q.bossKill ? t < q.bossKill.startsAt + q.life : q.life > 0);
  }

  private updateParticles(dt: number): void {
    for (const q of this.s.parts) { q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 300 * dt; q.life -= dt; }
    this.s.parts = this.s.parts.filter((q) => q.life > 0);
  }
}

/** True when time is within 90 ms of a beat. */
function nearBeat(t: number): boolean {
  const ph = ((((t - PH) / BEAT) % 1) + 1) % 1;
  return Math.min(ph, 1 - ph) * BEAT < 0.09;
}
