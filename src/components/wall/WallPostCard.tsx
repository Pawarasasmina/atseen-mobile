import { VoiceTranslationPanel } from '../VoiceTranslationPanel';
import { useNativeNavigation } from '../NativeNavigation';
import { DeferredMount } from '../DeferredMount';
import { SeenEye } from '../SeenEye';
import { useSeenRecommendationTracking } from '../useSeenRecommendationTracking';
import { memo, useEffect, useRef, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Avatar } from '../Avatar';
import { SeenAudio, SeenMedia } from '../SeenMedia';
import { WallEngagement } from '../WallEngagement';
import { api } from '../../services/api';
import { colors } from '../../theme';
import { compact, relativeTime, userName } from '../../utils/format';
import type { Session, WallPost } from '../../types';
import { wallStyles as styles, wallContextLabels as contextLabels } from './WallPresentation';
import { UniversalReportSheet } from '../UniversalReportSheet';

export const WallPostCard = memo(function WallPostCard({ active, onComment, onRemove, onEdit, post, session, updatePost, grid = false, searchPreview = false, detail = false, menuRequest = 0, ownerProfile = false }: { active?: boolean; ownerProfile?: boolean; onComment: (post: WallPost) => void; onRemove: (id: string, authorId?: string) => void; onEdit: (post: WallPost) => void; post: WallPost; session: Session; updatePost: (post: WallPost) => void; grid?: boolean; searchPreview?: boolean; detail?: boolean; menuRequest?: number }) {
  const { openAppLink, nativeDestination } = useNativeNavigation();
  const [busy, setBusy] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [menu, setMenu] = useState<{ title: string; items: { text: string; onPress?: () => void; style?: string }[] } | null>(null);
  const showMenu = (title: string, items: { text: string; onPress?: () => void; style?: string }[]) => setMenu({ title, items });
  const locked = useRef(false);
  const id = post.originalPostId || post.id;
  const author = post.author || post.creator;
  const mediaActive = active ?? !searchPreview;
  useSeenRecommendationTracking({ id, creator: author, category: post.topic || post.context, recommendationBatchId: post.recommendationBatchId }, Boolean(active) && !menu && !reportOpen, session.accessToken, 'feed_post');
  const isMine = String(author?.id || author?._id) === String(session.user.id || session.user._id);
  const action = async (kind: 'hide' | 'report' | 'block-author' | 'archive' | 'delete' | 'bump' | 'resolution', payload = {}) => {
    if (locked.current) return;
    locked.current = true; setBusy(true);
    try {
      const result = await api.wallPostAction(id, kind, payload);
      if (result.post) updatePost(result.post);
      if (['hide', 'block-author', 'archive', 'delete'].includes(kind)) onRemove(id, kind === 'block-author' ? String(author?.id || author?._id) : undefined);
    } catch (error) { Alert.alert('Action failed', error instanceof Error ? error.message : 'Please retry.'); }
    finally { locked.current = false; setBusy(false); }
  };
  const options = () => showMenu('Note options', isMine ? [
    ...(post.canEdit ? [{ text: 'Edit note', onPress: () => onEdit(post) }] : []),
    ...(post.canResolve ? [{ text: post.resolvedAt ? 'Reopen note' : 'Mark as solved', onPress: () => action('resolution', { solved: !post.resolvedAt }) }] : []),
    ...(post.canBump ? [{ text: 'Bring back up', onPress: () => action('bump') }] : []),
    { text: 'Archive', onPress: () => action('archive') },
    { text: 'Delete', style: 'destructive' as const, onPress: () => Alert.alert('Delete note?', 'This permanently deletes your note.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => action('delete') }]) },
    { text: 'Cancel', style: 'cancel' },
  ] : [
    { text: 'Hide note', onPress: () => action('hide', { reason: 'NOT_USEFUL' }) },
    { text: 'Report note', onPress: () => setReportOpen(true) },
    { text: 'Block author', style: 'destructive', onPress: () => Alert.alert('Block author?', 'Their posts will be removed from your feed.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Block', style: 'destructive', onPress: () => action('block-author') }]) },
    { text: 'Cancel', style: 'cancel' },
  ]);

  useEffect(() => { if (menuRequest) options(); }, [menuRequest]);
  if (grid) return <Pressable accessibilityLabel={`Open note by ${userName(author)}`} onPress={() => onComment(post)} style={styles.gridCard}><View style={styles.gridMedia}>{post.media?.[0] ? <SeenMedia active={false} media={{ ...post.media[0], mediaType: post.media[0].type }} /> : <Text numberOfLines={7} style={styles.gridText}>{post.text}</Text>}</View><Text style={styles.gridPrice}>{post.price != null ? `${post.currency || ''} ${post.price}` : post.postType || post.context || 'Note'}</Text><Text numberOfLines={2} style={styles.gridCaption}>{post.text}</Text><Text numberOfLines={1} style={styles.metaText}>{userName(author)} &#183; {post.location || 'Worldwide'}</Text></Pressable>;
  return <>{nativeDestination}<DeferredMount open={reportOpen}><UniversalReportSheet visible={reportOpen} title="Report note" onClose={() => setReportOpen(false)} onSubmit={(reason) => action('report', { reason })} /></DeferredMount><DeferredMount open={Boolean(menu)}><Modal transparent animationType="fade" visible={Boolean(menu)} onRequestClose={() => setMenu(null)}><View style={styles.modalBackdrop}><View style={styles.sheet}><Text style={styles.sheetTitle}>{menu?.title}</Text><ScrollView>{menu?.items.map((item, index) => <Pressable key={index} accessibilityRole="button" onPress={() => { setMenu(null); item.onPress?.(); }} style={{ paddingVertical: 16 }}><Text style={{ color: item.style === 'destructive' ? colors.danger : colors.text, fontSize: 15 }}>{item.text}</Text></Pressable>)}</ScrollView><Pressable onPress={() => setMenu(null)}><Text style={styles.searchNotice}>Close</Text></Pressable></View></View></Modal></DeferredMount><View style={[styles.postCard, detail && { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 16 }]}>
    {post.sharedBy ? <Text style={styles.sharedLine}>{userName(post.sharedBy)} reposted</Text> : null}
    <View style={styles.postTop}><Avatar size={36} user={author} /><View style={styles.postMeta}><View style={styles.authorLine}><Text numberOfLines={1} style={styles.authorName}>{isMine ? 'You' : author?.username ? <><Text style={{ color: colors.blue }}>@</Text>{author.username}</> : userName(author)}</Text>{author?.verified || author?.isVerified ? <Ionicons color={colors.blue} name="checkmark-circle" size={12} /> : null}</View><Text numberOfLines={1} style={styles.metaText}><Text style={styles.activeText}>{post.postType || contextLabels[post.context || ''] || post.context || 'Note'}</Text>{post.rightNow ? ' \u00b7 now' : ''} &#183; {relativeTime(post.feedCreatedAt || post.createdAt)}{post.location ? ` \u00b7 ${post.location}` : ''}</Text></View>{!detail ? <><SeenEye size={12} color={colors.faint} /><Text style={styles.metaText}>{compact(post.viewCount)}</Text><Pressable disabled={busy} accessibilityLabel="Note options" onPress={options} hitSlop={12}><Ionicons color={colors.faint} name="ellipsis-horizontal" size={18} /></Pressable></> : null}</View>
    <View style={[styles.postBody, (searchPreview || detail) && styles.searchPostBody]}><Pressable accessibilityRole="button" accessibilityLabel="Open note" disabled={detail} onPress={() => onComment(post)}>{post.shareCaption ? <Text style={styles.shareCaption}>{post.shareCaption}</Text> : null}<Text style={[styles.postText, searchPreview && styles.searchPostText, detail && { fontSize: 16, lineHeight: 26, marginTop: 18 }]}>{post.text}</Text>{post.price != null ? <Text style={styles.gridPrice}>{post.currency} {post.price}</Text> : null}
    </Pressable>{post.businessOffer && !isMine && !post.isClosed && !post.resolvedAt ? <Pressable accessibilityRole="button" accessibilityLabel="Request booking" onPress={() => void openAppLink(`/settings/business?offer=${encodeURIComponent(id)}`)} style={{alignSelf:'flex-start',paddingHorizontal:16,paddingVertical:12,borderRadius:12,backgroundColor:colors.blue,marginVertical:12}}><Text style={{color:'#071523',fontSize:13,fontWeight:'700'}}>Request booking</Text></Pressable> : null}{post.media?.map((media, index) => media.type === 'audio' ? <View key={media.id || index}><SeenAudio active={mediaActive} uri={media.url || ''} /><VoiceTranslationPanel transcript={media.transcript} sourceLanguage={media.transcriptLanguage} /></View> : <View key={media.id || index} style={styles.wallMedia}><SeenMedia active={mediaActive} media={{ ...media, mediaType: media.type }} /></View>)}
    {post.isClosed || post.resolvedAt ? <Text style={styles.metaText}>Closed</Text> : ownerProfile && isMine && post.canResolve ? post.needsExpiryPrompt ? <View style={{ marginTop: 12, padding: 14, borderRadius: 18, backgroundColor: '#151719', borderWidth: 1, borderColor: '#FFFFFF0D', flexDirection: 'row', alignItems: 'center', gap: 12 }}><View style={{ flex: 1 }}><Text style={{ color: colors.text, fontSize: 13, fontWeight: '700' }}>Still available?</Text><Text style={{ color: colors.faint, fontSize: 11, marginTop: 4 }}>Posted {relativeTime(post.createdAt)} ago</Text></View>{post.canBump ? <Pressable accessibilityRole="button" disabled={busy} onPress={() => void action('bump')}><Text style={{ color: colors.blue, fontSize: 12, fontWeight: '700' }}>Yes, bump</Text></Pressable> : null}<Pressable accessibilityRole="button" disabled={busy} onPress={() => void action('resolution', { solved: true })}><Text style={{ color: colors.muted, fontSize: 12, fontWeight: '700' }}>Close</Text></Pressable></View> : <Pressable accessibilityRole="button" disabled={busy} onPress={() => void action('resolution', { solved: true })} style={{ paddingVertical: 14 }}><Text style={{ color: '#8FDDAF', fontSize: 12, fontWeight: '700' }}>Mark as solved</Text></Pressable> : null}
    </View><WallEngagement post={post} session={session} updatePost={updatePost} onOpenComments={() => onComment(post)} showCommentsLink={!detail} />
  </View></>;
});
