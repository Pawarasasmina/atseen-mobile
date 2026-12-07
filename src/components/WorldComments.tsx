import { useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { api } from '../services/api';
import { Avatar } from './Avatar';
import { MemberBadges } from './MemberBadges';
import { SeenAudio } from './SeenMedia';
import { SeenVoiceComment } from './SeenVoiceComment';
import { commentRows } from '../utils/seenComments';
import { userName } from '../utils/format';
import type { Engagement, SeenComment, Session } from '../types';

export function WorldComments({ id, session, engagement, onUpdate }: { id: string; session: Session; engagement: Engagement; onUpdate: (value: Engagement) => void }) {
  const [text, setText] = useState(''), [reply, setReply] = useState<SeenComment | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [voice, setVoice] = useState(false);
  const lock = useRef(false);
  const run = async (action: () => Promise<{ engagement: Engagement }>, posted = false, rethrow = false) => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError('');
    try { onUpdate((await action()).engagement); if (posted) { setText(''); setReply(null); setVoice(false); Keyboard.dismiss(); } }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not update comments. Please retry.'); if (rethrow) throw reason; }
    finally { lock.current = false; setBusy(false); }
  };
  return <View style={s.section}><Text style={s.label}>Comments · {engagement.commentCount || 0}</Text>
    {commentRows(engagement.comments || []).map(({ comment, nested }) => <View key={comment.id} style={[s.row, nested && { marginLeft: 28 }]}><Avatar user={comment.author} size={24} /><View style={s.flex}>
      <Text style={s.text}><Text style={s.name}>@{comment.author?.username || userName(comment.author)}</Text><MemberBadges user={comment.author} /> {comment.text}</Text>
      {comment.audio?.url ? <SeenAudio uri={comment.audio.url} active /> : null}
      <View style={s.actions}><Pressable accessibilityRole="button" accessibilityLabel={`${comment.viewerReaction ? 'Unlike' : 'Like'} comment by ${userName(comment.author)}`} disabled={busy} onPress={() => void run(() => api.reactToSeenComment(id, comment.id, Boolean(comment.viewerReaction), session.accessToken))} style={s.like}><Feather name="heart" size={12} color={comment.viewerReaction ? '#9CCBFF' : '#707780'} /><Text style={s.small}>{comment.reactionCount || 0}</Text></Pressable><Pressable disabled={busy} onPress={() => setReply(comment)}><Text style={s.small}>Reply</Text></Pressable></View>
    </View></View>)}
    {reply ? <View style={s.reply}><Text style={s.small}>Replying to @{reply.author?.username || userName(reply.author)}</Text><Pressable accessibilityLabel="Cancel reply" disabled={busy} onPress={() => setReply(null)}><Feather name="x" size={15} color="#9CCBFF" /></Pressable></View> : null}
    {voice ? <SeenVoiceComment onCancel={() => setVoice(false)} onError={setError} onSend={(uri, waveform) => run(() => api.voiceCommentOnSeen(id, uri, text.trim(), waveform, session.accessToken, reply?.id), true, true)} /> : null}
    <View style={s.composer}><Avatar user={session.user} size={24} /><TextInput accessibilityLabel="World comment" editable={!busy} value={text} onChangeText={setText} maxLength={500} placeholder="Add a comment…" placeholderTextColor="#707780" style={s.input} /><Pressable accessibilityLabel="Record voice comment" disabled={busy} onPress={() => setVoice(value => !value)}><Feather name="mic" size={16} color="#707780" /></Pressable><Pressable accessibilityLabel="Post World comment" disabled={busy || !text.trim()} onPress={() => void run(() => api.commentOnSeen(id, text.trim(), session.accessToken, reply?.id), true)}>{busy ? <ActivityIndicator size="small" color="#9CCBFF" /> : <Text style={[s.post, !text.trim() && { opacity: .5 }]}>Post</Text>}</Pressable></View>
    {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
  </View>;
}
const s = StyleSheet.create({ section: { marginTop: 28 }, label: { color: '#78828E', fontSize: 11, letterSpacing: 1.2, fontWeight: '700', marginBottom: 16 }, row: { flexDirection: 'row', gap: 9, marginBottom: 17 }, flex: { flex: 1 }, text: { color: '#EDF2F7', fontSize: 12, lineHeight: 18 }, name: { color: '#9CCBFF', fontWeight: '800' }, actions: { flexDirection: 'row', gap: 14, marginTop: 5 }, small: { color: '#78828E', fontSize: 10 }, like: { flexDirection: 'row', gap: 5, alignItems: 'center' }, composer: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 5 }, input: { flex: 1, minHeight: 38, color: '#fff', fontSize: 12, borderRadius: 22, borderWidth: 1, borderColor: '#282D35', backgroundColor: '#11161D', paddingHorizontal: 13 }, post: { color: '#9CCBFF', fontSize: 12, fontWeight: '800' }, error: { color: '#F3A4A4', fontSize: 12, marginTop: 10 }, reply: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 8 } });
