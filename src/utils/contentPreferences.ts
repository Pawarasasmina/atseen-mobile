export const contentPurposes = [
  ['watch', 'Watch real lives', 'Beautiful, honest, no filters'],
  ['learn', 'Learn from people', 'Routines, crafts, how they did it'],
  ['nearby', 'Find my people nearby', 'Same city, real places'],
  ['build', 'Build and earn myself', 'Creator tools first'],
] as const;
export const watchLanguages = [['en','English'],['ar','العربية'],['ru','Русский'],['uk','Українська'],['es','Español'],['pt','Português'],['fr','Français'],['de','Deutsch']] as const;
export type LocalContentPreferences = { purposes?: string[]; languages?: string[]; city?: string; topicStates?: Record<string, number> };
export const cycleContentTopic = (state: number) => state === 1 ? -1 : state === -1 ? 0 : 1;
export const toggleContentPurpose = (current: string[], key: string) => current.includes(key) ? current.filter(item => item !== key) : [...current, key].slice(-2);
export const toggleWatchLanguage = (current: string[], key: string) => current.includes(key) ? current.length === 1 ? current : current.filter(item => item !== key) : [...current, key];
export function contentDiscoveryPreferences(current: Record<string, string>, purposes: string[]) {
  return { ...current, contentDepth: purposes.includes('watch') ? 'quick' : current.contentDepth || 'both', creatorStyle: purposes.includes('learn') ? 'educational' : purposes.includes('build') ? 'practical' : current.creatorStyle || 'any', discoveryRange: purposes.includes('nearby') ? 'city' : current.discoveryRange || 'global' };
}
