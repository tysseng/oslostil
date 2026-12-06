// Two-player mode (?twoplayer): a second game on a canvas under the first, driven by the same song clock.
// The top game owns the song and the menus; the bottom one has no soundtrack and only mirrors the top one's
// start, pause, seek and end. Each player has an own key set, mapped onto the codes Game already knows.
import { AudioEngine } from './audio';
import { H, W } from './config';
import { Game, type Mode } from './game';
import { R, RES, ctx, drawToContext, resetTransform, text } from './render/draw';
import { drawCelebration, drawGame, drawPause, drawWin, setTitleControls, type TitleControls } from './render/screens';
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

const TITLE_CONTROLS: TitleControls = (musicMuted, gamepad, pads) => [
  gamepad ? `1: KONTROLLER  ${gamepad.short}` : '1: PILER/SPACE HOPP/SKLI/LØP  X/J SLÅ  C/K KAST  V/L FYR',
  gamepad && pads > 1 ? `2: KONTROLLER  ${gamepad.short}` : '2: W HOPP  S SKLI  A/D LØP  F SLÅ  G KAST  H FYR',
  `ENTER START  P PAUSE  ESC INTRO  M MUSIKK (${musicMuted ? 'AV' : 'PÅ'})`,
];
const NOTE_HTML = '<b>↑/↓ + Enter</b> enkeltspiller eller duell · <b>Spiller 1:</b> piltaster + X/C/V eller J/K/L'
  + ' · <b>Spiller 2:</b> WASD + F/G/H · <b>P</b> pause · <b>Esc</b> intro · <b>M</b> musikk';

/** True when the page was opened with ?twoplayer (or ?twoplayer=1/true). */
export function twoPlayerRequested(search = location.search): boolean {
  const value = new URLSearchParams(search).get('twoplayer');
  return value !== null && !['0', 'false', 'no'].includes(value.toLowerCase());
}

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
  /** highscore placement shown on the win screen */
  place(score: number): number;
}

export class TwoPlayer {
  readonly bottom: Game;
  readonly canvas = document.createElement('canvas');
  private readonly context: CanvasRenderingContext2D;
  /** players chosen on the title screen */
  choice: 1 | 2 = 2;
  /** players in the current run */
  players: 1 | 2 = 2;
  private seen: Game['s'];
  private lastMode: Mode;

  constructor(readonly top: Game, screen: HTMLElement, private readonly host: TwoPlayerHost) {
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
    screen.after(this.canvas);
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

  private keyDown(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey || this.host.frontPageActive()) return;
    const mode = this.top.mode;
    if (mode === 'highscore') {
      // No typed initials with two players on one keyboard; the arrows still pick letters.
      if (/^[a-z]$/i.test(e.key)) { e.preventDefault(); e.stopPropagation(); }
      return;
    }
    if (e.target instanceof HTMLElement && (e.target.isContentEditable || e.target.closest('textarea, input, select, button'))) return;
    if (mode === 'title') {
      if (['ArrowUp', 'ArrowDown', 'KeyW', 'KeyS'].includes(e.code)) {
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) this.choice = this.choice === 1 ? 2 : 1;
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
  }

  /** Mirrors the top game's run onto the bottom one. */
  private sync(): void {
    const a = this.top, b = this.bottom;
    if (a.s !== this.seen) {
      this.seen = a.s;
      // the run starts (or is seeked by the dev tools); players are chosen only when leaving the title
      if (this.lastMode === 'title' || this.lastMode === 'loading') this.players = this.choice;
      if (this.players === 2 && (a.mode === 'play' || a.mode === 'pause')) b.seek(a.s.lastT);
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
    if (this.top.mode === 'title' && !this.host.frontPageActive()) {
      resetTransform();
      this.drawChoice();
    }
    this.canvas.hidden = this.top.mode === 'editor';
    drawToContext(this.context, () => {
      resetTransform();
      if (b.mode === 'play' || b.mode === 'pause') {
        drawGame(b, b.s.lastT, false);
        if (b.mode === 'pause' && !b.cleanPause) drawPause();
      } else if (b.mode === 'celebrate') drawCelebration(b);
      else if (b.mode === 'win') drawWin(b, now / 1000, this.host.place(b.s.score), this.won(b));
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

  private drawChoice(): void {
    ctx.save();
    for (const players of [1, 2] as const) {
      const y = 112 + (players - 1) * 12, chosen = players === this.choice;
      text(`${chosen ? '>' : ' '} ${players === 1 ? 'ENKELTSPILLER' : 'DUELL'}`, 12, y, chosen ? '#ff2bd6' : '#ccc', 6);
    }
    ctx.restore();
  }
}
