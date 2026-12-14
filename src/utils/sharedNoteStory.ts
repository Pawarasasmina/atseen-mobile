export type SharedNoteCard = { kind?: string; destinationRoute?: string; title?: string; subtitle?: string; eyebrow?: string; authorName?: string; authorAvatar?: string; x?: number; y?: number; scale?: number; rotation?: number; frameWidth?: number; frameHeight?: number; variant?: string; originalTranscript?: string };
export function sharedNoteId(card?: SharedNoteCard | null) {
  if (card?.kind !== 'note') return null;
  return /^\/posts\/([a-zA-Z0-9_-]+)$/.exec(card.destinationRoute || '')?.[1] || null;
}
export function sharedNoteFrame(card: SharedNoteCard, width: number, height: number, imageRatio = 9 / 16) {
  const w = Math.min(width, height * imageRatio), h = w / imageRatio;
  const scale = Math.max(.4, Math.min(3, card.scale || 1));
  const cardWidth = w * 260 / 360 * scale;
  let line = '', lineCount = 0;
  for (const word of (card.originalTranscript || card.title || '').trim().split(/\s+/)) {
    if (line && line.length + word.length + 1 > 32) { lineCount++; line = word; }
    else line += `${line ? ' ' : ''}${word}`;
  }
  lineCount = Math.min(10, Math.max(1, lineCount + (line ? 1 : 0)));
  const cardHeight = h * (66 + lineCount * 21) / 640 * scale;
  return { left: (width - w) / 2 + (card.x ?? 50) / 100 * w - cardWidth / 2, top: (height - h) / 2 + (card.y ?? 40) / 100 * h - cardHeight / 2, width: cardWidth, height: cardHeight };
}
