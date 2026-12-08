import { useEffect, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather, Ionicons } from '@expo/vector-icons';
import type Svg from 'react-native-svg';
import * as Clipboard from 'expo-clipboard';
import * as Sharing from 'expo-sharing';
import { api } from '../../services/api';
import type { ShareRecipient } from '../../types';
import type { MemberTicketData, ticketShareData } from '../../utils/memberTicket';
import { withTicketImage } from '../../utils/ticketImage';
import { remainingShareRecipients, toggleShareRecipient } from '../../utils/seenShare';
import { hydrateProfileStatuses } from '../../utils/profileStatus';
import { Avatar } from '../Avatar';
import { ProfileStatusBadge } from '../ProfileStatusBadge';
import { TicketChatCard } from './TicketChatCard';

export function TicketShareSheet({ ticket, ownerId, share, accessToken, ticketSvg, onClose, onStory, onBusyChange }: { ticket: MemberTicketData; ownerId: string; share: ReturnType<typeof ticketShareData>; accessToken: string; ticketSvg: RefObject<Svg | null>; onClose: () => void; onStory: () => void; onBusyChange: (value: boolean) => void }) {
  const { height, width } = useWindowDimensions(), insets = useSafeAreaInsets();
  const [query, setQuery] = useState(''), [people, setPeople] = useState<ShareRecipient[]>([]), [selected, setSelected] = useState<ShareRecipient[]>([]);
  const [message, setMessage] = useState(''), [notice, setNotice] = useState(''), [pending, setPending] = useState('');
  const [loading, setLoading] = useState(true), [loadError, setLoadError] = useState(''), [retry, setRetry] = useState(0), [keyboard, setKeyboard] = useState(false);
  const lock = useRef(false), alive = useRef(true), scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    let active = true; setLoading(true); setLoadError('');
    const timer = setTimeout(async () => {
      try { const result = await api.listShareRecipients(query, accessToken); if (!active) return; setPeople(result.people || []); const hydrated = await hydrateProfileStatuses(result.people || [], api.getPublicProfile); if (active) setPeople(hydrated); }
      catch (failure) { if (active) { setPeople([]); setLoadError(failure instanceof Error ? failure.message : 'Could not load people.'); } }
      finally { if (active) setLoading(false); }
    }, query ? 250 : 0);
    return () => { active = false; clearTimeout(timer); };
  }, [query, accessToken, retry]);
  useEffect(() => { const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboard(true)); const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboard(false)); return () => { show.remove(); hide.remove(); }; }, []);
  const close = () => { if (!lock.current) { Keyboard.dismiss(); onClose(); } };
  const run = async (key: string, action: () => Promise<void>) => {
    if (lock.current) return; lock.current = true; setPending(key); setNotice(''); onBusyChange(true);
    try { await action(); } catch (failure) { if (alive.current) setNotice(failure instanceof Error ? failure.message : 'Could not share your ticket.'); }
    finally { lock.current = false; onBusyChange(false); if (alive.current) setPending(''); }
  };
  const nativeShare = () => Share.share(Platform.OS === 'ios' ? { title: share.title, message: `${share.title}\n${share.previewText}`, url: share.url } : { title: share.title, message: `${share.title}\n${share.previewText}\n${share.url}` });
  const external = (target: 'whatsapp' | 'telegram' | 'messages') => void run(target, async () => {
    Keyboard.dismiss();
    const text = `${share.title}. ${share.previewText} ${share.url}`;
    const url = target === 'whatsapp' ? `whatsapp://send?text=${encodeURIComponent(text)}` : target === 'telegram' ? `https://t.me/share/url?url=${encodeURIComponent(share.url)}&text=${encodeURIComponent(`${share.title}. ${share.previewText}`)}` : `sms:${Platform.OS === 'ios' ? '&' : '?'}body=${encodeURIComponent(text)}`;
    try { await Linking.openURL(url); } catch { await nativeShare(); }
  });
  const send = () => void run('send', async () => {
    if (!selected.length || !ownerId) return;
    const result = await api.sendSharedTicket(ownerId, selected.map(person => person.id), message, accessToken);
    const remaining = remainingShareRecipients(selected, result.sent || []);
    if (!remaining.length) { Keyboard.dismiss(); onClose(); }
    else { setSelected(remaining); setNotice(result.sent?.length ? 'Sent to some people. Only remaining recipients are selected for retry.' : result.failed?.[0]?.message || 'Delivery could not be confirmed. Please try again.'); }
  });
  const toggle = (person: ShareRecipient) => { if (lock.current) return; if (selected.length >= 10 && !selected.some(item => item.id === person.id)) setNotice('You can send to up to 10 people at once.'); setSelected(old => toggleShareRecipient(old, person)); };
  const shortcut = (label: string, icon: string, onPress: () => void) => <Pressable accessibilityRole="button" key={label} accessibilityLabel={label} disabled={Boolean(pending)} onPress={onPress} style={s.shortcut}><View style={s.shortcutCircle}>{icon === 'whatsapp' ? <Ionicons name="logo-whatsapp" size={20} color="#AAAEB5" /> : <Feather name={icon as keyof typeof Feather.glyphMap} size={19} color="#AAAEB5" />}</View><Text style={s.shortcutLabel}>{label}</Text></Pressable>;
  return <Modal transparent animationType="fade" onRequestClose={close}><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.overlay}>
    <Pressable accessibilityRole="button" accessibilityLabel="Close ticket sharing" disabled={Boolean(pending)} onPress={close} style={s.scrim} />
    <View accessibilityViewIsModal style={[s.sheet, { maxHeight: height * .88, paddingBottom: keyboard ? 12 : Math.max(36, insets.bottom) }]}>
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false} style={{ flexGrow: 0 }}>
        <View style={s.handle} /><Text accessibilityRole="header" style={s.title}>Share</Text>
        {!keyboard ? <><Text style={s.section}>HOW IT LOOKS IN A CHAT</Text><View style={s.preview}><TicketChatCard ticket={ticket} title={share.title} previewText={share.previewText} width={Math.min(300, width - 90)} /></View></> : null}
        <Text style={[s.section, { marginTop: 18 }]}>SEND IN @SEEN</Text><TextInput accessibilityLabel="Search ticket recipients" autoCapitalize="none" autoCorrect={false} placeholder="Search" placeholderTextColor="#747B85" style={s.search} value={query} onChangeText={setQuery} editable={!pending} onFocus={() => { setKeyboard(true); scroll.current?.scrollTo({ y: 0, animated: false }); }} maxLength={80} />
        {loading ? <ActivityIndicator color="#9CCBFF" style={{ minHeight: 170 }} /> : loadError ? <View><Text accessibilityRole="alert" style={s.error}>{loadError}</Text><Pressable accessibilityRole="button" onPress={() => setRetry(old => old + 1)}><Text style={s.notice}>Try again</Text></Pressable></View> : <View style={s.people}>{(query ? people : people.slice(0, 8)).map(person => {
          const chosen = selected.some(item => item.id === person.id);
          return <Pressable accessibilityRole="button" accessibilityLabel={`Select ${person.username || person.displayName || person.name || 'account'}`} accessibilityState={{ selected: chosen }} key={person.id} disabled={Boolean(pending)} onPress={() => toggle(person)} style={s.person}><View style={[s.ring, chosen && s.chosen]}><Avatar user={person} size={50} /><ProfileStatusBadge person={person} size={19} />{chosen ? <View style={s.check}><Feather name="check" size={12} color="#0A0C0F" /></View> : null}</View><Text numberOfLines={1} style={s.personName}>{person.username || person.displayName || person.name || 'Account'}</Text></Pressable>;
        })}{!people.length ? <Text style={s.empty}>No people found. Try another name.</Text> : null}</View>}
      </ScrollView>
      {notice ? <Text accessibilityLiveRegion="polite" style={s.notice}>{notice}</Text> : null}
      {selected.length ? <View style={s.compose}><Text numberOfLines={1} style={s.selectedNames}>{selected.map(person => person.username ? `@${person.username}` : person.displayName || person.name).join(', ')}</Text><View style={s.messageRow}><TextInput accessibilityLabel="Message with ticket" placeholder="Add a message…" placeholderTextColor="#747B85" value={message} onChangeText={setMessage} editable={!pending} maxLength={2000} style={s.message} /><Pressable accessibilityRole="button" accessibilityLabel={`Send ticket to ${selected.length} people`} disabled={Boolean(pending)} onPress={send} style={s.send}>{pending === 'send' ? <ActivityIndicator color="#0A0C0F" /> : <Text style={s.sendText}>Send ({selected.length})</Text>}</Pressable></View></View> : <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.shortcuts} style={{ flexGrow: 0 }}>
        {shortcut('Story', 'plus-circle', () => { Keyboard.dismiss(); onStory(); })}
        {shortcut('Instagram', 'instagram', () => void run('instagram', async () => { Keyboard.dismiss(); if (await Sharing.isAvailableAsync()) await withTicketImage(ticketSvg.current, uri => Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: 'Share your ticket to Instagram' })); else await nativeShare(); }))}
        {shortcut('Copy link', 'copy', () => void run('copy', async () => { await Clipboard.setStringAsync(share.url); setNotice('Link copied'); }))}
        {shortcut('WhatsApp', 'whatsapp', () => external('whatsapp'))}{shortcut('Telegram', 'send', () => external('telegram'))}{shortcut('Messages', 'message-circle', () => external('messages'))}
        {shortcut('More', 'more-horizontal', () => void run('more', async () => { Keyboard.dismiss(); await nativeShare(); }))}
      </ScrollView>}
    </View>
  </KeyboardAvoidingView></Modal>;
}
const s = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' }, scrim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,.2)' }, sheet: { position: 'relative', zIndex: 1, backgroundColor: '#0C0F14', borderTopLeftRadius: 16, borderTopRightRadius: 16, paddingHorizontal: 20 },
  handle: { width: 32, height: 4, borderRadius: 4, backgroundColor: 'rgba(255,255,255,.28)', alignSelf: 'center', marginTop: 12, marginBottom: 20 }, title: { color: '#FFF', fontSize: 20, fontWeight: '700', letterSpacing: -.3, marginBottom: 14 }, section: { color: 'rgba(255,255,255,.4)', fontSize: 10.5, fontWeight: '700', letterSpacing: .5, marginBottom: 8 }, preview: { alignItems: 'flex-end' }, search: { minHeight: 40, paddingVertical: 10, paddingHorizontal: 15, borderWidth: 1, borderColor: 'rgba(255,255,255,.09)', borderRadius: 99, backgroundColor: '#101319', color: '#FFF', fontSize: 13 },
  people: { flexDirection: 'row', flexWrap: 'wrap', paddingTop: 13 }, person: { width: '25%', alignItems: 'center', marginBottom: 14 }, ring: { width: 58, height: 58, borderRadius: 29, borderWidth: 2, borderColor: '#9CCBFF', alignItems: 'center', justifyContent: 'center' }, chosen: { borderColor: '#6ECF97' }, check: { position: 'absolute', top: -3, right: -3, width: 19, height: 19, borderRadius: 10, backgroundColor: '#6ECF97', alignItems: 'center', justifyContent: 'center' }, personName: { color: 'rgba(255,255,255,.62)', fontSize: 10, marginTop: 6, maxWidth: '94%' }, empty: { color: '#747B85', paddingVertical: 18, fontSize: 12 },
  shortcuts: { flexDirection: 'row', gap: 8, paddingTop: 14, borderTopWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,.055)', marginTop: 2 }, shortcut: { width: 52, alignItems: 'center' }, shortcutCircle: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#171C24', borderWidth: 1, borderColor: 'rgba(255,255,255,.09)', alignItems: 'center', justifyContent: 'center' }, shortcutLabel: { color: 'rgba(255,255,255,.4)', fontSize: 9, fontWeight: '600', marginTop: 5 }, notice: { color: '#9CCBFF', fontSize: 12, lineHeight: 18, paddingVertical: 8, textAlign: 'center' }, error: { color: '#FF969D', fontSize: 13, lineHeight: 20, paddingVertical: 10 }, compose: { paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,.055)' }, selectedNames: { color: '#9CCBFF', fontSize: 10, marginBottom: 8 }, messageRow: { flexDirection: 'row', gap: 8 }, message: { flex: 1, color: '#FFF', fontSize: 13, padding: 12, borderRadius: 24, backgroundColor: '#171F2A' }, send: { backgroundColor: '#9CCBFF', borderRadius: 24, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' }, sendText: { color: '#0A0C0F', fontSize: 12, fontWeight: '700' },
});
