import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { VideoView, useVideoPlayer } from 'expo-video';
import { Feather } from '@expo/vector-icons';
import { api, resolveMediaUrl } from '../../services/api';
import type { DiscoverStory } from '../../types';
import type { ProfileHighlight } from '../../services/publicProfileTypes';
import { colors } from '../../theme';
import { HIGHLIGHT_NAME_LIMIT, HIGHLIGHT_STORY_LIMIT, highlightAge, highlightCoverId, highlightPayload, toggleHighlightStory } from '../../utils/highlightCreation';
import { ProfileImage } from './ProfilePrimitives';

function VideoCover({ uri }: { uri: string }) {
  const [failed, setFailed] = useState(false);
  const player = useVideoPlayer(resolveMediaUrl(uri), video => { video.muted = true; video.currentTime = 1; });
  useEffect(() => {
    const listener = player.addListener('statusChange', ({ status }) => { if (status === 'error') setFailed(true); });
    return () => listener.remove();
  }, [player]);
  return failed ? <View style={s.fallback}><Feather name="video" color={colors.faint} size={22} /></View> : <View pointerEvents="none" style={StyleSheet.absoluteFill}><VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} /></View>;
}

export function HighlightStoryCover({ story }: { story?: DiscoverStory }) {
  if (!story) return <ProfileImage style={StyleSheet.absoluteFill} />;
  if (story.mediaType === 'text') return <View style={s.textCover}><Text numberOfLines={5} style={s.textStory}>{story.caption}</Text></View>;
  const uri = story.mediaUrl || story.image || '';
  const video = /video/i.test(story.mediaType || '') || /\.(mp4|mov|webm)(\?|$)/i.test(uri);
  if (video && (!story.thumbnailUrl || story.thumbnailUrl === uri)) return <VideoCover uri={uri} />;
  return <ProfileImage uri={story.thumbnailUrl || uri} style={StyleSheet.absoluteFill} />;
}

export function HighlightCreator({ onClose, onCreated }: { onClose: () => void; onCreated: (highlight: ProfileHighlight) => void }) {
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  const [gridWidth, setGridWidth] = useState(width - 40);
  const [step, setStep] = useState<'stories' | 'details'>('stories');
  const [archive, setArchive] = useState<DiscoverStory[]>([]);
  const [selected, setSelected] = useState<string[]>([]), [coverId, setCoverId] = useState(''), [name, setName] = useState('');
  const [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [archiveError, setArchiveError] = useState(''), [saveError, setSaveError] = useState(''), [retry, setRetry] = useState(0);
  const locked = useRef(false), alive = useRef(true), archiveScroll = useRef(0);
  const [notice, setNotice] = useState('');
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    let active = true; setLoading(true); setArchiveError('');
    api.getOwnStoryArchive().then(result => { if (active) setArchive(result.items); }).catch(reason => { if (active) setArchiveError(reason instanceof Error ? reason.message : 'Could not load your story archive.'); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [retry]);
  const selectedStories = useMemo(() => selected.map(id => archive.find(story => story.id === id)).filter((story): story is DiscoverStory => Boolean(story)), [archive, selected]);
  const cover = selectedStories.find(story => story.id === coverId);
  const close = () => { if (!locked.current) onClose(); };
  const back = () => { if (!locked.current) setStep('stories'); };
  const next = () => { if (selectedStories.length) { setCoverId(highlightCoverId(selected, coverId)); setStep('details'); } };
  const toggle = (id: string) => {
    setNotice(!selected.includes(id) && selected.length >= HIGHLIGHT_STORY_LIMIT ? 'You can select up to 100 stories.' : '');
    setSelected(current => toggleHighlightStory(current, id));
  };
  const save = async () => {
    const payload = highlightPayload(name, selected, coverId);
    if (!payload || locked.current) return;
    locked.current = true; setBusy(true); setSaveError('');
    try {
      const result = await api.createProfileHighlight(payload.name, payload.storyIds, payload.coverStoryId);
      if (alive.current) onCreated(result.highlight);
    } catch (reason) { if (alive.current) setSaveError(reason instanceof Error ? reason.message : 'Highlight could not be created. Please retry.'); }
    finally { locked.current = false; if (alive.current) setBusy(false); }
  };
  return <Modal transparent animationType="slide" onRequestClose={() => step === 'details' ? back() : close()} statusBarTranslucent>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.layer}>
      <Pressable accessibilityRole="button" accessibilityLabel="Close highlight creator" onPress={close} style={s.scrim} />
      <View accessibilityViewIsModal style={[s.sheet, { maxHeight: height - insets.top - 28, paddingBottom: Math.max(24, insets.bottom + 12) }, step === 'stories' && { height: height * .85 }]}>
        <View style={s.handle} />
        {step === 'stories' ? <><View style={s.header}><Text accessibilityRole="header" style={s.title}>New highlight</Text><Pressable accessibilityRole="button" accessibilityLabel="Next" disabled={loading || !selectedStories.length} onPress={next} hitSlop={10}><Text style={[s.next, (loading || !selectedStories.length) && s.disabled]}>Next</Text></Pressable></View><Text style={s.subtitle}>Select stories from your archive</Text>
          {loading ? <View style={s.state}><ActivityIndicator color={colors.blue} /><Text style={s.stateText}>Loading your story archive…</Text></View> : archiveError ? <View style={s.state}><Text accessibilityRole="alert" style={s.error}>{archiveError}</Text><Pressable accessibilityRole="button" onPress={() => setRetry(value => value + 1)} style={s.retry}><Text style={s.next}>Retry</Text></Pressable></View> : !archive.length ? <View style={s.state}><Feather name="clock" size={28} color={colors.faint} /><Text style={s.stateText}>Your story archive is empty. Share a story first.</Text></View> : <FlatList onLayout={event => setGridWidth(event.nativeEvent.layout.width)} extraData={selected} data={archive} numColumns={3} keyExtractor={story => story.id} style={s.archive} columnWrapperStyle={s.archiveRow} contentOffset={{ x: 0, y: archiveScroll.current }} onScroll={event => { archiveScroll.current = event.nativeEvent.contentOffset.y; }} scrollEventThrottle={16} showsVerticalScrollIndicator={false} initialNumToRender={12} windowSize={3} removeClippedSubviews={false} renderItem={({ item }) => {
            const number = selected.indexOf(item.id) + 1;
            return <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: number > 0 }} accessibilityLabel={`${item.caption || 'Archived story'}${highlightAge(item.createdAt) ? `, ${highlightAge(item.createdAt)}` : ''}${number ? `, selected ${number}` : ''}`} onPress={() => toggle(item.id)} style={[s.story, { width: (gridWidth - 6) / 3 }]}><HighlightStoryCover story={item} />{number > 0 ? <View pointerEvents="none" style={s.selectedOverlay} /> : null}<View pointerEvents="none" style={[s.check, number > 0 && s.checked]}><Text style={s.number}>{number || ''}</Text></View><Text pointerEvents="none" style={s.age}>{highlightAge(item.createdAt)}</Text></Pressable>;
          }} />}{notice ? <Text accessibilityRole="alert" style={s.error}>{notice}</Text> : null}
        </> : <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} bounces={false}><View style={s.detailsHeader}><Pressable accessibilityRole="button" accessibilityLabel="Back to story selection" disabled={busy} onPress={back} style={s.back}><Text style={s.backText}>‹ Back</Text></Pressable><Text accessibilityRole="header" style={s.detailsTitle}>Cover &amp; name</Text><View style={s.back} /></View>
          <View style={s.preview}><HighlightStoryCover story={cover} /></View>
          {selectedStories.length > 1 ? <><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.coverOptions} style={s.coverOptionsScroll}>{selectedStories.map(story => <Pressable accessibilityRole="button" accessibilityLabel={`Use ${story.caption || 'story'} as cover`} accessibilityState={{ selected: coverId === story.id }} disabled={busy} key={story.id} onPress={() => setCoverId(story.id)} style={[s.coverOption, coverId === story.id && s.coverSelected]}><HighlightStoryCover story={story} /></Pressable>)}</ScrollView><Text style={s.coverHelp}>Tap to choose the cover</Text></> : null}
          <TextInput accessibilityLabel="Highlight name" placeholder="Highlights" placeholderTextColor={colors.faint} editable={!busy} maxLength={HIGHLIGHT_NAME_LIMIT} value={name} onChangeText={setName} style={s.input} returnKeyType="done" onSubmitEditing={() => void save()} />
          {saveError ? <Text accessibilityRole="alert" style={s.error}>{saveError}</Text> : null}
          <Pressable accessibilityRole="button" accessibilityLabel="Done" accessibilityState={{ busy }} disabled={busy || !cover} onPress={() => void save()} style={[s.done, (busy || !cover) && { opacity: .55 }]}>{busy ? <ActivityIndicator color="#09111A" /> : <Text style={s.doneText}>Done</Text>}</Pressable>
        </ScrollView>}
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}

const s = StyleSheet.create({
  textCover: { ...StyleSheet.absoluteFill, backgroundColor: '#24344F', alignItems: 'center', justifyContent: 'center', padding: 8 }, textStory: { color: '#fff', textAlign: 'center', fontSize: 12, fontWeight: '600' },
  layer: { flex: 1, justifyContent: 'flex-end' }, scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,.62)' }, sheet: { backgroundColor: '#0C1014', borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 20, overflow: 'hidden' }, handle: { alignSelf: 'center', width: 32, height: 4, borderRadius: 3, backgroundColor: 'rgba(255,255,255,.3)', marginTop: 12, marginBottom: 20 }, header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, title: { color: '#fff', fontSize: 16, fontWeight: '700' }, next: { color: colors.blue, fontSize: 14.5, fontWeight: '700' }, disabled: { color: 'rgba(255,255,255,.3)' }, subtitle: { color: colors.faint, fontSize: 12.5, marginTop: 4 }, archive: { marginTop: 12 }, archiveRow: { gap: 3, marginBottom: 3 }, story: { aspectRatio: 9 / 16, borderRadius: 6, overflow: 'hidden', backgroundColor: '#111' }, selectedOverlay: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(255,255,255,.18)' }, check: { position: 'absolute', top: 6, right: 6, width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: '#fff', backgroundColor: 'rgba(10,13,18,.35)', alignItems: 'center', justifyContent: 'center' }, checked: { backgroundColor: colors.blue }, number: { fontSize: 11.5, fontWeight: '800', color: '#0A0C0F' }, age: { position: 'absolute', bottom: 5, left: 6, color: '#fff', fontSize: 10, fontWeight: '700', textShadowColor: '#000', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 }, state: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24 }, stateText: { color: colors.faint, fontSize: 13, textAlign: 'center', lineHeight: 20 }, retry: { padding: 12 }, error: { color: colors.danger, fontSize: 12, lineHeight: 18, paddingVertical: 8 }, detailsHeader: { flexDirection: 'row', alignItems: 'center' }, detailsTitle: { flex: 1, textAlign: 'center', color: '#fff', fontSize: 16, fontWeight: '700' }, back: { width: 48, minHeight: 32, justifyContent: 'center' }, backText: { color: colors.muted, fontSize: 14 }, preview: { width: 94, height: 94, borderRadius: 47, borderWidth: 3, borderColor: '#4C4E52', overflow: 'hidden', alignSelf: 'center', marginTop: 18 }, coverOptionsScroll: { marginTop: 12 }, coverOptions: { flexGrow: 1, justifyContent: 'center', gap: 6, padding: 2 }, coverOption: { width: 36, height: 52, borderRadius: 6, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' }, coverSelected: { borderWidth: 2, borderColor: colors.blue }, coverHelp: { color: colors.faint, fontSize: 11.5, textAlign: 'center', marginTop: 6 }, input: { marginTop: 16, minHeight: 44, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 14, backgroundColor: 'rgba(255,255,255,.06)', color: '#fff', fontSize: 15, textAlign: 'center' }, done: { minHeight: 46, borderRadius: 14, backgroundColor: colors.blue, marginTop: 12, alignItems: 'center', justifyContent: 'center' }, doneText: { color: '#09111A', fontSize: 14.5, fontWeight: '700' }, fallback: { ...StyleSheet.absoluteFill, backgroundColor: '#191D22', alignItems: 'center', justifyContent: 'center' },
});
