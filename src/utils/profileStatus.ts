import type { ActiveStatus, ShareRecipient } from '../types';

type StatusProfile = { profile: { ownerUserId?: string; username?: string; activeStatus?: ActiveStatus | null } };
export async function hydrateProfileStatuses<T extends ShareRecipient>(people: T[], load: (username: string) => Promise<StatusProfile>): Promise<T[]> {
  const result = [...people];
  let next = 0;
  // Limit concurrent public-profile reads when a share sheet contains many users.
  await Promise.all(Array.from({ length: Math.min(4, people.length) }, async () => {
    while (next < people.length) {
      const index = next++, person = people[index];
      const username = person.username?.replace(/^@/, '').trim();
      if (!username) continue;
      try {
        const { profile } = await load(username);
        if (profile.ownerUserId && person.id && profile.ownerUserId !== person.id) continue;
        if (profile.username && profile.username.toLowerCase() !== username.toLowerCase()) continue;
        if (Object.prototype.hasOwnProperty.call(profile, 'activeStatus')) {
          result[index] = { ...person, activeStatus: profile.activeStatus ?? null, atSeenActive: false, statusEmoji: undefined };
        }
      } catch { /* Keep the recipient API's status when the profile is unavailable. */ }
    }
  }));
  return result;
}
