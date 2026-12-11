import { SeenReactionButton, type ReactionTransport } from './SeenReactionPicker';
import { api } from '../services/api';
import type { Engagement, Session, WallPost } from '../types';

export function wallReactionEngagement(post: WallPost): Engagement {
  const breakdown: Record<string, number> = {};
  for (const [key, count] of Object.entries(post.reactionBreakdown || {})) breakdown[key.toUpperCase()] = count;
  for (const item of post.reactions || []) breakdown[item.reaction.toUpperCase()] = item.count;
  return {
    reactionCount: post.reactionCount ?? post.supportCount ?? 0,
    reactionBreakdown: breakdown,
    viewerReaction: post.viewerReaction?.toUpperCase(),
    topReactions: (post.topReactions || Object.keys(breakdown).sort((a, b) => breakdown[b] - breakdown[a])).map(key => key.toUpperCase()),
  };
}

export function WallReactionButton({ post, session, updatePost, disabled = false }: {
  post: WallPost; session: Session; updatePost: (post: WallPost) => void; disabled?: boolean;
}) {
  const id = post.originalPostId || post.id;
  const accept = (next: WallPost) => { updatePost(next); return wallReactionEngagement(next); };
  const transport: ReactionTransport = {
    load: async () => post.author
      ? accept((await api.getFeedPost(id)).post)
      : wallReactionEngagement(post),
    choose: async (key, remove) => {
      if (post.author) return accept((await api.reactToFeedPost(id, remove ? '' : key.toLowerCase())).post);
      const { engagement } = await api.reactToWall(id, key.toLowerCase(), post.shareId, session.accessToken);
      return accept({ ...post, ...engagement, reactions: undefined });
    },
  };
  return <SeenReactionButton subject="Wall" id={id} accessToken={session.accessToken} engagement={wallReactionEngagement(post)} transport={transport} disabled={disabled} onUpdate={() => {}} />;
}
