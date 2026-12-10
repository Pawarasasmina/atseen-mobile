import * as SecureStore from 'expo-secure-store';

export const firstTimeHints = {
  wall: 'Tap a label to see only those posts',
  highlights: 'Keep your best stories here — they stay after 24 hours',
  gift: 'Send a gift right from the chat',
  photo: 'Tap the photo to see today’s stories',
  swipe: 'Swipe to read',
  save: 'Save it — find it later in your Library',
  ask: 'Ask — people nearby answer',
  react: 'Tap to react',
};
export type FirstHintId = keyof typeof firstTimeHints;
export const hintOrder = Object.keys(firstTimeHints) as FirstHintId[];
const memory = new Map<string, Set<FirstHintId>>();
const writes = new Map<string, Promise<void>>();
const storageKey = (userId: string) => 'onlyme.firstHints.v1.' + Array.from(userId).map(char => char.charCodeAt(0).toString(16).padStart(4, '0')).join('');
export async function readFirstHints(userId: string) {
  const seen = memory.get(userId) || new Set<FirstHintId>(); memory.set(userId, seen);
  try { const value = JSON.parse(await SecureStore.getItemAsync(storageKey(userId)) || '[]'); if (Array.isArray(value)) for (const id of value) if (hintOrder.includes(id)) seen.add(id); } catch { /* Keep session memory if device storage is unavailable. */ }
  return new Set(seen);
}
export async function rememberFirstHint(userId: string, id: FirstHintId) {
  const seen = memory.get(userId) || new Set<FirstHintId>(); seen.add(id); memory.set(userId, seen);
  const save = (writes.get(userId) || Promise.resolve()).catch(() => {}).then(() => SecureStore.setItemAsync(storageKey(userId), JSON.stringify([...(memory.get(userId) || [])])));
  writes.set(userId, save);
  try { await save; } catch { /* Already remembered for this app session. */ }
}
