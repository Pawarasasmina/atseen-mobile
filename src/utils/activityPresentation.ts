import type { ActivityItem, ActivityLedgerEntry, ActivityDirection } from '../services/activityTypes';

export function activityAmount(item: ActivityItem, walletRate = 10) {
  if (!item.starsChange || item.direction !== 'received') return '';
  const stored = Number(item.metadata?.usdAmount ?? item.usdAmount), rate = Number(item.metadata?.starsPerUsd || walletRate);
  const usd = Number.isFinite(stored) && stored > 0 ? stored : Math.abs(item.starsChange) / (rate > 0 ? rate : 10);
  return `${item.starsChange > 0 ? '+' : '-'}$${usd.toFixed(2)}`;
}

function refs(item: ActivityItem) {
  const values: unknown[] = [item.reference?.id, item.transactionId, item.ledgerEntryId, item.walletLedgerId, item.messageId];
  for (const key of ['messageId', 'chatMessageId', 'dreamGiftId', 'transactionId', 'ledgerEntryId', 'walletLedgerId']) values.push(item.metadata?.[key]);
  if (/message|gift|transaction/i.test(item.target?.type || '')) values.push(item.target?.id);
  if (item.dedupeKey) { values.push(item.dedupeKey); if (/^(chat.?gift|dream.?gift|gift|message)[:/]/i.test(item.dedupeKey)) values.push(item.dedupeKey.replace(/^[^:/]+[:/]/, '')); }
  return values.filter(Boolean).map(String);
}
const gift = (item: ActivityItem) => /gift/i.test(`${item.type || ''} ${item.event || ''}`) && !/thank|refund|revers/i.test(`${item.type || ''} ${item.event || ''}`);
function sameGift(a: ActivityItem, b: ActivityItem) {
  if (a.direction !== b.direction || !gift(a) || !gift(b)) return false;
  const ar = refs(a), br = refs(b);
  if (ar.some(ref => br.includes(ref))) return true;
  if (ar.length && br.length) return false;
  const actor = (row: ActivityItem) => (row.relatedCreator || row.actor)?.id || (row.relatedCreator || row.actor)?.username;
  return Boolean(actor(a) && actor(a) === actor(b) && a.metadata?.giftImageUrl && a.metadata.giftImageUrl === b.metadata?.giftImageUrl && a.starsChange && a.starsChange === b.starsChange && Math.abs(Date.parse(a.createdAt || '') - Date.parse(b.createdAt || '')) <= 2000);
}
export function ledgerActivity(entry: ActivityLedgerEntry): ActivityItem {
  const sent = entry.starsChange < 0, person = entry.counterparty?.name || entry.counterparty?.username || 'the creator';
  const title = /CHAT_GIFT/.test(entry.event) ? sent ? `You sent a gift to ${person}` : `${person} sent you a gift`
    : /DREAM/.test(entry.event) ? sent ? `You supported ${person}’s Dream` : `${person} supported your Dream`
    : /PREMIUM_RENEWAL/.test(entry.event) ? 'Premium World renewal'
    : /PREMIUM|WORLD/.test(entry.event) ? sent ? `You unlocked ${entry.publication?.title || `${person}’s World`}` : `${person} unlocked ${entry.publication?.title || 'your World'}`
    : /DA_/.test(entry.event) ? sent ? `You opened Direct Access with ${person}` : `${person} booked Direct Access`
    : /CALL_/.test(entry.event) ? sent ? `You requested a paid call with ${person}` : `${person} completed a paid call`
    : entry.event.toLowerCase().replaceAll('_', ' ').replace(/^./, char => char.toUpperCase());
  const direction = sent ? 'sent' : 'received', filter = sent ? 'purchases' : 'earnings';
  return { ...entry, id: `ledger-${entry.id}`, type: sent ? 'wallet_debit' : 'wallet_credit', direction, filter, filterKeys: [/GIFT|DREAM/.test(entry.event) ? 'support' : filter, filter], title, relatedCreator: entry.counterparty, preview: entry.publication?.title, target: entry.publication ? { ...entry.publication, type: entry.publication.kind } : null, route: entry.publication?.id ? `/${/WORLD/.test(entry.publication.kind || '') ? 'world' : 'seen'}/${entry.publication.id}` : '/wallet/ledger' };
}
export function mergeActivity(activity: ActivityItem[], ledger: ActivityLedgerEntry[], direction: ActivityDirection, filter: string) {
  const result = activity.map(row => ({ ...row })), matched = new Set<number>();
  for (const entry of ledger.map(ledgerActivity)) {
    const index = activity.findIndex((row, i) => !matched.has(i) && sameGift(row, entry));
    if (index < 0) result.push(entry);
    else { matched.add(index); result[index] = { ...entry, ...result[index], starsChange: result[index].starsChange ?? entry.starsChange, metadata: { ...entry.metadata, ...result[index].metadata }, filterKeys: [...new Set([...(entry.filterKeys || []), ...(result[index].filterKeys || [])])] }; }
  }
  return result.filter(row => (row.direction || 'received') === direction && (filter === 'all' || row.filter === filter || row.filterKeys?.includes(filter))).sort((a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || ''));
}
