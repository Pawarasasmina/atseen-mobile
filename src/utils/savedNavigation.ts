import type { SavedCategory, SavedEntry } from '../services/nativeFeatureTypes';
export const savedCategories: { id: SavedCategory; title: string; icon: 'map-pin' | 'compass' | 'lock' | 'heart' | 'edit-3' | 'book-open' | 'message-circle' }[] = [
  { id: 'places', title: 'Places', icon: 'map-pin' }, { id: 'journeys', title: 'Journeys', icon: 'compass' },
  { id: 'experiences', title: 'Experiences', icon: 'lock' }, { id: 'people', title: 'People', icon: 'heart' },
  { id: 'posts', title: 'Posts', icon: 'edit-3' }, { id: 'books', title: 'Books', icon: 'book-open' },
  { id: 'comments', title: 'Comments', icon: 'message-circle' },
];
export function savedEntryRoute(category: SavedCategory, entry: SavedEntry) {
  if (category === 'comments') {
    if (entry.parent?.id && ['wallPost', 'wallShare'].includes(entry.parent.type || '')) { const query = entry.parent.route?.split('?')[1] || ''; const share = new URLSearchParams(query).get('shareId'); return `/wall/notes/${entry.parent.id}${share ? `?shareId=${encodeURIComponent(share)}` : ''}`; }
    return entry.parent?.route || '';
  }
  if (category === 'people') return entry.username ? `/profile/${encodeURIComponent(entry.username)}` : '';
  if (category === 'posts') {
    const item = entry.item; if (!item) return '';
    const id = item.id || ('_id' in item ? item._id : '');
    const share = 'shareId' in item ? item.shareId : null;
    return entry.type === 'seen' ? `/seen/${id}` : ['wallPost', 'wallShare'].includes(entry.type || '') ? `/wall/notes/${id}${share ? `?shareId=${encodeURIComponent(share)}` : ''}` : `/posts/${id}`;
  }
  if (category === 'journeys' && entry.route === '/orbit') return `/journeys/${entry.id}`;
  return entry.route || (category === 'experiences' ? `/world/${entry.id}` : category === 'places' ? `/places/${entry.id}` : category === 'books' ? `/books/${entry.id}` : `/journeys/${entry.id}`);
}
