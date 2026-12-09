// On-screen controls for phones and tablets. They synthesize the same keyboard events as a real keyboard,
// so the game, menus and highscore entry need no touch-specific code.
import './touch-controls.css';

const STORAGE_KEY = 'oslostil-input-mode';
const SWAP_KEY = 'oslostil-touch-swapped';
const KEY_NAMES: Record<string, string> = {
  ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown', ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight',
  KeyX: 'x', KeyC: 'c', KeyV: 'v', KeyP: 'p', KeyE: 'e', Enter: 'Enter',
};
const ACTIONS = [
  { code: 'KeyX', label: 'SLÅ', aria: 'Slå' },
  { code: 'KeyC', label: 'KAST', aria: 'Kast' },
  { code: 'KeyV', label: 'FYR', aria: 'Fyr av kinaputt' },
] as const;
const ARROWS = [
  { code: 'ArrowUp', label: '▲', aria: 'Hopp' },
  { code: 'ArrowLeft', label: '◀', aria: 'Venstre' },
  { code: 'ArrowDown', label: '▼', aria: 'Skli' },
  { code: 'ArrowRight', label: '▶', aria: 'Høyre' },
] as const;
/** mobile: row of buttons and a floating joystick; touch: button triangle and four arrow keys */
export type TouchLayout = 'mobile' | 'touch';
type InputMode = 'keyboard' | TouchLayout;
const MODES: readonly InputMode[] = ['keyboard', 'mobile', 'touch'];
const MODE_LABELS: Record<InputMode, string> = { keyboard: 'tastatur', mobile: 'mobil', touch: 'touch' };
const isMode = (v: string | null): v is InputMode => MODES.includes(v as InputMode);

/**
 * Floating joystick: the centre is where the thumb lands and is dragged along once the thumb goes past the rim.
 * A held direction is let go as soon as the thumb pulls back a little from its furthest point, and that axis is
 * re-centred on the thumb, so reversing or jumping again needs only a short flick instead of a return to centre.
 * Positions are in rim radii.
 */
export class Stick {
  ox = 0;
  oy = 0;
  held = new Set<string>();
  /** furthest point reached along each axis while its key is held */
  private peak = { x: 0, y: 0 };
  static readonly PRESS = { x: 0.35, up: 0.4, down: 0.5 };
  static readonly RELEASE = 0.2;
  static readonly RETREAT = 0.25;

  start(x: number, y: number): void { this.ox = x; this.oy = y; this.held = new Set(); }

  /** Moves the thumb to (x, y) and returns the arrow keys now held. */
  move(x: number, y: number): Set<string> {
    const len = Math.hypot(x - this.ox, y - this.oy);
    if (len > 1) {
      this.ox = x - (x - this.ox) / len;
      this.oy = y - (y - this.oy) / len;
    }
    const held = new Set<string>();
    this.axis('x', x, 'ArrowLeft', 'ArrowRight', Stick.PRESS.x, Stick.PRESS.x, held);
    this.axis('y', y, 'ArrowUp', 'ArrowDown', Stick.PRESS.up, Stick.PRESS.down, held);
    this.held = held;
    return held;
  }

  private axis(a: 'x' | 'y', pos: number, neg: string, plus: string, pressNeg: number, pressPlus: number, held: Set<string>): void {
    const origin = a === 'x' ? 'ox' : 'oy';
    const was = this.held.has(neg) ? -1 : this.held.has(plus) ? 1 : 0;
    if (was) {
      this.peak[a] = was > 0 ? Math.max(this.peak[a], pos) : Math.min(this.peak[a], pos);
      const d = (pos - this[origin]) * was;
      if (d > Stick.RELEASE && (this.peak[a] - pos) * was < Stick.RETREAT) { held.add(was > 0 ? plus : neg); return; }
      if (d > Stick.RELEASE) this[origin] = pos; // pulled back from the peak: re-centre this axis on the thumb
      return;
    }
    const d = pos - this[origin];
    if (d > pressPlus) held.add(plus);
    else if (-d > pressNeg) held.add(neg);
    else return;
    this.peak[a] = pos;
  }

  /** Thumb offset from the centre. */
  offset(x: number, y: number): [number, number] { return [x - this.ox, y - this.oy]; }
}

export interface TouchHost {
  mode(): string;
  frontPage(): boolean;
  /** where synthesized keys go: the focused initials field during highscore entry, otherwise the canvas */
  keyTarget(): HTMLElement;
  enterFullscreen(): void;
  onModeChange(): void;
}

export class TouchControls {
  enabled: boolean;
  layout: TouchLayout = 'mobile';
  readonly toggle = document.createElement('button');
  private readonly el = document.createElement('div');
  private readonly stick = document.createElement('div');
  private readonly base = document.createElement('div');
  private readonly knob = document.createElement('div');
  private readonly action = document.createElement('button');
  private readonly held = new Map<string, HTMLElement>();
  private stickPointer: number | null = null;
  private readonly tracker = new Stick();
  private stickHeld = new Set<string>();
  private actionLabel = '';
  private readonly arrows = document.createElement('div');
  /** arrow key under each pointer on the arrow pad; a thumb can slide from key to key */
  private readonly arrowPointers = new Map<number, string>();
  private arrowHeld = new Set<string>();
  /** buttons on the right and stick / arrow keys on the left */
  private swapped = false;
  private readonly swap = document.createElement('button');

  constructor(private readonly host: TouchHost, private readonly canvas: HTMLCanvasElement) {
    let stored: string | null = null;
    try { stored = localStorage.getItem(STORAGE_KEY); } catch { /* storage blocked: fall back to detection */ }
    // ?input=touch|keyboard forces the mode, for embedders whose touchscreen reports a fine pointer.
    const forced = new URLSearchParams(location.search).get('input');
    const mode: InputMode = isMode(forced) ? forced
      : isMode(stored) ? stored
      : matchMedia('(pointer: coarse)').matches ? 'mobile' : 'keyboard';
    this.enabled = mode !== 'keyboard';
    if (mode !== 'keyboard') this.layout = mode;

    this.el.className = 'touch-controls';
    this.el.setAttribute('aria-label', 'Touchkontroller');
    const buttons = document.createElement('div');
    buttons.className = 'touch-buttons';
    for (const { code, label, aria } of ACTIONS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'touch-button';
      b.dataset.code = code;
      b.textContent = label;
      b.setAttribute('aria-label', aria);
      this.holdable(b, code);
      buttons.append(b);
    }
    this.stick.className = 'touch-stick';
    this.stick.setAttribute('role', 'application');
    this.stick.setAttribute('aria-label', 'Styrespak: løp, hopp og skli. Sett tommelen hvor som helst på høyre side.');
    this.base.className = 'touch-base';
    this.knob.className = 'touch-knob';
    this.base.append(this.knob);
    this.stick.append(this.base);
    this.stick.addEventListener('pointerdown', (e) => this.stickStart(e));
    this.stick.addEventListener('pointermove', (e) => this.stickMove(e));
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      this.stick.addEventListener(type, (e) => { if (e.pointerId === this.stickPointer) this.stickEnd(); });
    }
    this.action.type = 'button';
    this.action.className = 'touch-action';
    this.action.addEventListener('pointerdown', (e) => e.preventDefault());
    this.action.addEventListener('click', () => this.tapAction());
    this.arrows.className = 'touch-arrows';
    this.arrows.setAttribute('role', 'group');
    this.arrows.setAttribute('aria-label', 'Piltaster: løp, hopp og skli');
    for (const { code, label, aria } of ARROWS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'touch-arrow';
      b.dataset.code = code;
      b.textContent = label;
      b.setAttribute('aria-label', aria);
      this.arrows.append(b);
    }
    this.arrows.addEventListener('pointerdown', (e) => this.arrowStart(e));
    this.arrows.addEventListener('pointermove', (e) => this.arrowMove(e));
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      this.arrows.addEventListener(type, (e) => this.arrowEnd(e.pointerId));
    }
    this.swap.type = 'button';
    this.swap.className = 'touch-swap';
    this.swap.textContent = 'Bytt side';
    this.swap.addEventListener('pointerdown', (e) => e.preventDefault());
    this.swap.addEventListener('click', () => this.setSwapped(!this.swapped));
    try { this.swapped = localStorage.getItem(SWAP_KEY) === '1'; } catch { /* storage blocked */ }
    this.el.append(buttons, this.stick, this.arrows, this.action, this.swap);
    this.setSwapped(this.swapped, false);
    this.el.addEventListener('contextmenu', (e) => e.preventDefault());
    // no double-tap or pinch zoom while playing (iOS ignores user-scalable=no)
    document.addEventListener('dblclick', (e) => { if (this.enabled) e.preventDefault(); }, { passive: false });
    for (const type of ['gesturestart', 'gesturechange'] as const) {
      document.addEventListener(type, (e) => { if (this.enabled) e.preventDefault(); }, { passive: false });
    }
    document.body.append(this.el);

    this.toggle.type = 'button';
    this.toggle.className = 'input-mode-toggle';
    this.toggle.addEventListener('click', () => {
      const next = MODES[(MODES.indexOf(this.mode()) + 1) % MODES.length];
      this.setMode(next);
    });

    // a tap on the picture starts / continues, like Enter (E on the release front page)
    canvas.addEventListener('pointerup', (e) => {
      if (!this.enabled || e.button !== 0) return;
      this.host.enterFullscreen();
      if (this.host.mode() !== 'play') this.tap(this.host.frontPage() ? 'KeyE' : 'Enter');
    });
    document.addEventListener('pointerup', (e) => {
      if (this.enabled && e.pointerType !== 'mouse' && e.target !== this.toggle) this.host.enterFullscreen();
    });
    addEventListener('blur', () => this.releaseAll());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.releaseAll(); });
    this.apply(false);
  }

  setMode(mode: InputMode): void {
    this.enabled = mode !== 'keyboard';
    if (mode !== 'keyboard') this.layout = mode;
    try { localStorage.setItem(STORAGE_KEY, mode); } catch { /* not persisted */ }
    this.apply();
    if (this.enabled) this.host.enterFullscreen();
  }

  /** Puts the action buttons on the right and the stick / arrow keys on the left, or back. */
  setSwapped(swapped: boolean, persist = true): void {
    this.releaseAll();
    this.swapped = swapped;
    this.el.classList.toggle('touch-swapped', swapped);
    this.swap.setAttribute('aria-pressed', String(swapped));
    this.stick.setAttribute('aria-label', `Styrespak: løp, hopp og skli. Sett tommelen hvor som helst på ${swapped ? 'venstre' : 'høyre'} side.`);
    if (persist) try { localStorage.setItem(SWAP_KEY, swapped ? '1' : '0'); } catch { /* not persisted */ }
  }

  /** keyboard, or the touch layout in use */
  mode(): InputMode { return this.enabled ? this.layout : 'keyboard'; }

  /** Keeps the start/pause button label and visibility in step with the game mode. Call once per frame. */
  tick(): void {
    if (!this.enabled) return;
    const front = this.host.frontPage();
    const mode = this.host.mode();
    // joystick and buttons only where they do something, so a tap anywhere on the picture starts / continues
    this.el.classList.toggle('touch-menu', front || !['play', 'pause', 'highscore'].includes(mode));
    const label = front ? 'TILBAKE' : mode === 'play' ? 'II' : mode === 'loading' ? '' : mode === 'pause' ? 'FORTSETT' : mode === 'title' ? 'START' : 'OK';
    if (label === this.actionLabel) return;
    this.actionLabel = label;
    this.action.textContent = label;
    this.action.hidden = !label;
    this.action.setAttribute('aria-label', label === 'II' ? 'Pause' : label.toLowerCase());
  }

  private apply(notify = true): void {
    this.releaseAll();
    document.body.classList.toggle('touch-mode', this.enabled);
    this.el.hidden = !this.enabled;
    this.el.dataset.layout = this.layout;
    const mode = this.mode();
    const next = MODES[(MODES.indexOf(mode) + 1) % MODES.length];
    this.toggle.textContent = `Modus: ${MODE_LABELS[mode]}`;
    this.toggle.setAttribute('aria-label', `Bytt til ${MODE_LABELS[next]}modus`);
    this.actionLabel = '';
    this.tick();
    if (notify) this.host.onModeChange();
  }

  private tapAction(): void {
    const mode = this.host.mode();
    this.host.enterFullscreen();
    this.tap(this.host.frontPage() ? 'KeyE' : mode === 'play' ? 'KeyP' : 'Enter');
    this.canvas.focus();
  }

  private holdable(button: HTMLElement, code: string): void {
    button.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      button.setPointerCapture(e.pointerId);
      if (this.held.has(code)) return;
      this.held.set(code, button);
      button.classList.add('pressed');
      navigator.vibrate?.(8);
      this.send('keydown', code);
    });
    const up = (): void => {
      if (this.held.get(code) !== button) return;
      this.held.delete(code);
      button.classList.remove('pressed');
      this.send('keyup', code);
    };
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) button.addEventListener(type, up);
  }

  private stickStart(e: PointerEvent): void {
    e.preventDefault();
    if (this.stickPointer !== null) return;
    this.stickPointer = e.pointerId;
    this.stick.setPointerCapture(e.pointerId);
    this.stick.classList.add('pressed');
    const [x, y] = this.stickPoint(e);
    this.tracker.start(x, y);
    this.stickMove(e);
  }

  private stickMove(e: PointerEvent): void {
    if (e.pointerId !== this.stickPointer) return;
    const [x, y] = this.stickPoint(e);
    const held = this.tracker.move(x, y);
    const [dx, dy] = this.tracker.offset(x, y), r = this.radius();
    // the ring follows the floating centre; offsetLeft/Top ignore transforms, so they give its resting spot
    const b = this.base;
    b.style.transform = `translate(${this.tracker.ox * r - b.offsetLeft - b.offsetWidth / 2}px, ${this.tracker.oy * r - b.offsetTop - b.offsetHeight / 2}px)`;
    this.knob.style.transform = `translate(${dx * r}px, ${dy * r}px)`;
    this.setStick(held);
  }

  /** Pointer position inside the stick zone, in rim radii. */
  private stickPoint(e: PointerEvent): [number, number] {
    const zone = this.stick.getBoundingClientRect(), r = this.radius();
    return [(e.clientX - zone.left) / r, (e.clientY - zone.top) / r];
  }

  /** Thumb travel from centre to rim, in CSS pixels. */
  private radius(): number { return this.base.offsetWidth * 0.4; }

  private stickEnd(): void {
    this.stickPointer = null;
    this.stick.classList.remove('pressed');
    this.base.style.transform = '';
    this.knob.style.transform = '';
    this.setStick(new Set());
  }

  private setStick(next: Set<string>): void {
    for (const code of this.stickHeld) if (!next.has(code)) this.send('keyup', code);
    for (const code of next) if (!this.stickHeld.has(code)) { navigator.vibrate?.(5); this.send('keydown', code); }
    this.stickHeld = next;
  }

  private arrowStart(e: PointerEvent): void {
    e.preventDefault();
    this.arrows.setPointerCapture(e.pointerId);
    this.arrowPointers.set(e.pointerId, '');
    this.arrowMove(e);
  }

  private arrowMove(e: PointerEvent): void {
    if (!this.arrowPointers.has(e.pointerId)) return;
    this.arrowPointers.set(e.pointerId, this.arrowAt(e.clientX, e.clientY));
    this.setArrows();
  }

  private arrowEnd(pointerId: number): void {
    if (!this.arrowPointers.delete(pointerId)) return;
    this.setArrows();
  }

  /** The arrow key under (x, y), or the nearest one while the thumb is in the gaps or just outside the pad. */
  private arrowAt(x: number, y: number): string {
    let best = '', bestDist = Infinity;
    for (const b of this.arrows.children as HTMLCollectionOf<HTMLElement>) {
      const r = b.getBoundingClientRect();
      const dist = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
      if (dist < bestDist) { best = b.dataset.code!; bestDist = dist; }
    }
    const pad = this.arrows.getBoundingClientRect();
    return bestDist <= pad.width * 0.25 ? best : '';
  }

  private setArrows(): void {
    const next = new Set([...this.arrowPointers.values()].filter(Boolean));
    for (const code of this.arrowHeld) if (!next.has(code)) this.send('keyup', code);
    for (const code of next) if (!this.arrowHeld.has(code)) { navigator.vibrate?.(5); this.send('keydown', code); }
    this.arrowHeld = next;
    for (const b of this.arrows.children as HTMLCollectionOf<HTMLElement>) b.classList.toggle('pressed', next.has(b.dataset.code!));
  }

  private releaseAll(): void {
    for (const [code, button] of this.held) { button.classList.remove('pressed'); this.send('keyup', code); }
    this.held.clear();
    if (this.stickPointer !== null || this.stickHeld.size) this.stickEnd();
    this.arrowPointers.clear();
    this.setArrows();
  }

  private tap(code: string): void {
    this.send('keydown', code);
    this.send('keyup', code);
  }

  private send(type: 'keydown' | 'keyup', code: string): void {
    this.host.keyTarget().dispatchEvent(new KeyboardEvent(type, { code, key: KEY_NAMES[code] ?? code, bubbles: true, cancelable: true }));
  }
}
