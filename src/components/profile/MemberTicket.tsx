import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Animated, Easing, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import type { Session, UnifiedProfile } from '../../types';
import { memberTicketData, ticketShareData, type MemberTicketData } from '../../utils/memberTicket';
import { WEB_BASE_URL } from '../../services/api';
import { MemberTicketArt } from './MemberTicketArt';
import { TicketShareSheet } from './TicketShareSheet';
import { TicketStoryComposer } from './TicketStoryComposer';

export function MemberTicket({ profile, session }: { profile: UnifiedProfile['profile']; session: Session }) {
  const [open, setOpen] = useState(false);
  const ticket = memberTicketData(profile, session.user);
  if (!ticket) return null;
  return <><Pressable accessibilityRole="button" accessibilityLabel={`Open your member ticket ${ticket.label}`} hitSlop={8} onPress={() => setOpen(true)} style={s.badge}><Text allowFontScaling={false} style={s.badgeText}>{ticket.label}</Text></Pressable>{open ? <MemberTicketViewer ticket={ticket} profile={profile} session={session} onClose={() => setOpen(false)} /> : null}</>;
}
export function MemberTicketViewer({ ticket, profile, session, onClose, onboarding = false, busy = false, error = '' }: { ticket: MemberTicketData; profile: UnifiedProfile['profile']; session: Session; onClose: () => void; onboarding?: boolean; busy?: boolean; error?: string }) {
  const reveal = useRef(new Animated.Value(onboarding ? 0 : 1)).current;
  useEffect(() => { let alive = true; void AccessibilityInfo.isReduceMotionEnabled().then(reduced => { if (alive) Animated.timing(reveal, { toValue: 1, duration: reduced ? 0 : 850, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(); }); return () => { alive = false; reveal.stopAnimation(); }; }, [reveal]);
  const { width, height } = useWindowDimensions();
  const [stage, setStage] = useState<'ticket' | 'share' | 'story'>('ticket');
  const [sharingBusy, setSharingBusy] = useState(false);
  const svg = useRef<Svg>(null);
  const cardWidth = Math.min(width - 60, height < 860 ? 300 : 340);
  const share = ticketShareData(ticket, profile.username || session.user.username || '', WEB_BASE_URL);
  const ownerId = String(profile.ownerUserId || session.user.id || session.user._id || '');
  return <Modal animationType="fade" onRequestClose={() => { if (!sharingBusy && !busy) stage === 'story' ? setStage('share') : stage === 'share' ? setStage('ticket') : onClose(); }}>
    <Animated.View style={[s.screen, { opacity: reveal, transform: [{ translateY: reveal.interpolate({ inputRange: [0, 1], outputRange: [28, 0] }) }] }]}>
      <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%"><Defs><RadialGradient id="ticket-screen-bg" cx="50%" cy="18%" rx="120%" ry="70%"><Stop offset="0" stopColor="#15223A" /><Stop offset=".55" stopColor="#0A0F19" /><Stop offset="1" stopColor="#06080B" /></RadialGradient></Defs><Rect width="100%" height="100%" fill="url(#ticket-screen-bg)" /></Svg>
      {stage === 'story' ? <TicketStoryComposer ticket={ticket} route={share.route} session={session} onBack={() => setStage('share')} onDone={() => setStage('ticket')} onBusyChange={setSharingBusy} /> : <SafeAreaView style={{ flex: 1 }}><ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <Text accessibilityRole="header" style={s.heading}>{onboarding ? 'YOU’RE IN' : 'YOUR TICKET'}</Text>
        <View style={s.cardShadow}><MemberTicketArt ticket={ticket} width={cardWidth} name={onboarding ? profile.displayName || session.user.name : undefined} svgRef={svg} /></View>
        <Pressable accessibilityRole="button" onPress={() => setStage('share')} style={[s.share, { width: cardWidth }]}><Feather name="share" size={17} color="#0A0C0F" /><Text style={s.shareText}>Share</Text></Pressable>
        <Pressable accessibilityRole="button" disabled={busy} onPress={onClose} style={s.close}>{busy ? <ActivityIndicator color="#9CCBFF" /> : <Text style={s.closeText}>{onboarding ? 'Continue' : 'Close'}</Text>}</Pressable>{error ? <Text accessibilityRole="alert" style={{ color: '#F17878', textAlign: 'center' }}>{error}</Text> : null}
      </ScrollView></SafeAreaView>}
      {stage === 'share' ? <TicketShareSheet ticket={ticket} ownerId={ownerId} share={share} accessToken={session.accessToken} ticketSvg={svg} onClose={() => setStage('ticket')} onStory={() => setStage('story')} onBusyChange={setSharingBusy} /> : null}
    </Animated.View>
  </Modal>;
}
const s = StyleSheet.create({
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderWidth: 1, borderColor: 'rgba(255,255,255,.14)', borderRadius: 99, backgroundColor: 'rgba(156,203,255,.06)' }, badgeText: { color: '#D6EAFF', fontSize: 10, lineHeight: 13, fontWeight: '700' },
  screen: { flex: 1, backgroundColor: '#06080B' }, content: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 24 }, heading: { color: '#9CCBFF', fontSize: 12, fontWeight: '700', letterSpacing: 2, marginBottom: 18 },
  cardShadow: { shadowColor: '#000', shadowOpacity: .4, shadowRadius: 30, shadowOffset: { width: 0, height: 20 } },
  share: { marginTop: 26, padding: 16, borderRadius: 18, backgroundColor: '#9CCBFF', flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 9 }, shareText: { color: '#0A0C0F', fontSize: 16, fontWeight: '700' }, close: { padding: 16 }, closeText: { color: 'rgba(255,255,255,.6)', fontSize: 14 },
});
