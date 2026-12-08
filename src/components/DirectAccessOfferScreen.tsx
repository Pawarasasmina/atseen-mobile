import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { Avatar } from './Avatar';
import { colors } from '../theme';
import { userName } from '../utils/format';
import type { User } from '../types';
import { CoinAmount } from './CoinAmount';

export type DirectAccessOffer = {
  enabled?: boolean;
  priceStars?: number;
  walletBalance?: number;
  callEnabled?: boolean;
  callPriceStars?: number;
  callDurationMinutes?: number;
  priorityPriceStars?: number;
  durationHours?: number;
  fanMessageLimit?: number;
  typicalReplyHours?: number | null;
  premiumAllowance?: { available?: boolean } | null;
};

const benefits: [keyof typeof Ionicons.glyphMap, string, (first: string, offer: DirectAccessOffer) => string][] = [
  ['chatbubble-ellipses-outline', 'A 48-hour private window', (_first, offer) => `Up to ${offer.fanMessageLimit || 3} messages from you — a real back-and-forth.`],
  ['file-tray-full-outline', 'Top of the priority inbox', () => 'Your message appears above standard conversations, so it never gets lost.'],
  ['time-outline', 'First reply within 48 hours', (first, offer) => `${first} guarantees a personal reply${offer.typicalReplyHours ? `, usually within ${Math.max(1, Number(offer.typicalReplyHours))}h` : ''}.`],
  ['refresh-outline', 'Refunded if unanswered', () => 'No reply in 48 hours? Your coins come back automatically.'],
];

export function DirectAccessOfferScreen({ busy, callOnly = false, offer, openCallForm = false, onClose, onRequestCall, onUnlock, person, visible }: { busy: boolean; callOnly?: boolean; offer: DirectAccessOffer | null; openCallForm?: boolean; onClose: () => void; onRequestCall?: (topic: string, priority: boolean) => void; onUnlock: (source: 'PAID' | 'PREMIUM_INCLUDED') => void; person?: User; visible: boolean }) {
  const insets = useSafeAreaInsets();
  const [callFormOpen, setCallFormOpenState] = useState(false);
  const setCallFormOpen = (value: boolean) => { setCallFormOpenState(value); if (!value && callOnly) onClose(); };
  const [callTopic, setCallTopic] = useState('');
  const [callPriority, setCallPriority] = useState(false);
  useEffect(() => { if (!visible) setCallFormOpen(false); else if (openCallForm) setCallFormOpen(true); }, [openCallForm, visible]);
  const name = userName(person);
  const first = name.split(/\s+/)[0] || 'this creator';
  const replyHours = Math.max(1, Number(offer?.typicalReplyHours || 6));
  const included = Boolean(offer?.premiumAllowance?.available);
  const insufficient = !included && Number(offer?.walletBalance || 0) < Number(offer?.priceStars || 0);
  const callBasePrice = Number(offer?.callPriceStars || 500);
  const callPriorityPrice = Number(offer?.priorityPriceStars || 200);
  const callTotal = callBasePrice + (callPriority ? callPriorityPrice : 0);
  const privateBubble = (copy: string, right = false) => <View style={[s.blurBubble, right && s.blurRight]}><Text style={s.blurText}>{copy}</Text><BlurView experimentalBlurMethod="dimezisBlurView" intensity={28} tint="dark" style={StyleSheet.absoluteFill} /></View>;
  return <Modal animationType={callOnly ? "fade" : "slide"} statusBarTranslucent transparent={callOnly} visible={visible} onRequestClose={onClose}><View style={[s.safe, callOnly && s.callOnlySafe, { paddingTop: callOnly ? 0 : Math.max(insets.top, 12) }]}>
    <View style={[s.header, callOnly && s.hidden]}><Pressable accessibilityLabel="Close Direct Access" disabled={busy} onPress={onClose} style={s.back}><Ionicons color={colors.text} name="chevron-back" size={25} /></Pressable><Avatar size={39} user={person} /><View style={s.identity}><View style={s.nameLine}><Text numberOfLines={1} style={s.name}>{name}</Text>{person?.isVerified || person?.verified ? <Ionicons color={colors.blue} name="checkmark-circle" size={14} /> : null}</View><Text style={s.directLabel}>Direct Access</Text></View></View>
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false} style={callOnly ? s.hidden : undefined}>
      <Text style={[s.priority, offer?.premiumAllowance && s.memberBanner]}>{offer?.premiumAllowance ? `Priority replies \u2014 you\u2019re in ${first}\u2019s World` : 'World members get priority replies'}</Text>
      <View style={s.quote}><Avatar size={34} user={person} /><View style={s.flex}><Text numberOfLines={2} style={s.quoteText}>“Write as you are — I read everything myself.”</Text><Text style={s.quoteBy}>{first} · Direct Access</Text></View></View>

      <View style={s.preview}><Text style={s.previewTitle}>RECENT PRIVATE REPLIES</Text><View style={s.previewMessages}>{privateBubble('How did you feel after you tried it?', true)}{privateBubble('I honestly felt lost until I saw another way.')}<View style={[s.lock, { top: 47, right: 38 }]}><Ionicons color={colors.blue} name="lock-closed-outline" size={9} /></View>{privateBubble('What would you tell someone who is waiting?', true)}{privateBubble('Stop waiting for the perfect moment and begin.')}<View style={[s.lock, { bottom: 4, left: 70 }]}><Ionicons color={colors.blue} name="lock-closed-outline" size={9} /></View></View><Text style={s.privateCopy}>Private stays private — yours will look like this to everyone else</Text><View style={s.trust}><Text style={s.trustText}>◷ replies within {replyHours}h</Text><Text style={s.trustText}>♡ 98% warm calls</Text><Text style={s.trustText}>↩ 48h or refund</Text></View></View>

      {offer?.callEnabled ? <View style={s.callCard}><Ionicons color="#FF4E88" name="call" size={18} /><View style={s.flex}><Text style={s.callTitle}>Call with {first}</Text><Text style={s.callCopy}>A real voice — just you and {first}</Text><View style={s.callMetaRow}><CoinAmount color={colors.faint} size={9} value={offer.callPriceStars || 500} /><Text style={s.callMeta}>· {offer.callDurationMinutes || 5} min · guaranteed or refunded</Text></View></View><Pressable disabled={busy} onPress={() => setCallFormOpen(true)} style={s.callButton}><Text style={s.callButtonText}>Request</Text></Pressable></View> : null}

      {offer?.premiumAllowance ? <View style={s.memberBanner}><Text style={s.memberCopy}>{included ? `You\u2019re in ${first}\u2019s World \u2014 one Direct Access window each month included` : 'Your included window has been used this month. Additional windows use coins.'}</Text></View> : null}
      <View style={s.story}><View style={s.spark}><Text style={s.sparkText}>✦</Text></View><Text style={s.storyTitle}>A real conversation.</Text><Text style={s.storyCopy}>Not one reply into the void. A private {offer?.durationHours || 48}-hour window with {first}, with a promise attached.</Text></View>
      <View>{benefits.map(([icon, title, copy]) => <View key={title} style={s.benefit}><View style={s.benefitIcon}><Ionicons color={colors.blue} name={icon} size={17} /></View><View style={s.flex}><Text style={s.benefitTitle}>{title}</Text><Text style={s.benefitCopy}>{copy(first, offer || {})}</Text></View></View>)}</View>
      <View style={s.priceCard}><View style={s.priceRow}><Text style={s.priceLabel}>Price</Text>{included ? <Text style={s.priceValue}>Included</Text> : <CoinAmount size={12} value={Number(offer?.priceStars || 0)} />}</View><View style={s.priceRow}><Text style={s.priceLabel}>Usually replies</Text><Text style={s.replyValue}>within {replyHours}h</Text></View><View style={[s.priceRow, s.lastRow]}><Text style={s.priceLabel}>Guarantee</Text><Text style={s.guarantee}>48h or refunded</Text></View></View>
      <Text style={s.charge}>You’re only charged when {first} replies.</Text>
    </ScrollView>
    <View style={[s.unlockWrap, callOnly && s.hidden, { paddingBottom: Math.max(insets.bottom, 16) }]}><Pressable accessibilityRole="button" disabled={busy || !offer?.enabled} onPress={() => onUnlock(included ? 'PREMIUM_INCLUDED' : 'PAID')} style={[s.unlock, (busy || !offer?.enabled) && s.disabled]}>{busy ? <ActivityIndicator color="#07101A" /> : <Text style={s.unlockText}>{included ? 'Open your window \u2014 included' : 'Unlock Direct Access'}</Text>}</Pressable>{insufficient ? <Text style={s.walletWarning}>Not enough coins — add coins in Wallet</Text> : null}</View>
    {callFormOpen ? <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.callFormLayer}><Pressable onPress={() => !busy && setCallFormOpen(false)} style={StyleSheet.absoluteFill} /><View style={s.callForm}><View style={s.callGrab} /><Pressable accessibilityLabel="Close call request" disabled={busy} onPress={() => setCallFormOpen(false)} style={s.callFormClose}><Ionicons color={colors.muted} name="close" size={21} /></Pressable><View style={s.callCreator}><Avatar size={64} user={person} /><Text style={s.callFormTitle}>Call with {first}</Text><Text style={s.callFormLead}>A real voice, one-on-one — just you and {first}.</Text><View style={s.callPrice}><CoinAmount size={17} value={callBasePrice} /><Text style={s.callMinutes}>· {offer?.callDurationMinutes || 5} min</Text></View></View><Text style={s.callTopicLabel}>WHAT IS THE CALL ABOUT?</Text><TextInput autoFocus editable={!busy} maxLength={160} onChangeText={setCallTopic} placeholder={`One line — ${first} reads it and decides`} placeholderTextColor={colors.faint} returnKeyType="done" style={s.callTopicInput} value={callTopic} /><Pressable accessibilityRole="switch" accessibilityState={{ checked: callPriority }} disabled={busy} onPress={() => setCallPriority((value) => !value)} style={[s.priorityOption, callPriority && s.priorityOptionOn]}><Ionicons color={colors.blue} name="flash-outline" size={17} /><View style={s.flex}><View style={s.priorityTitleRow}><Text style={s.priorityTitle}>Priority · +</Text><CoinAmount size={11} value={callPriorityPrice} /></View><Text style={s.priorityCopy}>your request is first in {first}’s queue</Text></View><View style={[s.priorityToggle, callPriority && s.priorityToggleOn]}><View style={[s.priorityKnob, callPriority && s.priorityKnobOn]} /></View></Pressable><Text style={s.callDecisionCopy}>{first} reads your topic and decides. Coins are held now and only paid when both sides connect. No answer in 48h — everything comes back.</Text><View style={s.callHoldNote}><Ionicons color="#58E5A0" name="lock-closed-outline" size={15} /><Text style={s.callHoldText}>The call happens inside @seen. Numbers and contacts are never shared. Once connected, the reserved time is paid.</Text></View><Pressable disabled={busy || !callTopic.trim()} onPress={() => { const topic = callTopic.trim(); const priority = callPriority; setCallFormOpen(false); setCallTopic(''); setCallPriority(false); onRequestCall?.(topic, priority); }} style={[s.callRequestSubmit, (busy || !callTopic.trim()) && s.disabled]}>{busy ? <ActivityIndicator color="#07101A" /> : <View style={s.requestCallLabel}><Text style={s.callRequestSubmitText}>Request the call ·</Text><CoinAmount color="#07101A" size={13} value={callTotal} /><Text style={s.callRequestSubmitText}>coins</Text></View>}</Pressable><Text style={s.callReminder}>reminder before the call · time within 48h</Text></View></KeyboardAvoidingView> : null}
  </View></Modal>;
}

const s = StyleSheet.create({
  memberBanner: { padding: 13, marginTop: 12, marginBottom: 10, borderWidth: 1, borderColor: 'rgba(156,203,255,.35)', borderRadius: 14, backgroundColor: '#141B22' }, memberCopy: { color: colors.blue, fontSize: 11, lineHeight: 17 },
  safe: { flex: 1, backgroundColor: '#080B0E' }, header: { height: 64, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,.05)' }, back: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,.05)', alignItems: 'center', justifyContent: 'center' }, identity: { flex: 1, minWidth: 0 }, nameLine: { flexDirection: 'row', alignItems: 'center', gap: 4 }, name: { color: colors.text, fontSize: 15, fontWeight: '900', maxWidth: '88%' }, directLabel: { color: colors.blue, fontSize: 10, marginTop: 2 }, content: { paddingHorizontal: 20, paddingBottom: 28 }, priority: { color: 'rgba(156,203,255,.62)', fontSize: 10, marginTop: 9, marginBottom: 11 }, quote: { flexDirection: 'row', alignItems: 'center', gap: 11, borderWidth: 1, borderColor: 'rgba(156,203,255,.23)', borderRadius: 16, backgroundColor: 'rgba(255,255,255,.02)', padding: 13 }, flex: { flex: 1, minWidth: 0 }, quoteText: { color: colors.text, fontSize: 13, lineHeight: 18, fontStyle: 'italic', fontWeight: '700' }, quoteBy: { color: 'rgba(156,203,255,.66)', fontSize: 9, marginTop: 5 }, preview: { marginTop: 18 }, previewTitle: { color: 'rgba(156,203,255,.5)', fontSize: 9, fontWeight: '900', letterSpacing: 1.5, marginBottom: 10 }, previewMessages: { minHeight: 142, gap: 7, position: 'relative' }, blurBubble: { maxWidth: '74%', overflow: 'hidden', borderRadius: 12, borderBottomLeftRadius: 4, backgroundColor: '#121820', paddingHorizontal: 12, paddingVertical: 8 }, blurRight: { alignSelf: 'flex-end', borderBottomLeftRadius: 12, borderBottomRightRadius: 4, backgroundColor: '#17212B' }, blurText: { color: 'rgba(255,255,255,.8)', fontSize: 10, fontWeight: '700' }, lock: { position: 'absolute', width: 20, height: 20, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(156,203,255,.38)', backgroundColor: '#0B1015', alignItems: 'center', justifyContent: 'center' }, privateCopy: { color: colors.faint, fontSize: 8.5, textAlign: 'center', marginTop: 4 }, trust: { flexDirection: 'row', justifyContent: 'center', gap: 13, marginTop: 10 }, trustText: { color: colors.muted, fontSize: 8.5 }, callCard: { flexDirection: 'row', alignItems: 'center', gap: 11, marginTop: 15, padding: 14, borderWidth: 1, borderColor: 'rgba(88,229,160,.28)', borderRadius: 17, backgroundColor: 'rgba(88,229,160,.035)' }, callTitle: { color: colors.text, fontSize: 13, fontWeight: '900' }, callCopy: { color: colors.blue, fontSize: 9, marginTop: 2 }, callMeta: { color: colors.faint, fontSize: 8.5, marginTop: 3 }, callButton: { minWidth: 76, minHeight: 36, borderRadius: 18, backgroundColor: '#8FC5FF', alignItems: 'center', justifyContent: 'center' }, callButtonText: { color: '#07101A', fontSize: 11, fontWeight: '900' }, story: { alignItems: 'center', borderTopWidth: 1, borderTopColor: 'rgba(156,203,255,.14)', marginHorizontal: -20, marginTop: 44, paddingHorizontal: 36, paddingTop: 66, paddingBottom: 24 }, spark: { position: 'absolute', top: -30, width: 60, height: 60, borderRadius: 30, borderWidth: 1, borderColor: 'rgba(156,203,255,.38)', backgroundColor: '#101821', alignItems: 'center', justifyContent: 'center' }, sparkText: { color: '#8FC5FF', fontSize: 28 }, storyTitle: { color: colors.text, fontSize: 25, fontWeight: '900', letterSpacing: -.7 }, storyCopy: { maxWidth: 300, color: colors.muted, fontSize: 12, lineHeight: 19, textAlign: 'center', marginTop: 9 }, benefit: { flexDirection: 'row', gap: 13, paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,.04)' }, benefitIcon: { width: 38, height: 38, borderRadius: 11, borderWidth: 1, borderColor: 'rgba(156,203,255,.28)', backgroundColor: 'rgba(156,203,255,.06)', alignItems: 'center', justifyContent: 'center' }, benefitTitle: { color: colors.text, fontSize: 13, fontWeight: '900' }, benefitCopy: { color: colors.muted, fontSize: 10.5, lineHeight: 16, marginTop: 4 }, priceCard: { marginTop: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,.09)', borderRadius: 17, backgroundColor: '#11151B', paddingHorizontal: 16 }, priceRow: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,.07)' }, lastRow: { borderBottomWidth: 0 }, priceLabel: { color: colors.muted, fontSize: 12 }, priceValue: { color: colors.text, fontSize: 12, fontWeight: '900' }, replyValue: { color: colors.blue, fontSize: 12, fontWeight: '900' }, guarantee: { color: '#58E5A0', fontSize: 12, fontWeight: '900' }, gold: { color: '#D8A33C', fontSize: 9 }, goldDark: { color: '#9A6800', fontSize: 10 }, charge: { color: colors.faint, fontSize: 9.5, textAlign: 'center', marginTop: 10 }, unlockWrap: { paddingHorizontal: 20, paddingTop: 13, paddingBottom: 16, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,.05)', backgroundColor: '#080B0E' }, unlock: { minHeight: 51, borderRadius: 14, backgroundColor: '#8FC5FF', alignItems: 'center', justifyContent: 'center' }, unlockText: { color: '#07101A', fontSize: 15, fontWeight: '900' }, walletWarning: { color: '#F3BF69', fontSize: 10, fontWeight: '800', textAlign: 'center', marginTop: 8 }, disabled: { opacity: .5 },
  callMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 3 },
  callOnlySafe: { backgroundColor: 'transparent' },
  hidden: { display: 'none' },
  unlockLabel: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  callFormLayer: { position: 'absolute', inset: 0, zIndex: 20, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,.62)' },
  callForm: { borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderBottomWidth: 0, borderColor: colors.line, backgroundColor: '#11151B', padding: 20, paddingBottom: 28 },
  callFormHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  callFormTitle: { color: colors.text, fontSize: 18, fontWeight: '900' },
  callFormSubtitle: { color: colors.muted, fontSize: 11, marginTop: 3 },
  callTopicInput: { height: 50, marginTop: 0, borderWidth: 1, borderColor: 'rgba(156,203,255,.24)', borderRadius: 14, backgroundColor: 'rgba(255,255,255,.035)', color: colors.text, fontSize: 13, paddingHorizontal: 14, paddingVertical: 0 },
  callTopicCount: { color: colors.faint, fontSize: 9, textAlign: 'right', marginTop: 5 },
  callHoldNote: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, marginTop: 12, padding: 12, borderWidth: 1, borderColor: 'rgba(88,229,160,.2)', borderRadius: 13, backgroundColor: 'rgba(88,229,160,.04)' },
  callHoldText: { flex: 1, color: colors.muted, fontSize: 10, lineHeight: 15 },
  callRequestSubmit: { minHeight: 48, marginTop: 14, borderRadius: 14, backgroundColor: '#8FC5FF', alignItems: 'center', justifyContent: 'center' },
  callRequestSubmitText: { color: '#07101A', fontSize: 14, fontWeight: '900' },
  callGrab: { width: 34, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,.3)', alignSelf: 'center', marginTop: -10, marginBottom: 12 },
  callFormClose: { position: 'absolute', right: 20, top: 20, width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  callCreator: { alignItems: 'center', paddingTop: 5 },
  callFormLead: { color: '#C7E2FF', fontSize: 11, textAlign: 'center', marginTop: 6 },
  callPrice: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 18 },
  callMinutes: { color: colors.faint, fontSize: 10, fontWeight: '700' },
  callTopicLabel: { color: colors.faint, fontSize: 9, fontWeight: '900', letterSpacing: 1.5, marginTop: 24, marginBottom: 8 },
  priorityOption: { minHeight: 61, flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10, paddingHorizontal: 13, borderWidth: 1, borderColor: colors.line, borderRadius: 13, backgroundColor: 'rgba(255,255,255,.025)' },
  priorityOptionOn: { borderColor: 'rgba(156,203,255,.55)', backgroundColor: 'rgba(156,203,255,.08)' },
  priorityTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  priorityTitle: { color: colors.text, fontSize: 13, fontWeight: '900' },
  priorityCopy: { color: colors.faint, fontSize: 9, marginTop: 3 },
  priorityToggle: { width: 42, height: 24, borderRadius: 12, padding: 3, backgroundColor: 'rgba(255,255,255,.15)' },
  priorityToggleOn: { backgroundColor: '#8FC5FF' },
  priorityKnob: { width: 18, height: 18, borderRadius: 9, backgroundColor: '#FFF' },
  priorityKnobOn: { marginLeft: 18 },
  callDecisionCopy: { color: colors.faint, fontSize: 9, lineHeight: 15, marginTop: 12 },
  requestCallLabel: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  callReminder: { color: colors.faint, fontSize: 8.5, textAlign: 'center', marginTop: 8 },
});
