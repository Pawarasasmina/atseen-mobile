import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, BackHandler, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { api } from '../services/api';
import type { WorldMembershipEntry } from '../services/worldTypes';
import type { Session } from '../types';
import { Avatar } from '../components/Avatar';
import { WorldViewerScreen } from './WorldViewerScreen';

export function WorldMembershipsScreen({ session, onClose }: { session: Session; onClose: () => void }) {
  const [items, setItems] = useState<WorldMembershipEntry[]>([]), [worldId, setWorldId] = useState('');
  const [loading, setLoading] = useState(true), [error, setError] = useState('');
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { setItems((await api.getWorldMemberships()).items || []); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not load memberships.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (worldId) return; const listener = BackHandler.addEventListener('hardwareBackPress', () => { onClose(); return true; }); return () => listener.remove(); }, [worldId, onClose]);
  if (worldId) return <WorldViewerScreen id={worldId} session={session} onClose={() => { setWorldId(''); void load(); }} />;
  return <SafeAreaView style={s.screen}><View style={s.header}><Pressable accessibilityLabel="Back" onPress={onClose}><Feather name="chevron-left" color="#fff" size={24} /></Pressable><Text style={s.title}>Your Worlds</Text></View><FlatList contentContainerStyle={s.content} data={items} keyExtractor={(item, index) => String(item.id || index)}
    initialNumToRender={6} maxToRenderPerBatch={4} windowSize={7}
    refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor="#9CCBFF" />}
    ListHeaderComponent={<>
    <Text style={s.copy}>Your memberships. Step inside or manage renewal in each World.</Text>
    {loading && !items.length ? <ActivityIndicator color="#9CCBFF" /> : null}
</>} ListFooterComponent={<>
    {!loading && !items.length && !error ? <Text style={s.copy}>No memberships yet. Discover a creator and open their World to join.</Text> : null}
    {error ? <Pressable onPress={load}><Text style={s.error}>{error} Tap to retry.</Text></Pressable> : null}
</>}
    renderItem={({ item }) => {
      const world = item.premiumPublication, id = String(world?.id || world?._id || '');
      const active = ['ACTIVE', 'CANCEL_AT_PERIOD_END'].includes(item.status || '') && Boolean(item.currentPeriodEnd && new Date(item.currentPeriodEnd).getTime() > Date.now());
      return <Pressable disabled={!id} accessibilityRole="button" key={item.id} style={s.card} onPress={() => setWorldId(id)}><Avatar user={item.creator} size={42} /><View style={{ flex: 1 }}><Text style={s.name}>{world?.title || 'World unavailable'}</Text><Text style={s.copy}>by {item.creator?.name || item.creator?.username || 'Creator'}{item.memberNumber ? ` · Member #${item.memberNumber}` : ''}</Text><Text style={s.small}>{item.starsPerPeriod || 0} coins/month · {active ? item.cancelAtPeriodEnd ? 'Ends' : 'Renews' : item.status || 'Inactive'} {item.currentPeriodEnd ? new Date(item.currentPeriodEnd).toLocaleDateString() : ''}</Text></View><Feather name="chevron-right" color="#9CCBFF" size={18} /></Pressable>;
    }} /></SafeAreaView>;
}
const s = StyleSheet.create({ screen: { flex: 1, backgroundColor: '#0A0C0F' }, header: { flexDirection: 'row', gap: 15, alignItems: 'center', padding: 20 }, title: { color: '#fff', fontWeight: '800', fontSize: 24 }, content: { padding: 20, gap: 15, paddingBottom: 40 }, copy: { color: '#9A9FA8', fontSize: 12, lineHeight: 18 }, card: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, borderWidth: 1, borderColor: '#283744', padding: 15, backgroundColor: '#11171D' }, name: { color: '#fff', fontWeight: '700', fontSize: 15, marginBottom: 4 }, small: { color: '#9CCBFF', fontSize: 10, lineHeight: 15, marginTop: 5 }, error: { color: '#F3A4A4', fontSize: 12 } });
