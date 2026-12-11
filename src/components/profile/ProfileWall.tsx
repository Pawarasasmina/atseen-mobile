import { SeenEye } from '../SeenEye';
﻿import { useRef, useState } from 'react';
import { Alert, Pressable, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { api, WEB_BASE_URL } from '../../services/api';
import { colors } from '../../theme';
import { compact, relativeTime } from '../../utils/format';
import type { Engagement, Session, WallPost } from '../../types';
import { IconButton } from './ProfilePrimitives';
import { ProfileSheet, SheetRow } from './ProfileSheets';
import { Avatar } from '../Avatar';
import { SeenAudio, SeenMedia } from '../SeenMedia';
import { WallEngagement } from '../WallEngagement';
const contexts: Record<string, string> = { RESTAURANT: 'Food', PLACE: 'Places', RIGHT_NOW: 'Right now', COFFEE: 'Coffee', TRAVEL: 'Travel', FITNESS: 'Fitness', LIFESTYLE: 'Lifestyle', BUSINESS: 'Business' };
const emojis: Record<string, string> = { like: '🤝', love: '❤️', fire: '🔥', care: '✨', LIKE: '🤝', LOVE: '❤️', FIRE: '🔥', CLAP: '👏' };
Object.assign(emojis, { clap: '👏', wow: '😮', laugh: '😂', see_you: '👁️', sad: '😢', phone: '📞', strong: '💪', pray: '🙏', useful: '💡' });
export function ProfileWallPreview({ post, session, onUpdate, onComments, openWeb }: { post: WallPost; session: Session; onUpdate: (post: WallPost) => void; onComments: (post: WallPost) => void; openWeb: (path: string) => void }) {
  const [menu, setMenu] = useState<'options' | 'reactions' | 'share' | 'edit' | null>(null);
  const [busy, setBusy] = useState(false);
  const [editText, setEditText] = useState(post.text);
  const locked = useRef(false);
  const id = post.originalPostId || post.id;
  const run = async (action: () => Promise<{ engagement?: Engagement; post?: WallPost }>) => { if (locked.current) return; locked.current = true; setBusy(true); try { const result = await action(); onUpdate(result.post || { ...post, ...result.engagement }); setMenu(null); } catch (e) { Alert.alert('Could not update note', e instanceof Error ? e.message : 'Please retry.'); } finally { locked.current = false; setBusy(false); } };
  const legacy = Boolean(post.author);
  const topReactions = post.topReactions || post.reactions?.slice().sort((a, b) => b.count - a.count).map((item) => item.reaction) || [];
  const target = legacy ? `/posts/${id}` : `/profile/${post.creator?.username || session.user.username || ''}`;
  const isOwner = !post.shareId && String(post.creator?.id || post.creator?._id || post.author?.id || post.author?._id || '') === String(session.user.id || session.user._id || '');
  const edit = async () => {
    if (!legacy || !isOwner || locked.current || !editText.trim()) return;
    locked.current = true; setBusy(true);
    try { onUpdate((await api.editFeedPost(post, editText.trim())).post); setMenu(null); }
    catch (e) { Alert.alert('Could not edit note', String(e)); }
    finally { locked.current = false; setBusy(false); }
  };
  const archive = () => { if (!legacy || !isOwner) return; Alert.alert('Archive note?', 'This note will stay in your existing Archive.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Archive', onPress: async () => {
    if (locked.current) return; locked.current = true; setBusy(true);
    try { await api.archiveFeedPost(id); onUpdate({ ...post, archived: true }); setMenu(null); }
    catch (e) { Alert.alert('Could not archive note', String(e)); }
    finally { locked.current = false; setBusy(false); }
  } }]); };
  const lifecycle = (action: 'bump' | 'resolution', payload = {}) => run(() => api.wallPostAction(id, action, payload));
  return <View style={s.post}>
    <View style={s.author}><Avatar size={38} user={post.author || post.creator} /><Text style={s.authorName}>{isOwner ? 'You' : post.author?.name || post.creator?.name || 'Member'}</Text></View>
    <View style={s.metadata}><Text numberOfLines={1} style={s.meta}><Text style={s.category}>{post.postType || contexts[post.context || ''] || post.context || 'Note'}</Text>{[relativeTime(post.createdAt), post.location?.split(',')[0]].filter(Boolean).map(value => ` · ${value}`).join('')}</Text><View accessibilityLabel={post.viewCount === undefined ? 'View count unavailable' : `${post.viewCount} views`} style={s.views}><SeenEye size={11} color={colors.faint} /><Text style={s.meta}>{post.viewCount === undefined ? '—' : compact(post.viewCount)}</Text></View><IconButton label="Note options" icon="more-horizontal" onPress={() => setMenu('options')} size={14} /></View>
    {post.price != null ? <Text style={s.price}>{post.currency} {post.price}</Text> : null}
    <Pressable onPress={() => onComments(post)}><Text style={s.text}>{post.text}</Text></Pressable>
    {post.media?.map((media, index) => <View key={media.id || index} style={s.media}>{/audio/i.test(media.type || media.mediaType || '') ? <SeenAudio active uri={media.url || media.secureUrl || ''} /> : <SeenMedia active={false} media={{ ...media, mediaType: media.type || media.mediaType }} />}</View>)}
    {isOwner && post.needsExpiryPrompt && post.expiryPromptKind === 'availability' && !post.isClosed ? <View style={s.availability}><View style={s.flex}><Text style={s.availableTitle}>Still available?</Text><Text style={s.meta}>Posted {relativeTime(post.createdAt)} ago</Text></View>{post.canBump ? <Pressable disabled={busy} onPress={() => lifecycle('bump')}><Text style={s.category}>Yes, bump</Text></Pressable> : null}<Pressable disabled={busy} onPress={() => lifecycle('resolution', { solved: true })}><Text style={s.count}>Close</Text></Pressable></View> : null}
    {isOwner && post.canResolve && post.expiryPromptKind !== 'availability' ? <Pressable disabled={busy} onPress={() => lifecycle('resolution', { solved: !post.resolvedAt })} style={s.resolve}><Text style={s.resolveText}>{post.resolvedAt ? '✓ Solved · Reopen' : '✓ Mark as solved'}</Text></Pressable> : null}
    {post.isClosed ? <Text style={[s.resolveText, { marginLeft: 48, marginTop: 12 }]}>{post.resolvedAt ? post.expiryPromptKind === 'availability' ? 'Closed' : 'Solved' : 'Expired'}</Text> : null}
    {legacy ? <WallEngagement post={post} session={session} updatePost={onUpdate} onOpenComments={() => onComments(post)} showCommentsLink /> : <View style={s.bar}><Pressable disabled={busy} hitSlop={8} accessibilityLabel="Note reactions" onPress={() => setMenu('reactions')} style={s.reaction}><Text style={s.emoji}>{topReactions.slice(0, 3).map((r) => emojis[r] || '').join('') || '🤝'}</Text><Text style={s.count}>{compact(post.reactionCount ?? post.supportCount ?? 0)}</Text></Pressable><Pressable hitSlop={10} accessibilityLabel="Note comments" onPress={() => onComments(post)} style={s.comments}><Feather name="message-circle" color={colors.muted} size={16} /><Text style={s.count}>{compact(post.commentCount || 0)}</Text></Pressable><View style={s.flex} /><IconButton disabled={busy} label={post.viewerSaved ? 'Unsave note' : 'Save note'} icon="bookmark" color={post.viewerSaved ? colors.blue : colors.muted} onPress={() => run(() => api.toggleWallSave(id, post.shareId, session.accessToken))} /><IconButton label="Share note" icon="send" color={colors.muted} onPress={() => setMenu('share')} /></View>}
    {menu ? <ProfileSheet title={menu === 'reactions' ? 'Reactions' : menu === 'share' ? 'Share note' : menu === 'edit' ? 'Edit note' : 'Your note'} onClose={() => { if (!busy) setMenu(null); }}>
      {menu === 'edit' ? <><TextInput accessibilityLabel="Note text" editable={!busy} multiline maxLength={legacy ? 2000 : 1200} value={editText} onChangeText={setEditText} style={{ color: colors.text, minHeight: 100, maxHeight: 200, fontSize: 14, textAlignVertical: 'top' }} /><SheetRow title="Save note" disabled={busy || !editText.trim()} onPress={edit} /></> : menu === 'reactions' ? ['like', 'love', 'care', 'fire'].map((r) => <SheetRow key={r} disabled={busy} title={`${emojis[r]} ${r}${post.viewerReaction === r ? ' · Selected' : ''}`} onPress={() => run(() => legacy ? api.reactToFeedPost(id, post.viewerReaction === r ? '' : r) : api.reactToWall(id, r, post.shareId, session.accessToken))} />) : menu === 'share' ? <><SheetRow title="Share link" onPress={() => Share.share({ message: `${post.text}\n${WEB_BASE_URL}${target}` }).catch((e) => Alert.alert('Could not share', String(e)))} /><SheetRow disabled={busy} title={post.viewerShared ? 'Remove repost' : 'Repost to your Wall'} onPress={() => run(() => legacy ? api.shareFeedPost(id) : api.toggleWallShare(id, '', session.accessToken))} /></> : <><SheetRow title="Open note" onPress={() => { setMenu(null); onComments(post); }} />{isOwner && legacy ? <><SheetRow title="Edit note" onPress={() => { setEditText(post.text); setMenu('edit'); }} /><SheetRow disabled={busy} title="Archive note" onPress={archive} /></> : legacy ? <SheetRow title="Manage note" onPress={() => { setMenu(null); openWeb(target); }} /> : null}</>}{busy ? <Text style={s.meta}>Saving…</Text> : null}
    </ProfileSheet> : null}
  </View>;
}
const s = StyleSheet.create({
  author: { flexDirection: 'row', alignItems: 'center', gap: 10 }, authorName: { fontSize: 13.5, fontWeight: '700', color: colors.text }, category: { color: colors.blue, fontSize: 11.5, fontWeight: '700' }, price: { alignSelf: 'flex-start', marginLeft: 48, marginTop: 10, borderWidth: 1, borderColor: '#34495D', backgroundColor: '#1C2731', borderRadius: 18, paddingHorizontal: 11, paddingVertical: 5, color: '#BFE3FF', fontSize: 13, fontWeight: '700' }, media: { marginLeft: 48, marginTop: 12, width: 168, height: 168, borderRadius: 13, overflow: 'hidden' }, availability: { flexDirection: 'row', alignItems: 'center', gap: 15, marginLeft: 48, padding: 13, marginTop: 12, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: '#151719' }, availableTitle: { color: colors.text, fontSize: 12, fontWeight: '700', marginBottom: 5 }, resolve: { paddingVertical: 12, marginLeft: 48 }, resolveText: { color: '#84D6AA', fontSize: 12, fontWeight: '700' }, post: { paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,.045)' }, metadata: { marginLeft: 48, marginTop: -15, flexDirection: 'row', alignItems: 'center', gap: 8 }, meta: { fontSize: 10.5, color: colors.faint, flexShrink: 1 }, views: { flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: 'auto' }, text: { color: 'rgba(255,255,255,.92)', fontSize: 15, lineHeight: 24, marginTop: 10, marginLeft: 48 }, bar: { flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 9 }, reaction: { flexDirection: 'row', gap: 6, alignItems: 'center', backgroundColor: 'rgba(255,255,255,.04)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, marginLeft: -10 }, emoji: { fontSize: 11 }, count: { fontSize: 11, color: colors.muted, fontWeight: '600' }, comments: { flexDirection: 'row', alignItems: 'center', gap: 5 }, flex: { flex: 1 } });
