export type CoverTrim = { start: number; end: number };
export function adjustCoverTrim(duration: number, trim: CoverTrim, mode: 'start' | 'end' | 'move', value: number): CoverTrim {
  const min = Math.min(.5, duration), length = Math.min(30, trim.end - trim.start);
  const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
  if (mode === 'move') { const start = clamp(value, 0, duration - length); return { start, end: start + length }; }
  if (mode === 'start') { const start = clamp(value, 0, duration - min); return { start, end: value >= trim.end ? Math.min(duration, start + length) : clamp(trim.end, start + min, Math.min(duration, start + 30)) }; }
  const end = clamp(value, min, duration);
  return { start: value <= trim.start ? Math.max(0, end - length) : clamp(trim.start, Math.max(0, end - 30), end - min), end };
}
export const trimTime = (seconds: number) => `${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(1).padStart(4, '0')}`;
