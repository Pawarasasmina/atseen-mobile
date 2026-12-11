import { useNativeNavigation } from '../components/NativeNavigation';
import { SeenEye } from '../components/SeenEye';
import { COIN_IMAGE } from '../components/CoinIcon';
import { LinearGradient } from 'expo-linear-gradient';
import { OfficialSeenScreen } from './OfficialSeenScreen';
import { StatusEye } from '../components/StatusEye';
import { directorySearchHits, includeOfficialSeen } from '../utils/searchPresentation';
import { useEffect, useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import { ActivityIndicator, Alert, BackHandler, Image, Keyboard, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather, Ionicons } from '@expo/vector-icons';
import { VideoView, useVideoPlayer } from 'expo-video';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { PublicProfileScreen } from './PublicProfileScreen';
import { SearchNoteScreen } from './SearchNoteScreen';
import { storyRecipientBadge } from '../utils/storyShare';
import { ProfileStatusBadge } from '../components/ProfileStatusBadge';
import { filterSearchDefaults } from '../utils/searchPresentation';
import { Avatar } from '../components/Avatar';
import { SeenDetailsScreen } from './SeenDetailsScreen';
import { CommentsModal } from '../components/wall/CommentsModal';
import { WallPostCard } from '../components/wall/WallPostCard';
import { api, resolveMediaUrl } from '../services/api';
import { noteAvailability } from '../utils/noteAvailability';
import { chapterTitle, isPaidSeen, mergeSearchResults, normalizeSearch, searchSection, searchTabsFor } from '../utils/searchPresentation';
import type { SearchDefaults, SearchHit, SearchResults, SearchType } from '../services/searchTypes';
import type { Session, Seen, WallPost, DiscoverPerson } from '../types';
import { colors } from '../theme';
import { isSeenVideo, seenMediaSource } from '../utils/seenPresentation';

function SearchVideoCover({ uri, active }: { uri: string; active: boolean }) {
  const [muted, setMuted] = useState(true);
  const player = useVideoPlayer(uri, video => { video.muted = true; video.loop = true; });
  useEffect(() => { if (active) player.play(); else player.pause(); }, [active, player]);
  useEffect(() => { player.muted = muted; }, [muted, player]);
  return <View style={StyleSheet.absoluteFill}><VideoView style={StyleSheet.absoluteFill} player={player} contentFit="cover" nativeControls={false} />{active ? <Pressable accessibilityLabel={muted ? 'Unmute preview' : 'Mute preview'} onPress={() => setMuted(value => !value)} style={s.previewSound}><Feather name={muted ? 'volume-x' : 'volume-2'} color="#fff" size={12} /></Pressable> : null}</View>;
}
function SearchCover({ hit, active = false }: { hit: SearchHit; active?: boolean }) {
  const uri = resolveMediaUrl(seenMediaSource(hit.coverMedia || undefined) || hit.image || '');
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [uri]);
  if (!uri || failed) return <SeenEye size={24} color={colors.blue} />;
  if (isSeenVideo(hit.coverMedia || undefined)) return <SearchVideoCover uri={uri} active={active} />;
  return <Image source={{ uri }} style={StyleSheet.absoluteFill} onError={() => setFailed(true)} />;
}

function SearchPersonAvatar({ hit, size = 50, showIdentity = false }: { hit: SearchHit; size?: number; showIdentity?: boolean }) {
  const isOfficial = hit.type === 'official';
  const [statusPerson, setStatusPerson] = useState<(import('../types').User & { hasActiveStories?: boolean }) | null>(null);
  const username = hit.metadata?.username || hit.title.replace(/^@/, '');
  useEffect(() => {
    let cancelled = false; setStatusPerson(null);
    if (username && !isOfficial) void api.getPublicProfile(username).then(({ profile }) => {
      if (!cancelled && (!profile.ownerUserId || profile.ownerUserId === hit.id)) setStatusPerson(profile);
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [username, hit.id]);
  const badgePerson = statusPerson || { ...hit.metadata };
  const badge = storyRecipientBadge(badgePerson, false);
  const statusLabel = isOfficial ? 'Official' : badge?.label;
  return <View style={{ alignItems: 'center' }}>
    {isOfficial ? <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: colors.blue, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}><LinearGradient colors={['#16233A', '#090D16']} style={{ width: size - 5, height: size - 5, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' }}><StatusEye size={size * .42} color={colors.blue} /></LinearGradient></View> : <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 2.5, borderColor: statusPerson?.hasActiveStories === false ? 'rgba(255,255,255,.2)' : colors.blue, backgroundColor: '#0A0C0F', alignItems: 'center', justifyContent: 'center' }}><Avatar size={size - 7} user={{ name: hit.title, avatar: hit.image }} /><ProfileStatusBadge person={badgePerson} size={showIdentity ? 20 : 18} /></View>}
    {showIdentity ? <><View style={s.defaultIdentity}><Text numberOfLines={1} style={s.defaultName}>{hit.metadata?.username || hit.title.split(' ')[0]}</Text>{hit.verified ? <Ionicons name="checkmark-circle" size={10} color={colors.blue} /> : null}</View>{statusLabel ? <Text accessibilityLabel={`Status: ${statusLabel}`} numberOfLines={1} style={[s.status, { color: isOfficial ? colors.blue : badge?.kind === 'eye' ? '#6ECF97' : colors.muted }]}>{statusLabel}</Text> : null}</> : null}
  </View>;
}
function PersonRow({ hit, onOpen }: { hit: SearchHit; onOpen: () => void }) {
  const username = hit.metadata?.username;
  return <Pressable accessibilityRole="button" accessibilityLabel={`Open ${hit.title}`} onPress={onOpen} style={s.personRow}>
    <SearchPersonAvatar hit={hit} />
    <View style={s.rowCopy}><View style={s.identity}><Text numberOfLines={1} style={s.personTitle}>{hit.type === 'official' ? 'seen' : username ? <><Text style={s.at}>@</Text>{username}</> : hit.title}</Text>{hit.verified ? <Ionicons name="checkmark-circle" size={13} color={colors.blue} /> : null}</View><Text numberOfLines={1} style={s.secondary}>{[hit.subtitle || hit.title, hit.metadata?.profileCategory || hit.category].filter(Boolean).join(' · ') || hit.subtitle}</Text></View><Feather name="chevron-right" size={16} color={colors.faint} />
  </Pressable>;
}
function PaidRow({ hit, onOpen, world = false }: { hit: SearchHit; onOpen: () => void; world?: boolean }) {
  const price = hit.metadata?.price, creator = hit.metadata?.creator;
  return <Pressable accessibilityRole="button" accessibilityLabel={`Open ${hit.title}`} onPress={onOpen} style={s.paidRow}>
    <View style={s.paidThumb}><SearchCover hit={hit} /></View>
    <View style={s.rowCopy}><Text numberOfLines={2} style={s.resultTitle}>{hit.title}</Text><Text numberOfLines={2} style={s.secondary}>{[creator?.name?.split(' ')[0], hit.description || hit.subtitle].filter(Boolean).join(' · ')}</Text></View>
    <View style={s.price}>{hit.metadata?.unlocked ? <Feather name="check" size={15} color={colors.blue} /> : price ? <><Image source={COIN_IMAGE} style={s.coin} /><Text style={s.priceText}>{price.toLocaleString()}</Text></> : world && hit.metadata?.subscriptionPriceCents ? <Text style={s.priceText}>${(hit.metadata.subscriptionPriceCents / 100).toFixed(2)}/mo</Text> : <Feather name="chevron-right" size={16} color={colors.faint} />}</View>
  </Pressable>;
}
function SeenTile({ hit, onOpen, active, grid }: { hit: SearchHit; onOpen: () => void; active: boolean; grid: boolean }) {
  const chapters = hit.metadata?.chapters || [], creator = hit.metadata?.creator;
  return <View style={[s.seenTile, grid && s.gridTile]}><Pressable accessibilityRole="button" accessibilityLabel={`Open ${hit.title}`} onPress={onOpen} style={s.seenCover}><SearchCover hit={hit} active={active} />{isSeenVideo(hit.coverMedia || undefined) && (hit.coverMedia?.duration || hit.coverMedia?.durationSeconds) ? <Text style={s.duration}>▶ {Math.floor((hit.coverMedia.duration || hit.coverMedia.durationSeconds || 0) / 60)}:{String(Math.floor((hit.coverMedia.duration || hit.coverMedia.durationSeconds || 0) % 60)).padStart(2, '0')}</Text> : null}</Pressable>
    <Pressable accessibilityRole="button" onPress={onOpen}>{hit.category ? <Text numberOfLines={1} style={s.category}>{hit.category.toUpperCase()}</Text> : null}<Text numberOfLines={2} style={s.seenTitle}>{hit.title}</Text>
    <View style={s.chapters}>{chapters.slice(0, 2).map((chapter, index) => <View key={index} style={s.chapter}><Text style={s.chapterNumber}>{String(index + 1).padStart(2, '0')}</Text><Text numberOfLines={1} style={s.chapterText}>{chapterTitle(chapter)}</Text></View>)}</View>
    <View style={s.byline}><Avatar size={16} user={creator} /><Text numberOfLines={1} style={s.bylineText}>{creator?.name?.split(' ')[0] || 'Creator'} · {hit.metadata?.chapterCount ?? chapters.length} chapters</Text></View></Pressable>
  </View>;
}
function SeenResults({ items, preview, onOpen, suspended }: { items: SearchHit[]; preview: boolean; onOpen: (hit: SearchHit) => void; suspended: boolean }) {
  const [start, setStart] = useState(0);
  if (!preview) return <View style={s.seenGrid}>{items.map(hit => <SeenTile key={hit.id} hit={hit} onOpen={() => onOpen(hit)} active={false} grid />)}</View>;
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.seenStrip} style={s.stripBleed} scrollEventThrottle={100} onScroll={event => setStart(Math.floor(event.nativeEvent.contentOffset.x / 162))}>{items.slice(0, 8).map((hit, index) => <SeenTile key={hit.id} hit={hit} active={!suspended && index >= start && index < start + 3} grid={false} onOpen={() => onOpen(hit)} />)}</ScrollView>;
}
function SearchWallPost({ hit, session, onOpen, onRemove }: { hit: SearchHit; session: Session; onOpen: (hit: SearchHit) => void; onRemove: (id: string, authorId?: string) => void }) {
  const [post, setPost] = useState<WallPost | null>(null), [comments, setComments] = useState(false), [error, setError] = useState(''), [retry, setRetry] = useState(0);
  useEffect(() => {
    let cancelled = false;
    if (hit.route?.startsWith('/wall/notes/')) return;
    setError(''); api.getFeedPost(hit.id).then(result => { if (!cancelled) setPost(result.post); }).catch(cause => { if (!cancelled) setError(noteAvailability(cause).message); });
    return () => { cancelled = true; };
  }, [hit.id, hit.route, retry]);
  if (!post) return <View style={s.wallPreview}><View style={s.wallAuthor}><Avatar size={36} user={hit.metadata?.author} /><View style={s.rowCopy}><Text style={s.resultTitle}>@{hit.metadata?.author?.username || hit.metadata?.author?.name || 'User'}</Text><Text style={s.secondary}>{hit.category}</Text></View></View><Pressable onPress={() => onOpen(hit)}><Text style={s.wallText}>{hit.description || hit.title}</Text></Pressable>{error ? <Pressable onPress={() => setRetry(value => value + 1)}><Text style={s.link}>{error} · Retry</Text></Pressable> : !hit.route?.startsWith('/wall/notes/') ? <ActivityIndicator size="small" color={colors.blue} /> : null}</View>;
  return <Pressable accessibilityLabel="Open note" onPress={() => onOpen(hit)} style={s.wallCard}><WallPostCard searchPreview post={post} session={session} updatePost={setPost} onComment={() => setComments(true)} onRemove={onRemove} onEdit={() => onOpen(hit)} /><CommentsModal post={comments ? post : null} session={session} onClose={() => setComments(false)} updatePost={setPost} /></Pressable>;
}

export function SearchScreen({ session, onClose, returnLabel = 'Discover' }: { session: Session; onClose: () => void; returnLabel?: string }) {
  const { openAppLink, nativeDestination } = useNativeNavigation();
  const insets = useSafeAreaInsets();
  const defaultType: SearchType = returnLabel === 'Seen' ? 'seens' : returnLabel === 'Wall' ? 'wall_notes' : 'all';
  const [draft, setDraft] = useState(''), [query, setQuery] = useState(''), [type, setType] = useState<SearchType>(defaultType);
  const [defaults, setDefaults] = useState<SearchDefaults>({}), [results, setResults] = useState<SearchResults | null>(null);
  const [loading, setLoading] = useState(true), [error, setError] = useState(''), [retry, setRetry] = useState(0), [moreError, setMoreError] = useState('');
  const [selected, setSelected] = useState<Seen | null>(null), [more, setMore] = useState(false), [removed, setRemoved] = useState<Set<string>>(new Set());
  const version = useRef(0), moreLock = useRef(false), scroll = useRef<ComponentRef<typeof ScrollView>>(null), input = useRef<ComponentRef<typeof TextInput>>(null);
  const [official, setOfficial] = useState(false);
  const [profile, setProfile] = useState<DiscoverPerson | null>(null), [note, setNote] = useState<SearchHit | null>(null);
  const hasSearch = query.length >= 1;
  useEffect(() => { const timer = setTimeout(() => setQuery(normalizeSearch(draft)), 300); return () => clearTimeout(timer); }, [draft]);
  useEffect(() => {
    const current = ++version.current; setLoading(true); setError(''); setMoreError(''); setResults(null); setMore(false); moreLock.current = false; scroll.current?.scrollTo({ y: 0, animated: false });
    const task = async () => {
      if (query.length >= 2) {
        const data = await api.search(query, type);
        if (current !== version.current) return;
        if (type === 'people') data.items = includeOfficialSeen(data.items || [], query);
        else if (type === 'all') data.sections = { ...data.sections, people: { ...data.sections?.people, items: includeOfficialSeen(data.sections?.people?.items || [], query) } };
        setResults(data); return;
      }
      const [data, directory] = await Promise.all([api.searchDefaults(), api.searchMessagePeople(query)]);
      if (current !== version.current) return;
      const people = { items: includeOfficialSeen(directorySearchHits(directory.people || []), query), nextCursor: null };
      if (!query) setDefaults({ ...data, sections: { ...data.sections, people } });
      else { const filtered = filterSearchDefaults(data, query); setResults({ ...filtered, sections: { ...filtered.sections, people } }); }
    };
    task()
      .catch(cause => { if (current === version.current) setError(cause instanceof Error ? cause.message : 'Search could not load.'); })
      .finally(() => { if (current === version.current) setLoading(false); });
    return () => { version.current++; };
  }, [query, type, retry]);
  useEffect(() => { if (selected || profile || note || official) return; const listener = BackHandler.addEventListener('hardwareBackPress', () => { onClose(); return true; }); return () => listener.remove(); }, [onClose, selected, profile, note, official]);
  const searchFor = (value: string, selectedType: SearchType = defaultType) => { const normalized = normalizeSearch(value); setDraft(normalized); setQuery(normalized); setType(searchTabsFor(returnLabel).some(([key]) => key === selectedType) ? selectedType : defaultType); Keyboard.dismiss(); };
  const open = async (hit: SearchHit) => {
    Keyboard.dismiss();
    if (hit.type === 'official' || hit.metadata?.username === 'seen') { setOfficial(true); return; }
    if (hit.type === 'person' || hit.type === 'creator' || hit.type === 'fan' || hit.route?.startsWith('/profile/')) { setProfile({ id: hit.id, name: hit.title, avatar: hit.image, username: hit.metadata?.username || hit.route?.split('/profile/')[1], profileUrl: hit.route }); return; }
    if (hit.route?.startsWith('/wall/notes/') || hit.route?.startsWith('/posts/')) { setNote(hit); return; }
    if (hit.type === 'seen' || hit.type === 'experience') { setSelected({ id: hit.id, kind: hit.type === 'seen' ? 'SEEN' : 'EXPERIENCE' }); return; }
    if (!hit.route?.startsWith('/') || hit.route.startsWith('//')) return;
    try { await openAppLink(hit.route); } catch { Alert.alert('Could not open result', 'Please try again.'); }
  };
  const loadMore = async () => {
    if (!results?.nextCursor || moreLock.current || loading || !hasSearch) return;
    const current = version.current; moreLock.current = true; setMore(true); setMoreError('');
    try { const next = await api.search(query, type, results.nextCursor); if (current === version.current) setResults(old => mergeSearchResults(old, next)); }
    catch (cause) { if (current === version.current) setMoreError(cause instanceof Error ? cause.message : 'Could not load more.'); }
    finally { if (current === version.current) { moreLock.current = false; setMore(false); } }
  };
  const sectionFor = (section: SearchType) => type === 'all' || type === section ? searchSection(results, type, section) : null;
  const people = sectionFor('people'), seens = sectionFor('seens'), worlds = sectionFor('worlds'), wall = sectionFor('wall_notes');
  const paidSeens = (seens?.items || []).filter(isPaidSeen), freeSeens = (seens?.items || []).filter(hit => !isPaidSeen(hit));
  const wallItems = (wall?.items || []).filter(hit => !removed.has(hit.id) && !removed.has(`author:${hit.metadata?.author?.id}`));
  const prototypeLayout = returnLabel === 'Discover';
  const visibleTabs = searchTabsFor(returnLabel);
  const preview = type === 'all';
  const sectionHeading = (title: string, target?: SearchType) => <View style={s.sectionHeader}><Text style={s.heading}>{title}</Text>{preview && target ? <Pressable accessibilityRole="button" accessibilityLabel={`See all ${title}`} onPress={() => { setType(target); Keyboard.dismiss(); }} hitSlop={8}><Text style={s.seeAll}>See all ›</Text></Pressable> : null}</View>;
  const totalItems = (people?.items?.length || 0) + (seens?.items?.length || 0) + (returnLabel !== 'Discover' ? worlds?.items?.length || 0 : 0) + wallItems.length;
  const peopleResults = people?.items?.length ? <>{sectionHeading('People', 'people')}{people.items.slice(0, preview ? 4 : undefined).map(hit => <PersonRow key={hit.id} hit={hit} onOpen={() => void open(hit)} />)}</> : null;
  const paidResults = paidSeens.length ? <>{sectionHeading('Paid Seens')}{paidSeens.map(hit => <PaidRow key={hit.id} hit={hit} onOpen={() => void open(hit)} />)}</> : null;
  const seenResults = freeSeens.length ? <>{sectionHeading('Seen', 'seens')}<SeenResults items={freeSeens} preview={preview} suspended={Boolean(selected)} onOpen={hit => void open(hit)} /></> : null;
  const wallResults = wallItems.length ? <>{sectionHeading('Wall', 'wall_notes')}{wallItems.slice(0, preview ? 2 : undefined).map(hit => <SearchWallPost key={hit.id} hit={hit} session={session} onOpen={hit => void open(hit)} onRemove={(id, authorId) => setRemoved(old => new Set([...old, id, ...(authorId ? [`author:${authorId}`] : [])]))} />)}</> : null;
  const worldResults = !prototypeLayout && worlds?.items?.length ? <>{sectionHeading('Worlds', 'worlds')}{worlds.items.map(hit => <PaidRow key={hit.id} hit={hit} world onOpen={() => void open(hit)} />)}</> : null;
  if (official) return <><OfficialSeenScreen onClose={() => setOfficial(false)} />{nativeDestination}</>;
  if (profile) return <><PublicProfileScreen person={profile} session={session} onClose={() => setProfile(null)} />{nativeDestination}</>;
  if (note) return <><SearchNoteScreen hit={note} session={session} onClose={() => setNote(null)} />{nativeDestination}</>;
  return <View style={[s.safe, { paddingTop: insets.top, paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right }]}>
    <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={s.page}><View style={s.header}><Pressable accessibilityRole="button" accessibilityLabel={`Back to ${returnLabel}`} onPress={onClose} style={s.back}><Feather name="chevron-left" size={24} color={colors.text} /></Pressable><View style={s.field}><TextInput ref={input} autoFocus accessibilityLabel="Search people, Seens and Wall" placeholder="People, Seens, Wall" placeholderTextColor={colors.faint} value={draft} onChangeText={value => { setDraft(value); if (!value) setType(defaultType); }} maxLength={100} returnKeyType="search" autoCorrect={false} autoCapitalize="none" onSubmitEditing={() => searchFor(draft, type)} style={s.input} />{draft ? <Pressable accessibilityLabel="Clear search" hitSlop={10} onPress={() => { searchFor(''); input.current?.focus(); }}><Feather name="x" color={colors.muted} size={16} /></Pressable> : null}</View></View>
    {query ? <View style={s.tabsWrap}><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.tabs}>{visibleTabs.map(([key, label]) => <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: key === type }} onPress={() => { setType(key); Keyboard.dismiss(); }} style={[s.tab, key === type && s.activeTab]}><Text style={[s.tabText, key === type && s.activeTabText]}>{label}</Text></Pressable>)}</ScrollView></View> : null}
    <View style={s.content}>
      {loading ? <ActivityIndicator color={colors.blue} style={s.loader} /> : error ? <View style={s.notice}><Text style={s.muted}>{error}</Text><Pressable onPress={() => setRetry(value => value + 1)}><Text style={s.link}>Try again</Text></Pressable></View> : !query ? <>
        {defaultType === 'seens' ? <>{sectionHeading('Seen')}<SeenResults items={defaults.sections?.seens?.items || []} preview suspended={Boolean(selected)} onOpen={hit => void open(hit)} />{!defaults.sections?.seens?.items.length ? <Text style={s.muted}>Seens will appear here as they are published.</Text> : null}</> : null}
        {defaultType === 'wall_notes' ? <>{sectionHeading('Wall notes')}{(defaults.sections?.wall_notes?.items || []).map(hit => <SearchWallPost key={hit.id} hit={hit} session={session} onOpen={hit => void open(hit)} onRemove={(id, authorId) => setDefaults(current => ({ ...current, sections: { ...current.sections, wall_notes: { ...current.sections?.wall_notes, items: (current.sections?.wall_notes?.items || []).filter(item => item.id !== id && (!authorId || item.metadata?.author?.id !== authorId)) } } }))} />)}{!defaults.sections?.wall_notes?.items.length ? <Text style={s.muted}>Wall notes will appear here as they are posted.</Text> : null}</> : null}
        <Text style={s.defaultLabel}>PEOPLE</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.stripBleed} contentContainerStyle={s.defaultPeople}>{defaults.sections?.people?.items.map(person => <Pressable accessibilityRole="button" accessibilityLabel={`Open ${person.title}`} key={person.id} onPress={() => void open(person)} style={s.defaultPerson}><SearchPersonAvatar hit={person} size={64} showIdentity /></Pressable>)}</ScrollView>
        {!defaults.sections?.people?.items.length ? <Text style={s.muted}>People will appear here as they join.</Text> : null}<Text style={s.defaultLabel}>TRENDING</Text><View style={s.chips}>{defaults.trending?.map(trend => <Pressable key={trend.label} style={s.trendChip} onPress={() => searchFor(trend.label)}><Text style={s.trendText}>{trend.label}</Text></Pressable>)}</View><Text style={s.defaultLabel}>RECENT</Text><View style={s.recents}>{defaults.recent?.map((item, index) => <Pressable key={item.id} onPress={() => searchFor(item.query, item.selectedType)}><Text style={s.muted}>{index ? ' · ' : ''}{item.query}</Text></Pressable>)}</View>{!defaults.recent?.length ? <Text style={s.muted}>Your searches will appear here.</Text> : null}
      </> : <>
        {returnLabel === 'Wall' ? wallResults : null}
        {returnLabel === 'Seen' ? <>{paidResults}{seenResults}</> : null}
        {peopleResults}
        {returnLabel !== 'Seen' ? <>{paidResults}{seenResults}</> : null}
        {returnLabel !== 'Wall' ? wallResults : null}
        {worldResults}





        {!totalItems ? <View style={s.notice}><SeenEye size={34} color={colors.faint} /><Text style={s.emptyTitle}>No results for “{query}”</Text><Text style={s.muted}>Try a different name or category.</Text>{type !== 'all' ? <Pressable onPress={() => setType('all')}><Text style={s.link}>Search all</Text></Pressable> : null}</View> : null}
      </>}
      {moreError ? <Text style={s.muted}>{moreError}</Text> : null}{results?.nextCursor && !loading ? <Pressable disabled={more} style={s.notice} onPress={() => void loadMore()}>{more ? <ActivityIndicator color={colors.blue} /> : <Text style={s.link}>{moreError ? 'Try again' : 'Load more'}</Text>}</Pressable> : null}
    </View></ScrollView>
    <Modal visible={Boolean(selected)} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => setSelected(null)}>{selected ? <SafeAreaProvider><SeenDetailsScreen session={session} initialSeen={selected} onClose={() => setSelected(null)} onFeedUpdate={() => {}} /></SafeAreaProvider> : null}</Modal>
  {nativeDestination}</View>;
}

const s = StyleSheet.create({
  previewSound: { position: 'absolute', left: 7, bottom: 7, padding: 7, borderRadius: 16, backgroundColor: 'rgba(10,13,18,.6)' }, duration: { position: 'absolute', right: 7, bottom: 7, fontSize: 8.5, fontWeight: '800', color: '#fff', backgroundColor: 'rgba(10,13,18,.6)', borderRadius: 12, paddingHorizontal: 6, paddingVertical: 3 },
  page: { paddingBottom: 32 }, safe: { flex: 1, backgroundColor: colors.bg }, header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 22, paddingBottom: 8 }, back: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#1B1E21', alignItems: 'center', justifyContent: 'center' }, field: { flex: 1, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#59728C', backgroundColor: '#111419', borderRadius: 14, paddingHorizontal: 17 }, input: { flex: 1, minHeight: 46, color: colors.text, fontSize: 14 }, content: { paddingHorizontal: 20, paddingBottom: 32 },
  tabsWrap: { marginHorizontal: 20, borderBottomWidth: 1, borderBottomColor: colors.line }, tabs: { gap: 22 }, tab: { paddingTop: 8, paddingBottom: 10, borderBottomWidth: 2, borderBottomColor: 'transparent' }, activeTab: { borderBottomColor: '#fff' }, tabText: { color: colors.faint, fontSize: 14, fontWeight: '600' }, activeTabText: { color: '#fff', fontWeight: '700' },
  sectionHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 22, marginBottom: 6 }, heading: { color: colors.text, fontSize: 15, fontWeight: '700', letterSpacing: -.2 }, seeAll: { color: colors.muted, fontSize: 12.5 }, personRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10 }, rowCopy: { flex: 1, minWidth: 0, gap: 4 }, identity: { flexDirection: 'row', gap: 4, alignItems: 'center' }, personTitle: { color: colors.text, fontSize: 15, fontWeight: '600', flexShrink: 1 }, at: { color: colors.blue }, secondary: { color: colors.faint, fontSize: 12.5, lineHeight: 20 }, statusBadge: { position: 'absolute', right: -2, bottom: -2, borderRadius: 10, backgroundColor: colors.bg, borderWidth: 1, borderColor: '#425A70', width: 18, height: 18, justifyContent: 'center', alignItems: 'center' }, statusEmoji: { fontSize: 9 },
  paidRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10 }, paidThumb: { width: 44, height: 44, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' }, resultTitle: { color: colors.text, fontSize: 15, fontWeight: '600' }, price: { flexDirection: 'row', alignItems: 'center', gap: 4 }, coin: { width: 12, height: 12 }, priceText: { color: colors.blue, fontSize: 11, fontWeight: '700' },
  stripBleed: { marginHorizontal: -20 }, seenStrip: { paddingHorizontal: 20, gap: 12, paddingTop: 4, paddingBottom: 6, alignItems: 'flex-start' }, seenTile: { width: 150 }, gridTile: { width: '48%' }, seenGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 22, paddingTop: 8 }, seenCover: { aspectRatio: 4 / 5, borderRadius: 14, overflow: 'hidden', backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' }, category: { fontSize: 9, fontWeight: '800', letterSpacing: 1.2, color: '#80A7D1', marginTop: 10 }, seenTitle: { color: colors.text, fontSize: 13.5, fontWeight: '700', lineHeight: 17, marginTop: 4, letterSpacing: -.2 }, chapters: { marginTop: 7 }, chapter: { flexDirection: 'row', gap: 6, alignItems: 'center', marginBottom: 2 }, chapterNumber: { fontSize: 9.5, color: colors.blue, fontWeight: '700' }, chapterText: { fontSize: 11, color: colors.muted, flex: 1 }, byline: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 }, bylineText: { color: colors.faint, fontSize: 10.5, flex: 1 },
  wallCard: { marginHorizontal: -20 }, wallPreview: { paddingVertical: 16, borderBottomColor: colors.line, borderBottomWidth: 1 }, wallAuthor: { flexDirection: 'row', gap: 12, alignItems: 'center' }, wallText: { color: colors.text, fontSize: 14, lineHeight: 24, marginLeft: 48, marginTop: 8 },
  defaultLabel: { fontSize: 11, letterSpacing: 1.5, fontWeight: '700', color: colors.faint, marginTop: 18, marginBottom: 12 }, defaultPeople: { paddingHorizontal: 20, gap: 20, paddingTop: 8, paddingBottom: 4 }, defaultPerson: { width: 64, alignItems: 'center' }, defaultIdentity: { maxWidth: 74, flexDirection: 'row', gap: 2, marginTop: 7, alignItems: 'center' }, defaultName: { color: colors.muted, fontSize: 9, flexShrink: 1 }, status: { maxWidth: 74, color: colors.blue, fontSize: 8.5, lineHeight: 12, fontWeight: '700', marginTop: 1 }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, trendChip: { borderRadius: 24, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14, paddingVertical: 9, backgroundColor: '#15191E' }, trendText: { color: colors.muted, fontSize: 12 }, recents: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 8 }, muted: { color: colors.faint, fontSize: 13, lineHeight: 20 }, loader: { marginVertical: 44 }, notice: { paddingVertical: 44, alignItems: 'center', gap: 12 }, link: { color: colors.blue, fontSize: 12, paddingVertical: 8 }, emptyTitle: { color: colors.text, fontSize: 15, fontWeight: '700', textAlign: 'center' },
});
