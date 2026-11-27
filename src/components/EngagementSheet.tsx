import { EngagementSheet as ReaderEngagementSheet } from './ReaderEngagementSheet';
export { ReactionSummary } from './ReaderEngagementSheet';
import { SeenReactionPicker } from './SeenReactionPicker';
import { SeenCommentsSheet } from './SeenCommentsSheet';
import type { Engagement } from '../types';

export { seenReactions as reactions } from '../utils/seenReactions';
type Props = { accessToken: string; engagement: Engagement; id: string; inlineComments?: boolean; title?: string; mode: 'comments' | 'reactions' | null; onClose: () => void; onUpdate: (engagement: Engagement) => void };

export function EngagementSheet({ accessToken, engagement, id, mode, onClose, onUpdate, inlineComments, title }: Props) {
  if (inlineComments) return <ReaderEngagementSheet accessToken={accessToken} engagement={engagement} id={id} mode={mode} onClose={onClose} onUpdate={onUpdate} inlineComments title={title} />;
  if (mode === 'reactions') return <SeenReactionPicker visible id={id} accessToken={accessToken} engagement={engagement} onClose={onClose} onUpdate={onUpdate} />;
  return <SeenCommentsSheet visible={mode === 'comments'} id={id} accessToken={accessToken} engagement={engagement} onClose={onClose} onUpdate={onUpdate} />;
}
