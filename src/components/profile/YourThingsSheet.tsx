import { useNativeNavigation } from '../NativeNavigation';
import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { AppState, Image, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import Svg, { Path } from 'react-native-svg';
import { api, resolveMediaUrl, WEB_BASE_URL } from '../../services/api';
import type { ExperiencePublication } from '../../types';
import type { GiftThanks } from '../../services/ownerThingsTypes';
import { Avatar } from '../Avatar';
import { SettingsBottomSheet } from '../settings/SettingsBottomSheet';
import { useSettingsResource } from '../settings/useSettingsResource';
import { SettingsButton as Button, SettingsFeedback as Feedback, SettingsRow as Row, settingsStyles as shared } from '../settings/SettingsPrimitives';
import { activeLibraryMembership, libraryMembershipDetail } from '../../utils/libraryPresentation';
import { WorldMembershipFlow } from './WorldMembershipFlow';

type ViewName = 'menu' | 'library' | 'thanks' | 'thank' | 'friends';
type Props = { initialView?: ViewName; onClose: () => void; onSettings: () => void; onArchive: () => void; onWallet: () => void; onOpenPublication: (item: ExperiencePublication) => void; openWeb: (path: string) => void; onSaved: () => void };
type Icon = ComponentProps<typeof Feather>['name'];
function MenuRow({ title, detail, icon, filled, onPress, last }: { title: string; detail: string; icon: Icon; filled?: boolean; onPress: () => void; last?: boolean }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={[s.row, !last && s.divider]}><View style={s.icon}>
    {filled ? <Svg width={18} height={18} viewBox="0 0 24 24"><Path d="M5 3h14v19l-7-5-7 5V3Z" fill="#9CCBFF" /></Svg> : icon === 'dollar-sign' ? <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="#FFF" strokeWidth={1.8} strokeLinecap="round"><Path d="M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0ZM12 7.5v9M9.2 15.2c.6.8 1.6 1.3 2.8 1.3 1.7 0 3-.9 3-2.2 0-2.9-5.6-1.5-5.6-4.3 0-1.2 1.2-2.1 2.6-2.1 1.1 0 2 .4 2.6 1.1" /></Svg> : <Feather name={icon} size={18} color="#FFF" />}
    </View><View style={s.copy}><Text style={s.rowTitle}>{title}</Text><Text style={s.detail}>{detail}</Text></View><Feather name="chevron-right" size={14} color="rgba(255,255,255,.4)" /></Pressable>;
}
export function YourThingsSheet({ onClose, onSettings, onArchive, onWallet, onOpenPublication, openWeb, onSaved, initialView = 'menu' }: Props) {
  const [showFriends, setShowFriends] = useState(false);
  const [view, setView] = useState<ViewName>(initialView), [selectedThanks, setSelectedThanks] = useState<GiftThanks | null>(null);
  const [membershipId, setMembershipId] = useState<string | null>(null);
  const [libraryVersion, setLibraryVersion] = useState(0);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const locked = useRef(false);
  const wallet = useSettingsResource(api.getWallet), thanks = useSettingsResource(api.getOwnerGiftThanks), archive = useSettingsResource(api.getOwnerArchiveCount);
  useEffect(() => { const sub = AppState.addEventListener('change', state => { if (state === 'active') { void wallet.reload(); void thanks.reload(); void archive.reload(); } }); const timer = setInterval(() => { void thanks.reload(); }, 30000); return () => { sub.remove(); clearInterval(timer); }; }, [wallet.reload, thanks.reload, archive.reload]);
  const run = async (action: () => Promise<void>) => { if (locked.current) return; locked.current = true; setBusy(true); setError(''); try { await action(); } catch (failure) { setError(failure instanceof Error ? failure.message : 'Please try again.'); } finally { locked.current = false; setBusy(false); } };
  const change = (next: ViewName) => { if (!locked.current) { setError(''); setView(next); } };
  const balance = wallet.data?.wallet;
  const walletDetail = wallet.error ? 'Balance unavailable' : balance ? `${Number(balance.balance || 0).toLocaleString()} · ${typeof balance.balanceUsd === 'number' ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(balance.balanceUsd) : 'USD balance unavailable'}` : 'Loading…';
  const thanksDetail = thanks.error ? 'Count unavailable' : thanks.data?.length ? `${thanks.data.length} from creators` : thanks.loading ? 'Loading…' : 'when creators thank you for gifts';
  const archiveDetail = archive.error ? 'Count unavailable' : archive.loading && archive.data === null ? 'Loading…' : archive.data ? `${archive.data} ${archive.data === 1 ? 'item' : 'items'}` : 'hidden from your profile';
  const title = { menu: 'Your things', library: 'Your library', thanks: 'Thanks', thank: 'Thanks', friends: 'Bring friends' }[view];
  return <SettingsBottomSheet title={title} busy={busy} onClose={onClose} closeLabel="Close Your things" pageKey={view} showScrollIndicator={view !== 'menu'}>
    <View style={s.header}>{view !== 'menu' && view !== 'library' ? <Pressable accessibilityRole="button" accessibilityLabel="Back to Your things" disabled={busy} onPress={() => change(view === 'thank' ? 'thanks' : 'menu')} style={s.back}><Feather name="arrow-left" size={20} color="#FFF" /></Pressable> : null}<Text accessibilityRole="header" style={s.title}>{title}</Text></View>
    {view === 'menu' ? <>
      <MenuRow title="Library" detail="What you own and your Worlds" icon="bookmark" filled onPress={() => change('library')} />
      <MenuRow title="Saved" detail="Places, people, posts and more" icon="heart" onPress={() => void openWeb('/saved')} />
      <MenuRow title="Thanks" detail={thanksDetail} icon="heart" onPress={() => change('thanks')} />
      <MenuRow title="Archive" detail={archiveDetail} icon="archive" onPress={onArchive} />
      <MenuRow title="Wallet" detail={walletDetail} icon="dollar-sign" onPress={onWallet} />
      <MenuRow title="Bring friends" detail="3 friends join — a gold ring on your photo" icon="gift" onPress={() => change('friends')} />
      <MenuRow title="Settings" detail="Account & privacy" icon="settings" onPress={onSettings} last />
      {wallet.error || archive.error ? <Feedback error={[wallet.error, archive.error].filter(Boolean).join('\n')} retry={() => { void wallet.reload(); void archive.reload(); }} /> : null}
    </> : view === 'library' ? <OwnerLibrary key={libraryVersion} onOpen={onOpenPublication} onManage={setMembershipId} />
      : view === 'friends' ? <BringFriends run={run} showAll={showFriends} onShowAll={() => setShowFriends(true)} />
      : view === 'thanks' ? <><Feedback loading={thanks.loading} error={thanks.error} retry={() => void thanks.reload()} />{!thanks.loading && !thanks.error && !thanks.data?.length ? <Text style={shared.paragraph}>When a creator thanks you for a gift, it stays here.</Text> : null}{!thanks.error ? thanks.data?.map((item, index) => {
        const actor = item.relatedCreator || item.actor || {}, image = item.metadata?.giftImageUrl || item.giftImageUrl || item.gift?.imageUrl;
        return <Pressable key={item.id || item._id || index} accessibilityRole="button" style={[s.row, s.divider]} onPress={() => { setSelectedThanks(item); change('thank'); }}><Avatar user={{ ...actor, avatar: actor.avatarUrl || actor.avatar }} size={38} /><View style={s.copy}><Text style={s.rowTitle}>{actor.name || actor.displayName || 'Creator'}</Text><Text style={s.detail}>{item.preview || item.message || item.title || 'Thank you for your gift'}</Text></View>{image ? <Image source={{ uri: resolveMediaUrl(image) }} resizeMode="contain" style={{ width: 38, height: 38 }} /> : <Feather name="gift" size={18} color="#9CCBFF" />}</Pressable>;
      }) : null}</>
      : selectedThanks ? <ThanksDetail item={selectedThanks} openWeb={openWeb} /> : null}
    {membershipId ? <WorldMembershipFlow membershipId={membershipId} onClose={() => { setMembershipId(null); setLibraryVersion(value => value + 1); }} onSaved={onSaved} onWallet={onWallet} /> : null}
    {error ? <Text accessibilityRole="alert" style={shared.error}>{error}</Text> : null}
  </SettingsBottomSheet>;
}

function OwnerLibrary({ onOpen, onManage }: { onOpen: (item: ExperiencePublication) => void; onManage: (id: string) => void }) {
  const owned = useSettingsResource(api.getOwnerEntitlements), memberships = useSettingsResource(api.getSettingsMemberships);
  const items = owned.data?.items.filter(item => item.status === 'ACTIVE' && item.publication && !['PREMIUM_WORLD', 'EXPERIENCE'].includes(item.publication.kind || '')) || [];
  const worlds = memberships.data?.items.filter(item => activeLibraryMembership(item)) || [];
  return <View style={s.library}>
    <Feedback loading={owned.loading || memberships.loading} error={owned.error || memberships.error} retry={() => { void owned.reload(); void memberships.reload(); }} />
    {items.length ? <Text style={s.librarySection}>YOURS FOREVER</Text> : null}
    {items.map(item => {
      const publication = item.publication!, cover = publication.coverMedia?.secureUrl || publication.coverMedia?.url || publication.coverMedia?.thumbnailUrl;
      return <Pressable key={item.id} accessibilityRole="button" style={[s.row, s.divider]} onPress={() => onOpen(publication)}>
        {cover ? <Image source={{ uri: resolveMediaUrl(cover) }} resizeMode="cover" style={s.ownedCover} /> : <View style={s.ownedCover}><Feather name="bookmark" size={22} color="#9CCBFF" /></View>}
        <View style={s.copy}><Text style={s.rowTitle}>{publication.title || 'Owned content'}</Text><Text style={s.libraryDetail}>{publication.creator?.name || publication.creator?.displayName || 'Owned content'}</Text></View><Feather name="chevron-right" size={14} color="rgba(255,255,255,.4)" />
      </Pressable>;
    })}
    {worlds.length ? <Text style={s.librarySection}>YOUR WORLDS</Text> : null}
    {worlds.map(item => <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`Manage ${item.premiumPublication?.title || item.title || 'World membership'}`} style={[s.row, s.divider]} onPress={() => onManage(item.id)}>
      <Avatar user={{ ...item.creator, avatar: item.creator?.avatarUrl || item.creator?.avatar }} size={44} />
      <View style={s.copy}><Text style={s.rowTitle}>{item.premiumPublication?.title || item.title || `${(item.creator?.name || 'Creator').split(' ')[0]}'s World`}</Text><Text style={s.libraryDetail}>{libraryMembershipDetail(item)}</Text></View><Text style={s.manage}>Manage ›</Text>
    </Pressable>)}
    {!owned.loading && !memberships.loading && !owned.error && !memberships.error && !items.length && !worlds.length ? <Text style={shared.paragraph}>What you unlock lives here forever. Worlds you join appear here while your membership is active.</Text> : null}
  </View>;
}
function BringFriends({ run, showAll, onShowAll }: { run: (action: () => Promise<void>) => Promise<void>; showAll: boolean; onShowAll: () => void }) {
  const resource = useSettingsResource(api.getOwnerInvitations);
  const data = resource.data, count = data?.joinedCount || 0;
  return <><Feedback loading={resource.loading} error={resource.error} retry={() => void resource.reload()} />{data && !resource.error ? <>
    <View style={s.friends}>{Array.from({ length: 3 }, (_, index) => data.friends[index] ? <View key={data.friends[index].id} style={{ alignItems: 'center', gap: 6 }}><Avatar user={data.friends[index]} size={56} /><Text style={s.detail}>{(data.friends[index].name || data.friends[index].username || 'Friend').split(' ')[0]}</Text></View> : <View key={index} style={s.placeholder}><Feather name="plus" size={24} color="#9CCBFF" /></View>)}</View>
    {showAll ? data.friends.map(friend => <View key={friend.id} style={s.row}><Avatar user={friend} size={38} /><Text style={s.rowTitle}>{friend.name || friend.username || 'Friend'}</Text></View>) : null}
    <Text style={[s.title, { textAlign: 'center', marginTop: 20 }]}>{data.ringEarned || count >= 3 ? 'Your gold ring is on' : `${3 - count} more ${3 - count === 1 ? 'friend' : 'friends'} and a gold ring`}</Text><Text style={[shared.paragraph, { textAlign: 'center' }]}>Invite the people you want here. When three join, a gold ring appears on your photo.</Text>
    <Button title="Send an invite" primary disabled={!data.code} onPress={() => void run(async () => { await Share.share({ message: `Join me on @seen: ${WEB_BASE_URL}/invite/${encodeURIComponent(data.code)}` }); })} />
    <Text style={[s.detail, { textAlign: 'center', marginTop: 14 }]}>Only you see who joined with your invite.</Text>{count > 0 ? <Button title={`See all (${count})`} onPress={onShowAll} /> : null}
  </> : null}</>;
}
function ThanksDetail({ item, openWeb: _openWeb }: { item: GiftThanks; openWeb: (path: string) => void }) {
  const { openAppLink: openWeb, nativeDestination } = useNativeNavigation();
  const actor = item.relatedCreator || item.actor || {}, image = item.metadata?.giftImageUrl || item.giftImageUrl || item.gift?.imageUrl;
  return <View style={{ alignItems: 'center', paddingTop: 16 }}><Avatar user={{ ...actor, avatar: actor.avatarUrl || actor.avatar }} size={64} /><Text style={[s.title, { marginTop: 14 }]}>{actor.name || actor.displayName || 'Creator'} thanked you</Text>{image ? <Image source={{ uri: resolveMediaUrl(image) }} resizeMode="contain" style={{ width: 100, height: 100, marginTop: 20 }} /> : null}<Text style={[shared.paragraph, { textAlign: 'center' }]}>{item.message || item.preview || item.title || 'Thank you for your gift'}</Text>{actor.username ? <Button title="View creator profile" onPress={() => openWeb(`/profile/${encodeURIComponent(actor.username!)}`)} /> : null}<Text style={s.detail}>Kept in Your things › Thanks</Text>{nativeDestination}</View>;
}
const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 10 }, title: { color: '#FFF', fontSize: 20, fontWeight: '700', lineHeight: 24, letterSpacing: -.3 }, back: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64, paddingVertical: 11 }, divider: { borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,.06)' }, icon: { width: 38, height: 38, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,.1)', backgroundColor: '#181D25', alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, minWidth: 0 }, rowTitle: { color: '#FFF', fontSize: 15, fontWeight: '600', lineHeight: 20 }, detail: { color: 'rgba(255,255,255,.42)', fontSize: 12.5, lineHeight: 18, marginTop: 3 }, section: { color: 'rgba(255,255,255,.5)', fontSize: 13, marginTop: 18, marginBottom: 4 },
  library: { paddingTop: 0 }, librarySection: { color: 'rgba(255,255,255,.5)', fontSize: 11, fontWeight: '700', letterSpacing: 1.2, marginTop: 20, marginBottom: 6 }, ownedCover: { width: 64, height: 40, borderRadius: 10, backgroundColor: '#181D25', alignItems: 'center', justifyContent: 'center' }, libraryDetail: { color: '#85888D', fontSize: 12, lineHeight: 18, marginTop: 3 }, manage: { color: '#85888D', fontSize: 12.5 },
  friends: { flexDirection: 'row', gap: 18, justifyContent: 'center', paddingTop: 20 }, placeholder: { width: 56, height: 56, borderRadius: 28, borderWidth: 1, borderColor: 'rgba(156,203,255,.3)', alignItems: 'center', justifyContent: 'center' },
});
