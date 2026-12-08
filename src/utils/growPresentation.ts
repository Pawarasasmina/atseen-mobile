import type { CreatorGrow, GrowCreator, GrowSource } from '../services/creatorDashboardTypes';

export function growSourceLink(url: string, source: GrowSource) {
  if (!url || !['instagram', 'tiktok', 'seen', 'other'].includes(source)) return url;
  const target = new URL(url);
  if (!/^\/invite\/[cf]-[a-z0-9_.]+-[a-f0-9]{9}(?:\.src-(instagram|tiktok|seen|other))?$/i.test(target.pathname)) return url;
  target.pathname = `${target.pathname.replace(/\.src-(instagram|tiktok|seen|other)$/i, '')}.src-${source}`;
  return target.toString();
}

export function growLinks(origin: string, username: string, codes?: CreatorGrow['codes']) {
  const base = origin.replace(/\/+$/, '');
  return {
    creator: codes?.creator ? `${base}/invite/${encodeURIComponent(codes.creator)}` : '',
    friend: codes?.friend ? `${base}/invite/${encodeURIComponent(codes.friend)}` : '',
    gift: username ? `${base}/profile/${encodeURIComponent(username)}?sendGift=1` : '',
    display: username ? `${base.replace(/^https?:\/\//, '')}/@${username}` : '',
  };
}
export function growProgress(data: CreatorGrow) {
  const total = Math.max(0, Number(data.counts?.total) || 0);
  const goal = Number(data.config?.spotlightGoal) > 0 ? Number(data.config!.spotlightGoal) : 2500;
  return { total, goal, remaining: Math.max(0, data.counts?.spotlightRemaining ?? goal - total), percent: Math.min(100, total / goal * 100) };
}
export function initialGrowCalculator(creators: GrowCreator[]) {
  const count = creators.length;
  const average = count ? creators.reduce((sum, row) => sum + Number(row.creatorMonthEarningsAmount || 0), 0) / count : 0;
  return { creators: Math.max(1, Math.min(50, count || 1)), earnings: Math.max(25, Math.min(3000, Math.round(average / 25) * 25 || 25)) };
}
export function growEstimate(creators: number, earnings: number, months = 12) {
  const monthly = creators * earnings / 10;
  return { monthly, year: monthly * months };
}
export function sliderValue(location: number, width: number, min: number, max: number, step: number) {
  if (width <= 0) return min;
  return Math.max(min, Math.min(max, min + Math.round(Math.max(0, Math.min(1, location / width)) * (max - min) / step) * step));
}
