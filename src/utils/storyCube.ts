export const cubeOffsets = [-1, -.75, -.5, -.25, 0, .25, .5, .75, 1];
export const cubeTranslations = (width: number) => cubeOffsets.map(offset => width / 2 * Math.tan(offset * Math.PI / 4));
export function storySwipeTarget(index: number, count: number, width: number, dx: number, velocity: number) {
  const direction = Math.abs(dx) >= width * .2 ? (dx < 0 ? 1 : -1)
    : Math.abs(dx) > 12 && Math.abs(velocity) > .45 ? (velocity < 0 ? 1 : -1) : 0;
  return Math.max(0, Math.min(count - 1, index + direction));
}
