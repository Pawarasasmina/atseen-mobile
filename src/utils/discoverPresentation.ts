import type { DiscoverPerson } from '../types';
export const discoverId = (p: DiscoverPerson) => p.userId || p.creator?.id || p.creatorId || p.id?.replace(/^discover:/, '') || p._id || p.username || '';
export const discoverUsername = (p: DiscoverPerson) => p.username || p.creator?.username || '';
export const discoverName = (p: DiscoverPerson) => p.displayName || p.name || p.creator?.name || discoverUsername(p) || 'Creator';
export const discoverFollowing = (p: DiscoverPerson) => Boolean(p.isFollowing || p.following || p.actions?.following || p.creator?.following || p.creator?.isFollowing);
export const discoverLive = (p: DiscoverPerson) => String(p.activeStatus?.label || p.preview?.activeStatus?.label || p.creator?.status || p.status || '').toLowerCase() === 'at seen';
export function uniqueDiscoverPeople(people: DiscoverPerson[]) {
  const ids = new Set<string>();
  return people.filter(p => { const id = discoverId(p); if (!id || ids.has(id)) return false; ids.add(id); return true; });
}
export function discoverImages(p: DiscoverPerson) {
  return [...new Set([p.avatar || p.creator?.avatar, p.media?.type === 'video' ? p.media.poster || p.creator?.cover : p.coverImage || p.media?.url || p.creator?.cover, p.cover].filter((v): v is string => Boolean(v)))];
}
export function discoverReason(p: DiscoverPerson) {
  let reason = p.cardReason;
  if (!reason?.code) {
    const candidates = [];
    if (p.dream?.title && p.dream.status === 'active') candidates.push({ code: 'DREAM', title: p.dream.title });
    if (p.reason?.code === 'SAME_CITY' && p.city) candidates.push({ code: 'SAME_CITY', city: p.city });
    const seen = p.featuredSeen || p.latestSeen;
    if (seen?.title) candidates.push({ code: 'SHARES', category: seen.category });
    let hash = 0;
    for (const c of discoverId(p)) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
    reason = candidates.length ? candidates[hash % candidates.length] : { code: 'DISCOVER_PROFILE' };
  }
  switch (reason.code) {
    case 'DREAM': return `Dreams of: ${reason.title || ''}`;
    case 'SAME_CITY': return `Also in ${reason.city || p.city || 'your city'}`;
    case 'ACTIVE_NOW': return 'On seen right now';
    case 'SEEN_SAVED': return `Seen saved ${new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(reason.count || 0)}`;
    case 'FOLLOWED_BY': return `Followed by ${reason.name || 'someone you follow'}`;
    case 'SHARES': return `Shares ${reason.category || 'Seens'}`;
    default: return 'Discover their profile';
  }
}
