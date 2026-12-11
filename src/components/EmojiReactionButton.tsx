import { SeenReactionButton, SeenReactionPicker, type ReactionTransport, type ReactionAnchor } from './SeenReactionPicker';
import { emojiEngagement, reactionEmoji } from '../utils/reactionPresentation';
import type { Engagement } from '../types';

type Value = { viewerReaction?: string | null; reactionCount?: number; reactionBreakdown?: Record<string, number> };
type Props = { id: string; value: Value; subject: string; disabled?: boolean; load?: () => Promise<Value>; choose: (emoji: string | null) => Promise<Value>; onOpenChange?: (open: boolean) => void };
function transportFor({ value, load, choose }: Props): ReactionTransport {
  return { load: async () => emojiEngagement(load ? await load() : value),
    choose: async (key, remove) => emojiEngagement(await choose(remove ? null : reactionEmoji(key))) };
}
const ignoreUpdate = (_: Engagement) => {};
export function EmojiReactionButton(props: Props) {
  return <SeenReactionButton id={props.id} showCount={props.value.reactionCount !== undefined} subject={props.subject} accessToken="" engagement={emojiEngagement(props.value)} transport={transportFor(props)} disabled={props.disabled} onUpdate={ignoreUpdate} onOpenChange={props.onOpenChange} />;
}
export function EmojiReactionPicker(props: Props & { visible: boolean; anchor?: ReactionAnchor; onClose: () => void }) {
  return <SeenReactionPicker id={props.id} accessToken="" engagement={emojiEngagement(props.value)} transport={transportFor(props)} onUpdate={ignoreUpdate} visible={props.visible} initialMode="quick" anchor={props.anchor} onClose={props.onClose} />;
}
