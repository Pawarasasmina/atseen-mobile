import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, PanResponder, StyleSheet, View, useWindowDimensions } from 'react-native';
import { cubeOffsets, cubeTranslations, storySwipeTarget } from '../utils/storyCube';

type Page = { index: number; active: boolean; direction: number; next: () => void; previous: () => void; onInteractionChange: (blocked: boolean) => void };
export function StoryCubePager({ count, initialIndex, onEnd, renderPage }: {
  count: number; initialIndex: number; onEnd: () => void; renderPage: (page: Page) => ReactNode;
}) {
  const { width } = useWindowDimensions();
  const [index, setIndex] = useState(() => Math.max(0, Math.min(count - 1, initialIndex)));
  const [moving, setMoving] = useState(false), [direction, setDirection] = useState(1);
  const position = useRef(new Animated.Value(index)).current;
  const current = useRef(index), locked = useRef(false), blocked = useRef(false), reduced = useRef(true);
  const mounted = useRef(true);
  current.current = index;
  useEffect(() => {
    mounted.current = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (mounted.current) reduced.current = value; });
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', value => { reduced.current = value; });
    return () => { mounted.current = false; listener.remove(); position.stopAnimation(); };
  }, [position]);
  useEffect(() => { position.stopAnimation(); position.setValue(current.current); locked.current = false; setMoving(false); }, [width, position]);
  const settle = useCallback((target: number) => {
    locked.current = true; setMoving(true);
    const finish = () => {
      if (!mounted.current) return;
      setDirection(Math.sign(target - current.current));
      current.current = target; blocked.current = false; setIndex(target); setMoving(false); locked.current = false;
    };
    if (reduced.current) { position.setValue(target); finish(); return; }
    Animated.timing(position, { toValue: target, duration: 300, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(({ finished }) => { if (finished) finish(); });
  }, [position]);
  const navigate = useCallback((step: number) => {
    if (locked.current || blocked.current) return;
    const target = current.current + step;
    if (target >= count) { onEnd(); return; }
    if (target < 0) return;
    settle(target);
  }, [count, onEnd, settle]);
  const gesture = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, state) => !locked.current && !blocked.current && Math.abs(state.dx) > 12 && Math.abs(state.dx) > Math.abs(state.dy) * 1.4,
    onPanResponderGrant: () => { locked.current = true; setMoving(true); },
    onPanResponderMove: (_, state) => {
      if (reduced.current) return;
      position.setValue(Math.max(0, Math.min(count - 1, current.current - state.dx / width)));
    },
    onPanResponderRelease: (_, state) => settle(storySwipeTarget(current.current, count, width, state.dx, state.vx)),
    onPanResponderTerminate: () => settle(current.current),
    onPanResponderTerminationRequest: () => false,
  }), [count, width, position, settle]);
  if (!count) return null;
  return <View style={s.viewport} {...gesture.panHandlers}>
    {[index - 1, index, index + 1].filter(page => page >= 0 && page < count).map(page => {
      const offset = Animated.subtract(page, position);
      // Two equal translations around rotateY put each face on the same cube.
      const translation = offset.interpolate({ inputRange: cubeOffsets, outputRange: cubeTranslations(width), extrapolate: 'clamp' });
      const active = page === index && !moving;
      return <Animated.View key={page} pointerEvents={active ? 'auto' : 'none'} accessibilityElementsHidden={!active} importantForAccessibility={active ? 'auto' : 'no-hide-descendants'} style={[s.face, {
        opacity: offset.interpolate({ inputRange: [-1, -.999, 0, .999, 1], outputRange: [0, 1, 1, 1, 0], extrapolate: 'clamp' }),
        transform: [{ perspective: width * 3 }, { translateX: translation }, { rotateY: offset.interpolate({ inputRange: [-1, 0, 1], outputRange: ['-90deg', '0deg', '90deg'], extrapolate: 'clamp' }) }, { translateX: translation }],
      }]}>
        {renderPage({ index: page, active, direction, next: () => navigate(1), previous: () => navigate(-1), onInteractionChange: value => { if (page === current.current) blocked.current = value; } })}
        <Animated.View pointerEvents="none" style={[s.shade, { opacity: offset.interpolate({ inputRange: [-1, 0, 1], outputRange: [.45, 0, .45], extrapolate: 'clamp' }) }]} />
      </Animated.View>;
    })}
  </View>;
}
const s = StyleSheet.create({
  viewport: { flex: 1, backgroundColor: '#050608', overflow: 'hidden' },
  face: { ...StyleSheet.absoluteFill, backgroundColor: '#050608', backfaceVisibility: 'hidden' },
  shade: { ...StyleSheet.absoluteFill, backgroundColor: '#000' },
});
