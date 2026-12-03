import { H, W } from './config';
import { AUDIO_TEST_BEAT, AUDIO_TEST_LENGTH, AUDIO_TEST_NOTES, type AudioEngine } from './audio';
import { R, text } from './render/draw';

export class FrontPage {
  active = false;
  private readonly controls = document.createElement('div');
  private readonly start = document.createElement('button');
  private readonly stop = document.createElement('button');
  private readonly status = document.createElement('p');
  private request = 0;

  constructor(private readonly audio: AudioEngine, screen: HTMLElement) {
    this.controls.className = 'audio-test';
    this.controls.hidden = true;
    this.start.type = this.stop.type = 'button';
    this.start.textContent = 'test audio';
    this.stop.textContent = 'stop';
    this.start.setAttribute('aria-pressed', 'false');
    this.stop.disabled = true;
    this.status.setAttribute('role', 'status');
    this.start.addEventListener('click', () => void this.testAudio());
    this.stop.addEventListener('click', () => this.stopAudio());
    this.controls.append(this.start, this.stop, this.status);
    screen.append(this.controls);
  }

  private async testAudio(): Promise<void> {
    if (!this.active || this.start.disabled) return;
    const request = ++this.request;
    this.start.disabled = true;
    this.stop.disabled = false;
    this.status.textContent = '';
    try {
      const started = await this.audio.startAudioTest();
      if (started && request === this.request) this.start.setAttribute('aria-pressed', 'true');
    } catch (error) {
      if (request !== this.request) return;
      console.error('Could not start audio test', error);
      this.stopAudio();
      this.status.textContent = 'Kunne ikke spille testlyd. Prøv igjen.';
    }
  }

  private stopAudio(): void {
    this.request++;
    this.audio.stopAudioTest();
    this.start.disabled = false;
    this.start.setAttribute('aria-pressed', 'false');
    this.stop.disabled = true;
    this.status.textContent = '';
  }

  openFromTitle(e: KeyboardEvent, mode: string, devMode: boolean): boolean {
    if (!devMode || mode !== 'title' || this.active || e.code !== 'KeyE'
      || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return false;
    e.preventDefault();
    this.open();
    return true;
  }

  /** Shows the audio-test page over the startup screen; E (or START in touch mode) goes back. */
  open(): void {
    this.active = true;
    this.controls.hidden = false;
  }

  keyDown(e: KeyboardEvent): boolean {
    if (!this.active) return false;
    if (e.code === 'KeyE' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      this.stopAudio();
      this.controls.hidden = true;
      this.active = false;
    }
    return true;
  }

  draw(): void {
    const time = this.audio.audioTestTime();
    const phase = time === null ? -1 : time % AUDIO_TEST_LENGTH;
    const flash = time !== null && time >= 0 && AUDIO_TEST_NOTES.some(([beat]) => {
      const elapsed = phase - beat * AUDIO_TEST_BEAT;
      return elapsed >= 0 && elapsed < 0.08;
    });
    R(0, 0, W, H, flash ? '#fff' : '#000');
    text('E', W / 2, H / 2 - 8, flash ? '#000' : '#fff', 16, 'center', null);
  }
}
