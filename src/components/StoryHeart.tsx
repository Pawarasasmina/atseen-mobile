import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { ReactionIcon } from './SeenReactionPicker';
import { reactionKey } from '../utils/reactionPresentation';
import { seenReactions } from '../utils/seenReactions';

export function StoryHeart({ reaction, burst, disabled, onPress, onLongPress }: { reaction?: string | null; burst: number; disabled: boolean; onPress: () => void; onLongPress?: () => void }) {
  const motion = useRef(new Animated.Value(0)).current;
  const reduced = useRef(false);
  const held = useRef(false);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { reduced.current = value; });
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', value => { reduced.current = value; });
    return () => listener.remove();
  }, []);
  useEffect(() => {
    motion.stopAnimation(); motion.setValue(0);
    if (!burst || reduced.current) return;
    const animation = Animated.timing(motion, { toValue: 1, duration: 1400, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    animation.start(); return () => animation.stop();
  }, [burst, motion]);
  const selected = seenReactions.find(item => item.key === reactionKey(reaction));
  return <View style={s.anchor}>
    <Pressable accessibilityLabel={reaction ? 'Remove story reaction' : 'Like story'} accessibilityRole="button" accessibilityHint="Hold to choose another reaction" accessibilityState={{ selected: Boolean(reaction), disabled }} disabled={disabled} hitSlop={8} delayLongPress={420} onPressIn={() => { held.current = false; }} onLongPress={() => { held.current = true; onLongPress?.(); }} onPress={() => { if (!held.current) onPress(); }} style={s.button}>
      <Animated.View style={{ transform: [{ scale: motion.interpolate({ inputRange: [0, .12, .28, 1], outputRange: [1, 1.3, 1, 1] }) }] }}>
        {selected ? <ReactionIcon reaction={selected} size={25} /> : reaction ? <Text style={s.heart}>{reaction}</Text> : <Feather name="heart" size={25} color="#fff" />}
      </Animated.View>
    </Pressable>
    {burst > 0 && !reduced.current ? Array.from({ length: 7 }, (_, i) => <Animated.Text key={`${burst}-${i}`} pointerEvents="none" style={[s.particle, { opacity: motion.interpolate({ inputRange: [0, .65, 1], outputRange: [1, .65, 0] }), transform: [{ translateX: motion.interpolate({ inputRange: [0, 1], outputRange: [0, (i - 3) * 19] }) }, { translateY: motion.interpolate({ inputRange: [0, 1], outputRange: [0, -160 - (i % 3) * 40] }) }, { scale: motion.interpolate({ inputRange: [0, 1], outputRange: [.8, 1.2] }) }] }]}>{selected?.icon || '\u2764\uFE0F'}</Animated.Text>) : null}
  </View>;
}
const s = StyleSheet.create({ anchor: { width: 34, height: 40, overflow: 'visible' }, button: { flex: 1, alignItems: 'center', justifyContent: 'center' }, heart: { fontSize: 25, lineHeight: 32 }, particle: { position: 'absolute', left: 1, bottom: 12, fontSize: 28 } });
