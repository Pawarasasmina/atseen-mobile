import { WallToast } from '../components/WallToast';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { WallPostCard } from '../components/wall/WallPostCard';
import { WallComments } from '../components/WallEngagement';
import { api } from '../services/api';
import { noteAvailability } from '../utils/noteAvailability';
import { colors } from '../theme';
import type { Session, WallPost } from '../types';

export function WallNoteScreen({ post, session, onClose, updatePost, onRemove }: { post: WallPost | null; session: Session; onClose: () => void; updatePost: (post: WallPost) => void; onRemove: (id: string, authorId?: string) => void }) {
  const id = post?.originalPostId || post?.id || '';
  return <Modal visible={Boolean(post)} animationType="slide" onRequestClose={onClose}><SafeAreaProvider>{post ? <NoteDetail key={id} initial={post} session={session} onClose={onClose} updatePost={updatePost} onRemove={onRemove} /> : null}</SafeAreaProvider></Modal>;
}
function NoteDetail({ initial, session, onClose, updatePost, onRemove }: { initial: WallPost; session: Session; onClose: () => void; updatePost: (post: WallPost) => void; onRemove: (id: string, authorId?: string) => void }) {
  const id = initial.originalPostId || initial.id;
  const [post, setPost] = useState(initial), [loading, setLoading] = useState(true), [error, setError] = useState('');
  const [retryable, setRetryable] = useState(true), [retry, setRetry] = useState(0), [menuRequest, setMenuRequest] = useState(0);
  const [editText, setEditText] = useState(''), [editing, setEditing] = useState(false), [saving, setSaving] = useState(false);
  const lock = useRef(false);
  const [focusReply, setFocusReply] = useState(0);
  const sync = (next: WallPost) => { setPost(next); updatePost(next); };
  useEffect(() => {
    let alive = true; setLoading(true); setError('');
    api.getFeedPost(id).then(result => { if (alive) { setPost(result.post); updatePost(result.post); } }).catch(reason => { if (alive) { const failure = noteAvailability(reason); setError(failure.message); setRetryable(failure.retryable); } }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [id, retry]);
  const save = async () => {
    if (lock.current || !editText.trim()) return; lock.current = true; setSaving(true);
    try { sync((await api.editFeedPost(post, editText.trim())).post); setEditing(false); }
    catch (reason) { Alert.alert('Could not edit note', reason instanceof Error ? reason.message : 'Please retry.'); }
    finally { lock.current = false; setSaving(false); }
  };
  return <SafeAreaView style={s.safe}><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.fill}>
    <View style={s.header}><Pressable accessibilityRole="button" accessibilityLabel="Back to Wall" onPress={onClose} style={s.circle}><Ionicons name="chevron-back" size={23} color={colors.text} /></Pressable><Text style={s.title}>Note</Text>{!loading && !error ? <Pressable accessibilityRole="button" accessibilityLabel="Note options" onPress={() => setMenuRequest(value => value + 1)} style={s.circle}><Ionicons name="ellipsis-horizontal" size={20} color={colors.text} /></Pressable> : null}</View>
    {loading ? <ActivityIndicator color={colors.blue} style={s.status} /> : error ? <View style={s.status}><Text style={s.message}>{error}</Text>{retryable ? <Pressable onPress={() => setRetry(value => value + 1)} style={s.circle}><Text style={s.active}>Retry</Text></Pressable> : null}</View> : <WallComments key={id} all fixed focusReply={focusReply} post={post} session={session} updatePost={sync} header={<WallPostCard detail menuRequest={menuRequest} post={post} session={session} updatePost={sync} onComment={() => setFocusReply(value => value + 1)} onRemove={(removed, author) => { onRemove(removed, author); onClose(); }} onEdit={() => { setEditText(post.text); setEditing(true); }} />} />}
    <Modal visible={editing} animationType="slide" onRequestClose={() => { if (!saving) setEditing(false); }}><SafeAreaProvider><SafeAreaView style={s.safe}><View style={s.header}><Pressable disabled={saving} onPress={() => setEditing(false)} style={s.circle}><Ionicons name="close" color={colors.text} size={22} /></Pressable><Text style={s.title}>Edit note</Text><Pressable accessibilityLabel="Save changes" disabled={saving || !editText.trim()} onPress={save}><Text style={s.active}>{saving ? 'Saving…' : 'Save'}</Text></Pressable></View><TextInput editable={!saving} multiline maxLength={2000} value={editText} onChangeText={setEditText} style={s.edit} /></SafeAreaView></SafeAreaProvider></Modal>
  </KeyboardAvoidingView><WallToast /></SafeAreaView>;
}
const s = StyleSheet.create({ safe: { flex: 1, backgroundColor: '#0B0D0F' }, fill: { flex: 1 }, header: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 12 }, circle: { minWidth: 44, minHeight: 44, borderRadius: 22, backgroundColor: '#1B1D1F', alignItems: 'center', justifyContent: 'center' }, title: { color: colors.text, fontSize: 16, fontWeight: '700', flex: 1 }, status: { padding: 24, alignItems: 'center', gap: 16 }, message: { color: colors.muted, textAlign: 'center', lineHeight: 22 }, active: { color: colors.blue }, edit: { flex: 1, color: colors.text, textAlignVertical: 'top', fontSize: 18, padding: 20 } });
