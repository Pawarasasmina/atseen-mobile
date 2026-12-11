import { SeenEye } from './SeenEye';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Image, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { VideoView, useVideoPlayer } from 'expo-video';
import { api, resolveMediaUrl } from '../services/api';
import { worldStories } from '../utils/worldViewer';
import { relativeTime } from '../utils/format';
import { Avatar } from './Avatar';
import { WorldOrbitIcon } from './WorldOrbitIcon';
import type { WorldPublication } from '../services/worldTypes';

function StoryVideo({ uri, paused, muted, onProgress, onReady, onEnd, onError }: { uri: string; paused: boolean; muted: boolean; onProgress: (value: number) => void; onReady: () => void; onEnd: () => void; onError: () => void }) {
  const player = useVideoPlayer(uri, value => { value.muted = true; value.timeUpdateEventInterval = .1; });
  const callbacks = useRef({ onProgress, onReady, onEnd, onError }); callbacks.current = { onProgress, onReady, onEnd, onError };
  useEffect(() => { if (paused) player.pause(); else player.play(); }, [paused, player]);
  useEffect(() => { player.muted = muted; }, [muted, player]);
  useEffect(() => {
    if (player.status === 'readyToPlay') callbacks.current.onReady();
    const status = player.addListener('statusChange', ({ status }) => { if (status === 'readyToPlay') callbacks.current.onReady(); if (status === 'error') callbacks.current.onError(); });
    const progress = player.addListener('timeUpdate', ({ currentTime }) => { if (player.duration > 0) callbacks.current.onProgress(Math.min(1, currentTime / player.duration)); });
    const end = player.addListener('playToEnd', () => callbacks.current.onEnd());
    return () => { status.remove(); progress.remove(); end.remove(); };
  }, [player]);
  return <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} />;
}

export function WorldStoryViewer({ world, initialIndex, onClose }: { world: WorldPublication; initialIndex: number; onClose: () => void }) {
  const insets = useSafeAreaInsets(), stories = worldStories(world);
  const [index, setIndex] = useState(Math.max(0, Math.min(initialIndex, stories.length - 1))), [progress, setProgress] = useState(0), [ready, setReady] = useState(false), [mediaError, setMediaError] = useState(false), [retry, setRetry] = useState(0);
  const [held, setHeld] = useState(false), [focused, setFocused] = useState(false), [foreground, setForeground] = useState(AppState.currentState === 'active'), [muted, setMuted] = useState(true);
  const [reply, setReply] = useState(''), [sending, setSending] = useState(false), [notice, setNotice] = useState(''), [error, setError] = useState(''), [acknowledged, setAcknowledged] = useState<Record<string, boolean>>({});
  const elapsed = useRef(0), longPress = useRef(false), lock = useRef(false), alive = useRef(true), toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null), replyCommand = useRef<{ fingerprint: string; key: string } | null>(null);
  const item = stories[index], currentId = item?.id || String(index), current = useRef(currentId); current.current = currentId;
  const first = (world.creator?.displayName || world.creator?.name || world.creator?.username || 'Creator').split(/\s+/)[0];
  const owner = Boolean(world.viewer?.isOwner || ['OWNER', 'ADMIN'].includes(world.access || ''));
  const video = item?.media.resourceType === 'video' || item?.media.mediaType === 'VIDEO';
  const paused = held || focused || sending || !foreground || !ready || mediaError;
  const move = (direction: number) => { if (lock.current) return; Keyboard.dismiss(); setFocused(false); if (index + direction >= stories.length) onClose(); else setIndex(value => Math.max(0, value + direction)); };
  const nextRef = useRef(() => move(1)); nextRef.current = () => move(1);
  useEffect(() => { alive.current = true; const state = AppState.addEventListener('change', value => setForeground(value === 'active')); const keyboard = Keyboard.addListener('keyboardDidHide', () => setFocused(false)); return () => { alive.current = false; state.remove(); keyboard.remove(); if (toastTimer.current) clearTimeout(toastTimer.current); }; }, []);
  useEffect(() => { elapsed.current = 0; setProgress(0); setReady(false); setMediaError(false); setReply(''); setError(''); setNotice(''); setHeld(false); }, [index, retry]);
  useEffect(() => {
    if (paused || video || !item) return;
    let last = Date.now();
    const duration = 6000;
    const timer = setInterval(() => { const now = Date.now(); elapsed.current += now - last; last = now; setProgress(Math.min(1, elapsed.current / duration)); if (elapsed.current >= duration) { clearInterval(timer); nextRef.current(); } }, 50);
    return () => clearInterval(timer);
  }, [paused, video, currentId, retry]);
  const toast = (value: string) => { setNotice(value); if (toastTimer.current) clearTimeout(toastTimer.current); toastTimer.current = setTimeout(() => { if (alive.current) setNotice(''); }, 2400); };
  const send = async (eye = false) => {
    const text = reply.trim();
    if (lock.current || !item?.id || owner || (!eye && (!text || !item.allowReplies))) return;
    lock.current = true; setSending(true); setError('');
    const storyId = currentId;
    try {
      if (eye) { await api.seeWorldStory(String(world.id || world._id), item.id); if (alive.current) { setAcknowledged(values => ({ ...values, [storyId]: true })); toast('I see you sent'); } }
      else {
        const fingerprint = `${storyId}:${text}`;
        if (replyCommand.current?.fingerprint !== fingerprint) replyCommand.current = { fingerprint, key: `world-story-${Date.now()}-${Math.random().toString(36).slice(2)}` };
        await api.replyWorldStory(String(world.id || world._id), item.id, text, replyCommand.current.key); replyCommand.current = null;
        if (alive.current && current.current === storyId) { setReply(''); setFocused(false); Keyboard.dismiss(); toast('Reply sent privately'); }
      }
    } catch (reason) { if (alive.current) setError(reason instanceof Error ? reason.message : 'Could not send. Please try again.'); }
    finally { lock.current = false; if (alive.current) setSending(false); }
  };
  if (!item) return null;
  return <Modal visible animationType="fade" presentationStyle="fullScreen" statusBarTranslucent onRequestClose={onClose}><KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    {video ? <StoryVideo key={currentId + retry} uri={resolveMediaUrl(item.media.secureUrl || item.media.url || '')} paused={paused} muted={muted} onReady={() => setReady(true)} onProgress={setProgress} onEnd={() => nextRef.current()} onError={() => setMediaError(true)} /> : <Image key={currentId + retry} resizeMode="cover" source={{ uri: resolveMediaUrl(item.media.secureUrl || item.media.url || '') }} style={StyleSheet.absoluteFill} onLoad={() => setReady(true)} onError={() => setMediaError(true)} />}
    <LinearGradient pointerEvents="none" colors={['#0006', '#0000', '#0000', '#0006']} locations={[0, .2, .65, 1]} style={StyleSheet.absoluteFill} />
    <View style={s.navigation}>{[-1, 1].map(direction => <Pressable key={direction} accessibilityRole="button" accessibilityLabel={direction < 0 ? 'Previous World story' : 'Next World story'} style={{ flex: direction < 0 ? .38 : .62 }} delayLongPress={220} onPressIn={() => { longPress.current = false; setHeld(true); }} onLongPress={() => { longPress.current = true; }} onPressOut={() => setHeld(false)} onPress={() => { if (!longPress.current) move(direction); }} />)}</View>
    <View style={[s.top, { paddingTop: insets.top + 8 }]}><View style={s.bars}>{stories.map((story, position) => <View key={story.id || position} style={s.track}><View style={[s.fill, { width: `${position < index ? 100 : position === index ? Math.round(progress * 100) : 0}%` }]} /></View>)}</View><View style={s.header}><Avatar user={world.creator} size={34} /><View style={s.identity}><Text numberOfLines={1} style={s.username}>@{world.creator?.username || first}</Text><Text numberOfLines={1} style={s.meta}>{item.createdAt ? `${relativeTime(item.createdAt)} · ` : ''}{world.title}</Text></View><View style={s.badge}><WorldOrbitIcon size={11} /><Text style={s.badgeText}>MEMBERS ONLY</Text></View>{video ? <Pressable accessibilityLabel={muted ? 'Unmute World story' : 'Mute World story'} onPress={() => setMuted(value => !value)} hitSlop={8}><Feather name={muted ? 'volume-x' : 'volume-2'} size={16} color="#fff" /></Pressable> : null}<Pressable accessibilityRole="button" accessibilityLabel="Close story" onPress={onClose} hitSlop={10}><Feather name="x" size={22} color="#fff" /></Pressable></View></View>
    {!ready && !mediaError ? <ActivityIndicator color="#fff" style={s.loading} /> : null}
    {mediaError ? <View style={s.failure}><Text style={s.failureText}>Could not load this story.</Text><Pressable accessibilityRole="button" onPress={() => setRetry(value => value + 1)}><Text style={s.link}>Try again</Text></Pressable></View> : null}
    {item.caption && !focused ? <View pointerEvents="none" style={s.captionWrap}><Text style={s.caption}>{item.caption}</Text></View> : null}
    <View style={[s.bottom, { paddingBottom: Math.max(insets.bottom, 12) + 6 }]}>{notice ? <Text accessibilityLiveRegion="polite" style={s.notice}>{notice}</Text> : null}{error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}{!owner ? <View style={s.replyRow}>{item.allowReplies ? <TextInput accessibilityLabel="Reply to World story" placeholder={`Reply to ${first}…`} placeholderTextColor="#B6B6B6" style={s.input} value={reply} maxLength={1000} editable={!sending} onChangeText={setReply} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} returnKeyType="send" onSubmitEditing={() => void send()} /> : <View style={{ flex: 1 }} />}<Pressable accessibilityRole="button" accessibilityLabel="Send I see you" disabled={sending || !item.id} onPress={() => void send(true)} hitSlop={9}><SeenEye color={acknowledged[currentId] ? '#9CCBFF' : '#fff'} size={19} /></Pressable>{item.allowReplies ? <Pressable accessibilityRole="button" accessibilityLabel="Send World story reply" disabled={sending || !reply.trim() || !item.id} onPress={() => void send()} style={[s.send, !reply.trim() && { opacity: .7 }]}>{sending ? <ActivityIndicator color="#0A1724" size="small" /> : <Feather name="send" size={19} color="#0A1724" />}</Pressable> : null}</View> : null}</View>
  </KeyboardAvoidingView></Modal>;
}
const s = StyleSheet.create({ screen: { flex: 1, backgroundColor: '#080B0E' }, navigation: { ...StyleSheet.absoluteFill, flexDirection: 'row' }, top: { paddingHorizontal: 14, zIndex: 2 }, bars: { flexDirection: 'row', gap: 4, marginBottom: 12 }, track: { flex: 1, height: 3, backgroundColor: '#FFFFFF55', borderRadius: 3, overflow: 'hidden' }, fill: { height: 3, backgroundColor: '#fff' }, header: { flexDirection: 'row', alignItems: 'center', gap: 10 }, identity: { flex: 1, minWidth: 0 }, username: { color: '#fff', fontSize: 12, fontWeight: '800' }, meta: { color: '#ECEEF1', fontSize: 10, marginTop: 3 }, badge: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 15, borderWidth: 1, borderColor: '#B8D9FF80', backgroundColor: '#41586A77', paddingHorizontal: 8, paddingVertical: 5 }, badgeText: { color: '#CEE7FF', fontSize: 8, fontWeight: '900', letterSpacing: .8 }, loading: { position: 'absolute', top: '48%', alignSelf: 'center' }, failure: { position: 'absolute', top: '42%', left: 25, right: 25, alignItems: 'center', gap: 12, padding: 20, borderRadius: 18, backgroundColor: '#101820DD' }, failureText: { color: '#fff', fontSize: 13 }, link: { color: '#9CCBFF', fontWeight: '700' }, captionWrap: { position: 'absolute', top: '64%', left: 45, right: 45 }, caption: { color: '#fff', fontSize: 23, lineHeight: 30, fontWeight: '800', textAlign: 'center', textShadowColor: '#0009', textShadowRadius: 12, textShadowOffset: { width: 0, height: 2 } }, bottom: { marginTop: 'auto', paddingHorizontal: 14, paddingTop: 10, zIndex: 3 }, replyRow: { flexDirection: 'row', alignItems: 'center', gap: 13 }, input: { flex: 1, minHeight: 43, borderRadius: 24, borderWidth: 1, borderColor: '#FFFFFF55', backgroundColor: '#25292DBB', color: '#fff', paddingHorizontal: 16, fontSize: 12 }, send: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#9CCBFF', alignItems: 'center', justifyContent: 'center' }, notice: { color: '#D5EBFF', fontSize: 12, textAlign: 'center', padding: 10, borderRadius: 20, backgroundColor: '#17222DDD', marginBottom: 8 }, error: { color: '#FFC4CE', fontSize: 12, textAlign: 'center', backgroundColor: '#27171DDD', borderRadius: 15, padding: 10, marginBottom: 8 } });
