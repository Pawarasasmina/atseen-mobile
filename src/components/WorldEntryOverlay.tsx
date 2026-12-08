import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WorldPlanet } from './WorldWelcomeSheet';
import { resolveMediaUrl } from '../services/api';
import type { WorldPublication } from '../services/worldTypes';

export function WorldEntryOverlay({ world, onEnter, onBack, backLabel = 'Back to welcome' }: { backLabel?: string; world: WorldPublication; onEnter: () => Promise<void>; onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const phase = useRef(new Animated.Value(0)).current;
  const [ready, setReady] = useState(false);
  const entering = useRef(false), alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    let animation: Animated.CompositeAnimation | undefined;
    AccessibilityInfo.isReduceMotionEnabled().catch(() => true).then(reduced => {
      if (!alive.current) return;
      animation = Animated.timing(phase, { toValue: 1, duration: reduced ? 0 : 1600, easing: Easing.out(Easing.cubic), useNativeDriver: true, isInteraction: false });
      animation.start(({ finished }) => { if (finished && alive.current) setReady(true); });
    });
    return () => { alive.current = false; animation?.stop(); };
  }, [phase]);
  const first = (world.creator?.displayName || world.creator?.name || world.creator?.username || 'Creator').split(/\s+/)[0];
  const cover = world.coverMedia;
  const uri = resolveMediaUrl(cover?.resourceType === 'video' || cover?.mediaType === 'VIDEO' ? cover.thumbnailUrl || cover.posterUrl || '' : cover?.secureUrl || cover?.url || '');
  return <View accessibilityViewIsModal style={s.screen}>
    {uri ? <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ scale: phase.interpolate({ inputRange: [0, 1], outputRange: [1.08, 1] }) }] }]}><Image source={{ uri }} resizeMode="cover" style={StyleSheet.absoluteFill} /></Animated.View> : null}
    <LinearGradient colors={['rgba(6,8,11,.18)', 'rgba(6,8,11,.3)', '#06080B']} style={StyleSheet.absoluteFill} />
    <Pressable accessibilityLabel={backLabel} disabled={entering.current} onPress={onBack} style={[s.back, { top: insets.top + 14 }]}><Feather name="chevron-left" size={22} color="#fff" /></Pressable>
    <Animated.View style={[s.center, { opacity: phase, transform: [{ translateY: phase.interpolate({ inputRange: [0, 1], outputRange: [22, 0] }) }] }]}>
      <WorldPlanet size={52} /><Text style={s.title}>{world.title}</Text><Text style={s.by}>a world by {first}</Text>
      <Pressable accessibilityRole="button" disabled={!ready} onPress={() => { if (!entering.current) { entering.current = true; void onEnter(); } }} style={s.button}><Text style={s.buttonText}>Step inside</Text></Pressable>
    </Animated.View>
  </View>;
}
const s = StyleSheet.create({ screen: { ...StyleSheet.absoluteFill, zIndex: 30, backgroundColor: '#0B131C' }, back: { position: 'absolute', left: 18, width: 38, height: 38, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF16', borderRadius: 19 }, center: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 28, paddingBottom: 20 }, title: { color: '#fff', textAlign: 'center', fontWeight: '900', fontSize: 25, lineHeight: 31, letterSpacing: -.7, marginTop: 22 }, by: { color: '#ACB1B8', fontSize: 12, marginTop: 8 }, button: { paddingHorizontal: 36, paddingVertical: 15, borderRadius: 40, backgroundColor: '#9CCBFF12', borderWidth: 1, borderColor: '#9CCBFF55', marginTop: 35 }, buttonText: { color: '#9CCBFF', fontSize: 13, fontWeight: '800' } });
