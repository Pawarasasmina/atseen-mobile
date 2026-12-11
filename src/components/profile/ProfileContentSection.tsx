import { useCallback, useEffect, useRef, useState, useMemo, type ReactNode } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ScrollViewProps } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { api } from '../../services/api';
import type { DreamData, ExperiencePublication, ProfileSeries, Session, UnifiedProfile, WallPost } from '../../types';
import { profileSeenTiles } from '../../utils/profileContent';
import { normalizeWallPost, updateWallPost } from '../../utils/wall';
import { ContentTile, SectionHeading } from './ProfilePrimitives';
import { PublicDreamSection } from './PublicDreamSection';
import { ProfileSheet } from './ProfileSheets';
import { WallPostCard } from '../wall/WallPostCard';
import { WallNoteScreen } from '../../screens/WallNoteScreen';

type Props = { listHeader?: ReactNode; listFooter?: ReactNode; scrollProps?: Pick<ScrollViewProps, 'contentContainerStyle' | 'refreshControl'>;  onCreateSeen?: () => void; onOpenWall?: () => void; data: UnifiedProfile; session: Session; width: number; onOpenSeen: (seen: ExperiencePublication) => void; dreamSection?: ReactNode; drafts?: ExperiencePublication[]; onOpenDrafts?: () => void; onPostUpdate?: (post: WallPost) => void };
type Saved = Awaited<ReturnType<typeof api.getProfileSaved>>;
export function ProfileContentSection({ listHeader, listFooter, scrollProps, data, session, width, onOpenSeen, dreamSection, onCreateSeen, onOpenWall, drafts = [], onOpenDrafts, onPostUpdate }: Props) {
  const username = data.profile.username || '';
  const [savedDenied, setSavedDenied] = useState(false);
  const owner = Boolean(data.viewerCapabilities?.isOwner), canSaved = owner || Boolean(data.viewerCapabilities?.canViewSaved) && !savedDenied;
  const [tab, setTab] = useState<'seens' | 'reposts' | 'saved'>('seens');
  const [saved, setSaved] = useState<Saved | null>(null), [savedBusy, setSavedBusy] = useState(false), [savedError, setSavedError] = useState('');
  const [dream, setDream] = useState<DreamData>({}), [dreamError, setDreamError] = useState('');
  const [series, setSeries] = useState<ProfileSeries | null>(null), [comment, setComment] = useState<WallPost | null>(null), [editing, setEditing] = useState<WallPost | null>(null), [editText, setEditText] = useState(''), [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState('');
  const [ownPosts, setOwnPosts] = useState(() => (data.wallPosts || []).map(normalizeWallPost)), [sharedPosts, setSharedPosts] = useState(() => (data.sharedWallPosts || []).map(normalizeWallPost));
  const [sharedSeens, setSharedSeens] = useState<ExperiencePublication[]>((data.sharedSeens || []) as ExperiencePublication[]);
  const savedLock = useRef(false), revision = useRef(0), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; revision.current++; }; }, []);
  useEffect(() => { setOwnPosts((data.wallPosts || []).map(normalizeWallPost)); setSharedPosts((data.sharedWallPosts || []).map(normalizeWallPost)); setSharedSeens((data.sharedSeens || []) as ExperiencePublication[]); }, [data.wallPosts, data.sharedWallPosts, data.sharedSeens]);
  useEffect(() => { if (!canSaved) { revision.current++; savedLock.current = false; setSavedBusy(false); setSaved(null); setTab(current => current === 'saved' ? 'seens' : current); } }, [canSaved]);
  useEffect(() => { setSavedDenied(false); }, [data.viewerCapabilities, data.profile.savedPlacesVisibility]);
  const refreshDream = useCallback(async () => { const result = await api.getDream(username, session.accessToken); if (alive.current) { setDream(result); setDreamError(''); } }, [username, session.accessToken]);
  useEffect(() => { if (!owner && data.profile.isCreator) void refreshDream().catch(reason => { if (alive.current) setDreamError(reason instanceof Error ? reason.message : 'Dream could not load.'); }); }, [owner, data.profile.isCreator, refreshDream]);
  const loadSaved = useCallback(async (page = 1) => {
    if (!canSaved || savedLock.current) return;
    savedLock.current = true; setSavedBusy(true); setSavedError(''); const current = revision.current;
    try {
      const result = await api.getProfileSaved(username, page);
      if (!alive.current || revision.current !== current) return;
      setSaved(old => page === 1 || !old ? result : { ...result, items: [...old.items, ...result.items].filter((item, index, all) => all.findIndex(other => other.id === item.id) === index), seens: [...old.seens, ...result.seens].filter((item, index, all) => all.findIndex(other => String(other.id || other._id) === String(item.id || item._id)) === index), wallPosts: [...old.wallPosts, ...result.wallPosts].filter((item, index, all) => all.findIndex(other => other.id === item.id) === index) });
    } catch (reason) {
      if (alive.current && revision.current === current) { if ((reason as { status?: number }).status === 403) { setSavedDenied(true); setSaved(null); setTab('seens'); setSavedError(''); } else setSavedError(reason instanceof Error ? reason.message : 'Saved content could not load.'); }
    } finally { if (revision.current === current) { savedLock.current = false; if (alive.current) setSavedBusy(false); } }
  }, [canSaved, username]);
  useEffect(() => { if (tab === 'saved') void loadSaved(); }, [tab, loadSaved]);
  useEffect(() => {
    if (tab !== 'reposts') return;
    let current = true;
    api.getPublicProfile(username).then(result => { if (current) { setSharedSeens((result.sharedSeens || []) as ExperiencePublication[]); setSharedPosts((result.sharedWallPosts || []).map(normalizeWallPost)); } }).catch(() => {});
    return () => { current = false; };
  }, [tab, username]);
  const update = (post: WallPost) => {
    setOwnPosts(current => updateWallPost(current, post)); setSharedPosts(current => updateWallPost(current, post));
    setComment(current => current && (current.originalPostId || current.id) === (post.originalPostId || post.id) ? { ...post, id: current.id, shareId: current.shareId, sharedBy: current.sharedBy } : current);
    setSaved(current => current ? { ...current, wallPosts: updateWallPost(current.wallPosts, post).filter(item => !owner || post.viewerSaved !== false || (item.originalPostId || item.id) !== (post.originalPostId || post.id)) } : current);
    onPostUpdate?.(post);
  };
  const remove = (id: string, authorId?: string) => {
    const keep = (post: WallPost) => (post.originalPostId || post.id) !== id && (!authorId || String((post.author || post.creator)?.id || (post.author || post.creator)?._id) !== authorId);
    setOwnPosts(current => current.filter(keep)); setSharedPosts(current => current.filter(keep)); setSaved(current => current ? { ...current, wallPosts: current.wallPosts.filter(keep) } : current);
  };
  const edit = async () => { if (!editing || !editText.trim() || editBusy) return; setEditBusy(true); setEditError(''); try { update((await api.editFeedPost(editing, editText.trim())).post); setEditing(null); } catch (reason) { setEditError(reason instanceof Error ? reason.message : 'Could not edit note.'); } finally { setEditBusy(false); } };
  const seens = (tab === 'seens' ? data.seens || [] : tab === 'reposts' ? sharedSeens : saved?.seens || []) as ExperiencePublication[];
  const tiles = useMemo(() => profileSeenTiles(seens, tab === 'seens' ? data.series || [] : []), [seens, tab, data.series]);
  const wallPosts = tab === 'seens' ? ownPosts : tab === 'reposts' ? sharedPosts : saved?.wallPosts || [];
  const tabs = canSaved ? ['seens', 'reposts', 'saved'] as const : ['seens', 'reposts'] as const;
  const tileWidth = (width - 46) / 3;
  const gridTiles: ReactNode[] = [];
  if (tab === 'seens' && owner && drafts.length > 0 && onOpenDrafts) gridTiles.push(<ContentTile key="drafts" width={tileWidth} overlayTitle label="Drafts" count={drafts.length} item={drafts[0]} onPress={onOpenDrafts} />);
  gridTiles.push(...tiles.map(tile => <ContentTile overlayTitle key={tile.key} item={tile.item} series={tile.series} count={tile.series?.seenCount} width={tileWidth} onPress={() => { if (tile.series) setSeries(tile.series); else if (tile.item) onOpenSeen(tile.item); }} />));
  const tileRows: ReactNode[][] = [];
  for (let index = 0; index < gridTiles.length; index += 3) tileRows.push(gridTiles.slice(index, index + 3));
  const rows: { key: string; content: ReactNode }[] = [
    { key: 'section-0', content: <><View style={s.tabs}>{tabs.map(value => <Pressable key={value} accessibilityRole="tab" accessibilityLabel={value === 'seens' ? 'Seens' : value === 'reposts' ? 'Reposts' : 'Saved'} accessibilityState={{ selected: tab === value }} onPress={() => setTab(value)} style={[s.tab, tab === value && s.selectedTab]}><Feather name={value === 'seens' ? 'grid' : value === 'reposts' ? 'repeat' : 'bookmark'} size={19} color={tab === value ? '#fff' : '#66707A'} /></Pressable>)}</View></> },
    ...tileRows.map((row, index) => ({ key: `tiles-${tab}-${index}`, content: <View style={[s.grid, index > 0 && { marginTop: 3 }]}>{row}</View> })),
    { key: 'section-2', content: <>{tab === 'saved' && savedBusy ? <ActivityIndicator color="#9CCBFF" style={s.loader} /> : !tiles.length ? <Pressable accessibilityRole={owner && tab === 'seens' && onCreateSeen ? 'button' : undefined} accessibilityLabel={owner && tab === 'seens' && onCreateSeen ? 'Create your first Seen' : undefined} disabled={!owner || tab !== 'seens' || !onCreateSeen} onPress={onCreateSeen}><Text style={[s.empty, owner && tab === 'seens' && { paddingVertical: 34 }]}>{tab === 'seens' ? owner ? 'Your Seens live here \u2014 create one with \uff0b' : 'No Seens yet.' : tab === 'reposts' ? 'No reshared Seens yet.' : 'No saved Seens yet.'}</Text></Pressable> : null}</> },
    { key: 'section-3', content: <>{savedError ? <Pressable onPress={() => void loadSaved()}><Text style={s.error}>{savedError} Tap to retry.</Text></Pressable> : null}</> },
    { key: 'section-4', content: <>{dreamSection !== undefined ? dreamSection : dream.dream ? <PublicDreamSection session={session} data={dream} person={data.profile} isOwner={owner} onChanged={setDream} onRefresh={refreshDream} /> : dreamError ? <Pressable onPress={() => void refreshDream().catch(() => {})}><Text style={s.error}>{dreamError} Tap to retry.</Text></Pressable> : null}</> },
    { key: 'wall-heading', content: <SectionHeading title="Wall" /> },
    ...wallPosts.map(post => ({ key: `wall-${tab}-${post.id}`, content: <View style={s.wall}><WallPostCard ownerProfile={owner} post={post} session={session} updatePost={update} onComment={setComment} onRemove={remove} onEdit={post => { setEditError(''); setEditing(post); setEditText(post.text); }} /></View> })),
    { key: 'wall-empty', content: <>{!wallPosts.length && !(tab === 'saved' && savedBusy) ? <Text style={s.empty}>{tab === 'seens' ? 'No Wall notes yet.' : tab === 'reposts' ? 'No reshared Wall notes yet.' : 'No saved Wall notes yet.'}</Text> : null}</> },
    { key: 'section-6', content: <>{owner && tab === 'seens' && wallPosts.length > 0 && onOpenWall ? <Pressable accessibilityRole="button" accessibilityLabel="Open Wall" onPress={onOpenWall} style={s.wallSummary}><Text style={s.summaryTitle}>Wall</Text><Text style={s.summaryCount}>{wallPosts.length} {wallPosts.length === 1 ? 'note' : 'notes'}</Text><Feather name="chevron-right" size={13} color="#9CCBFF" /></Pressable> : null}</> },
    { key: 'section-7', content: <>{tab === 'saved' && saved?.pagination.hasMore ? <Pressable disabled={savedBusy} onPress={() => void loadSaved(saved.pagination.page + 1)} style={s.more}><Text style={s.blue}>Load more saved content</Text></Pressable> : null}</> },
  ];
  return <>
    {listHeader !== undefined ? <FlatList style={{ flex: 1 }} {...scrollProps} data={rows} keyExtractor={row => row.key}
      renderItem={({ item }) => <>{item.content}</>} ListHeaderComponent={<>{listHeader}</>} ListFooterComponent={<>{listFooter}</>}
      initialNumToRender={5} maxToRenderPerBatch={4} windowSize={7} removeClippedSubviews={false} /> : rows.map(row => <View key={row.key}>{row.content}</View>)}
    {series ? <ProfileSheet title={series.name} onClose={() => setSeries(null)}><ScrollView style={{ maxHeight: 440 }}><View style={s.grid}>{(data.seens || []).filter(item => item.seriesId === series.id || item.series?.id === series.id).map(item => <ContentTile overlayTitle width={tileWidth} item={item as ExperiencePublication} key={String(item.id || item._id)} onPress={() => { setSeries(null); onOpenSeen(item as ExperiencePublication); }} />)}</View></ScrollView></ProfileSheet> : null}
    <WallNoteScreen post={comment} onClose={() => setComment(null)} session={session} updatePost={update} onRemove={remove} />
    <Modal visible={Boolean(editing)} transparent animationType="slide" onRequestClose={() => { if (!editBusy) setEditing(null); }}><View style={s.overlay}><View style={s.sheet}><Text style={s.title}>Edit note</Text><TextInput value={editText} onChangeText={setEditText} multiline maxLength={2000} style={s.input} />{editError ? <Text accessibilityRole="alert" style={s.error}>{editError}</Text> : null}<Pressable disabled={editBusy || !editText.trim()} onPress={() => void edit()} style={s.more}><Text style={s.blue}>{editBusy ? 'Saving…' : 'Save'}</Text></Pressable><Pressable disabled={editBusy} onPress={() => setEditing(null)}><Text style={s.empty}>Cancel</Text></Pressable></View></View></Modal>
  </>;
}
const s = StyleSheet.create({wallSummary:{flexDirection:'row',alignItems:'center',gap:10,paddingVertical:24,borderTopWidth:1,borderColor:'#FFFFFF14'},summaryTitle:{flex:1,color:'#fff',fontSize:14,fontWeight:'700'},summaryCount:{color:'#727D88',fontSize:11},tabs:{flexDirection:'row',marginTop:20,borderTopWidth:1,borderBottomWidth:1,borderColor:'rgba(255,255,255,.08)'},tab:{flex:1,alignItems:'center',paddingVertical:14},selectedTab:{borderBottomWidth:2,borderBottomColor:'#BFE3FF'},grid:{flexDirection:'row',flexWrap:'wrap',gap:3,marginTop:10},empty:{color:'#727D88',textAlign:'center',fontSize:12,paddingVertical:20},loader:{marginVertical:18},error:{color:'#F17878',fontSize:12,paddingVertical:12},wall:{marginHorizontal:-20},more:{paddingVertical:16,alignItems:'center'},blue:{color:'#9CCBFF',fontSize:13,fontWeight:'700'},overlay:{flex:1,justifyContent:'flex-end',backgroundColor:'rgba(0,0,0,.65)'},sheet:{padding:24,paddingBottom:35,backgroundColor:'#12171E',borderTopLeftRadius:22,borderTopRightRadius:22},title:{color:'#fff',fontSize:19,fontWeight:'700'},input:{color:'#fff',backgroundColor:'#1C2430',borderRadius:14,padding:14,minHeight:110,marginTop:16}});
