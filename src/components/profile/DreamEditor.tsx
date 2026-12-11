import { SeenEye } from '../SeenEye';
import { useRef, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { api, type PickedUpload } from '../../services/api';
import type { Dream } from '../../types';
import { colors } from '../../theme';
import { DREAM_GOALS, dreamFormPayload } from '../../utils/dreamPresentation';
import { dreamProgress } from '../../utils/ownProfile';
import { DreamCover } from './OwnerDreamSection';

export function DreamEditor({ dream, username, onClose, onSaved }: { dream?: Dream | null; username: string; onClose: () => void; onSaved: (dream: Dream) => void }) {
  const [title, setTitle] = useState(dream?.title || ''), [reason, setReason] = useState(dream?.reason || ''), [emoji, setEmoji] = useState(dream?.emoji || '✨'), [goal, setGoal] = useState(dream?.goalStars || 900);
  const [photo, setPhoto] = useState<PickedUpload | null>(null), [photoUrl, setPhotoUrl] = useState(dream?.status === 'ACTIVE' ? dream.photo?.url || '' : ''), [removePhoto, setRemovePhoto] = useState(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [conflict, setConflict] = useState(false), [preview, setPreview] = useState(false);
  // Keep the returned ID/version if the metadata save succeeds but photo upload fails.
  const saved = useRef<Dream | undefined>(dream?.status === 'ACTIVE' ? dream : undefined), locked = useRef(false), picking = useRef(false);
  const pickPhoto = async () => {
    if (locked.current || picking.current) return;
    picking.current = true;
    try {
      if (!(await ImagePicker.requestMediaLibraryPermissionsAsync()).granted) throw new Error('Allow photo access to upload a Dream photo.');
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [16, 9], quality: .9 });
      if (result.canceled || !result.assets[0]) return;
      const asset = result.assets[0];
      setPhoto({ uri: asset.uri, name: asset.fileName || 'dream.jpg', type: asset.mimeType || 'image/jpeg' }); setPhotoUrl(asset.uri); setRemovePhoto(false); setError('');
    } catch (cause) { Alert.alert('Could not select photo', cause instanceof Error ? cause.message : 'Please retry.'); }
    finally { picking.current = false; }
  };
  const save = async () => {
    if (locked.current || picking.current || conflict) return;
    locked.current = true; setBusy(true); setError('');
    try {
      const payload = dreamFormPayload(title, reason, emoji, goal, saved.current);
      const result = await api.saveDream(payload); saved.current = result.dream;
      const id = result.dream.id;
      let updated = result.dream;
      if (!id) throw new Error('Dream could not be saved. Please reload and retry.');
      if (photo) { const response = await api.uploadDreamPhoto(id, photo); updated = { ...updated, photo: response.photo }; }
      else if (removePhoto) { await api.removeDreamPhoto(id); updated = { ...updated, photo: null }; }
      else if (photoUrl) updated = { ...updated, photo: { url: photoUrl } };
      onSaved(updated); onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save Dream. Please retry.');
      if ((cause as { status?: number })?.status === 409) setConflict(true);
    } finally { locked.current = false; setBusy(false); }
  };
  const reload = async () => {
    if (locked.current) return; locked.current = true; setBusy(true);
    try {
      const result = await api.getDream(username);
      const latest = result.dream;
      saved.current = latest?.status === 'ACTIVE' ? latest : undefined;
      setTitle(latest?.title || ''); setReason(latest?.reason || ''); setEmoji(latest?.emoji || '✨'); setGoal(latest?.goalStars || 900); setPhoto(null); setRemovePhoto(false); setPhotoUrl(latest?.status === 'ACTIVE' ? latest.photo?.url || '' : ''); setConflict(false); setError('');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not reload Dream.'); }
    finally { locked.current = false; setBusy(false); }
  };
  const close = () => { if (!locked.current && !picking.current) onClose(); };
  const previewDream: Dream = { ...saved.current, title: title || 'Your Dream', emoji, photo: photoUrl && !removePhoto ? { url: photoUrl } : null, goalStars: goal };
  return <Modal animationType="slide" onRequestClose={close}><SafeAreaView style={s.safe}><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.fill}>
    <View style={s.header}><Pressable accessibilityRole="button" accessibilityLabel="Back to profile" disabled={busy} onPress={close} style={s.back}><Feather name="chevron-left" size={24} color="#fff" /></Pressable><Text style={s.headerTitle}>My Dream</Text></View>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.scroll}><Text style={s.intro}>A dream is an invitation into your story. People who feel it help it happen, and it becomes your next Seen.</Text>
      <Text style={s.label}>WHAT’S THE DREAM</Text><View style={s.titleRow}><TextInput accessibilityLabel="Dream emoji" editable={!busy} maxLength={16} value={emoji} onChangeText={setEmoji} style={s.emoji} /><TextInput accessibilityLabel="Dream title" placeholder="Learn Surfing, A month in Tokyo…" placeholderTextColor={colors.faint} editable={!busy} maxLength={40} value={title} onChangeText={setTitle} style={[s.input, s.fill]} /></View>
      <Text style={s.label}>WHY IT MATTERS</Text><TextInput accessibilityLabel="Why it matters" placeholder="One honest line…" placeholderTextColor={colors.faint} editable={!busy} maxLength={120} multiline value={reason} onChangeText={setReason} style={[s.input, s.reason]} /><Text style={s.helper}>Everyone who opens the dream sees this line.</Text>
      <Text style={s.label}>DREAM PHOTO</Text><View style={s.photoRow}><View style={s.photo}>{photoUrl && !removePhoto ? <DreamCover dream={{ photo: { url: photoUrl } }} /> : <DreamCover dream={{ title }} />}</View><View style={s.photoActions}><Pressable accessibilityRole="button" disabled={busy} onPress={() => void pickPhoto()} style={s.photoButton}><Feather name="upload" size={12} color={colors.muted} /><Text style={s.photoText}>Upload</Text></Pressable>{photoUrl && !removePhoto ? <Pressable accessibilityRole="button" disabled={busy} onPress={() => { setPhoto(null); setPhotoUrl(''); setRemovePhoto(true); }} style={s.photoButton}><Text style={s.photoText}>Remove</Text></Pressable> : null}</View></View>
      <Text style={s.label}>GOAL</Text><View accessibilityRole="radiogroup" style={s.goals}>{DREAM_GOALS.map(value => <Pressable accessibilityRole="radio" accessibilityState={{ checked: goal === value }} accessibilityLabel={`${value} coins`} disabled={busy} key={value} onPress={() => setGoal(value)} style={[s.goal, goal === value && s.goalSelected]}><Text style={[s.goalText, goal === value && { color: colors.blue }]}>◉ {value.toLocaleString()}</Text></Pressable>)}</View><Text style={s.helper}>Supporters send gifts. Every coin goes toward the goal.</Text>
      <Pressable accessibilityRole="button" disabled={busy} onPress={() => setPreview(true)} style={s.previewButton}><SeenEye size={16} color={colors.muted} /><Text style={s.photoText}>Preview</Text></Pressable>
      {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}{conflict ? <Pressable disabled={busy} onPress={() => void reload()} style={s.previewButton}><Text style={s.photoText}>Reload latest Dream</Text></Pressable> : null}
      <Pressable accessibilityRole="button" disabled={busy || conflict || !title.trim() || !reason.trim()} onPress={() => void save()} style={[s.save, (busy || conflict || !title.trim() || !reason.trim()) && { opacity: .5 }]}>{busy ? <ActivityIndicator color="#08111A" /> : <Text style={s.saveText}>Save</Text>}</Pressable>
    </ScrollView></KeyboardAvoidingView>
    {preview ? <View style={s.previewLayer}><Pressable accessibilityLabel="Close Dream preview" onPress={() => setPreview(false)} style={StyleSheet.absoluteFill} /><View accessibilityViewIsModal style={s.previewCard}><Text style={s.label}>PREVIEW AS GUESTS SEE IT</Text><View style={s.previewCover}><DreamCover dream={previewDream} /></View><Text style={s.previewTitle}>{previewDream.title}</Text><Text style={s.previewReason}>“{reason}”</Text><Text style={s.photoText}>{dreamProgress(previewDream) ?? 0}% · {saved.current?.supporterCount || 0} in this story</Text><Pressable onPress={() => setPreview(false)} style={s.previewButton}><Text style={s.photoText}>Close preview</Text></Pressable></View></View> : null}
  </SafeAreaView></Modal>;
}
const s = StyleSheet.create({ safe: { flex: 1, backgroundColor: colors.bg }, fill: { flex: 1 }, header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 }, back: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#1B1E21', alignItems: 'center', justifyContent: 'center' }, headerTitle: { color: '#fff', fontSize: 18, fontWeight: '700' }, scroll: { paddingHorizontal: 20, paddingBottom: 28 }, intro: { color: colors.muted, fontSize: 13, lineHeight: 21, marginBottom: 10 }, label: { color: colors.faint, fontSize: 10.5, fontWeight: '700', letterSpacing: 1.2, marginTop: 16, marginBottom: 8 }, titleRow: { flexDirection: 'row', gap: 8 }, input: { minHeight: 44, borderWidth: 1, borderColor: colors.line, borderRadius: 12, backgroundColor: colors.surface2, color: '#fff', fontSize: 14, paddingHorizontal: 12, paddingVertical: 11 }, emoji: { width: 47, borderRadius: 12, backgroundColor: colors.surface2, color: '#fff', fontSize: 22, textAlign: 'center' }, reason: { minHeight: 65, textAlignVertical: 'top' }, helper: { color: colors.faint, fontSize: 11, lineHeight: 18, marginTop: 7 }, photoRow: { flexDirection: 'row', alignItems: 'center', gap: 12 }, photo: { width: 88, height: 50, borderRadius: 10, overflow: 'hidden' }, photoActions: { flexDirection: 'row', gap: 7, flexWrap: 'wrap', flex: 1 }, photoButton: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 99, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 12, minHeight: 34 }, photoText: { color: colors.muted, fontSize: 12, fontWeight: '600' }, goals: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, goal: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: 99, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface2 }, goalSelected: { borderColor: '#9CCBFF80', backgroundColor: '#9CCBFF15' }, goalText: { color: colors.muted, fontSize: 12, fontWeight: '700' }, previewButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 14, marginTop: 16, borderWidth: 1, borderColor: colors.line, borderRadius: 14 }, save: { minHeight: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.blue, borderRadius: 14, marginTop: 12 }, saveText: { color: '#08111A', fontSize: 14, fontWeight: '700' }, error: { color: colors.danger, fontSize: 12, lineHeight: 18, paddingVertical: 10 }, previewLayer: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,.85)', alignItems: 'center', justifyContent: 'center', padding: 24 }, previewCard: { width: '100%', borderWidth: 1, borderColor: colors.line, borderRadius: 22, backgroundColor: '#121820', padding: 20 }, previewCover: { height: 120, borderRadius: 14, overflow: 'hidden', marginTop: 12 }, previewTitle: { color: '#fff', fontSize: 18, fontWeight: '700', marginTop: 16 }, previewReason: { color: colors.muted, fontSize: 14, lineHeight: 22, marginVertical: 12 },
});
