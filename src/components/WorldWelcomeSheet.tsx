import { useEffect } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar } from './Avatar';
import { resolveMediaUrl } from '../services/api';
import type { WorldMembership, WorldPublication } from '../services/worldTypes';

export type WorldEntryTarget = 'world' | 'circles' | 'seens' | 'stories';
export function WorldPlanet({ size = 62 }: { size?: number }) {
  return <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    <LinearGradient colors={['#D6EAFF', '#8EC5FA', '#376BA2']} start={{ x: .2, y: 0 }} end={{ x: .85, y: 1 }} style={{ width: size * .62, height: size * .62, borderRadius: size, shadowColor: '#9CCBFF', shadowRadius: 18, shadowOpacity: .45 }} />
    <View style={{ position: 'absolute', width: size, height: size * .19, borderRadius: size, borderWidth: .8, borderColor: '#97C6F0', transform: [{ rotate: '-17deg' }] }} />
  </View>;
}
function WelcomeVoice({ world, first }: { world: WorldPublication; first: string }) {
  const voice = world.worldWelcomeVoiceMedia;
  const player = useAudioPlayer(resolveMediaUrl(voice?.secureUrl || voice?.url || ''));
  const status = useAudioPlayerStatus(player);
  useEffect(() => () => { player.pause(); }, [player]);
  const seconds = Math.ceil(status.duration || voice?.duration || voice?.durationSeconds || 0);
  return <Pressable accessibilityRole="button" accessibilityLabel={status.playing ? 'Pause welcome message' : 'Play welcome message'} onPress={() => { if (status.playing) player.pause(); else { if (status.didJustFinish) void player.seekTo(0); player.play(); } }} style={s.hello}>
    <Avatar size={38} user={world.creator} /><View style={s.flex}><Text style={s.bold}>A hello from {first}</Text><View style={s.wave}>{[7, 12, 9, 15, 7, 11, 16, 8, 13, 6, 10, 14].map((height, index) => <View key={index} style={{ width: 3, height, borderRadius: 2, backgroundColor: status.playing ? '#BFE3FF' : '#779DBF' }} />)}</View></View>
    <Feather name={status.playing ? 'pause' : 'play'} size={13} color="#BFE3FF" /><Text style={s.duration}>{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</Text>
  </Pressable>;
}
export function WorldWelcomeSheet({ world, membership, busy, error, onOpen, onClose }: { world: WorldPublication; membership: WorldMembership | null; busy: boolean; error: string; onOpen: (target: WorldEntryTarget) => void; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const first = (world.creator?.displayName || world.creator?.name || world.creator?.username || 'Creator').split(/\s+/)[0];
  const number = membership?.memberNumber || world.viewer?.memberNumber;
  const circle = world.privateCircles?.[0];
  const seens = world.includedExperiences || [];
  const chapters = seens.reduce((total, seen) => total + (seen.chapterCount || seen.chapters?.length || 0), 0);
  const expiry = membership?.currentPeriodEnd || world.viewer?.currentPeriodEnd;
  const renewal = expiry ? new Date(expiry).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : null;
  const rows: { target: WorldEntryTarget; icon: 'message-circle' | 'square' | 'circle'; title: string; copy: string }[] = [
    ...(circle ? [{ target: 'circles' as const, icon: 'message-circle' as const, title: 'Private circles by interest', copy: `You’re in “${circle.name}” — ${circle.memberCount || 0} people` }] : []),
    { target: 'seens', icon: 'square', title: `“${world.title}”`, copy: chapters ? `All ${chapters} chapters unlocked — and every new one lands first` : `${seens.length} paid Seens unlocked — and every new one lands first` },
    { target: 'stories', icon: 'circle', title: 'Private stories & highlights', copy: 'Members only — fans never see these' },
  ];
  return <View style={s.overlay}><Pressable accessibilityLabel="Close welcome" disabled={busy} style={StyleSheet.absoluteFill} onPress={onClose} /><View accessibilityViewIsModal style={[s.sheet, { paddingBottom: Math.max(insets.bottom, 18), maxHeight: '88%' }]}><ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.content}>
    <View style={s.handle} /><View style={s.planet}><WorldPlanet /></View><Text style={s.title}>You’re inside</Text>
    {number ? <Text style={s.badge}>Member #{number}{number <= (world.worldFoundingCapacity || 250) ? ' · FOUNDING CIRCLE' : ''}</Text> : null}
    <Text style={s.welcome}>Welcome to {first}’s World</Text>
    {world.worldWelcomeVoiceMedia ? <WelcomeVoice world={world} first={first} /> : null}
    {!world.worldWelcomeVoiceMedia && world.ownerWelcomeNote ? <View style={s.note}><Avatar size={32} user={world.creator} /><View style={s.flex}><Text style={s.bold}>A hello from {first}</Text><Text style={s.noteCopy}>{world.ownerWelcomeNote}</Text></View></View> : null}
    {rows.map(row => <Pressable key={row.target} accessibilityRole="button" accessibilityLabel={`Open ${row.title}`} disabled={busy} onPress={() => onOpen(row.target)} style={s.row}><Feather name={row.icon} color="#BFE3FF" size={18} /><View style={s.flex}><Text style={s.bold}>{row.title}</Text><Text style={s.copy}>{row.copy}</Text></View><Text style={s.open}>OPEN ›</Text></Pressable>)}
    {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
    <Pressable accessibilityRole="button" disabled={busy} onPress={() => onOpen('world')} style={s.button}><LinearGradient colors={['#E1F0FF', '#A6CDFF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.gradient}>{busy ? <ActivityIndicator color="#07101A" /> : <Text style={s.buttonText}>Step inside</Text>}</LinearGradient></Pressable>
    <Text style={s.renewal}>{renewal ? `${membership?.cancelAtPeriodEnd ? 'Access until' : 'Renews'} ${renewal} · ` : ''}manage anytime in the World</Text>
  </ScrollView></View></View>;
}
const s = StyleSheet.create({ overlay: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,.6)', justifyContent: 'flex-end', zIndex: 10 }, sheet: { backgroundColor: '#0B0F13', borderTopLeftRadius: 22, borderTopRightRadius: 22 }, content: { paddingHorizontal: 20 }, handle: { width: 32, height: 4, borderRadius: 2, backgroundColor: '#51555B', alignSelf: 'center', marginTop: 12 }, planet: { alignItems: 'center', marginTop: 16, marginBottom: 9 }, title: { color: '#fff', fontSize: 24, fontWeight: '900', textAlign: 'center', letterSpacing: -.6 }, badge: { color: '#D9BE63', backgroundColor: '#242116', borderColor: '#5A4B1C', borderWidth: 1, borderRadius: 22, paddingHorizontal: 14, paddingVertical: 7, fontSize: 11, fontWeight: '800', alignSelf: 'center', marginTop: 10 }, welcome: { color: '#9B9DA1', fontSize: 13, textAlign: 'center', marginTop: 10, marginBottom: 16 }, flex: { flex: 1 }, bold: { color: '#F5F7FA', fontSize: 12, fontWeight: '800', lineHeight: 17 }, hello: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: '#2D4053', backgroundColor: '#172029', borderRadius: 18, padding: 11, marginBottom: 14 }, wave: { flexDirection: 'row', gap: 2, height: 17, alignItems: 'center', marginTop: 5 }, duration: { color: '#BFE3FF', fontSize: 11, fontWeight: '800' }, note: { flexDirection: 'row', gap: 10, borderRadius: 16, borderWidth: 1, borderColor: '#2D4053', padding: 12, marginBottom: 14 }, noteCopy: { color: '#A6B9CA', fontSize: 12, lineHeight: 18, marginTop: 5 }, row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 15, borderBottomWidth: 1, borderBottomColor: '#FFFFFF0D' }, copy: { color: '#7C8289', fontSize: 10.5, lineHeight: 16, marginTop: 2 }, open: { color: '#BFE3FF', fontSize: 9, fontWeight: '900' }, button: { borderRadius: 13, overflow: 'hidden', marginTop: 16 }, gradient: { paddingVertical: 15, alignItems: 'center' }, buttonText: { color: '#07101A', fontSize: 14, fontWeight: '900' }, renewal: { color: '#777B80', fontSize: 9, textAlign: 'center', marginTop: 12, marginBottom: 4 }, error: { color: '#F3A4A4', fontSize: 12, marginTop: 12 } });
