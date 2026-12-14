import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Easing, StyleSheet, View } from 'react-native';

// Mirrors .wall-need-live / wallNeedLive in the web app.
export function WallRightNowDot({ active = true }: { active?: boolean }) {
  const progress = useRef(new Animated.Value(0)).current;
  const [reducedMotion, setReducedMotion] = useState(true);
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then(value => { if (alive) setReducedMotion(value); }).catch(() => {});
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', setReducedMotion);
    const app = AppState.addEventListener('change', value => setForeground(value === 'active'));
    return () => { alive = false; motion.remove(); app.remove(); };
  }, []);
  useEffect(() => {
    progress.setValue(0);
    if (!active || !foreground || reducedMotion) return;
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(progress, { toValue: 1, duration: 900, easing: Easing.bezier(.42, 0, .58, 1), useNativeDriver: true, isInteraction: false }),
      Animated.timing(progress, { toValue: 0, duration: 900, easing: Easing.bezier(.42, 0, .58, 1), useNativeDriver: true, isInteraction: false }),
    ]));
    animation.start();
    return () => { animation.stop(); progress.setValue(0); };
  }, [active, foreground, reducedMotion, progress]);
  return <Animated.View pointerEvents="none" accessible={false} style={[s.dot, { opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [1, .55] }), transform: [{ scale: progress.interpolate({ inputRange: [0, 1], outputRange: [1, 1.35] }) }] }]}><View style={s.ring} /></Animated.View>;
}
const s = StyleSheet.create({
  dot: { position: 'absolute', top: 4, right: 4, width: 8, height: 8, borderRadius: 4, backgroundColor: '#FF8A7A', shadowColor: '#FF8A7A', shadowOpacity: .8, shadowRadius: 10, shadowOffset: { width: 0, height: 0 }, elevation: 3 },
  ring: { position: 'absolute', inset: -2, borderWidth: 2, borderColor: '#0A0C0F', borderRadius: 6 },
});
