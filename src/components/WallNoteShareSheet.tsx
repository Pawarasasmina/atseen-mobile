import { SeenEye } from './SeenEye';
import { WallNoteStoryEditor } from './WallNoteStoryEditor';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Feather, Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Clipboard from 'expo-clipboard';
import { Avatar } from './Avatar';
import { ProfileStatusBadge } from './ProfileStatusBadge';
import { api, WEB_BASE_URL } from '../services/api';
import { hydrateProfileStatuses } from '../utils/profileStatus';
import { storyExternalLink } from '../utils/storyShare';
import { userName } from '../utils/format';
import { colors } from '../theme';
import type { Session, ShareRecipient, WallPost } from '../types';

export function WallNoteShareSheet({ visible, post, session, onClose, updatePost }: { visible: boolean; post: WallPost; session: Session; onClose: () => void; updatePost: (post: WallPost) => void }) {
  const id = post.originalPostId || post.id, author = post.author || post.creator;
  const url = `${WEB_BASE_URL}/posts/${encodeURIComponent(id)}`;
  const preview = post.text || post.media?.find(media => media.type === 'audio')?.transcript || 'Voice note';
  const [query, setQuery] = useState(''), [message, setMessage] = useState(''), [notice, setNotice] = useState(''), [loadError, setLoadError] = useState('');
  const [people, setPeople] = useState<ShareRecipient[]>([]), [selected, setSelected] = useState<ShareRecipient[]>([]);
  const [loading, setLoading] = useState(false), [pending, setPending] = useState(''), [retry, setRetry] = useState(0), [keyboard, setKeyboard] = useState(false), [story, setStory] = useState(false);
  const lock = useRef(false), input = useRef<ComponentRef<typeof TextInput>>(null), scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  let domain = 'atseen.com'; try { domain = new URL(url).host; } catch {}
  useEffect(() => { if (!visible) { setQuery(''); setMessage(''); setSelected([]); setNotice(''); setStory(false); } }, [visible]);
  useEffect(() => {
    if (!visible) return; let alive = true; setLoading(true); setLoadError('');
    const timer = setTimeout(async () => {
      try { const result = await api.listShareRecipients(query, session.accessToken); if (!alive) return; setPeople(result.people || []); const hydrated = await hydrateProfileStatuses(result.people || [], api.getPublicProfile); if (alive) setPeople(hydrated); }
      catch (reason) { if (alive) { setPeople([]); setLoadError(reason instanceof Error ? reason.message : 'Could not load recipients.'); } }
      finally { if (alive) setLoading(false); }
    }, query ? 300 : 0);
    return () => { alive = false; clearTimeout(timer); };
  }, [visible, query, retry, session.accessToken]);
  useEffect(() => { const show = Keyboard.addListener('keyboardDidShow', () => setKeyboard(true)); const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(false)); return () => { show.remove(); hide.remove(); }; }, []);
  const close = () => { if (!lock.current) { Keyboard.dismiss(); onClose(); } };
  const run = async (key: string, action: () => Promise<void>) => {
    if (lock.current) return; lock.current = true; setPending(key); setNotice('');
    try { await action(); } catch (reason) { setNotice(reason instanceof Error ? reason.message : 'Could not share this note. Please retry.'); }
    finally { lock.current = false; setPending(''); }
  };
  const nativeShare = () => Share.share(Platform.OS === 'ios' ? { title: 'Wall note', message: preview, url } : { title: 'Wall note', message: `${preview}\n${url}` });
  const external = (target: 'whatsapp' | 'telegram') => run(target, async () => { Keyboard.dismiss(); try { await Linking.openURL(storyExternalLink(target, url, preview, Platform.OS === 'ios')); } catch { await nativeShare(); } });
  const toggle = (person: ShareRecipient) => {
    if (lock.current) return;
    if (selected.length >= 10 && !selected.some(item => item.id === person.id)) { setNotice('You can send to up to 10 people at once.'); return; }
    setSelected(current => current.some(item => item.id === person.id) ? current.filter(item => item.id !== person.id) : [...current, person]);
  };
  const send = () => run('send', async () => {
    if (!selected.length) return;
    const result = await api.sendSharedWallNote(id, selected.map(person => person.id), message);
    const sent = new Set((result.sent || []).map(item => item.recipientId));
    setSelected(current => current.filter(person => !sent.has(person.id)));
    api.getFeedPost(id).then(result => updatePost(result.post)).catch(() => undefined);
    if (result.failed?.length) setNotice(`${sent.size ? `${sent.size} sent. ` : ''}${result.failed.map(item => item.message).join(' ')}`);
    else if (!sent.size) setNotice('No messages were sent. Please retry.');
    else { Keyboard.dismiss(); onClose(); }
  });
  const shortcut = (label: string, icon: keyof typeof Feather.glyphMap | 'whatsapp', action: () => void) => <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} disabled={Boolean(pending)} onPress={action} style={s.shortcut}><View style={s.shortcutCircle}>{icon === 'whatsapp' ? <Ionicons name="logo-whatsapp" size={19} color={colors.muted} /> : <Feather name={icon} size={19} color={colors.muted} />}</View><Text style={s.shortcutLabel}>{label}</Text></Pressable>;
  if (story && visible) return <Modal visible animationType="slide" onRequestClose={() => setStory(false)}><SafeAreaProvider><WallNoteStoryEditor post={post} session={session} onBack={() => setStory(false)} onDone={() => { setStory(false); setNotice('Shared to your story'); }} /></SafeAreaProvider></Modal>;
  return <Modal transparent animationType="slide" visible={visible} onRequestClose={() => story && !pending ? setStory(false) : close()}><SafeAreaProvider><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.layer}><Pressable accessibilityLabel="Close share sheet" disabled={Boolean(pending)} onPress={close} style={StyleSheet.absoluteFill} /><SafeAreaView edges={['bottom', 'left', 'right']} style={s.sheet}>
    <View style={s.handle} /><View style={s.header}><Text style={s.title}>{story ? 'Share to your story' : 'Share'}</Text><Pressable accessibilityLabel={story ? 'Back to share sheet' : 'Close share sheet'} disabled={Boolean(pending)} onPress={() => story ? setStory(false) : close()} style={s.close}><Feather name="x" size={20} color={colors.faint} /></Pressable></View>
    <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false} contentContainerStyle={s.content}>
      {!keyboard ? <><Text style={s.section}>HOW IT LOOKS IN A CHAT</Text><View style={s.preview}><LinearGradient colors={['#213149', '#101722']} style={s.previewMedia}><View style={s.previewRing}><Avatar size={68} user={author} /></View></LinearGradient><View style={s.previewCopy}><Text numberOfLines={2} style={s.previewTitle}>“{preview}”</Text><Text style={s.previewSubtitle}>Note</Text><View style={s.domainLine}><SeenEye color={colors.faint} size={11} /><Text style={s.domain}>{domain}</Text></View></View></View></> : null}
      <Text style={s.section}>SEND IN @SEEN</Text><TextInput ref={input} accessibilityLabel="Search recipients" placeholder="Search" placeholderTextColor={colors.faint} value={query} onChangeText={setQuery} editable={!pending} maxLength={80} autoCapitalize="none" autoCorrect={false} style={s.search} />
      {loading ? <ActivityIndicator color={colors.blue} style={s.loading} /> : loadError ? <View><Text style={s.notice}>{loadError}</Text><Pressable onPress={() => setRetry(value => value + 1)}><Text style={s.notice}>Try again</Text></Pressable></View> : <View style={s.people}>{people.map(person => { const chosen = selected.some(item => item.id === person.id); return <Pressable accessibilityRole="button" accessibilityLabel={userName(person)} accessibilityState={{ selected: chosen }} disabled={Boolean(pending)} key={person.id} onPress={() => toggle(person)} style={s.person}><View style={[s.personRing, chosen && s.personSelected]}><Avatar size={50} user={person} /><ProfileStatusBadge person={person} size={20} />{chosen ? <View style={s.check}><Feather name="check" color="#07101A" size={13} /></View> : null}</View><Text numberOfLines={1} style={s.personName}>{person.username || userName(person)}</Text></Pressable>; })}</View>}
      {!loading && !loadError && !people.length ? <Text style={s.notice}>No people found.</Text> : null}
      {notice ? <Text accessibilityLiveRegion="polite" style={s.notice}>{notice}</Text> : null}
    </ScrollView>
    {selected.length ? <View style={s.messageSection}><Text numberOfLines={1} style={s.selectedNames}>{selected.map(person => person.username || userName(person)).join(', ')}</Text><View style={s.emojiRow}>{['❤️', '😂', '🔥', '🙌', '👀', '✨'].map(emoji => <Pressable disabled={Boolean(pending)} key={emoji} accessibilityLabel={`Add ${emoji}`} onPress={() => setMessage(current => (current + emoji).slice(0, 500))}><Text style={s.emoji}>{emoji}</Text></Pressable>)}</View><View style={s.messageRow}><TextInput accessibilityLabel="Message with note" placeholder="Add a message…" placeholderTextColor={colors.faint} editable={!pending} value={message} onChangeText={setMessage} maxLength={500} style={s.message} /><Pressable accessibilityLabel={`Send note to ${selected.length} people`} disabled={Boolean(pending)} onPress={send} style={s.send}>{pending === 'send' ? <ActivityIndicator color="#000" /> : <Text style={s.sendText}>Send ({selected.length})</Text>}</Pressable></View></View> : <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.shortcuts}>
      {shortcut('Story', 'plus-circle', () => { Keyboard.dismiss(); setNotice(''); setStory(true); })}
      {shortcut('Copy link', 'copy', () => void run('copy', async () => { await Clipboard.setStringAsync(url); setNotice('Link copied'); }))}
      {shortcut('WhatsApp', 'whatsapp', () => void external('whatsapp'))}
      {shortcut('Telegram', 'send', () => void external('telegram'))}
      {shortcut('Messages', 'message-circle', () => { input.current?.focus(); scroll.current?.scrollToEnd({ animated: true }); setNotice('Choose people above to send this note in @seen.'); })}
      {shortcut('More', 'more-horizontal', () => void run('more', async () => { Keyboard.dismiss(); await nativeShare(); }))}
    </ScrollView>}
  </SafeAreaView></KeyboardAvoidingView></SafeAreaProvider></Modal>;
}
const s = StyleSheet.create({
  layer: { flex: 1, justifyContent: 'flex-end', paddingTop: 60, backgroundColor: 'rgba(0,0,0,.6)' }, sheet: { maxHeight: '92%', backgroundColor: '#0D1014', borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingBottom: 12 }, handle: { width: 32, height: 4, borderRadius: 2, backgroundColor: '#ffffff33', alignSelf: 'center', marginTop: 10 }, header: { paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, title: { color: colors.text, fontSize: 20, fontWeight: '800' }, close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }, content: { paddingHorizontal: 20, paddingBottom: 12 }, section: { color: colors.faint, fontWeight: '700', fontSize: 10.5, letterSpacing: 1, marginTop: 8, marginBottom: 10 }, preview: { width: '84%', maxWidth: 300, alignSelf: 'flex-end', borderRadius: 20, borderBottomRightRadius: 6, overflow: 'hidden', marginBottom: 18 }, previewMedia: { height: 132, alignItems: 'center', justifyContent: 'center' }, previewRing: { padding: 3, borderRadius: 40, borderWidth: 2, borderColor: '#9CCBFF77' }, previewCopy: { padding: 13, backgroundColor: '#1C2433' }, previewTitle: { color: colors.text, fontWeight: '700', fontSize: 13, lineHeight: 18 }, previewSubtitle: { color: colors.blue, fontSize: 11, marginTop: 6 }, domainLine: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 9 }, domain: { color: colors.faint, fontSize: 10 }, search: { minHeight: 40, borderRadius: 24, borderWidth: 1, borderColor: colors.line, backgroundColor: '#11151B', color: colors.text, paddingHorizontal: 15, paddingVertical: 10, fontSize: 13, marginBottom: 12, width: '100%' }, people: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 }, person: { width: '25%', alignItems: 'center' }, personRing: { overflow: 'visible', padding: 3, borderRadius: 34, borderWidth: 2, borderColor: colors.blue }, personSelected: { backgroundColor: '#9CCBFF33' }, check: { position: 'absolute', right: -3, top: -3, zIndex: 4, backgroundColor: colors.blue, borderWidth: 2, borderColor: '#0D1014', borderRadius: 12, width: 20, height: 20, alignItems: 'center', justifyContent: 'center' }, personName: { fontSize: 9, color: colors.blue, maxWidth: '95%', marginTop: 7 }, loading: { padding: 30 }, notice: { color: colors.blue, fontSize: 12, lineHeight: 19, textAlign: 'center', padding: 14 }, shortcuts: { paddingHorizontal: 6, paddingTop: 14, paddingBottom: 12, gap: 4 }, shortcut: { width: 56, alignItems: 'center', gap: 7 }, shortcutCircle: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#191E26', borderWidth: 1, borderColor: colors.line, justifyContent: 'center', alignItems: 'center' }, shortcutLabel: { color: colors.faint, fontSize: 9 }, messageSection: { padding: 16, borderTopWidth: 1, borderTopColor: colors.line }, selectedNames: { color: colors.muted, fontSize: 11 }, emojiRow: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 12 }, emoji: { fontSize: 24 }, messageRow: { flexDirection: 'row', gap: 10 }, message: { flex: 1, backgroundColor: '#191E26', color: colors.text, borderRadius: 24, paddingHorizontal: 14, minHeight: 44, fontSize: 13 }, send: { minHeight: 44, paddingHorizontal: 14, borderRadius: 24, backgroundColor: colors.blue, alignItems: 'center', justifyContent: 'center' }, sendText: { color: '#07101A', fontWeight: '700', fontSize: 13 }, storyBody: { paddingHorizontal: 20, paddingBottom: 24, alignItems: 'center' },
});
