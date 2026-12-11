import { SeenEye } from '../SeenEye';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, DeviceEventEmitter, Keyboard, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather, Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Clipboard from 'expo-clipboard';
import { captureRef, releaseCapture } from 'react-native-view-shot';
import { api } from '../../services/api';
import type { ShareRecipient, UnifiedProfile } from '../../types';
import { growShareMessage, growSharePreview } from '../../utils/growShare';
import { remainingShareRecipients, toggleShareRecipient } from '../../utils/seenShare';
import { hydrateProfileStatuses } from '../../utils/profileStatus';
import { storyExternalLink } from '../../utils/storyShare';
import { Avatar } from '../Avatar';
import { ProfileStatusBadge } from '../ProfileStatusBadge';

export function GrowShareSheet({ profile, url, gift, onClose }: { profile: UnifiedProfile['profile']; url: string; gift: boolean; onClose: () => void }) {
  const { height } = useWindowDimensions(), insets = useSafeAreaInsets();
  const [query, setQuery] = useState(''), [people, setPeople] = useState<ShareRecipient[]>([]), [selected, setSelected] = useState<ShareRecipient[]>([]);
  const [message, setMessage] = useState(''), [notice, setNotice] = useState(''), [pending, setPending] = useState('');
  const [loading, setLoading] = useState(true), [loadError, setLoadError] = useState(''), [retry, setRetry] = useState(0), [keyboard, setKeyboard] = useState(false), [story, setStory] = useState(false);
  const [caption, setCaption] = useState(''), [audience, setAudience] = useState<'everyone' | 'followers' | 'close_circle' | 'only_me'>('everyone');
  const lock = useRef(false), alive = useRef(true), stage = useRef<ComponentRef<typeof View>>(null), scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const preview = growSharePreview(profile.displayName || profile.name || profile.username || '', gift);
  const ownerId = String(profile.ownerUserId || profile.id || profile._id || '');
  let domain = ''; try { domain = new URL(url).host; } catch {}
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    let active = true; setLoading(true); setLoadError('');
    const timer = setTimeout(async () => {
      try { const result = await api.listShareRecipients(query); if (!active) return; setPeople(result.people || []); const hydrated = await hydrateProfileStatuses(result.people || [], api.getPublicProfile); if (active) setPeople(hydrated); }
      catch (failure) { if (active) { setPeople([]); setLoadError(failure instanceof Error ? failure.message : 'Could not load recipients.'); } }
      finally { if (active) setLoading(false); }
    }, query ? 250 : 0);
    return () => { active = false; clearTimeout(timer); };
  }, [query, retry]);
  useEffect(() => { const show = Keyboard.addListener('keyboardDidShow', () => setKeyboard(true)); const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(false)); return () => { show.remove(); hide.remove(); }; }, []);
  const close = () => { if (!lock.current) { Keyboard.dismiss(); if (story) setStory(false); else onClose(); } };
  const run = async (key: string, action: () => Promise<void>) => {
    if (lock.current) return; lock.current = true; setPending(key); setNotice('');
    try { await action(); } catch (failure) { if (alive.current) setNotice(failure instanceof Error ? failure.message : 'Could not share this link. Please try again.'); }
    finally { lock.current = false; if (alive.current) setPending(''); }
  };
  const nativeShare = () => Share.share(Platform.OS === 'ios' ? { title: preview.title, message: preview.description, url } : { title: preview.title, message: `${preview.title}\n${preview.description}\n${url}` });
  const external = (target: 'whatsapp' | 'telegram' | 'messages') => void run(target, async () => { Keyboard.dismiss(); try { await Linking.openURL(storyExternalLink(target, url, `${preview.title}. ${preview.description}`, Platform.OS === 'ios')); } catch { await nativeShare(); } });
  const send = () => void run('send', async () => {
    if (!selected.length || !ownerId) return;
    // The server owns profile card snapshots. Include the canonical Grow link in
    // the message so creator attribution and the gift action are preserved.
    const result = await api.sendSharedProfile(ownerId, selected.map(person => person.id), growShareMessage(message, url));
    const remaining = remainingShareRecipients(selected, result.sent || []);
    if (!remaining.length) { Keyboard.dismiss(); onClose(); }
    else { setSelected(remaining); setNotice(result.sent?.length ? 'Sent to some people. Only remaining recipients are selected for retry.' : result.failed?.[0]?.message || 'Delivery could not be confirmed. Please try again.'); }
  });
  const postStory = () => void run('story', async () => {
    Keyboard.dismiss();
    let uri = '';
    try {
      uri = await captureRef(stage, { format: 'png', quality: 1, result: 'tmpfile', width: 1080, height: 1920 });
      const destination = new URL(url); const route = `${destination.pathname}${destination.search}`;
      await api.createStory({ uri, name: 'grow-story.png', type: 'image/png' }, caption.trim(), { flattened: true, sharedCard: { kind: 'profile', destinationRoute: route, title: preview.title, subtitle: preview.description, authorName: profile.displayName || profile.name || profile.username, authorAvatar: profile.avatar || '', x: 50, y: 50, scale: 1 } }, undefined, { audience, nativeFileUpload: true });
      DeviceEventEmitter.emit('stories:changed'); setStory(false); setNotice('Shared to your story');
    } finally { if (uri) releaseCapture(uri); }
  });
  const chatCard = () => <View style={s.preview}><LinearGradient colors={['#213149', '#101722']} style={s.previewMedia}><View style={s.previewRing}><Avatar size={68} user={profile} /></View></LinearGradient><View style={s.previewCopy}><Text style={s.previewTitle}>{preview.title}</Text><Text style={s.previewSubtitle}>{preview.description}</Text><View style={s.domainLine}><SeenEye size={11} color="#7D8490" /><Text style={s.domain}>{domain}</Text></View></View></View>;
  const shortcut = (label: string, icon: keyof typeof Feather.glyphMap | 'whatsapp', action: () => void) => <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} disabled={Boolean(pending)} onPress={action} style={s.shortcut}><View style={s.shortcutCircle}>{icon === 'whatsapp' ? <Ionicons name="logo-whatsapp" size={20} color="#A8AEB7" /> : <Feather name={icon} size={19} color="#A8AEB7" />}</View><Text style={s.shortcutLabel}>{label}</Text></Pressable>;
  return <Modal transparent animationType="slide" presentationStyle="overFullScreen" onRequestClose={close}><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.layer}>
    <Pressable accessibilityRole="button" accessibilityLabel="Close share sheet" disabled={Boolean(pending)} onPress={close} style={s.scrim} />
    <View accessibilityViewIsModal style={[s.sheet, { maxHeight: height - Math.max(insets.top, 20) - 12, paddingBottom: keyboard ? 12 : Math.max(20, insets.bottom) }]}>
      <View style={s.handle} /><View style={s.heading}><Text accessibilityRole="header" style={s.title}>{story ? 'Share to your story' : 'Share'}</Text><Pressable accessibilityRole="button" accessibilityLabel={story ? 'Back to share options' : 'Close share options'} disabled={Boolean(pending)} onPress={close} style={s.close}><Feather name={story ? 'chevron-left' : 'x'} size={20} color="#7D8490" /></Pressable></View>
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false} style={{ flexGrow: 0 }}>
        {story ? <>
          <View ref={stage} collapsable={false} style={s.storyStage}><LinearGradient colors={['#253951', '#0A101A']} style={StyleSheet.absoluteFill} />{chatCard()}</View>
          <TextInput accessibilityLabel="Story caption" value={caption} onChangeText={setCaption} editable={!pending} multiline maxLength={2000} placeholder="Add a caption…" placeholderTextColor="#747B85" style={[s.message, { marginTop: 15 }]} />
          <Text style={[s.section, { marginTop: 18 }]}>AUDIENCE</Text><View style={s.audiences}>{Object.entries({ everyone: 'Everyone', followers: 'Followers', close_circle: 'Close circle', only_me: 'Only me' }).map(([key, label]) => <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: audience === key }} disabled={Boolean(pending)} onPress={() => setAudience(key as typeof audience)} style={[s.chip, audience === key && { borderColor: '#9CCBFF' }]}><Text style={s.chipText}>{label}</Text></Pressable>)}</View>
          <Text style={s.notice}>Your story is published when you tap Post story.</Text>
        </> : <>
          {!keyboard ? <><Text style={s.section}>HOW IT LOOKS IN A CHAT</Text>{chatCard()}</> : null}
          <Text style={[s.section, { marginTop: 18 }]}>SEND IN @SEEN</Text><TextInput accessibilityLabel="Search share recipients" autoCapitalize="none" autoCorrect={false} placeholder="Search" placeholderTextColor="#747B85" style={s.search} value={query} onChangeText={setQuery} editable={!pending} maxLength={80} />
          {loading ? <ActivityIndicator color="#9CCBFF" style={{ minHeight: 160 }} /> : loadError ? <View><Text accessibilityRole="alert" style={s.notice}>{loadError}</Text><Pressable accessibilityRole="button" onPress={() => setRetry(value => value + 1)}><Text style={s.notice}>Try again</Text></Pressable></View> : <View style={s.people}>{(query ? people : people.slice(0, 8)).map(person => { const chosen = selected.some(row => row.id === person.id); return <Pressable key={person.id} accessibilityRole="button" accessibilityLabel={`Select ${person.username || person.displayName || person.name || 'account'}`} accessibilityState={{ selected: chosen }} disabled={Boolean(pending)} onPress={() => { if (selected.length >= 10 && !chosen) setNotice('You can send to up to 10 people at once.'); setSelected(old => toggleShareRecipient(old, person)); }} style={s.person}><View style={[s.ring, chosen && { borderColor: '#6ECF97' }]}><Avatar user={person} size={50} /><ProfileStatusBadge person={person} size={19} />{chosen ? <View style={s.check}><Feather name="check" size={12} color="#0A0C0F" /></View> : null}</View><Text numberOfLines={1} style={s.personName}>{person.username || person.displayName || person.name || 'Account'}</Text></Pressable>; })}{!people.length ? <Text style={s.notice}>No people found. Try another name.</Text> : null}</View>}
        </>}
      </ScrollView>
      {notice ? <Text accessibilityLiveRegion="polite" style={s.notice}>{notice}</Text> : null}
      {story ? <Pressable accessibilityRole="button" disabled={Boolean(pending)} onPress={postStory} style={s.post}>{pending ? <ActivityIndicator color="#0A0C0F" /> : <Text style={s.sendText}>Post story</Text>}</Pressable> : selected.length ? <View style={s.compose}><Text numberOfLines={1} style={s.names}>{selected.map(person => person.username || person.displayName || person.name).join(', ')}</Text><View style={s.emojis}>{['❤️', '😂', '🔥', '😍', '👏', '🙏'].map(emoji => <Pressable key={emoji} accessibilityRole="button" accessibilityLabel={`Add ${emoji} to message`} disabled={Boolean(pending)} onPress={() => setMessage(old => (old + emoji).slice(0, 1700))}><Text style={{ fontSize: 23 }}>{emoji}</Text></Pressable>)}</View><View style={s.messageRow}><TextInput accessibilityLabel="Message with link" value={message} onChangeText={setMessage} editable={!pending} maxLength={1700} placeholder="Add a message…" placeholderTextColor="#747B85" style={s.message} /><Pressable accessibilityRole="button" accessibilityLabel={`Send to ${selected.length} people`} disabled={Boolean(pending) || !ownerId} onPress={send} style={s.send}>{pending === 'send' ? <ActivityIndicator color="#0A0C0F" /> : <Text style={s.sendText}>Send ({selected.length})</Text>}</Pressable></View></View> : <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={s.shortcuts}>
        {shortcut('Story', 'plus-circle', () => { Keyboard.dismiss(); setNotice(''); setStory(true); })}
        {shortcut('Copy link', 'copy', () => void run('copy', async () => { const copied = await Clipboard.setStringAsync(url); if (!copied) throw new Error('Could not copy the link.'); setNotice('Link copied'); }))}
        {shortcut('WhatsApp', 'whatsapp', () => external('whatsapp'))}{shortcut('Telegram', 'send', () => external('telegram'))}{shortcut('Messages', 'message-circle', () => external('messages'))}
        {shortcut('More', 'more-horizontal', () => void run('more', async () => { Keyboard.dismiss(); await nativeShare(); }))}
      </ScrollView>}
    </View>
  </KeyboardAvoidingView></Modal>;
}
const s = StyleSheet.create({
  layer: { flex: 1, justifyContent: 'flex-end' }, scrim: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(0,0,0,.6)' }, sheet: { backgroundColor: '#0C1014', borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 20, maxWidth: 490, width: '100%', alignSelf: 'center' }, handle: { width: 32, height: 4, borderRadius: 3, backgroundColor: '#ffffff44', alignSelf: 'center', marginTop: 12, marginBottom: 14 }, heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }, title: { color: '#FFF', fontSize: 20, fontWeight: '700' }, close: { height: 32, width: 36, alignItems: 'center', justifyContent: 'center' }, section: { color: '#747B85', fontSize: 10.5, letterSpacing: .7, fontWeight: '700', marginBottom: 9 },
  preview: { width: '84%', alignSelf: 'flex-end', borderRadius: 20, borderBottomRightRadius: 6, overflow: 'hidden', backgroundColor: '#1C2433' }, previewMedia: { height: 140, justifyContent: 'center', alignItems: 'center' }, previewRing: { padding: 2, borderWidth: 3, borderColor: '#9CCBFF77', borderRadius: 42 }, previewCopy: { padding: 13 }, previewTitle: { color: '#FFF', fontSize: 13, fontWeight: '700' }, previewSubtitle: { color: '#ADB6C7', fontSize: 11.5, lineHeight: 17, marginTop: 5 }, domainLine: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 8 }, domain: { color: '#7D8490', fontSize: 10 },
  search: { minHeight: 40, paddingHorizontal: 15, paddingVertical: 10, borderRadius: 24, borderWidth: 1, borderColor: '#272C33', backgroundColor: '#101319', color: '#FFF', fontSize: 13 }, people: { flexDirection: 'row', flexWrap: 'wrap', paddingTop: 14 }, person: { width: '25%', alignItems: 'center', marginBottom: 15 }, ring: { width: 58, height: 58, borderRadius: 30, borderWidth: 2, borderColor: '#9CCBFF', alignItems: 'center', justifyContent: 'center' }, check: { position: 'absolute', top: -3, right: -3, width: 19, height: 19, borderRadius: 10, backgroundColor: '#6ECF97', alignItems: 'center', justifyContent: 'center' }, personName: { color: '#AABFD7', fontSize: 9, marginTop: 7, maxWidth: '95%' }, notice: { color: '#9CCBFF', fontSize: 12, lineHeight: 18, paddingVertical: 10, textAlign: 'center' },
  shortcuts: { gap: 8, borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#ffffff12', paddingTop: 14, paddingBottom: 6 }, shortcut: { width: 52, alignItems: 'center' }, shortcutCircle: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#191E26', borderWidth: 1, borderColor: '#2B3038', justifyContent: 'center', alignItems: 'center' }, shortcutLabel: { color: '#747B85', fontSize: 9, marginTop: 6 }, compose: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#ffffff12', paddingTop: 12 }, names: { color: '#9CCBFF', fontSize: 10 }, emojis: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 12 }, messageRow: { flexDirection: 'row', gap: 8 }, message: { flex: 1, color: '#FFF', fontSize: 13, backgroundColor: '#171F2A', padding: 12, borderRadius: 20, minHeight: 44 }, send: { backgroundColor: '#9CCBFF', paddingHorizontal: 15, borderRadius: 24, justifyContent: 'center' }, sendText: { color: '#0A0C0F', fontSize: 12, fontWeight: '700' }, storyStage: { width: 270, height: 480, alignSelf: 'center', justifyContent: 'center', paddingHorizontal: 18 }, audiences: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, chip: { borderRadius: 20, padding: 9, borderWidth: 1, borderColor: '#343A45' }, chipText: { color: '#FFF', fontSize: 12 }, post: { marginTop: 12, backgroundColor: '#9CCBFF', minHeight: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
