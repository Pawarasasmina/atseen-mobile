export type MessageAudience = 'everyone' | 'following' | 'no_one';
export const messageAudienceLabels: Record<MessageAudience, string> = { everyone: 'Everyone', following: 'People I follow', no_one: 'No one' };
export function messageAudience(preferences: Record<string, unknown>): MessageAudience {
  const audience = preferences.messageAudience;
  if (audience === 'everyone' || audience === 'following' || audience === 'no_one') return audience;
  return preferences.allowDirectMessages === false ? 'no_one' : 'everyone';
}
export function nextMessageAudience(current: MessageAudience): MessageAudience {
  return current === 'everyone' ? 'following' : current === 'following' ? 'no_one' : 'everyone';
}

export function privacyToggleNotice(key: 'activityStatus' | 'readReceipts', enabled: boolean): string {
  const label = key === 'activityStatus' ? 'Activity status' : 'Read receipts';
  return enabled ? `${label} on` : `${label} off — you won’t see others’ either`;
}

// Discard cached receipts immediately while the server refreshes visibility.
// Delivery indicators remain valid even when read receipts become private.
export function clearReadReceipts<T>(value: T): T {
  if (Array.isArray(value)) return value.map(item => clearReadReceipts(item)) as T;
  if (!value || typeof value !== 'object') return value;
  const result: Record<string, unknown> = Object.fromEntries(Object.entries(value).map(([key, item]) => [key, clearReadReceipts(item)]));
  if (Object.hasOwn(result, 'readAt')) { result.delivered = Boolean(result.delivered || result.readAt); result.readAt = null; }
  if (Array.isArray(result.readBy)) result.readBy = [];
  return result as T;
}
