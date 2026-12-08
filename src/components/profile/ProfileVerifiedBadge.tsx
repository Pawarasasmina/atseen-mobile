import { useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Path, SvgXml } from 'react-native-svg';
import type { User } from '../../types';
import { verifiedConfirmationSvg } from '../../assets/verifiedConfirmation';
import { verifiedSealPath } from '../../utils/verificationBadge';
import { VerificationFlowSheet } from '../settings/VerificationFlowSheet';
import { SettingsBottomSheet } from '../settings/SettingsBottomSheet';

export function VerificationSeal({ size = 18 }: { size?: number }) {
  return <Svg width={size} height={size} viewBox="0 0 24 24" fill="none"><Path d={verifiedSealPath} fill="#9CCBFF" stroke="#FFF" strokeWidth={1} /><Path d="m8.22 12.21 2.52 2.625 5.04-5.25" stroke="#FFF" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" /></Svg>;
}
export function ProfileVerifiedBadge({ profile, owner = true, accessToken, onRefresh }: { profile: User; owner?: boolean; accessToken?: string; onRefresh?: () => void }) {
  const [open, setOpen] = useState(false);
  if (!profile.verified && !profile.isVerified) return null;
  return <><Pressable accessibilityRole="button" accessibilityLabel="View verification details" hitSlop={8} onPress={() => setOpen(true)} style={s.badge}><VerificationSeal /></Pressable>{open ? <VerifiedBadgeSheet profile={profile} owner={owner} accessToken={accessToken} onClose={() => { setOpen(false); if (owner) onRefresh?.(); }} /> : null}</>;
}
export function VerifiedBadgeSheet(props: { profile: User; owner: boolean; accessToken?: string; onClose: () => void; settingsEntry?: boolean }) {
  if (props.owner) return <VerificationFlowSheet username={props.profile.username || ''} onClose={props.onClose} onSaved={() => {}} />;
  return <PublicBadgeSheet profile={props.profile} onClose={props.onClose} />;
}
function PublicBadgeSheet({ profile, onClose }: { profile: User; onClose: () => void }) {
  const { width } = useWindowDimensions();
  return <SettingsBottomSheet title="Verified account" closeLabel="Close verification details" busy={false} onClose={onClose} pageKey="public-verified-badge">
    <View accessible={false} pointerEvents="none" style={{ marginHorizontal: -4, marginTop: 2 }}><SvgXml xml={verifiedConfirmationSvg} width={width - 32} height={(width - 32) * 210 / 343} /></View>
    <Text accessibilityRole="header" style={s.title}>Verified account</Text>
    <View style={s.namePill}><Text numberOfLines={1} style={s.name}>{profile.username ? `@${profile.username}` : profile.name || 'Account'}</Text><VerificationSeal size={15} /></View>
    <Text style={s.detail}>This account has a verified badge.</Text>
    <Pressable accessibilityRole="button" onPress={onClose} style={s.done}><Text style={s.doneText}>Done</Text></Pressable>
  </SettingsBottomSheet>;
}
const s = StyleSheet.create({ badge: { width: 18, height: 18, alignItems: 'center', justifyContent: 'center' }, title: { color: '#FFF', fontSize: 21, lineHeight: 27, fontWeight: '700', letterSpacing: -.3, textAlign: 'center', marginTop: 18 }, namePill: { flexDirection: 'row', gap: 6, alignItems: 'center', alignSelf: 'center', maxWidth: '95%', marginTop: 10, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 99, backgroundColor: 'rgba(255,255,255,.05)' }, name: { color: '#FFF', fontSize: 14, lineHeight: 20, fontWeight: '700', flexShrink: 1 }, at: { color: '#9CCBFF' }, detail: { color: 'rgba(255,255,255,.62)', fontSize: 14, lineHeight: 22, textAlign: 'center', marginTop: 10 }, loading: { alignItems: 'center', marginTop: 12 }, done: { backgroundColor: '#9CCBFF', marginTop: 16, padding: 14, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 14 }, doneText: { color: '#0A0C0F', fontWeight: '700', fontSize: 13 }, error: { color: '#FF969D', fontSize: 12, lineHeight: 19, marginTop: 10, textAlign: 'center' }, retry: { padding: 10, alignItems: 'center' }, retryText: { color: '#9CCBFF', fontSize: 13 } });
