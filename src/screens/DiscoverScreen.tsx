import { useNativeNavigation } from '../components/NativeNavigation';
import { SeenEye } from '../components/SeenEye';
import { useScreenActive } from '../components/RetainedTabs';
import { useSeenRecommendationTracking } from '../components/useSeenRecommendationTracking';
import { WorldViewerScreen } from './WorldViewerScreen';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Image, Modal, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather } from '@expo/vector-icons';
import Svg, { Circle, Ellipse } from 'react-native-svg';
import { BottomNav } from '../components/BottomNav';
import { Avatar } from '../components/Avatar';
import { ProfileSheet, SheetRow } from '../components/profile/ProfileSheets';
import { DiscoverStories } from '../components/DiscoverStories';
import { SearchScreen } from './SearchScreen';
import { PublicProfileScreen } from './PublicProfileScreen';
import { ChatModal } from './MessagesScreen';
import { api, resolveMediaUrl, WEB_BASE_URL } from '../services/api';
import { colors } from '../theme';
import { discoverFollowing, discoverId, discoverImages, discoverLive, discoverName, discoverReason, discoverUsername, uniqueDiscoverPeople } from '../utils/discoverPresentation';
import type { Conversation, DiscoverData, DiscoverPerson, MainTab, Session } from '../types';

function WorldMark() {
  return <Svg width={14} height={14} viewBox="0 0 24 24" accessibilityLabel="Has a World"><Circle cx={12} cy={12} r={4.5} stroke={colors.blue} strokeWidth={1.9} fill="none" /><Ellipse cx={12} cy={12} rx={10} ry={3.6} rotation={-18} origin="12,12" stroke={colors.blue} strokeWidth={1.9} fill="none" /></Svg>;
}
const PortraitCard = memo(function PortraitCard({ person, active, accessToken, onOpen, onActions }: { person: DiscoverPerson; active: boolean; accessToken: string; onOpen: (person: DiscoverPerson) => void; onActions: (person: DiscoverPerson) => void }) {
  useSeenRecommendationTracking({ id: discoverId(person), creator: { id: discoverId(person) }, category: person.category || person.creator?.category, recommendationBatchId: person.recommendationBatchId }, active, accessToken, 'profile');
  const [failed, setFailed] = useState(0);
  const images = useMemo(() => discoverImages(person), [person]), image = images[failed], imageKey = images.join('|');
  useEffect(() => setFailed(0), [imageKey]);
  const username = discoverUsername(person), world = person.world || person.featuredOffer, seen = person.featuredSeen || person.latestSeen;
  const members = world?.peopleCount ?? world?.memberCount ?? person.worldMembers ?? person.rankSignals?.worldMembers;
  const place = person.city || person.creator?.location?.city || person.location?.split(',')[0];
  const longPress = useRef(false);
  return <Pressable accessibilityRole="button" accessibilityLabel={`Open ${discoverName(person)}'s Discover story`} onPressIn={() => { longPress.current = false; }} onPress={() => { if (!longPress.current) onOpen(person); }} onLongPress={() => { longPress.current = true; onActions(person); }} delayLongPress={450} style={({ pressed }) => [s.card, pressed && { opacity: .8, transform: [{ scale: .98 }] }]}>
    {image ? <Image source={{ uri: resolveMediaUrl(image) }} onError={() => setFailed(index => index + 1)} style={StyleSheet.absoluteFill} resizeMode="cover" /> : <View style={s.portraitFallback}><Text style={s.initial}>{discoverName(person)[0]}</Text></View>}
    <LinearGradient locations={[0, .4, 1]} colors={['transparent', 'transparent', 'rgba(6,8,11,.94)']} style={StyleSheet.absoluteFill} />
    {discoverLive(person) ? <View accessibilityLabel="At seen" style={s.liveDot} /> : null}
    <View style={s.cardCopy}><View style={s.identity}><Text numberOfLines={1} style={s.cardName}>{username ? <><Text style={s.at}>@</Text>{username}</> : discoverName(person)}</Text>{world ? <WorldMark /> : null}</View>
      <Text numberOfLines={1} style={s.meta}>{[person.category || person.creator?.category, place].filter(Boolean).join(' · ')}</Text>
      <Text numberOfLines={1} style={s.reason}>{discoverReason(person)}</Text>
      {seen?.title ? <View style={s.doing}><SeenEye color={colors.muted} size={10} /><Text numberOfLines={1} style={s.doingText}>{seen.title}</Text></View> : world ? <Text numberOfLines={1} style={[s.doingText, { marginTop: 4 }]}>World{members != null ? ` · ${members.toLocaleString()} members` : ''}</Text> : null}
    </View>
  </Pressable>;
});
const emptyPeople: DiscoverPerson[] = [];
const emptyData: DiscoverData = { recommendations: [], following: [] };
const noop = () => {};
export function DiscoverScreen({ session, onNavigate }: { session: Session; onNavigate: (key: MainTab) => void }) {
  const { openAppLink, nativeDestination } = useNativeNavigation();
  const screenActive = useScreenActive();
  const [visibleIds, setVisibleIds] = useState<string[]>([]);
  const onVisible = useRef(({ viewableItems }: { viewableItems: { item: DiscoverPerson | null }[] }) => {
    const next = viewableItems.flatMap(({ item }) => item ? [discoverId(item)] : []);
    setVisibleIds(old => old.length === next.length && old.every((id, index) => id === next[index]) ? old : next);
  }).current;
  const viewability = useRef({ itemVisiblePercentThreshold: 50 }).current;
  const [viewWorldId, setViewWorldId] = useState('');
  const [data, setData] = useState<DiscoverData>(emptyData), [filter, setFilter] = useState('for_you'), [topic, setTopic] = useState('');
  const [loading, setLoading] = useState(true), [refreshing, setRefreshing] = useState(false), [more, setMore] = useState(false), [error, setError] = useState('');
  const [search, setSearch] = useState(false), [actions, setActions] = useState<DiscoverPerson | null>(null), [preview, setPreview] = useState(false), [busy, setBusy] = useState(false);
  const [storyPeople, setStoryPeople] = useState<DiscoverPerson[] | null>(null), [storyIndex, setStoryIndex] = useState(0);
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [profilePerson, setProfilePerson] = useState<DiscoverPerson | null>(null);
  const version = useRef(0), moreLock = useRef(false), list = useRef<FlatList<DiscoverPerson | null>>(null), refreshToken = useRef('');
  const load = useCallback(async (refresh = false) => {
    const current = ++version.current;
    moreLock.current = false; setMore(false); setError('');
    const requestToken = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    if (refresh) setRefreshing(true); else setLoading(true);
    try {
      const next = await api.discover(filter, session.accessToken, { topic, refreshToken: requestToken });
      if (version.current === current) { refreshToken.current = requestToken; setData(next); }
    } catch (cause) { if (version.current === current) setError(cause instanceof Error ? cause.message : 'Could not load Discover.'); }
    finally { if (version.current === current) { setLoading(false); setRefreshing(false); } }
  }, [filter, topic, session.accessToken]);
  useEffect(() => { setData(old => ({ ...old, recommendations: [], pagination: undefined })); list.current?.scrollToOffset({ offset: 0, animated: false }); void load(); return () => { version.current++; }; }, [load]);
  const loadMore = async () => {
    if (!screenActive || loading || refreshing || moreLock.current || !data.pagination?.hasMore || !data.pagination.nextCursor) return;
    const current = version.current; moreLock.current = true; setMore(true); setError('');
    try {
      const next = await api.discover(filter, session.accessToken, { topic, cursor: data.pagination.nextCursor, sessionId: data.pagination.sessionId, refreshToken: refreshToken.current });
      if (version.current === current) setData(old => ({ ...old, recommendations: uniqueDiscoverPeople([...old.recommendations, ...next.recommendations]), pagination: next.pagination }));
    } catch (cause) { if (version.current === current) setError(cause instanceof Error ? cause.message : 'Could not load more people.'); }
    finally { if (version.current === current) { moreLock.current = false; setMore(false); } }
  };
  const viewerId = String(session.user.id || session.user._id || '');
  const recommendations = useMemo(() => uniqueDiscoverPeople(data.recommendations || []).filter(person => discoverId(person) !== viewerId && !discoverFollowing(person)), [data.recommendations, viewerId]);
  const openRecommendation = useCallback((person: DiscoverPerson) => {
    const index = recommendations.findIndex(item => discoverId(item) === discoverId(person));
    if (index >= 0) { setStoryIndex(index); setStoryPeople(recommendations); }
  }, [recommendations]);
  const showPersonActions = useCallback((person: DiscoverPerson) => { setPreview(false); setActions(person); }, []);
  const following = useMemo(() => uniqueDiscoverPeople((data.following || []).filter(person => discoverId(person) !== viewerId && person.following !== false && person.isFollowing !== false)), [data.following, viewerId]);
  const followedIds = useMemo(() => new Set(following.map(discoverId)), [following]);
  const suggestions = useMemo(() => uniqueDiscoverPeople([...(data.following || []).filter(person => person.following === false || person.isFollowing === false), ...recommendations]).filter(person => !followedIds.has(discoverId(person)) && !discoverFollowing(person)).slice(0, 10), [data.following, recommendations, followedIds]);
  const strip = useMemo(() => [...following, ...suggestions], [following, suggestions]);
  const openWeb = async (path: string) => { const match = path.match(/(?:^|\/)world\/([^/?#]+)/); if (match) { setViewWorldId(decodeURIComponent(match[1])); return; } await openAppLink(path); };
  const openProfile = useCallback((person: DiscoverPerson) => { setStoryPeople(null); setProfilePerson(person); }, []);
  const openChat = (person: DiscoverPerson) => setConversation({ id: discoverId(person), participant: { ...person, id: discoverId(person), name: discoverName(person), username: discoverUsername(person) }, status: 'ACTIVE' });
  const openStories = useCallback((people: DiscoverPerson[], index: number) => { setStoryIndex(index); setStoryPeople(people); }, []);
  const invite = async () => { try { await Share.share({ message: `Join me on @seen ${WEB_BASE_URL}${session.user.username ? `/profile/${encodeURIComponent(session.user.username)}` : '/welcome'}` }); } catch { Alert.alert('Could not share invitation', 'Please try again.'); } };
  const runAction = async (action: 'follow' | 'hide') => {
    if (!actions || busy) return;
    setBusy(true);
    try {
      if (action === 'hide') { await api.hideDiscoverPerson(discoverId(actions)); setData(old => ({ ...old, recommendations: old.recommendations.filter(person => discoverId(person) !== discoverId(actions)) })); }
      else { await api.toggleFollow(discoverUsername(actions), session.accessToken); await load(true); }
      setActions(null);
    } catch (cause) { Alert.alert('Could not update Discover', cause instanceof Error ? cause.message : 'Please try again.'); }
    finally { setBusy(false); }
  };
  const local = data.localTonight, groups = local?.storyGroups || emptyPeople;
  const chips = useMemo(() => [{ id: 'for_you', label: 'For you' }, { id: 'nearby', label: 'Nearby' }, ...(data.topicChips || []).map(item => ({ ...item, id: `topic:${item.id}` }))], [data.topicChips]);
  const header = useMemo(() => <><View style={s.header}><Text style={s.title}>Discover</Text><View style={s.headerActions}><Pressable accessibilityLabel="Search" accessibilityRole="button" onPress={() => setSearch(true)} style={s.headerButton}><Feather name="search" size={20} color={colors.text} /></Pressable><Pressable accessibilityLabel="Find people" accessibilityRole="button" onPress={() => setSearch(true)} style={s.headerButton}><Feather name="user-plus" size={18} color={colors.text} /></Pressable></View></View>
    {strip.length ? <View><Text style={s.sectionLabel}>Following</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.followingRow}>{strip.map(person => {
      const isFollowed = followedIds.has(discoverId(person)), status = person.activeStatus || person.preview?.activeStatus, hasStories = Boolean(person.stories?.length || person.storyAvailable);
  return <Pressable key={discoverId(person)} accessibilityRole="button" accessibilityLabel={`${discoverName(person)}${hasStories ? ', view stories' : ', open profile'}`} onPress={() => isFollowed && hasStories ? openStories(following, following.indexOf(person)) : openProfile(person)} style={s.followingItem}>
        <View style={[s.storyRing, hasStories && s.unseenRing, hasStories && person.hasUnseenStory === false && s.seenRing]}><Avatar size={48} user={{ ...person, avatar: person.avatar || person.creator?.avatar }} />{discoverLive(person) ? <View style={s.presenceDot} /> : null}</View>
        <Text numberOfLines={1} style={s.followingName}>{discoverUsername(person) || discoverName(person).split(' ')[0]}</Text>
        {!isFollowed ? <Text style={s.followLabel}>Follow</Text> : status?.label ? <Text numberOfLines={1} style={[s.status, { color: status.color || (discoverLive(person) ? '#6ECF97' : colors.muted) }]}>{status.label}</Text> : null}
      </Pressable>;
    })}</ScrollView></View> : null}
    {local && groups.length ? <Pressable accessibilityRole="button" accessibilityLabel={`View ${local.city} stories`} onPress={() => openStories(groups, 0)} style={s.localCard}><View style={s.localAvatars}>{(local.avatars || groups).slice(0, 4).map((person, index) => <View key={discoverId(person)} style={{ marginLeft: index ? -17 : 0 }}><View style={s.localAvatar}><Avatar size={40} user={person} /></View></View>)}</View><View style={s.localCopy}><View style={s.localTitleRow}><View style={s.localDot} /><Text numberOfLines={1} style={s.localTitle}>{local.city} today</Text></View><Text style={s.localSubtitle}>{groups.reduce((sum, group) => sum + (group.stories?.length || 0), 0)} stories · last hours</Text></View><Feather name="chevron-right" size={18} color={colors.faint} /></Pressable> : null}
    <Text style={[s.sectionLabel, s.nextLabel]}>People worth seeing next</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filters}>{chips.map(chip => {
      const selected = chip.id.startsWith('topic:') ? topic === chip.id.slice(6) : !topic && filter === chip.id;
      return <Pressable key={chip.id} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => { if (chip.id.startsWith('topic:')) { setFilter('for_you'); setTopic(selected ? '' : chip.id.slice(6)); } else { setTopic(''); setFilter(chip.id); } }} style={[s.chip, selected && s.chipActive]}><Text style={[s.chipText, selected && s.chipTextActive]}>{chip.label}</Text></Pressable>;
    })}</ScrollView></>, [strip, followedIds, following, local, groups, chips, filter, topic, openStories, openProfile]);
  const items = useMemo<(DiscoverPerson | null)[]>(() => {
    const rows: (DiscoverPerson | null)[] = [...recommendations];
    if (rows.length > 1 && rows.length % 2 && !data.pagination?.hasMore) rows.push(null);
    return rows;
  }, [recommendations, data.pagination?.hasMore]);
  if (viewWorldId) return <><WorldViewerScreen id={viewWorldId} session={session} onClose={() => setViewWorldId('')} />{nativeDestination}</>;
  if (profilePerson) return <><PublicProfileScreen person={profilePerson} session={session} onClose={() => setProfilePerson(null)} onRelationshipChange={() => void load(true)} />{nativeDestination}</>;

  return <SafeAreaView style={s.safe}><View style={s.screen}><FlatList initialNumToRender={8} maxToRenderPerBatch={4} windowSize={7} ref={list} onViewableItemsChanged={onVisible} viewabilityConfig={viewability} data={items} numColumns={2} columnWrapperStyle={s.columns} contentContainerStyle={s.list} keyExtractor={item => item ? discoverId(item) : 'invite'} ListHeaderComponent={header} onEndReached={() => { if (!error) void loadMore(); }} onEndReachedThreshold={.5} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} tintColor={colors.blue} />} renderItem={({ item, index }) => item ? <PortraitCard active={screenActive && !search && !actions && !storyPeople && !conversation && visibleIds.includes(discoverId(item))} accessToken={session.accessToken} person={item} onOpen={openRecommendation} onActions={showPersonActions} /> : <Pressable accessibilityRole="button" onPress={invite} style={[s.card, s.invite]}><View style={s.invitePlus}><Feather name="plus" size={22} color={colors.blue} /></View><Text style={s.inviteTitle}>Invite a friend</Text><Text style={s.inviteText}>Discover grows with real{'\n'}people you know</Text></Pressable>}
    ListEmptyComponent={<View style={s.empty}>{loading ? <ActivityIndicator color={colors.blue} /> : <><SeenEye size={32} color={colors.blue} /><Text style={s.emptyTitle}>{error ? 'We could not load Discover' : 'No recommendations yet'}</Text><Text style={s.emptyCopy}>{error || 'You’re caught up for now. Refresh suggestions or search for people.'}</Text><Pressable onPress={() => void load(true)}><Text style={s.link}>Refresh suggestions</Text></Pressable><Pressable onPress={() => setSearch(true)}><Text style={s.link}>Search people</Text></Pressable></>}</View>}
    ListFooterComponent={more ? <ActivityIndicator color={colors.blue} style={s.footer} /> : error && items.length ? <View style={s.footer}><Text style={s.emptyCopy}>{error}</Text><Pressable onPress={() => data.pagination?.hasMore ? void loadMore() : void load(true)}><Text style={s.link}>Try again</Text></Pressable></View> : undefined} />
    <BottomNav compactProfile active="discover" avatar={session.user.avatar} name={session.user.name || session.user.username} onSelect={tab => { if (tab === 'discover') { list.current?.scrollToOffset({ offset: 0, animated: true }); void load(true); } else onNavigate(tab); }} />
    {actions ? <ProfileSheet title={`@${discoverUsername(actions) || discoverName(actions)}`} onClose={() => { if (!busy) setActions(null); }}>{busy ? <ActivityIndicator color={colors.blue} /> : null}{preview ? <><Text style={s.previewCopy}>{actions.preview?.happeningNow || actions.preview?.quote || discoverReason(actions)}</Text><SheetRow title="Open profile" onPress={() => { openProfile(actions); setActions(null); }} /></> : <><SheetRow disabled={busy || !discoverUsername(actions)} title={discoverFollowing(actions) ? 'Unfollow' : 'Follow'} onPress={() => void runAction('follow')} /><SheetRow disabled={busy} title="Message" onPress={() => { openChat(actions); setActions(null); }} />{actions.world || actions.featuredOffer ? <SheetRow title="View World" onPress={() => { const world = actions.world || actions.featuredOffer; void openWeb(world?.route || `/world/${encodeURIComponent(world?.id || '')}`); setActions(null); }} /> : null}<SheetRow title="Preview" onPress={() => setPreview(true)} /></>}<SheetRow disabled={busy} title="Not interested" onPress={() => void runAction('hide')} /></ProfileSheet> : null}
    {storyPeople ? <DiscoverStories people={storyPeople} initialPersonIndex={storyIndex} onMuted={(creatorId) => { setData(old => ({ ...old, following: old.following.filter(person => discoverId(person) !== creatorId), recommendations: old.recommendations.filter(person => discoverId(person) !== creatorId) })); void load(true); }} session={session} onClose={() => setStoryPeople(null)} onProfile={openProfile} onViewed={(id) => setData(old => ({ ...old, following: old.following.map(person => { const stories = person.stories?.map(story => story.id === id ? { ...story, viewed: true } : story); return { ...person, stories, hasUnseenStory: stories?.length ? stories.some(story => !story.viewed) : person.hasUnseenStory }; }) }))} /> : null}
    <ChatModal conversation={conversation} session={session} onClose={() => setConversation(null)} onRefresh={noop} /><Modal visible={search} animationType="slide" onRequestClose={() => setSearch(false)}>{search ? <SearchScreen session={session} onClose={() => setSearch(false)} /> : null}</Modal>
  </View>{nativeDestination}</SafeAreaView>;
}
const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg }, screen: { flex: 1 }, list: { paddingBottom: 8 },
  header: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 14, flexDirection: 'row', alignItems: 'center' }, title: { flex: 1, color: colors.text, fontSize: 29, fontWeight: '800', letterSpacing: -1 }, headerActions: { flexDirection: 'row', gap: 9 }, headerButton: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,.06)' },
  sectionLabel: { color: colors.muted, fontSize: 11.5, fontWeight: '700', marginHorizontal: 16, marginBottom: 6 }, followingRow: { paddingHorizontal: 16, gap: 10, paddingBottom: 2 }, followingItem: { width: 60, alignItems: 'center' }, storyRing: { width: 56, height: 56, padding: 2, borderWidth: 2, borderColor: 'rgba(255,255,255,.14)', borderRadius: 28, alignItems: 'center', justifyContent: 'center' }, unseenRing: { borderColor: colors.blue }, seenRing: { borderColor: 'rgba(255,255,255,.25)' }, followingName: { color: colors.muted, fontSize: 9, marginTop: 4, maxWidth: 60 }, status: { fontSize: 8.5, fontWeight: '600', marginTop: 1, maxWidth: 60 }, followLabel: { color: colors.blue, fontSize: 8.5, fontWeight: '700', marginTop: 1 }, presenceDot: { position: 'absolute', right: -1, bottom: 0, width: 12, height: 12, borderRadius: 6, backgroundColor: '#6ECF97', borderWidth: 2, borderColor: colors.bg },
  localCard: { marginHorizontal: 16, marginTop: 18, marginBottom: 4, borderRadius: 20, borderWidth: 1, borderColor: '#293440', backgroundColor: '#0F1215', padding: 12, flexDirection: 'row', gap: 10, alignItems: 'center', minHeight: 70 }, localAvatars: { flexDirection: 'row' }, localAvatar: { borderWidth: 1.5, borderColor: '#6B92B8', borderRadius: 25, padding: 2, backgroundColor: colors.bg }, localCopy: { flex: 1 }, localTitleRow: { flexDirection: 'row', gap: 7, alignItems: 'center' }, localTitle: { color: colors.text, fontWeight: '800', fontSize: 15, flexShrink: 1 }, localDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#E07A6B' }, localSubtitle: { color: colors.faint, fontSize: 11.5, marginTop: 6 },
  nextLabel: { marginTop: 14, marginBottom: 2 }, filters: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12, gap: 8 }, chip: { borderRadius: 99, borderWidth: 1, borderColor: colors.line, backgroundColor: '#171A1D', paddingHorizontal: 15, paddingVertical: 8 }, chipActive: { borderColor: '#F1F3F5', backgroundColor: '#F1F3F5' }, chipText: { color: colors.muted, fontSize: 12.5, fontWeight: '600' }, chipTextActive: { color: '#07090C' },
  columns: { paddingHorizontal: 10, gap: 14 }, card: { flex: 1, maxWidth: '50%', aspectRatio: 4 / 5, marginBottom: 14, borderRadius: 14, overflow: 'hidden', backgroundColor: colors.surface2, borderWidth: 1, borderColor: '#28303A' }, portraitFallback: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: '#18212C', alignItems: 'center', justifyContent: 'center' }, initial: { color: colors.blue, fontSize: 46, fontWeight: '700' }, cardCopy: { position: 'absolute', left: 10, right: 10, bottom: 9 }, identity: { flexDirection: 'row', alignItems: 'center', gap: 4 }, cardName: { color: colors.text, fontWeight: '800', fontSize: 15, letterSpacing: -.25, flexShrink: 1 }, at: { color: colors.blue }, meta: { color: colors.faint, fontSize: 10, marginTop: 2 }, reason: { color: '#BFE3FF', fontSize: 10.5, fontWeight: '600', marginTop: 5 }, doing: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4 }, doingText: { color: colors.muted, fontSize: 10, flexShrink: 1 }, liveDot: { position: 'absolute', top: 8, right: 8, width: 8, height: 8, borderRadius: 4, backgroundColor: '#6ECF97' },
  invite: { borderStyle: 'dashed', borderColor: '#385064', backgroundColor: '#0F1419', alignItems: 'center', justifyContent: 'center', padding: 10 }, invitePlus: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#202D37', alignItems: 'center', justifyContent: 'center', marginBottom: 12 }, inviteTitle: { color: colors.text, fontSize: 14, fontWeight: '800' }, inviteText: { textAlign: 'center', color: colors.muted, fontSize: 11.5, lineHeight: 17, marginTop: 9 },
  empty: { minHeight: 280, justifyContent: 'center', alignItems: 'center', padding: 30, gap: 14 }, emptyTitle: { color: colors.text, fontWeight: '700', fontSize: 16 }, emptyCopy: { color: colors.muted, fontSize: 12, textAlign: 'center', lineHeight: 18 }, link: { color: colors.blue, fontWeight: '700', fontSize: 12, padding: 10, textAlign: 'center' }, footer: { padding: 18 }, previewCopy: { color: colors.muted, fontSize: 14, lineHeight: 21, padding: 16 },
});
