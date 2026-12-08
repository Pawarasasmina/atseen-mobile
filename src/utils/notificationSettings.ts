export const notificationDefinitions = [
  ['comments', 'Comments', 'Named, one by one'],
  ['reactions', 'Reactions', 'Batched — Anna and 26 others'],
  ['followers', 'New followers', ''], ['saves', 'Saves', 'Anonymous counts only'],
  ['reposts', 'Reposts', ''], ['messages', 'Messages', ''],
  ['directAccess', 'Direct Access & income', 'Always in dollars'],
] as const;
export function sheetPreferences(current: Record<string, boolean>): Record<string, boolean> {
  return Object.fromEntries(notificationDefinitions.map(([key]) => [key, current[key] ?? (['comments', 'reactions', 'followers', 'saves', 'reposts'].includes(key) ? current.inApp ?? true : true)]));
}
export function notificationPayload(current: Record<string, boolean>, key: string, enabled: boolean, role = 'fan'): Record<string, boolean> {
  const next = { ...sheetPreferences(current), [key]: enabled };
  const inApp = notificationDefinitions.some(([name]) => next[name] !== false);
  return role === 'admin' ? { email: current.email ?? true, inApp, security: true } : { email: current.email ?? true, inApp, ...next, marketing: current.marketing ?? false };
}
export type NotificationActivity = { id?: string; _id?: string; createdAt: string; title?: string; description?: string; message?: string; type?: string; direction?: string };
export type NotificationWeekCard = { id: string; text: string; createdAt: string };
export async function loadNotificationWeek(getPage: (page: number) => Promise<{ items?: NotificationActivity[]; activity?: NotificationActivity[]; pageInfo?: { hasMore?: boolean } }>, since: string, signal?: AbortSignal): Promise<NotificationWeekCard[]> {
  const start = Date.parse(since), days = new Map<number, NotificationWeekCard>();
  if (!Number.isFinite(start)) return [];
  const items: NotificationActivity[] = [];
  for (let page = 1; !signal?.aborted; page++) {
    const data = await getPage(page), batch = data.items || data.activity || [];
    items.push(...batch);
    if (!batch.length || !data.pageInfo?.hasMore || batch.some(item => Date.parse(item.createdAt) < start)) break;
  }
  for (const item of items.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))) {
    const time = Date.parse(item.createdAt), day = Math.floor((time - start) / 86400000) + 1;
    const text = item.title || item.description || item.message;
    if (!Number.isFinite(day) || day < 1 || day > 7 || !text || days.has(day) || item.direction === 'sent' || ['profile_view', 'profile_viewed'].includes(item.type || '')) continue;
    days.set(day, { id: item.id || item._id || `${day}-${time}`, text, createdAt: item.createdAt });
  }
  return [...days.values()];
}
