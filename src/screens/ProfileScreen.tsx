import { useFirstTimeHintsBlocked } from '../components/FirstTimeHints';
import { professionalAccount } from '../utils/professionalAccount';
import { ProfileStarter } from '../components/profile/ProfileStarter';
import { ProfileWaysToEarn } from '../components/profile/ProfileWaysToEarn';
import { SeenCreateFlow } from '../components/SeenCreateFlow';
import { PublicProfileScreen } from './PublicProfileScreen';
import type { EarnPitch } from '../services/waysToEarnTypes';
import { ProfileBusinessDetails } from '../components/profile/ProfileBusinessDetails';
import { SeenActivitySheet } from '../components/SeenActivitySheet';
import { ProfileContentSection } from '../components/profile/ProfileContentSection';
import { useScreenVisible } from '../components/RetainedTabs';
import { WorldMembershipsScreen } from './WorldMembershipsScreen';
import { creatorPreviewSession } from '../utils/creatorPreview';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, DeviceEventEmitter, FlatList, Image, Linking, Modal, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather, Ionicons } from '@expo/vector-icons';
import { StatusEye } from '../components/StatusEye';
import { YourThingsSheet } from '../components/profile/YourThingsSheet';
import { ArchiveScreen } from '../components/profile/ArchiveScreen';
import { WalletScreen } from '../components/settings/WalletScreen';
import { SettingsScreen } from './SettingsScreen';
import { CreatorDashboardScreen } from '../components/settings/CreatorDashboardScreen';
import { ProfileShareSheet } from '../components/ProfileShareSheet';
import { ShareSheet } from '../components/ShareSheet';
import { ProfileAvatar } from '../components/profile/ProfileAvatar';
import { MemberTicket } from '../components/profile/MemberTicket';
import { ProfileVerifiedBadge } from '../components/profile/ProfileVerifiedBadge';
import { profileDraftPreview } from '../utils/profileCover';
import { profileAvatarWorld } from '../utils/profileAvatar';
import { BottomNav } from '../components/BottomNav';
import { CreateMenu } from '../components/CreateMenu';
import { ScreenState, SkeletonRows } from '../components/ScreenState';
import { ExperiencePreview, IconButton, ProfileImage, SectionHeading, WorldPreview, WorldCreationEntry, recordId } from '../components/profile/ProfilePrimitives';
import { ConnectionsSheet, ProfileForm, ProfileMediaViewer, ProfileSheet, SheetRow, sheetStyles } from '../components/profile/ProfileSheets';
import { OwnerDreamSection } from '../components/profile/OwnerDreamSection';
import { DreamEditor } from '../components/profile/DreamEditor';
import { ProfilePhotosSection } from '../components/profile/ProfilePhotosSection';
import { ProfileHighlights } from '../components/profile/ProfileHighlights';
import { ProfileStatusScreen } from './ProfileStatusScreen';
import { EditProfileScreen } from './EditProfileScreen';
import { SeenDetailsScreen } from './SeenDetailsScreen';
import { WallNoteScreen } from './WallNoteScreen';
import { CommentsModal } from '../components/wall/CommentsModal';
import { api, resolveMediaUrl, WEB_BASE_URL } from '../services/api';
import { colors } from '../theme';
import { compact } from '../utils/format';
import { profileGiftPreviews, profileStatusText, visibleProfileSeen } from '../utils/ownProfile';
import type { CreateTarget, ExperiencePublication, MainTab, PageInfo, ProfileGift, ProfilePhoto, Session, UnifiedProfile, DreamData, WallPost } from '../types';

type FormKind = 'edit' | 'status' | 'dream' | 'direct';
type Collection = 'seens' | 'experiences' | 'drafts' | 'unlocked' | 'archive' | 'saved' | 'link-only';
const publicGridSeen = visibleProfileSeen;

export function ProfileScreen({ onNavigate, onCreate, onDirectAccess, onLogout, session }: { onNavigate: (key: MainTab) => void; onCreate: (target: CreateTarget) => void; onDirectAccess: () => void; onLogout: () => Promise<void>; session: Session }) {
  const screenVisible = useScreenVisible();
  const screenActiveRef = useRef(screenVisible); screenActiveRef.current = screenVisible;
  const { width } = useWindowDimensions();
  const previewAccountId = String(session.user.id || session.user._id || '');
  const [creatorPreview, setCreatorPreview] = useState(() => creatorPreviewSession.read(previewAccountId));
  const [previewNotice, setPreviewNotice] = useState(false);
  useEffect(() => { setCreatorPreview(creatorPreviewSession.read(previewAccountId)); setPreviewNotice(false); }, [previewAccountId]);
  useEffect(() => { if (!previewNotice) return; const timer = setTimeout(() => setPreviewNotice(false), 2800); return () => clearTimeout(timer); }, [previewNotice]);
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<UnifiedProfile | null>(null);
  const dataRef = useRef(data); dataRef.current = data;
  const [dreamData, setDreamData] = useState<DreamData | null>(null);
  const [unreadActivity, setUnreadActivity] = useState(0), [waiting, setWaiting] = useState(0);
  const [gifts, setGifts] = useState<ProfileGift[]>([]);
  const [photos, setPhotos] = useState<ProfilePhoto[]>([]), [stories, setStories] = useState<ProfilePhoto[]>([]);
  const [draftPreview, setDraftPreview] = useState<{ items: ExperiencePublication[]; pagination: PageInfo } | null>(null);
  const [membershipsOpen, setMembershipsOpen] = useState(false);
  const [worldData, setWorldData] = useState<Awaited<ReturnType<typeof api.getWorldManagement>> | null>(null);
  const [loading, setLoading] = useState(true), [refreshing, setRefreshing] = useState(false), [error, setError] = useState('');
  const [sectionErrors, setSectionErrors] = useState<Record<string, string>>({});
  const [publishedSeen, setPublishedSeen] = useState<ExperiencePublication | null>(null);
  const [publishedShareOpen, setPublishedShareOpen] = useState(false);
  useEffect(() => {
    const subscription = DeviceEventEmitter.addListener('seen:published', (publication: ExperiencePublication) => { setPublishedSeen(publication); void latestLoad.current?.(); });
    const refresh = DeviceEventEmitter.addListener('profile:refresh', () => { void latestLoad.current?.(); });
    return () => { subscription.remove(); refresh.remove(); };
  }, []);
  const [form, setForm] = useState<FormKind | null>(null), [connections, setConnections] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false), [ownerMenu, setOwnerMenu] = useState(false), [giftsOpen, setGiftsOpen] = useState(false);
  const [selected, setSelected] = useState<ExperiencePublication | null>(null), [media, setMedia] = useState<{ items: ProfilePhoto[]; index: number } | null>(null);
  const [commentPost, setCommentPost] = useState<WallPost | null>(null);
  const [walletOpen, setWalletOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const [dashboardOpen, setDashboardOpen] = useState(false);
  const [earnPitch, setEarnPitch] = useState<EarnPitch | null>(null);
  const [starterSeenMode, setStarterSeenMode] = useState<'PICK' | 'FREE' | 'ONE_TIME' | null>(null);
  const [exampleProfile, setExampleProfile] = useState<string | null>(null);
  const [profileShareOpen, setProfileShareOpen] = useState(false);
  const [feedArchiveOpen, setFeedArchiveOpen] = useState(false);
  const [collection, setCollection] = useState<Collection | null>(null);
  const [giftBusy, setGiftBusy] = useState(false);
  useFirstTimeHintsBlocked(Boolean(form || connections || createOpen || ownerMenu || giftsOpen || media || commentPost || walletOpen || settingsOpen || archiveOpen || activityOpen || dashboardOpen || starterSeenMode || profileShareOpen || feedArchiveOpen || collection || publishedShareOpen || membershipsOpen));
  const loadLocked = useRef(false), giftLocked = useRef(false);
  const loadPending = useRef(false), latestLoad = useRef<(() => Promise<void>) | null>(null);
  const requestVersion = useRef(0);
  useEffect(() => {
    let alive = true, refresh = 0;
    const subscription = DeviceEventEmitter.addListener('seen:repostChanged', () => {
      const current = ++refresh;
      if (loadLocked.current) { loadPending.current = true; return; }
      const version = ++requestVersion.current;
      api.getUnifiedMe(session.accessToken).then((profile) => { if (alive && refresh === current && requestVersion.current === version) setData(old => old ? { ...profile, profile: { ...profile.profile, profileAccountType: old.profile.profileAccountType } } : profile); }).catch(() => {});
    });
    return () => { alive = false; subscription.remove(); };
  }, [session.accessToken]);
  const openWeb = useCallback((path: string) => { Linking.openURL(`${WEB_BASE_URL}${path}`).catch((e) => Alert.alert('Could not open page', e instanceof Error ? e.message : 'Please retry.')); }, []);
  const load = useCallback(async () => {
    if (loadLocked.current) { loadPending.current = true; return; }
    loadLocked.current = true; const version = ++requestVersion.current; setError('');
    if (!dataRef.current?.profile) setLoading(true);
    try {
      const [unified, account] = await Promise.all([api.getUnifiedMe(session.accessToken), api.getAccountSettings().catch(() => null)]);
      const next = account?.account.profileAccountType ? { ...unified, profile: { ...unified.profile, profileAccountType: account.account.profileAccountType, profileCategory: account.account.profileCategory ?? unified.profile.profileCategory } } : unified;
      if (requestVersion.current !== version) return;
      if (!next?.profile) throw new Error('The profile response was incomplete. Please retry.');
      setData(next); setPhotos(next.media || []); setLoading(false); setSectionErrors({});
      const section = async <T,>(name: string, action: () => Promise<T>, apply: (result: T) => void) => {
        try { const result = await action(); if (requestVersion.current === version) apply(result); }
        catch { if (requestVersion.current === version) setSectionErrors(old => ({ ...old, [name]: name + ' could not load. Pull down to retry.' })); }
      };
      const creator = professionalAccount(next.profile, session.user);
      const world = next.planets?.[0];
      await Promise.all([
        section('Photos', () => api.getProfileMedia(), result => setPhotos(result.media || [])),
        section('Gifts', () => api.getReceivedGifts(), result => setGifts(result.gifts || [])),
        section('Stories', () => api.listWallStories(session.accessToken), result => setStories((result.viewer?.stories || []).map(story => ({ ...story, mediaType: story.mediaType || 'IMAGE' })))),
        creator ? section('Dream', () => api.getDream(next.profile.username || '', session.accessToken), setDreamData) : Promise.resolve(setDreamData(null)),
        world ? section('World', () => api.getWorldManagement(recordId(world)), setWorldData) : Promise.resolve(setWorldData(null)),
        section('Drafts', () => api.listOwnPublications(creator ? 'SEEN,EXPERIENCE' : 'SEEN', 'DRAFT'), setDraftPreview),
        section('Activity', () => api.getProfileActivityCount(), result => setUnreadActivity(result.unreadCount || 0)),
        creator ? section('Direct Access', () => api.listDirectAccessWindows(session.accessToken), result => setWaiting((result.windows || []).filter(item => item.settlementStatus === 'HELD').length)) : Promise.resolve(setWaiting(0)),
      ]);
    } catch (e) { if (requestVersion.current === version) setError(e instanceof Error && e.message ? e.message : 'Profile could not load. Check your connection and retry.'); }
    finally { loadLocked.current = false; if (requestVersion.current === version) { setLoading(false); setRefreshing(false); } if (loadPending.current && latestLoad.current) { loadPending.current = false; void latestLoad.current(); } }
  }, [session.accessToken]);
  useEffect(() => { latestLoad.current = load; load(); const sub = AppState.addEventListener('change', (state) => { if (state === 'active' && screenActiveRef.current) load(); }); return () => { latestLoad.current = null; requestVersion.current++; sub.remove(); }; }, [load]);
  useEffect(() => { if (screenVisible && !dataRef.current?.profile && !loadLocked.current) void latestLoad.current?.(); }, [screenVisible]);
  const avatarWorld = profileAvatarWorld(data?.planets);
  const profile = data?.profile, dream = dreamData?.dream, metrics = data?.publicMetrics || {};
  const canCreate = Boolean(data?.viewerCapabilities?.isOwner && ['fan', 'creator'].includes(profile?.role || '')), creator = professionalAccount(profile, session.user);
  const drafts = draftPreview?.items || [];
  const previewGifts = useMemo(() => profileGiftPreviews(gifts), [gifts]);
  const showContent = (item: ExperiencePublication) => { if (item.kind === 'WORLD' || item.kind === 'PREMIUM_WORLD') onCreate('world'); else if (item.status === 'DRAFT') openWeb(`/studio/${item.kind === 'EXPERIENCE' ? 'experiences' : 'seens'}/${recordId(item)}/edit`); else setSelected(item); };
  const updatePost = (post: WallPost) => {
    const sync = (rows?: WallPost[]) => post.archived ? rows?.filter(item => item.id !== post.id && item.originalPostId !== post.id) : rows?.map(item => item.id === post.id || item.originalPostId === post.id ? { ...item, ...post, id: item.id, shareId: item.shareId, sharedBy: item.sharedBy } : item);
    setData(old => old ? { ...old, wallPosts: sync(old.wallPosts), sharedWallPosts: sync(old.sharedWallPosts) } : old);
    setCommentPost(old => old?.id === post.id ? post.archived ? null : post : old);
  };
  const giftAction = async (gift: ProfileGift, action: 'thank' | 'pin' | 'hide') => { if (giftLocked.current) return; giftLocked.current = true; setGiftBusy(true); try { if (action === 'thank') await api.thankGift(gift.id); else await api.updateGift(gift.id, action === 'pin' ? { featuredOnProfile: !gift.featuredOnProfile } : { hiddenFromProfile: !gift.hiddenFromProfile }); await load(); } catch (e) { Alert.alert('Gift update failed', e instanceof Error ? e.message : 'Please retry.'); } finally { giftLocked.current = false; setGiftBusy(false); } };
  const sectionError = (key: string) => sectionErrors[key] ? <Pressable accessibilityRole="button" onPress={() => load()}><Text style={s.sectionError}>{sectionErrors[key]}</Text></Pressable> : null;
  if (exampleProfile) return <PublicProfileScreen person={{ username: exampleProfile }} session={session} onClose={() => setExampleProfile(null)} />;
  if (membershipsOpen) return <WorldMembershipsScreen session={session} onClose={() => setMembershipsOpen(false)} />;
  if (selected) return <SeenDetailsScreen initialSeen={selected} session={session} onClose={() => { setSelected(null); load(); }} onFeedUpdate={(id, engagement, publication) => { setData((old) => old ? { ...old, seens: old.seens?.map((item) => recordId(item) === id ? { ...item, ...publication, engagement } : item) } : old); }} />;
  const nav = <BottomNav active="profile" avatar={profile?.avatar || session.user.avatar} name={profile?.displayName || session.user.name} onSelect={onNavigate} compactProfile />;
  if (loading) return <SafeAreaView style={s.safe}><View style={s.screen}><SkeletonRows count={7} />{nav}</View></SafeAreaView>;
  return <SafeAreaView style={s.safe}><View style={s.screen}>{!profile || !data ? <ScreenState icon="person-circle-outline" title="Profile could not load" message={error} onPress={load} /> : <ScrollView removeClippedSubviews={false} contentContainerStyle={s.scroll} refreshControl={<RefreshControl refreshing={refreshing} tintColor={colors.blue} onRefresh={() => { setRefreshing(true); load(); }} />}>
    <View style={s.topHead}><View style={s.headerActions}>{canCreate ? <IconButton icon="plus" label="Create" onPress={() => setCreateOpen(true)} size={15} color={colors.muted} style={s.plus} /> : null}<Pressable accessibilityLabel="Activity" accessibilityRole="button" hitSlop={6} onPress={() => setActivityOpen(true)} style={s.spark}><Ionicons name="sparkles" color={colors.blue} size={19} />{unreadActivity > 0 ? <Text style={s.activityCount}>{unreadActivity > 99 ? '99+' : unreadActivity}</Text> : null}</Pressable></View></View>
    {error ? <Pressable onPress={load}><Text style={s.sectionError}>{error} · Retry</Text></Pressable> : null}
    {publishedSeen ? <View style={s.publishedBanner}>{publishedSeen.coverMedia?.secureUrl || publishedSeen.coverMedia?.url ? <Image source={{ uri: resolveMediaUrl(publishedSeen.coverMedia.secureUrl || publishedSeen.coverMedia.url || '') }} style={s.publishedCover} /> : <View style={s.publishedCoverFallback}><Ionicons color={colors.blue} name="eye-outline" size={18} /></View>}<View style={s.publishedCopy}><View style={s.publishedStatus}><Ionicons color="#72D59D" name="checkmark" size={15} /><Text style={s.publishedTitle}>Published</Text></View><Text numberOfLines={1} style={s.publishedName}>{publishedSeen.title || 'Your Seen'}</Text></View><Pressable onPress={() => setPublishedShareOpen(true)} style={s.publishedShare}><Text style={s.publishedShareText}>Share</Text></Pressable></View> : null}
    <View style={s.identity}><ProfileAvatar profile={profile} hasStories={stories.length > 0} worldId={avatarWorld ? recordId(avatarWorld) : undefined} worldTitle={avatarWorld?.title} onOpenWorld={() => { if (avatarWorld) openWeb(`/world/${recordId(avatarWorld)}`); }} onOpenStories={() => setMedia({ items: stories, index: 0 })} onAddStory={() => onCreate('story')} /><View style={s.identityCopy}><View style={s.nameLine}><Text numberOfLines={1} style={s.name}><Text style={s.at}>@</Text>{profile.username}</Text>{profile.memberNumber && profile.memberNumber > 10000 && profile.showMemberNumber !== false ? <Text style={s.memberNumber}>№{profile.memberNumber.toLocaleString()}</Text> : null}<MemberTicket profile={profile} session={session} /><ProfileVerifiedBadge profile={profile} accessToken={session.accessToken} onRefresh={load} /></View><Text style={s.displayName}>{profile.displayName || profile.username}</Text><View style={s.stats}>{[['Followers', 'followers', metrics.followerCount], ['Following', 'following', metrics.followingCount], ['Seen by', 'seen-by', metrics.seenByCount]].map(([label, key, count]) => <Pressable accessibilityLabel={`${label}: ${count ?? 'unavailable'}`} key={String(key)} onPress={() => setConnections(String(key))} style={s.stat}><Text style={s.statValue}>{typeof count === 'number' ? compact(count) : '—'}</Text><Text style={s.statLabel}>{label}</Text></Pressable>)}</View></View></View>
    <Pressable accessibilityLabel="Change status" hitSlop={7} onPress={() => setForm('status')} style={[s.status, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}>{profileStatusText(profile.activeStatus) === 'At seen' ? <StatusEye color={profile.activeStatus?.color || colors.faint} /> : null}<Text style={[s.statusText, profile.activeStatus?.label ? { color: profile.activeStatus.color || colors.blue } : null]}>{profileStatusText(profile.activeStatus)} ›</Text></Pressable>
    {profile.profileCategory ? <Text style={{ color: colors.faint, fontSize: 12, marginTop: 8 }}>{profile.profileCategory}</Text> : null}
    {profile.bio ? <Text style={s.bio}>{profile.bio}</Text> : null}{(profile.profileAccountType || profile.profileType) !== 'business' && profile.socialLinks?.[0]?.url ? <Pressable onPress={() => Linking.openURL(profile.socialLinks![0].url).catch(() => Alert.alert('Could not open website'))} style={s.contact}><Feather name="link" size={12} color={colors.blue} /><Text numberOfLines={2} style={s.website}>{profile.socialLinks[0].url.replace(/^https?:\/\//, '').replace(/\/$/, '')}</Text></Pressable> : null}
    <View style={s.ownerActions}>{data.viewerCapabilities?.canEditProfile ? <Pressable onPress={() => setForm('edit')} hitSlop={5} style={s.smallButton}><Text style={s.smallText}>Edit</Text></Pressable> : null}<Pressable onPress={() => setProfileShareOpen(true)} hitSlop={5} style={s.smallButton}><Text style={s.smallText}>Share</Text></Pressable><IconButton icon="more-horizontal" label="Your things" color={colors.text} onPress={() => setOwnerMenu(true)} style={s.moreButton} /></View>
    <ProfileBusinessDetails profile={profile} onSaved={() => { void load(); }} showCategory={false} />
    <ProfileStarter data={data} onPhoto={() => setForm('edit')} onStatus={() => setForm('status')} onSeen={() => setStarterSeenMode('PICK')} />
    <ProfileHighlights ownerId={profile.ownerUserId || session.user.id || session.user._id || ''} revision={requestVersion.current} onView={(items) => setMedia({ items, index: 0 })} />
    {data.planets?.[0] ? <WorldPreview world={worldData?.publication || data.planets[0]} capacity={worldData?.management.seatStatus.unlimited ? null : worldData?.management.seatStatus.capacity} residents={worldData?.management.seatStatus.occupiedSeats} price={worldData?.management.subscription.priceStars} onPress={() => onCreate('world')} /> : creator ? <WorldCreationEntry onPress={() => setEarnPitch('world')} /> : <Text style={s.empty}>No world yet.</Text>}{sectionError('World')}
    {creator ? <View style={s.tools}><View style={s.toolsRow}><Pressable accessibilityLabel="Direct Access inbox" onPress={onDirectAccess} style={s.directMain}><View style={s.daIcon}><Text style={s.daSpark}>✦</Text></View><Text style={s.toolTitle}>Direct Access{waiting > 0 ? <Text style={s.waiting}> · {waiting} waiting</Text> : null}</Text></Pressable><IconButton label="Direct Access settings" icon="settings" size={15} onPress={() => setForm('direct')} /><IconButton label="Open Direct Access" icon="chevron-right" size={11} onPress={onDirectAccess} /></View><View style={s.toolDivider} /><Pressable accessibilityLabel="Professional dashboard" onPress={() => setDashboardOpen(true)} style={s.toolsRow}><Feather name="bar-chart-2" size={15} color={colors.muted} style={s.chart} /><Text style={s.dashboardText}>{profile.profileAccountType === 'business' ? 'Business dashboard' : 'Creator dashboard'}</Text><Feather name="chevron-right" color={colors.faint} size={11} /></Pressable></View> : null}
    {creator ? <ProfileWaysToEarn profile={profile} requestedPitch={earnPitch} onPitchHandled={() => setEarnPitch(null)} onHow={() => setDashboardOpen(true)} onWorld={() => onCreate('world')} onPaidSeen={() => setStarterSeenMode('ONE_TIME')} onProfile={setExampleProfile} openWeb={openWeb} /> : null}
    {gifts.length ? <Pressable accessibilityLabel="Received gifts" onPress={() => setGiftsOpen(true)} style={s.gifts}><View style={s.giftArt}>{previewGifts.map((gift, index) => <ProfileImage key={gift.id} uri={gift.imageUrl} contain style={[s.giftImage, index > 0 && { marginLeft: -4 }]} />)}</View><Text style={s.giftCount}>{gifts.filter(gift => !gift.hiddenFromProfile).length} gifts</Text><Feather name="chevron-right" size={12} color={colors.faint} style={s.giftArrow} /></Pressable> : null}{sectionError('Gifts')}{sectionError('Activity')}{sectionError('Direct Access')}
    <ProfilePhotosSection photos={photos} profile={profile} onAdded={photo => setPhotos(old => [photo, ...old.filter(item => item.id !== photo.id)])} onRemoved={id => { setPhotos(old => old.filter(item => item.id !== id)); setData(old => old ? { ...old, media: old.media?.filter(item => item.id !== id) } : old); }} onOpenProfile={username => openWeb(`/profile/${encodeURIComponent(username)}`)} />{sectionError('Photos')}{sectionError('Stories')}
    <ProfileContentSection onCreateSeen={() => setStarterSeenMode('PICK')} onOpenWall={() => onNavigate('wall')} data={data} session={session} width={width - insets.left - insets.right} onOpenSeen={showContent} drafts={drafts} onOpenDrafts={() => setCollection('drafts')} onPostUpdate={updatePost} dreamSection={<>{creator ? <OwnerDreamSection dream={dream} username={profile.username || ''} onEdit={() => setForm('dream')} onChanged={next => setDreamData(old => ({ ...old, dream: next }))} onRefresh={async () => { const next = await api.getDream(profile.username || '', session.accessToken); setDreamData(next); }} /> : null}{sectionError('Dream')}</>} />

  </ScrollView>}{nav}
  {starterSeenMode ? <SeenCreateFlow accessToken={session.accessToken} initialMode={starterSeenMode === 'PICK' ? null : starterSeenMode} onClose={() => setStarterSeenMode(null)} onPublished={() => { setStarterSeenMode(null); void load(); }} /> : null}
  {previewNotice ? <View pointerEvents="none" style={{ position: 'absolute', bottom: 100, left: 20, right: 20, padding: 14, borderRadius: 14, backgroundColor: '#20262E' }}><Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ color: colors.text }}>Back to your account</Text></View> : null}
  {profile && settingsOpen ? <SettingsScreen creatorPreview={creatorPreview} onCreatorPreviewChange={enabled => { creatorPreviewSession.write(previewAccountId, enabled); setCreatorPreview(enabled); if (enabled) { setSettingsOpen(false); setPreviewNotice(true); } }} profile={profile} onClose={() => setSettingsOpen(false)} onSaved={load} onLogout={onLogout} openWeb={openWeb} /> : null}
  {profile && dashboardOpen ? <CreatorDashboardScreen onOpenWallet={() => setWalletOpen(true)} onShareProfile={() => setProfileShareOpen(true)} profile={profile} backLabel="Back to profile" onCreateWorld={() => { setDashboardOpen(false); onCreate('world'); }} onCreatePaidSeen={() => { setDashboardOpen(false); setStarterSeenMode('ONE_TIME'); }} onOpenProfile={username => { setDashboardOpen(false); setExampleProfile(username); }} onCreateFreeSeen={() => { setDashboardOpen(false); setStarterSeenMode('FREE'); }} onDiscover={() => { setDashboardOpen(false); onNavigate('discover'); }} onCreateNote={() => { setDashboardOpen(false); onCreate('note'); }} business={profile.profileAccountType === 'business'} canGrow={profile.profileAccountType === 'creator' || profile.profileAccountType === 'business' || (!profile.profileAccountType && profile.creatorApprovalStatus === 'approved')} onClose={() => setDashboardOpen(false)} openWeb={openWeb} onEditProfile={() => { setDashboardOpen(false); setForm('edit'); }} /> : null}
  {profile ? <ProfileShareSheet accessToken={session.accessToken} profile={profile} visible={profileShareOpen} onClose={() => setProfileShareOpen(false)} /> : null}
  {publishedSeen ? <ShareSheet accessToken={session.accessToken} item={publishedSeen} visible={publishedShareOpen} onClose={() => setPublishedShareOpen(false)} /> : null}
  {profile && form === 'status' ? <ProfileStatusScreen profile={profile} onClose={() => setForm(null)} onSaved={load} /> : profile && form === 'edit' ? <EditProfileScreen profile={profile} onClose={() => setForm(null)} onSaved={load} openWeb={openWeb} /> : profile && form === 'dream' ? <DreamEditor dream={dream} username={profile.username || ''} onClose={() => setForm(null)} onSaved={next => { setDreamData(old => ({ ...old, dream: { ...next, ...(next.id === dream?.id ? { supporterCount: dream?.supporterCount, supporters: dream?.supporters, photo: next.photo === undefined ? dream?.photo : next.photo, cameTrueCount: dream?.cameTrueCount } : {}) } })); void load(); }} /> : profile && form ? <ProfileForm key={form} kind={form} profile={profile} dream={dream} onClose={() => setForm(null)} onSaved={load} /> : null}
  {activityOpen ? <SeenActivitySheet session={session} visible onClose={() => { setActivityOpen(false); void load(); }} /> : null}
  {connections ? <ConnectionsSheet type={connections} onClose={() => setConnections(null)} onOpen={(user) => openWeb(`/profile/${encodeURIComponent(user.username || '')}`)} /> : null}
  {walletOpen && profile ? <WalletScreen profile={profile} onClose={() => setWalletOpen(false)} onSaved={() => void load()} openWeb={openWeb} /> : null}
  {ownerMenu ? <YourThingsSheet onClose={() => setOwnerMenu(false)} onSettings={() => { setOwnerMenu(false); setSettingsOpen(true); }} onArchive={() => { setOwnerMenu(false); setArchiveOpen(true); }} onWallet={() => { setOwnerMenu(false); setWalletOpen(true); }} onOpenPublication={item => { setOwnerMenu(false); showContent(item); }} openWeb={openWeb} onSaved={load} /> : null}
  {giftsOpen ? <ProfileSheet title="Received gifts" onClose={() => setGiftsOpen(false)}><FlatList data={gifts} style={sheetStyles.list} keyExtractor={(item) => item.id} ListEmptyComponent={<Text style={sheetStyles.empty}>No gifts yet.</Text>} ListFooterComponent={gifts.length >= 100 ? <Text style={sheetStyles.empty}>Showing your latest 100 gifts.</Text> : undefined} renderItem={({ item }) => <View style={sheetStyles.row}><ProfileImage uri={item.imageUrl} contain style={s.collectionGift} /><View style={sheetStyles.copy}><Text style={sheetStyles.title}>{item.name}</Text><Text style={sheetStyles.detail}>{item.sender?.name || 'Private supporter'} · {compact(item.stars || 0)} coins{item.hiddenFromProfile ? ' · Hidden' : ''}</Text><View style={s.giftActions}><Pressable disabled={giftBusy || Boolean(item.thankedAt) || (item.source === 'Dream' && item.visibility === 'RECIPIENT_ONLY')} onPress={() => giftAction(item, 'thank')}><Text style={s.dreamEdit}>{item.source === 'Dream' && item.visibility === 'RECIPIENT_ONLY' ? 'Private' : item.thankedAt ? 'Thanked' : 'Thank'}</Text></Pressable><Pressable disabled={giftBusy} onPress={() => giftAction(item, 'pin')}><Text style={s.dreamEdit}>{item.featuredOnProfile ? 'Unpin' : 'Pin'}</Text></Pressable><Pressable disabled={giftBusy} onPress={() => giftAction(item, 'hide')}><Text style={s.dreamEdit}>{item.hiddenFromProfile ? 'Show' : 'Hide'}</Text></Pressable></View></View></View>} /></ProfileSheet> : null}

  {media ? <ProfileMediaViewer items={media.items} initialIndex={media.index} onClose={() => setMedia(null)} /> : null}
  {commentPost?.author ? <WallNoteScreen post={commentPost} session={session} onClose={() => setCommentPost(null)} updatePost={updatePost} onRemove={(id) => updatePost({ ...commentPost, id, archived: true })} /> : commentPost ? <CommentsModal post={commentPost} session={session} onClose={() => setCommentPost(null)} updatePost={updatePost} /> : null}
  {collection === 'saved' ? <SavedPosts onClose={() => setCollection(null)} onOpen={(item) => { setCollection(null); showContent(item); }} onNote={(post) => { setCollection(null); setCommentPost(post); }} openWeb={openWeb} /> : collection ? <ProfileCollection key={collection} collection={collection} username={profile?.username || ''} onClose={() => setCollection(null)} onOpen={(item) => { setCollection(null); showContent(item); }} openWeb={openWeb} onFeedArchive={() => { setCollection(null); setFeedArchiveOpen(true); }} /> : null}
  {archiveOpen ? <ArchiveScreen onClose={() => setArchiveOpen(false)} onSaved={() => void load()} /> : null}
  {feedArchiveOpen ? <ArchivedFeedPosts onClose={() => setFeedArchiveOpen(false)} /> : null}
  {createOpen ? <CreateMenu targets={creator ? undefined : ['seen', 'story', 'note']} onClose={() => setCreateOpen(false)} onSelect={(target) => { setCreateOpen(false); onCreate(target); }} /> : null}
  </View></SafeAreaView>;
}

function ProfileCollection({ collection, username, onClose, onOpen, openWeb, onFeedArchive }: { collection: Collection; username: string; onClose: () => void; onOpen: (item: ExperiencePublication) => void; openWeb: (path: string) => void; onFeedArchive: () => void }) {
  const [items, setItems] = useState<ExperiencePublication[]>([]), [paging, setPaging] = useState<PageInfo | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const locked = useRef(false);
  const load = async (page = 1) => {
    if (locked.current) return; locked.current = true; setBusy(true); setError('');
    try {
      if (collection === 'experiences') { const result = await api.getProfileExperiences(username); setItems(result.items); }
      else { const result = collection === 'unlocked' ? await api.getUnlockedExperiences(page) : await api.listOwnPublications(collection === 'archive' ? 'SEEN,EXPERIENCE,WORLD,PREMIUM_WORLD' : collection === 'drafts' ? 'SEEN,EXPERIENCE' : 'SEEN', collection === 'drafts' ? 'DRAFT' : collection === 'archive' ? 'ARCHIVED' : '', page); const rows = result.items.filter((item) => collection === 'link-only' ? item.visibility === 'LINK_ONLY' : collection === 'seens' ? publicGridSeen(item) : true); setItems((old) => page === 1 ? rows : [...old, ...rows]); setPaging({ ...result.pagination, hasMore: result.pagination.hasMore ?? result.pagination.page < (result.pagination.pages || 1) }); }
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load collection.'); }
    finally { locked.current = false; setBusy(false); }
  };
  useEffect(() => { load(); }, [collection]);
  return <ProfileSheet title={{ seens: 'Your Seens', experiences: 'Experiences', drafts: 'Drafts', unlocked: 'Unlocked', archive: 'Archive', saved: 'Saved', 'link-only': 'Link-only Seens' }[collection]} onClose={onClose}>{error ? <SheetRow title={error} detail="Tap to retry" onPress={() => load(paging ? paging.page + 1 : 1)} /> : null}<FlatList data={items} style={sheetStyles.list} keyExtractor={recordId} onEndReached={() => { if (paging?.hasMore && !error) load(paging.page + 1); }} ListEmptyComponent={!busy && !error ? <Text style={sheetStyles.empty}>Nothing here yet.</Text> : undefined} ListFooterComponent={busy ? <ActivityIndicator color={colors.blue} /> : undefined} renderItem={({ item }) => <View style={s.collectionRow}><ExperiencePreview item={item} onPress={() => onOpen(item)} /></View>} />{collection === 'saved' ? <SheetRow title="Saved notes and all collections" onPress={() => openWeb('/saved')} /> : collection === 'archive' ? <SheetRow title="Archived feed posts" onPress={onFeedArchive} /> : null}</ProfileSheet>;
}

function SavedPosts({ onClose, onOpen, onNote, openWeb }: { onClose: () => void; onOpen: (item: ExperiencePublication) => void; onNote: (post: WallPost) => void; openWeb: (path: string) => void }) {
  const [items, setItems] = useState<{ id: string; type: string; item: ExperiencePublication | WallPost }[]>([]);
  const [paging, setPaging] = useState<PageInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const locked = useRef(false), failedPage = useRef(1);
  const load = async (page = 1) => {
    if (locked.current) return;
    locked.current = true; setBusy(true); setError(''); failedPage.current = page;
    try {
      const result = await api.getSavedPosts(page);
      setItems((old) => page === 1 ? result.items : [...old, ...result.items.filter((item) => !old.some((existing) => existing.id === item.id))]);
      setPaging({ ...result.pagination, hasMore: result.pagination.hasMore ?? result.pagination.page < (result.pagination.pages || 1) });
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load saved posts.'); }
    finally { locked.current = false; setBusy(false); }
  };
  useEffect(() => { load(); }, []);
  return <ProfileSheet title="Saved posts" onClose={onClose}>
    {error ? <SheetRow title={error} detail="Tap to retry" onPress={() => load(failedPage.current)} /> : null}
    <FlatList data={items} style={sheetStyles.list} keyExtractor={(entry) => entry.id}
      onEndReached={() => { if (paging?.hasMore && !error) load(paging.page + 1); }}
      ListEmptyComponent={!busy && !error ? <Text style={sheetStyles.empty}>No saved posts yet.</Text> : undefined}
      ListFooterComponent={busy ? <ActivityIndicator color={colors.blue} /> : undefined}
      renderItem={({ item: entry }) => entry.type === 'seen' ? <View style={s.collectionRow}><ExperiencePreview item={entry.item as ExperiencePublication} onPress={() => onOpen(entry.item as ExperiencePublication)} /></View> : <SheetRow title={(entry.item as WallPost).text || 'Media post'} detail="Open saved note" onPress={() => onNote(entry.item as WallPost)} />} />
    <SheetRow title="All saved collections" onPress={() => openWeb('/saved')} />
  </ProfileSheet>;
}

function ArchivedFeedPosts({ onClose }: { onClose: () => void }) {
  const [items, setItems] = useState<WallPost[]>([]);
  const [paging, setPaging] = useState<PageInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const locked = useRef(false);
  const failedPage = useRef(1);
  const load = async (page = 1) => {
    if (locked.current) return;
    locked.current = true; setBusy(true); setError(''); failedPage.current = page;
    try {
      const result = await api.getArchivedFeedPosts(page);
      setItems((old) => page === 1 ? result.items : [...old, ...result.items.filter((item) => !old.some((existing) => existing.id === item.id))]);
      setPaging({ ...result.pagination, hasMore: result.pagination.page < (result.pagination.pages || 1) });
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load archived posts.'); }
    finally { locked.current = false; setBusy(false); }
  };
  useEffect(() => { load(); }, []);
  return <ProfileSheet title="Archived feed posts" onClose={onClose}>
    {error ? <SheetRow title={error} detail="Tap to retry" onPress={() => load(failedPage.current)} /> : null}
    <FlatList data={items} style={sheetStyles.list} keyExtractor={(post) => post.id}
      onEndReached={() => { if (paging?.hasMore && !error) load(paging.page + 1); }}
      ListEmptyComponent={!busy && !error ? <Text style={sheetStyles.empty}>No archived feed posts.</Text> : undefined}
      ListFooterComponent={busy ? <ActivityIndicator color={colors.blue} /> : undefined}
      renderItem={({ item }) => <View style={sheetStyles.row}><View style={sheetStyles.copy}><Text style={sheetStyles.title}>{item.text || 'Media post'}</Text><Text style={sheetStyles.detail}>{[item.context, item.location].filter(Boolean).join(' ? ') || 'Archived post'}</Text></View></View>} />
  </ProfileSheet>;
}

const s = StyleSheet.create<any>({
  notesHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 24 }, notesBack: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#1B1E21' }, notesTitle: { color: colors.text, fontSize: 17, fontWeight: '700', marginBottom: 6 }, newNote: { backgroundColor: colors.blue, borderRadius: 24, paddingHorizontal: 14, paddingVertical: 10 }, newNoteText: { color: '#08101A', fontSize: 12, fontWeight: '700' }, activityCount: { position: 'absolute', right: -3, top: -3, borderRadius: 8, backgroundColor: colors.blue, color: '#08101A', fontSize: 9, fontWeight: '800', paddingHorizontal: 3 }, waiting: { color: colors.blue, fontSize: 10 },
  memberNumber: { color: '#BFE3FF', fontSize: 10, fontWeight: '700', borderWidth: 1, borderColor: colors.line, borderRadius: 10, paddingHorizontal: 7, paddingVertical: 3 }, displayName: { color: colors.muted, fontSize: 12.5, marginTop: 5 }, dreamCover: { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' }, dreamCopy: { flex: 1, minWidth: 0 },
  safe: { flex: 1, backgroundColor: colors.bg }, screen: { flex: 1 }, scroll: { paddingHorizontal: 20, paddingBottom: 34 }, topHead: { paddingTop: 20, paddingBottom: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 16 }, username: { flex: 1, color: colors.text, fontSize: 15, fontWeight: '700', letterSpacing: -.2 }, at: { color: colors.blue }, headerActions: { flexDirection: 'row', gap: 9, alignItems: 'center' }, plus: { width: 42, height: 42, borderRadius: 21, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }, spark: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,.09)', backgroundColor: 'rgba(255,255,255,.06)' }, sparkText: { fontSize: 16, color: colors.blue }, publishedBanner: { minHeight: 64, marginBottom: 13, padding: 7, borderWidth: 1, borderColor: 'rgba(156,203,255,.32)', borderRadius: 16, backgroundColor: '#111823', flexDirection: 'row', alignItems: 'center', gap: 11 }, publishedCover: { width: 42, height: 50, borderRadius: 9, backgroundColor: colors.surface2 }, publishedCoverFallback: { width: 42, height: 50, borderRadius: 9, backgroundColor: '#17243A', alignItems: 'center', justifyContent: 'center' }, publishedCopy: { flex: 1, minWidth: 0 }, publishedStatus: { flexDirection: 'row', alignItems: 'center', gap: 5 }, publishedTitle: { color: '#fff', fontSize: 13, fontWeight: '800' }, publishedName: { color: colors.faint, fontSize: 10, marginTop: 4 }, publishedShare: { minWidth: 61, minHeight: 34, paddingHorizontal: 14, borderRadius: 18, backgroundColor: colors.blue, alignItems: 'center', justifyContent: 'center' }, publishedShareText: { color: '#07101A', fontSize: 12, fontWeight: '850' },
  identity: { flexDirection: 'row', gap: 14, alignItems: 'center', marginTop: 14 }, identityCopy: { flex: 1, minWidth: 0 }, nameLine: { flexDirection: 'row', gap: 5, alignItems: 'center' }, name: { minWidth: 0, color: colors.text, fontSize: 21, fontWeight: '700', flexShrink: 1 }, stats: { flexDirection: 'row', marginTop: 9 }, stat: { flex: 1, minWidth: 0, paddingVertical: 2 }, statValue: { color: colors.text, fontSize: 15, letterSpacing: -.3, fontWeight: '700' }, statLabel: { color: colors.faint, fontSize: 9.5, letterSpacing: .3, marginTop: 5 }, bio: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 8 }, contact: { flexDirection: 'row', gap: 6, alignItems: 'center', marginTop: 6 }, website: { flex: 1, color: colors.blue, fontSize: 12, fontWeight: '600' }, email: { flex: 1, color: colors.faint, fontSize: 11.5 },
  status: { alignSelf: 'flex-start', marginTop: 11 }, statusText: { color: colors.faint, fontSize: 12, fontWeight: '600' }, ownerActions: { flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 12 }, smallButton: { flex: 1, alignItems: 'center', justifyContent: 'center', height: 38, borderRadius: 10, paddingVertical: 7, paddingHorizontal: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface2 }, smallText: { color: colors.text, fontSize: 11.5, fontWeight: '600' }, moreButton: { width: 36, height: 38, borderRadius: 11, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface2 },
  tools: { borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: 'rgba(255,255,255,.035)', overflow: 'hidden', marginTop: 14 }, toolsRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 14 }, directMain: { flex: 1, minWidth: 0, flexDirection: 'row', gap: 10, alignItems: 'center' }, daIcon: { width: 22, height: 22, borderRadius: 11, borderWidth: 1, borderColor: 'rgba(156,203,255,.35)', backgroundColor: 'rgba(156,203,255,.1)', alignItems: 'center', justifyContent: 'center' }, daSpark: { color: colors.blue, fontSize: 9.5 }, toolTitle: { fontSize: 12.5, fontWeight: '700', color: colors.text, flexShrink: 1 }, toolDivider: { height: 1, backgroundColor: 'rgba(255,255,255,.05)', marginHorizontal: 14 }, chart: { width: 22, textAlign: 'center' }, dashboardText: { flex: 1, color: colors.muted, fontSize: 12.5, fontWeight: '700' },
  gifts: { flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 2, paddingHorizontal: 4, marginTop: 10 }, giftArt: { flexDirection: 'row' }, giftImage: { width: 32, height: 32, backgroundColor: 'transparent' }, giftCount: { color: colors.faint, fontSize: 10.5 }, giftArrow: { marginLeft: 'auto' }, photos: { gap: 7, paddingBottom: 2 }, photoTile: { width: 86, height: 108, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.surface2 }, uploadTile: { width: 86, height: 108, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,.18)', alignItems: 'center', justifyContent: 'center', gap: 8 }, uploadText: { color: colors.faint, fontSize: 10 }, videoBadge: { position: 'absolute', right: 6, bottom: 6, flexDirection: 'row', gap: 3, paddingHorizontal: 7, paddingVertical: 2, backgroundColor: 'rgba(10,13,18,.72)', borderRadius: 999, alignItems: 'center' }, duration: { color: colors.text, fontSize: 8.5, fontWeight: '800' }, seeAll: { color: colors.faint, fontSize: 11 }, sectionPlus: { width: 26, height: 26, borderRadius: 13, borderWidth: 1, borderColor: 'rgba(255,255,255,.12)', backgroundColor: 'rgba(255,255,255,.06)' },
  tabs: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,.05)', marginTop: 2 }, tab: { flex: 1, alignItems: 'center', paddingTop: 11, paddingBottom: 9, borderBottomWidth: 2, borderBottomColor: 'transparent' }, activeTab: { borderBottomColor: colors.blue }, grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 12 }, viewAll: { paddingVertical: 3, paddingHorizontal: 2, marginTop: 10 }, viewAllText: { color: colors.muted, fontSize: 12, fontWeight: '600' }, wallTile: { aspectRatio: .8, borderRadius: 10, padding: 9, backgroundColor: colors.surface2 }, wallTileText: { color: colors.muted, fontSize: 10.5, lineHeight: 15, marginTop: 10 }, wallTileFooter: { marginTop: 'auto', color: colors.faint, fontSize: 10 },
  achievement: { borderRadius: 999, borderColor: 'rgba(110,207,151,.3)', borderWidth: 1, backgroundColor: 'rgba(110,207,151,.1)', paddingVertical: 3, paddingHorizontal: 9 }, achievementText: { color: '#6ECF97', fontSize: 9, fontWeight: '800', letterSpacing: .6 }, dream: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 12, backgroundColor: 'rgba(255,255,255,.028)' }, dreamHead: { flexDirection: 'row', alignItems: 'center', gap: 8 }, dreamEmoji: { fontSize: 27 }, dreamTitle: { color: colors.text, fontSize: 13.5, fontWeight: '700', letterSpacing: -.2, flex: 1 }, dreamReason: { fontSize: 12, lineHeight: 18.6, fontStyle: 'italic', color: colors.muted, marginTop: 5 }, progressRow: { flexDirection: 'row', gap: 9, alignItems: 'center', marginTop: 9 }, track: { flex: 1, height: 2.5, borderRadius: 99, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,.07)' }, percent: { fontSize: 10, color: colors.blue, fontWeight: '700' }, dreamFoot: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6, alignItems: 'center' }, storyCount: { color: colors.faint, fontSize: 10, marginTop: 6 }, dreamEdit: { color: colors.blue, fontSize: 11.5, fontWeight: '600' }, completed: { color: '#6ECF97', fontSize: 11.5, marginTop: 11 }, createDream: { marginTop: 14, flexDirection: 'row', gap: 9, alignItems: 'center', paddingVertical: 10, paddingHorizontal: 2 }, dreamEntry: { color: colors.muted, fontSize: 12, flex: 1 },
  wallLink: { flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 13, paddingHorizontal: 2, marginTop: 6 }, wallLabel: { fontSize: 13, fontWeight: '700', color: colors.text, flex: 1 }, noteCount: { fontSize: 10.5, color: colors.faint }, empty: { color: colors.faint, fontSize: 12, textAlign: 'center', paddingVertical: 18 }, sectionError: { color: colors.danger, fontSize: 11, lineHeight: 16, paddingVertical: 8 }, loader: { marginVertical: 15 }, collectionGift: { width: 44, height: 44, backgroundColor: 'transparent' }, giftActions: { flexDirection: 'row', gap: 18, marginTop: 10 }, collectionRow: { paddingVertical: 8 },
});
