import { VoiceTranslationPanel, type VoiceCopy } from '../components/VoiceTranslationPanel';
import { useNativeNavigation } from '../components/NativeNavigation';
import { WallRightNowDot } from '../components/WallRightNowDot';
import { SeenEye } from '../components/SeenEye';
import { HintAnchor, useFirstTimeHintsBlocked } from '../components/FirstTimeHints';
import { useScreenActive } from '../components/RetainedTabs';
import { WallPostCard } from '../components/wall/WallPostCard';
import { wallStyles as styles, wallContextLabels as contextLabels, compose } from '../components/wall/WallPresentation';
import { DiscoverStories } from '../components/DiscoverStories';
import { PublicProfileScreen } from './PublicProfileScreen';
import { WallToast } from '../components/WallToast';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Image, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import { SeenVoiceComment } from '../components/SeenVoiceComment';
import { SeenAudio, SeenMedia } from '../components/SeenMedia';
import { initialWallFilters, mergeWallPosts, normalizeWallPost, updateWallPost, wallNeeds, wallQuery, wallTopics, wallTopicOptions } from '../utils/wall';
import type { WallFilters } from '../utils/wall';
import { WallEngagement, WallComments } from '../components/WallEngagement';
import { WallNoteScreen } from './WallNoteScreen';
import { SearchScreen } from './SearchScreen';
import { WallLocationSheet } from '../components/WallLocationSheet';
import { WallNeedsPage } from '../components/WallNeedsPage';
import type { WallNeedActivity } from '../utils/wall';
import { Avatar } from '../components/Avatar';
import { BottomNav } from '../components/BottomNav';
import { ScreenState, SkeletonRows } from '../components/ScreenState';
import { api, resolveMediaUrl, WEB_BASE_URL } from '../services/api';
import { colors } from '../theme';
import { compact, firstName, relativeTime, userAvatar, userName } from '../utils/format';
import type { CreateTarget, DiscoverPerson, MainTab, SawYouToday, Session, StoryGroup, WallComment, WallPost } from '../types';



function StoryPresenceRow({ onOpenStory, onStatus, onSeen, session, stories }: { onOpenStory: (group: StoryGroup) => void; onStatus: () => void; onSeen: () => void; session: Session; stories: StoryGroup[] }) {
  const viewer = stories.find(group => String(group.user?.id || group.user?._id) === String(session.user.id || session.user._id)) || { user: session.user, activeStatus: session.user.activeStatus };
  const rows = [viewer, ...stories.filter((item) => String(item.user?.id || item.user?._id) !== String(session.user.id || session.user._id))];
  return <ScrollView contentContainerStyle={styles.storyRow} horizontal showsHorizontalScrollIndicator={false}>
    <Pressable onPress={onSeen} accessibilityLabel="@seen" accessibilityRole="button" style={styles.storyItem}><View style={styles.seenBubble}><SeenEye color={colors.blue} size={25} /></View><Text numberOfLines={1} style={styles.storyName}>seen ✓</Text></Pressable>
    {rows.map((group, index) => {
      const active = Boolean(group.activeStatus?.label || group.hasUnseenStories);
      const name = index === 0 ? 'Your story' : firstName(userName(group.user));
      return <Pressable accessibilityLabel={name} accessibilityRole="button" key={`${group.user?.id || group.user?._id || index}`} onPress={() => index === 0 && !group.stories?.length ? onStatus() : onOpenStory(group)} style={styles.storyItem}>
        <View style={[styles.storyAvatar, active && styles.storyAvatarActive]}><Avatar size={52} user={group.user} />{index === 0 ? <View style={styles.storyBadge}><Ionicons name="add" size={12} color={colors.blue} /></View> : group.activeStatus?.emoji ? <View style={styles.storyBadge}><Text style={{ fontSize: 11 }}>{group.activeStatus.emoji}</Text></View> : null}</View>
        <Text numberOfLines={1} style={styles.storyName}>{name}</Text>
        {group.activeStatus?.label ? <Text numberOfLines={1} style={[styles.storyStatus, group.activeStatus.color ? { color: group.activeStatus.color } : null]}>{group.activeStatus.label}</Text> : <Text numberOfLines={1} style={styles.storyStatus}>{' '}</Text>}
      </Pressable>;
    })}
  </ScrollView>;
}

function StoryModal({ group, groups, onClose, session, updatePost }: { group: StoryGroup | null; groups: StoryGroup[]; onClose: () => void; session: Session; updatePost: (post: WallPost) => void }) {
  const [profile, setProfile] = useState<DiscoverPerson | null>(null);
  useEffect(() => setProfile(null), [group]);
  const people = useMemo<DiscoverPerson[]>(() => {
    if (!group) return [];
    const ordered = [group, ...groups.filter(item => String(item.user.id || item.user._id) !== String(group.user.id || group.user._id) && Boolean(item.stories?.length))];
    return ordered.map(item => ({ ...item.user, userId: String(item.user.id || item.user._id || ''), activeStatus: item.activeStatus, stories: item.stories?.map(story => ({ ...story, mediaType: story.mediaType || story.type || 'image' })) }));
  }, [group, groups]);
  if (!group) return null;
  if (profile) return <Modal visible animationType="slide" onRequestClose={() => setProfile(null)}><SafeAreaProvider><PublicProfileScreen person={profile} session={session} onClose={() => setProfile(null)} /></SafeAreaProvider></Modal>;
  return <DiscoverStories people={people} initialPersonIndex={0} session={session} onClose={onClose} onProfile={setProfile} onViewed={() => {}} onPostUpdate={updatePost} />;
}

function ComposerModal({ onClose, onCreated, session, visible, initialType, initialLocation, initialText }: { onClose: () => void; onCreated: (post: WallPost) => void; session: Session; visible: boolean; initialType: string; initialLocation: string; initialText: string }) {
  const [text, setText] = useState('');
  useEffect(() => { if (visible && initialText) setText(initialText); }, [visible, initialText]);
  const [context, setContext] = useState<string>('Need Help');
  useEffect(() => { if (visible) { setContext(initialType); setLocation(initialLocation); setPlaceMetadata({ code: '', wallAreaToken: '' }); } }, [visible, initialType, initialLocation]);
  const [topic, setTopic] = useState('');
  const [rightNow, setRightNow] = useState(false);
  const [price, setPrice] = useState('');
  const [currency, setCurrency] = useState('AED');
  const [offerRulesAccepted, setOfferRulesAccepted] = useState(false);
  const { openAppLink, nativeDestination } = useNativeNavigation();
  const businessOffer = String(session.user.profileAccountType || session.user.profileType || '').toLowerCase() === 'business' && ['Offering','Buy & Sell'].includes(context);
  const [placeMetadata, setPlaceMetadata] = useState({ code: '', wallAreaToken: '' });
  const [voiceCopy,setVoiceCopy] = useState<VoiceCopy>({transcript:'',transcriptLanguage:'',translations:[]});
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [voice, setVoice] = useState<{ uri: string; waveform: number[] } | null>(null);
  useEffect(() => { if (!visible) setVoiceOpen(false); }, [visible]);
  const [images, setImages] = useState<ImagePicker.ImagePickerAsset[]>([]);
  const publishKey = useRef(`wall-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const lock = useRef(false);
  const [location, setLocation] = useState('');
  const [busy, setBusy] = useState(false);
  const [setting, setSetting] = useState<'topic' | 'place' | null>(null);
  useEffect(() => { if (!visible) setSetting(null); }, [visible]);
  const submit = async () => {
    if ((!text.trim() && !voice) || voiceOpen || lock.current || (businessOffer && (!offerRulesAccepted || !Number.isSafeInteger(Number(price)) || Number(price) <= 0 || !/^[A-Z]{3}$/.test(currency)))) return;
    lock.current = true;
    setBusy(true);
    try {
      const body = new FormData();
      Object.entries({ text: text.trim(), postType: context, context: '', topic, rightNow: String(rightNow || context === 'Right Now'), location: location.trim(), countryCode: placeMetadata.code, wallAreaToken: placeMetadata.wallAreaToken, entityRefs: '[]', ...(businessOffer ? {currency,offerRulesAccepted:String(offerRulesAccepted)} : {}), ...((context === 'Buy & Sell' || context === 'Offering') && price ? { price } : {}) }).forEach(([key, value]) => body.append(key, value));
      images.forEach(image => body.append('media', { uri: image.uri, type: image.mimeType || 'image/jpeg', name: image.fileName || 'wall-photo.jpg' } as unknown as Blob));
      if (voice) { body.append('voice', { uri: voice.uri, name: 'wall-voice.m4a', type: 'audio/mp4' } as unknown as Blob); body.append('voiceWaveform', JSON.stringify(voice.waveform)); body.append('voiceTranscript',voiceCopy.transcript); body.append('voiceTranscriptLanguage',voiceCopy.transcriptLanguage); body.append('voiceTranslations',JSON.stringify(voiceCopy.translations)); }
      const { post } = await api.publishWallNote(body, publishKey.current, session.accessToken);
      onCreated(post);
      setText('');
      setLocation('');
      setImages([]); setVoice(null); setVoiceOpen(false); setPrice(''); setOfferRulesAccepted(false); setTopic(''); setRightNow(false);
      publishKey.current = `wall-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    } catch (error) {
      Alert.alert('Could not publish', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setBusy(false);
      lock.current = false;
    }
  };
  const pickImages = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 3, quality: .85 });
      if (!result.canceled) setImages(result.assets.slice(0, 3));
    } catch (error) { Alert.alert('Could not select photos', error instanceof Error ? error.message : 'Please try again.'); }
  };
  const label = context === 'Need Help' ? 'Need help' : context === 'Right Now' ? 'Right now' : context;
  const prompts: Record<string, string> = { 'Need Help': 'What happened — and how can people help?', 'Looking for': 'What are you looking for? What, where, when', Offering: 'What are you offering? Price, condition, where', 'Buy & Sell': 'What are you selling or looking to buy? Price, condition, area', Question: 'Ask it — the more detail, the better the answers', Recommendation: 'What do you recommend — and why?', Event: 'What, where, when — and who should come', Company: 'What would you like to do together? Where and when?', 'Right Now': 'What is happening around you right now?' };
  const live = rightNow || context === 'Right Now';
  const days = ({ Company: 7, 'Need Help': 7, 'Looking for': 14, Question: 30, 'Buy & Sell': 30, Offering: 30 } as Record<string, number>)[context];
  const lifetime = live ? 'Live for 24 hours, then it disappears' : context === 'Recommendation' ? 'On the Wall for 3 months · we’ll ask if it’s still true' : context === 'Event' ? 'On the Wall for 7 days, then it ends' : days ? `On the Wall for ${days} days · we’ll check with you before it ends` : '';
  const canPost = !busy && !voiceOpen && Boolean(text.trim() || voice) && (!businessOffer || (offerRulesAccepted && Number.isSafeInteger(Number(price)) && Number(price) > 0 && /^[A-Z]{3}$/.test(currency)));
  return <Modal animationType="slide" visible={visible} onRequestClose={() => { if (!busy) onClose(); }}>
    <SafeAreaProvider><SafeAreaView style={compose.safe}><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={compose.fill}>
      <View style={compose.header}>
        <Pressable accessibilityRole="button" disabled={busy} accessibilityLabel="Back to need categories" onPress={onClose} style={compose.back}><Ionicons color={colors.text} name="chevron-back" size={18} /></Pressable>
        <Text numberOfLines={1} style={compose.title}>{label}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Post note" disabled={!canPost} onPress={submit} style={[compose.post, !canPost && compose.postDisabled]}>{busy ? <ActivityIndicator color="#000" /> : <Text style={compose.postText}>Post</Text>}</Pressable>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={compose.body}>
        <View style={compose.identity}><Avatar size={38} user={session.user} /><View style={compose.fill}><Text numberOfLines={1} style={compose.name}>{session.user.username ? `@${session.user.username.replace(/^@/, '')}` : userName(session.user)}</Text><Text numberOfLines={1} style={compose.meta}><Text style={compose.category}>{label}</Text> · {location || 'Worldwide'}</Text></View></View>
        <TextInput accessibilityLabel="Note text" editable={!busy} maxLength={2000} multiline onChangeText={setText} placeholder={prompts[context] || 'What do you want to share?'} placeholderTextColor="rgba(255,255,255,.4)" style={compose.input} value={text} />
        {(context === 'Buy & Sell' || context === 'Offering') ? <TextInput accessibilityLabel={businessOffer ? 'Total price including fees' : 'Price (optional)'} editable={!busy} keyboardType="decimal-pad" maxLength={11} onChangeText={setPrice} placeholder={businessOffer ? "Total price including fees" : "Price (optional)"} placeholderTextColor={colors.faint} style={styles.locationInput} value={price} /> : null}
        {businessOffer ? <View style={{gap:10,paddingVertical:12}}><TextInput accessibilityLabel="Currency code" editable={!busy} autoCapitalize="characters" maxLength={3} value={currency} onChangeText={value => setCurrency(value.toUpperCase())} placeholder="AED" style={styles.locationInput} /><Pressable accessibilityRole="button" disabled={busy} onPress={() => void openAppLink('/settings/business')}><Text style={styles.searchNotice}>A current business licence must be approved. Verify business ?</Text></Pressable><Pressable accessibilityRole="checkbox" accessibilityState={{checked:offerRulesAccepted,disabled:busy}} disabled={busy} onPress={() => setOfferRulesAccepted(!offerRulesAccepted)} style={{flexDirection:'row',gap:10,padding:8}}><Ionicons name={offerRulesAccepted ? 'checkbox' : 'square-outline'} size={22} color={colors.blue} /><Text style={{flex:1,color:colors.muted,fontSize:12,lineHeight:19}}>I confirm the price includes all required fees, costs and conditions are clear, and this offer contains no misleading claims.</Text></Pressable></View> : null}
        {context === 'Company' || topic === 'Meet people' ? <Text style={compose.safety}>Meet in public places · get to know each other in replies first</Text> : null}
        {images.length ? <ScrollView horizontal contentContainerStyle={compose.photos}>{images.map(image => <Pressable disabled={busy} accessibilityLabel="Remove photo" key={image.uri} onPress={() => setImages(current => current.filter(item => item.uri !== image.uri))}><Image source={{ uri: image.uri }} style={compose.photo} /><View style={compose.remove}><Ionicons name="close" size={14} color={colors.text} /></View></Pressable>)}</ScrollView> : null}
        {voiceOpen ? <SeenVoiceComment onCancel={() => setVoiceOpen(false)} onError={message => Alert.alert('Voice note', message)} onSend={async (uri, waveform) => { setVoiceCopy({transcript:'',transcriptLanguage:'',translations:[]}); setVoice({ uri, waveform }); setVoiceOpen(false); }} /> : voice ? <View><SeenAudio active={visible} uri={voice.uri} /><VoiceTranslationPanel key={voice.uri} audioUri={voice.uri} onChange={setVoiceCopy} /><Pressable disabled={busy} onPress={() => setVoice(null)}><Text style={styles.searchNotice}>Remove voice note</Text></Pressable></View> : null}
        <View style={compose.tools}><Pressable accessibilityRole="button" accessibilityLabel="Attach photo" disabled={busy} onPress={pickImages} style={compose.tool}><Ionicons name="image-outline" size={19} color={colors.muted} /><Text style={compose.toolText}>Photo</Text></Pressable>{!voice && !voiceOpen ? <Pressable accessibilityRole="button" accessibilityLabel="Record voice note" disabled={busy} onPress={() => setVoiceOpen(true)} style={compose.tool}><Ionicons name="mic-outline" size={19} color={colors.muted} /><Text style={compose.toolText}>Voice</Text></Pressable> : null}</View>
        <View style={compose.settings}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Topic: ${topic || 'Auto'}`} disabled={busy} onPress={() => setSetting(setting === 'topic' ? null : 'topic')} style={compose.cell}><Text style={compose.cellLabel}>TOPIC</Text><View style={compose.valueRow}>{!topic ? <Ionicons name="sparkles-outline" color={colors.blue} size={12} /> : null}<Text numberOfLines={1} style={compose.value}>{topic || 'Auto'}</Text></View></Pressable>
          <View style={compose.divider} />
          <Pressable accessibilityRole="button" accessibilityLabel={`Place: ${location || 'Worldwide'}`} disabled={busy} onPress={() => setSetting(setting === 'place' ? null : 'place')} style={compose.cell}><Text style={compose.cellLabel}>PLACE</Text><Text numberOfLines={1} style={compose.value}>{location || 'Worldwide'}</Text></Pressable>
          <View style={compose.divider} />
          <Pressable accessibilityRole="switch" accessibilityLabel="Right now" accessibilityState={{ checked: live, disabled: busy || context === 'Right Now' }} disabled={busy || context === 'Right Now'} onPress={() => setRightNow(current => !current)} style={compose.cell}><Text style={compose.cellLabel}>RIGHT NOW</Text><View style={compose.valueRow}><View style={[compose.dot, !live && compose.dotOff]} /><Text style={[compose.value, !live && compose.off]}>{live ? 'On' : 'Off'}</Text></View></Pressable>
        </View>
        {setting === 'topic' ? <View style={compose.panel}><View style={compose.panelHeader}><Text style={styles.sheetTitle}>Topic</Text><Pressable accessibilityLabel="Close topic picker" onPress={() => setSetting(null)} style={compose.back}><Ionicons name="close" color={colors.text} size={18} /></Pressable></View><View style={compose.topics}>{['', ...wallTopics].map(item => <Pressable accessibilityRole="button" accessibilityState={{ selected: topic === item }} key={item || 'auto'} onPress={() => { setTopic(item); setSetting(null); }} style={[styles.contextPick, topic === item && styles.contextPickActive]}><Text style={styles.contextPickText}>{item || 'Auto'}</Text></Pressable>)}</View></View> : null}
        {lifetime ? <View style={compose.lifetime}><Ionicons name="time-outline" size={13} color={colors.faint} /><Text style={compose.lifetimeText}>{lifetime}</Text></View> : null}
        {text.length ? <Text style={compose.counter}>{text.length}/2000</Text> : null}
      </ScrollView>
      <WallLocationSheet visible={setting === 'place'} value={location} onClose={() => setSetting(null)} onSelect={place => { setLocation(place.label); setPlaceMetadata({ code: place.code || '', wallAreaToken: place.wallAreaToken || '' }); setSetting(null); }} />
    </KeyboardAvoidingView>{nativeDestination}</SafeAreaView></SafeAreaProvider>
  </Modal>;
}

export function WallScreen({ initialComposeType, createIntent, onCreateIntentHandled, onNavigate, session }: { initialComposeType?: string; createIntent?: CreateTarget | null; onCreateIntentHandled?: () => void; onNavigate: (key: MainTab) => void; session: Session }) {
  const screenActive = useScreenActive();
  const screenActiveRef = useRef(screenActive); screenActiveRef.current = screenActive;
  const [posts, setPosts] = useState<WallPost[]>([]);
  const [stories, setStories] = useState<StoryGroup[]>([]);
  const [sawYou, setSawYou] = useState<SawYouToday | null>(null);
  const [filters, setFilters] = useState<WallFilters>(initialWallFilters);
  const [view, setView] = useState<'feed' | 'grid'>('feed');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState('');
  const [composerOpen, setComposerOpen] = useState(false);
  const [needsPage, setNeedsPage] = useState<'picker' | 'explore' | null>(null);
  const [composerType, setComposerType] = useState('Need Help');
  const [activity, setActivity] = useState<WallNeedActivity | null>(null);
  const [activityLoading, setActivityLoading] = useState(true);
  const [activityError, setActivityError] = useState('');
  const activityRevision = useRef(0);
  const loadActivity = useCallback(async () => {
    const revision = ++activityRevision.current;
    setActivityLoading(true); setActivityError('');
    try { const result = await api.getWallNeedCounts(filters.location, session.accessToken); if (revision === activityRevision.current) setActivity(result); }
    catch (reason) { if (revision === activityRevision.current) setActivityError(reason instanceof Error ? reason.message : 'Activity unavailable'); }
    finally { if (revision === activityRevision.current) setActivityLoading(false); }
  }, [filters.location, session.accessToken]);
  useEffect(() => { setActivity(null); void loadActivity(); return () => { activityRevision.current++; }; }, [loadActivity]);
  useEffect(() => { if (!screenActive) return; const timer = setInterval(loadActivity, 60000); return () => clearInterval(timer); }, [screenActive, loadActivity]);

  const [commentPost, setCommentPost] = useState<WallPost | null>(null);
  const [storyGroup, setStoryGroup] = useState<StoryGroup | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [composerText, setComposerText] = useState('');
  const [locationOpen, setLocationOpen] = useState(false);
  const [editPost, setEditPost] = useState<WallPost | null>(null);
  const [editText, setEditText] = useState('');
  const [editing, setEditing] = useState(false);
  useFirstTimeHintsBlocked(Boolean(composerOpen || needsPage || commentPost || storyGroup || searchOpen || locationOpen || editPost));
  const wallList = useRef<FlatList<WallPost>>(null);
  const feedHeaderOffset = useRef(0);
  const [returnToFeed, setReturnToFeed] = useState(false);
  useEffect(() => {
    if (!returnToFeed || needsPage || loading) return;
    const timer = setTimeout(() => {
      wallList.current?.scrollToOffset({ offset: Math.max(0, feedHeaderOffset.current - 12), animated: true });
      setReturnToFeed(false);
    }, 350);
    return () => clearTimeout(timer);
  }, [returnToFeed, needsPage, loading]);
  const generation = useRef(0);
  const paging = useRef(false);
  const viewed = useRef(new Set<string>());
  const [visiblePostIds, setVisiblePostIds] = useState<string[]>([]);
  const viewability = useRef({ itemVisiblePercentThreshold: 60, minimumViewTime: 1000 }).current;
  const onVisible = useRef(({ viewableItems }: { viewableItems: { item: WallPost }[] }) => {
    if (!screenActiveRef.current) return;
    const next = viewableItems.map(({ item }) => item.id);
    setVisiblePostIds(old => old.length === next.length && old.every((id, index) => id === next[index]) ? old : next);
    viewableItems.forEach(({ item }) => {
      const id = item.originalPostId || item.id;
      if (viewed.current.has(id)) return;
      viewed.current.add(id);
      api.markWallViewed(id).then(result => setPosts(current => current.map(post => (post.originalPostId || post.id) === id ? { ...post, viewCount: result.viewCount } : post))).catch(() => viewed.current.delete(id));
    });
  }).current;
  const feedToken = useRef('');
  const query = wallQuery(filters);
  const load = useCallback(async () => {
    const request = ++generation.current;
    setError('');
    try {
      const requestToken = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const result = await api.listWallFeed(`${query}&recommend=1&refreshToken=${encodeURIComponent(requestToken)}`, session.accessToken);
      if (request !== generation.current) return;
      feedToken.current = requestToken;
      setPosts((result.items || []).map(item => ({ ...normalizeWallPost(item), recommendationBatchId: result.recommendation?.batchId }))); setPage(1); setHasMore(result.pagination.page < (result.pagination.pages || 0));
    } catch (reason) { if (request === generation.current) setError(reason instanceof Error ? reason.message : 'Wall is unavailable.'); }
    finally { if (request === generation.current) { setLoading(false); setRefreshing(false); } }
  }, [query, session.accessToken]);
  const loadExtras = useCallback(async () => {
    const results = await Promise.allSettled([api.listWallStories(session.accessToken), api.getSawYouToday(session.accessToken)]);
    if (results[0].status === 'fulfilled') {
      const data = results[0].value;
      setStories([...(data.viewer ? [{ user: data.viewer, activeStatus: data.viewer.activeStatus, stories: data.viewer.stories, storyCount: data.viewer.storyCount, hasUnseenStories: data.viewer.hasUnseenStories }] : []), ...(data.items || [])]);
    }
    if (results[1].status === 'fulfilled') setSawYou(results[1].value);
  }, [session.accessToken]);
  useEffect(() => { setLoading(true); setPosts([]); setHasMore(false); load(); return () => { generation.current++; }; }, [load]);
  useEffect(() => { loadExtras(); api.getWallView().then(result => setView(result.view)).catch(() => undefined); }, [loadExtras]);
  useEffect(() => { if (createIntent === 'note') { if (initialComposeType === 'Offering') { setComposerType('Offering'); setNeedsPage(null); setComposerOpen(true); } else setNeedsPage('picker'); onCreateIntentHandled?.(); } }, [createIntent, onCreateIntentHandled, initialComposeType]);
  const loadMore = async () => {
    if (!hasMore || paging.current || loading || refreshing) return;
    paging.current = true; setLoadingMore(true);
    const request = generation.current;
    try { const result = await api.listWallFeed(`${wallQuery(filters, page + 1)}&recommend=1&refreshToken=${encodeURIComponent(feedToken.current)}`, session.accessToken); if (request !== generation.current) return; setPosts(current => mergeWallPosts(current, result.items.map(item => ({ ...normalizeWallPost(item), recommendationBatchId: result.recommendation?.batchId })))); setPage(result.pagination.page); setHasMore(result.pagination.page < (result.pagination.pages || 0)); setError(''); }
    catch (reason) { if (request === generation.current) setError(reason instanceof Error ? reason.message : 'Could not load more notes.'); }
    finally { paging.current = false; setLoadingMore(false); }
  };
  const updatePost = useCallback((updated: WallPost) => { setPosts(current => updateWallPost(current, updated)); setCommentPost(current => current && (current.originalPostId || current.id) === (updated.originalPostId || updated.id) ? { ...updated, id: current.id } : current); }, []);
  const removePost = useCallback((id: string, authorId?: string) => setPosts(current => current.filter(post => (post.originalPostId || post.id) !== id && (!authorId || String((post.author || post.creator)?.id || (post.author || post.creator)?._id) !== authorId))), []);
  const editPostFromFeed = useCallback((post: WallPost) => { setEditPost(post); setEditText(post.text); }, []);
  const commentOnPost = useCallback((post: WallPost) => { setCommentPost(post); api.markWallViewed(post.originalPostId || post.id).catch(() => undefined); }, []);
  const toggle = useCallback((key: string) => setFilters(current => ({ ...current, selected: current.selected.includes(key) ? current.selected.filter(item => item !== key) : [...current.selected, key] })), []);
  const saveView = useCallback(async (next: 'feed' | 'grid') => { const previous = view; setView(next); try { await api.setWallView(next); } catch (reason) { setView(previous); Alert.alert('Could not save view', reason instanceof Error ? reason.message : 'Please retry.'); } }, [view]);
  const edit = async () => { if (!editPost || editing || !editText.trim()) return; setEditing(true); try { updatePost((await api.editFeedPost(editPost, editText.trim())).post); setEditPost(null); } catch (reason) { Alert.alert('Could not edit note', reason instanceof Error ? reason.message : 'Please retry.'); } finally { setEditing(false); } };
  const needButton = useCallback((item: typeof wallNeeds[number]) => { const selected = filters.selected.includes(item.key); return <Pressable accessibilityRole="button" accessibilityState={{ selected }} key={item.key} onPress={() => toggle(item.key)} style={styles.needItem}><LinearGradient colors={selected ? ['#304356', '#172431'] : ['#292B2D', '#101214']} style={[styles.needCircle, selected && styles.needSelected]}><Ionicons name={item.icon} size={22} color={selected ? colors.blue : '#E5E5E5'} />{item.key === 'right_now' && !activityError && (activity?.counts.right_now || 0) > 0 ? <WallRightNowDot active={screenActive} /> : null}</LinearGradient><Text numberOfLines={1} style={[styles.needLabel, selected && styles.activeText]}>{item.label}</Text></Pressable>; }, [filters.selected, activity, activityError, toggle, screenActive]);
  const header = useMemo(() => <>
    <View style={styles.wallHeader}><Text style={styles.wallTitle}>Wall</Text><View style={styles.spacer} /><Pressable accessibilityLabel="Search Wall" onPress={() => setSearchOpen(true)} style={styles.headerCircle}><Ionicons name="search-outline" size={21} color={colors.muted} /></Pressable><Pressable accessibilityLabel="Create a note" onPress={() => { loadActivity(); setNeedsPage('picker'); }} style={styles.headerCircle}><Ionicons name="add" size={22} color={colors.muted} /></Pressable></View>
    <Pressable accessibilityLabel="Choose Wall location" onPress={() => setLocationOpen(true)} style={styles.locationButton}><Ionicons name="earth" size={13} color={colors.blue} /><Text style={styles.locationLabel}>{filters.location || 'Worldwide'}</Text><Ionicons name="chevron-down" size={11} color={colors.faint} /></Pressable>
    <StoryPresenceRow onSeen={() => onNavigate('seen')} onOpenStory={setStoryGroup} onStatus={() => onNavigate('profile')} session={session} stories={stories} />
    <HintAnchor id="ask"><Pressable accessibilityRole="button" onPress={() => { loadActivity(); setNeedsPage('picker'); }} style={styles.inlineComposer}><Avatar size={30} user={session.user} /><Text style={styles.inlinePlaceholder}>What do you need today?</Text><View style={styles.composerPlus}><Ionicons name="add" color={colors.blue} size={18} /></View></Pressable></HintAnchor>
    <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>Explore needs</Text><Pressable onPress={() => { loadActivity(); setNeedsPage('explore'); }} hitSlop={10}><Text style={styles.allText}>All &#8250;</Text></Pressable></View>
    <HintAnchor id="wall"><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.needsRow}>{wallNeeds.slice(0, 6).map(needButton)}<Pressable onPress={() => { loadActivity(); setNeedsPage('explore'); }} style={styles.needItem}><View style={styles.needCircle}><Ionicons name="ellipsis-horizontal" color={colors.muted} size={22} /></View><Text style={styles.needLabel}>More</Text></Pressable></ScrollView></HintAnchor>
    {sawYou && sawYou.count > 0 ? <Pressable onPress={() => onNavigate('profile')} style={styles.sawYou}><Text style={styles.sawYouText}>{sawYou.count} saw you today &#8250;</Text></Pressable> : null}
    <View onLayout={event => { feedHeaderOffset.current = event.nativeEvent.layout.y; }} style={styles.feedHeader}><Text numberOfLines={1} style={styles.feedHeading}>{filters.selected.length ? [...wallNeeds, ...wallTopicOptions.filter(item => item.key !== 'meet_people')].filter(item => filters.selected.includes(item.key)).map(item => item.label).join(' \u00b7 ') : 'For you'}<Text style={styles.feedLocation}> ? {filters.location || 'Worldwide'}</Text></Text><View style={styles.viewSwitch}>{(['feed', 'grid'] as const).map(mode => <Pressable key={mode} accessibilityLabel={`${mode} view`} accessibilityState={{ selected: view === mode }} onPress={() => saveView(mode)} style={[styles.viewButton, view === mode && styles.viewActive]}><Ionicons name={mode === 'feed' ? 'list-outline' : 'grid-outline'} color={view === mode ? colors.text : colors.faint} size={16} /></Pressable>)}</View></View>
    {filters.q ? <Pressable onPress={() => setFilters(current => ({ ...current, q: '' }))}><Text style={styles.searchNotice}>Search: {filters.q} &#215;</Text></Pressable> : null}
    {loading ? <SkeletonRows count={3} /> : null}
  </>, [session, stories, filters, activity, activityError, sawYou, view, loading, onNavigate, loadActivity, needButton, saveView]);
  return <SafeAreaView style={styles.safe}><View style={styles.screen}><WallToast /><FlatList initialNumToRender={6} maxToRenderPerBatch={4} windowSize={7} ref={wallList} onViewableItemsChanged={onVisible} viewabilityConfig={viewability} key={view} numColumns={view === 'grid' ? 2 : 1} columnWrapperStyle={view === 'grid' ? styles.gridRow : undefined} contentContainerStyle={styles.list} data={loading ? [] : posts} keyExtractor={item => item.id} ListHeaderComponent={header} ListEmptyComponent={loading ? undefined : <ScreenState icon="easel-outline" title={error ? 'Wall could not load' : 'No notes here yet'} action={error ? 'Retry' : 'Clear filters'} message={error || 'Try another need or location, or share the first note.'} onPress={error ? load : () => setFilters(initialWallFilters)} />} ListFooterComponent={loadingMore ? <ActivityIndicator color={colors.blue} style={{ padding: 20 }} /> : posts.length && error ? <Pressable onPress={load}><Text style={styles.searchNotice}>{error} &#183; Retry</Text></Pressable> : undefined} onEndReached={() => { if (screenActive && !error) loadMore(); }} onEndReachedThreshold={.4} refreshControl={<RefreshControl onRefresh={() => { setRefreshing(true); load(); loadExtras(); loadActivity(); }} refreshing={refreshing} tintColor={colors.blue} />} renderItem={({ item }) => <WallPostCard active={screenActive && visiblePostIds.includes(item.id)} grid={view === 'grid'} onEdit={editPostFromFeed} onRemove={removePost} onComment={commentOnPost} post={item} session={session} updatePost={updatePost} />} />
    <Modal visible={searchOpen} animationType="slide" onRequestClose={() => setSearchOpen(false)}>{searchOpen ? <SearchScreen returnLabel="Wall" session={session} onClose={() => setSearchOpen(false)} /> : null}</Modal>
    <Modal visible={Boolean(editPost)} transparent animationType="slide" onRequestClose={() => { if (!editing) setEditPost(null); }}><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalBackdrop}><View style={styles.sheet}><Text style={styles.sheetTitle}>Edit note</Text><TextInput editable={!editing} multiline maxLength={2000} value={editText} onChangeText={setEditText} style={styles.composerInput} /><Pressable disabled={editing || !editText.trim()} onPress={edit} style={styles.publishButton}>{editing ? <ActivityIndicator /> : <Text style={styles.publishText}>Save changes</Text>}</Pressable><Pressable disabled={editing} onPress={() => setEditPost(null)}><Text style={styles.searchNotice}>Cancel</Text></Pressable></View></KeyboardAvoidingView></Modal>
    <WallLocationSheet visible={locationOpen} value={filters.location} onClose={() => setLocationOpen(false)} onSelect={place => setFilters(current => ({ ...current, location: place.label, scope: place.label ? 'custom' : 'worldwide' }))} /><StoryModal group={storyGroup} groups={stories} onClose={() => { setStoryGroup(null); loadExtras(); }} session={session} updatePost={updatePost} /><WallNeedsPage mode={needsPage} onClose={() => { if (needsPage === 'explore' && filters.selected.length) setReturnToFeed(true); setNeedsPage(null); }} onSelect={type => { setComposerText(''); setComposerType(type); setNeedsPage(null); setComposerOpen(true); }} onToggle={toggle} selected={filters.selected} activity={activity} loading={activityLoading} error={activityError} onRetry={loadActivity} location={filters.location} /><ComposerModal initialText={composerText} initialType={composerType} initialLocation={filters.location} onClose={() => { setComposerOpen(false); setNeedsPage('picker'); }} onCreated={() => { setComposerOpen(false); setFilters(initialWallFilters); load(); loadActivity(); }} session={session} visible={composerOpen} /><WallNoteScreen onClose={() => setCommentPost(null)} post={commentPost} session={session} updatePost={updatePost} onRemove={removePost} /><BottomNav compactProfile active="wall" avatar={session.user.avatar} name={session.user.name || session.user.username} onSelect={onNavigate} /></View></SafeAreaView>;
}
