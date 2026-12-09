// Two-player mode (?twoplayer): a second game on a canvas under the first, driven by the same song clock.
// The top game owns the song and the menus; the bottom one has no soundtrack and only mirrors the top one's
// start, pause, seek and end. Each player has an own key set, mapped onto the codes Game already knows.
// With ?maximize the bottom screen is only shown for a duel, which starts after a 3-2-1 countdown.
import { AudioEngine } from './audio';
import { H, W } from './config';
import { Game, type Mode } from './game';
import { R, RES, ctx, drawToContext, resetTransform, text } from './render/draw';
import { drawCelebration, drawGame, drawHighscore, drawPause, drawWin, setTitleControls, type TitleControls } from './render/screens';
import type { Scoreboard } from './scoreboard';
import { Highscores, type EntryKey } from './ui/highscores';
import './two-player.css';

export type Action = 'jump' | 'down' | 'left' | 'right' | 'slash' | 'throw' | 'firecracker';

/** The code Game.keyDown expects for each action. */
const GAME_CODES: Record<Action, string> = {
  jump: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight',
  slash: 'KeyX', throw: 'KeyC', firecracker: 'KeyV',
};

/** Keyboard layout per player; the second controller sends player 2's keys (see gamepad-controls.ts). */
export const PLAYER_KEYS: readonly Readonly<Record<string, Action>>[] = [
  // Player 1 (top) keeps the default one-player bindings.
  {
    ArrowUp: 'jump', Space: 'jump', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
    KeyX: 'slash', KeyJ: 'slash', KeyC: 'throw', KeyK: 'throw', KeyV: 'firecracker', KeyL: 'firecracker',
  },
  { KeyW: 'jump', KeyS: 'down', KeyA: 'left', KeyD: 'right', KeyF: 'slash', KeyG: 'throw', KeyH: 'firecracker' },
];

/** Initials entry keys per player; both players enter theirs at the same time. */
const ENTRY_KEYS: readonly Readonly<Record<string, EntryKey>>[] = [
  { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Enter: 'enter' },
  { KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right', KeyF: 'enter' },
];

const TITLE_CONTROLS: TitleControls = (musicMuted, gamepad, pads) => [
  gamepad ? `1: KONTROLLER  ${gamepad.short}` : '1: PILER/SPACE HOPP/SKLI/LØP  X/J SLÅ  C/K KAST  V/L FYR',
  gamepad && pads > 1 ? `2: KONTROLLER  ${gamepad.short}` : '2: W HOPP  S SKLI  A/D LØP  F SLÅ  G KAST  H FYR',
  `ENTER START  P PAUSE  ESC INTRO  M MUSIKK (${musicMuted ? 'AV' : 'PÅ'})`,
];
const NOTE_HTML = '<b>↑/↓ + Enter</b> enkeltspiller eller duell · <b>Spiller 1:</b> piltaster + X/C/V eller J/K/L'
  + ' · <b>Spiller 2:</b> WASD + F/G/H · <b>P</b> pause · <b>Esc</b> intro · <b>M</b> musikk';

/** Seconds counted down on both screens before a duel starts in maximized mode. */
const COUNTDOWN_SECONDS = 3;

/** Gives Game a key event with another code, while the browser default is still handled on the real one. */
function remap(e: KeyboardEvent, code: string): KeyboardEvent {
  return { code, key: e.key, repeat: e.repeat, preventDefault: () => e.preventDefault() } as KeyboardEvent;
}

/**
 * Audio for the bottom game: it reads the top game's song clock and plays its effects, but never starts,
 * pauses or mutes the song.
 */
class FollowerAudio {
  constructor(private readonly leader: AudioEngine) {}
  get musicMuted(): boolean { return this.leader.musicMuted; }
  get syncOffset(): number { return this.leader.syncOffset; }
  time(): number { return this.leader.time(); }
  duration(): number | null { return this.leader.duration(); }
  sfx(kind: Parameters<AudioEngine['sfx']>[0]): void { this.leader.sfx(kind); }
  play(): void {}
  pause(): void {}
  resume(): void {}
  toggleMusic(): void {}
  nudgeSync(): void {}
}

const RUNNING: readonly Mode[] = ['play', 'pause', 'celebrate', 'win', 'highscore'];

export interface TwoPlayerHost {
  frontPageActive(): boolean;
  /** player 1's initials entry */
  highscores: Highscores;
  /** player 1's scoreboard; player 2 gets a partner board with an own score server session */
  scoreboard: Scoreboard;
}

export class TwoPlayer {
  readonly bottom: Game;
  readonly canvas = document.createElement('canvas');
  /** wraps the bottom canvas and player 2's initials entry */
  private readonly screen = document.createElement('div');
  /** player 2's initials entry */
  readonly highscores: Highscores;
  private readonly context: CanvasRenderingContext2D;
  /** players chosen on the title screen */
  choice: 1 | 2 = 2;
  /** players in the current run */
  players: 1 | 2 = 2;
  private seen: Game['s'];
  private lastMode: Mode;
  /** performance.now() when the duel countdown began (maximized mode); null when none is running */
  private countdownStart: number | null = null;

  constructor(readonly top: Game, screen: HTMLElement, private readonly host: TwoPlayerHost, readonly maximize = false) {
    this.bottom = new Game(new FollowerAudio(top.audio) as unknown as AudioEngine, top.debug);
    this.bottom.mode = 'title';
    this.seen = top.s;
    this.lastMode = top.mode;
    this.canvas.className = 'player-two';
    this.canvas.width = W * RES;
    this.canvas.height = H * RES;
    this.canvas.setAttribute('aria-label', 'Spiller 2');
    this.context = this.canvas.getContext('2d')!;
    this.context.imageSmoothingEnabled = false;
    this.screen.className = 'player-two-screen';
    this.screen.hidden = maximize;
    this.screen.append(this.canvas);
    screen.after(this.screen);
    this.bottom.run = host.scoreboard.partner();
    this.highscores = new Highscores(this.bottom, this.screen, this.bottom.run as Scoreboard, 2);
    this.highscores.partner = host.highscores;
    host.highscores.partner = this.highscores;
    document.body.classList.add('two-player');
    const note = document.querySelector('.note');
    if (note) note.innerHTML = NOTE_HTML;
    setTitleControls(TITLE_CONTROLS);
    // Capture phase: runs before main.ts and the highscore initials field see the key.
    addEventListener('keydown', (e) => this.keyDown(e), { capture: true });
    addEventListener('keyup', (e) => this.keyUp(e), { capture: true });
  }

  private playerOf(code: string): { game: Game; action: Action } | null {
    for (const [index, keys] of PLAYER_KEYS.entries()) {
      const action = keys[code];
      if (!action) continue;
      // In a one-player run both key sets steer the top game.
      return { game: index === 1 && this.players === 2 ? this.bottom : this.top, action };
    }
    return null;
  }

  private entryOf(code: string): { highscores: Highscores; key: EntryKey } | null {
    for (const [index, keys] of ENTRY_KEYS.entries()) {
      const key = keys[code];
      if (!key) continue;
      // In a one-player run both key sets enter player 1's initials.
      return { highscores: index === 1 && this.players === 2 ? this.highscores : this.host.highscores, key };
    }
    return null;
  }

  private keyDown(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey || this.host.frontPageActive()) return;
    const mode = this.top.mode;
    if (mode === 'highscore') {
      const entry = this.entryOf(e.code);
      if (entry) {
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat || entry.key !== 'enter') entry.highscores.press(entry.key);
        return;
      }
      // No typed initials with two players on one keyboard; each player picks letters with own keys.
      if (/^[a-z]$/i.test(e.key)) { e.preventDefault(); e.stopPropagation(); }
      return;
    }
    if (mode === 'title' && this.counting) {
      // nothing else happens on the intro while counting down; Esc goes back to it
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') this.countdownStart = null;
      return;
    }
    if (e.target instanceof HTMLElement && (e.target.isContentEditable || e.target.closest('textarea, input, select, button'))) return;
    if (mode === 'title') {
      if (['ArrowUp', 'ArrowDown', 'KeyW', 'KeyS'].includes(e.code)) {
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) this.choice = this.choice === 1 ? 2 : 1;
      } else if (e.code === 'Enter' || e.code === 'Space') {
        if (e.repeat) return;
        // known before the run starts, so a maximized one-player run never flashes the split screen
        this.players = this.choice;
        if (this.maximize && this.choice === 2) {
          e.preventDefault();
          e.stopPropagation();
          this.top.audio.unlock();
          this.countdownStart = performance.now();
        }
      }
      return;
    }
    if ((mode === 'celebrate' || mode === 'win') && e.code === 'Enter' && this.players === 2) {
      this.bottom.keyDown(remap(e, 'Enter')); // the top game gets it from main.ts
      return;
    }
    if (mode !== 'play' && mode !== 'pause') return;
    const target = this.playerOf(e.code);
    if (target) {
      e.preventDefault();
      e.stopPropagation();
      target.game.keyDown(remap(e, GAME_CODES[target.action]));
    }
  }

  private keyUp(e: KeyboardEvent): void {
    const target = this.playerOf(e.code);
    if (target) target.game.keyUp(remap(e, GAME_CODES[target.action]));
    if (e.code === 'Enter') this.bottom.keyUp(e);
  }

  /** Matches the bottom canvas to the top one's on-screen size. */
  fit(width: string, height: string): void {
    this.canvas.style.width = width;
    this.canvas.style.height = height;
    this.screen.style.setProperty('--game-scale', String(parseFloat(width) / W));
  }

  /** The duel countdown is showing (maximized mode). */
  get counting(): boolean {
    return this.countdownStart !== null;
  }

  /** Both screens are on the page; maximized mode only shows them for a duel. */
  get split(): boolean {
    if (!this.maximize || this.counting) return true;
    return this.players === 2 && RUNNING.includes(this.top.mode);
  }

  /** Called at the start of every frame, before anything is drawn: starts the duel when the countdown ends. */
  tick(now: number): void {
    if (this.countdownStart === null) return;
    if (this.top.mode !== 'title' || this.host.frontPageActive()) this.countdownStart = null;
    else if (now - this.countdownStart >= COUNTDOWN_SECONDS * 1000) {
      this.countdownStart = null;
      this.players = 2;
      this.top.start();
    }
  }

  /** Mirrors the top game's run onto the bottom one. */
  private sync(): void {
    const a = this.top, b = this.bottom;
    if (a.s !== this.seen) {
      this.seen = a.s;
      // the run starts (or is seeked by the dev tools); players are chosen only when leaving the title
      if (this.lastMode === 'title' || this.lastMode === 'loading') this.players = this.choice;
      if (this.players === 2 && (a.mode === 'play' || a.mode === 'pause')) {
        b.seek(a.s.lastT);
        // player 2's own run on the scoreboard (the top game reports player 1's from start())
        if (this.lastMode === 'title' || this.lastMode === 'loading') b.run.started();
      }
    }
    this.lastMode = a.mode;
    if (this.players === 1 || !RUNNING.includes(a.mode)) {
      if (b.mode !== 'title') b.intro();
      return;
    }
    if (a.mode === 'pause' && b.mode === 'play') b.pause(a.cleanPause);
    else if (a.mode === 'play' && b.mode === 'pause') b.resume();
    else if (a.mode === 'highscore' && (b.mode === 'celebrate' || b.mode === 'win')) {
      b.keys.clear();
      b.mode = 'highscore';
    }
  }

  /** Called once per frame from main.ts, after the top game has been updated and drawn. */
  frame(now: number, dt: number): void {
    this.sync();
    const b = this.bottom;
    b.tickWin(now, dt);
    if (b.mode === 'play') b.update(this.top.audio.time(), dt);
    const countdown = this.countdownStart === null ? null : COUNTDOWN_SECONDS - Math.floor((now - this.countdownStart) / 1000);
    if (countdown !== null) {
      resetTransform();
      this.drawCountdown(countdown);
    } else if (this.top.mode === 'title' && !this.host.frontPageActive()) {
      resetTransform();
      this.drawChoice();
    }
    this.screen.hidden = this.top.mode === 'editor' || !this.split;
    this.highscores.tick(now);
    drawToContext(this.context, () => {
      resetTransform();
      if (countdown !== null) this.drawCountdown(countdown);
      else if (b.mode === 'play' || b.mode === 'pause') {
        drawGame(b, b.s.lastT, false);
        if (b.mode === 'pause' && !b.cleanPause) drawPause();
      } else if (b.mode === 'celebrate') drawCelebration(b);
      else if (b.mode === 'win') drawWin(b, now / 1000, this.highscores.place(b.s.score), this.won(b));
      else if (b.mode === 'highscore') drawHighscore(now / 1000);
      else R(0, 0, W, H, '#000');
      resetTransform();
    });
  }

  /** In a duel only the higher score wins; a tie is a win for both. */
  won(game: Game): boolean {
    if (this.players === 1) return true;
    const other = game === this.top ? this.bottom : this.top;
    return game.s.score >= other.s.score;
  }

  /** Empty black screen with a big number; the CSS frame around the canvas stays. */
  private drawCountdown(count: number): void {
    R(0, 0, W, H, '#000');
    text(String(Math.max(1, count)), W / 2, H / 2 - 24, '#ff2bd6', 48, 'center');
  }

  private drawChoice(): void {
    ctx.save();
    for (const players of [1, 2] as const) {
      const y = 112 + (players - 1) * 12, chosen = players === this.choice;
      text(`${chosen ? '>' : ' '} ${players === 1 ? 'ENKELTSPILLER' : 'DUELL'}`, 12, y, chosen ? '#ff2bd6' : '#ccc', 6);
    }
    ctx.restore();
  }
}
