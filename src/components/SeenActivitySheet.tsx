import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, FlatList, Image, Linking, Modal, Platform, Pressable, RefreshControl, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';
import { api, resolveMediaUrl, WEB_BASE_URL } from '../services/api';
import type { ActivityDirection, ActivityItem, ActivityResult, ActivityLedgerEntry } from '../services/activityTypes';
import type { Session, User } from '../types';
import { activityAmount, mergeActivity } from '../utils/activityPresentation';
import { relativeTime } from '../utils/format';
import { PublicProfileScreen } from '../screens/PublicProfileScreen';
import { WorldViewerScreen } from '../screens/WorldViewerScreen';
import { SeenDetailsScreen } from '../screens/SeenDetailsScreen';
import { WallNoteScreen } from '../screens/WallNoteScreen';
import { WalletScreen } from './settings/WalletScreen';
import { ConnectionsSheet } from './profile/ProfileSheets';
import { DiscoverStories } from './DiscoverStories';

const FILTERS = ['All', 'Mentions', 'Support', 'Saves', 'Comments', 'Follows'];
const personName = (person: User) => person.name || person.displayName || person.username || 'Someone';
function FollowAction({ username, onError }: { username: string; onError: (message: string) => void }) {
  const [following, setFollowing] = useState<boolean | null>(null), [busy, setBusy] = useState(false);
  const lock = useRef(false);
  useEffect(() => { let alive = true; api.getPublicProfile(username).then(result => { if (alive) setFollowing(Boolean(result.viewerRelationship?.following)); }).catch(() => {}); return () => { alive = false; }; }, [username]);
  return <Pressable disabled={busy} style={s.action} onPress={async () => {
    if (lock.current) return; lock.current = true; setBusy(true);
    try { const current = following ?? Boolean((await api.getPublicProfile(username)).viewerRelationship?.following); if (current) { setFollowing(true); return; } const result = await api.toggleFollow(username); setFollowing(Boolean(result.relationship.active)); }
    catch (failure) { onError(failure instanceof Error ? failure.message : 'Could not follow.'); }
    finally { lock.current = false; setBusy(false); }
  }}><Text style={s.actionText}>{busy ? '…' : following ? 'Following' : 'Follow back'}</Text></Pressable>;
}
function Avatar({ person, small = false }: { person?: User | null; small?: boolean }) {
  const uri = person?.avatar || person?.avatarUrl;
  return uri ? <Image source={{ uri: resolveMediaUrl(uri) }} style={small ? s.smallAvatar : s.avatar} /> : <View style={[small ? s.smallAvatar : s.avatar, s.avatarFallback]}><Feather name="user" size={small ? 12 : 19} color="#727780" /></View>;
}
function Summary({ people, count, sent, onPress }: { people: User[]; count: number; sent?: boolean; onPress?: () => void }) {
  const names = people.slice(0, 2).map(person => personName(person).split(' ')[0]).join(count > 2 ? ', ' : ' and ');
  return <Pressable disabled={!onPress} onPress={onPress} style={s.row}><View style={s.stack}>{people.slice(0, 3).map((person, i) => <View key={person.id || person.username || i} style={{ marginLeft: i ? -9 : 0 }}><Avatar person={person} small /></View>)}</View><View style={s.copy}><Text style={s.text}>{sent ? 'You said “I see you” — ' : ''}<Text style={s.bold}>{names}</Text>{count > 2 ? ` and ${count - 2} more` : ''}{sent ? '' : ' said “I see you”'}</Text><Text style={s.time}>{sent ? 'they see it in their activity' : 'today'} · {count}</Text></View>{onPress ? <Feather name="chevron-right" color="#727780" size={15} /> : null}</Pressable>;
}

export function SeenActivitySheet({ session, visible, onClose }: { session: Session; visible: boolean; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [direction, setDirection] = useState<ActivityDirection>('received'), [filter, setFilter] = useState('all');
  const [ledger, setLedger] = useState<ActivityLedgerEntry[]>([]), [ledgerMore, setLedgerMore] = useState(false);
  const [data, setData] = useState<ActivityResult>({}), [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false), [refreshing, setRefreshing] = useState(false), [more, setMore] = useState(false), [error, setError] = useState('');
  const [intro, setIntro] = useState(true), [seenBy, setSeenBy] = useState(false), [person, setPerson] = useState<User | null>(null);
  const [target, setTarget] = useState<{ type: string; id: string } | null>(null), [wallet, setWallet] = useState(false), [balance, setBalance] = useState<number | null>(null);
  const [walletRate, setWalletRate] = useState(10);
  const [actionBusy, setActionBusy] = useState('');
  const [story, setStory] = useState<import('../types').DiscoverStory | null>(null), [chat, setChat] = useState<import('../types').Conversation | null>(null);
  const [ledgerError, setLedgerError] = useState('');
  const revision = useRef(0), locked = useRef(false), controller = useRef<AbortController | null>(null), currentPage = useRef(1);
  const list = useRef<FlatList<ActivityItem>>(null);
  const account = String(session.user.id || session.user._id || '');
  useEffect(() => { setIntro(true); const key = `activity_intro_${account}`; let alive = true; (Platform.OS === 'web' ? Promise.resolve(globalThis.localStorage?.getItem(key)) : SecureStore.getItemAsync(key)).then(value => { if (alive) setIntro(value !== '1'); }).catch(() => {}); return () => { alive = false; }; }, [account]);
  const dismiss = () => { setIntro(false); const key = `activity_intro_${account}`; if (Platform.OS === 'web') { try { globalThis.localStorage?.setItem(key, '1'); } catch {} } else void SecureStore.setItemAsync(key, '1').catch(() => {}); };
  const load = useCallback(async (next = 1, mode: 'initial' | 'refresh' | 'more' | 'quiet' = 'initial') => {
    if (locked.current) return;
    locked.current = true; const version = revision.current; const abort = new AbortController(); controller.current = abort;
    if (mode !== 'quiet') setError(''); setLoading(mode === 'initial'); setRefreshing(mode === 'refresh'); setMore(mode === 'more');
    void Promise.all(Array.from({ length: next }, (_, index) => api.getActivityLedger(index + 1, abort.signal))).then(results => { if (version === revision.current) { setLedger(results.flatMap(result => result.items || [])); setLedgerMore(Number(results[0]?.pagination?.pages || 0) > next); setLedgerError(''); } }).catch(failure => { if (version === revision.current && !abort.signal.aborted) setLedgerError(failure instanceof Error ? failure.message : 'Could not load wallet activity.'); });
    try {
      const result = await api.getSeenActivity(session.accessToken, direction, filter, next, abort.signal);
      if (version !== revision.current) return;
      // The API returns a cumulative page; appending would duplicate earlier rows.
      setData(result); setPage(next); currentPage.current = next;
      if (direction === 'received' && result.unreadCount) void api.acknowledgeAllActivity().catch(() => {});
    } catch (failure) { if (version === revision.current && !abort.signal.aborted) setError(failure instanceof Error ? failure.message : 'Could not load activity.'); }
    finally { if (version === revision.current) { locked.current = false; setLoading(false); setRefreshing(false); setMore(false); } }
  }, [session.accessToken, direction, filter]);
  useEffect(() => {
    revision.current++; locked.current = false; setData({}); setLedger([]); setLedgerMore(false); setLedgerError(''); setPage(1); currentPage.current = 1; list.current?.scrollToOffset({ offset: 0, animated: false });
    if (!visible) return;
    void load();
    const timer = setInterval(() => { if (AppState.currentState === 'active') void load(currentPage.current, 'quiet'); }, 5000);
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') void load(currentPage.current, 'quiet'); });
    return () => { revision.current++; controller.current?.abort(); clearInterval(timer); subscription.remove(); locked.current = false; };
  }, [visible, load]);
  useEffect(() => { if (!visible) return; let alive = true; api.getWallet().then(result => { if (alive) { setBalance(result.wallet.balance); setWalletRate(result.wallet.starsPerUsd || 10); } }).catch(() => {}); return () => { alive = false; }; }, [visible, filter]);
  const openWeb = async (path: string) => { try { await Linking.openURL(`${WEB_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`); } catch { setError('Could not open this activity. Please try again.'); } };
  const open = async (item: ActivityItem) => {
    const route = item.route || item.actionPath || '';
    const messageUser = /^\/(?:fan\/)?messages\?/.test(route) ? new URLSearchParams(route.split('?')[1]).get('with') : null;
    if (messageUser) {
      try { const result = await api.listConversations(); const conversation = result.conversations.find(row => String(row.participant.id || row.participant._id) === messageUser); setChat(conversation || { id: messageUser, participant: { ...(item.relatedCreator || item.actor || {}), id: messageUser } }); }
      catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not open conversation.'); }
      return;
    }
    const storyId = route.match(/^\/stories\/([^?/#]+)/)?.[1] || (item.target?.type === 'STORY' ? item.target.id : null);
    if (storyId) { try { setStory((await api.getActivityStory(storyId)).story); } catch (failure) { setError(failure instanceof Error ? failure.message : 'This story is unavailable.'); } return; }
    const match = route.match(/^\/(?:fan\/)?(seen|world|posts|profile)\/([^?/#]+)/);
    if (match) { const id = decodeURIComponent(match[2]); if (match[1] === 'profile') setPerson({ username: id }); else setTarget({ type: match[1] === 'posts' ? 'WALL_POST' : match[1].toUpperCase(), id }); }
    else if (/^\/wallet/.test(route) || /renewal_(low_balance|failed)/.test(item.type || '')) setWallet(true);
    else if (route) await openWeb(route.replace(/^\/fan\//, '/'));
    else if (item.target?.id) setTarget({ type: item.target.type || 'SEEN', id: item.target.id });
    else if (item.relatedCreator || item.actor) setPerson(item.relatedCreator || item.actor || null);
  };
  const rows = mergeActivity(data.items || data.activity || [], ledger, direction, filter);
  const sentPeople = direction === 'sent' && filter === 'all' ? [...new Map(rows.filter(item => item.type === 'profile_seen').flatMap(item => { const actor = item.relatedCreator || item.actor; return actor ? [[actor.id || actor.username, actor] as const] : []; })).values()] : [];
  const today = direction === 'received' && filter === 'all' ? data.todaySeen : null;
  const now = new Date(), start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const items = rows.filter(item => !(direction === 'received' && (['profile_view', 'profile_viewed'].includes(item.type || '') || /\bsaw you\s*[.!]?$/i.test(item.title || item.description || '')))).filter(item => !(sentPeople.length && item.type === 'profile_seen')).filter(item => !(today?.count && ['profile_seen', 'profile_seen_group'].includes(item.type || '') && new Date(item.createdAt || '').getTime() >= start));
  return <Modal visible={visible} animationType="slide" onRequestClose={onClose}><SafeAreaView edges={['left', 'right', 'bottom']} style={s.screen}>
    <View style={[s.header, { paddingTop: Math.max(insets.top, Platform.OS === 'android' ? StatusBar.currentHeight || 0 : 0) + 12 }]}><Pressable accessibilityLabel="Back" onPress={onClose} style={s.back}><Feather name="chevron-left" size={26} color="#F2F3F5" /></Pressable>{intro ? <><Text numberOfLines={1} style={s.intro}>Reactions, people and earnings — everything that found you</Text><Pressable accessibilityLabel="Dismiss activity introduction" hitSlop={8} onPress={dismiss}><Feather name="x" size={12} color="#727780" /></Pressable></> : null}</View>
    <View style={s.segment}>{(['received', 'sent'] as const).map(value => <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: direction === value }} onPress={() => { setDirection(value); setFilter('all'); }} style={[s.segmentTab, direction === value && s.segmentOn]}><Text style={[s.segmentText, direction === value && s.selectedText]}>{value === 'received' ? 'Received' : 'Sent'}</Text></Pressable>)}</View>
    <Text style={s.help}>{direction === 'received' ? 'What reached you — others did this' : 'What you did — this is what they receive'}</Text>
    <View><FlatList horizontal showsHorizontalScrollIndicator={false} data={[...FILTERS, direction === 'received' ? 'Earnings' : 'Purchases']} keyExtractor={item => item} contentContainerStyle={s.filters} renderItem={({ item }) => <Pressable accessibilityRole="button" accessibilityState={{ selected: filter === item.toLowerCase() }} onPress={() => setFilter(item.toLowerCase())} style={[s.chip, filter === item.toLowerCase() && s.chipOn]}><Text style={[s.chipText, filter === item.toLowerCase() && s.chipTextOn]}>{item}</Text></Pressable>} /></View>
    {filter === 'earnings' && direction === 'received' ? <Pressable onPress={() => setWallet(true)} style={s.wallet}><Feather name="circle" size={20} color="#9CCBFF" /><View style={s.copy}><Text style={s.bold}>{balance === null ? 'Your wallet' : `${balance.toLocaleString()} Coins`}</Text><Text style={s.time}>Wallet</Text></View><Feather name="chevron-right" size={18} color="#9CCBFF" /></Pressable> : null}
    {loading ? <ActivityIndicator color="#9CCBFF" style={s.state} /> : <FlatList ref={list} data={items} keyExtractor={item => item.id} contentContainerStyle={s.list} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load(currentPage.current, 'refresh')} tintColor="#9CCBFF" />} ListHeaderComponent={<>{today?.count ? <Summary people={today.people} count={today.count} onPress={() => setSeenBy(true)} /> : null}{sentPeople.length ? <Summary sent people={sentPeople} count={sentPeople.length} /> : null}</>} ListEmptyComponent={!error && !ledgerError && !today?.count && !sentPeople.length ? <View style={s.state}><Text style={s.emptyTitle}>Nothing here yet</Text><Text style={s.emptyCopy}>{direction === 'sent' ? 'Your actions will appear here.' : 'Reactions, people and earnings will appear here.'}</Text></View> : undefined} ListFooterComponent={<>{error || ledgerError ? <Pressable onPress={() => void load(page, 'refresh')} style={s.state}><Text style={s.emptyCopy}>{error || ledgerError}</Text><Text style={s.link}>Try again</Text></Pressable> : null}{more ? <ActivityIndicator color="#9CCBFF" style={s.state} /> : (data.pageInfo?.hasMore || ledgerMore) ? <Pressable onPress={() => void load(page + 1, 'more')} style={s.state}><Text style={s.link}>Load more</Text></Pressable> : null}</>} renderItem={({ item }) => {
      const actor = item.relatedCreator || item.actor, image = item.metadata?.imageUrl || item.target?.imageUrl || item.relatedContent?.thumbnailUrl;
      const preview = item.preview || item.target?.preview || item.relatedContent?.title, title = item.title || item.description || 'Activity', username = actor?.username || '';
      const follow = direction === 'received' && /follow/.test(item.type || '') && username;
      return <Pressable onPress={() => void open(item)} style={s.row}><Pressable accessibilityLabel={`Open ${actor ? personName(actor) : 'profile'}`} disabled={!actor} onPress={() => setPerson(actor || null)}><Avatar person={actor} /></Pressable><View style={s.copy}><Text style={s.text}>{title.split(/(@[\w.-]+)/g).map((piece, i) => <Text key={i} style={piece.startsWith('@') ? s.bold : undefined}>{piece}</Text>)}</Text>{preview ? <Text numberOfLines={1} style={s.preview}>“{preview}”</Text> : null}<Text style={s.time}>{relativeTime(item.createdAt)}</Text></View><View style={s.right}>
      {follow ? <FollowAction username={username} onError={setError} /> : null}
      {item.metadata?.canAnswer ? <Pressable onPress={() => void open(item)} style={s.action}><Text style={s.actionText}>Answer</Text></Pressable> : null}
      {item.metadata?.refundCoins ? <Text style={s.amount}>{item.metadata.refundCoins} coins</Text> : null}
      {/renewal_(low_balance|failed)/.test(item.type || '') ? <Pressable onPress={() => setWallet(true)} style={s.action}><Text style={s.actionText}>Top up</Text></Pressable> : null}
      {activityAmount(item, walletRate) ? <Text style={s.amount}>{activityAmount(item, walletRate)}</Text> : null}
      {item.metadata?.giftImageUrl ? <Image source={{ uri: resolveMediaUrl(item.metadata.giftImageUrl) }} style={s.gift} /> : image ? <Image source={{ uri: resolveMediaUrl(image) }} style={s.thumbnail} /> : /WORLD/i.test(item.target?.type || '') ? <View style={[s.thumbnail, s.tile]}><Text style={{ fontSize: 25 }}>🪐</Text></View> : preview && /POST|NOTE|COMMENT/i.test(item.target?.type || '') ? <View style={[s.thumbnail, s.tile]}><Text numberOfLines={6} style={s.note}>{preview}</Text></View> : null}
      {item.canAcknowledge && direction === 'received' && !follow && !item.target?.id && !item.metadata?.giftImageUrl && !item.metadata?.canAnswer && !item.metadata?.refundCoins ? <Pressable accessibilityLabel="Acknowledge activity" disabled={item.acknowledged || Boolean(actionBusy)} onPress={async () => { setActionBusy(item.id); try { await api.acknowledgeActivity(item.id); setData(old => { const update = (values?: ActivityItem[]) => values?.map(row => row.id === item.id ? { ...row, acknowledged: true } : row); return { ...old, items: update(old.items), activity: update(old.activity) }; }); } catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not acknowledge activity.'); } finally { setActionBusy(''); } }}><Text style={s.link}>{item.acknowledged ? 'Seen ✓' : '◉'}</Text></Pressable> : null}
      </View></Pressable>;
    }} />}
    {seenBy ? <ConnectionsSheet type="seen-by" onClose={() => setSeenBy(false)} onOpen={user => { setSeenBy(false); setPerson(user); }} /> : null}
    {story ? <DiscoverStories people={[{ ...story.owner, stories: [story] }]} initialPersonIndex={0} session={session} onClose={() => setStory(null)} onProfile={setPerson} onViewed={() => {}} /> : null}
    {chat ? <ActivityChat conversation={chat} session={session} onClose={() => setChat(null)} /> : null}
    {person ? <Modal animationType="slide" onRequestClose={() => setPerson(null)}><PublicProfileScreen person={person} session={session} onClose={() => setPerson(null)} /></Modal> : null}
    {target && /WORLD/.test(target.type) ? <Modal animationType="slide" onRequestClose={() => setTarget(null)}><WorldViewerScreen id={target.id} session={session} onClose={() => setTarget(null)} /></Modal> : target && /SEEN|EXPERIENCE/.test(target.type) ? <Modal animationType="slide" onRequestClose={() => setTarget(null)}><SeenDetailsScreen initialSeen={{ id: target.id, kind: 'SEEN' }} session={session} onClose={() => setTarget(null)} onFeedUpdate={() => {}} /></Modal> : target && /POST|NOTE/.test(target.type) ? <WallNoteScreen post={{ id: target.id } as import('../types').WallPost} session={session} onClose={() => setTarget(null)} updatePost={() => {}} onRemove={() => setTarget(null)} /> : null}
    {wallet ? <WalletScreen profile={session.user as import('../types').UnifiedProfile['profile']} onClose={() => setWallet(false)} onSaved={() => void load(currentPage.current, 'quiet')} openWeb={path => void openWeb(path)} /> : null}
  </SafeAreaView></Modal>;
}
function ActivityChat({ conversation, session, onClose }: { conversation: import('../types').Conversation; session: Session; onClose: () => void }) {
  const { ChatModal } = require('../screens/MessagesScreen') as typeof import('../screens/MessagesScreen');
  return <ChatModal conversation={conversation} session={session} onClose={onClose} onRefresh={() => {}} />;
}
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0A0C0F' }, header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 22, paddingBottom: 22 }, back: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#1B1E21', alignItems: 'center', justifyContent: 'center' }, intro: { flex: 1, fontSize: 9, color: '#727780' },
  segment: { flexDirection: 'row', marginHorizontal: 22, padding: 3, borderWidth: 1, borderColor: '#262A30', backgroundColor: '#111418', borderRadius: 14, height: 46 }, segmentTab: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 10 }, segmentOn: { backgroundColor: '#272B31' }, segmentText: { fontSize: 13, fontWeight: '700', color: '#727780' }, selectedText: { color: '#F2F3F5' }, help: { textAlign: 'center', color: '#727780', fontSize: 10, marginTop: 10 }, filters: { gap: 8, paddingHorizontal: 22, paddingTop: 12, paddingBottom: 20 }, chip: { borderRadius: 22, paddingHorizontal: 15, height: 36, justifyContent: 'center', backgroundColor: '#191C1F', borderWidth: 1, borderColor: '#272A2E' }, chipOn: { backgroundColor: '#F2F3F5', borderColor: '#F2F3F5' }, chipText: { color: '#B6B9BF', fontSize: 13, fontWeight: '600' }, chipTextOn: { color: '#0A0C0F' },
  list: { paddingHorizontal: 22, paddingBottom: 24 }, row: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: '#191C20', minHeight: 74 }, avatar: { width: 44, height: 44, borderRadius: 22 }, avatarFallback: { backgroundColor: '#1B2028', justifyContent: 'center', alignItems: 'center' }, smallAvatar: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: '#0A0C0F' }, stack: { width: 50, flexDirection: 'row', alignItems: 'center' }, copy: { flex: 1 }, text: { color: '#A6A8AD', fontSize: 13, lineHeight: 20 }, bold: { color: '#F2F3F5', fontWeight: '700', fontSize: 13 }, preview: { color: '#777B81', fontSize: 12, lineHeight: 18, marginTop: 3 }, time: { color: '#727780', fontSize: 11, marginTop: 6 }, right: { alignItems: 'center', gap: 8 }, thumbnail: { width: 48, height: 58, borderRadius: 12 }, tile: { backgroundColor: '#171E29', padding: 7, justifyContent: 'center', overflow: 'hidden' }, note: { color: '#D9DCE2', fontSize: 6, lineHeight: 8 }, gift: { width: 38, height: 38, resizeMode: 'contain' }, state: { paddingVertical: 35, alignItems: 'center', gap: 10 }, emptyTitle: { color: '#F2F3F5', textAlign: 'center', fontSize: 16, fontWeight: '600' }, emptyCopy: { color: '#8B9098', textAlign: 'center', fontSize: 12, lineHeight: 19 }, link: { color: '#9CCBFF', fontSize: 11 }, wallet: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 22, padding: 15, borderRadius: 14, backgroundColor: '#142132', borderWidth: 1, borderColor: '#304258' }, action: { backgroundColor: '#9CCBFF', paddingVertical: 7, paddingHorizontal: 10, borderRadius: 9 }, actionText: { fontSize: 11, color: '#0A0C0F', fontWeight: '700' }, amount: { color: '#6BD9A4', fontSize: 11, fontWeight: '700' },
});
