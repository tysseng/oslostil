// Web Audio: the song is the master clock, and gameplay effects use OSLOSTIL samples.
import jumpPlopUrl from '../assets/sfx/jump-plop.wav';
import slashSwishUrl from '../assets/sfx/slash-swish.wav';
import hitThudUrl from '../assets/sfx/hit-thud.wav';
import coinCowbellUrl from '../assets/sfx/coin-cowbell.wav';
import hurtCrashUrl from '../assets/sfx/hurt-crash.wav';
import starBellsUrl from '../assets/sfx/star-bells.wav';
import dieOrchestraUrl from '../assets/sfx/die-orchestra-hit.wav';
import dingBeepUrl from '../assets/sfx/ding-beep.wav';
import bellC5Url from '../assets/sfx/bell-C5.wav';
import bellE5Url from '../assets/sfx/bell-E5.wav';
import bellG5Url from '../assets/sfx/bell-G5.wav';
import bellC6Url from '../assets/sfx/bell-C6.wav';

export type Sfx = 'jump' | 'hit' | 'slash' | 'coin' | 'hurt' | 'star' | 'die' | 'respawn' | 'ding';
const SYNC_KEY = 'oslostil-sync';

export class AudioEngine {
  private ctx: AudioContext | null = null;
  /** everything goes through this */
  private gain: GainNode | null = null;
  /** the soundtrack only, so it can be muted while the effects keep playing */
  private music: GainNode | null = null;
  private song: AudioBuffer | null = null;
  private sfxBuffers: Partial<Record<Sfx, AudioBuffer | AudioBuffer[]>> = {};
  private src: AudioBufferSourceNode | null = null;
  /** context time at which song time 0 plays */
  private t0 = 0;
  /** fallback clock (performance.now based) when there's no song */
  private clock0: number | null = null;
  private pausedAt: number | null = null;
  /** soundtrack muted (effects still play); starts muted only in dev mode */
  musicMuted = __DEV_MODE_DEFAULT__;
  /** user-adjustable audio/visual offset, seconds */
  syncOffset = 0;

  constructor() {
    try { this.syncOffset = Number(localStorage.getItem(SYNC_KEY)) || 0; } catch { /* storage blocked */ }
  }

  private ensure(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.gain = this.ctx.createGain();
      this.gain.connect(this.ctx.destination);
      this.music = this.ctx.createGain();
      this.music.gain.value = this.musicMuted ? 0 : 1;
      this.music.connect(this.gain);
    }
    return this.ctx;
  }

  async load(url: string): Promise<void> {
    const ctx = this.ensure();
    const buf = await (await fetch(url)).arrayBuffer();
    this.song = await ctx.decodeAudioData(buf);
  }

  async loadSfx(): Promise<void> {
    const ctx = this.ensure();
    const files: Record<Sfx, string | string[]> = {
      jump: jumpPlopUrl,
      hit: hitThudUrl,
      slash: slashSwishUrl,
      coin: coinCowbellUrl,
      hurt: hurtCrashUrl,
      star: starBellsUrl,
      die: dieOrchestraUrl,
      respawn: [bellC5Url, bellE5Url, bellG5Url, bellC6Url],
      ding: [dingBeepUrl, starBellsUrl],
    };
    await Promise.all(Object.entries(files).map(async ([kind, url]) => {
      const urls = Array.isArray(url) ? url : [url];
      const buffers = await Promise.all(urls.map(async (sampleUrl) => {
        const response = await fetch(sampleUrl);
        if (!response.ok) throw new Error(`effect failed to load: ${response.status}`);
        return ctx.decodeAudioData(await response.arrayBuffer());
      }));
      if (kind === 'respawn' || kind === 'ding') {
        this.sfxBuffers[kind as Sfx] = buffers;
      } else {
        this.sfxBuffers[kind as Sfx] = buffers[0];
      }
    }));
  }

  /** Start the song at `from` seconds. Falls back to a silent clock if the song didn't load. */
  play(from = 0): void {
    const ctx = this.ensure();
    if (ctx.state === 'suspended') void ctx.resume();
    this.stopSource();
    this.pausedAt = null;
    if (this.song && this.music) {
      this.clock0 = null;
      const src = ctx.createBufferSource();
      src.buffer = this.song;
      src.connect(this.music);
      const when = ctx.currentTime + 0.05;
      src.start(when, from);
      this.src = src;
      this.t0 = when - from;
    } else {
      this.clock0 = performance.now() / 1000 - from;
    }
  }

  private stopSource(): void {
    if (this.src) { try { this.src.stop(); } catch { /* already stopped */ } this.src = null; }
  }

  /** Current song time in seconds, as heard. */
  time(): number {
    if (this.pausedAt !== null) return this.pausedAt;
    if (this.clock0 !== null) return performance.now() / 1000 - this.clock0;
    if (!this.ctx || !this.src) return 0;
    return this.ctx.currentTime - this.t0 - (this.ctx.outputLatency || 0) + this.syncOffset;
  }

  /** Duration of the loaded soundtrack, or null when running on the fallback clock. */
  duration(): number | null {
    return this.song?.duration ?? null;
  }

  pause(): void {
    this.pausedAt = this.time();
    if (this.ctx) void this.ctx.suspend();
  }

  resume(): void {
    if (this.pausedAt !== null && this.clock0 !== null) this.clock0 = performance.now() / 1000 - this.pausedAt;
    this.pausedAt = null;
    if (this.ctx) void this.ctx.resume();
  }

  /** Soundtrack on/off. The song keeps running silently (it is still the clock); effects are not affected. */
  toggleMusic(): void {
    this.musicMuted = !this.musicMuted;
    if (this.music) this.music.gain.value = this.musicMuted ? 0 : 1;
  }

  nudgeSync(delta: number): void {
    this.syncOffset = Math.round((this.syncOffset + delta) * 100) / 100;
    try { localStorage.setItem(SYNC_KEY, String(this.syncOffset)); } catch { /* storage blocked */ }
  }

  sfx(kind: Sfx): void {
    const ctx = this.ctx;
    if (!ctx || !this.gain) return;
    const n = ctx.currentTime;
    if (kind === 'respawn') {
      const buffers = this.sfxBuffers.respawn;
      if (Array.isArray(buffers)) buffers.forEach((buffer, i) => this.playSample(ctx, buffer, n + i * 0.08, i === 3 ? 0.3 : 0.22));
      return;
    }
    if (kind === 'ding') {
      const buffers = this.sfxBuffers.ding;
      if (Array.isArray(buffers)) {
        this.playSample(ctx, buffers[0], n, 0.24);
        this.playSample(ctx, buffers[1], n + 0.04, 0.18);
      }
      return;
    }
    const buffer = this.sfxBuffers[kind];
    if (buffer && !Array.isArray(buffer)) this.playSample(ctx, buffer, n, kind === 'hurt' || kind === 'die' ? 0.38 : 0.28);
  }

  private playSample(ctx: AudioContext, buffer: AudioBuffer, at: number, volume: number): void {
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.0005, at + buffer.duration);
    source.connect(gain);
    gain.connect(this.gain!);
    source.start(at);
  }
}
