import { COIN_IMAGE } from '../CoinIcon';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, AppState, Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { api, resolveMediaUrl } from '../../services/api';
import { activeLibraryMembership } from '../../utils/libraryPresentation';
import type { SettingsMembership } from '../../services/settingsTypes';
import { useSettingsResource } from '../settings/useSettingsResource';
import { Avatar } from '../Avatar';
import { SettingsBottomSheet } from '../settings/SettingsBottomSheet';

type Screen = 'manage' | 'cancel' | 'done';
const date = (value?: string) => value && Number.isFinite(new Date(value).getTime()) ? new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : 'Date unavailable';
export function WorldMembershipFlow({ membershipId, onClose, onSaved, onWallet }: { membershipId: string; onClose: () => void; onSaved: () => void; onWallet: () => void }) {
  const [screen, setScreen] = useState<Screen>('manage'), [busy, setBusy] = useState(false), [error, setError] = useState(''), [receiptEmailSent, setReceiptEmailSent] = useState(false);
  const memberships = useSettingsResource(api.getSettingsMemberships), wallet = useSettingsResource(api.getWallet);
  const getDetail = useCallback(() => api.getWorldMembershipLibrary(membershipId), [membershipId]);
  const detail = useSettingsResource(getDetail);
  const lock = useRef(false), command = useRef<{ renew: boolean; key: string } | null>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const membership = memberships.data?.items.find(item => item.id === membershipId);
  const cancelled = Boolean(membership?.cancelAtPeriodEnd || membership?.status === 'CANCEL_AT_PERIOD_END');
  const allowed = Boolean(membership && activeLibraryMembership(membership) && !memberships.loading && !memberships.error && !busy);
  const items = detail.data?.items || [];
  const collageImages = [...new Set([membership?.creator?.avatarUrl || membership?.creator?.avatar, ...items.map(item => item.image)].filter((image): image is string => Boolean(image)))].slice(0, 6);
  const change = (next: Screen) => { if (!lock.current) { setError(''); setScreen(next); } };
  const close = () => { if (!lock.current) onClose(); };
  const back = () => { if (screen === 'cancel') change('manage'); else close(); };
  useEffect(() => { scroll.current?.scrollTo({ y: 0, animated: false }); }, [screen]);
  useEffect(() => {
    const refresh = () => { if (!lock.current) { void memberships.reload(); void detail.reload(); void wallet.reload(); } };
    const sub = AppState.addEventListener('change', state => { if (state === 'active') refresh(); });
    const timer = setInterval(refresh, 30000);
    return () => { sub.remove(); clearInterval(timer); };
  }, [memberships.reload, detail.reload, wallet.reload]);
  const save = async (renew: boolean) => {
    if (lock.current || !membership || !allowed) return;
    lock.current = true; setBusy(true); setError('');
    if (!command.current || command.current.renew !== renew) command.current = { renew, key: `mobile-world-${membershipId}-${renew ? 'resume' : 'cancel'}-${Date.now()}-${Math.random().toString(36).slice(2)}` };
    try {
      const result = await api.setMembershipRenewal(membershipId, renew, command.current.key);
      if (!result.membership) throw new Error('Unable to confirm the membership update. Retry to check this request.');
      const next = { ...membership, ...result.membership, creator: membership.creator, premiumPublication: membership.premiumPublication };
      next.autoRenew = next.status === 'ACTIVE' && !next.cancelAtPeriodEnd;
      memberships.setData({ items: memberships.data!.items.map(item => item.id === membershipId ? next : item) });
      command.current = null;
      setReceiptEmailSent(result.receiptEmailSent === true); setScreen(renew ? 'manage' : 'done'); onSaved();
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to update your membership. Please try again.'); }
    finally { lock.current = false; setBusy(false); }
  };
  const title = membership?.premiumPublication?.title || membership?.title || `${(membership?.creator?.name || 'Creator').split(' ')[0]}'s World`;
  const end = date(membership?.currentPeriodEnd);
  const who = (cancelling = false) => membership ? <View style={s.who}><Avatar user={{ ...membership.creator, avatar: membership.creator?.avatarUrl || membership.creator?.avatar }} size={52} /><View style={s.flex}><Text style={s.worldTitle}>{title}</Text><Text style={s.small}>Member #{membership.memberNumber || '—'} · {cancelling ? `${membership.starsPerPeriod.toLocaleString()} coins a month` : `since ${date(membership.joinedAt || membership.currentPeriodStart)}`}</Text></View></View> : null;
  const button = (label: string, action: () => void, primary = true, disabled = false) => <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy || disabled }} disabled={busy || disabled} onPress={action} style={[s.button, primary ? s.primary : s.secondary, (busy || disabled) && { opacity: .5 }]}><Text style={[s.buttonLabel, primary && { color: '#0A0C0F' }]}>{label}</Text></Pressable>;
  const preview = () => items.length ? <View style={s.waiting}><Text style={s.kicker}>WAITING FOR YOU INSIDE</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.previews}>{items.map(item => <View key={item.id} style={s.preview}><View style={s.poster}>{item.image ? <Image source={{ uri: resolveMediaUrl(item.image) }} resizeMode="cover" style={StyleSheet.absoluteFill} /> : <Feather name={item.kind === 'story' ? 'image' : 'bookmark'} size={25} color="#9CCBFF" />}</View><Text numberOfLines={2} style={s.previewTitle}>{item.title}</Text><Text style={s.previewType}>{item.kind === 'story' ? 'Private story' : 'Chapter'}</Text></View>)}</ScrollView></View> : null;
  if (screen === 'manage') return <SettingsBottomSheet title="Membership" closeLabel="Close membership" busy={busy} pageKey={membershipId} onClose={close}>
    {memberships.loading && !membership ? <ActivityIndicator color="#9CCBFF" style={{ marginVertical: 40 }} /> : null}
    {memberships.error ? <View><Text accessibilityRole="alert" style={s.error}>{memberships.error}</Text>{button('Try again', () => void memberships.reload())}</View> : null}
    {!membership && !memberships.loading && !memberships.error ? <Text style={s.copy}>This membership is no longer available.</Text> : null}
    {membership ? <>
        {who()}
        {detail.loading && !detail.data ? <ActivityIndicator color="#9CCBFF" style={{ marginTop: 20 }} /> : null}
        {detail.error ? <View><Text accessibilityRole="alert" style={s.error}>{detail.error}</Text>{button('Retry membership details', () => void detail.reload(), false)}</View> : detail.data ? <LinearGradient colors={['rgba(156,203,255,.1)', 'rgba(255,255,255,.03)']} style={s.recap}><Text style={s.kicker}>YOUR MONTH INSIDE</Text><View style={s.stats}>{([['stories', 'new stories'], ['chapters', 'new chapters'], ['messages', 'messages in your circles']] as const).map(([key, label]) => <View key={key} style={s.flex}><Text style={s.stat}>{detail.data!.recap?.[key] ?? '—'}</Text><Text style={s.small}>{label}</Text></View>)}</View></LinearGradient> : null}
        {cancelled ? <View style={s.recap}><Text style={s.worldTitle}>Your membership ends {end}</Text><Text style={s.copy}>Everything stays open until then. No more charges.</Text>{button('Restart membership', () => void save(true), true, !allowed)}</View> : <View style={s.payment}>
          <View style={s.paymentRow}><View style={s.flex}><Text style={s.paymentTitle}>Next payment</Text><Text style={s.small}>We’ll remind you 3 days before</Text></View><View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><Text style={s.paymentTitle}>{end} ·</Text><Image source={COIN_IMAGE} style={{ width: 12, height: 12 }} /><Text style={s.paymentTitle}>{membership.starsPerPeriod.toLocaleString()}</Text></View></View>
          {wallet.data?.wallet.balance !== undefined && wallet.data.wallet.balance < membership.starsPerPeriod ? <Pressable accessibilityRole="button" disabled={busy} style={s.paymentRow} onPress={onWallet}><View><Text style={s.blue}>Top up to stay</Text><Text style={s.small}>You have {wallet.data.wallet.balance.toLocaleString()} coins. Renewal needs {membership.starsPerPeriod.toLocaleString()}.</Text></View></Pressable> : null}
          <Pressable accessibilityRole="button" disabled={!allowed} style={s.paymentRow} onPress={() => change('cancel')}><Text style={[s.paymentTitle, { color: '#FF8A8A' }, !allowed && { opacity: .5 }]}>Cancel membership</Text></Pressable>
        </View>}
        <Text style={s.footnote}>Cancel anytime. You keep access until the end of your current period.</Text>
      </> : null}
    {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
  </SettingsBottomSheet>;
  return <Modal animationType="slide" presentationStyle="fullScreen" onRequestClose={back}><SafeAreaProvider><SafeAreaView style={s.safe}>
    <ScrollView ref={scroll} showsVerticalScrollIndicator={false} contentContainerStyle={[s.body, screen === 'done' && { flexGrow: 1, justifyContent: 'center' }, screen === 'cancel' && !collageImages.length && { paddingTop: 72 }]}>
      {screen !== 'done' ? <>
        {screen === 'cancel' && collageImages.length ? <View accessible={false} style={s.collage}>{collageImages.map(image => <Image key={image} source={{ uri: resolveMediaUrl(image) }} style={s.collageImage} />)}<LinearGradient colors={['rgba(10,12,15,.2)', '#0A0C0F']} style={StyleSheet.absoluteFill} /></View> : null}
        <Pressable accessibilityRole="button" accessibilityLabel={screen === 'cancel' ? 'Back to membership' : 'Back to your library'} disabled={busy} onPress={back} style={[s.back, screen === 'cancel' && { position: 'absolute', top: 24, left: 20 }]}><Feather name="chevron-left" size={23} color="#FFF" /></Pressable>
      </> : null}
      {memberships.loading && !membership ? <ActivityIndicator color="#9CCBFF" style={{ marginVertical: 40 }} /> : null}
      {memberships.error ? <View><Text accessibilityRole="alert" style={s.error}>{memberships.error}</Text>{button('Try again', () => void memberships.reload())}</View> : null}
      {!membership && !memberships.loading && !memberships.error ? <Text style={s.copy}>This membership is no longer available.</Text> : null}
      {membership && screen === 'cancel' ? <>
        {who(true)}<Text style={s.heading}>Cancel your{`\n`}membership?</Text><Text style={s.copy}>Here’s exactly what happens — nothing more.</Text>
        <View style={s.timeline}>{[
          ['Today', 'Everything stays open — stories, chapters, circles.'],
          [end, 'Your membership ends. Nothing more is charged.'],
          ['Anytime after', membership.memberNumber ? `Restart in one tap — member #${membership.memberNumber} is held for 30 days.` : 'You can join this World again.'],
        ].map(([heading, copy], index) => <View key={heading} style={[s.timelineRow, index === 2 && { borderLeftColor: 'transparent' }]}><View style={[s.dot, index === 0 && s.dotOn, index === 2 && { borderColor: '#44484D' }]} /><Text style={s.paymentTitle}>{heading}</Text><Text style={s.small}>{copy}</Text></View>)}</View>
        {preview()}
      </> : membership && screen === 'done' ? <View style={s.success}>
        <LinearGradient colors={['rgba(156,203,255,.22)', 'rgba(156,203,255,.03)']} style={s.successRing}><Feather name="check" size={40} color="#9CCBFF" /></LinearGradient>
        <Text style={[s.heading, { textAlign: 'center' }]}>Your membership is cancelled</Text><Text style={[s.copy, { textAlign: 'center' }]}>You won’t be charged again.{receiptEmailSent ? ' A confirmation is on its way to your email.' : ''}</Text><View style={[s.successCard, s.who]}><Avatar user={{ ...membership.creator, avatar: membership.creator?.avatarUrl || membership.creator?.avatar }} size={40} /><View style={s.flex}><Text style={s.worldTitle}>{title}</Text><Text style={s.small}>Open for you until {end}</Text></View></View>
      </View> : null}
    </ScrollView>
    {membership ? <View style={s.footer}>
      {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
      {screen === 'cancel' ? <>{button(busy ? 'Cancelling…' : 'Finish cancellation', () => void save(false), true, !allowed)}{button('Go back', () => change('manage'), false)}</> : <>{button('Done', close)}{button(busy ? 'Restarting…' : 'Restart membership', () => void save(true), false, !allowed)}</>}
    </View> : error ? <Text accessibilityRole="alert" style={[s.error, { padding: 20 }]}>{error}</Text> : null}
  </SafeAreaView></SafeAreaProvider></Modal>;
}
const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#0A0C0F' }, body: { paddingHorizontal: 24, paddingTop: 16, paddingBottom: 32 }, flex: { flex: 1, minWidth: 0 }, back: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#1B1D20', alignItems: 'center', justifyContent: 'center', marginBottom: 18, zIndex: 1 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 14 }, worldTitle: { color: '#FFF', fontSize: 16, fontWeight: '700', lineHeight: 23 }, small: { color: '#85888D', fontSize: 12.5, lineHeight: 19, marginTop: 3 }, copy: { color: '#999DA4', fontSize: 14, lineHeight: 22, marginTop: 10 }, blue: { color: '#9CCBFF', fontWeight: '700' },
  recap: { marginTop: 16, padding: 16, borderWidth: 1, borderColor: 'rgba(156,203,255,.16)', borderRadius: 20, backgroundColor: 'rgba(255,255,255,.03)' }, kicker: { color: '#9CCBFF', fontSize: 11, fontWeight: '700', letterSpacing: 1.3 }, stats: { flexDirection: 'row', gap: 8, marginTop: 14 }, stat: { color: '#FFF', fontSize: 28, fontWeight: '800' }, payment: { marginTop: 12, borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,.05)', backgroundColor: 'rgba(255,255,255,.035)' }, paymentRow: { padding: 16, flexDirection: 'row', gap: 12, alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,.06)' }, paymentTitle: { color: '#FFF', fontSize: 14, fontWeight: '600', lineHeight: 21 }, footnote: { marginTop: 14, color: '#85888D', fontSize: 11.5, lineHeight: 18, textAlign: 'center' },
  heading: { color: '#FFF', fontSize: 32, lineHeight: 36, letterSpacing: -.8, fontWeight: '800', marginTop: 20 }, timeline: { marginTop: 30, marginBottom: 28, paddingLeft: 7 }, timelineRow: { paddingLeft: 20, paddingBottom: 24, borderLeftWidth: 1, borderLeftColor: 'rgba(255,255,255,.2)' }, dot: { position: 'absolute', left: -8, top: 3, width: 15, height: 15, borderRadius: 8, borderWidth: 2, borderColor: '#9CCBFF', backgroundColor: '#0A0C0F' }, dotOn: { backgroundColor: '#9CCBFF' }, collage: { height: 240, marginHorizontal: -24, marginTop: -16, marginBottom: -70, flexDirection: 'row', flexWrap: 'wrap', gap: 8, overflow: 'hidden' }, collageImage: { width: '30%', height: 150, borderRadius: 12, transform: [{ rotate: '-8deg' }] },
  waiting: { marginTop: 4 }, previews: { gap: 10, paddingVertical: 12 }, preview: { width: 104 }, poster: { width: 104, height: 156, backgroundColor: '#151A21', borderRadius: 12, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }, previewTitle: { color: '#FFF', fontSize: 12, lineHeight: 16, fontWeight: '600', marginTop: 6 }, previewType: { color: '#85888D', fontSize: 11, marginTop: 2 },
  footer: { paddingTop: 12, paddingHorizontal: 20, paddingBottom: 18, backgroundColor: '#0A0C0F' }, button: { width: '100%', padding: 16, minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 10 }, primary: { backgroundColor: '#9CCBFF' }, secondary: { backgroundColor: 'rgba(255,255,255,.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,.06)' }, buttonLabel: { color: '#FFF', fontSize: 15, fontWeight: '700' }, error: { color: '#FFAAAA', fontSize: 13, lineHeight: 20, marginTop: 12 }, success: { paddingTop: 70, paddingBottom: 20 }, successRing: { width: 92, height: 92, borderRadius: 46, borderWidth: 1.5, borderColor: '#9CCBFF66', alignSelf: 'center', alignItems: 'center', justifyContent: 'center', marginBottom: 10 }, successCard: { marginTop: 26, borderRadius: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,.06)', backgroundColor: 'rgba(255,255,255,.03)', padding: 16 },
});
