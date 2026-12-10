export type CoverCrop = { x: number; y: number; width: number; height: number };
export type CoverPosition = { x: number; y: number; scale: number };
export type CoverTouchPoint = { count: number; x: number; y: number; distance: number };
export function coverTouchPoint(touches: readonly { pageX: number; pageY: number }[]): CoverTouchPoint {
  const first = touches[0], second = touches[1];
  return { count: Math.min(2, touches.length), x: second ? (first.pageX + second.pageX) / 2 : first?.pageX || 0, y: second ? (first.pageY + second.pageY) / 2 : first?.pageY || 0, distance: second ? Math.hypot(first.pageX - second.pageX, first.pageY - second.pageY) : 0 };
}
export function moveCoverGesture(position: CoverPosition, start: CoverTouchPoint, next: CoverTouchPoint, center: { x: number; y: number }): CoverPosition {
  const scale = Math.max(1, Math.min(4, position.scale * (start.distance && next.distance ? next.distance / start.distance : 1)));
  const ratio = scale / position.scale;
  return { scale, x: next.x - center.x - (start.x - center.x - position.x) * ratio, y: next.y - center.y - (start.y - center.y - position.y) * ratio };
}
export function coverGeometry(sourceWidth: number, sourceHeight: number, frameWidth: number, position: CoverPosition) {
  const frameHeight = frameWidth * 9 / 16;
  const scale = Math.max(1, Math.min(4, position.scale));
  const fit = Math.max(frameWidth / sourceWidth, frameHeight / sourceHeight) * scale;
  const width = sourceWidth * fit, height = sourceHeight * fit;
  const x = Math.max(-(width - frameWidth) / 2, Math.min((width - frameWidth) / 2, position.x));
  const y = Math.max(-(height - frameHeight) / 2, Math.min((height - frameHeight) / 2, position.y));
  return { width, height, position: { x, y, scale }, crop: { x: Math.max(0, ((width - frameWidth) / 2 - x) / width), y: Math.max(0, ((height - frameHeight) / 2 - y) / height), width: Math.min(1, frameWidth / width), height: Math.min(1, frameHeight / height) } };
}
