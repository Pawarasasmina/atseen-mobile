export type NativeRoute = { type: string; id?: string; path: string; query: string };

// Only our own web origin is an app route. User websites remain external links.
export function nativeRouteFor(value: string, webBase: string): NativeRoute | null {
  let url: URL;
  try { url = new URL(value, webBase); } catch { return null; }
  if (![new URL(webBase).origin, 'https://atseen-frontend.vercel.app'].includes(url.origin)) return null;
  const path = url.pathname.replace(/^\/fan(?=\/)/, '').replace(/\/$/, '') || '/';
  const query = url.search;
  const match = path.match(/^\/(profile|world|seen|experience|posts)\/([^/]+)$/);
  if (match) {
    let id: string; try { id = decodeURIComponent(match[2]); } catch { return { type: 'unavailable', path, query }; }
    return { type: match[1] === 'profile' && id === 'seen' ? 'official' : match[1], id, path, query };
  }
  const seenEditor = path.match(/^\/studio\/seens\/([^/]+)\/edit$/);
  if (seenEditor) return { type: 'edit-seen', id: seenEditor[1], path, query };
  const story = path.match(/^\/stories\/([^/]+)$/);
  if (story) return { type: 'story', id: story[1], path, query };
  const invite = path.match(/^\/invite\/([^/]+)$/);
  if (invite) return { type: 'invite', id: invite[1], path, query };
  const savedCategory = path.match(/^\/saved\/(places|journeys|experiences|people|posts|books|comments)$/);
  if (savedCategory) return { type: 'saved', id: savedCategory[1], path, query };
  const entity = path.match(/^\/(places|books|journeys)\/([^/]+)$/);
  if (entity) return { type: entity[1] === 'places' ? 'place' : entity[1] === 'books' ? 'book' : 'journey', id: entity[2], path, query };
  const note = path.match(/^\/wall\/notes\/([^/]+)$/);
  if (note) return { type: 'legacy-note', id: note[1], path, query };
  if (path === '/wall' && url.searchParams.get('post')) return { type: 'posts', id: url.searchParams.get('post')!, path, query };
  const editor = path.match(/^\/studio\/experiences\/([^/]+)\/edit$/);
  if (editor) return { type: 'edit-experience', id: editor[1], path, query };
  if (path === '/settings' && url.searchParams.has('verification')) return { type: 'verification', path, query };
  if (/^\/studio\/worlds\/[^/]+\/edit$/.test(path)) return { type: 'create-world', id: path.split('/')[3], path, query };
  const appeal = path.match(/^\/appeals\/(MessageReport|PublicationReport)\/([^/]+)$/);
  if (appeal) return { type:'appeal', id:appeal[2], path, query: new URLSearchParams({model:appeal[1]}).toString() };
  const exact: Record<string, string> = {
    '/seens': 'feed', '/create/story': 'create-story', '/messages': 'messages', '/profile': 'self', '/wallet': 'wallet', '/wallet/ledger': 'wallet',
    '/grow': 'grow', '/studio': 'dashboard', '/settings': 'settings',
    '/settings/profile':'settings-edit', '/settings/account':'settings-preferences', '/settings/security':'settings-preferences',
    '/settings/notifications':'settings-notifications', '/settings/content':'settings-content', '/settings/direct-access':'settings-direct', '/settings/privacy':'settings-privacy', '/settings/support/about':'about',
    '/settings/business': 'business-bookings', '/settings/support/report': 'support-tickets',
    '/settings/monetization': 'monetization', '/settings/support/terms': 'terms',
    '/settings/support/help': 'help', '/create/seen': 'create-seen',
    '/create/premium-world': 'create-world', '/create/world': 'create-world',
    '/discover': 'discover', '/wall': 'wall', '/saved': 'saved', '/invitations': 'invitations',
  };
  return { type: exact[path] || 'unavailable', path, query };
}
