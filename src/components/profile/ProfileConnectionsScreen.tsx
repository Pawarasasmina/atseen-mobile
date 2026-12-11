import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather, Ionicons } from '@expo/vector-icons';
import { api, getCurrentViewerId } from '../../services/api';
import type { PageInfo, User } from '../../types';
import { compact, relativeTime, userName } from '../../utils/format';
import { Avatar } from '../Avatar';
import { SeenEye } from '../SeenEye';

const tabs = [['followers', 'Followers'], ['following', 'Following'], ['seen-by', 'Seen by']] as const;
export type ConnectionType = typeof tabs[number][0];
type Account = User & { group?: string };
type Props = {
  type: string; username?: string; displayName?: string; isOwn?: boolean; accessToken?: string;
  counts?: Partial<Record<ConnectionType, number>>; onClose: () => void;
  onOpen: (user: User) => void; onChanged?: () => void;
};
const normalizeType = (type: string): ConnectionType => type === 'seen-by' || type === 'following' ? type : 'followers';
const accountId = (user: User) => String(user.id || user._id || user.username || '');
function timelineGroup(value?: string | null) {
  const date = new Date(value || ''), today = new Date(); today.setHours(0, 0, 0, 0);
  const week = new Date(today); week.setDate(week.getDate() - 7);
  return date >= today ? 'TODAY' : date >= week ? 'THIS WEEK' : 'EARLIER';
}

const ConnectionRow = memo(function ConnectionRow({ account, signal, mutual, pending, onOpen, onFollow, onSeeBack }: {
  account: Account; signal: boolean; mutual: boolean; pending: boolean;
  onOpen: (user: User) => void; onFollow: (user: User) => void; onSeeBack: (user: User) => void;
}) {
  const self = account.isSelf || accountId(account) === getCurrentViewerId();
  return <View>
    {account.group ? <Text style={s.group}>{account.group}</Text> : null}
    <View style={s.row}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Open @${account.username || userName(account)} profile`} onPress={() => onOpen(account)} style={s.person}>
        <Avatar size={46} user={account} />
        <View style={s.copy}><View style={s.nameRow}><Text numberOfLines={1} style={s.name}><Text style={s.at}>@</Text>{account.username || userName(account)}</Text>{account.verified || account.isVerified ? <Ionicons name="checkmark-circle" size={12} color="#9CCBFF" /> : null}</View>
          <Text numberOfLines={1} style={s.subtitle}>{signal ? 'said “I see you”' : account.bio || account.tagline || account.profileCategory || (account.role === 'creator' ? 'Creator' : userName(account))}</Text>
        </View>
      </Pressable>
      {signal ? <><Text style={s.time}>{relativeTime(account.signalOccurredAt || undefined)}</Text>{mutual ? <View accessibilityLabel="Mutual signal" style={s.mutual}><Text style={s.mutualSpark}>✦</Text><Text style={s.mutualText}>mutual</Text></View> : !self ? <Pressable accessibilityRole="button" accessibilityLabel={`See back @${account.username}`} accessibilityState={{ disabled: pending }} disabled={pending} onPress={() => onSeeBack(account)} style={s.seeBack}>{pending ? <ActivityIndicator size="small" color="#9CCBFF" /> : <><SeenEye size={13} /><Text style={s.seeBackText}>See back</Text></>}</Pressable> : null}</>
        : !self && account.username ? <Pressable accessibilityRole="button" accessibilityLabel={`${account.following ? 'Unfollow' : 'Follow'} @${account.username}`} accessibilityState={{ disabled: pending }} disabled={pending} onPress={() => onFollow(account)} style={[s.follow, account.following && s.following]}>{pending ? <ActivityIndicator size="small" color={account.following ? '#fff' : '#0A0C0F'} /> : <Text style={[s.followText, account.following && s.followingText]}>{account.following ? 'Following' : 'Follow'}</Text>}</Pressable> : null}
    </View>
  </View>;
});

/** Same connections, follow and Orbit signal APIs as the web profile modal. */
export function ProfileConnectionsScreen({ type, username, displayName, isOwn = !username, accessToken, counts: initialCounts = {}, onClose, onOpen, onChanged }: Props) {
  const [tab, setTab] = useState<ConnectionType>(() => normalizeType(type)), [search, setSearch] = useState('');
  const [items, setItems] = useState<User[]>([]), [paging, setPaging] = useState<PageInfo | null>(null);
  const [counts, setCounts] = useState(initialCounts), [sentIds, setSentIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true), [refreshing, setRefreshing] = useState(false), [error, setError] = useState(''), [actionError, setActionError] = useState('');
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());
  const generation = useRef(0), busy = useRef(false), mutations = useRef(new Set<string>()), alive = useRef(true);
  const ownSignals = isOwn && tab === 'seen-by';
  useEffect(() => { alive.current = true; return () => { alive.current = false; generation.current++; }; }, []);
  useEffect(() => { setTab(normalizeType(type)); setSearch(''); }, [type]);
  const getConnections = useCallback((kind: string, page = 1) => isOwn ? api.getProfileConnections(kind, page) : api.getPublicProfileConnections(username || '', kind, page), [isOwn, username]);
  useEffect(() => {
    let current = true;
    Promise.allSettled(tabs.map(async ([kind]) => {
      const result = await getConnections(kind);
      if (current) setCounts(old => ({ ...old, [kind]: result.pagination.total }));
    }));
    return () => { current = false; };
  }, [getConnections]);
  const load = useCallback(async (page = 1) => {
    if (page > 1 && busy.current) return;
    const version = page === 1 ? ++generation.current : generation.current;
    busy.current = true; setLoading(true); setError('');
    try {
      if (ownSignals) {
        const [viewers, sent] = await Promise.all([api.getOwnViewers(accessToken, 100), api.getSentOrbitSignals()]);
        if (version !== generation.current || !alive.current) return;
        const accounts = (viewers.signals || []).flatMap(signal => signal.actor?.username && signal.actor.id ? [{ ...signal.actor, signalOccurredAt: signal.createdAt }] : []);
        setItems(accounts); setSentIds(new Set(sent.signals.map(signal => String(signal.targetUserId)))); setPaging(null);
      } else {
        const result = await getConnections(tab, page);
        if (version !== generation.current || !alive.current) return;
        setItems(old => page === 1 ? result.accounts : Array.from(new Map([...old, ...result.accounts].map(user => [accountId(user), user])).values()));
        setPaging(result.pagination); setCounts(old => ({ ...old, [tab]: result.pagination.total }));
      }
    } catch (reason) { if (version === generation.current && alive.current) setError(reason instanceof Error ? reason.message : 'Unable to load these profiles.'); }
    finally { if (version === generation.current && alive.current) { busy.current = false; setLoading(false); setRefreshing(false); } }
  }, [ownSignals, accessToken, getConnections, tab]);
  useEffect(() => { setItems([]); setPaging(null); setActionError(''); void load(); return () => { generation.current++; busy.current = false; }; }, [load]);
  const selectTab = (next: ConnectionType) => { if (next === tab) return; generation.current++; setTab(next); setSearch(''); };
  const mutate = useCallback(async (account: User, signal: boolean) => {
    const id = accountId(account), version = generation.current;
    if (mutations.current.has(id)) return;
    mutations.current.add(id); setPendingIds(new Set(mutations.current)); setActionError('');
    try {
      if (signal) {
        await api.sendSeeYouSignal(id);
        if (alive.current) setSentIds(old => new Set([...old, id]));
      } else {
        const result = await api.toggleFollow(account.username || '', accessToken);
        if (!alive.current) return;
        const following = Boolean(result.relationship.active);
        if (version === generation.current) setItems(old => isOwn && tab === 'following' && !following ? old.filter(user => accountId(user) !== id) : old.map(user => accountId(user) === id ? { ...user, following } : user));
        if (isOwn && following !== Boolean(account.following)) setCounts(old => ({ ...old, following: old.following == null ? undefined : Math.max(0, old.following + (following ? 1 : -1)) }));
        // Removing a followed account shifts server page offsets; reload page one.
        if (isOwn && tab === 'following' && !following && version === generation.current) await load();
      }
      if (alive.current) onChanged?.();
    } catch (reason) { if (alive.current && version === generation.current) setActionError(reason instanceof Error ? reason.message : signal ? 'Could not send your signal. Please try again.' : 'Could not update follow. Please try again.'); }
    finally { mutations.current.delete(id); if (alive.current) setPendingIds(new Set(mutations.current)); }
  }, [accessToken, isOwn, tab, onChanged, load]);
  const follow = useCallback((account: User) => { void mutate(account, false); }, [mutate]);
  const seeBack = useCallback((account: User) => { void mutate(account, true); }, [mutate]);
  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const filtered = items.filter(user => !needle || [user.name, user.displayName, user.username, user.bio, user.tagline].some(value => value?.toLowerCase().includes(needle)));
    return filtered.map((user, index) => ({ ...user, group: ownSignals && (!index || timelineGroup(filtered[index - 1].signalOccurredAt) !== timelineGroup(user.signalOccurredAt)) ? timelineGroup(user.signalOccurredAt) : undefined }));
  }, [items, search, ownSignals]);
  const hasMore = Boolean(paging?.hasMore || paging?.pages && paging.page < paging.pages);
  const title = isOwn ? 'You' : (displayName || username || 'Profile').trim().split(/\s+/)[0];
  return <Modal visible animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
    <SafeAreaView style={s.screen}><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.flex}>
      <View style={s.header}><Pressable accessibilityRole="button" accessibilityLabel="Back to profile" hitSlop={8} onPress={onClose} style={s.back}><Feather name="chevron-left" size={25} color="#fff" /></Pressable><Text style={s.title}>{title}</Text></View>
      <View accessibilityRole="tablist" style={s.tabs}>{tabs.map(([kind, label]) => <Pressable key={kind} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: kind === tab }} onPress={() => selectTab(kind)} style={[s.tab, kind === tab && s.selected]}><Text style={[s.count, kind === tab && s.activeCount]}>{counts[kind] == null ? '…' : compact(counts[kind])}</Text><Text style={[s.tabLabel, kind === tab && s.activeLabel]}>{label}</Text></Pressable>)}</View>
      <TextInput accessibilityLabel="Search profile connections" placeholder="Search" placeholderTextColor="#727D88" autoCapitalize="none" autoCorrect={false} value={search} onChangeText={setSearch} style={s.search} />
      {actionError ? <Text accessibilityRole="alert" style={s.error}>{actionError}</Text> : null}
      <FlatList key={`${username || 'me'}-${tab}`} style={s.flex} data={visible} keyExtractor={accountId} initialNumToRender={10} maxToRenderPerBatch={6} windowSize={7}
        keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={s.list}
        refreshControl={<RefreshControl refreshing={refreshing} tintColor="#9CCBFF" onRefresh={() => { setRefreshing(true); void load(); }} />}
        renderItem={({ item }) => <ConnectionRow account={item} signal={ownSignals} mutual={sentIds.has(accountId(item))} pending={pendingIds.has(accountId(item))} onOpen={onOpen} onFollow={follow} onSeeBack={seeBack} />}
        onEndReached={() => { if (hasMore && !loading && !error) void load((paging?.page || 1) + 1); }} onEndReachedThreshold={0.4}
        ListEmptyComponent={!loading && !error ? <Text style={s.empty}>{search.trim() ? 'No matching profiles.' : `No ${tabs.find(([kind]) => kind === tab)?.[1].toLowerCase()} yet.`}</Text> : undefined}
        ListFooterComponent={<>{loading ? <ActivityIndicator color="#9CCBFF" style={s.loader} /> : null}{error ? <View style={s.state}><Text accessibilityRole="alert" style={s.error}>{error}</Text><Pressable accessibilityRole="button" onPress={() => void load(items.length && hasMore ? (paging?.page || 1) + 1 : 1)}><Text style={s.retry}>Try again</Text></Pressable></View> : hasMore && !loading ? <Pressable accessibilityRole="button" onPress={() => void load((paging?.page || 1) + 1)} style={s.loader}><Text style={s.retry}>Load more</Text></Pressable> : ownSignals && items.length >= 100 ? <Text style={s.empty}>Showing your latest 100 signals.</Text> : null}</>} />
    </KeyboardAvoidingView></SafeAreaView>
  </Modal>;
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0A0C0F' }, flex: { flex: 1 }, header: { minHeight: 76, paddingHorizontal: 22, flexDirection: 'row', alignItems: 'center', gap: 13 }, back: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#1A1D20', alignItems: 'center', justifyContent: 'center' }, title: { color: '#fff', fontSize: 16, fontWeight: '800' }, tabs: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#FFFFFF14' }, tab: { flex: 1, alignItems: 'center', paddingTop: 8, paddingBottom: 11, borderBottomWidth: 2, borderBottomColor: 'transparent' }, selected: { borderBottomColor: '#9CCBFF' }, count: { color: '#686D73', fontSize: 14, fontWeight: '600', letterSpacing: -0.2 }, activeCount: { color: '#fff', fontWeight: '800' }, tabLabel: { color: '#686D73', fontSize: 10, letterSpacing: 0.3, marginTop: 3 }, activeLabel: { color: '#ADB2B9' }, search: { height: 42, borderWidth: 1, borderColor: '#FFFFFF14', borderRadius: 12, marginHorizontal: 22, marginTop: 13, marginBottom: 5, paddingHorizontal: 15, color: '#fff', backgroundColor: '#11151B', fontSize: 12.5 }, list: { paddingBottom: 24 }, row: { minHeight: 70, paddingVertical: 10, paddingHorizontal: 22, flexDirection: 'row', alignItems: 'center', gap: 9 }, person: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 16, minWidth: 0 }, copy: { flex: 1, minWidth: 0 }, nameRow: { flexDirection: 'row', alignItems: 'center', gap: 4 }, name: { color: '#fff', fontSize: 13.5, fontWeight: '700', flexShrink: 1 }, at: { color: '#9CCBFF' }, subtitle: { color: '#727D88', fontSize: 11, marginTop: 6 }, follow: { minWidth: 72, height: 32, paddingHorizontal: 15, borderRadius: 18, backgroundColor: '#719FEA', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#719FEA' }, following: { backgroundColor: 'transparent', borderColor: '#FFFFFF30' }, followText: { color: '#07101A', fontSize: 11, fontWeight: '800' }, followingText: { color: '#fff' }, group: { color: '#727D88', paddingHorizontal: 22, paddingTop: 18, paddingBottom: 4, fontSize: 9.5, letterSpacing: 1.1, fontWeight: '800' }, time: { color: '#727D88', fontSize: 10 }, seeBack: { minWidth: 82, minHeight: 30, paddingHorizontal: 10, borderRadius: 16, borderWidth: 1, borderColor: '#9CCBFF4D', flexDirection: 'row', gap: 5, alignItems: 'center', justifyContent: 'center' }, seeBackText: { color: '#9CCBFF', fontSize: 10.5, fontWeight: '700' }, mutual: { flexDirection: 'row', gap: 4, alignItems: 'center', minWidth: 65 }, mutualSpark: { color: '#E4D46D', fontSize: 15 }, mutualText: { color: '#9CCBFF', fontSize: 10, fontWeight: '700' }, error: { color: '#F3A4A4', fontSize: 12, lineHeight: 18, paddingHorizontal: 22, paddingVertical: 8 }, empty: { color: '#727D88', fontSize: 12, textAlign: 'center', padding: 30 }, loader: { padding: 20 }, state: { alignItems: 'center', paddingVertical: 15 }, retry: { color: '#9CCBFF', fontSize: 13, fontWeight: '700' },
});
