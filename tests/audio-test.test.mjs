import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
after(() => server.close());
const { AudioEngine, AUDIO_TEST_BEAT } = await server.ssrLoadModule('/src/audio.ts');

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

test('orchestra hit loops every 500ms at unchanged gain with silence padding', async () => {
  const audio = new AudioEngine();
  assert.equal(await audio.startAudioTest(), true);
  const ctx = Context.last;
  const source = ctx.sources[0];
  assert.equal(ctx.resumed, true);
  assert.equal(AUDIO_TEST_BEAT, 0.5);
  assert.equal(source.loop, true);
  assert.equal(source.loopEnd, 0.5);
  assert.equal(source.buffer.length, 24000);
  assert.equal(source.target, ctx.gains[0]);
  assert.equal(source.target.gain.value, 1);
  for (let channel = 0; channel < 2; channel++) {
    assert.deepEqual(source.buffer.channels[channel].subarray(0, 23520), ctx.hit.channels[channel]);
    assert.ok(source.buffer.channels[channel].subarray(23520).every(value => value === 0));
  }
  ctx.currentTime = source.at + ctx.outputLatency + 1.5;
  assert.ok(Math.abs(audio.audioTestTime() - 1.5) < 1e-10);
  audio.stopAudioTest();
  assert.equal(source.stopped, true);
  assert.equal(source.disconnected, true);
  assert.equal(audio.audioTestTime(), null);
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
