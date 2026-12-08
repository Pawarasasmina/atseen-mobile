import type { VerificationBadgeStatus } from '../services/settingsTypes';

export function verificationBadgeCopy({ owner, verified, status, loading, error, settingsEntry = false }: { owner: boolean; verified: boolean; status?: VerificationBadgeStatus | null; loading?: boolean; error?: boolean; settingsEntry?: boolean }) {
  if (!owner) return { title: 'Verified account', detail: 'This account has a verified badge.', action: null };
  if (loading) return { title: verified ? 'You’re verified' : 'Verification', detail: 'Checking payout setup…', action: null };
  if (error) return { title: 'Verification', detail: 'Unable to load your verification status. Please try again.', action: null };
  if (!verified && settingsEntry) return { title: 'Verification', detail: 'Complete identity verification to enable earning and payouts.', action: 'verification' as const };
  if (!verified) return { title: 'Verification status updated', detail: 'Your verified badge is no longer active. Review your verification status in Settings.', action: 'verification' as const };
  if (!status) return { title: 'You’re verified', detail: 'Your badge is on.', action: null };
  if (status.bankReady) return { title: 'You’re verified', detail: 'Your badge is on. Your bank is ready for payouts.', action: null };
  if (status.bankAvailable === false || status.available === false) return { title: 'You’re verified', detail: 'Your badge is on. Bank setup is temporarily unavailable. Please come back later.', action: null };
  if (status.status !== 'verified') return { title: 'You’re verified', detail: 'Your badge is on. Complete payout verification before withdrawing.', action: 'verification' as const };
  if (status.bankStatus === 'PENDING_REVIEW') return { title: 'You’re verified', detail: 'Your badge is on. Your bank details are under review.', action: 'bank' as const };
  return { title: 'You’re verified', detail: 'Your badge is on. Add a bank to withdraw.', action: 'bank' as const };
}
export const verifiedSealPath = Array.from({ length: 24 }, (_, index) => {
  const angle = Math.PI * index / 12 - Math.PI / 2, radius = index % 2 ? 9.03 : 10.5;
  return `${index ? 'L' : 'M'}${(12 + Math.cos(angle) * radius).toFixed(1)} ${(12 + Math.sin(angle) * radius).toFixed(1)}`;
}).join('') + 'Z';
