import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, DeviceEventEmitter, FlatList, Image, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useNativeNavigation } from '../components/NativeNavigation';
import { api, resolveMediaUrl } from '../services/api';
import type { SavedCategory, SavedEntry, SavedOverview } from '../services/nativeFeatureTypes';
import type { PageInfo, Session, WallPost, Seen } from '../types';
import { savedCategories, savedEntryRoute } from '../utils/savedNavigation';
import { colors } from '../theme';

export function SavedScreen({ initialCategory = null, session, onClose, closeRequest }: { closeRequest?: { current: (() => void) | null }; initialCategory?: SavedCategory | null; session: Session; onClose: () => void }) {
  const { openAppLink, nativeDestination } = useNativeNavigation();
  const [category, setCategory] = useState<SavedCategory | null>(initialCategory), [overview, setOverview] = useState<SavedOverview | null>(null);
  const [items, setItems] = useState<SavedEntry[]>([]), [paging, setPaging] = useState<PageInfo | null>(null), [loading, setLoading] = useState(false), [error, setError] = useState(''), [removing, setRemoving] = useState('');
  const version = useRef(0), busy = useRef(false), mutation = useRef(false), failedPage = useRef(1);
  const load = async (page = 1) => {
    if (busy.current) return; busy.current = true; const request = ++version.current; setLoading(true); setError(''); failedPage.current = page;
    try {
      if (!category) { const result = await api.getSavedOverview(); if (request === version.current) setOverview(result); }
      else { const result = await api.getSavedCategory(category, page); if (request === version.current) { setItems(current => page === 1 ? result.items : [...current, ...result.items.filter(item => !current.some(old => old.id === item.id))]); setPaging(result.pagination); } }
    } catch (cause) { if (request === version.current) setError(cause instanceof Error ? cause.message : 'Could not load Saved.'); }
    finally { if (request === version.current) { busy.current = false; setLoading(false); } }
  };
  const latestLoad = useRef(load); latestLoad.current = load;
  useEffect(() => { const sub = DeviceEventEmitter.addListener('profile:refresh', () => { if (!mutation.current) void latestLoad.current(); }); return () => sub.remove(); }, []);
  useEffect(() => { version.current++; busy.current = false; setItems([]); setPaging(null); void load(); return () => { version.current++; busy.current = false; }; }, [category]);
  const remove = async (entry: SavedEntry) => {
    if (!category || mutation.current) return; mutation.current = true; setRemoving(entry.id); setError('');
    const request = version.current;
    try {
      if (category === 'people' && entry.username) await api.toggleFollow(entry.username, session.accessToken);
      else if (category === 'posts' && entry.item) {
        const id = String(entry.item.id || ('_id' in entry.item ? entry.item._id : ''));
        if (entry.type === 'seen') await api.toggleSeenSave(id, session.accessToken);
        else if (entry.type === 'feedPost') await api.saveFeedPost(id);
        else await api.toggleWallSave(id, (entry.item as WallPost).shareId, session.accessToken);
      } else if (['places', 'journeys', 'books', 'comments'].includes(category)) await api.removeSavedItem(category as 'places' | 'journeys' | 'books' | 'comments', entry.commentId || entry.id);
      if (request === version.current) { setItems(current => current.filter(item => item.id !== entry.id)); await load(1); }
      DeviceEventEmitter.emit('profile:refresh');
    } catch (cause) { if (request === version.current) setError(cause instanceof Error ? cause.message : 'Could not update Saved.'); }
    finally { mutation.current = false; setRemoving(''); }
  };
  useEffect(() => { if (closeRequest) closeRequest.current = () => { if (!mutation.current) category ? setCategory(null) : onClose(); }; return () => { if (closeRequest) closeRequest.current = null; }; }, [closeRequest, category, onClose]);
  const renderItem = ({ item }: { item: SavedEntry }) => {
    const content = item.item || item, title = ('title' in content && content.title) || ('text' in content && content.text) || item.name || item.username || 'Saved item';
    const media = item.image || item.cover || item.avatar || ('coverMedia' in content && content.coverMedia?.secureUrl) || '';
    const detail = item.description || item.recommendationText || item.text || item.parent?.title || item.location || item.creator?.name || item.category;
    return <View style={s.row}><Pressable accessibilityRole="button" accessibilityLabel={`Open ${title}`} onPress={() => { const route = savedEntryRoute(category!, item); if (route) void openAppLink(route); }} style={s.open}>{media ? <Image source={{ uri: resolveMediaUrl(media) }} style={s.image} /> : <Feather name={savedCategories.find(group => group.id === category)?.icon || 'bookmark'} color={colors.blue} size={27} />}<View style={{ flex: 1, gap: 7 }}><Text numberOfLines={3} style={s.title}>{title}</Text>{detail ? <Text numberOfLines={4} style={s.detail}>{detail}</Text> : null}{item.parent?.route ? <Text style={{ color: colors.blue, fontSize: 12 }}>View original conversation</Text> : null}</View></Pressable>{category !== 'experiences' ? <Pressable accessibilityRole="button" accessibilityLabel={category === 'people' ? `Unfollow ${item.username || item.name}` : `Remove ${title} from Saved`} disabled={Boolean(removing)} onPress={() => void remove(item)} style={{ padding: 12 }}>{removing === item.id ? <ActivityIndicator color={colors.blue} /> : <Feather name={category === 'people' ? 'user-check' : 'trash-2'} size={18} color={colors.muted} />}</Pressable> : null}</View>;
  };
  return <SafeAreaView style={s.safe}><View style={s.header}><Pressable accessibilityRole="button" accessibilityLabel="Back from Saved" disabled={Boolean(removing)} onPress={() => category ? setCategory(null) : onClose()}><Feather name="arrow-left" color={colors.text} size={23} /></Pressable><Text style={s.heading}>{category ? savedCategories.find(group => group.id === category)?.title : 'Saved'}</Text></View>
    {error ? <Pressable accessibilityRole="button" onPress={() => void load(failedPage.current)} style={{ padding: 20 }}><Text accessibilityRole="alert" style={s.detail}>{error}</Text><Text style={{ color: colors.blue }}>Retry</Text></Pressable> : null}
    {category ? <FlatList key="category" data={items} keyExtractor={item => item.id} renderItem={renderItem} refreshControl={<RefreshControl refreshing={loading && items.length > 0} onRefresh={() => void load()} tintColor={colors.blue} />} onEndReached={() => { if (paging?.hasMore && !loading && !error) void load(paging.page + 1); }} ListEmptyComponent={!loading && !error ? <Text style={s.empty}>No saved {category} yet.</Text> : undefined} ListFooterComponent={loading ? <ActivityIndicator color={colors.blue} /> : undefined} /> : <FlatList key="overview" data={savedCategories} numColumns={2} keyExtractor={item => item.id} contentContainerStyle={{ padding: 14 }} refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void load()} tintColor={colors.blue} />} renderItem={({ item }) => <Pressable accessibilityRole="button" accessibilityLabel={`Saved ${item.title}`} onPress={() => setCategory(item.id)} style={s.tile}><Feather name={item.icon} size={24} color={colors.blue} /><Text style={s.title}>{item.title}</Text><Text style={s.detail}>{overview ? Number(overview.counts[item.id] || 0).toLocaleString() : '—'}</Text>{item.id === 'experiences' && overview ? <Text style={s.detail}>{overview.metadata?.experiences?.unlockedCount || 0} unlocked</Text> : null}</Pressable>} />}
    {nativeDestination}
  </SafeAreaView>;
}
const s = StyleSheet.create({ safe: { flex: 1, backgroundColor: colors.bg }, header: { flexDirection: 'row', alignItems: 'center', gap: 20, padding: 22 }, heading: { color: colors.text, fontSize: 24, fontWeight: '800' }, tile: { flex: 1, margin: 6, padding: 22, gap: 12, borderRadius: 20, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line }, row: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 18, paddingVertical: 18, borderBottomWidth: 1, borderColor: colors.line }, open: { flexDirection: 'row', alignItems: 'center', gap: 15, flex: 1 }, image: { width: 64, height: 80, borderRadius: 12 }, title: { color: colors.text, fontSize: 15, fontWeight: '700' }, detail: { color: colors.muted, fontSize: 13, lineHeight: 20 }, empty: { color: colors.muted, padding: 30 } });
