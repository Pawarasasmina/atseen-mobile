import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, View } from 'react-native';
import Svg, { Circle, Ellipse } from 'react-native-svg';
import { useScreenActive } from './RetainedTabs';

/** Small rotating orbit used beside the World name. */
export function WorldOrbitIcon({ size = 16 }: { size?: number }) {
  const active = useScreenActive();
  const phase = useRef(new Animated.Value(0)).current;
  const [reduceMotion, setReduceMotion] = useState(true);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then(value => { if (alive) setReduceMotion(value); }).catch(() => {});
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { alive = false; listener.remove(); };
  }, []);
  useEffect(() => {
    if (!active || reduceMotion) return;
    const animation = Animated.loop(Animated.timing(phase, {
      toValue: 1, duration: 5000, easing: Easing.linear,
      useNativeDriver: true, isInteraction: false,
    }));
    animation.start();
    return () => { animation.stop(); phase.setValue(0); };
  }, [active, reduceMotion, phase]);
  return <View accessible={false} importantForAccessibility="no-hide-descendants" style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    <Animated.View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: phase.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }}>
      <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
        <Circle cx={16} cy={16} r={6.6} stroke="#C4DFFA" strokeWidth={2} />
        <Ellipse cx={16} cy={16} rx={4.8} ry={14} rotation={32} origin="16, 16" stroke="#C4DFFA" strokeWidth={2} />
      </Svg>
    </Animated.View>
  </View>;
}
