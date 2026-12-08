import type { WorldPublication } from '../services/worldTypes';

export function worldOffer(world?: WorldPublication | null) {
  const regular = Math.max(0, Number(world?.membershipOffer?.regularPrice ?? world?.pricing?.starsAmount ?? 0));
  const intro = Number(world?.membershipOffer?.introPrice || 0);
  // paymentAvailable describes one-time Seen purchases; Worlds have a separate
  // recurring membership offer, which takes precedence when the server sends it.
  const enabled = world?.membershipOffer?.enabled ?? (world?.paymentAvailable !== false);
  return { regular, price: intro > 0 && intro < regular ? intro : regular, available: regular > 0 && enabled };
}

export function worldMemberAccess(world?: WorldPublication | null) {
  if (world?.viewer?.isOwner || ['OWNER', 'ADMIN'].includes(world?.access || '')) return true;
  const expiry = world?.viewer?.currentPeriodEnd;
  if (expiry && new Date(expiry).getTime() <= Date.now()) return false;
  return Boolean(world?.viewer?.isMember || world?.access === 'ACTIVE_PREMIUM_MEMBER');
}

export function worldStories(world?: WorldPublication | null) {
  return (world?.chapters || []).flatMap(chapter => (chapter.blocks || [])
    .filter(block => block.metadata?.storyPreview && ['IMAGE', 'VIDEO'].includes(block.type || '') && (block.media?.secureUrl || block.media?.url))
    .map(block => ({ id: String(block.id || block.media?.assetId || ''), allowReplies: block.metadata?.allowReplies !== false, media: block.media!, createdAt: String(block.metadata?.createdAt || block.metadata?.publishedAt || world?.publishedAt || ''), caption: String(block.metadata?.caption || block.metadata?.label || chapter.title || ''), locked: Boolean(chapter.locked) })));
}
