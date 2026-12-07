import { MemberBadges } from '../MemberBadges';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Share, Text, TextInput, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Avatar } from '../Avatar';
import { SeenAudio, SeenMedia } from '../SeenMedia';
import { SeenVoiceComment } from '../SeenVoiceComment';
import { WallComments } from '../WallEngagement';
import { api, WEB_BASE_URL } from '../../services/api';
import { colors } from '../../theme';
import { userName } from '../../utils/format';
import type { Session, WallComment, WallPost } from '../../types';
import { wallStyles as styles } from './WallPresentation';

export function CommentsModal({ onClose, post, session, updatePost }: { onClose: () => void; post: WallPost | null; session: Session; updatePost: (post: WallPost) => void }) {
  const postingLocked = useRef(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const revision = useRef(0);
  const [loadError, setLoadError] = useState('');
  const [comments, setComments] = useState<WallComment[]>([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [posting, setPosting] = useState(false);
  const id = post?.originalPostId || post?.id || '';
  const detailAction = async (action: () => Promise<{ post: WallPost }>) => {
    if (postingLocked.current) return;
    postingLocked.current = true; setPosting(true);
    try { updatePost((await action()).post); }
    catch (reason) { Alert.alert('Could not update note', reason instanceof Error ? reason.message : 'Please retry.'); }
    finally { postingLocked.current = false; setPosting(false); }
  };
  const load = useCallback(async () => {
    if (!post || post.author) return;
    const request = ++revision.current;
    setLoading(true); setLoadError('');
    try { const rows = post.author ? (await api.getFeedPost(id)).post.comments || [] : (await api.getWallComments(id, post.shareId, session.accessToken)).comments || []; if (request === revision.current) setComments(rows); } catch (e) { if (request === revision.current) setLoadError(e instanceof Error ? e.message : 'Comments could not load.'); } finally { if (request === revision.current) setLoading(false); }
  }, [id, post, session.accessToken]);
  useEffect(() => { load(); return () => { revision.current++; }; }, [load]);
  useEffect(() => { setText(''); setComments([]); setVoiceOpen(false); }, [id]);
  useEffect(() => { if (!post) setVoiceOpen(false); }, [post]);
  const send = async () => {
    if (!post || !text.trim() || postingLocked.current) return;
    postingLocked.current = true;
    setPosting(true);
    try {
      if (post.author) updatePost((await api.commentOnFeedPost(id, text.trim())).post);
      else {
        const { engagement } = await api.commentOnWall(id, text.trim(), post.shareId, session.accessToken);
        updatePost({ ...post, ...engagement });
      }
      setText('');
      await load();
    } catch (error) {
      Alert.alert('Comment failed', error instanceof Error ? error.message : 'Please retry.');
    } finally {
      postingLocked.current = false;
      setPosting(false);
    }
  };
  if (post?.author) return <Modal transparent animationType="slide" visible onRequestClose={onClose}><SafeAreaProvider><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalBackdrop}><SafeAreaView edges={['bottom']} style={styles.sheet}><View style={styles.sheetHeader}><Text style={styles.sheetTitle}>Comments</Text><Pressable accessibilityLabel="Close comments" onPress={onClose} style={styles.headerCircle}><Ionicons name="close" size={22} color={colors.text} /></Pressable></View><ScrollView keyboardShouldPersistTaps="handled"><Text style={styles.postText}>{post.text}</Text><WallComments key={id} post={post} session={session} updatePost={updatePost} all /></ScrollView></SafeAreaView></KeyboardAvoidingView></SafeAreaProvider></Modal>;
  return <Modal animationType="slide" presentationStyle="overFullScreen" transparent visible={Boolean(post)} onRequestClose={onClose}><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalBackdrop}><View style={styles.sheet}><View style={styles.sheetHandle} /><View style={styles.sheetHeader}><Text style={styles.sheetTitle}>Comments</Text><Pressable accessibilityLabel="Close comments" onPress={onClose}><Ionicons color={colors.muted} name="close" size={24} /></Pressable></View>{post && (post.text || post.media?.length) ? <ScrollView style={{ maxHeight: 260 }}><View style={styles.composerIdentity}><Avatar size={30} user={post.author || post.creator} /><Text style={styles.composerName}>{userName(post.author || post.creator)}</Text><Text style={styles.metaText}>{post.postType}</Text></View><Text style={styles.postText}>{post.text}</Text>{post.media?.map((media, index) => media.type === 'audio' ? <SeenAudio key={media.id || index} active={Boolean(post)} uri={media.url || ''} /> : <View style={styles.wallMedia} key={media.id || index}><SeenMedia media={{ ...media, mediaType: media.type }} /></View>)}{post.author ? <View style={styles.postActions}><Pressable disabled={posting} onPress={() => detailAction(() => api.reactToFeedPost(id, post.viewerReaction || 'like'))}><Ionicons name={post.viewerReaction ? 'heart' : 'heart-outline'} color={colors.blue} size={21} /></Pressable><Pressable disabled={posting} onPress={() => detailAction(() => api.saveFeedPost(id))}><Ionicons name={post.viewerSaved ? 'bookmark' : 'bookmark-outline'} color={colors.blue} size={21} /></Pressable><Pressable onPress={() => Share.share({ message: `${post.text}\n${WEB_BASE_URL}/posts/${id}` }).catch(() => undefined)}><Ionicons name="paper-plane-outline" color={colors.blue} size={21} /></Pressable></View> : null}</ScrollView> : null}{loadError ? <Pressable onPress={load}><Text style={{ color: colors.danger, fontSize: 12, paddingVertical: 10 }}>{loadError} · Retry</Text></Pressable> : null}{loading ? <ActivityIndicator color={colors.blue} /> : <FlatList data={comments} keyExtractor={(item) => item.id} ListEmptyComponent={loadError ? undefined : <Text style={styles.emptySmall}>No comments yet.</Text>} renderItem={({ item }) => <View style={styles.commentRow}><Avatar size={28} user={item.author} /><View style={styles.commentBubble}><Text style={styles.commentName}>{userName(item.author)}</Text><MemberBadges user={item.author} /><Text style={styles.commentText}>{item.text}</Text>{item.audio?.url ? <SeenAudio active={Boolean(post)} uri={item.audio.url} /> : null}</View></View>} style={styles.commentsList} />}{voiceOpen && post?.author ? <SeenVoiceComment onCancel={() => setVoiceOpen(false)} onError={message => Alert.alert('Voice comment', message)} onSend={async (uri, waveform) => { if (postingLocked.current) return; postingLocked.current = true; setPosting(true); try { updatePost((await api.voiceCommentOnFeedPost(id, uri, waveform, text.trim())).post); setText(''); setVoiceOpen(false); await load(); } finally { postingLocked.current = false; setPosting(false); } }} /> : null}<View style={styles.commentInputRow}>{post?.author ? <Pressable accessibilityLabel="Record voice comment" disabled={posting} onPress={() => setVoiceOpen(!voiceOpen)}><Ionicons name="mic-outline" size={22} color={colors.blue} /></Pressable> : null}<TextInput maxLength={500} onChangeText={setText} placeholder="Add a comment" placeholderTextColor={colors.faint} style={styles.commentInput} value={text} /><Pressable accessibilityLabel="Send comment" disabled={posting || !text.trim()} onPress={send} style={styles.sendCircle}>{posting ? <ActivityIndicator color={colors.bg} size="small" /> : <Ionicons color={colors.bg} name="send" size={16} />}</Pressable></View></View></KeyboardAvoidingView></Modal>;
}
