import type { Dream, User } from '../types';

export const DREAM_GOALS = [500, 900, 1500, 2500, 5000];
export function dreamSupporters(dream: Dream): User[] {
  const seen = new Set<string>();
  return (dream.supporters || []).filter(person => {
    const key = person.id || person._id || person.username;
    if (!key || seen.has(key)) return false;
    seen.add(key); return true;
  }).slice(0, 3);
}
export function dreamShareUrl(base: string, username: string) {
  return `${base.replace(/\/$/, '')}/profile/${encodeURIComponent(username)}?dream=1`;
}
export function dreamFormPayload(title: string, reason: string, emoji: string, goalStars: number, dream?: Dream | null) {
  if (!title.trim() || !reason.trim()) throw new Error('Dream title and why it matters are required.');
  if (!DREAM_GOALS.includes(goalStars)) throw new Error('Choose a supported Dream goal.');
  return { title: title.trim().slice(0, 40), reason: reason.trim().slice(0, 120), emoji: emoji.trim().slice(0, 16) || '✨', goalStars, ...(dream?.status === 'ACTIVE' ? { version: dream.version } : {}) };
}
