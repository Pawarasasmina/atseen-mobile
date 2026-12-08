import type { SettingsMembership } from '../services/settingsTypes';
export const activeLibraryMembership = (item: SettingsMembership, now = Date.now()) => ['ACTIVE', 'CANCEL_AT_PERIOD_END'].includes(item.status) && new Date(item.currentPeriodEnd).getTime() > now;
export function libraryMembershipDetail(item: SettingsMembership) {
  const date = new Date(item.currentPeriodEnd);
  const when = Number.isFinite(date.getTime()) ? date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : 'Date unavailable';
  return `#${item.memberNumber || '—'} · ${item.cancelAtPeriodEnd || item.status === 'CANCEL_AT_PERIOD_END' ? 'ends' : 'renews'} ${when}`;
}
