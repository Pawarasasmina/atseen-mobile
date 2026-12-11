import { SeenReactionButton } from './SeenReactionPicker';
import { api } from '../services/api';
import { emojiEngagement } from '../utils/reactionPresentation';
import type { Engagement, SeenComment, WallComment, WallPost } from '../types';

function findComment(rows: SeenComment[], id: string): SeenComment | undefined {
  for (const row of rows) {
    if (row.id === id) return row;
    const child = findComment(row.replies || [], id);
    if (child) return child;
  }
}
export function SeenCommentReactionButton({ item, id, accessToken, onUpdate }: {
  item: SeenComment; id: string; accessToken: string; onUpdate: (engagement: Engagement) => void;
}) {
  const accept = (engagement: Engagement) => {
    onUpdate(engagement);
    return emojiEngagement(findComment(engagement.comments || [], item.id) || item);
  };
  return <SeenReactionButton subject="Comment" id={item.id} accessToken={accessToken} engagement={emojiEngagement(item)} onUpdate={() => {}} transport={{
    load: async () => accept((await api.getSeenEngagement(id, accessToken)).engagement),
    choose: async (key, remove) => accept((remove ? await api.removeSeenCommentReaction(id, item.id, accessToken) : await api.reactToSeenComment(id, item.id, key, accessToken)).engagement),
  }} />;
}
export function WallCommentReactionButton({ item, id, disabled, onUpdate }: {
  item: WallComment; id: string; disabled?: boolean; onUpdate: (post: WallPost) => void;
}) {
  const value = (comment: WallComment) => emojiEngagement({ ...comment,
    reactionBreakdown: Object.fromEntries((comment.topReactions || []).filter(entry => typeof entry !== 'string').map(entry => typeof entry === 'string' ? [entry, 0] : [entry.reaction, entry.count])),
  });
  const accept = (post: WallPost) => { onUpdate(post); return value(post.comments?.find(row => row.id === item.id) || item); };
  return <SeenReactionButton subject="Reply" id={item.id} accessToken="" disabled={disabled} engagement={value(item)} onUpdate={() => {}} transport={{
    load: async () => accept((await api.getFeedPost(id)).post),
    choose: async (key, remove) => accept((await api.reactToWallComment(id, item.id, remove ? '' : key.toLowerCase())).post),
  }} />;
}
