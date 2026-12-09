// Game controller support (Nintendo Switch Pro Controller and other Switch-style pads over USB).
// The Gamepad API is polled once per frame and turned into the same keyboard events as a real keyboard,
// so the game, menus and highscore entry need no controller-specific code.
import { gamepadLayout, type Button, type GamepadLayout } from '../gamepad-layouts';
import './gamepad-controls.css';

const KEY_NAMES: Record<string, string> = {
  ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown', ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight',
  Space: ' ', KeyX: 'x', KeyC: 'c', KeyV: 'v', KeyS: 's', KeyP: 'p', KeyE: 'e', KeyM: 'm', Enter: 'Enter',
  KeyW: 'w', KeyA: 'a', KeyD: 'd', KeyF: 'f', KeyG: 'g', KeyH: 'h',
};

/** While playing, the second pad in two-player mode sends player 2's keys (WASD + F/G/H) instead of player 1's. */
const PLAYER_TWO_KEYS: Record<string, string> = {
  ArrowUp: 'KeyW', Space: 'KeyW', ArrowDown: 'KeyS', ArrowLeft: 'KeyA', ArrowRight: 'KeyD',
  KeyX: 'KeyF', KeyC: 'KeyG', KeyV: 'KeyH',
};
/** On the initials screen both players enter theirs at once, so the second pad sends player 2's entry keys. */
const PLAYER_TWO_ENTRY_KEYS: Record<string, string> = {
  ArrowUp: 'KeyW', ArrowDown: 'KeyS', ArrowLeft: 'KeyA', ArrowRight: 'KeyD', Enter: 'KeyF',
};

/** Button indices in the browser's "standard" layout, used for the Pro Controller. Labels are Nintendo's: B is the bottom face button. */
const STANDARD: Partial<Record<Button, number>> = {
  b: 0, a: 1, y: 2, x: 3, l: 4, r: 5, zl: 6, zr: 7, minus: 8, plus: 9, up: 12, down: 13, left: 14, right: 15,
};
/** Unmapped Switch-layout USB pads (e.g. HORI, PowerA): the D-pad is a hat switch on axis 9. */
const GENERIC: Partial<Record<Button, number>> = {
  y: 0, b: 1, a: 2, x: 3, l: 4, r: 5, zl: 6, zr: 7, minus: 8, plus: 9,
};
const HAT_AXIS = 9;

const MENU_BUTTONS: Button[] = ['a', 'b', 'plus'];
const DIRECTIONS: [Button, string][] = [['up', 'ArrowUp'], ['down', 'ArrowDown'], ['left', 'ArrowLeft'], ['right', 'ArrowRight']];
/**
 * Input sources that hold a direction. They never re-trigger a key that is already down, but a button does
 * (R while the stick holds down, ZR while X is held): it sends a fresh keyup + keydown, so it acts again.
 */
const DIRECTION_SOURCES = new Set(['up', 'down', 'left', 'right', 'stick-x', 'stick-y']);

/**
 * Garbage detection: a new pad is ignored for `settleMs`; it is switched off if `bursts` frames within 2 s each
 * flip `burstButtons` or more buttons at once, or a single button flips more than `togglesPerSecond` times in 1 s.
 */
const GARBAGE = { settleMs: 1000, burstButtons: 3, bursts: 3, togglesPerSecond: 30 };

interface Watch {
  id: string;
  /** when the pad was first seen */
  seen: number;
  prev: boolean[];
  /** times of frames where several buttons changed at once */
  bursts: number[];
  /** per button: times it changed in the last second */
  toggles: number[][];
  bad: boolean;
}

/** Stick deflection that presses an arrow key, and the lower one that lets go of it again. */
const STICK = { press: 0.5, pressUp: 0.65, release: 0.3 };

export interface GamepadHost {
  mode(): string;
  frontPage(): boolean;
  /** where synthesized keys go: the focused initials field during highscore entry, otherwise the canvas */
  keyTarget(): HTMLElement;
  /** players that can each have a pad (two-player mode); defaults to 1, where every pad steers the same player */
  players?(): number;
  /** true while no keys should be sent, e.g. while the button mapping page is open */
  suspended?(): boolean;
}

/** A controller as listed on the mapping page. */
export interface ControllerInfo {
  index: number;
  id: string;
  /** browser's standard mapping (Pro Controller) or the Switch HID order (other Switch-style pads) */
  standard: boolean;
  state: 'settling' | 'ready' | 'off';
  /** 1 or 2; 0 while it is not in use */
  player: number;
}

export class GamepadControls {
  readonly status = document.createElement('p');
  /** input source (button name) -> key code sent on press, so the matching keyup goes out even if the mode changed */
  private readonly held = new Map<string, string>();
  /** which key each button sends while playing */
  layout: GamepadLayout = gamepadLayout();
  /** buttons held on the controllers in use, also while suspended */
  pressed = new Set<Button>();
  /** every connected controller, updated each tick */
  controllers: ControllerInfo[] = [];
  private shownStatus = '';
  private readonly watch = new Map<number, Watch>();

  /**
   * 'none' until the browser reports a controller (browsers only do that after a button on it is pressed),
   * 'off' when every connected pad was switched off for sending garbage.
   */
  get state(): 'none' | 'connected' | 'off' {
    const pads = this.pads();
    if (!pads.length) return 'none';
    return pads.some((p) => !this.watch.get(p.index)?.bad) ? 'connected' : 'off';
  }

  /** True while a controller is plugged in that has not been switched off for sending garbage. */
  get connected(): boolean { return this.state === 'connected'; }

  /** Controllers in use: plugged in, settled and not switched off. */
  get count(): number { return this.used; }
  private used = 0;

  constructor(private readonly host: GamepadHost) {
    this.status.className = 'gamepad-status';
    this.status.setAttribute('role', 'status');
    document.body.append(this.status);
    addEventListener('blur', () => this.releaseAll());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.releaseAll(); });
  }

  /** Reads the controllers and sends key events for what changed. Call once per frame. */
  tick(now = performance.now()): void {
    const pads = this.pads().filter((pad) => this.trusted(pad, now)).sort((a, b) => a.index - b.index);
    for (const index of this.watch.keys()) if (!this.pads().some((p) => p.index === index)) this.watch.delete(index);
    this.used = pads.length;
    this.showStatus();
    // first pad (lowest index) is player 1, the next one player 2; any extra pads join the last player
    const players = Math.max(1, Math.min(this.host.players?.() ?? 1, pads.length));
    this.controllers = this.pads().sort((a, b) => a.index - b.index).map((pad) => {
      const rank = pads.indexOf(pad);
      return {
        index: pad.index, id: pad.id, standard: pad.mapping === 'standard',
        state: this.watch.get(pad.index)?.bad ? 'off' : rank < 0 ? 'settling' : 'ready',
        player: rank < 0 ? 0 : Math.min(rank, players - 1) + 1,
      };
    });
    this.pressed = new Set(pads.flatMap((pad) => [...buttons(pad)]));
    if (!pads.length || document.hidden || this.host.mode() === 'editor' || this.host.suspended?.()) return this.releaseAll();

    const next = new Map<string, string>();
    for (let player = 0; player < players; player++) {
      this.read(next, pads.filter((_, rank) => Math.min(rank, players - 1) === player), player);
    }
    this.apply(next);
  }

  /** Adds what one player's pads hold to `next`; sources are prefixed with the player number (none for player 1). */
  private read(next: Map<string, string>, pads: Gamepad[], player: number): void {
    const prefix = player ? `${player + 1}:` : '';
    const pressed = new Set<Button>();
    let sx = 0, sy = 0;
    for (const pad of pads) {
      for (const button of buttons(pad)) pressed.add(button);
      const [x = 0, y = 0] = pad.axes;
      if (Math.abs(x) > Math.abs(sx)) sx = x;
      if (Math.abs(y) > Math.abs(sy)) sy = y;
    }

    const menu = this.host.frontPage() || this.host.mode() !== 'play';
    const entry = !this.host.frontPage() && this.host.mode() === 'highscore';
    const own = (code: string) => (!player || (menu && !entry) ? code : (entry ? PLAYER_TWO_ENTRY_KEYS : PLAYER_TWO_KEYS)[code] ?? code);
    const mine = new Map<string, string>();
    for (const [button, code] of DIRECTIONS) if (pressed.has(button)) mine.set(prefix + button, own(code));
    this.stick(mine, prefix + 'stick-x', sx, own('ArrowLeft'), own('ArrowRight'), STICK.press, STICK.press);
    this.stick(mine, prefix + 'stick-y', sy, own('ArrowUp'), own('ArrowDown'), STICK.pressUp, STICK.press);

    for (const button of pressed) {
      const source = prefix + button;
      if (mine.has(source)) continue;
      const play = this.layout.play[button];
      const menuKey = menu && this.menuKey(button);
      const code = this.held.get(source) ?? (menu ? menuKey && own(menuKey) : play && own(play));
      if (code) mine.set(source, code);
    }
    for (const [source, code] of mine) next.set(source, code);
  }

  /**
   * Some browser/controller combinations deliver garbage: Firefox on macOS reads the Switch Pro Controller's
   * USB reports without the Nintendo handshake, so its timer byte shows up as buttons that count in binary.
   * A new pad is only used after it has settled, and a pad that flips several buttons in the same frame
   * repeatedly, or one button faster than anyone can press, is ignored until it is reconnected.
   */
  private trusted(pad: Gamepad, now: number): boolean {
    const pressed = pad.buttons.map((b) => b.pressed);
    let w = this.watch.get(pad.index);
    if (!w || w.id !== pad.id) {
      this.watch.set(pad.index, { id: pad.id, seen: now, prev: pressed, bursts: [], toggles: [], bad: false });
      return false;
    }
    if (w.bad) return false;
    let changed = 0;
    pressed.forEach((p, i) => {
      if (p === w.prev[i]) return;
      changed++;
      const t = (w.toggles[i] ??= []);
      t.push(now);
      while (now - t[0] > 1000) t.shift();
      if (t.length > GARBAGE.togglesPerSecond) w.bad = true;
    });
    w.prev = pressed;
    if (changed >= GARBAGE.burstButtons) w.bursts.push(now);
    while (w.bursts.length && now - w.bursts[0] > 2000) w.bursts.shift();
    if (w.bursts.length >= GARBAGE.bursts) w.bad = true;
    if (w.bad) {
      console.warn(`Ignoring controller «${pad.id}»: it reports buttons changing by themselves`);
      return false;
    }
    return now - w.seen >= GARBAGE.settleMs;
  }

  private menuKey(button: Button): string | undefined {
    if (button === 'minus') return 'KeyM';
    if (!MENU_BUTTONS.includes(button)) return undefined;
    if (this.host.frontPage()) return 'KeyE';
    return this.host.mode() === 'pause' && button === 'plus' ? 'KeyP' : 'Enter';
  }

  /** Stick axis with hysteresis, so a stick resting near the threshold does not chatter. */
  private stick(next: Map<string, string>, source: string, value: number, neg: string, pos: string, pressNeg: number, pressPos: number): void {
    const was = this.held.get(source);
    if (was === neg && value < -STICK.release) next.set(source, neg);
    else if (was === pos && value > STICK.release) next.set(source, pos);
    else if (value < -pressNeg) next.set(source, neg);
    else if (value > pressPos) next.set(source, pos);
  }

  private apply(next: Map<string, string>): void {
    const before = new Set(this.held.values());
    const after = new Set(next.values());
    // a button newly pressed onto a key that stays down re-triggers it
    const again = new Set([...next].filter(([source, code]) => !DIRECTION_SOURCES.has(source.replace(/^\d:/, '')) && this.held.get(source) !== code && before.has(code)).map(([, code]) => code));
    this.held.clear();
    for (const [source, code] of next) this.held.set(source, code);
    for (const code of before) if (!after.has(code) || again.has(code)) this.send('keyup', code);
    for (const code of after) if (!before.has(code) || again.has(code)) this.send('keydown', code);
  }

  private releaseAll(): void {
    if (!this.held.size) return;
    const codes = new Set(this.held.values());
    this.held.clear();
    for (const code of codes) this.send('keyup', code);
  }

  private pads(): Gamepad[] {
    try {
      return (navigator.getGamepads?.() ?? []).filter((p): p is Gamepad => !!p && p.connected);
    } catch {
      return []; // blocked by permissions policy
    }
  }

  /** Keeps the status note in step with the controllers; called every frame, touches the DOM only on change. */
  private showStatus(): void {
    const state = this.state;
    const active = navigator.userActivation?.hasBeenActive ?? true;
    // browsers do not count controller buttons as a user gesture, and sound can only start after one
    const text = state === 'none' ? ''
      : state === 'off' ? (/Firefox\//.test(navigator.userAgent)
        ? 'Kontrolleren sender ugyldige data og er slått av. Firefox leser ikke Switch Pro Controller riktig over USB – bruk Chrome, Edge eller Safari.'
        : 'Kontrolleren sender ugyldige data og er slått av. Prøv en annen nettleser, eller koble den til på nytt.')
      : active ? 'Kontroller tilkoblet' : 'Kontroller tilkoblet – klikk på bildet eller trykk en tast én gang for å slå på lyden';
    if (text === this.shownStatus) return;
    this.shownStatus = text;
    this.status.textContent = text;
    this.status.title = this.pads().map((p) => p.id).join(', ');
  }

  private send(type: 'keydown' | 'keyup', code: string): void {
    this.host.keyTarget().dispatchEvent(new KeyboardEvent(type, { code, key: KEY_NAMES[code] ?? code, bubbles: true, cancelable: true }));
  }
}

/** Buttons held on a pad, by Nintendo label. */
function buttons(pad: Gamepad): Set<Button> {
  const pressed = new Set<Button>();
  const map = pad.mapping === 'standard' ? STANDARD : GENERIC;
  for (const [name, index] of Object.entries(map) as [Button, number][]) {
    if (pad.buttons[index]?.pressed) pressed.add(name);
  }
  if (pad.mapping !== 'standard') for (const d of hat(pad.axes[HAT_AXIS])) pressed.add(d);
  return pressed;
}

/** Directions from a DirectInput hat switch: -1 is up, then clockwise in steps of 2/7; anything above 1 is centred. */
function hat(value: number | undefined): Button[] {
  if (value === undefined || value > 1.05 || value < -1.05) return [];
  const step = Math.round((value + 1) / (2 / 7));
  if (Math.abs(-1 + step * (2 / 7) - value) > 0.05) return []; // not a hat switch
  return ([['up'], ['up', 'right'], ['right'], ['down', 'right'], ['down'], ['down', 'left'], ['left'], ['up', 'left']] as Button[][])[step] ?? [];
}
