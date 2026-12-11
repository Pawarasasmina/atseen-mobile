import { DeferredMount } from './DeferredMount';
import { WallCommentReactionButton } from './CommentReactionButton';
import { WallReactionButton } from './WallReactionButton';
import { WallNoteShareSheet } from './WallNoteShareSheet';
import { showWallToast } from './WallToast';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Avatar } from './Avatar';
import { SeenVoiceComment } from './SeenVoiceComment';
import { SeenAudio } from './SeenMedia';
import { api } from '../services/api';
import { compact, relativeTime, userName } from '../utils/format';
import { colors } from '../theme';
import type { Session, WallComment, WallPost } from '../types';
import { UniversalReportSheet } from './UniversalReportSheet';

const reactions: Record<string, string> = { like: '👍', love: '❤️', care: '🤗', wow: '😮', useful: '💡', fire: '🔥', clap: '👏', laugh: '😂', see_you: '🤝', sad: '😢', phone: '📞', strong: '💪', pray: '🙏', teary: '🥹', admire: '😍', hug: '🫂', hundred: '💯', sparkles: '✨' };
type Props = { post: WallPost; session: Session; updatePost: (post: WallPost) => void };

export function WallComments({ post, session, updatePost, all = false, fixed = false, header, focusReply = 0 }: Props & { all?: boolean; fixed?: boolean; header?: React.ReactNode; focusReply?: number }) {
  const id = post.originalPostId || post.id;
  const [rows, setRows] = useState<WallComment[]>(post.comments || []);
  const [text, setText] = useState('');
  const [reply, setReply] = useState<WallComment | null>(null);
  const [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [voice, setVoice] = useState(false), [expanded, setExpanded] = useState(all), [retry, setRetry] = useState(0);

  const [reporting, setReporting] = useState<WallComment | null>(null);
  const locked = useRef(false);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  useEffect(() => { if (focusReply) input.current?.focus(); }, [focusReply]);
  useEffect(() => { if (post.comments) setRows(post.comments); }, [post.comments]);
  useEffect(() => {
    let alive = true; setLoading(true); setError('');
    api.getFeedPost(id).then(result => { if (alive) setRows(result.post.comments || []); }).catch(reason => { if (alive) setError(reason instanceof Error ? reason.message : 'Could not load replies.'); }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [id, retry]);
  const run = async (action: () => Promise<{ post: WallPost }>, sent = false) => {
    if (locked.current || loading) return false;
    locked.current = true; setBusy(true); setError('');
    try { const result = await action(); setRows(result.post.comments || []); updatePost(result.post); if (sent) { setText(''); setReply(null); setVoice(false); } return true; }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not update reply.'); return false; }
    finally { locked.current = false; setBusy(false); }
  };
  const options = (comment: WallComment) => {
    const mine = String(comment.author?.id || comment.author?._id) === String(session.user.id || session.user._id);
    Alert.alert('Reply options', undefined, mine ? [{ text: 'Delete reply', style: 'destructive', onPress: () => Alert.alert('Delete reply?', 'Replies in this thread will also be removed.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => void run(() => api.deleteWallComment(id, comment.id)) }]) }, { text: 'Cancel', style: 'cancel' }] : [{ text: 'Report reply', onPress: () => setReporting(comment) }, { text: 'Cancel', style: 'cancel' }]);
  };
  const repost = async (comment: WallComment) => {
    if (locked.current) return; locked.current = true; setBusy(true);
    try { const result = await api.repostWallComment(comment.id); setRows(current => current.map(row => row.id === comment.id ? { ...row, viewerReposted: result.reposted, repostCount: result.repostCount } : row)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not repost reply.'); }
    finally { locked.current = false; setBusy(false); }
  };
  const roots = rows.filter(comment => !comment.parentCommentId || !rows.some(parent => parent.id === comment.parentCommentId));
  const render = (comment: WallComment, ancestors = new Set<string>(), depth = 0): React.ReactNode => {
    if (ancestors.has(comment.id)) return null;
    const next = new Set([...ancestors, comment.id]);
    const mine = String(comment.author?.id || comment.author?._id) === String(session.user.id || session.user._id);
    return <View key={comment.id} style={s.comment}><Avatar size={24} user={comment.author} /><View style={s.commentBody}><Text style={s.commentText}><Text style={s.commentName}>{comment.author?.username ? `@${comment.author.username}` : userName(comment.author)} </Text>{comment.text}</Text>{comment.audio?.url ? <SeenAudio active uri={comment.audio.url} /> : null}<View style={s.commentActions}><WallCommentReactionButton item={comment} id={id} disabled={busy || loading} onUpdate={nextPost => { setRows(nextPost.comments || []); updatePost(nextPost); }} /><Pressable disabled={busy} onPress={() => { setReply(comment); input.current?.focus(); }} style={s.smallAction}><Text style={s.muted}>Reply</Text></Pressable>{!mine ? <Pressable accessibilityLabel={comment.viewerReposted ? 'Remove reply repost' : 'Repost reply'} disabled={busy} onPress={() => void repost(comment)} style={s.smallAction}><Ionicons name="repeat" color={comment.viewerReposted ? colors.blue : colors.faint} size={15} /><Text style={s.muted}>{comment.repostCount || ''}</Text></Pressable> : null}<Text style={s.time}>{relativeTime(comment.createdAt)}</Text><Pressable accessibilityLabel="Reply options" disabled={busy} onPress={() => options(comment)} style={s.smallAction}><Ionicons name="ellipsis-horizontal" color={colors.faint} size={16} /></Pressable></View><View style={depth < 2 ? s.thread : undefined}>{rows.filter(row => row.parentCommentId === comment.id).map(child => render(child, next, depth + 1))}</View></View></View>;
  };
  const replies = <><Text style={s.heading}>Replies{rows.length ? ` · ${rows.length}` : ''}</Text>{loading ? <ActivityIndicator color={colors.blue} /> : !rows.length ? <Text style={[s.muted, fixed && { marginTop: 24 }]}>No replies yet — be the first.</Text> : (expanded ? roots : roots.slice(-2)).map(comment => render(comment))}{!expanded && roots.length > 2 ? <Pressable onPress={() => setExpanded(true)} style={s.smallAction}><Text style={s.active}>View all {rows.length} comments</Text></Pressable> : null}{error ? <View><Text style={s.muted}>{error}</Text><Pressable onPress={() => setRetry(value => value + 1)} style={s.smallAction}><Text style={s.active}>Reload replies</Text></Pressable></View> : null}</>;
  const composer = <>{reply ? <View style={s.replyTarget}><Text style={s.muted}>Replying to {userName(reply.author)}</Text><Pressable accessibilityLabel="Cancel reply" hitSlop={8} onPress={() => setReply(null)}><Ionicons name="close" size={18} color={colors.muted} /></Pressable></View> : null}{voice ? <SeenVoiceComment onCancel={() => setVoice(false)} onError={setError} onSend={async (uri, waveform) => { const sent = await run(() => api.voiceCommentOnFeedPost(id, uri, waveform, text.trim(), reply?.id || null), true); if (!sent) throw new Error('Voice reply could not send.'); }} /> : <View style={s.inputRow}><Avatar size={26} user={session.user} /><TextInput ref={input} accessibilityLabel="Write a reply" editable={!busy} multiline maxLength={500} value={text} onChangeText={setText} placeholder="Write a reply…" placeholderTextColor={colors.faint} style={s.input} />{!fixed ? <Pressable accessibilityLabel="Record voice reply" disabled={busy} onPress={() => setVoice(true)} style={s.iconButton}><Ionicons name="mic-outline" size={19} color={colors.blue} /></Pressable> : null}<Pressable accessibilityLabel="Send reply" disabled={busy || !text.trim()} onPress={() => void run(() => api.commentOnFeedPost(id, text.trim(), reply?.id || null), true)} style={s.iconButton}>{busy ? <ActivityIndicator size="small" color={colors.blue} /> : fixed ? <Text style={text.trim() ? s.postLabel : s.muted}>Post</Text> : <Ionicons name="send" size={18} color={text.trim() ? colors.blue : colors.faint} />}</Pressable></View>}</>;
  const reportSheet = <UniversalReportSheet visible={Boolean(reporting)} title="Report reply" onClose={() => setReporting(null)} onSubmit={(reason) => api.reportWallComment(id, reporting!.id, reason)} />;
  return fixed ? <View style={{ flex: 1 }}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 24 }}>{header}<View style={{ paddingHorizontal: 16, paddingTop: 20 }}>{replies}</View></ScrollView><View style={s.fixedComposer}>{composer}</View>{reportSheet}</View> : <View style={s.comments}>{replies}{composer}{reportSheet}</View>;
}

export function WallEngagement({ post, session, updatePost, onOpenComments, showCommentsLink = true }: Props & { onOpenComments?: () => void; showCommentsLink?: boolean }) {
  const id = post.originalPostId || post.id;
  const mine = String((post.author || post.creator)?.id || (post.author || post.creator)?._id) === String(session.user.id || session.user._id);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [reactorsOpen, setReactorsOpen] = useState(false), [sendOpen, setSendOpen] = useState(false), [busy, setBusy] = useState(false);
  const [reactors, setReactors] = useState<Awaited<ReturnType<typeof api.getWallReactors>> | null>(null), [error, setError] = useState(''), [retry, setRetry] = useState(0);
  const locked = useRef(false);
  const run = async (action: () => Promise<{ post: WallPost }>, savedToast = false) => {
    if (locked.current) return; locked.current = true; setBusy(true);
    try { const result = await action(); if (savedToast) showWallToast(result.post.viewerSaved ? 'Saved · find it in your profile' : 'Removed from saved'); updatePost(result.post); } catch (reason) { Alert.alert('Could not update note', reason instanceof Error ? reason.message : 'Please retry.'); }
    finally { locked.current = false; setBusy(false); }
  };
  useEffect(() => { if (!reactorsOpen) return; let alive = true; setReactors(null); setError(''); api.getWallReactors(id).then(result => { if (alive) setReactors(result); }).catch(reason => { if (alive) setError(reason instanceof Error ? reason.message : 'Could not load reactions.'); }); return () => { alive = false; }; }, [id, reactorsOpen, retry]);




  const join = !mine && !post.isClosed && !post.resolvedAt && (post.topic === 'Meet people' || post.postType === 'Company');
  return <View>
    <View style={s.bar}>{post.reactorPreviews?.length ? <Pressable accessibilityLabel="View people who reacted" onPress={() => setReactorsOpen(true)} style={s.faces}>{post.reactorPreviews.slice(0, 2).map(person => <View key={person.id || person._id} style={s.face}><Avatar size={19} user={person} /></View>)}</Pressable> : null}<WallReactionButton post={post} session={session} updatePost={updatePost} disabled={busy} /><Pressable accessibilityLabel="Comments" accessibilityState={onOpenComments ? undefined : { expanded: commentsOpen }} onPress={() => onOpenComments ? onOpenComments() : setCommentsOpen(current => !current)} style={s.action}><Ionicons name="chatbubble-outline" size={17} color={commentsOpen ? colors.blue : colors.faint} /><Text style={s.count}>{compact(post.commentCount)}</Text>{join ? <Text style={s.join}>I’m in</Text> : null}</Pressable>{!mine ? <Pressable accessibilityLabel={post.viewerShared ? 'Remove repost' : 'Repost note'} accessibilityState={{ selected: Boolean(post.viewerShared) }} disabled={busy} onPress={() => void run(() => api.shareFeedPost(id))} style={s.action}><Ionicons name="repeat" size={18} color={post.viewerShared ? colors.blue : colors.faint} />{post.shareCount ? <Text style={s.count}>{compact(post.shareCount)}</Text> : null}</Pressable> : null}<View style={s.spacer} /><Pressable accessibilityLabel={post.viewerSaved ? 'Unsave note' : 'Save note'} disabled={busy} onPress={() => void run(() => api.saveFeedPost(id), true)} style={s.iconButton}><Ionicons name={post.viewerSaved ? 'bookmark' : 'bookmark-outline'} size={17} color={post.viewerSaved ? colors.blue : colors.faint} /></Pressable><Pressable accessibilityLabel="Send note" onPress={() => setSendOpen(true)} style={s.action}><Ionicons name="paper-plane-outline" size={18} color={colors.faint} />{post.privateShareCount ? <Text style={s.count}>{compact(post.privateShareCount)}</Text> : null}</Pressable></View>
    {showCommentsLink && !commentsOpen && Boolean(post.commentCount) ? <Pressable onPress={() => onOpenComments ? onOpenComments() : setCommentsOpen(true)} style={s.viewComments}><Text style={s.muted}>View {post.commentCount} {post.commentCount === 1 ? 'comment' : 'comments'}</Text></Pressable> : null}
    {commentsOpen ? <WallComments post={post} session={session} updatePost={updatePost} /> : null}
    <DeferredMount open={reactorsOpen}><Modal transparent animationType="slide" visible={reactorsOpen} onRequestClose={() => setReactorsOpen(false)}><SafeAreaProvider><View style={s.backdrop}><Pressable accessibilityLabel="Close reactions" onPress={() => setReactorsOpen(false)} style={StyleSheet.absoluteFill} /><SafeAreaView edges={['bottom']} style={s.sheet}><View style={s.sheetHeader}><Text style={s.heading}>Reactions {reactors?.total || ''}</Text><Pressable accessibilityLabel="Close reactions" onPress={() => setReactorsOpen(false)} style={s.iconButton}><Ionicons name="close" color={colors.text} size={22} /></Pressable></View><ScrollView>{error ? <Pressable onPress={() => setRetry(value => value + 1)}><Text style={s.active}>{error} · Retry</Text></Pressable> : !reactors ? <ActivityIndicator color={colors.blue} /> : !reactors.reactions.length ? <Text style={s.muted}>No reactions yet.</Text> : reactors.reactions.map(item => <View key={item.id} style={s.reactorRow}><Avatar size={32} user={item.user} /><Text style={s.reactorName}>{userName(item.user)}</Text><Text style={s.emoji}>{reactions[item.reaction]}</Text></View>)}</ScrollView></SafeAreaView></View></SafeAreaProvider></Modal></DeferredMount>
    <DeferredMount open={sendOpen}><WallNoteShareSheet visible={sendOpen} post={post} session={session} onClose={() => setSendOpen(false)} updatePost={updatePost} /></DeferredMount>
  </View>;
}

const s = StyleSheet.create({
  fixedComposer: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8, backgroundColor: '#0B0D0F' }, postLabel: { color: colors.blue, fontSize: 13, fontWeight: '700' },
  bar: { flexWrap: 'wrap', flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 10 }, faces: { flexDirection: 'row', paddingLeft: 4, minHeight: 36, alignItems: 'center' }, face: { marginLeft: -4, borderWidth: 1, borderColor: colors.bg, borderRadius: 12 }, capsule: { flexDirection: 'row', gap: 5, alignItems: 'center', backgroundColor: '#191B1D', borderRadius: 22, minHeight: 32, paddingHorizontal: 10, borderWidth: 1, borderColor: 'transparent' }, capsuleActive: { borderColor: '#9CCBFF55' }, samples: { fontSize: 12 }, count: { color: colors.muted, fontSize: 11, fontWeight: '700' }, action: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 40 }, iconButton: { minWidth: 30, minHeight: 40, alignItems: 'center', justifyContent: 'center' }, spacer: { flex: 1 }, join: { color: colors.blue, fontSize: 10, fontWeight: '700' }, muted: { color: colors.faint, fontSize: 12, lineHeight: 18 }, active: { color: colors.blue, fontSize: 12 }, viewComments: { paddingVertical: 8 },
  reactionSheet: { maxHeight: '80%', backgroundColor: '#0D1014', borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingBottom: 16 }, handleArea: { minHeight: 36, alignItems: 'center', justifyContent: 'center' }, handle: { width: 32, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,.28)' }, reactionGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 20 }, reactionOption: { width: '20%', minHeight: 70, alignItems: 'center', justifyContent: 'center', borderRadius: 18 }, selectedReaction: { backgroundColor: '#9CCBFF22' }, reactionEmoji: { fontSize: 29 }, reactionCount: { color: colors.faint, fontSize: 10, fontWeight: '700', minHeight: 16, marginTop: 3 }, reactionHint: { color: colors.faint, fontSize: 10, textAlign: 'center', paddingTop: 16, paddingBottom: 14 }, quickLayer: { flex: 1, justifyContent: 'flex-end' }, quickSafe: { alignItems: 'center', paddingHorizontal: 8, paddingBottom: 78 }, quickTray: { flexDirection: 'row', alignItems: 'center', gap: 2, padding: 6, borderRadius: 99, backgroundColor: 'rgba(28,33,43,.98)', borderWidth: 1, borderColor: 'rgba(255,255,255,.09)', shadowColor: '#000', shadowOpacity: .5, shadowRadius: 17, shadowOffset: { width: 0, height: 12 }, elevation: 12 }, quickReaction: { width: 40, height: 40, borderRadius: 99, alignItems: 'center', justifyContent: 'center' }, quickReactionSelected: { backgroundColor: 'rgba(156,203,255,.22)' }, quickEmoji: { fontSize: 25, lineHeight: 32 }, moreReactions: { width: 38, height: 38, borderRadius: 99, backgroundColor: 'rgba(255,255,255,.08)', alignItems: 'center', justifyContent: 'center' }, emoji: { fontSize: 23 }, backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,.55)', justifyContent: 'flex-end', paddingTop: 60 }, sheet: { maxHeight: '90%', backgroundColor: '#12151B', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20 }, sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }, heading: { color: colors.text, fontSize: 14, fontWeight: '700', marginBottom: 10 }, reactorRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 }, reactorName: { color: colors.text, fontSize: 14, flex: 1 },
  comments: { paddingTop: 12 }, comment: { flexDirection: 'row', gap: 8, paddingTop: 10 }, commentBody: { flex: 1, minWidth: 0 }, commentText: { color: colors.text, fontSize: 13, lineHeight: 20 }, commentName: { fontWeight: '700' }, commentActions: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }, smallAction: { flexDirection: 'row', alignItems: 'center', gap: 3, minHeight: 34 }, time: { color: colors.faint, fontSize: 10 }, thread: { borderLeftWidth: 1, borderLeftColor: colors.line, paddingLeft: 6 }, commentReactions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, replyTarget: { flexDirection: 'row', justifyContent: 'space-between', marginVertical: 8 }, inputRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 }, input: { flex: 1, minHeight: 40, maxHeight: 120, color: colors.text, fontSize: 13, paddingHorizontal: 12, paddingVertical: 9, backgroundColor: '#1B1E24', borderRadius: 20 }, search: { color: colors.text, backgroundColor: '#1B1E24', borderRadius: 14, padding: 12, marginBottom: 12 }, peopleList: { maxHeight: 240 }, send: { minHeight: 44, borderRadius: 14, backgroundColor: colors.blue, alignItems: 'center', justifyContent: 'center' }, sendText: { color: '#000', fontSize: 14, fontWeight: '700' }, external: { flexDirection: 'row', justifyContent: 'space-around', marginTop: 10 },
});
