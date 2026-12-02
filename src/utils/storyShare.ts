export function storyShareLink(baseUrl: string, storyId: string) {
  return `${baseUrl.replace(/\/$/, '')}/stories/${encodeURIComponent(storyId)}`;
}
export function storyExternalLink(target: 'whatsapp' | 'telegram' | 'messages', url: string, title: string, ios: boolean) {
  const message = `${title}\n${url}`;
  if (target === 'whatsapp') return `whatsapp://send?text=${encodeURIComponent(message)}`;
  if (target === 'telegram') return `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(title)}`;
  return `sms:${ios ? '&' : '?'}body=${encodeURIComponent(message)}`;
}
import type { ShareRecipient } from '../types';
export function storyRecipientBadge(person: Pick<ShareRecipient, 'activeStatus' | 'atSeenActive' | 'statusEmoji'>, selected: boolean) {
  if (selected) return { kind: 'selected' as const, label: 'Selected', emoji: '' };
  const status = person.activeStatus;
  if (status?.isActive === false || (status?.expiresAt && Date.parse(status.expiresAt) <= Date.now())) return null;
  // Explicit null is the server's cleared/expired status; do not resurrect a stale flag.
  if (status === null) return null;
  const presets: Record<string, [string, string]> = {
    right_now: ['\u26a1', 'Right now'], at_gym: ['\ud83d\udcaa', 'At the gym'], celebrating: ['\ud83c\udf89', 'Celebrating'],
    coffee_break: ['\u2615', 'Coffee break'], traveling: ['\u2708\ufe0f', 'Traveling'], working: ['\ud83e\uddd1\u200d\ud83d\udcbb', 'Working'], relaxing: ['\ud83c\udf19', 'Relaxing'],
  };
  const label = status?.label?.trim() || '';
  const normalized = label.replace(/[^a-z]/gi, '').toLowerCase();
  if (status?.presetKey === 'at_seen' || normalized === 'atseen' || (!status && person.atSeenActive)) return { kind: 'eye' as const, label: label || 'At seen', emoji: '' };
  const preset = presets[status?.presetKey || ''] || Object.values(presets).find(item => item[1].replace(/[^a-z]/gi, '').toLowerCase() === normalized);
  const labelEmoji = label.match(/\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?)*/u)?.[0];
  const emoji = status?.emoji || labelEmoji || preset?.[0] || person.statusEmoji || (label ? '💬' : '');
  return emoji ? { kind: 'emoji' as const, label: status?.label || preset?.[1] || 'Status', emoji } : null;
}
