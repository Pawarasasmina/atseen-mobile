import { SeenEye } from '../SeenEye';
import { useEffect, useRef, useState } from 'react';
import { AppState, Image, Modal, Platform, Pressable, RefreshControl, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { api, resolveMediaUrl } from '../../services/api';
import type { ExperiencePublication, WallPost } from '../../types';
import { relativeTime } from '../../utils/format';
import { useSettingsResource } from '../settings/useSettingsResource';
import { SettingsFeedback } from '../settings/SettingsPrimitives';

export function ArchiveScreen({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const resource = useSettingsResource(api.getOwnerArchive);
  const insets = useSafeAreaInsets();
  const [pending, setPending] = useState(''), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const locked = useRef(false), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => { if (!notice) return; const timer = setTimeout(() => setNotice(''), 1600); return () => clearTimeout(timer); }, [notice]);
  useEffect(() => { const listener = AppState.addEventListener('change', state => { if (state === 'active' && !locked.current) void resource.reload(); }); return () => listener.remove(); }, [resource.reload]);
  const restore = async (item: ExperiencePublication | WallPost, type: 'publications' | 'posts') => {
    if (locked.current || resource.loading) return;
    const id = item.id || ('_id' in item ? String(item._id || '') : '');
    if (!id) return;
    locked.current = true; setPending(`${type}:${id}`); setError(''); setNotice('');
    try {
      if (type === 'publications') {
        const version = (item as ExperiencePublication).statusVersion;
        if (typeof version !== 'number' || !Number.isSafeInteger(version)) throw new Error('This item needs to be refreshed before restoring. Please try again.');
        await api.restoreArchivedPublication(id, version);
      } else await api.restoreArchivedPost(id);
      if (!alive.current) return;
      if (resource.data) resource.setData({ ...resource.data, [type]: resource.data[type].filter(row => row.id !== id) });
      setNotice('Restored ✓'); onSaved();
    } catch (failure) {
      if (alive.current) { setError(failure instanceof Error ? failure.message : 'Could not restore. Please try again.'); await resource.reload(); }
    } finally { locked.current = false; if (alive.current) setPending(''); }
  };
  const publications = resource.data?.publications || [], posts = resource.data?.posts || [];
  const button = (item: ExperiencePublication | WallPost, type: 'publications' | 'posts') => <Pressable accessibilityRole="button" accessibilityLabel={`Restore ${'title' in item ? item.title || 'publication' : 'Wall note'}`} disabled={Boolean(pending) || resource.loading} onPress={() => void restore(item, type)} style={s.restore}><Text style={[s.restoreText, (pending || resource.loading) && { opacity: .5 }]}>{pending === `${type}:${item.id}` ? 'Restoring…' : 'Restore ›'}</Text></Pressable>;
  return <Modal animationType="slide" onRequestClose={() => { if (!locked.current) onClose(); }}><SafeAreaView edges={['left', 'right', 'bottom']} style={s.safe}>
    <View style={[s.header, { paddingTop: Math.max(insets.top, Platform.OS === 'android' ? StatusBar.currentHeight || 0 : 0) + 12 }]}><Pressable accessibilityRole="button" accessibilityLabel="Back to profile" disabled={Boolean(pending)} onPress={onClose} style={s.back}><Feather name="chevron-left" size={24} color="#FFF" /></Pressable><Text accessibilityRole="header" style={s.title}>Archive</Text></View>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.body} refreshControl={<RefreshControl refreshing={resource.loading && Boolean(resource.data)} onRefresh={() => { if (!locked.current) void resource.reload(); }} tintColor="#9CCBFF" />}>
      <Text style={s.lead}>What you took off your profile lives here — nothing is deleted.</Text>
      <SettingsFeedback loading={resource.loading && !resource.data} error={resource.error || error} retry={() => { if (!locked.current) { setError(''); void resource.reload(); } }} />
      {!resource.loading && !resource.error && !publications.length && !posts.length ? <View style={s.empty}><SeenEye size={34} color="rgba(255,255,255,.15)" /><Text style={s.emptyText}>Empty — archive a Seen or a note from its ⋯ menu.</Text></View> : null}
      {!resource.error ? <>{publications.map(item => <View style={s.row} key={item.id}><View style={s.thumb}>{item.coverMedia?.secureUrl ? <Image source={{ uri: resolveMediaUrl(item.coverMedia.secureUrl) }} style={StyleSheet.absoluteFill} /> : <Feather name="book-open" size={20} color="#9AA2AF" />}</View><View style={s.copy}><Text numberOfLines={1} style={s.itemTitle}>{item.title || 'Untitled'}</Text><Text style={s.meta}>{item.kind === 'EXPERIENCE' ? 'Experience' : item.kind === 'WORLD' || item.kind === 'PREMIUM_WORLD' ? 'World' : 'Seen'} · {item.chapterCount || 0} chapters{item.createdAt ? ` · ${relativeTime(item.createdAt)}` : ''}</Text></View>{button(item, 'publications')}</View>)}
      {posts.map(item => <View style={[s.row, { paddingVertical: 12 }]} key={item.id}><View style={s.copy}><Text numberOfLines={2} style={s.note}>{item.text || 'Wall note'}</Text><Text style={s.meta}>Wall note{item.createdAt ? ` · ${relativeTime(item.createdAt)}` : ''}</Text></View>{button(item, 'posts')}</View>)}</> : null}
    </ScrollView>
    {notice ? <View pointerEvents="none" style={[s.toast, { bottom: 24 + insets.bottom }]}><Text accessibilityLiveRegion="polite" style={s.restoreText}>{notice}</Text></View> : null}
  </SafeAreaView></Modal>;
}
const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#0A0C0F' }, header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingBottom: 10, maxWidth: 490, width: '100%', alignSelf: 'center' }, back: { width: 44, height: 44, borderRadius: 24, backgroundColor: 'rgba(255,255,255,.07)', alignItems: 'center', justifyContent: 'center' }, title: { color: '#FFF', fontSize: 18, fontWeight: '700', letterSpacing: -.3 },
  body: { paddingHorizontal: 20, paddingBottom: 70, width: '100%', maxWidth: 490, alignSelf: 'center' }, lead: { color: 'rgba(255,255,255,.62)', fontSize: 14, lineHeight: 20.3, marginTop: 4, marginBottom: 10 }, row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,.045)' }, thumb: { width: 50, height: 62, borderRadius: 9, overflow: 'hidden', backgroundColor: '#181D25', alignItems: 'center', justifyContent: 'center' }, copy: { flex: 1 }, itemTitle: { color: '#FFF', fontSize: 13, fontWeight: '700' }, meta: { color: 'rgba(255,255,255,.4)', fontSize: 10.5, lineHeight: 15, marginTop: 3 }, note: { color: '#FFF', fontSize: 12.5, lineHeight: 18.1 }, restore: { minHeight: 44, paddingVertical: 8, paddingHorizontal: 2, justifyContent: 'center' }, restoreText: { color: '#9CCBFF', fontSize: 12, fontWeight: '600' }, empty: { alignItems: 'center', paddingVertical: 44, paddingHorizontal: 30 }, emptyText: { color: 'rgba(255,255,255,.62)', fontSize: 14, lineHeight: 22.4, textAlign: 'center', marginTop: 12 }, toast: { position: 'absolute', alignSelf: 'center', borderRadius: 24, backgroundColor: '#202833', paddingHorizontal: 18, paddingVertical: 12 },
});
