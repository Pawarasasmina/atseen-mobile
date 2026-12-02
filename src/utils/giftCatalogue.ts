import type { Gift } from '../services/giftTypes';
// SectionList also calls this with section objects for header/footer visibility.
export function giftRowKey(item: unknown, index = 0): string {
  if (Array.isArray(item)) return `gifts:${item.map(gift => String(gift?.id || '')).join(':') || index}`;
  if (item && typeof item === 'object' && 'id' in item) return `section:${String(item.id)}`;
  return `section:${index}`;
}
export function giftSections(gifts: Gift[]) {
  const groups = new Map<string, { id: string; title: string; order: number; gifts: Gift[]; data: Gift[][] }>();
  for (const gift of gifts) {
    if (gift.category?.name.trim().toLowerCase() === 'most gifted') continue;
    const key = gift.category?.id || 'other';
    if (!groups.has(key)) groups.set(key, { id: key, title: gift.category?.name || 'Other gifts', order: gift.category?.sortOrder ?? 100000, gifts: [], data: [] });
    groups.get(key)!.gifts.push(gift);
  }
  return [...groups.values()].sort((a, b) => a.order - b.order || a.title.localeCompare(b.title)).map(group => ({ ...group, data: Array.from({ length: Math.ceil(group.gifts.length / 3) }, (_, i) => group.gifts.slice(i * 3, i * 3 + 3)) }));
}
export const mostGifted = (gifts: Gift[]) => gifts.filter(gift => Number(gift.receivedCount) > 0).sort((a, b) => Number(b.receivedCount) - Number(a.receivedCount)).slice(0, 4);
