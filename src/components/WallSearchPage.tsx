import type { ComponentRef } from 'react';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../services/api';
import type { SearchHit } from '../services/searchTypes';
import type { Session } from '../types';
import { SearchNoteScreen } from '../screens/SearchNoteScreen';
import { relativeTime } from '../utils/format';
import { colors } from '../theme';

const suggestions = ['babysitter', 'plumber', 'room in Marina', 'accountant', 'bike', 'café with Wi-Fi'];
function resultLabel(hit: SearchHit) {
  const meta = hit.metadata || {};
  const type = meta.postType || hit.category || 'Note';
  const reason = meta.closedReason;
  if (reason === 'resolved') return ({ 'Buy & Sell': 'Sold', Offering: 'Not available', Recommendation: 'Outdated', Event: 'Ended' } as Record<string, string>)[type] || 'Solved';
  if (reason === 'ended') return 'Ended';
  if (reason === 'outdated') return 'May be outdated';
  if (meta.isClosed || reason || (meta.expiresAt && new Date(meta.expiresAt).getTime() <= Date.now())) return 'Expired';
  return type;
}
export function WallSearchPage({ visible, session, onClose, onAsk }: { visible: boolean; session: Session; onClose: () => void; onAsk: (question: string) => void }) {
  const [draft, setDraft] = useState('');
  const [items, setItems] = useState<SearchHit[]>([]);
  const [cursor, setCursor] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [detail, setDetail] = useState<SearchHit | null>(null);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const revision = useRef(0);
  const paging = useRef(false);
  const q = draft.trim();
  useEffect(() => { if (visible) { setDraft(''); setDetail(null); } }, [visible]);
  useEffect(() => {
    const request = ++revision.current;
    setItems([]); setCursor(''); setError(''); setLoadingMore(false); paging.current = false;
    setLoading(visible && Boolean(q));
    if (!visible || !q) return () => { revision.current++; };
    const timer = setTimeout(() => {
      api.searchWallNotes(q).then(result => { if (request !== revision.current) return; const section = result.sections?.wall_notes; setItems(result.items || section?.items || []); setCursor(result.nextCursor || section?.nextCursor || ''); }).catch(reason => { if (request === revision.current) setError(reason instanceof Error ? reason.message : 'Could not search the Wall.'); }).finally(() => { if (request === revision.current) setLoading(false); });
    }, 300);
    return () => { clearTimeout(timer); revision.current++; };
  }, [visible, q, retry]);
  const more = async () => {
    if (!cursor || loading || paging.current) return;
    setError('');
    paging.current = true; setLoadingMore(true);
    const request = revision.current;
    try { const result = await api.searchWallNotes(q, cursor); if (request !== revision.current) return; const section = result.sections?.wall_notes; setItems(current => [...new Map([...current, ...(result.items || section?.items || [])].map(item => [`${item.type}-${item.id}`, item])).values()]); setCursor(result.nextCursor || section?.nextCursor || ''); }
    catch (reason) { if (request === revision.current) setError(reason instanceof Error ? reason.message : 'Could not load more results.'); }
    finally { if (request === revision.current) { paging.current = false; setLoadingMore(false); } }
  };
  const cancel = () => { Keyboard.dismiss(); onClose(); };
  return <Modal visible={visible} animationType="slide" onShow={() => input.current?.focus()} onRequestClose={() => detail ? setDetail(null) : cancel()}><SafeAreaProvider>
    {detail ? <SearchNoteScreen hit={detail} session={session} onClose={() => setDetail(null)} /> : <SafeAreaView style={s.safe}><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.fill}>
      <View style={s.header}><View style={s.field}><Ionicons name="search-outline" size={18} color={colors.faint} /><TextInput ref={input} accessibilityLabel="Search the Wall" maxLength={120} value={draft} onChangeText={setDraft} placeholder="Search the Wall — plumber, flat, visa…" placeholderTextColor={colors.faint} style={s.input} autoCorrect={false} returnKeyType="search" onSubmitEditing={() => Keyboard.dismiss()} />{draft ? <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={8} onPress={() => { setDraft(''); input.current?.focus(); }}><Ionicons name="close" size={18} color={colors.muted} /></Pressable> : null}</View><Pressable accessibilityRole="button" onPress={cancel} style={s.cancel}><Text style={s.cancelText}>Cancel</Text></Pressable></View>
      <FlatList keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={s.body} data={q && !loading ? items : []} keyExtractor={item => `${item.type}-${item.id}`} ListHeaderComponent={!q ? <><Text style={s.heading}>PEOPLE OFTEN SEARCH</Text>{suggestions.map(term => <Pressable accessibilityRole="button" key={term} onPress={() => setDraft(term)} style={s.suggestion}><Ionicons name="search-outline" size={16} color={colors.faint} /><Text style={s.suggestionText}>{term}</Text></Pressable>)}</> : loading ? <View style={s.status}><ActivityIndicator color={colors.blue} /><Text style={s.statusText}>Searching the Wall…</Text></View> : undefined} renderItem={({ item }) => {
        const meta = item.metadata || {}; const replies = meta.commentCount || 0;
        return <Pressable accessibilityRole="button" onPress={() => { Keyboard.dismiss(); setDetail(item); }} style={s.result}><Text style={s.meta}><Text style={s.category}>{resultLabel(item)}</Text> · {meta.isOwn ? 'You' : meta.author?.name || 'User'} · {relativeTime(item.createdAt)} · {replies} {replies === 1 ? 'reply' : 'replies'}</Text><Text numberOfLines={2} style={s.resultText}>{item.description || item.title}</Text></Pressable>;
      }} ListEmptyComponent={q && !loading && !error ? <View style={s.status}><Text style={s.statusText}>Nothing yet. Ask the Wall — people nearby will answer.</Text><Pressable accessibilityRole="button" onPress={() => { Keyboard.dismiss(); onAsk(q); }} style={s.action}><Text style={s.actionText}>Ask a question ›</Text></Pressable></View> : undefined} ListFooterComponent={error ? <View style={s.status}><Text style={s.statusText}>{error}</Text><Pressable accessibilityRole="button" onPress={() => { if (items.length) { void more(); } else setRetry(current => current + 1); }} style={s.action}><Text style={s.actionText}>Retry</Text></Pressable></View> : loadingMore ? <ActivityIndicator color={colors.blue} style={s.action} /> : cursor && !loading ? <Pressable accessibilityRole="button" onPress={more} style={s.action}><Text style={s.actionText}>Show more results</Text></Pressable> : undefined} />
    </KeyboardAvoidingView></SafeAreaView>}
  </SafeAreaProvider></Modal>;
}
const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#0B0D0F' }, fill: { flex: 1 }, header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8 }, field: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 44, borderRadius: 14, backgroundColor: '#191B1D', paddingHorizontal: 13 }, input: { flex: 1, minWidth: 0, color: colors.text, fontSize: 14, paddingVertical: 11 }, cancel: { minHeight: 44, justifyContent: 'center' }, cancelText: { color: colors.muted, fontSize: 14 },
  body: { paddingHorizontal: 20, paddingBottom: 40 }, heading: { color: colors.faint, fontSize: 11, fontWeight: '700', letterSpacing: 1.2, marginTop: 14, marginBottom: 4 }, suggestion: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.line }, suggestionText: { color: '#EDEFF3', fontSize: 14.5 },
  result: { paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.line }, meta: { color: colors.faint, fontSize: 11.5, lineHeight: 18 }, category: { color: colors.blue, fontWeight: '600' }, resultText: { color: '#EDEFF3', fontSize: 14.5, lineHeight: 22, marginTop: 5 }, status: { paddingVertical: 40, paddingHorizontal: 20, alignItems: 'center', gap: 12 }, statusText: { color: colors.faint, fontSize: 13.5, lineHeight: 22, textAlign: 'center' }, action: { minHeight: 44, padding: 14, alignItems: 'center', justifyContent: 'center' }, actionText: { color: colors.blue, fontSize: 14, fontWeight: '600' },
});
