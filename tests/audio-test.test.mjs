import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
after(() => server.close());
const { AudioEngine, AUDIO_TEST_BEAT, AUDIO_TEST_LENGTH, AUDIO_TEST_NOTES } = await server.ssrLoadModule('/src/audio.ts');

class Buffer {
  constructor(channels, length) {
    this.numberOfChannels = channels;
    this.length = length;
    this.channels = Array.from({ length: channels }, () => new Float32Array(length));
  }
  getChannelData(channel) { return this.channels[channel]; }
  copyToChannel(data, channel) { this.channels[channel].set(data); }
}

class Context {
  currentTime = 10;
  outputLatency = 0.02;
  sampleRate = 48000;
  sources = [];
  gains = [];
  hit = new Buffer(2, 23520);
  constructor() {
    this.hit.channels[0].fill(0.75);
    this.hit.channels[1].fill(-0.5);
    Context.last = this;
  }
  async resume() { this.resumed = true; }
  createGain() {
    const node = { gain: { value: 1 }, connect(target) { this.target = target; } };
    this.gains.push(node);
    return node;
  }
  createBufferSource() {
    const source = {
      connect(target) { this.target = target; },
      disconnect() { this.disconnected = true; },
      start(at) { this.at = at; },
      stop() { this.stopped = true; },
    };
    this.sources.push(source);
    return source;
  }
  createBuffer(channels, length) { return new Buffer(channels, length); }
  async decodeAudioData() { return this.hit; }
}
globalThis.AudioContext = Context;
globalThis.fetch = async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) });

test('orchestra hits play the four-bar melody immediately, at unity gain and 120 BPM', async () => {
  const audio = new AudioEngine();
  assert.equal(await audio.startAudioTest(), true);
  const ctx = Context.last;
  const source = ctx.sources[0];
  assert.equal(ctx.resumed, true);
  assert.equal(AUDIO_TEST_BEAT, 0.5);
  assert.equal(source.loop, true);
  assert.equal(AUDIO_TEST_LENGTH, 8);
  assert.equal(source.loopEnd, 8);
  assert.equal(source.buffer.length, 384000);
  assert.deepEqual(AUDIO_TEST_NOTES.map(([beat]) => beat),
    [0, 1, 2, 2.5, 3, 3.5, 4, 5, 6, 6.5, 7, 7.5, 8, 9, 10, 10.5, 11, 11.5, 12, 13, 14, 14.5, 15, 15.5]);
  assert.deepEqual(AUDIO_TEST_NOTES.map(([, pitch]) => pitch),
    [0, 0, 0, -2, 0, 3, 0, 0, 0, -2, 0, 3, 0, 0, 0, -2, 0, 3, -7, -7, -5, -7, -5, -2]);
  assert.equal(source.target, ctx.gains[0]);
  assert.equal(source.target.gain.value, 1);
  for (let channel = 0; channel < 2; channel++) {
    assert.deepEqual(source.buffer.channels[channel].subarray(0, 23519), ctx.hit.channels[channel].subarray(0, 23519));
    assert.ok(source.buffer.channels[channel].subarray(23520, 24000).every(value => value === 0));
    for (const [beat] of AUDIO_TEST_NOTES) {
      assert.equal(source.buffer.channels[channel][Math.round(beat * 24000)], ctx.hit.channels[channel][0]);
    }
    assert.equal(Math.abs(source.buffer.channels[channel].at(-1)), 0);
  }
  ctx.currentTime = source.at + ctx.outputLatency + 1.5;
  assert.ok(Math.abs(audio.audioTestTime() - 1.5) < 1e-10);
  audio.stopAudioTest();
  assert.equal(source.stopped, true);
  assert.equal(source.disconnected, true);
  assert.equal(audio.audioTestTime(), null);
});

test('last bar follows the score: Eb4 Eb4 F4 Eb4 F4 Ab4 relative to Bb4', () => {
  const firstNoteMidi = 70;
  assert.deepEqual(AUDIO_TEST_NOTES.slice(-6).map(([, pitch]) => firstNoteMidi + pitch),
    [63, 63, 65, 63, 65, 68]);
});

test('resampling changes pitch without changing the note onset or normalizing its level', async () => {
  const audio = new AudioEngine();
  // Create the context before starting the test and give the hit a nonconstant waveform.
  await audio.load('test-song');
  const ctx = Context.last;
  for (const channel of ctx.hit.channels) {
    for (let i = 0; i < channel.length; i++) channel[i] = Math.sin(i / 10) * 0.5;
  }
  await audio.startAudioTest();
  const output = ctx.sources[0].buffer.channels[0];
  for (const [beat, pitch] of AUDIO_TEST_NOTES) {
    const position = 100 * 2 ** (pitch / 12);
    const sample = Math.floor(position), fraction = position - sample;
    const expected = ctx.hit.channels[0][sample] * (1 - fraction) + ctx.hit.channels[0][sample + 1] * fraction;
    assert.ok(Math.abs(output[Math.round(beat * 24000) + 100] - expected) < 1e-7);
  }
  audio.stopAudioTest();
});

test('stop or leaving during loading cancels playback', async () => {
  const audio = new AudioEngine();
  const starting = audio.startAudioTest();
  audio.stopAudioTest();
  assert.equal(await starting, false);
  assert.equal(Context.last.sources.length, 0);
});

test('restarting stops the previous loop and never stacks audio', async () => {
  const audio = new AudioEngine();
  await audio.startAudioTest();
  const ctx = Context.last;
  await audio.startAudioTest();
  assert.equal(ctx.sources.length, 2);
  assert.equal(ctx.sources[0].stopped, true);
  assert.equal(ctx.sources[1].stopped, undefined);
  audio.stopAudioTest();
});

test('sample load errors are propagated instead of playing silence', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: false, status: 404 });
  try {
    const audio = new AudioEngine();
    await assert.rejects(audio.startAudioTest(), /audio test failed to load: 404/);
    assert.equal(audio.audioTestTime(), null);
  } finally {
    globalThis.fetch = original;
  }
});
