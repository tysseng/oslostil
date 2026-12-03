// Entry point: wires audio, game, renderer and UI together and runs the frame loop.
import songUrl from '../assets/oslostil.mp3';
import { AudioEngine } from './audio';
import { H, W } from './config';
import { Game } from './game';
import { FrontPage } from './front-page';
import { RES, canvas, resetTransform } from './render/draw';
import { drawCelebration, drawGame, drawHighscore, drawPause, drawTitle, drawWin } from './render/screens';
import { lyricAt } from './timeline';
import { DevPanel } from './ui/devpanel';
import { Subtitles } from './ui/subtitles';
import { LevelEditor } from './ui/editor';
import { Highscores } from './ui/highscores';
import { TouchControls } from './ui/touch-controls';
import './style.css';

const audio = new AudioEngine();
const game = new Game(audio);

// canvas + subtitle layer share a wrapper so the subtitles sit on top of the picture
const screen = document.createElement('div');
screen.className = 'screen';
canvas.before(screen);
screen.append(canvas);
const frontPage = new FrontPage(audio, screen);
const canvasLabel = canvas.getAttribute('aria-label');
function openFrontPage(): void {
  document.body.classList.add('front-page');
  canvas.setAttribute('aria-label', 'Trykk E for å gå tilbake til spillet');
  canvas.focus();
}
const subtitles = new Subtitles(screen);
const dev = new DevPanel(game, screen, canvas, __DEV_MODE_DEFAULT__);
const editor = new LevelEditor(game, screen);
const highscores = new Highscores(game, screen);
const fullscreenButton = document.querySelector<HTMLButtonElement>('.fullscreen-toggle')!;
const fullscreenStatus = document.querySelector<HTMLElement>('.fullscreen-status')!;
const audioTestButton = document.querySelector<HTMLButtonElement>('.audio-test-open')!;
audioTestButton.addEventListener('click', () => {
  if (game.mode !== 'title' || frontPage.active) return;
  frontPage.open();
  openFrontPage();
});
let fullscreenRequest: Promise<void> | null = null;
/** Enter fullscreen (and landscape where the browser allows it). Must run inside a user gesture. */
function enterFullscreen(): void {
  if (!document.fullscreenEnabled || document.fullscreenElement || fullscreenRequest) return;
  fullscreenRequest = document.documentElement.requestFullscreen()
    .then(() => {
      // only phones/tablets support the lock; elsewhere it rejects, which is fine
      (window.screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape').catch(() => undefined);
    })
    .catch((error) => {
      console.error('Could not enter fullscreen', error);
      if (!document.fullscreenElement) fullscreenStatus.textContent = 'Kunne ikke endre fullskjerm.';
    })
    .finally(() => { fullscreenRequest = null; });
}
const touch = new TouchControls({
  mode: () => game.mode,
  frontPage: () => frontPage.active,
  keyTarget: () => {
    const initials = document.querySelector<HTMLElement>('#score-initials');
    return game.mode === 'highscore' && initials && initials.getClientRects().length ? initials : canvas;
  },
  enterFullscreen,
  onModeChange: () => fit(),
}, canvas);
fullscreenButton.before(touch.toggle);
fullscreenButton.disabled = !document.fullscreenEnabled;
if (fullscreenButton.disabled) fullscreenButton.title = 'Fullskjerm er ikke tilgjengelig i denne nettleseren.';
fullscreenButton.addEventListener('click', async () => {
  fullscreenStatus.textContent = '';
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch (error) {
    console.error('Could not toggle fullscreen', error);
    fullscreenStatus.textContent = 'Kunne ikke endre fullskjerm.';
  }
  const initials = document.querySelector<HTMLElement>('#score-initials');
  if (game.mode === 'highscore' && initials && initials.getClientRects().length) initials.focus();
  else canvas.focus();
});
if (__DEV_MODE_DEFAULT__) {
  const help = document.createElement('span');
  help.innerHTML = ' · <b>1</b> devpanel · <b>2</b> marker tid · <b>3 / 4</b> synk · <b>5</b> ren pause · <b>E</b> testlyd fra intro';
  document.querySelector('.note')?.append(help);
}

addEventListener('keydown', (e) => {
  if (frontPage.active) {
    frontPage.keyDown(e);
    if (!frontPage.active) {
      document.body.classList.remove('front-page');
      if (canvasLabel !== null) canvas.setAttribute('aria-label', canvasLabel);
      resetTransform();
      drawTitle(performance.now() / 1000, game.mode === 'loading', audio.musicMuted, touch.enabled);
      canvas.focus();
    }
    return;
  }
  if (e.code === 'Escape' && document.fullscreenElement) return;
  if (e.code === 'Home' && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault();
    if (!e.repeat && game.mode !== 'loading') {
      game.intro();
      canvas.focus();
    }
    return;
  }
  if (highscores.keyDown(e)) return;
  if (e.code === 'Enter' && (game.mode === 'celebrate' || game.mode === 'win')) {
    e.preventDefault();
    game.keyDown(e);
    return;
  }
  if (e.target instanceof HTMLElement && (e.target.isContentEditable || e.target.closest('textarea, input:not([type="range"])'))) return;
  if (frontPage.openFromTitle(e, game.mode, __DEV_MODE_DEFAULT__)) {
    openFrontPage();
    return;
  }
  const devWasEnabled = dev.enabled;
  if (dev.keyDown(e)) {
    if (dev.enabled !== devWasEnabled) fit();
    return;
  }
  if (editor.keyDown(e)) return;
  if (e.target instanceof HTMLElement && e.target.closest('button, input, select, textarea')) return;
  game.keyDown(e);
});
addEventListener('keyup', (e) => game.keyUp(e));
addEventListener('blur', () => game.pause());

function fit(): void {
  if (touch.enabled && game.mode !== 'editor') {
    // fill the screen; fractional scaling is fine for a phone-sized picture
    const s = Math.min(innerWidth / W, innerHeight / H);
    canvas.width = W * RES;
    canvas.getContext('2d')!.imageSmoothingEnabled = false;
    canvas.style.width = W * s + 'px';
    canvas.style.height = H * s + 'px';
    return fitted(s);
  }
  const height = game.mode === 'editor' ? 0.5 : document.fullscreenElement && !dev.enabled ? 0.9 : 0.7;
  const s = Math.max(1, Math.floor(Math.min((innerWidth * 0.96) / W, (innerHeight * height) / H)));
  const width = game.mode === 'editor' ? innerWidth : W * s;
  canvas.width = Math.round(width / s * RES);
  canvas.getContext('2d')!.imageSmoothingEnabled = false;
  canvas.style.width = width + 'px';
  canvas.style.height = H * s + 'px';
  fitted(s);
}
function fitted(s: number): void {
  screen.style.setProperty('--play-width', W * s + 'px');
  subtitles.fit(canvas.getBoundingClientRect().width / W);
  screen.style.setProperty('--game-scale', String(canvas.clientWidth / W));
  document.documentElement.style.setProperty('--game-pixel', `${canvas.clientWidth / W}px`);
  if (frontPage.active) {
    resetTransform();
    frontPage.draw();
  }
}
addEventListener('resize', fit);
document.addEventListener('fullscreenchange', () => {
  const active = !!document.fullscreenElement;
  fullscreenButton.textContent = active ? 'Avslutt fullskjerm' : 'Fullskjerm';
  fullscreenButton.setAttribute('aria-pressed', String(active));
  fit();
});
fit();

let last = performance.now();
let fittedEditor = false;
function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  game.tickWin(now, dt);
  highscores.tick(now);
  if (game.mode === 'play') game.update(audio.time(), dt);
  if (fittedEditor !== (game.mode === 'editor')) {
    fittedEditor = game.mode === 'editor';
    fit();
  }
  resetTransform();
  if (frontPage.active) { subtitles.set(null); frontPage.draw(); }
  else if (game.mode === 'loading' || game.mode === 'title') { subtitles.set(null); drawTitle(now / 1000, game.mode === 'loading', audio.musicMuted, touch.enabled); }
  else if (game.mode === 'celebrate') { subtitles.set(null); drawCelebration(game); }
  else if (game.mode === 'win') { subtitles.set(null); drawWin(game, now / 1000, highscores.place(game.s.score)); }
  else if (game.mode === 'highscore') { subtitles.set(null); drawHighscore(now / 1000); }
  else if (game.mode === 'editor') { subtitles.set(null); editor.draw(); }
  else {
    const t = game.s.lastT;
    drawGame(game, t, dev.enabled);
    subtitles.set(game.mode === 'play' || game.cleanPause ? lyricAt(t)?.text ?? null : null);
    if (game.mode === 'pause' && !game.cleanPause) drawPause();
  }
  dev.tick();
  editor.tick();
  touch.tick();
  audioTestButton.hidden = game.mode !== 'title' || frontPage.active;
  requestAnimationFrame(frame);
}

// hook for automated tests / the console
/**
 * Simulate up to song time t (starting `lead` seconds earlier, at 60 fps, no input), pause there and return
 * the frame as a PNG data URL without the pause overlay. Works even when the tab is hidden and rAF is throttled.
 */
function snap(t: number, lead = 1.5): string {
  game.seek(t - lead);
  game.pause();
  for (let u = t - lead; u < t; u += 1 / 60) game.update(Math.min(u + 1 / 60, t), 1 / 60);
  resetTransform();
  drawGame(game, game.s.lastT, false);
  return canvas.toDataURL();
}
(window as unknown as { __oslo: unknown }).__oslo = { game, seek: (t: number) => game.seek(t), snap };

// Dev server: after a code change the page reloads, so remember where we were and come back paused there.
const RESUME_KEY = 'oslostil-resume';
if (import.meta.hot) {
  import.meta.hot.on('vite:beforeFullReload', () => {
    if (game.mode === 'play' || game.mode === 'pause') sessionStorage.setItem(RESUME_KEY, String(game.s.lastT));
  });
}

async function boot(): Promise<void> {
  await document.fonts?.load('8px "Press Start 2P"').catch(() => undefined);
  requestAnimationFrame(frame);
  try { await Promise.all([audio.load(songUrl), audio.loadSfx()]); } catch (err) { console.warn('audio failed to load', err); }
  game.mode = 'title';
  const resume = import.meta.env.DEV ? sessionStorage.getItem(RESUME_KEY) : null;
  if (resume !== null) {
    sessionStorage.removeItem(RESUME_KEY);
    game.seek(Number(resume));
    game.pause(); // audio can only start after a key press – P continues
  }
}
void boot();
