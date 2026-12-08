import type { SettingsMembership } from '../services/settingsTypes';

export function subscriptionRowDetail(item: SettingsMembership): string {
  const date = new Date(item.currentPeriodEnd);
  const end = Number.isFinite(date.getTime()) ? date.toLocaleDateString('en', { month: 'short', day: 'numeric' }) : 'Date unavailable';
  return item.cancelAtPeriodEnd || item.status === 'CANCEL_AT_PERIOD_END'
    ? `Ends ${end}`
    : `Renews ${end} · ${item.starsPerPeriod.toLocaleString()} coins`;
}

export function subscriptionSummary(items: SettingsMembership[], now = Date.now()): string {
  const active = items.filter(item => ['ACTIVE', 'CANCEL_AT_PERIOD_END'].includes(item.status) && new Date(item.currentPeriodEnd).getTime() > now);
  const next = active.filter(item => item.autoRenew && !item.cancelAtPeriodEnd && item.status === 'ACTIVE').sort((a, b) => new Date(a.currentPeriodEnd).getTime() - new Date(b.currentPeriodEnd).getTime())[0];
  if (next) return `Renews ${new Date(next.currentPeriodEnd).toLocaleDateString('en', { month: 'short', day: 'numeric' })} · ${next.starsPerPeriod.toLocaleString()} coins`;
  return active.length ? `${active.length} active subscription${active.length === 1 ? '' : 's'}` : 'No subscriptions';
}
