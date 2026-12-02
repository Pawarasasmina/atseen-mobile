import type { Seen } from '../types';

export const PROFILE_AVATAR_MOTION = {
  orbitDuration: 2400,
  orbitDelay: 350,
  orbitBezier: [.45, .05, .25, 1] as const,
  storyPulseDuration: 2600,
  pressDuration: 150,
};
export const PROFILE_AVATAR_SIZE = 81;
export const PROFILE_ORBIT_SIZE = PROFILE_AVATAR_SIZE + 18;

// Match the web profile's published World eligibility, rather than showing
// a decorative planet for an archived or draft publication.
export function profileAvatarWorld(worlds: Seen[] = []) {
  return worlds.find(world => Boolean(world.id || world._id) && ['PUBLISHED', 'CHANGES_REQUESTED', 'PENDING_REVIEW', 'REJECTED'].includes(world.status || '')) || null;
}
