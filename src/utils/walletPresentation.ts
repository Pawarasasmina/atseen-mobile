import type { WalletEntry, WalletPack } from '../services/walletTypes';
export const walletMoney = (value?: number | null) => value == null || !Number.isFinite(Number(value)) ? '—' : `$${Number(value).toFixed(2)}`;
export const walletRate = (rate?: number) => Number.isFinite(rate) && Number(rate) > 0 ? Number(rate) : null;
export const validWalletPacks = (packs: WalletPack[] = []) => packs.filter(pack => Number.isFinite(pack.usd) && pack.usd > 0 && Number.isSafeInteger(pack.stars) && pack.stars > 0 && Number.isSafeInteger(pack.bonusStars ?? 0) && (pack.bonusStars ?? 0) >= 0 && Number.isFinite(pack.totalUsd ?? pack.usd) && (pack.totalUsd ?? pack.usd) > 0 && Number.isFinite(pack.taxUsd ?? 0) && (pack.taxUsd ?? 0) >= 0);
export const creatorWalletEvents = new Set(['WORLD_CREATOR_EARNING','PREMIUM_CREATOR_EARNING','DREAM_CREATOR_EARNING','CHAT_GIFT_EARNING','DA_CREATOR_EARNING','CALL_CREATOR_EARNING','REFERRAL_CREATOR_EARNING']);
export function walletEntryUsd(item: WalletEntry, rate: number | null) { const stored = item.usdAmount ?? item.metadata?.usdAmount; return stored != null && Number.isFinite(Number(stored)) ? Math.abs(Number(stored)) : rate ? Math.abs(item.starsChange) / rate : null; }
export function walletEntryTitle(item: WalletEntry) {
  const person = item.counterparty?.name, publication = item.publication?.title, debit = item.starsChange < 0;
  if (['CREDIT_ADMIN','WALLET_TOPUP_CREDIT'].includes(item.event)) return 'Coin pack';
  if (item.event === 'INCOME_CONVERSION_DEBIT') return 'Creator income converted';
  if (item.event === 'INCOME_CONVERSION_CREDIT') return 'Coins from creator income';
  if (item.event.includes('DA_')) return person ? `${person} unlocked your question` : 'Direct Access unlocked';
  if (item.event.includes('CALL_')) return person ? `${person} booked a call` : 'Paid call';
  if (item.event === 'CHAT_GIFT_DEBIT') return person ? `Gift to ${person}` : 'Gift sent';
  if (item.event === 'CHAT_GIFT_EARNING') return person ? `${person} sent you a gift` : 'Gift received';
  if (item.event === 'REFERRAL_CREATOR_EARNING') return person ? `${person} joined through your link` : 'Referral earning';
  if (item.event.includes('DREAM')) return person ? `${person} supported your Dream${publication ? ` “${publication}”` : ''}` : publication || 'Dream support';
  if (item.event.includes('PREMIUM')) return debit ? `You joined ${person || 'the creator'}’s World` : person ? `${person} joined your World` : publication || 'World subscription';
  if (item.event.includes('WORLD')) return debit ? `You unlocked ${publication || 'a Seen'}${person ? ` from ${person}` : ''}` : person ? `${person} unlocked ${publication || 'your Seen'}` : publication || 'World unlock';
  return item.event.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, letter => letter.toUpperCase());
}

export function walletReferralSummary(referral?: { creators: number; thisMonthUsd: number }) {
  const count = referral?.creators;
  const known = typeof count === 'number' && Number.isSafeInteger(count) && count >= 0;
  const amount = referral?.thisMonthUsd;
  return {
    detail: known ? count === 0 ? 'No settled creator referrals this month' : `${count} ${count === 1 ? 'creator' : 'creators'} \u00b7 this month` : 'View your creator referrals in Grow',
    amount: typeof amount === 'number' && Number.isFinite(amount) && amount >= 0 ? `+${walletMoney(amount)}` : '\u2014',
  };
}
