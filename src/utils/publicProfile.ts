import type { DiscoverPerson } from '../types';
import type { PublicProfile } from '../services/publicProfileTypes';
export function publicProfileUsername(person: DiscoverPerson) {
  if (person.username || person.creator?.username) return person.username || person.creator!.username!;
  const handle = person.profileUrl?.match(/^\/profile\/([^/?#]+)\/?$/)?.[1];
  try { return handle ? decodeURIComponent(handle) : ''; } catch { return ''; }
}
export function publicProfilePerson(data: PublicProfile): DiscoverPerson {
  return { ...data.profile, id: data.profile.ownerUserId || '', userId: data.profile.ownerUserId || '', name: data.profile.displayName || data.profile.name, isFollowing: Boolean(data.viewerRelationship?.following), stories: data.profileStories || [], storyAvailable: Boolean(data.profile.hasActiveStories) };
}
