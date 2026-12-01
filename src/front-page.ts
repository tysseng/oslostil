import { H, W } from './config';
import { R, text } from './render/draw';

export class FrontPage {
  active: boolean;

  constructor(devMode: boolean) {
    this.active = !devMode;
  }

  keyDown(e: KeyboardEvent): boolean {
    if (!this.active) return false;
    if (e.code === 'KeyE' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      this.active = false;
    }
    return true;
  }

  draw(): void {
    R(0, 0, W, H, '#000');
    text('E', W / 2, H / 2 - 8, '#fff', 16, 'center', null);
  }
}
