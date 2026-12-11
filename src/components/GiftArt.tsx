import { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useScreenActive } from './RetainedTabs';
import { resolveMediaUrl } from '../services/api';
import type { ChatGift } from '../types';
import type { Gift } from '../services/giftTypes';

const VAULT = new Set(['Eternity', 'Golden Hour', 'Nocturne', 'Crystal City', 'The Universe', 'Iced Out', 'Private Island', 'Wheels Up', 'Flagship', 'Beyond', 'The Imperial']);
const LEGENDARY = new Set(['Fit Check', 'Off Road', 'The Treasure', 'The Deal', 'Forever', 'Heart of Chrome', 'The Moon', 'The Peak', 'Midnight Moto', 'Your World', 'First Class', 'Full Send', 'Time Creates Legends', 'Showstopper', 'Royalty', 'Night Rider', 'Dark Water', 'Offshore', 'The Crown']);
const EFFECTS: Record<string, string[]> = { car: ['Night Rider', 'Off Road', 'Full Send', 'Showstopper'], moto: ['Midnight Moto'], boatx: ['Offshore', 'Flagship', 'Dark Water'], laptop: ['Deep Work', 'Pole Position'], guitar: ['Unplugged'], volt: ['Voltage'], fire: ['Spark', 'Inner Fire'], drone: ['Eyes Up', 'Beam Me Up'], watch: ['On Time', 'Stargazer', 'Full Throttle', 'Keep Going', 'Eternity', 'Heirloom'], phones: ['Lost in Music', 'In Sync', 'Player One', 'Soft Sound', 'B-Side'], camera: ['The Moment', 'Main Character', 'Rewind'], rocketx: ['To The Moon', 'Sent With Love', 'Liftoff'], moon: ['The Moon', 'Little World', 'Crystal City', 'The Universe', 'Private Island', 'The Peak', 'Take Your Time'], chessx: ['Grandmaster', 'Royalty'], trophy: ['Time Creates Legends', 'Proud of You', 'First Class', 'The Deal', 'The Treasure', 'Golden Hour', 'Nocturne', 'Iced Out', 'The Win'], bottle: ['Focus & Drive', 'Aura', 'Top Shelf', 'Sweet Sip'], heartglass: ['I Love You', 'Take My Heart', 'Heart of Chrome', 'Caught Feelings', 'The Pearl', 'My Star', 'Butterflies', 'Forever'], neon: ['Dream Plan Do'], ring: ['Call Me', 'Text Me Back'], lux: ['Beyond'], royal: ['The Imperial'], jetx: ['Wheels Up'], spin360: ['Fit Check'] };
const EFFECT_BY_NAME = Object.fromEntries(Object.entries(EFFECTS).flatMap(([effect, names]) => names.map((name) => [name, effect])));
const MOTIONS: Record<string, string> = { 'My Star': 'spin', Aura: 'spin', Beyond: 'spin', 'The Universe': 'spin', 'Stay Focused': 'coin', 'The Pearl': 'floaty', Butterflies: 'hover', 'Balloon Friend': 'floaty', 'Make a Wish': 'floaty', 'Moon Chair': 'floaty', 'Little World': 'floaty', 'Beam Me Up': 'hover', 'Take Your Time': 'floaty', 'Soft Spot': 'beat' };

function config(gift: ChatGift | Gift) {
  const presetEffect = EFFECT_BY_NAME[gift.name] || 'none';
  const presetMotion = MOTIONS[gift.name] || (presetEffect === 'heartglass' ? 'beat' : ['car', 'moto'].includes(presetEffect) ? 'rev' : presetEffect === 'boatx' ? 'bob2' : presetEffect === 'fire' ? 'flick' : ['neon', 'volt'].includes(presetEffect) ? 'pulse' : presetEffect === 'drone' ? 'hover' : ['rocketx', 'moon', 'lux'].includes(presetEffect) ? 'floaty' : presetEffect === 'royal' ? 'glowp' : 'sway');
  // Match web: database defaults are ignored until an admin explicitly saves an animation.
  const objectEffect = gift.animationConfigured ? gift.objectEffect || 'none' : presetEffect;
  const idleMotion = gift.animationConfigured ? gift.idleMotion || 'hover' : presetMotion;
  const tier = gift.celebrationTier && gift.celebrationTier !== 'AUTO' ? gift.celebrationTier : gift.category?.name === 'The Vault' || VAULT.has(gift.name) ? 'VAULT' : gift.category?.name === 'Legendary' || LEGENDARY.has(gift.name) ? 'LEGENDARY' : gift.stars >= 100 ? 'BIG' : gift.stars >= 25 ? 'MID' : 'SMALL';
  return { ...gift, idleMotion, objectEffect, tier, showHalo: gift.showHalo ?? ['BIG', 'LEGENDARY', 'VAULT'].includes(tier), showShine: gift.showShine ?? tier !== 'SMALL' };
}
const range = (value: Animated.Value, outputRange: number[] | string[]) => value.interpolate({ inputRange: [0, 1], outputRange: outputRange as never });

export function GiftArt({ active = true, celebration = false, loopCelebration = false, gift, size, style }: { active?: boolean; celebration?: boolean; loopCelebration?: boolean; gift: ChatGift | Gift; shine?: boolean; size?: number; style?: StyleProp<ViewStyle> }) {
  const screenActive = useScreenActive();
  const phase = useRef(new Animated.Value(0)).current;
  const shine = useRef(new Animated.Value(0)).current;
  const item = useMemo(() => config(gift), [gift]);
  const rawScale = Number(item.displayScale || 100);
  const displayScale = rawScale > 3 ? rawScale / 100 : rawScale;
  const positionX = Math.max(-40, Math.min(40, Number(item.imagePositionX || 0)));
  const positionY = Math.max(-40, Math.min(40, Number(item.imagePositionY || 0)));
  useEffect(() => {
    if (!active || !screenActive) return;
    phase.setValue(0); shine.setValue(0);
    const duration = celebration ? (item.tier === 'SMALL' ? 700 : item.tier === 'MID' ? 900 : 1400) : ['spin', 'coin'].includes(item.idleMotion) ? 2600 : 1800;
    const entrance = Animated.timing(phase, { toValue: 1, duration, easing: Easing.out(Easing.cubic), useNativeDriver: true, isInteraction: false });
    const motion = celebration ? loopCelebration ? Animated.loop(Animated.sequence([entrance, Animated.delay(850), Animated.timing(phase, { toValue: 0, duration: 1, useNativeDriver: true, isInteraction: false })])) : entrance : Animated.loop(Animated.sequence([Animated.timing(phase, { toValue: 1, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: true, isInteraction: false }), Animated.timing(phase, { toValue: 0, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: true, isInteraction: false })]));
    const sweep = Animated.loop(Animated.sequence([Animated.delay(Math.max(200, Number(item.motionDelay || 0))), Animated.timing(shine, { toValue: 1, duration: 900, useNativeDriver: true, isInteraction: false }), Animated.timing(shine, { toValue: 0, duration: 2700, useNativeDriver: true, isInteraction: false })]));
    motion.start(); if (item.showShine) sweep.start();
    return () => { motion.stop(); sweep.stop(); };
  }, [active, screenActive, celebration, loopCelebration, item.id, item.idleMotion, item.motionDelay, item.showShine, item.tier, phase, shine]);
  const idle: Record<string, object[]> = {
    beat: [{ scale: range(phase, [.94, 1.08]) }], sway: [{ rotate: range(phase, ['-5deg', '5deg']) }], hover: [{ translateY: range(phase, [3, -5]) }], floaty: [{ translateY: range(phase, [5, -7]) }, { rotate: range(phase, ['-2deg', '2deg']) }], glowp: [{ scale: range(phase, [.98, 1.04]) }], rev: [{ translateX: range(phase, [-2, 2]) }, { rotate: range(phase, ['-1deg', '1deg']) }], spin: [{ rotate: range(phase, ['0deg', '360deg']) }], coin: [{ scaleX: range(phase, [1, .14]) }], flick: [{ rotate: range(phase, ['-2deg', '3deg']) }, { scale: range(phase, [.96, 1.05]) }], bob2: [{ translateY: range(phase, [2, -4]) }, { rotate: range(phase, ['-3deg', '3deg']) }], pulse: [{ scale: range(phase, [.95, 1.07]) }],
  };
  const send: Record<string, object[]> = {
    car: [{ translateX: range(phase, [-190, 0]) }, { scale: range(phase, [.72, 1]) }], moto: [{ translateX: range(phase, [-170, 0]) }, { rotate: range(phase, ['-8deg', '0deg']) }], boatx: [{ translateY: range(phase, [55, 0]) }, { rotate: range(phase, ['-7deg', '0deg']) }], rocketx: [{ translateY: range(phase, [190, 0]) }, { scale: range(phase, [.5, 1]) }], jetx: [{ translateX: range(phase, [-210, 0]) }, { translateY: range(phase, [80, 0]) }], watch: [{ rotate: range(phase, ['-180deg', '0deg']) }, { scale: range(phase, [.5, 1]) }], spin360: [{ rotate: range(phase, ['0deg', '360deg']) }, { scale: range(phase, [.45, 1]) }], neon: [{ scale: range(phase, [.72, 1]) }], heartglass: [{ scale: range(phase, [.25, 1]) }], moon: [{ translateY: range(phase, [80, 0]) }, { rotate: range(phase, ['-12deg', '0deg']) }], fire: [{ translateY: range(phase, [50, 0]) }, { scale: range(phase, [.55, 1]) }], drone: [{ translateY: range(phase, [-90, 0]) }, { scale: range(phase, [.55, 1]) }],
  };
  const tier = item.tier === 'SMALL' ? [{ scale: range(phase, [.72, 1]) }, { translateY: range(phase, [24, 0]) }] : item.tier === 'MID' ? [{ scale: range(phase, [.3, 1.04]) }, { rotate: range(phase, ['-8deg', '0deg']) }] : [{ scale: range(phase, [.18, 1]) }, { translateY: range(phase, [90, 0]) }];
  const transform = celebration ? (send[item.objectEffect] || tier) : (idle[item.idleMotion] || idle.hover);
  return <View style={[s.root, size ? { width: size, height: size } : null, style]}>
    {item.showHalo ? <Animated.View style={[s.halo, { opacity: range(phase, [celebration ? .05 : .12, celebration ? .58 : .3]), transform: [{ scale: range(phase, [.7, 1.2]) }] }]} /> : null}
    {celebration && item.tier !== 'SMALL' ? <><Animated.View style={[s.ring, { opacity: range(phase, [.7, 0]), transform: [{ scale: range(phase, [.25, 1.5]) }] }]} /><Animated.View style={[s.ring, { opacity: range(phase, [.55, 0]), transform: [{ scale: range(phase, [.12, 1.15]) }] }]} /></> : null}
    <Animated.View style={[s.fill, { transform: transform as never }]}><Image resizeMode="contain" source={{ uri: resolveMediaUrl(item.imageUrl || '') }} style={[s.image, { transform: [{ translateX: positionX }, { translateY: positionY }, { scale: displayScale }] }]} />{item.showShine ? <Animated.View pointerEvents="none" style={[s.shine, { opacity: shine, transform: [{ translateX: range(shine, [-120, 120]) }, { rotate: '16deg' }] }]} /> : null}</Animated.View>
  </View>;
}
const s = StyleSheet.create({ root: { position: 'relative', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }, fill: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }, image: { width: '100%', height: '100%' }, halo: { position: 'absolute', width: '78%', height: '78%', borderRadius: 999, backgroundColor: 'rgba(112,157,255,.32)', shadowColor: '#9CCBFF', shadowOpacity: .9, shadowRadius: 25 }, ring: { position: 'absolute', width: '68%', aspectRatio: 1, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(190,225,255,.72)' }, shine: { position: 'absolute', top: '-30%', width: '24%', height: '160%', backgroundColor: 'rgba(255,255,255,.48)' } });
