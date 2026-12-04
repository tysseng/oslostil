// Development-only seek slider, jump buttons and time marks.
import { BAR, BEAT, PH, WIN_AT } from '../config';
import type { Game } from '../game';
import { JUMPS, LEVEL_JUMPS } from '../timeline';
import { street } from '../render/scenes';
import './devpanel.css';

export const fmtTime = (t: number): string => {
  const m = Math.floor(t / 60);
  return m + ':' + (t - m * 60).toFixed(2).padStart(5, '0');
};
const barLabel = (t: number): string => {
  const b = Math.floor((t - PH) / BAR) + 1, beat = Math.floor((((t - PH) % BAR + BAR) % BAR) / BEAT) + 1;
  return `bar ${Math.max(1, b)}.${beat}`;
};

/** dev: the level 4 street pair shown (key 6: British v2 + Tokyoslo v3, or the old pair), kept across reloads */
const STREET_KEY = 'oslostil.dev.street';

export class DevPanel {
  private readonly el = document.createElement('div');
  private readonly slider: HTMLInputElement;
  private readonly time: HTMLElement;
  private readonly marksEl: HTMLElement;
  private readonly marks: number[] = [];
  private dragging = false;
  enabled: boolean;

  constructor(private readonly game: Game, after: HTMLElement, focusTarget: HTMLElement, enabled: boolean) {
    this.el.className = 'devpanel';
    this.el.innerHTML = `
      <div class="row"><span class="tag">DEV</span>
        <input type="range" min="0" max="${(WIN_AT - 0.5).toFixed(1)}" step="0.05" value="0" aria-label="Song position">
        <span class="time">0:00.00 · bar 1.1</span></div>
      <div class="row jumps"></div>
      <div class="row level-jumps" role="group" aria-label="Level transitions"><span class="tag">LEVELS</span></div>
      <div class="row"><span>1 = devpanel · 2 = marker tid · 3 / 4 = synk - / +50 ms · 5 = ren pause · 6 = gate v1 / v2</span><span class="marks"></span></div>`;
    after.after(this.el);
    this.slider = this.el.querySelector('input')!;
    this.time = this.el.querySelector('.time')!;
    this.marksEl = this.el.querySelector('.marks')!;
    const refocus = () => { (document.activeElement as HTMLElement | null)?.blur(); focusTarget.focus(); };
    this.slider.addEventListener('input', () => { this.dragging = true; this.showTime(+this.slider.value); });
    const seek = (t: number) => game.mode === 'editor' ? game.edit(t) : game.seek(t);
    this.slider.addEventListener('change', () => { this.dragging = false; seek(+this.slider.value); refocus(); });
    for (const [selector, points] of [['.jumps', JUMPS], ['.level-jumps', LEVEL_JUMPS]] as const) {
      const jumps = this.el.querySelector(selector)!;
      for (const [name, t] of points) {
        const b = document.createElement('button');
        b.textContent = name;
        b.addEventListener('click', () => { seek(t); refocus(); });
        jumps.append(b);
      }
    }
    game.onMark = (t) => {
      if (!this.enabled) return;
      this.marks.push(t);
      this.marksEl.textContent = this.marks.slice(-8).map(fmtTime).join('  ');
    };
    this.enabled = enabled;
    this.el.hidden = !enabled;
    if (__DEV_MODE_DEFAULT__) {
      try { if (localStorage.getItem(STREET_KEY) === '1') street.version = 1; } catch { /* storage unavailable */ }
    }
  }

  toggle(): void {
    if (!__DEV_MODE_DEFAULT__) return;
    this.enabled = !this.enabled;
    this.el.hidden = !this.enabled;
  }

  keyDown(e: KeyboardEvent): boolean {
    if (!__DEV_MODE_DEFAULT__ || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return false;
    const key = e.key;
    if (!['1', '2', '3', '4', '5', '6'].includes(key)) return false;
    e.preventDefault();
    if (e.repeat) return true;
    if (key === '1') this.toggle();
    else if (key === '2') {
      if (this.game.mode === 'play' || this.game.mode === 'pause' || this.game.mode === 'editor') this.game.onMark(this.game.s.lastT);
    } else if (key === '6') {
      street.version = street.version === 2 ? 1 : 2;
      try { localStorage.setItem(STREET_KEY, String(street.version)); } catch { /* storage unavailable */ }
      this.game.streetToast = 1.5;
    } else if (key === '5') {
      if (this.game.mode === 'pause' && this.game.cleanPause) this.game.resume();
      else this.game.pause(true);
    } else {
      this.game.audio.nudgeSync(key === '4' ? 0.05 : -0.05);
      this.game.syncToast = 1.5;
    }
    return true;
  }

  private showTime(t: number): void { this.time.textContent = `${fmtTime(t)} · ${barLabel(t)}`; }

  tick(): void {
    if (!this.enabled || this.dragging) return;
    if (this.game.mode === 'play' || this.game.mode === 'pause' || this.game.mode === 'editor') {
      this.slider.value = String(this.game.s.lastT);
      this.showTime(this.game.s.lastT);
    }
  }
}
