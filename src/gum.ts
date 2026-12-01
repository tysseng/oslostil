import gumJson from '../assets/sprites/gum.json';

export const GUM = gumJson;
export const GUM_BLOW_DURATION = GUM.sprites.gum_blow.frames / GUM.sprites.gum_blow.fps;
export type GumIdleFrame = keyof typeof GUM.child_mouth;
