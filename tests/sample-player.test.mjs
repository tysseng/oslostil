import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

class Element {
  constructor(tagName) {
    this.tagName = tagName;
    this.children = [];
    this.listeners = {};
    this.attributes = {};
    this.textContent = '';
    this.value = '';
    this.classList = {
      add() {},
      remove() {},
    };
  }

  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
  setAttribute(name, value) { this.attributes[name] = value; }
  addEventListener(name, callback) { this.listeners[name] = callback; }
  dispatch(name) { return this.listeners[name]?.(); }
}

class FakeAudio extends Element {
  constructor() {
    super('audio');
    this.paused = true;
    this.ended = false;
    this.currentTime = 0;
  }

  async play() { this.paused = false; }
  pause() { this.paused = true; this.dispatch('pause'); }
  removeAttribute(name) { delete this[name]; }
  load() {}
}

function setupPlayer() {
  const input = new Element('input');
  const library = new Element('div');
  const status = new Element('p');
  const revoked = [];
  let urlIndex = 0;
  const document = {
    querySelector(selector) {
      return { '#folder': input, '#library': library, '#library-status': status }[selector];
    },
    createElement(tag) { return new Element(tag); },
    createTextNode(text) { return { textContent: text }; },
  };
  const html = readFileSync(new URL('../sample-player.html', import.meta.url), 'utf8');
  const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  assert.ok(script);
  vm.runInNewContext(script, {
    document,
    Audio: FakeAudio,
    URL: {
      createObjectURL() { return `blob:test-${++urlIndex}`; },
      revokeObjectURL(url) { revoked.push(url); },
    },
  });
  return { input, library, status, revoked };
}

function file(path) {
  return { name: path.split('/').at(-1), webkitRelativePath: path };
}

test('groups selected files and controls each category independently', async () => {
  const { input, library, status, revoked } = setupPlayer();
  input.files = [
    file('OSLOSTIL_FINAL/02_stems/01_drums.wav'),
    file('OSLOSTIL_FINAL/03_instruments/bass/bass_midi40.wav'),
    file('OSLOSTIL_FINAL/03_instruments/bass/bass_midi33.wav'),
    file('OSLOSTIL_FINAL/03_instruments/bass/README.md'),
    file('OSLOSTIL_FINAL/04_prepared_samples/vocal-stab/vocal-stab-female-yeah.wav'),
  ];
  input.dispatch('change');
  assert.equal(status.textContent, '4 audio files loaded across 3 categories. Choose more folders to add to the library.');
  assert.equal(library.children.length, 3);

  const stemCard = library.children[0].children[1].children[0];
  const bassCard = library.children[1].children[1].children[0];
  const [stemSelect, stemButton] = stemCard.children[1].children;
  const [bassSelect, bassButton] = bassCard.children[1].children;
  assert.deepEqual(bassSelect.children.map(option => option.textContent), ['bass midi33', 'bass midi40']);
  stemSelect.value = '0';
  bassSelect.value = '0';
  await stemButton.dispatch('click');
  await bassButton.dispatch('click');
  assert.equal(stemButton.attributes['aria-pressed'], 'true');
  assert.equal(bassButton.attributes['aria-pressed'], 'true');

  bassSelect.value = '1';
  bassSelect.dispatch('change');
  assert.equal(bassButton.attributes['aria-pressed'], 'false');
  assert.equal(stemButton.attributes['aria-pressed'], 'true');
  assert.deepEqual(revoked, ['blob:test-2']);
  await bassButton.dispatch('click');
  assert.equal(bassCard.children[2].textContent, 'Playing: bass midi40');
  await stemButton.dispatch('click');
  assert.equal(stemButton.attributes['aria-pressed'], 'false');
  assert.equal(bassButton.attributes['aria-pressed'], 'true');
});

test('reports invalid selections and adds subfolders without duplicates', () => {
  const { input, library, status } = setupPlayer();
  input.files = [file('unrelated/file.wav')];
  input.dispatch('change');
  assert.match(status.textContent, /No audio found/);
  assert.equal(library.children.length, 0);

  input.files = [file('03_instruments/bell/bell_C5.wav')];
  input.dispatch('change');
  input.files = [
    file('OSLOSTIL_FINAL/03_instruments/bell/bell_C5.wav'),
    file('04_prepared_samples/vocal-norwegian/vocal-automat.wav'),
  ];
  input.dispatch('change');
  assert.match(status.textContent, /^2 audio files loaded across 2 categories/);
  assert.equal(library.children.length, 2);
});
