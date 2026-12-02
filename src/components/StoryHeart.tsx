import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

function LitHeart() {
  return <Svg width={25} height={25} viewBox="0 0 24 24"><Defs><LinearGradient id="story-heart" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#F2F8FF" /><Stop offset="1" stopColor="#9CCBFF" /></LinearGradient></Defs><Path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z" fill="url(#story-heart)" stroke="#BFE3FF" strokeLinejoin="round" strokeWidth={1.2} /></Svg>;
}

export function StoryHeart({ reaction, burst, disabled, onPress }: { reaction?: string | null; burst: number; disabled: boolean; onPress: () => void }) {
  const motion = useRef(new Animated.Value(0)).current;
  const reduced = useRef(false);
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
  const love = reaction === '❤️' || reaction === '❤';
  return <View style={s.anchor}>
    <Pressable accessibilityLabel={reaction ? 'Remove story reaction' : 'Like story'} accessibilityState={{ selected: Boolean(reaction), disabled }} disabled={disabled} hitSlop={8} onPress={onPress} style={s.button}>
      <Animated.View style={{ transform: [{ scale: motion.interpolate({ inputRange: [0, .12, .28, 1], outputRange: [1, 1.3, 1, 1] }) }] }}>
        {love ? <LitHeart /> : reaction ? <Text style={s.heart}>{reaction}</Text> : <Feather name="heart" size={25} color="#fff" />}
      </Animated.View>
    </Pressable>
    {burst > 0 && !reduced.current ? Array.from({ length: 7 }, (_, i) => <Animated.Text key={`${burst}-${i}`} pointerEvents="none" style={[s.particle, { opacity: motion.interpolate({ inputRange: [0, .65, 1], outputRange: [1, .65, 0] }), transform: [{ translateX: motion.interpolate({ inputRange: [0, 1], outputRange: [0, (i - 3) * 19] }) }, { translateY: motion.interpolate({ inputRange: [0, 1], outputRange: [0, -160 - (i % 3) * 40] }) }, { scale: motion.interpolate({ inputRange: [0, 1], outputRange: [.8, 1.2] }) }] }]}>{'🩵'}</Animated.Text>) : null}
  </View>;
}
const s = StyleSheet.create({ anchor: { width: 34, height: 40, overflow: 'visible' }, button: { flex: 1, alignItems: 'center', justifyContent: 'center' }, heart: { fontSize: 25, lineHeight: 32 }, particle: { position: 'absolute', left: 1, bottom: 12, fontSize: 28 } });
