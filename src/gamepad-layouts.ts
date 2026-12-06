// Game controller button layouts: which key each button sends while playing, and the help text shown for it.
// Pure data, shared by the controller input, the title screen and the help line under the picture.

export type Button = 'a' | 'b' | 'x' | 'y' | 'l' | 'r' | 'zl' | 'zr' | 'minus' | 'plus' | 'up' | 'down' | 'left' | 'right';

export interface GamepadLayout {
  id: string;
  /** shown on the layout button and in the intro status (dev builds) */
  name: string;
  /** key code sent while playing; R/B slide with ↓, the stick and D-pad always run, jump (↑) and go down (↓) */
  play: Partial<Record<Button, string>>;
  /** two title-screen help lines; the music state is appended to the second */
  title: readonly [string, string];
  /** one-line help for the two-player title screen */
  short: string;
  /** HTML help under the picture */
  note: string;
}

export const GAMEPAD_LAYOUTS: readonly GamepadLayout[] = [
  {
    id: 'b-jump',
    name: 'B hopp',
    play: { b: 'Space', y: 'KeyX', a: 'KeyC', x: 'KeyV', zr: 'KeyV', r: 'ArrowDown', plus: 'KeyP', minus: 'KeyM' },
    title: ['STIKKE/PILKORS LØP   ↓ SKLI/NED   B HOPP', 'Y SLÅ  A KAST  X/ZR FYR  R SKLI   + PAUSE   - MUSIKK'],
    short: 'B HOPP  Y SLÅ  A KAST  X/ZR FYR  R SKLI',
    note: '<b>Stikke/pilkors</b> løp, ↓ skli/ned · <b>B</b> hopp (dobbelt) · <b>Y</b> slå · <b>A</b> kast · <b>X/ZR</b> fyr'
      + ' · <b>R</b> skli · <b>+</b> pause · <b>-</b> musikk av/på',
  },
  {
    id: 'a-jump',
    name: 'A hopp',
    play: { a: 'Space', b: 'ArrowDown', y: 'KeyX', zr: 'KeyC', r: 'KeyV', plus: 'KeyP', minus: 'KeyM' },
    title: ['STIKKE/PILKORS LØP   ↓ SKLI/NED   A HOPP', 'B SKLI/NED  Y SLÅ  ZR KAST  R FYR   + PAUSE   - MUSIKK'],
    short: 'A HOPP  B SKLI  Y SLÅ  ZR KAST  R FYR',
    note: '<b>Stikke/pilkors</b> løp, ↓ skli/ned · <b>A</b> hopp (dobbelt) · <b>B</b> skli/ned · <b>Y</b> slå · <b>ZR</b> kast'
      + ' · <b>R</b> fyr · <b>+</b> pause · <b>-</b> musikk av/på',
  },
];

export function gamepadLayout(id: string | null): GamepadLayout {
  return GAMEPAD_LAYOUTS.find((l) => l.id === id) ?? GAMEPAD_LAYOUTS[0];
}
