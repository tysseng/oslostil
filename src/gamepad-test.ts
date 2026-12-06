// Dev-only diagnostics page (/gamepad-test.html): raw Gamepad API data, how often each input changes,
// and the key events GamepadControls would send to the game.
import { GamepadControls } from './ui/gamepad-controls';

interface Stat { changes: number; min: number; max: number; last: number }
interface PadStats { id: string; mapping: string; buttons: Stat[]; axes: Stat[]; frames: number; timestampChanges: number; lastTimestamp: number }

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const modeSelect = $<HTMLSelectElement>('mode');
const padsEl = $('pads');
const keysEl = $('keys');
const eventsEl = $('events');
const rateEl = $('rate');

const style = document.createElement('style');
style.textContent = `
  body { font: 13px/1.5 ui-monospace, monospace; background: #0a0614; color: #e9e4ff; margin: 16px; }
  h1, h2 { font-size: 15px; color: #2bf0ff; } button, select { font: inherit; }
  .bar { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; }
  .pad { border: 1px solid #9a8fc0; padding: 8px; margin: 8px 0; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 4px; }
  .cell { border: 1px solid #333; padding: 2px 6px; white-space: pre; }
  .on { background: #ff2bd6; color: #000; }
  .hot { outline: 2px solid #ff9900; }
  .axis { position: relative; height: 6px; background: #333; margin-top: 2px; }
  .axis i { position: absolute; top: 0; bottom: 0; width: 3px; background: #2bf0ff; }
  ol { max-height: 220px; overflow: auto; background: #1b0f33; padding: 4px 4px 4px 48px; }
  .gamepad-status { position: static; max-width: none; margin: 8px 0; color: #ff9900; }
`;
document.head.append(style);

const stats = new Map<number, PadStats>();
const keyLog: string[] = [];
const eventLog: string[] = [];
let keyTimes: number[] = [];
const start = performance.now();
const stamp = (): string => ((performance.now() - start) / 1000).toFixed(2).padStart(7);

function log(list: HTMLOListElement | HTMLElement, store: string[], line: string): void {
  store.unshift(line);
  if (store.length > 200) store.pop();
  const li = document.createElement('li');
  li.textContent = line;
  list.prepend(li);
  while (list.childElementCount > 200) list.lastElementChild!.remove();
}

const newStat = (v: number): Stat => ({ changes: 0, min: v, max: v, last: v });
function track(s: Stat, v: number): void {
  if (v !== s.last) s.changes++;
  s.last = v;
  s.min = Math.min(s.min, v);
  s.max = Math.max(s.max, v);
}

function pads(): Gamepad[] {
  return (navigator.getGamepads?.() ?? []).filter((p): p is Gamepad => !!p);
}

// the real mapping, fed by the real controller; the chosen mode decides between play and menu keys
const sink = document.createElement('div');
const controls = new GamepadControls({ mode: () => modeSelect.value, frontPage: () => false, keyTarget: () => sink });
for (const type of ['keydown', 'keyup'] as const) {
  sink.addEventListener(type, (e) => {
    keyTimes.push(performance.now());
    log(keysEl, keyLog, `${stamp()}s ${type === 'keydown' ? '↓' : '↑'} ${e.code}`);
  });
}

addEventListener('gamepadconnected', (e) => log(eventsEl, eventLog, `${stamp()}s tilkoblet #${e.gamepad.index} «${e.gamepad.id}» mapping="${e.gamepad.mapping}" ${e.gamepad.buttons.length} knapper, ${e.gamepad.axes.length} akser`));
addEventListener('gamepaddisconnected', (e) => log(eventsEl, eventLog, `${stamp()}s frakoblet #${e.gamepad.index} «${e.gamepad.id}»`));

$('env').textContent = `${navigator.userAgent} · secureContext=${isSecureContext} · getGamepads=${typeof navigator.getGamepads}`;
$('reset').addEventListener('click', () => {
  stats.clear();
  keyLog.length = eventLog.length = 0;
  keysEl.textContent = eventsEl.textContent = '';
});
$('copy').addEventListener('click', async () => {
  const report = {
    userAgent: navigator.userAgent,
    seconds: (performance.now() - start) / 1000,
    mode: modeSelect.value,
    pads: [...stats.entries()].map(([index, s]) => ({
      index, id: s.id, mapping: s.mapping, frames: s.frames, timestampChanges: s.timestampChanges,
      buttons: s.buttons.map((b, i) => ({ i, ...b })).filter((b) => b.changes || b.last || b.max),
      axes: s.axes.map((a, i) => ({ i, ...a })),
    })),
    keys: keyLog.slice(0, 60),
    events: eventLog.slice(0, 30),
  };
  const text = JSON.stringify(report, null, 1);
  try { await navigator.clipboard.writeText(text); $('copied').textContent = 'Kopiert!'; }
  catch { $('copied').textContent = 'Kunne ikke kopiere – se konsollen'; console.log(text); }
});

function render(): void {
  padsEl.textContent = '';
  for (const pad of pads()) {
    const s = stats.get(pad.index)!;
    const card = document.createElement('div');
    card.className = 'pad';
    const head = document.createElement('div');
    head.textContent = `#${pad.index} «${pad.id}» mapping="${pad.mapping}" connected=${pad.connected} · timestamp endret ${s.timestampChanges} av ${s.frames} bilder`;
    const grid = document.createElement('div');
    grid.className = 'grid';
    pad.buttons.forEach((b, i) => {
      const st = s.buttons[i];
      const c = document.createElement('div');
      c.className = 'cell' + (b.pressed ? ' on' : '') + (st.changes > 20 ? ' hot' : '');
      c.textContent = `B${String(i).padStart(2)} ${b.pressed ? '■' : '□'} ${b.value.toFixed(2)}  Δ${st.changes}`;
      grid.append(c);
    });
    pad.axes.forEach((v, i) => {
      const st = s.axes[i];
      const c = document.createElement('div');
      c.className = 'cell' + (st.changes > 20 ? ' hot' : '');
      c.textContent = `A${i} ${v.toFixed(3).padStart(6)}  Δ${st.changes}\n  min ${st.min.toFixed(2)} max ${st.max.toFixed(2)}`;
      const bar = document.createElement('div');
      bar.className = 'axis';
      const dot = document.createElement('i');
      dot.style.left = `calc(${Math.max(0, Math.min(1, (v + 1) / 2)) * 100}% - 1px)`;
      bar.append(dot);
      c.append(bar);
      grid.append(c);
    });
    card.append(head, grid);
    padsEl.append(card);
  }
  if (!padsEl.childElementCount) padsEl.textContent = 'Ingen kontroller funnet ennå – trykk en knapp på den.';
}

let lastRender = 0;
function frame(now: number): void {
  for (const pad of pads()) {
    let s = stats.get(pad.index);
    if (!s || s.id !== pad.id) {
      s = { id: pad.id, mapping: pad.mapping, frames: 0, timestampChanges: 0, lastTimestamp: pad.timestamp,
        buttons: pad.buttons.map((b) => newStat(b.value)), axes: pad.axes.map(newStat) };
      stats.set(pad.index, s);
    }
    s.frames++;
    if (pad.timestamp !== s.lastTimestamp) { s.timestampChanges++; s.lastTimestamp = pad.timestamp; }
    pad.buttons.forEach((b, i) => track(s.buttons[i] ??= newStat(b.value), b.value));
    pad.axes.forEach((v, i) => track(s.axes[i] ??= newStat(v), v));
  }
  controls.tick(now);
  keyTimes = keyTimes.filter((t) => now - t < 1000);
  rateEl.textContent = `(${keyTimes.length} per sekund)`;
  if (now - lastRender > 100) { lastRender = now; render(); }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
