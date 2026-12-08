// Game controller button mapping: which action each button does while playing, and the help text built from it.
// Pure data, shared by the controller input, the mapping page, the title screen and the help line under the picture.

export type Button = 'a' | 'b' | 'x' | 'y' | 'l' | 'r' | 'zl' | 'zr' | 'minus' | 'plus' | 'up' | 'down' | 'left' | 'right';
export type Action = 'jump' | 'slide' | 'hit' | 'throw' | 'fire' | 'pause' | 'music';

export interface ActionInfo {
  id: Action;
  /** key code sent while playing */
  code: string;
  /** option text on the mapping page */
  label: string;
  /** title-screen help (upper case) */
  title: string;
  /** help under the picture */
  note: string;
}

/** In help-text order. Slide sends ↓, so it also works while the stick holds down. */
export const ACTIONS: readonly ActionInfo[] = [
  { id: 'jump', code: 'Space', label: 'Hopp', title: 'HOPP', note: 'hopp (dobbelt)' },
  { id: 'slide', code: 'ArrowDown', label: 'Skli / ned', title: 'SKLI', note: 'skli/ned' },
  { id: 'hit', code: 'KeyX', label: 'Slå', title: 'SLÅ', note: 'slå' },
  { id: 'throw', code: 'KeyC', label: 'Kast', title: 'KAST', note: 'kast' },
  { id: 'fire', code: 'KeyV', label: 'Fyr kinaputt', title: 'FYR', note: 'fyr' },
  { id: 'pause', code: 'KeyP', label: 'Pause', title: 'PAUSE', note: 'pause' },
  { id: 'music', code: 'KeyM', label: 'Musikk av/på', title: 'MUSIKK', note: 'musikk av/på' },
];

/** Buttons that can be mapped, in display order. The D-pad and the left stick always run, jump (↑) and go down (↓). */
export const MAPPABLE_BUTTONS: readonly { id: Button; label: string; title: string; aria: string }[] = [
  { id: 'a', label: 'A', title: 'A', aria: 'A' },
  { id: 'b', label: 'B', title: 'B', aria: 'B' },
  { id: 'x', label: 'X', title: 'X', aria: 'X' },
  { id: 'y', label: 'Y', title: 'Y', aria: 'Y' },
  { id: 'l', label: 'L', title: 'L', aria: 'L' },
  { id: 'r', label: 'R', title: 'R', aria: 'R' },
  { id: 'zl', label: 'ZL', title: 'ZL', aria: 'ZL' },
  { id: 'zr', label: 'ZR', title: 'ZR', aria: 'ZR' },
  { id: 'plus', label: '+', title: '+', aria: 'Pluss' },
  { id: 'minus', label: '−', title: '-', aria: 'Minus' },
];

/** Button -> action; a button left out does nothing while playing. */
export type GamepadMapping = Partial<Record<Button, Action>>;

export const DEFAULT_MAPPING: Readonly<GamepadMapping> = {
  a: 'jump', b: 'slide', y: 'hit', zl: 'hit', zr: 'throw', r: 'fire', plus: 'pause', minus: 'music',
};

export interface GamepadLayout {
  mapping: Readonly<GamepadMapping>;
  /** key code sent while playing */
  play: Partial<Record<Button, string>>;
  /** two title-screen help lines, the second ends with the music state */
  title(musicMuted: boolean): readonly [string, string];
  /** one-line help for the two-player title screen */
  short: string;
  /** HTML help under the picture */
  note: string;
}

const TITLE_WIDTH = 62;

/** Reads a stored mapping; anything missing or unreadable gives the default. Unknown buttons and actions are dropped. */
export function parseMapping(json: string | null): GamepadMapping {
  if (json === null) return { ...DEFAULT_MAPPING };
  try {
    const data: unknown = JSON.parse(json);
    if (!data || typeof data !== 'object' || Array.isArray(data)) return { ...DEFAULT_MAPPING };
    const mapping: GamepadMapping = {};
    for (const { id } of MAPPABLE_BUTTONS) {
      const action = (data as Record<string, unknown>)[id];
      if (ACTIONS.some((a) => a.id === action)) mapping[id] = action as Action;
    }
    return mapping;
  } catch {
    return { ...DEFAULT_MAPPING };
  }
}

export function gamepadLayout(mapping: Readonly<GamepadMapping> = DEFAULT_MAPPING): GamepadLayout {
  const play: Partial<Record<Button, string>> = {};
  for (const { id } of MAPPABLE_BUTTONS) {
    const action = ACTIONS.find((a) => a.id === mapping[id]);
    if (action) play[id] = action.code;
  }
  const used = ACTIONS
    .map((action) => ({ action, buttons: MAPPABLE_BUTTONS.filter((b) => mapping[b.id] === action.id) }))
    .filter(({ buttons }) => buttons.length);
  const token = (action: ActionInfo, buttons: typeof MAPPABLE_BUTTONS, muted: boolean) =>
    `${buttons.map((b) => b.title).join('/')} ${action.title}${action.id === 'music' ? ` (${muted ? 'AV' : 'PÅ'})` : ''}`;
  const moves = used.filter(({ action }) => action.id !== 'pause' && action.id !== 'music');
  return {
    mapping: { ...mapping },
    play,
    title(muted) {
      const first = ['STIKKE/PILKORS LØP', '↓ SKLI/NED'];
      const rest = used.map(({ action, buttons }) => token(action, buttons, muted));
      if (used[0]?.action.id === 'jump') first.push(rest.shift()!);
      // move help to the first line while the second is too wide for the screen
      while (rest.length > 1 && rest.join('  ').length > TITLE_WIDTH && [...first, rest[0]].join('   ').length <= TITLE_WIDTH) {
        first.push(rest.shift()!);
      }
      return [first.join('   '), rest.join('  ')];
    },
    short: moves.map(({ action, buttons }) => token(action, buttons, false)).join('  '),
    note: ['<b>Stikke/pilkors</b> løp, ↓ skli/ned',
      ...used.map(({ action, buttons }) => `<b>${buttons.map((b) => b.label).join('/')}</b> ${action.note}`)].join(' · '),
  };
}
