import { seenReactions, normalizeSeenReaction } from './seenReactions';
import type { Engagement } from '../types';

const stripVariant = (value: string) => value.replace(/[\uFE0E\uFE0F]/g, '');
export function reactionKey(value?: string | null): string {
  if (!value) return '';
  const emoji = seenReactions.find(item => stripVariant(item.icon) === stripVariant(value));
  if (emoji) return emoji.key;
  if (value === '\u{1F917}') return 'HUG';
  if (value === '\u{1F44D}') return 'LIKE';
  return normalizeSeenReaction(value.toUpperCase());
}
export function reactionEmoji(key: string): string {
  return seenReactions.find(item => item.key === reactionKey(key))?.icon || key;
}
export function emojiEngagement(value: { viewerReaction?: string | null; reactionCount?: number; reactionBreakdown?: Record<string, number> }): Engagement {
  const reactionBreakdown: Record<string, number> = {};
  for (const [emoji, count] of Object.entries(value.reactionBreakdown || {})) {
    const key = reactionKey(emoji);
    reactionBreakdown[key] = (reactionBreakdown[key] || 0) + count;
  }
  const selected = reactionKey(value.viewerReaction);
  const topReactions = Object.keys(reactionBreakdown).filter(key => reactionBreakdown[key] > 0).sort((a, b) => reactionBreakdown[b] - reactionBreakdown[a]);
  return { ...value, viewerReaction: selected, reactionBreakdown,
    topReactions: topReactions.length ? topReactions : selected ? [selected] : [] };
}
