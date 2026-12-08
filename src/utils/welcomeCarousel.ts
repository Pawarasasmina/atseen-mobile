// Motion constants and gesture rules match frontend/WelcomeCarousel.jsx.
export const WELCOME_INTERVAL_MS = 4200;
export const WELCOME_TRANSITION_MS = 760;
export const WORLD_TRANSITION_MS = 500;
export const STORY_COUNT = 4;
export const WORLD_COUNT = 3;
export const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
export const cubicInOut = (value: number) => value < .5 ? 4 * value ** 3 : 1 - (-2 * value + 2) ** 3 / 2;
export function gestureAxis(dx: number, dy: number, worlds: boolean): 'x' | 'y' | null {
  if (Math.max(Math.abs(dx), Math.abs(dy)) <= 5) return null;
  return worlds && Math.abs(dy) > Math.abs(dx) ? 'y' : 'x';
}
export const closestStory = (offset: number, stride: number) => clamp(Math.round(offset / stride), 0, STORY_COUNT - 1);
export const settleWorld = (index: number, dy: number) => clamp(index + (Math.abs(dy) > 55 ? (dy < 0 ? 1 : -1) : 0), 0, WORLD_COUNT - 1);
export const worldDrag = (index: number, dy: number) => (index === 0 && dy > 0) || (index === WORLD_COUNT - 1 && dy < 0) ? dy * .2 : dy;
