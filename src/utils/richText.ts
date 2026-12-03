export const RICH_TEXT_COLORS = [
  '#ffffff', '#f6e85f', '#c7ff5f', '#6ecf97', '#9ccbff', '#b8a7ff', '#ff78b6', '#ff8a55', '#111820',
] as const;

export const MUTED_TEXT_COLORS = [
  '#9aa3ad', '#9b8f3a', '#6f8d44', '#4b8662', '#5d7896', '#675a9a', '#914870', '#9a5b3e', '#242b35',
] as const;

export type RichTextRange = {
  start: number;
  end: number;
  color?: string;
  backgroundColor?: string;
  bold?: boolean;
  italic?: boolean;
  size?: 'SMALL' | 'LARGE';
};

export type RichTextStyle = Omit<RichTextRange, 'start' | 'end'>;

export const readRichTextRanges = (metadata: Record<string, unknown> | undefined, textLength: number): RichTextRange[] => {
  const source = Array.isArray(metadata?.richTextRanges) ? metadata.richTextRanges : [];
  return source.flatMap((raw) => {
    if (!raw || typeof raw !== 'object') return [];
    const value = raw as Record<string, unknown>;
    const start = Math.max(0, Math.min(textLength, Math.floor(Number(value.start))));
    const end = Math.max(start, Math.min(textLength, Math.floor(Number(value.end))));
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return [];
    const range: RichTextRange = { start, end };
    if (typeof value.color === 'string') range.color = value.color.toLowerCase();
    if (typeof value.backgroundColor === 'string') range.backgroundColor = value.backgroundColor.toLowerCase();
    if (value.bold === true) range.bold = true;
    if (value.italic === true) range.italic = true;
    if (value.size === 'SMALL' || value.size === 'LARGE') range.size = value.size;
    return Object.keys(range).length > 2 ? [range] : [];
  });
};

export const applyRichTextStyle = (ranges: RichTextRange[], start: number, end: number, style: RichTextStyle | null): RichTextRange[] => {
  if (end <= start) return ranges;
  const points = [...new Set([start, end, ...ranges.flatMap((range) => [range.start, range.end])])].sort((a, b) => a - b);
  return points.slice(0, -1).flatMap((segmentStart, index) => {
    const segmentEnd = points[index + 1];
    const existing = ranges.filter((range) => range.start <= segmentStart && range.end >= segmentEnd).reduce<RichTextStyle>((combined, range) => ({ ...combined, ...(range.color ? { color: range.color } : {}), ...(range.backgroundColor ? { backgroundColor: range.backgroundColor } : {}), ...(range.bold ? { bold: true } : {}), ...(range.italic ? { italic: true } : {}), ...(range.size ? { size: range.size } : {}) }), {});
    const selected = segmentStart >= start && segmentEnd <= end;
    const next = selected ? (style ? { ...existing, ...style } : {}) : existing;
    return Object.keys(next).length ? [{ start: segmentStart, end: segmentEnd, ...next }] : [];
  });
};

export const richTextSegments = (text: string, ranges: RichTextRange[]) => {
  const points = [...new Set([0, text.length, ...ranges.flatMap((range) => [range.start, range.end])])].sort((a, b) => a - b);
  return points.slice(0, -1).map((start, index) => {
    const end = points[index + 1];
    const style = ranges.filter((range) => range.start <= start && range.end >= end).reduce<RichTextStyle>((combined, range) => ({ ...combined, color: range.color || combined.color, backgroundColor: range.backgroundColor || combined.backgroundColor, bold: range.bold || combined.bold, italic: range.italic || combined.italic, size: range.size || combined.size }), {});
    return { end, start, style, text: text.slice(start, end) };
  });
};

export const reconcileRichTextRanges = (previous: string, next: string, ranges: RichTextRange[]) => {
  let prefix = 0;
  while (prefix < previous.length && prefix < next.length && previous[prefix] === next[prefix]) prefix += 1;
  let oldSuffix = previous.length; let newSuffix = next.length;
  while (oldSuffix > prefix && newSuffix > prefix && previous[oldSuffix - 1] === next[newSuffix - 1]) { oldSuffix -= 1; newSuffix -= 1; }
  const delta = newSuffix - oldSuffix;
  return ranges.flatMap((range) => {
    if (range.end <= prefix) return [range];
    if (range.start >= oldSuffix) return [{ ...range, start: range.start + delta, end: range.end + delta }];
    const start = Math.min(range.start, prefix);
    const end = Math.max(start, Math.min(prefix, range.end));
    return end > start ? [{ ...range, start, end }] : [];
  });
};
