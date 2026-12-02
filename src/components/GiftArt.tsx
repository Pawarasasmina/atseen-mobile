import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Easing, Image, StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { Gift } from '../services/giftTypes';
import { prototypeGiftPreset } from '../utils/giftPresentation';
import { resolveMediaUrl } from '../services/api';

const durations: Record<string, number> = { beat: 1900, sway: 2300, hover: 2200, floaty: 2700, glowp: 2100, rev: 2800, spin: 5400, coin: 2700, flick: 1900, bob2: 1800, pulse: 2000 };
export function GiftArt({ gift, size = 68, active = true, shine = false }: { gift: Gift; size?: number; active?: boolean; shine?: boolean }) {
  const phase = useRef(new Animated.Value(0)).current;
  const [foreground, setForeground] = useState(AppState.currentState === 'active'), [reduced, setReduced] = useState(false), [failed, setFailed] = useState(false);
  const shown = gift.animationConfigured ? gift : { ...gift, ...prototypeGiftPreset(gift) };
  const motion = shown.idleMotion || 'hover';
  const source = resolveMediaUrl(gift.imageUrl || gift.image || '');
  useEffect(() => setFailed(false), [source]);
  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (mounted) setReduced(value); });
    const reduce = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    const app = AppState.addEventListener('change', value => setForeground(value === 'active'));
    return () => { mounted = false; reduce.remove(); app.remove(); };
  }, []);
  useEffect(() => {
    if (!active || reduced || !foreground) { phase.setValue(0); return; }
    // Same motion durations and transforms as the web GiftArt, on the native driver.
    const animation = Animated.loop(Animated.timing(phase, { toValue: 1, duration: durations[motion] || 2200, easing: motion === 'spin' ? Easing.linear : Easing.inOut(Easing.sin), useNativeDriver: true, isInteraction: false }));
    phase.setValue(0); animation.start(); return () => animation.stop();
  }, [active, reduced, foreground, motion, phase, gift.id]);
  const wave = (values: number[]) => phase.interpolate({ inputRange: [0, .5, 1], outputRange: values });
  const turn = (values: string[]) => phase.interpolate({ inputRange: [0, .5, 1], outputRange: values });
  const transforms: ({ scale: number | Animated.AnimatedInterpolation<number> } | { translateX: number | Animated.AnimatedInterpolation<number> } | { translateY: number | Animated.AnimatedInterpolation<number> } | { rotate: string | Animated.AnimatedInterpolation<string> } | { rotateY: string | Animated.AnimatedInterpolation<string> } | { perspective: number })[] = [];
  switch (motion) {
    case 'beat': transforms.push({ scale: phase.interpolate({ inputRange: [0, .42, .48, .55, .62, 1], outputRange: [1, 1, 1.08, .99, 1.045, 1] }) }); break;
    case 'sway': transforms.push({ rotate: turn(['-3deg', '3deg', '-3deg']) }); break;
    case 'floaty': transforms.push({ translateX: wave([-2, 3, -2]) }, { translateY: wave([2, -7, 2]) }, { rotate: turn(['-1deg', '2deg', '-1deg']) }); break;
    case 'glowp': transforms.push({ scale: wave([1, 1.035, 1]) }); break;
    case 'rev': transforms.push({ rotate: turn(['-4deg', '4deg', '-4deg']) }, { translateY: wave([1, -4, 1]) }); break;
    case 'spin': transforms.push({ rotate: phase.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }); break;
    case 'coin': transforms.push({ perspective: 400 }, { rotateY: turn(['-18deg', '18deg', '-18deg']) }, { scale: wave([1, 1.04, 1]) }); break;
    case 'flick': transforms.push({ scale: wave([1, 1.025, 1]) }); break;
    case 'bob2': transforms.push({ translateY: wave([0, -6, 0]) }, { rotate: turn(['-2deg', '2deg', '-2deg']) }); break;
    case 'pulse': transforms.push({ scale: wave([1, 1.065, 1]) }); break;
    default: transforms.push({ translateY: wave([0, -5, 0]) });
  }
  return <View accessibilityLabel={gift.name} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    {shown.showHalo || motion === 'glowp' || motion === 'flick' ? <Animated.View pointerEvents="none" style={[s.halo, { width: size * .8, height: size * .8, borderRadius: size / 2, opacity: wave([.15, .55, .15]), transform: [{ scale: wave([.85, 1.2, .85]) }] }]} /> : null}
    <Animated.View style={{ width: size, height: size, transform: transforms }}><View style={{ width: size, height: size, transform: [{ translateX: (gift.imagePositionX || 0) * size / 100 }, { translateY: (gift.imagePositionY || 0) * size / 100 }, { scale: (gift.displayScale || 100) / 100 }] }}>{source && !failed ? <Image source={{ uri: source }} resizeMode="contain" style={{ width: size, height: size }} onError={() => setFailed(true)} /> : <View style={s.fallback}><Feather name="gift" size={size * .5} color="#9CCBFF" /></View>}</View></Animated.View>
    {shine && shown.showShine ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, s.shineClip]}><Animated.View style={[s.shine, { height: size * 1.5, opacity: phase.interpolate({ inputRange: [0, .7, .8, .95, 1], outputRange: [0, 0, .5, 0, 0] }), transform: [{ translateX: phase.interpolate({ inputRange: [0, .7, 1], outputRange: [-size, -size, size * 1.5] }) }, { rotate: '20deg' }] }]} /></View> : null}
  </View>;
}
const s = StyleSheet.create({ halo: { position: 'absolute', backgroundColor: 'rgba(156,203,255,.2)', shadowColor: '#9CCBFF', shadowRadius: 14, shadowOpacity: .7 }, fallback: { flex: 1, alignItems: 'center', justifyContent: 'center' }, shineClip: { overflow: 'hidden', borderRadius: 12 }, shine: { position: 'absolute', top: -10, width: 12, backgroundColor: 'rgba(255,255,255,.55)' } });
