import { useRef, useState, type ComponentRef } from 'react';
import { Alert, View } from 'react-native';
import { StoryHeart } from './StoryHeart';
import { EmojiReactionPicker } from './EmojiReactionButton';
import type { ReactionAnchor } from './SeenReactionPicker';

export function StoryReactionButton({ id, reaction, disabled, choose, onOpenChange }: {
  id: string; reaction?: string | null; disabled: boolean;
  choose: (emoji: string | null) => Promise<{ viewerReaction?: string | null }>;
  onOpenChange: (open: boolean) => void;
}) {
  const anchor = useRef<ComponentRef<typeof View>>(null);
  const locked = useRef(false);
  const [position, setPosition] = useState<ReactionAnchor>();
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [burst, setBurst] = useState(0);
  const close = () => { setOpen(false); onOpenChange(false); };
  const save = async (emoji: string | null) => {
    if (locked.current) throw new Error('A reaction is already being saved.');
    locked.current = true; setBusy(true);
    try {
      const result = await choose(emoji);
      if (result.viewerReaction) setBurst(value => value + 1);
      return result;
    } finally { locked.current = false; setBusy(false); }
  };
  const show = () => {
    if (locked.current || disabled) return;
    anchor.current?.measureInWindow((x, y, width, height) => {
      setPosition({ x, y, width, height }); setOpen(true); onOpenChange(true);
    });
  };
  return <View ref={anchor} collapsable={false}>
    <StoryHeart reaction={reaction} burst={burst} disabled={disabled || busy} onLongPress={show} onPress={() => {
      if (locked.current) return;
      void save(reaction ? null : '❤️').catch(reason => Alert.alert('Could not react', reason instanceof Error ? reason.message : 'Please retry.'));
    }} />
    <EmojiReactionPicker id={id} subject="Story" value={{ viewerReaction: reaction }} choose={save} visible={open} anchor={position} onClose={close} />
  </View>;
}
