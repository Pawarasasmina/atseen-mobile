import type { SearchHit, SearchResults, SearchType } from '../services/searchTypes';
export const searchTabs: [SearchType, string][] = [['all', 'Top'], ['people', 'People'], ['seens', 'Seen'], ['wall_notes', 'Wall'], ['worlds', 'Worlds']];
export const searchTabsFor = (origin: string) => origin === 'Discover' ? searchTabs.filter(([key]) => key !== 'worlds') : searchTabs;
export const normalizeSearch = (query: string) => query.replace(/\s+/gu, ' ').trim().slice(0, 100);
export const isPaidSeen = (hit: SearchHit) => Number(hit.metadata?.price) > 0 && hit.metadata?.free !== true;
export function searchSection(result: SearchResults | null, selected: SearchType, section: SearchType) {
  return result?.sections?.[section] || (selected === section ? result : null);
}
export function mergeSearchResults(previous: SearchResults | null, next: SearchResults): SearchResults {
  const keys = new Set<string>();
  return { ...next, items: [...(previous?.items || []), ...(next.items || [])].filter(hit => { const key = `${hit.type}:${hit.id}`; if (keys.has(key)) return false; keys.add(key); return true; }) };
}
export const chapterTitle = (chapter: NonNullable<NonNullable<SearchHit['metadata']>['chapters']>[number]) => typeof chapter === 'string' ? chapter : chapter.title || chapter.preview || chapter.p || '';

export const officialSeenHit: SearchHit = { id: 'official:seen', type: 'official', title: 'seen', subtitle: 'Official account · how @seen works', route: '/profile/seen', verified: true, metadata: { username: 'seen' } };
export function directorySearchHits(people: import('../types').User[]): SearchHit[] {
  return people.map(person => ({ id: String(person.id || person._id || ''), type: 'person', title: person.username ? `@${person.username}` : person.name || person.displayName || 'Account', subtitle: person.name || person.displayName, image: person.avatar || person.avatarUrl || undefined, verified: Boolean(person.isVerified || person.verified), route: `/profile/${encodeURIComponent(person.username || '')}`, metadata: { username: person.username, activeStatus: person.activeStatus } }));
}
export function includeOfficialSeen(items: SearchHit[], query = '') {
  const matches = !query || 'seen official account how @seen works'.includes(query.toLowerCase());
  return matches ? [officialSeenHit, ...items.filter(hit => hit.metadata?.username?.toLowerCase() !== 'seen' && hit.id !== officialSeenHit.id)] : items;
}

// The existing full-search endpoint requires two characters. Filter its public defaults for a single character.
export function filterSearchDefaults(defaults: import('../services/searchTypes').SearchDefaults, query: string): SearchResults {
  const sections: SearchResults['sections'] = {};
  for (const [key, section] of Object.entries(defaults.sections || {})) {
    const items = (section?.items || []).filter(hit => [hit.title, hit.subtitle, hit.description, hit.metadata?.username, hit.category].filter(Boolean).join(' ').toLocaleLowerCase().includes(query.toLocaleLowerCase()));
    sections[key as SearchType] = { items, total: items.length, nextCursor: null };
  }
  return { items: [], sections, nextCursor: null };
}
