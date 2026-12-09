// Entry point: wires audio, game, renderer and UI together and runs the frame loop.
import songUrl from '../assets/oslostil.mp3';
import { AudioEngine } from './audio';
import { H, W } from './config';
import { Game } from './game';
import { FrontPage } from './front-page';
import { RES, canvas, preloadAssets, resetTransform } from './render/draw';
import { drawCelebration, drawGame, drawHighscore, drawPause, drawTitle, drawWin, type TitleGamepad } from './render/screens';
import { Scoreboard } from './scoreboard';
import { lyricAt } from './timeline';
import { DevPanel } from './ui/devpanel';
import { Subtitles } from './ui/subtitles';
import { LevelEditor } from './ui/editor';
import { Highscores } from './ui/highscores';
import { TouchControls } from './ui/touch-controls';
import { TwoPlayer } from './two-player';
import { maximizeRequested, twoPlayerRequested } from './two-player-params';
import { GamepadControls } from './ui/gamepad-controls';
import { gamepadLayout } from './gamepad-layouts';
import { GamepadMappingPage } from './ui/gamepad-mapping';
import { HomeScreenHint } from './ui/home-screen-hint';
import { Analytics, ChangeTracker, RunTracker, trackingRefused } from './analytics';
import { SCORE_LIMIT } from './scoreboard';
import { version } from '../package.json';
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
const subtitles = new Subtitles(screen, canvas, () => split());
const dev = new DevPanel(game, screen, canvas, __DEV_MODE_DEFAULT__);
const editor = new LevelEditor(game, screen);
const scoreboard = new Scoreboard({
  apiUrl: import.meta.env.VITE_SCORE_API_URL,
  // dev builds start with extra ammo and can seek, so they keep to the local table unless explicitly allowed
  allowGlobal: !__DEV_MODE_DEFAULT__ || import.meta.env.VITE_SCORE_API_ALLOW_DEV === 'true',
});
game.run = scoreboard;
const highscores = new Highscores(game, screen, scoreboard);
const twoPlayer = twoPlayerRequested()
  ? new TwoPlayer(game, screen, { frontPageActive: () => frontPage.active, highscores, scoreboard }, maximizeRequested())
  : null;
/** Two stacked screens (two-player mode; with ?maximize only during a duel). */
function split(): boolean {
  return twoPlayer?.split ?? false;
}
/** Share of the window height each game screen may use. */
function screenShare(): number {
  return split() ? 0.5 : 1;
}
const analytics = new Analytics({
  key: import.meta.env.VITE_POSTHOG_KEY,
  host: import.meta.env.VITE_POSTHOG_HOST,
  // dev builds only report when explicitly allowed, so playtesting does not skew the numbers
  allowed: !trackingRefused() && (!__DEV_MODE_DEFAULT__ || import.meta.env.VITE_POSTHOG_ALLOW_DEV === 'true'),
  context: () => ({
    // the local file path is nobody's business when the game runs from disk
    ...(location.protocol.startsWith('http') ? { $current_url: location.href, $host: location.host, $pathname: location.pathname } : {}),
    $referrer: document.referrer || '$direct',
    $screen_width: window.screen.width,
    $screen_height: window.screen.height,
    $lib: 'oslostil',
    version,
    build: __DEV_MODE_DEFAULT__ ? 'dev' : 'release',
    two_player_setup: !!twoPlayer,
    maximize: twoPlayer?.maximize ?? false,
    scoreboard: scoreboard.mode,
    input_mode: touch.mode(),
    gamepads: gamepad.count,
    music: audio.musicMuted ? 'off' : 'on',
    fullscreen: !!document.fullscreenElement,
  }),
});
const scoreModeButton = document.querySelector<HTMLButtonElement>('.score-mode-toggle')!;
function showScoreMode(): void {
  const global = scoreboard.mode === 'global';
  scoreModeButton.textContent = global ? 'Toppliste: global' : 'Toppliste: lokal';
  scoreModeButton.setAttribute('aria-label', global ? 'Bytt til lokal toppliste' : 'Bytt til global toppliste');
}
showScoreMode();
scoreModeButton.addEventListener('click', () => {
  if (game.mode !== 'title') return;
  scoreboard.setMode(scoreboard.mode === 'global' ? 'local' : 'global');
  showScoreMode();
});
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
/** Where synthesized keys go: the focused initials field during highscore entry, otherwise the canvas. */
function keyTarget(): HTMLElement {
  const initials = document.querySelector<HTMLElement>('#score-initials');
  return game.mode === 'highscore' && initials && initials.getClientRects().length ? initials : canvas;
}
const gamepad = new GamepadControls({
  mode: () => game.mode, frontPage: () => frontPage.active, keyTarget, players: () => (twoPlayer ? 2 : 1),
  suspended: () => gamepadMapping.open || homeScreenHint.open,
});
const gamepadNoteKeys = document.querySelector<HTMLElement>('.gamepad-note-keys')!;
const gamepadMappingButton = document.querySelector<HTMLButtonElement>('.gamepad-mapping-open')!;
const gamepadMapping = new GamepadMappingPage(gamepad, (mapping) => {
  gamepad.layout = gamepadLayout(mapping);
  gamepadNoteKeys.innerHTML = gamepad.layout.note;
});
gamepadMappingButton.addEventListener('click', () => {
  if (game.mode === 'title' && !frontPage.active) gamepadMapping.show();
});
gamepadMapping.dialog.addEventListener('close', () => canvas.focus());
function titleGamepad(): TitleGamepad {
  return {
    state: gamepad.state,
    ready: navigator.userActivation?.hasBeenActive ?? true,
    layout: gamepad.layout,
    count: gamepad.count,
  };
}
const keyboardNote = document.querySelector<HTMLElement>('.note:not(.gamepad-note)')!;
const gamepadNote = document.querySelector<HTMLElement>('.gamepad-note')!;
const gamepadNotePlayer = document.querySelector<HTMLElement>('.gamepad-note-player')!;
/**
 * With a controller plugged in its buttons replace the keyboard help. Two players keep both while player 2
 * is on the keyboard, and only show the controller help once both have one.
 */
function showGamepadNote(): void {
  const connected = gamepad.connected;
  const both = connected && !!twoPlayer && gamepad.count > 1;
  gamepadNote.hidden = !connected;
  keyboardNote.hidden = connected && (!twoPlayer || both);
  const label = both ? 'Kontrollere (spiller 1 og 2):' : 'Kontroller (spiller 1):';
  if (gamepadNotePlayer.textContent !== label) gamepadNotePlayer.textContent = label;
}
const touch = new TouchControls({
  mode: () => game.mode,
  frontPage: () => frontPage.active,
  keyTarget,
  enterFullscreen,
  onModeChange: () => fit(),
}, canvas);
fullscreenButton.before(touch.toggle);
const homeScreenHint = new HomeScreenHint();
const tracker = new RunTracker(analytics, {
  top: game,
  bottom: twoPlayer?.bottom,
  players: () => twoPlayer?.players ?? 1,
  place: (score) => scoreboard.place(score),
  limit: SCORE_LIMIT,
});
// choices the player makes: setting_changed { setting, value, from }
const settings = new ChangeTracker(() => ({
  players: twoPlayer ? (twoPlayer.choice === 2 ? 'duel' : 'single') : undefined,
  scoreboard: scoreboard.mode,
  input_mode: touch.mode(),
  music: audio.musicMuted ? 'off' : 'on',
  fullscreen: !!document.fullscreenElement,
  gamepads: gamepad.count,
}), (setting, value, from) => analytics.capture('setting_changed', { setting, value, from }));
// side screens (the home-screen hint opens by itself on iPhone): screen_opened { screen }
const screens = new ChangeTracker(() => ({
  audio_test: frontPage.active,
  gamepad_mapping: gamepadMapping.open,
  home_screen_hint: homeScreenHint.open,
}), (screen, open) => { if (open) analytics.capture('screen_opened', { screen }); });
analytics.capture('$pageview');
addEventListener('pagehide', () => tracker.leave());
homeScreenHint.dialog.addEventListener('close', () => canvas.focus());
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
  document.querySelectorAll('.note').forEach((note) => note.append(help.cloneNode(true)));
}

addEventListener('keydown', (e) => {
  if (gamepadMapping.open || homeScreenHint.open) return;
  if (frontPage.active) {
    frontPage.keyDown(e);
    if (!frontPage.active) {
      document.body.classList.remove('front-page');
      if (canvasLabel !== null) canvas.setAttribute('aria-label', canvasLabel);
      resetTransform();
      drawTitle(performance.now() / 1000, game.mode === 'loading', audio.musicMuted, touch.enabled, titleGamepad(), audio.volumeSet ? audio.volume : null);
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

/** Size that lets the screen (two stacked in two-player mode) and the button row under it fill the page. */
function fullscreenScale(): number {
  const body = getComputedStyle(document.body);
  const frame = getComputedStyle(canvas);
  const frameX = parseFloat(frame.borderLeftWidth) + parseFloat(frame.borderRightWidth);
  const frameY = parseFloat(frame.borderTopWidth) + parseFloat(frame.borderBottomWidth);
  const width = document.body.clientWidth - parseFloat(body.paddingLeft) - parseFloat(body.paddingRight) - frameX;
  const height = document.body.clientHeight - parseFloat(body.paddingTop) - parseFloat(body.paddingBottom);
  const screens = split() ? 2 : 1;
  const buttons = fullscreenButton.offsetHeight;
  const free = height - screens * (parseFloat(body.rowGap) || 0) - buttons - screens * frameY;
  return Math.max(1, Math.min(width / W, free / (screens * H)));
}

function typing(): boolean {
  const el = document.activeElement;
  return el instanceof HTMLElement && (el.isContentEditable || !!el.closest('input, textarea'));
}
let visible = { width: innerWidth, height: innerHeight };
/**
 * The page area the browser actually shows. Its bars and tabs can cover part of the window, so use the visual
 * viewport where there is one. The size is frozen while a text field has focus, so an on-screen keyboard does
 * not shrink the game.
 */
function visibleArea(): { width: number; height: number } {
  if (!typing()) {
    const vv = window.visualViewport;
    visible = { width: vv ? vv.width * vv.scale : innerWidth, height: vv ? vv.height * vv.scale : innerHeight };
  }
  document.documentElement.style.setProperty('--visible-height', `${visible.height}px`);
  return visible;
}

function fit(): void {
  // fullscreen shows only the game, Intro and Avslutt fullskjerm (touch mode and the editor keep their own layout)
  const fullscreenLayout = !!document.fullscreenElement && !touch.enabled && game.mode !== 'editor';
  document.body.classList.toggle('fullscreen-layout', fullscreenLayout);
  if (fullscreenLayout) {
    const s = fullscreenScale();
    canvas.width = W * RES;
    canvas.getContext('2d')!.imageSmoothingEnabled = false;
    canvas.style.width = W * s + 'px';
    canvas.style.height = H * s + 'px';
    return fitted(s);
  }
  if (touch.enabled && game.mode !== 'editor') {
    // fill the part of the screen the browser's tabs and bars leave visible; fractional scaling is fine here
    const { width, height } = visibleArea();
    const s = Math.min(width / W, height * screenShare() / H);
    canvas.width = W * RES;
    canvas.getContext('2d')!.imageSmoothingEnabled = false;
    canvas.style.width = W * s + 'px';
    canvas.style.height = H * s + 'px';
    return fitted(s);
  }
  const height = game.mode === 'editor' ? 0.5
    : split() ? (dev.enabled ? 0.36 : 0.43)
    : 0.7;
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
  twoPlayer?.fit(W * s + 'px', H * s + 'px');
  screen.style.setProperty('--game-scale', String(canvas.clientWidth / W));
  document.documentElement.style.setProperty('--game-pixel', `${canvas.clientWidth / W}px`);
  if (frontPage.active) {
    resetTransform();
    frontPage.draw();
  }
}
addEventListener('resize', fit);
window.visualViewport?.addEventListener('resize', fit);
// iOS can leave the page scrolled after a rotation or keyboard, which pushes the game under the tab bar
window.visualViewport?.addEventListener('scroll', () => { if (touch.enabled && scrollY && !typing()) scrollTo(0, 0); });
document.addEventListener('fullscreenchange', () => {
  const active = !!document.fullscreenElement;
  fullscreenButton.textContent = active ? 'Avslutt fullskjerm' : 'Fullskjerm';
  fullscreenButton.setAttribute('aria-pressed', String(active));
  fit();
});
fit();

let last = performance.now();
let fittedEditor = false;
let fittedSplit = split();
function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  gamepad.tick(now);
  twoPlayer?.tick(now);
  showGamepadNote();
  game.tickWin(now, dt);
  highscores.tick(now, !frontPage.active && !gamepadMapping.open && !homeScreenHint.open && !twoPlayer?.counting);
  if (game.mode === 'play') game.update(audio.time(), dt);
  if (fittedEditor !== (game.mode === 'editor') || fittedSplit !== split()) {
    fittedEditor = game.mode === 'editor';
    fittedSplit = split();
    fit();
  }
  resetTransform();
  if (frontPage.active) { subtitles.set(null); frontPage.draw(); }
  else if (game.mode === 'loading' || game.mode === 'title') { subtitles.set(null); drawTitle(now / 1000, game.mode === 'loading', audio.musicMuted, touch.enabled, titleGamepad(), audio.volumeSet ? audio.volume : null); }
  else if (game.mode === 'celebrate') { subtitles.set(null); drawCelebration(game); }
  else if (game.mode === 'win') { subtitles.set(null); drawWin(game, now / 1000, highscores.place(game.s.score), twoPlayer?.won(game) ?? true); }
  else if (game.mode === 'highscore' || game.mode === 'scores') { subtitles.set(null); drawHighscore(now / 1000); }
  else if (game.mode === 'editor') { subtitles.set(null); editor.draw(); }
  else {
    const t = game.s.lastT;
    drawGame(game, t, dev.enabled);
    subtitles.set(game.mode === 'play' || game.cleanPause ? lyricAt(t)?.text ?? null : null);
    if (game.mode === 'pause' && !game.cleanPause) drawPause();
  }
  twoPlayer?.frame(now, dt);
  tracker.tick();
  settings.tick();
  screens.tick();
  dev.tick();
  editor.tick();
  touch.tick();
  homeScreenHint.tick(touch.enabled && !frontPage.active && (game.mode === 'loading' || game.mode === 'title'));
  const introButtons = game.mode === 'title' && !frontPage.active && !twoPlayer?.counting;
  audioTestButton.hidden = !introButtons;
  gamepadMappingButton.hidden = !introButtons;
  gamepadMapping.tick();
  scoreModeButton.hidden = !scoreboard.globalAvailable || !introButtons;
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
(window as unknown as { __oslo: unknown }).__oslo = { game, seek: (t: number) => game.seek(t), snap, twoPlayer };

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
  // everything (song, effects, images and derived bitmaps) is ready before the title screen accepts a start
  const images = preloadAssets();
  try { await Promise.all([audio.load(songUrl), audio.loadSfx()]); } catch (err) { console.warn('audio failed to load', err); }
  await images;
  game.mode = 'title';
  const resume = import.meta.env.DEV ? sessionStorage.getItem(RESUME_KEY) : null;
  if (resume !== null) {
    sessionStorage.removeItem(RESUME_KEY);
    game.seek(Number(resume));
    game.pause(); // audio can only start after a key press – P continues
  }
}
void boot();
