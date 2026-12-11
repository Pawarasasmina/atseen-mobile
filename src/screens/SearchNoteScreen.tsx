import { WallToast } from '../components/WallToast';
﻿import { useEffect, useState } from 'react';
import { ActivityIndicator, BackHandler, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { SeenMedia } from '../components/SeenMedia';
import { Avatar } from '../components/Avatar';
import { CommentsModal } from '../components/wall/CommentsModal';
import { WallPostCard } from '../components/wall/WallPostCard';
import { api } from '../services/api';
import { noteAvailability } from '../utils/noteAvailability';
import { colors } from '../theme';
import type { SearchHit } from '../services/searchTypes';
import type { Session, User, WallPost } from '../types';

export function SearchNoteScreen({ hit, session, onClose }: { hit: SearchHit; session: Session; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [post, setPost] = useState<WallPost | null>(null), [comments, setComments] = useState<{ id: string; text: string; author?: User }[]>([]), [error, setError] = useState(''), [retry, setRetry] = useState(0), [commentOpen, setCommentOpen] = useState(false);
  const [retryable, setRetryable] = useState(true);
  const shareId = new URLSearchParams(hit.route?.split('?')[1] || '').get('shareId') || undefined;
  const legacy = hit.route?.startsWith('/wall/notes/');
  useEffect(() => { const listener = BackHandler.addEventListener('hardwareBackPress', () => { onClose(); return true; }); return () => listener.remove(); }, [onClose]);
  useEffect(() => {
    let cancelled = false; setError(''); setPost(null);
    void (async () => { try {
      const result = legacy ? await api.getLegacyNote(hit.id) : await api.getFeedPost(hit.id);
      if (cancelled) return; setPost(result.post);
      if (legacy) { const replies = await api.getLegacyNoteComments(hit.id, shareId); if (!cancelled) setComments(replies.comments || []); }
    } catch (cause) { if (!cancelled) { const failure = noteAvailability(cause); setError(failure.message); setRetryable(failure.retryable); } } })();
    return () => { cancelled = true; };
  }, [hit.id, legacy, retry, shareId]);
  return <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top, paddingBottom: insets.bottom }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', padding: 16, gap: 16 }}><Pressable accessibilityLabel="Back to search" hitSlop={12} onPress={onClose}><Feather name="chevron-left" size={26} color={colors.text} /></Pressable><Text style={{ color: colors.text, fontSize: 18, fontWeight: '700' }}>Note</Text></View>
    <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
      {error ? <Pressable onPress={() => setRetry(value => value + 1)} style={{ padding: 20 }}><Text style={{ color: colors.blue }}>{error} · Retry</Text></Pressable> : null}
      {!post && !error ? <ActivityIndicator color={colors.blue} /> : null}
      {post ? legacy ? <View style={{ padding: 20, gap: 18 }}><View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}><Avatar user={post.creator || post.author} size={42} /><Text style={{ color: colors.text }}>{post.creator?.name || post.author?.name || hit.metadata?.author?.name}</Text></View><Text style={{ color: colors.text, fontSize: 16, lineHeight: 26 }}>{post.text}</Text>{post.media?.map((media, index) => <View key={index} style={{ height: 260, overflow: 'hidden', borderRadius: 12 }}><SeenMedia active media={{ ...media, mediaType: media.type }} /></View>)}<Text style={{ color: colors.text, fontWeight: '700' }}>Replies</Text>{comments.map(comment => <View key={comment.id}><Text style={{ color: colors.blue }}>{comment.author?.name}</Text><Text style={{ color: colors.text, lineHeight: 23 }}>{comment.text}</Text></View>)}{!comments.length && !error ? <Text style={{ color: colors.muted }}>No replies yet</Text> : null}</View> : <WallPostCard post={post} session={session} updatePost={setPost} onComment={() => setCommentOpen(true)} onRemove={onClose} onEdit={() => setCommentOpen(true)} /> : null}
    </ScrollView>
    <WallToast />
    {!legacy ? <CommentsModal post={commentOpen ? post : null} session={session} onClose={() => setCommentOpen(false)} updatePost={setPost} /> : null}
  </View>;
}
