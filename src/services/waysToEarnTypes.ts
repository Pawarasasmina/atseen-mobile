export type EarningsExample = { name: string; username: string; avatar?: string; followers: number; world: { income: number; members: number }; paidSeen: { income: number; owners: number; title?: string }; gifts: { income: number; count: number } };
export type WaysToEarnData = { example: EarningsExample | null; dashboard: import('./creatorDashboardTypes').CreatorDashboard & { exchangeRate?: { starsPerUsd?: number } } };
export type EarnPitch = 'world' | 'seen' | 'gift';
export function earningsProjection(price: number, people: number, rate?: number) {
  return rate && Number.isFinite(rate) && rate > 0 ? price * people / rate : null;
}
export function giftProfileUrl(baseUrl: string, username: string) { return `${baseUrl.replace(/\/$/, '')}/profile/${encodeURIComponent(username)}?sendGift=1`; }
