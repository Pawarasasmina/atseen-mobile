import type { AccountOwnership, PayoutWallet } from '../services/settingsTypes';

export function checkedOwnership(value: AccountOwnership): AccountOwnership {
  if (!value || typeof value.unwithdrawnUsd !== 'number' || !Number.isFinite(value.unwithdrawnUsd) || value.unwithdrawnUsd < 0) throw new Error('Unable to verify your earnings. Please try again before continuing.');
  return value;
}
export const formatPayoutUsd = (value?: number) => typeof value === 'number' && Number.isFinite(value) ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value) : '—';
export function canRequestPayout(wallet: PayoutWallet): boolean {
  return Boolean(wallet.payouts?.bankReady && wallet.payouts.standard?.enabled
    && typeof wallet.availableIncomeUsd === 'number' && Number.isFinite(wallet.availableIncomeUsd)
    && typeof wallet.withdrawalMinimumUsd === 'number' && Number.isFinite(wallet.withdrawalMinimumUsd) && wallet.withdrawalMinimumUsd > 0
    && wallet.availableIncomeUsd >= wallet.withdrawalMinimumUsd
    && Number.isSafeInteger(wallet.availableIncomeStars) && wallet.availableIncomeStars! > 0
    && typeof wallet.payouts.standard.feeUsd === 'number' && Number.isFinite(wallet.payouts.standard.feeUsd) && wallet.payouts.standard.feeUsd >= 0 && wallet.payouts.standard.feeUsd <= wallet.availableIncomeUsd);
}
export function nextAutomaticPayout(day: number | undefined, now = new Date()): string | null {
  if (!Number.isInteger(day) || day! < 1 || day! > 28) return null;
  const month = now.getUTCDate() >= day! ? now.getUTCMonth() + 1 : now.getUTCMonth();
  return new Date(Date.UTC(now.getUTCFullYear(), month, day)).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
}
