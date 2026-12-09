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
export const AUDIO_TEST_BEAT = 60 / 120;
// Supplied four-bar phrase, without the opening four-bar rest.
const TEST_BAR = [[0, 0], [1, 0], [2, 0], [2.5, -2], [3, 0], [3.5, 3]] as const;
export const AUDIO_TEST_NOTES: readonly (readonly [number, number])[] = [
  ...[0, 4, 8].flatMap(bar => TEST_BAR.map(([beat, pitch]) => [bar + beat, pitch] as const)),
  [12, -7], [13, -7], [14, -5], [14.5, -7], [15, -5], [15.5, -2],
];
export const AUDIO_TEST_LENGTH = 16 * AUDIO_TEST_BEAT;

/** Master volume from ?volume=0–100 (percent of the default level), as a gain from 0 to 1; 1 when absent or invalid. */
export function volumeFromUrl(search = globalThis.location?.search ?? ''): number {
  const value = new URLSearchParams(search).get('volume');
  if (value === null || value.trim() === '') return 1;
  const percent = Number(value.trim().replace(/%$/, ''));
  return Number.isFinite(percent) ? Math.min(100, Math.max(0, percent)) / 100 : 1;
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  /** everything goes through this */
  private gain: GainNode | null = null;
  /** the soundtrack only, so it can be muted while the effects keep playing */
  private music: GainNode | null = null;
  private song: AudioBuffer | null = null;
  private sfxBuffers: Partial<Record<Sfx, AudioBuffer | AudioBuffer[]>> = {};
  private src: AudioBufferSourceNode | null = null;
  private testSrc: AudioBufferSourceNode | null = null;
  private testBuffer: AudioBuffer | null = null;
  private testRequest = 0;
  private testStart = 0;
  /** context time at which song time 0 plays */
  private t0 = 0;
  /** fallback clock (performance.now based) when there's no song */
  private clock0: number | null = null;
  private pausedAt: number | null = null;
  /** soundtrack muted (effects still play); starts muted only in dev mode */
  musicMuted = __DEV_MODE_DEFAULT__;
  /** user-adjustable audio/visual offset, seconds */
  syncOffset = 0;
  /** master gain, set once from ?volume */
  readonly volume = volumeFromUrl();
  /** the page was opened with ?volume, so the title screen shows the level */
  readonly volumeSet = new URLSearchParams(globalThis.location?.search ?? '').has('volume');

  constructor() {
    try { this.syncOffset = Number(localStorage.getItem(SYNC_KEY)) || 0; } catch { /* storage blocked */ }
  }

  private ensure(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.gain = this.ctx.createGain();
      this.gain.gain.value = this.volume;
      this.gain.connect(this.ctx.destination);
      this.music = this.ctx.createGain();
      this.music.gain.value = this.musicMuted ? 0 : 1;
      this.music.connect(this.gain);
    }
    return this.ctx;
  }

  /** Lets the audio start later, outside the key press (e.g. after a countdown). Call inside a user gesture. */
  unlock(): void {
    const ctx = this.ensure();
    if (ctx.state === 'suspended') void ctx.resume();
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

  async startAudioTest(): Promise<boolean> {
    this.stopAudioTest();
    const request = this.testRequest;
    const ctx = this.ensure();
    const resumed = ctx.resume();
    const loaded = (async () => {
      if (this.testBuffer) return this.testBuffer;
      const response = await fetch(dieOrchestraUrl);
      if (!response.ok) throw new Error(`audio test failed to load: ${response.status}`);
      const hit = await ctx.decodeAudioData(await response.arrayBuffer());
      this.testBuffer = ctx.createBuffer(hit.numberOfChannels, Math.round(ctx.sampleRate * AUDIO_TEST_LENGTH), ctx.sampleRate);
      for (let channel = 0; channel < hit.numberOfChannels; channel++) {
        const input = hit.getChannelData(channel);
        const output = this.testBuffer.getChannelData(channel);
        for (const [index, [beat, pitch]] of AUDIO_TEST_NOTES.entries()) {
          const start = Math.round(beat * AUDIO_TEST_BEAT * ctx.sampleRate);
          const endBeat = AUDIO_TEST_NOTES[index + 1]?.[0] ?? 16;
          const length = Math.round((endBeat - beat) * AUDIO_TEST_BEAT * ctx.sampleRate);
          const rate = 2 ** (pitch / 12);
          const fade = Math.round(0.005 * ctx.sampleRate);
          for (let i = 0; i < length && i * rate < input.length - 1; i++) {
            const position = i * rate, sample = Math.floor(position), fraction = position - sample;
            const value = input[sample] * (1 - fraction) + input[sample + 1] * fraction;
            output[start + i] = value * Math.min(1, (length - 1 - i) / fade);
          }
        }
      }
      return this.testBuffer;
    })();
    const [, buffer] = await Promise.all([resumed, loaded]);
    if (request !== this.testRequest) return false;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.loopEnd = AUDIO_TEST_LENGTH;
    // Unity gain, like the unmuted soundtrack; no SFX envelope or attenuation.
    source.connect(this.gain!);
    this.testStart = ctx.currentTime + 0.05;
    source.start(this.testStart);
    this.testSrc = source;
    return true;
  }

  stopAudioTest(): void {
    this.testRequest++;
    if (this.testSrc) {
      this.testSrc.stop();
      this.testSrc.disconnect();
      this.testSrc = null;
    }
  }

  audioTestTime(): number | null {
    if (!this.ctx || !this.testSrc) return null;
    return this.ctx.currentTime - this.testStart - (this.ctx.outputLatency || 0);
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
