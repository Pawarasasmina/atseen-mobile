import { HintAnchor } from '../FirstTimeHints';
import { useScreenActive } from '../RetainedTabs';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Easing, Pressable, StyleSheet, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { MinimalWorldIcon } from '../MinimalWorldIcon';
import Svg, { Circle } from 'react-native-svg';
import type { UnifiedProfile } from '../../types';
import { colors } from '../../theme';
import { PROFILE_AVATAR_MOTION, PROFILE_AVATAR_SIZE, PROFILE_ORBIT_SIZE } from '../../utils/profileAvatar';
import { storyRecipientBadge } from '../../utils/storyShare';
import { Avatar } from '../Avatar';

export function ProfileAvatar({ profile, hasStories, worldId, worldTitle, onOpenWorld, onOpenStories, onAddStory, owner = true, onOpenPhoto, orbitTrigger = 0 }: {
  orbitTrigger?: number; profile: UnifiedProfile['profile']; hasStories: boolean; worldId?: string; worldTitle?: string;
  onOpenWorld: () => void; onOpenStories: () => void; onAddStory: () => void; owner?: boolean; onOpenPhoto?: () => void;
}) {
  const screenActive = useScreenActive();
  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null);
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const orbit = useRef(new Animated.Value(0)).current, pulse = useRef(new Animated.Value(0)).current, press = useRef(new Animated.Value(1)).current;
  const played = useRef(new Set<string>());
  const atSeen = storyRecipientBadge(profile, false)?.kind === 'eye';
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then(value => { if (alive) setReduceMotion(value); }).catch(() => { if (alive) setReduceMotion(true); });
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    const app = AppState.addEventListener('change', state => setForeground(state === 'active'));
    return () => { alive = false; motion.remove(); app.remove(); };
  }, []);
  useEffect(() => {
    if (!worldId || reduceMotion === null) return;
    if (reduceMotion || (!foreground || !screenActive)) { orbit.setValue(1); return; }
    if (played.current.has(worldId)) return;
    played.current.add(worldId); orbit.setValue(0);
    const animation = Animated.timing(orbit, { toValue: 1, duration: PROFILE_AVATAR_MOTION.orbitDuration, delay: PROFILE_AVATAR_MOTION.orbitDelay, easing: Easing.bezier(...PROFILE_AVATAR_MOTION.orbitBezier), useNativeDriver: true, isInteraction: false });
    animation.start();
    return () => { animation.stop(); orbit.setValue(1); };
  }, [orbit, worldId, reduceMotion, foreground, screenActive]);
  useEffect(() => {
    if (!hasStories || reduceMotion !== false || (!foreground || !screenActive)) { pulse.setValue(0); return; }
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: PROFILE_AVATAR_MOTION.storyPulseDuration / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: true, isInteraction: false }),
      Animated.timing(pulse, { toValue: 0, duration: PROFILE_AVATAR_MOTION.storyPulseDuration / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: true, isInteraction: false }),
    ]));
    animation.start(); return () => animation.stop();
  }, [hasStories, reduceMotion, foreground, screenActive, pulse]);
  useEffect(() => {
    if (!orbitTrigger || !worldId || reduceMotion !== false || (!foreground || !screenActive)) return;
    orbit.stopAnimation(); orbit.setValue(0);
    const animation = Animated.timing(orbit, { toValue: 1, duration: PROFILE_AVATAR_MOTION.orbitDuration, easing: Easing.inOut(Easing.cubic), useNativeDriver: true, isInteraction: false });
    animation.start();
    return () => { animation.stop(); orbit.setValue(1); };
  }, [orbitTrigger, worldId, reduceMotion, foreground, screenActive, orbit]);
  const pressTo = (toValue: number) => Animated.timing(press, { toValue, duration: reduceMotion ? 0 : PROFILE_AVATAR_MOTION.pressDuration, useNativeDriver: true, isInteraction: false }).start();
  return <HintAnchor id="photo" enabled={hasStories} style={s.shell}>
    {worldId ? <View pointerEvents="none" style={s.orbitTrack}><Svg width={PROFILE_ORBIT_SIZE} height={PROFILE_ORBIT_SIZE}><Circle cx={PROFILE_ORBIT_SIZE / 2} cy={PROFILE_ORBIT_SIZE / 2} r={(PROFILE_ORBIT_SIZE - 1) / 2} stroke="rgba(156,203,255,.3)" strokeWidth={1} strokeDasharray="3 3" fill="none" /></Svg></View> : null}
    {hasStories ? <Animated.View pointerEvents="none" style={[s.halo, { opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [.35, .8] }), transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] }) }] }]} /> : null}
    <Animated.View style={{ transform: [{ scale: press }] }}><Pressable accessibilityRole="button" accessibilityLabel={hasStories ? owner ? 'View your stories' : 'View stories' : owner ? 'Add story' : 'View profile photo'} onPress={hasStories ? onOpenStories : owner ? onAddStory : onOpenPhoto} onPressIn={() => pressTo(.95)} onPressOut={() => pressTo(1)}>
      {hasStories || profile.friendInviteRingEarned ? <LinearGradient colors={profile.friendInviteRingEarned ? ['#A88A3D', '#E9CF86', '#D9B864'] : ['#6FA9E8', '#9CCBFF', '#D6EAFF']} start={{ x: 0, y: 1 }} end={{ x: 1, y: 0 }} style={s.gradientRing}><View style={s.ringInset}><Avatar size={70} user={{ ...profile, name: profile.displayName || profile.name }} /></View></LinearGradient> : <View style={s.idleRing}><Avatar size={70} user={{ ...profile, name: profile.displayName || profile.name }} /></View>}
    </Pressable></Animated.View>
    {worldId ? <Animated.View pointerEvents="box-none" style={[s.rotor, { transform: [{ rotate: orbit.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }]}><Pressable accessibilityRole="button" accessibilityLabel={`Open ${worldTitle || 'your World'}`} onPress={onOpenWorld} style={s.planetTarget}><View pointerEvents="none" style={s.planetGlow}><MinimalWorldIcon size={16} /></View></Pressable></Animated.View> : null}
    {atSeen ? <View accessible accessibilityRole="image" accessibilityLabel="At seen" pointerEvents="none" style={s.nowDot} /> : null}
    {owner ? <Pressable accessibilityRole="button" accessibilityLabel="Add story" onPress={onAddStory} hitSlop={7} style={({ pressed }) => [s.addStory, pressed && { transform: [{ scale: 1.06 }] }]}><Feather name="plus" size={12} color="#07101A" /></Pressable> : null}
  </HintAnchor>;
}
const s = StyleSheet.create({
  shell: { width: PROFILE_AVATAR_SIZE, height: PROFILE_AVATAR_SIZE, flexShrink: 0, position: 'relative', zIndex: 4 }, orbitTrack: { position: 'absolute', top: -9, left: -9, width: PROFILE_ORBIT_SIZE, height: PROFILE_ORBIT_SIZE }, rotor: { position: 'absolute', top: -9, left: -9, width: PROFILE_ORBIT_SIZE, height: PROFILE_ORBIT_SIZE, zIndex: 24 }, planetTarget: { position: 'absolute', left: PROFILE_ORBIT_SIZE / 2 - 22, top: -22, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }, planetGlow: { width: 16, height: 16, borderRadius: 8, shadowColor: '#9CCBFF', shadowOpacity: .65, shadowRadius: 7, shadowOffset: { width: 0, height: 0 } }, gradientRing: { width: PROFILE_AVATAR_SIZE, height: PROFILE_AVATAR_SIZE, borderRadius: PROFILE_AVATAR_SIZE / 2, padding: 2.5, alignItems: 'center', justifyContent: 'center' }, ringInset: { width: 76, height: 76, borderRadius: 38, padding: 3, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }, idleRing: { width: PROFILE_AVATAR_SIZE, height: PROFILE_AVATAR_SIZE, borderRadius: PROFILE_AVATAR_SIZE / 2, borderWidth: 2.5, borderColor: 'rgba(255,255,255,.18)', padding: 3, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }, halo: { ...StyleSheet.absoluteFill, borderRadius: PROFILE_AVATAR_SIZE / 2, backgroundColor: '#9CCBFF', shadowColor: '#9CCBFF', shadowOpacity: .7, shadowRadius: 12, shadowOffset: { width: 0, height: 0 } }, nowDot: { position: 'absolute', right: 1, top: 6, width: 9, height: 9, borderRadius: 5, borderWidth: 2, borderColor: colors.bg, backgroundColor: '#62DF9B', shadowColor: '#62DF9B', shadowOpacity: .7, shadowRadius: 4, zIndex: 26 }, addStory: { position: 'absolute', right: -1, bottom: -1, width: 21, height: 21, borderRadius: 11, borderWidth: 2.5, borderColor: colors.bg, backgroundColor: '#9CCBFF', alignItems: 'center', justifyContent: 'center', zIndex: 27 },
});

