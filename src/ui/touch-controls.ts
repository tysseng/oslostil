// On-screen controls for phones and tablets. They synthesize the same keyboard events as a real keyboard,
// so the game, menus and highscore entry need no touch-specific code.
import './touch-controls.css';

const STORAGE_KEY = 'oslostil-input-mode';
const KEY_NAMES: Record<string, string> = {
  ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown', ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight',
  KeyX: 'x', KeyC: 'c', KeyV: 'v', KeyP: 'p', KeyE: 'e', Enter: 'Enter',
};
const ACTIONS = [
  { code: 'KeyX', label: 'SLÅ', aria: 'Slå' },
  { code: 'KeyC', label: 'KAST', aria: 'Kast' },
  { code: 'KeyV', label: 'FYR', aria: 'Fyr av kinaputt' },
] as const;

/** Arrow keys held for a joystick offset (dx, dy) normalised to the stick radius. */
export function stickKeys(dx: number, dy: number): Set<string> {
  const keys = new Set<string>();
  if (Math.hypot(dx, dy) < 0.3) return keys;
  if (dx < -0.35) keys.add('ArrowLeft');
  if (dx > 0.35) keys.add('ArrowRight');
  if (dy < -0.55) keys.add('ArrowUp');
  if (dy > 0.55) keys.add('ArrowDown');
  return keys;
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
  readonly toggle = document.createElement('button');
  private readonly el = document.createElement('div');
  private readonly stick = document.createElement('div');
  private readonly knob = document.createElement('div');
  private readonly action = document.createElement('button');
  private readonly held = new Map<string, HTMLElement>();
  private stickPointer: number | null = null;
  private stickHeld = new Set<string>();
  private actionLabel = '';

  constructor(private readonly host: TouchHost, private readonly canvas: HTMLCanvasElement) {
    let stored: string | null = null;
    try { stored = localStorage.getItem(STORAGE_KEY); } catch { /* storage blocked: fall back to detection */ }
    this.enabled = stored ? stored === 'touch' : matchMedia('(pointer: coarse)').matches;

    this.el.className = 'touch-controls';
    this.el.setAttribute('aria-label', 'Touchkontroller');
    const buttons = document.createElement('div');
    buttons.className = 'touch-buttons';
    for (const { code, label, aria } of ACTIONS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'touch-button';
      b.textContent = label;
      b.setAttribute('aria-label', aria);
      this.holdable(b, code);
      buttons.append(b);
    }
    this.stick.className = 'touch-stick';
    this.stick.setAttribute('role', 'application');
    this.stick.setAttribute('aria-label', 'Styrespak: løp, hopp og skli');
    this.knob.className = 'touch-knob';
    this.stick.append(this.knob);
    this.stick.addEventListener('pointerdown', (e) => this.stickStart(e));
    this.stick.addEventListener('pointermove', (e) => this.stickMove(e));
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      this.stick.addEventListener(type, (e) => { if (e.pointerId === this.stickPointer) this.stickEnd(); });
    }
    this.action.type = 'button';
    this.action.className = 'touch-action';
    this.action.addEventListener('pointerdown', (e) => e.preventDefault());
    this.action.addEventListener('click', () => this.tapAction());
    this.el.append(buttons, this.stick, this.action);
    this.el.addEventListener('contextmenu', (e) => e.preventDefault());
    document.body.append(this.el);

    this.toggle.type = 'button';
    this.toggle.className = 'input-mode-toggle';
    this.toggle.addEventListener('click', () => this.setEnabled(!this.enabled));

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

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    try { localStorage.setItem(STORAGE_KEY, enabled ? 'touch' : 'keyboard'); } catch { /* not persisted */ }
    this.apply();
    if (enabled) this.host.enterFullscreen();
  }

  /** Keeps the start/pause button label and visibility in step with the game mode. Call once per frame. */
  tick(): void {
    if (!this.enabled) return;
    const front = this.host.frontPage();
    this.el.classList.toggle('touch-menu', front);
    const mode = this.host.mode();
    const label = front ? 'START' : mode === 'play' ? 'II' : mode === 'loading' ? '' : mode === 'pause' ? 'FORTSETT' : 'OK';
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
    this.toggle.textContent = this.enabled ? 'Modus: touch' : 'Modus: tastatur';
    this.toggle.setAttribute('aria-label', this.enabled ? 'Bytt til tastaturmodus' : 'Bytt til touchmodus');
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
    this.stickMove(e);
  }

  private stickMove(e: PointerEvent): void {
    if (e.pointerId !== this.stickPointer) return;
    const r = this.stick.getBoundingClientRect(), radius = r.width / 2;
    let dx = (e.clientX - r.left - radius) / radius, dy = (e.clientY - r.top - radius) / radius;
    const len = Math.hypot(dx, dy);
    if (len > 1) { dx /= len; dy /= len; }
    this.knob.style.transform = `translate(${dx * radius * 0.6}px, ${dy * radius * 0.6}px)`;
    this.setStick(stickKeys(dx, dy));
  }

  private stickEnd(): void {
    this.stickPointer = null;
    this.stick.classList.remove('pressed');
    this.knob.style.transform = '';
    this.setStick(new Set());
  }

  private setStick(next: Set<string>): void {
    for (const code of this.stickHeld) if (!next.has(code)) this.send('keyup', code);
    for (const code of next) if (!this.stickHeld.has(code)) { navigator.vibrate?.(5); this.send('keydown', code); }
    this.stickHeld = next;
  }

  private releaseAll(): void {
    for (const [code, button] of this.held) { button.classList.remove('pressed'); this.send('keyup', code); }
    this.held.clear();
    if (this.stickPointer !== null || this.stickHeld.size) this.stickEnd();
  }

  private tap(code: string): void {
    this.send('keydown', code);
    this.send('keyup', code);
  }

  private send(type: 'keydown' | 'keyup', code: string): void {
    this.host.keyTarget().dispatchEvent(new KeyboardEvent(type, { code, key: KEY_NAMES[code] ?? code, bubbles: true, cancelable: true }));
  }
}
