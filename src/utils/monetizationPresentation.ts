import type { Gift } from '../services/giftTypes';
import type { MonetizationSettings } from '../services/settingsTypes';
export type MonetizationDestination = 'gifts' | 'dream' | 'directAccess' | 'paidSeens' | 'world' | 'offers' | 'payouts' | 'verification' | 'holds' | 'accountType' | 'eligibility';
export function monetizationDestination(row: Exclude<MonetizationDestination, 'eligibility'>, data: MonetizationSettings): MonetizationDestination {
  if (['offers', 'accountType'].includes(row)) return 'accountType';
  if (['payouts', 'verification', 'holds'].includes(row)) return row;
  if (['directAccess', 'world'].includes(row) && data.accountType === 'personal') return 'accountType';
  if (!data.enabled) {
    if (data.accountType === 'personal') return 'accountType';
    if (!data.hasDateOfBirth || !data.country || !data.eligibility.terms || !data.eligibility.age || !data.policy.enabled) return 'eligibility';
    return 'verification';
  }
  if (['directAccess', 'paidSeens', 'world'].includes(row) && !data.sellerReady) return 'verification';
  return row;
}
export function creatorWorldPath(items: { id?: string; _id?: string; status?: string }[]) {
  const existing = items.find(item => ['PUBLISHED', 'CHANGES_REQUESTED', 'PENDING_REVIEW', 'REJECTED'].includes(item.status || '')) || items.find(item => item.status === 'DRAFT');
  if (!existing) return '/create/premium-world';
  const id = existing.id || existing._id;
  if (!id) throw new Error('World ID is missing. Please refresh and try again.');
  return existing.status === 'DRAFT' ? `/studio/worlds/${encodeURIComponent(id)}/edit` : `/world/${encodeURIComponent(id)}`;
}
export type GiftPreference = Gift & { enabled: boolean };
export function giftCollections(gifts: GiftPreference[]) {
  const groups = new Map<string, { id: string; name: string; sortOrder: number; gifts: GiftPreference[] }>();
  for (const gift of gifts) {
    const category = gift.category;
    if (!category?.id) continue;
    if (!groups.has(category.id)) groups.set(category.id, { id: category.id, name: category.name, sortOrder: category.sortOrder ?? 100000, gifts: [] });
    groups.get(category.id)!.gifts.push(gift);
  }
  return [...groups.values()].sort((a, b) => a.sortOrder - b.sortOrder);
}
export function toggleGiftCollection(gifts: GiftPreference[], collectionId: string) {
  const collection = gifts.filter(gift => gift.category?.id === collectionId);
  const enabled = !collection.every(gift => gift.enabled);
  return gifts.map(gift => gift.category?.id === collectionId ? { ...gift, enabled } : gift);
}
