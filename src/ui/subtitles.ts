// Lyric subtitles are HTML on top of the canvas, so they render sharp at the display resolution.
import { H } from '../config';
import './subtitles.css';

export class Subtitles {
  private readonly el = document.createElement('div');
  private current: string | null = null;

  /** @param compact smaller text, for the split screen */
  constructor(wrap: HTMLElement, canvas: HTMLCanvasElement, private readonly compact: () => boolean = () => false) {
    this.el.className = 'subtitle';
    this.el.hidden = true;
    wrap.append(this.el);
    // Follows the canvas's drawn size, whatever resized it (window, fullscreen, split screen, dev panel).
    new ResizeObserver(() => this.fit(canvas.clientHeight / H)).observe(canvas);
  }

  set(line: string | null): void {
    if (line === this.current) return;
    this.current = line;
    this.el.hidden = !line;
    if (line) this.el.textContent = line;
  }

  /** @param scale CSS pixels per game pixel */
  private fit(scale: number): void {
    if (!scale) return;
    const compact = this.compact();
    this.el.style.fontSize = Math.max(6, scale * (compact ? 4.5 : 6.5)) + 'px';
    this.el.style.bottom = Math.round(scale * (compact ? 4 : 5)) + 'px';
  }
}
