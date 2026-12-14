import { useNativeNavigation } from './NativeNavigation';
import { StoryCubePager } from './StoryCubePager';
import { StoryReactionButton } from './StoryReactionButton';
import { WallNoteScreen } from '../screens/WallNoteScreen';
import { sharedNoteId, sharedNoteFrame } from '../utils/sharedNoteStory';
import { ticketStoryRoute, ticketStoryFrame } from '../utils/memberTicket';
import { growStoryRoute } from '../utils/growShare';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Image, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { VideoView, useVideoPlayer } from 'expo-video';
import { Avatar } from './Avatar';
import { StoryEditorOverlays, StorySticker } from './StoryEditorOverlays';
import { StoryActions } from './StoryActions';
import { LinearGradient } from 'expo-linear-gradient';
import { api, resolveMediaUrl } from '../services/api';
import { colors } from '../theme';
import { discoverId, discoverName, discoverUsername } from '../utils/discoverPresentation';
import { relativeTime } from '../utils/format';
import type { DiscoverPerson, DiscoverStory, Session, WallPost } from '../types';

function StoryVideo({ uri, paused, muted, onProgress, onEnd, onError, fit = 'cover', framing, width = 375, height = 667 }: { uri: string; framing?: import('../utils/storyEditor').StoryEditorData['transform']; width?: number; height?: number; fit?: 'cover' | 'contain'; paused: boolean; muted: boolean; onProgress: (value: number) => void; onEnd: () => void; onError: () => void }) {
  const player = useVideoPlayer(uri, video => { video.muted = true; video.timeUpdateEventInterval = .1; });
  const callbacks = useRef({ onProgress, onEnd, onError }); callbacks.current = { onProgress, onEnd, onError };
  useEffect(() => { if (paused) player.pause(); else { if (player.duration > 0 && player.currentTime >= player.duration - .05) player.currentTime = 0; player.play(); } }, [paused, player]);
  useEffect(() => { player.muted = muted; }, [player, muted]);
  useEffect(() => {
    const end = player.addListener('playToEnd', () => callbacks.current.onEnd());
    const time = player.addListener('timeUpdate', ({ currentTime }) => { if (player.duration > 0) callbacks.current.onProgress(Math.min(.999, currentTime / player.duration)); });
    const status = player.addListener('statusChange', ({ status }) => { if (status === 'error') callbacks.current.onError(); });
    return () => { end.remove(); time.remove(); status.remove(); };
  }, [player]);
  return <VideoView surfaceType="textureView" player={player} style={[StyleSheet.absoluteFill, framing && { transform: [{ translateX: framing.translateX / 100 * width }, { translateY: framing.translateY / 100 * height }, { scale: framing.scale }] }]} contentFit={fit} nativeControls={false} />;
}

function SharedWorldDestination({ id, session, onClose }: { id: string; session: Session; onClose: () => void }) {
  const closeRequest = useRef<(() => void) | null>(null);
  // Resolve the destination on navigation, after the story/message modules initialize.
  const { WorldViewerScreen } = require('../screens/WorldViewerScreen') as typeof import('../screens/WorldViewerScreen');
  return <Modal visible animationType="slide" onRequestClose={() => closeRequest.current?.()}><WorldViewerScreen id={id} session={session} onClose={onClose} closeRequest={closeRequest} /></Modal>;
}

type StoriesProps = { people: DiscoverPerson[]; initialPersonIndex: number; session: Session; onClose: () => void; onProfile: (person: DiscoverPerson) => void; onViewed: (id: string) => void; onMuted?: (creatorId: string) => void; onPostUpdate?: (post: WallPost) => void };
export function DiscoverStories(props: StoriesProps) {
  const closeRequest = useRef(props.onClose);
  return <Modal visible presentationStyle="fullScreen" statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={() => closeRequest.current()}>
    <StoryCubePager count={props.people.length} initialIndex={props.initialPersonIndex} onEnd={props.onClose} renderPage={page => <PersonStories {...props} initialPersonIndex={page.index} active={page.active} direction={page.direction} nextPerson={page.next} previousPerson={page.previous} onInteractionChange={page.onInteractionChange} closeRequest={closeRequest} />} />
  </Modal>;
}
function PersonStories({ people, initialPersonIndex, session, onClose, onProfile, onViewed, onMuted, onPostUpdate, active, direction, nextPerson, previousPerson, onInteractionChange, closeRequest }: StoriesProps & {
  active: boolean; direction: number; nextPerson: () => void; previousPerson: () => void;
  onInteractionChange: (blocked: boolean) => void; closeRequest: { current: () => void };
}) {
  const { openAppLink, nativeDestination } = useNativeNavigation();
  // Use the app window's insets outside the native modal so images and videos
  // share explicit padding below the status bar and above the home indicator.
  const insets = useSafeAreaInsets();
  const [sharedWorld, setSharedWorld] = useState<string | null>(null);
  const replyInput = useRef<import('react').ComponentRef<typeof TextInput>>(null);
  const [notePost, setNotePost] = useState<WallPost | null>(null);
  const [mediaSize, setMediaSize] = useState({ width: 360, height: 640 });
  const [imageRatio, setImageRatio] = useState(9 / 16);
  const [panel, setPanel] = useState<'menu' | 'share' | null>(null), [muted, setMuted] = useState(true);
  const previouslyActive = useRef(false), backwardEntry = useRef(false);
  const personIndex = initialPersonIndex;
  const [index, setIndex] = useState(0), [stories, setStories] = useState<DiscoverStory[]>([]);
  const [loading, setLoading] = useState(true), [error, setError] = useState(''), [retry, setRetry] = useState(0), [progress, setProgress] = useState(0);
  const [held, setHeld] = useState(false), [reply, setReply] = useState(''), [focused, setFocused] = useState(false), [sending, setSending] = useState(false), [foreground, setForeground] = useState(AppState.currentState === 'active');
  const [mediaReady, setMediaReady] = useState(false), [mediaFailed, setMediaFailed] = useState(false), longPress = useRef(false);
  const person = people[personIndex], story = stories[index], callbacks = useRef({ onClose, onProfile, onViewed });
  callbacks.current = { onClose, onProfile, onViewed };
  const [reactionPanelOpen, setReactionPanelOpen] = useState(false);
  const [reactionToast, setReactionToast] = useState('');
  const sendLock = useRef(false), currentStory = useRef(story?.id); currentStory.current = story?.id;
  useEffect(() => { setReactionPanelOpen(false); setReactionToast(''); }, [story?.id]);
  useEffect(() => { if (!reactionToast) return; const timer = setTimeout(() => setReactionToast(''), 1600); return () => clearTimeout(timer); }, [reactionToast]);
  const viewed = useRef(new Set<string>()), actionBusy = useRef(false);
  useEffect(() => { const sub = AppState.addEventListener('change', state => setForeground(state === 'active')); return () => sub.remove(); }, []);
  useEffect(() => {
    let cancelled = false;
    setLoading(true); setError(''); setStories([]); setProgress(0); setReply('');
    const load = async () => {
      try {
        const result = person.stories?.length ? { items: person.stories } : await api.discoverStories(discoverId(person));
        if (cancelled) return;
        const items = result.items || result.stories || [];
        if (!items.length) { setError('No stories are available for this user.'); return; }
        setStories(items); const first = items.findIndex(item => !item.viewed && !viewed.current.has(item.id)); setIndex(Math.max(0, first));
      } catch (cause) { if (!cancelled) setError(cause instanceof Error ? cause.message : 'Could not load stories.'); }
      finally { if (!cancelled) setLoading(false); }
    };
    void load(); return () => { cancelled = true; };
  }, [person, retry]);
  const next = useCallback(() => {
    setProgress(0);
    if (index + 1 < stories.length) setIndex(index + 1);
    else nextPerson();
  }, [index, stories.length, nextPerson]);
  const previous = () => { setProgress(0); if (index > 0) setIndex(index - 1); else previousPerson(); };
  useEffect(() => { setProgress(0); setReply(''); setMediaReady(false); setMediaFailed(false); }, [story?.id]);
  const startingBackward = active && direction < 0 && (!previouslyActive.current || backwardEntry.current) && stories.length > 0 && index !== stories.length - 1;
  useLayoutEffect(() => {
    if (active && !previouslyActive.current) backwardEntry.current = direction < 0;
    previouslyActive.current = active;
    if (active && backwardEntry.current && stories.length) {
      setIndex(stories.length - 1); setProgress(0); backwardEntry.current = false;
    }
  }, [active, direction, stories.length]);
  useEffect(() => {
    if (!active || startingBackward || !story?.id || viewed.current.has(story.id)) return;
    const id = story.id;
    api.markStoryViewed(id, session.accessToken).then(() => { viewed.current.add(id); callbacks.current.onViewed(id); }).catch(() => undefined);
  }, [active, startingBackward, story?.id, session.accessToken]);
  const paused = Boolean(nativeDestination) || !active || startingBackward || reactionPanelOpen || Boolean(sharedWorld) || Boolean(notePost) || held || focused || sending || !foreground || Boolean(panel);
  useEffect(() => {
    if (!story || paused || loading || error || mediaFailed || story.mediaType === 'video' || (!mediaReady && Boolean(story.mediaUrl || story.image || story.thumbnailUrl))) return;
    const timer = setInterval(() => setProgress(value => Math.min(1, value + 50 / (Math.max(1, story.duration || (story.mediaType === 'video' ? 15 : 5)) * 1000))), 50);
    return () => clearInterval(timer);
  }, [story, paused, loading, error, mediaReady, mediaFailed]);
  useEffect(() => { if (progress >= 1 && !paused) next(); }, [progress, next, paused]);
  useEffect(() => {
    if (active) onInteractionChange(reactionPanelOpen || Boolean(sharedWorld) || Boolean(notePost) || focused || sending || Boolean(panel));
  }, [active, reactionPanelOpen, sharedWorld, notePost, focused, sending, panel, onInteractionChange]);
  useEffect(() => {
    if (active) closeRequest.current = () => { if (!actionBusy.current) { if (panel) setPanel(null); else onClose(); } };
  }, [active, panel, onClose, closeRequest]);
  const send = async () => {
    if (!story || sendLock.current || !reply.trim()) return;
    const id = story.id; sendLock.current = true; setSending(true);
    try { await api.replyDiscoverStory(id, reply.trim()); if (currentStory.current === id) setReply(''); Alert.alert('Reply sent'); }
    catch (cause) { Alert.alert('Could not send', cause instanceof Error ? cause.message : 'Please try again.'); }
    finally { sendLock.current = false; setSending(false); }
  };
  const uri = resolveMediaUrl(story?.mediaUrl || story?.image || story?.thumbnailUrl || '');
  return <View style={[s.safe, { paddingTop: insets.top, paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right }]}><KeyboardAvoidingView style={s.flex} behavior="height">
    <View style={s.progressRow}>{stories.map((item, i) => <View key={item.id} style={s.track}><View style={[s.fill, { width: `${(i < index ? 1 : i === index ? progress : 0) * 100}%` }]} /></View>)}</View>
    <View style={s.header}><Pressable accessibilityLabel={`Open ${discoverName(person)}'s profile`} onPress={() => onProfile(person)} style={s.person}><Avatar size={32} user={{ ...person, avatar: person.avatar || person.creator?.avatar }} /><Text numberOfLines={1} style={s.name}>{discoverUsername(person) ? `@${discoverUsername(person)}` : discoverName(person)}<Text style={s.age}>{story?.createdAt ? ` · ${relativeTime(story.createdAt)}` : ''}</Text></Text></Pressable><Pressable accessibilityLabel={muted ? 'Unmute story' : 'Mute story'} hitSlop={8} onPress={() => setMuted(value => !value)}><Feather name={muted ? 'volume-x' : 'volume-2'} color={colors.text} size={16} /></Pressable><Pressable accessibilityLabel="Story options" hitSlop={8} disabled={!story || loading} onPress={() => { Keyboard.dismiss(); setPanel('menu'); }}><Feather name="more-horizontal" color={colors.text} size={20} /></Pressable><Pressable accessibilityLabel="Close stories" hitSlop={8} onPress={onClose}><Feather name="x" size={22} color={colors.text} /></Pressable></View>
<View style={s.media} onLayout={event => setMediaSize(event.nativeEvent.layout)}><LinearGradient pointerEvents="none" colors={['rgba(0,0,0,.35)', 'transparent']} style={s.topShade} />
      {loading ? <ActivityIndicator color={colors.blue} /> : story?.sourceUnavailable ? <Text style={s.caption}>Original story unavailable</Text> : error || mediaFailed ? <View style={s.notice}><Text style={s.caption}>{error || 'Could not load story media.'}</Text><Pressable onPress={() => setRetry(value => value + 1)}><Text style={s.link}>Try again</Text></Pressable><Pressable onPress={next}><Text style={s.link}>Next story</Text></Pressable></View> : uri ? story?.mediaType === 'video' ? <StoryVideo key={story.id} fit={story.editorMetadata?.mediaFraming ? 'contain' : 'cover'} framing={story.editorMetadata?.transform} width={mediaSize.width} height={mediaSize.height} uri={uri} paused={paused} muted={muted} onProgress={value => { if (active) setProgress(value); }} onEnd={() => { if (!paused) next(); }} onError={() => setMediaFailed(true)} /> : <Image key={story?.id} source={{ uri }} onLoad={event => { const source = event.nativeEvent.source; if (source?.width && source?.height) setImageRatio(source.width / source.height); setMediaReady(true); }} onError={() => setMediaFailed(true)} resizeMode={sharedNoteId(story?.editorMetadata?.sharedCard) || ticketStoryRoute(story?.editorMetadata?.sharedCard) || growStoryRoute(story?.editorMetadata?.sharedCard) ? "contain" : "cover"} style={StyleSheet.absoluteFill} /> : <Text style={s.caption}>{story?.caption || 'No media available'}</Text>}
      <LinearGradient pointerEvents="none" colors={['transparent', 'rgba(0,0,0,.55)']} style={s.bottomShade} />{!loading && !error && !mediaFailed ? <View style={s.tapZones} pointerEvents="box-none"><Pressable accessibilityLabel="Previous story" style={s.previousZone} onPressIn={() => { longPress.current = false; setHeld(true); }} onLongPress={() => { longPress.current = true; }} onPressOut={() => setHeld(false)} onPress={() => { if (!longPress.current) previous(); }} /><Pressable accessibilityLabel="Next story" style={s.nextZone} onPressIn={() => { longPress.current = false; setHeld(true); }} onLongPress={() => { longPress.current = true; }} onPressOut={() => setHeld(false)} onPress={() => { if (!longPress.current) next(); }} /></View> : null}
      {!loading && !error && story?.editorMetadata?.sharedCard?.kind === 'world' ? <Pressable accessibilityRole="button" accessibilityLabel="Open shared World" onPress={() => { const match = /^\/world\/([^/?#]+)$/.exec(story.editorMetadata?.sharedCard?.destinationRoute || ''); if (match) setSharedWorld(decodeURIComponent(match[1])); }} style={{ position: 'absolute', left: 24, right: 24, bottom: 160, padding: 14, borderRadius: 20, backgroundColor: '#111923' }}><Text style={{ color: colors.blue, fontWeight: '700', textAlign: 'center' }}>Open World</Text></Pressable> : null}
      {!loading && !error && story?.editorMetadata?.sharedCard?.kind === 'dream' ? <Pressable accessibilityLabel="Open shared Dream" onPress={() => { const card = story.editorMetadata!.sharedCard!; const match = /^\/profile\/([^?]+)/.exec(card.destinationRoute || ''); if (match) { onClose(); onProfile({ username: decodeURIComponent(match[1]), name: card.authorName, avatar: card.authorAvatar } as DiscoverPerson); } }} style={{ position: 'absolute', left: 24, right: 24, bottom: 160, padding: 14, borderRadius: 20, backgroundColor: '#111923' }}><Text style={{ color: colors.blue, fontWeight: '700', textAlign: 'center' }}>Open Dream</Text></Pressable> : null}
      {!loading && !error && !mediaFailed && story?.editorMetadata && !story.editorMetadata.flattened ? <StoryEditorOverlays data={story.editorMetadata} width={mediaSize.width} height={mediaSize.height} /> : null}
      {!loading && !error && !mediaFailed && story?.editorMetadata?.questionSticker ? <StorySticker x={story.editorMetadata.questionSticker.x} y={story.editorMetadata.questionSticker.y} scale={story.editorMetadata.questionSticker.scale || 1} rotation={story.editorMetadata.questionSticker.rotation || 0} width={mediaSize.width} height={mediaSize.height} onPress={story.allowReplies !== false ? () => replyInput.current?.focus() : undefined}><View accessibilityLabel={story.editorMetadata.questionSticker.prompt} style={{ width: 220, padding: 14, borderRadius: 14, backgroundColor: '#FFF', opacity: story.editorMetadata.flattened ? 0 : 1 }}><Text style={{ color: '#0A0C0F', fontSize: 16, fontWeight: '700', textAlign: 'center' }}>{story.editorMetadata.questionSticker.prompt}</Text><Text style={{ color: '#62676F', fontSize: 10, marginTop: 8, textAlign: 'center' }}>Answers go to your inbox</Text></View></StorySticker> : null}
      {!loading && !error && !mediaFailed && ticketStoryRoute(story?.editorMetadata?.sharedCard) ? <Pressable accessibilityRole="button" accessibilityLabel="Open shared ticket profile" onPress={() => { Keyboard.dismiss(); const route = ticketStoryRoute(story?.editorMetadata?.sharedCard); if (route) openAppLink(route).catch(() => Alert.alert('Could not open profile', 'Please try again.')); }} style={[{ position: 'absolute', zIndex: 3, transform: [{ rotate: `${story?.editorMetadata?.sharedCard?.rotation ?? -4}deg` }] }, ticketStoryFrame(mediaSize.width, mediaSize.height, imageRatio, story?.editorMetadata?.sharedCard)]} /> : null}
      {!loading && !error && !mediaFailed && sharedNoteId(story?.editorMetadata?.sharedCard) ? <Pressable accessibilityRole="button" accessibilityLabel="Open shared Wall note" onPress={() => { Keyboard.dismiss(); const card = story!.editorMetadata!.sharedCard!; setNotePost({ id: sharedNoteId(card)!, text: card.originalTranscript || card.title || '', author: { id: '', name: card.authorName || 'Author', avatar: card.authorAvatar } }); }} style={[{ position: 'absolute', zIndex: 3, borderRadius: 18, overflow: 'hidden' }, sharedNoteFrame(story!.editorMetadata!.sharedCard!, mediaSize.width, mediaSize.height, imageRatio), !story?.editorMetadata?.flattened && { backgroundColor: '#0A0D12', borderWidth: 1, borderColor: '#FFFFFF33', padding: 14 }]}>{!story?.editorMetadata?.flattened ? <><View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Avatar size={16} user={{ name: story?.editorMetadata?.sharedCard?.authorName, avatar: story?.editorMetadata?.sharedCard?.authorAvatar }} /><Text numberOfLines={1} style={{ color: colors.faint, fontSize: 10 }}>{story?.editorMetadata?.sharedCard?.eyebrow}</Text></View><Text numberOfLines={6} style={{ color: colors.text, fontSize: 14, lineHeight: 21, marginTop: 8 }}>{story?.editorMetadata?.sharedCard?.originalTranscript || story?.editorMetadata?.sharedCard?.title}</Text><Text style={{ color: colors.blue, fontSize: 10, marginTop: 10 }}>{story?.editorMetadata?.sharedCard?.subtitle || 'From the Wall - tap'}</Text></> : null}</Pressable> : null}
      {!loading && !error && !mediaFailed && growStoryRoute(story?.editorMetadata?.sharedCard) ? <Pressable accessibilityRole="button" accessibilityLabel="Open shared Grow link" onPress={() => { const route = growStoryRoute(story?.editorMetadata?.sharedCard); if (!route) return; Keyboard.dismiss(); setHeld(true); void openAppLink(route).catch(() => Alert.alert('Could not open link', 'Please try again.')).finally(() => setHeld(false)); }} style={{ position: 'absolute', zIndex: 4, bottom: 24, alignSelf: 'center', paddingVertical: 12, paddingHorizontal: 20, borderRadius: 24, backgroundColor: '#9CCBFF' }}><Text style={{ color: '#0A0C0F', fontSize: 13, fontWeight: '700' }}>{growStoryRoute(story?.editorMetadata?.sharedCard).includes('sendGift=1') ? 'Send a gift' : 'Open invitation'} ↗</Text></Pressable> : null}
    </View>
    <View pointerEvents="none" style={s.spacer} />
    {story?.caption && uri && !story.editorMetadata?.flattened && !story.editorMetadata?.textOverlays?.length ? <Text numberOfLines={4} style={s.captionSticker}>{story.caption}</Text> : null}
    {!loading && !error && !story?.sourceUnavailable && story?.editorMetadata?.sharedCard?.kind === 'story' && story.editorMetadata.sharedCard.destinationRoute ? <Pressable accessibilityRole="button" accessibilityLabel="Open original story" onPress={() => void openAppLink(story.editorMetadata!.sharedCard!.destinationRoute!)} style={{ position: 'absolute', left: 22, right: 22, bottom: 90, minHeight: 50, zIndex: 5, padding: 14, borderRadius: 18, backgroundColor: story.editorMetadata.flattened ? 'transparent' : 'rgba(5,8,13,.78)' }}>{!story.editorMetadata.flattened ? <Text style={{ color: colors.text }}>{story.editorMetadata.sharedCard.subtitle || 'Original story'}</Text> : null}</Pressable> : null}
    {story?.allowSharing && story.audience === 'everyone' && !story.editorMetadata?.sourceStoryId && story.editorMetadata?.mentions?.some(item => item.userId === String(session.user.id || session.user._id)) ? <Pressable style={s.reshare} onPress={() => { setHeld(true); void openAppLink(`/stories/${encodeURIComponent(story.id)}?reshare=1`).catch(() => Alert.alert('Could not open story composer')).finally(() => setHeld(false)); }}><Feather name="plus-circle" size={14} color="#fff" /><Text style={s.reshareLabel}>Add to your story</Text></Pressable> : null}
    {story ? <View style={s.replyRow}>{story.allowReplies !== false ? <TextInput ref={replyInput} accessibilityLabel="Reply to story" placeholder={`Reply to ${discoverName(person).split(' ')[0]}…`} placeholderTextColor={colors.muted} style={s.reply} value={reply} maxLength={1000} onChangeText={setReply} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} /> : <View style={s.spacer} />}{story.allowReactions !== false ? <StoryReactionButton key={story.id} id={story.id} reaction={story.viewerReaction} disabled={sending} onOpenChange={setReactionPanelOpen} choose={async emoji => {
      const id = story.id;
      const result = await api.reactDiscoverStory(id, emoji || '');
      setStories(items => items.map(item => item.id === id ? { ...item, viewerReaction: result.reaction } : item));
      if (result.reaction && currentStory.current === id) setReactionToast(`Sent to ${discoverName(person).split(' ')[0]}`);
      return { viewerReaction: result.reaction };
    }} /> : null}<Pressable accessibilityLabel={reply.trim() ? 'Send reply' : 'Send story to someone'} disabled={sending || (!reply.trim() && story.allowSharing === false)} onPress={() => { if (reply.trim()) void send(); else { Keyboard.dismiss(); setPanel('share'); } }}><Feather name="send" color={colors.text} size={23} /></Pressable></View> : null}
    {reactionToast ? <View pointerEvents="none" style={{ position: 'absolute', top: 12, alignSelf: 'center', zIndex: 5, borderRadius: 24, backgroundColor: '#1C232D', paddingHorizontal: 18, paddingVertical: 11 }}><Text accessibilityLiveRegion="polite" style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>{reactionToast}</Text></View> : null}
    {panel && story ? <StoryActions onBusyChange={value => { actionBusy.current = value; }} key={story.id} person={person} story={story} initialMode={panel} bottomInset={insets.bottom} onClose={() => setPanel(null)} onAbout={() => { setPanel(null); onClose(); onProfile(person); }} onMuted={() => { setPanel(null); onMuted?.(discoverId(person)); onClose(); }} /> : null}
  {sharedWorld ? <SharedWorldDestination id={sharedWorld} session={session} onClose={() => setSharedWorld(null)} /> : null}
  <WallNoteScreen post={notePost} session={session} onClose={() => setNotePost(null)} updatePost={post => { setNotePost(post); onPostUpdate?.(post); }} onRemove={() => setNotePost(null)} /></KeyboardAvoidingView>{nativeDestination}</View>;
}
const s = StyleSheet.create({
  spacer: { flex: 1 }, age: { color: 'rgba(255,255,255,.65)', fontWeight: '400' }, topShade: { position: 'absolute', top: 0, left: 0, right: 0, height: 120, zIndex: 1 }, bottomShade: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 220 }, captionSticker: { zIndex: 2, alignSelf: 'center', maxWidth: '85%', color: '#0A0C0F', fontWeight: '700', fontSize: 14, lineHeight: 20, backgroundColor: 'rgba(255,255,255,.94)', borderRadius: 10, paddingVertical: 9, paddingHorizontal: 14, textAlign: 'center', marginBottom: 120, overflow: 'hidden' }, reshare: { zIndex: 2, alignSelf: 'center', flexDirection: 'row', gap: 8, alignItems: 'center', paddingHorizontal: 16, paddingVertical: 11, borderRadius: 24, borderWidth: 1, borderColor: 'rgba(255,255,255,.2)', backgroundColor: 'rgba(10,12,15,.75)', marginBottom: 8 }, reshareLabel: { color: '#fff', fontSize: 12, fontWeight: '700' },
  sound: { position: 'absolute', bottom: 6, left: 12, padding: 8, borderRadius: 20, backgroundColor: 'rgba(10,12,15,.5)' },
  safe: { flex: 1, backgroundColor: '#050608' }, flex: { flex: 1, minHeight: 0 }, progressRow: { zIndex: 2, flexShrink: 0, flexDirection: 'row', gap: 3, paddingHorizontal: 10, paddingTop: 8 }, track: { flex: 1, height: 3, backgroundColor: '#444', borderRadius: 2, overflow: 'hidden' }, fill: { backgroundColor: '#fff', height: 3 }, header: { zIndex: 2, flexShrink: 0, flexDirection: 'row', alignItems: 'center', padding: 14, gap: 14 }, person: { flex: 1, flexDirection: 'row', gap: 9, alignItems: 'center' }, name: { color: colors.text, fontWeight: '700', fontSize: 12, flexShrink: 1 }, media: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, zIndex: 0, overflow: 'hidden', justifyContent: 'center', alignItems: 'center' }, tapZones: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 46, flexDirection: 'row' }, previousZone: { width: '30%' }, nextZone: { flex: 1 }, caption: { flexShrink: 0, color: colors.text, textAlign: 'center', padding: 14, lineHeight: 21 }, notice: { alignItems: 'center', padding: 20 }, link: { color: colors.blue, padding: 12 }, replyRow: { zIndex: 2, flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 16, padding: 14 }, reply: { flex: 1, borderWidth: 1, borderColor: 'rgba(255,255,255,.45)', borderRadius: 24, paddingHorizontal: 16, paddingVertical: 12, color: colors.text, fontSize: 13 },
});
