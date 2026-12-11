import { SeenEye } from './SeenEye';
import { hydrateProfileStatuses } from '../utils/profileStatus';
import { useEffect, useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import { ActivityIndicator, AppState, Keyboard, Linking, Platform, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { Feather, Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Clipboard from 'expo-clipboard';
import { Avatar } from './Avatar';
import { StatusEye } from './StatusEye';
import { api, WEB_BASE_URL } from '../services/api';
import { discoverName, discoverUsername } from '../utils/discoverPresentation';
import { remainingShareRecipients, toggleShareRecipient } from '../utils/seenShare';
import { storyExternalLink, storyRecipientBadge, storyShareLink } from '../utils/storyShare';
import type { DiscoverPerson, DiscoverStory, ShareRecipient } from '../types';
import { colors } from '../theme';

const emojis = ['❤️', '😂', '🔥', '😍', '👏', '😮', '🙏', '🤝'];
export function StoryShareSheet({ person, story, bottomInset, onClose, onBusyChange }: { person: DiscoverPerson; story: DiscoverStory; bottomInset: number; onClose: () => void; onBusyChange?: (busy: boolean) => void }) {
  const [query, setQuery] = useState(''), [people, setPeople] = useState<ShareRecipient[]>([]), [selected, setSelected] = useState<ShareRecipient[]>([]);
  const [message, setMessage] = useState(''), [loading, setLoading] = useState(true), [error, setError] = useState(''), [notice, setNotice] = useState(''), [pending, setPending] = useState(''), [retry, setRetry] = useState(0);
  const [keyboard, setKeyboard] = useState(false);
  const lock = useRef(false), alive = useRef(true), scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => { const listener = AppState.addEventListener('change', state => { if (state === 'active') setRetry(value => value + 1); }); return () => listener.remove(); }, []);
  const name = discoverName(person).split(' ')[0], username = discoverUsername(person), title = `${name}’s story`;
  const url = storyShareLink(WEB_BASE_URL, story.id), allowed = story.allowSharing !== false;
  let domain = 'atseen.com'; try { domain = new URL(url).host; } catch {}
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    if (!allowed) { setLoading(false); return; }
    let cancelled = false; setLoading(true); setError('');
    const timer = setTimeout(async () => {
      try { const result = await api.listShareRecipients(query.trim()); const recipients = (result.people || []).slice(0, 8); if (!cancelled) setPeople(recipients); const hydrated = await hydrateProfileStatuses(recipients, api.getPublicProfile); if (!cancelled) setPeople(hydrated); }
      catch (cause) { if (!cancelled) { setPeople([]); setError(cause instanceof Error ? cause.message : 'Could not load recipients.'); } }
      finally { if (!cancelled) setLoading(false); }
    }, query.trim() ? 300 : 0);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [allowed, query, retry]);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboard(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboard(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  const close = () => { if (!lock.current) { Keyboard.dismiss(); onClose(); } };
  const run = async (key: string, action: () => Promise<void>) => {
    if (!allowed || lock.current) return;
    lock.current = true; setPending(key); setNotice(''); onBusyChange?.(true);
    try { await action(); } catch (cause) { if (alive.current) setNotice(cause instanceof Error ? cause.message : 'Could not share this story. Please try again.'); }
    finally { lock.current = false; onBusyChange?.(false); if (alive.current) setPending(''); }
  };
  const send = () => run('send', async () => {
    if (!selected.length) return;
    const result = await api.sendSharedStory(story.id, selected.map(recipient => recipient.id), message);
    if (result.failed?.length) {
      setSelected(old => remainingShareRecipients(old, result.sent || []));
      setNotice(result.sent?.length ? 'Sent to some people. Only failed recipients remain selected for retry.' : result.failed[0].message);
    } else { Keyboard.dismiss(); onClose(); }
  });
  const nativeShare = () => Share.share(Platform.OS === 'ios' ? { title, message: title, url } : { title, message: `${title}\n${url}` });
  const external = (target: 'whatsapp' | 'telegram' | 'messages') => run(target, async () => { Keyboard.dismiss(); try { await Linking.openURL(storyExternalLink(target, url, title, Platform.OS === 'ios')); } catch { await nativeShare(); } });
  const toggle = (recipient: ShareRecipient) => {
    if (lock.current || !allowed) return;
    if (selected.length >= 10 && !selected.some(person => person.id === recipient.id)) setNotice('You can send to up to 10 people at once.');
    setSelected(old => toggleShareRecipient(old, recipient));
  };
  const shortcut = (label: string, icon: keyof typeof Feather.glyphMap | 'whatsapp', action: () => void) => <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} disabled={Boolean(pending) || !allowed} onPress={action} style={[s.shortcut, !allowed && s.disabled]}><View style={s.shortcutCircle}>{icon === 'whatsapp' ? <Ionicons name="logo-whatsapp" color={colors.muted} size={20} /> : <Feather name={icon} color={colors.muted} size={19} />}</View><Text numberOfLines={1} style={s.shortcutLabel}>{label}</Text></Pressable>;
  return <View style={[s.layer, { bottom: keyboard ? 0 : -bottomInset }]} accessibilityViewIsModal><Pressable accessibilityLabel="Close share sheet" onPress={close} style={s.scrim} /><View style={[s.sheet, { paddingBottom: keyboard ? 12 : Math.max(bottomInset, 18) }]}><View style={s.handle} />
    <ScrollView ref={scroll} stickyHeaderIndices={[1]} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false} contentContainerStyle={s.content}>
      <View><View style={s.headingRow}><Text style={s.heading}>Share</Text><Pressable accessibilityLabel="Close share sheet" disabled={Boolean(pending)} onPress={close} hitSlop={10}><Feather name="x" color={colors.faint} size={19} /></Pressable></View>
      {!keyboard ? <><Text style={s.section}>HOW IT LOOKS IN A CHAT</Text><View style={s.preview} accessibilityLabel="Story preview in a chat"><LinearGradient colors={['#213149', '#101722']} style={s.previewMedia}><View style={s.previewRing}><Avatar size={66} user={{ ...person, avatar: person.avatar || person.creator?.avatar }} /></View></LinearGradient><View style={s.previewCopy}><Text style={s.previewTitle}>{title}</Text><Text style={s.previewSubtitle}>{username ? `@${username}` : discoverName(person)}</Text><View style={s.domainLine}><SeenEye color={colors.faint} size={11} /><Text style={s.domain}>{domain}</Text></View></View></View></> : null}
      </View><View style={s.searchHeader}><Text style={[s.section, s.sendHeading]}>SEND IN @SEEN</Text><TextInput accessibilityLabel="Search recipients" onFocus={() => { setKeyboard(true); scroll.current?.scrollTo({ y: 0, animated: false }); }} placeholder="Search" placeholderTextColor={colors.faint} autoCapitalize="none" autoCorrect={false} value={query} onChangeText={setQuery} maxLength={80} style={s.search} editable={!pending && allowed} /></View>
      {!allowed ? <Text style={s.empty}>Sharing is disabled for this story.</Text> : loading ? <ActivityIndicator color={colors.blue} style={s.loader} /> : error ? <View><Text style={s.empty}>{error}</Text><Pressable onPress={() => setRetry(value => value + 1)}><Text style={s.retry}>Try again</Text></Pressable></View> : <View style={s.people}>{people.map(recipient => {
        const chosen = selected.some(person => person.id === recipient.id);
        const badge = storyRecipientBadge(recipient, false);
        return <Pressable accessibilityRole="button" accessibilityLabel={`${chosen ? 'Remove' : 'Select'} ${recipient.displayName || recipient.name || recipient.username}`} accessibilityState={{ selected: chosen }} disabled={Boolean(pending)} key={recipient.id} onPress={() => toggle(recipient)} style={s.person}><View style={[s.ring, chosen && s.chosen]}><Avatar size={50} user={recipient} />{badge ? <View accessibilityLabel={badge.label} style={[s.badge, badge.kind === 'eye' && { borderColor: '#6ECF97' }]}>{badge.kind === 'selected' ? <Feather name="check" color="#07101A" size={12} /> : badge.kind === 'eye' ? <StatusEye color="#fff" size={11} /> : <Text style={s.status}>{badge.emoji}</Text>}</View> : null}{chosen ? <View style={[s.badge, s.chosenBadge, { top: -3, bottom: undefined }]}><Feather name="check" size={12} color="#07101A" /></View> : null}</View><Text numberOfLines={1} style={s.personName}>{recipient.username || (recipient.displayName || recipient.name || 'Account').split(' ')[0]}</Text></Pressable>;
      })}{!people.length ? <Text style={s.empty}>No people found. Try another name.</Text> : null}</View>}
    </ScrollView>
    {notice ? <Text accessibilityLiveRegion="polite" style={s.notice}>{notice}</Text> : null}
    {selected.length ? <View style={s.compose}><Text numberOfLines={1} style={s.selectedLabel}>{selected.map(person => person.username ? `@${person.username}` : person.displayName || person.name).join(', ')}</Text><View style={s.emojis}>{emojis.map(emoji => <Pressable disabled={Boolean(pending)} accessibilityLabel={`Add ${emoji} to message`} key={emoji} onPress={() => setMessage(old => `${old}${emoji}`.slice(0, 1000))}><Text style={s.emoji}>{emoji}</Text></Pressable>)}</View><View style={s.messageRow}><TextInput accessibilityLabel="Message with story" placeholder="Add a message…" placeholderTextColor={colors.faint} editable={!pending} maxLength={1000} value={message} onChangeText={setMessage} style={s.message} /><Pressable accessibilityLabel={`Send story to ${selected.length} recipients`} disabled={Boolean(pending)} onPress={send} style={s.send}>{pending === 'send' ? <ActivityIndicator size="small" color="#07101A" /> : <Text style={s.sendText}>Send ({selected.length})</Text>}</Pressable></View></View> : <View style={s.shortcuts}>
      {shortcut('Copy link', 'copy', () => void run('copy', async () => { await Clipboard.setStringAsync(url); setNotice('Link copied'); }))}
      {shortcut('WhatsApp', 'whatsapp', () => void external('whatsapp'))}
      {shortcut('Telegram', 'send', () => void external('telegram'))}
      {shortcut('Messages', 'message-circle', () => void external('messages'))}
      {shortcut('More', 'more-horizontal', () => void run('more', async () => { Keyboard.dismiss(); await nativeShare(); }))}
    </View>}
  </View></View>;
}
const s = StyleSheet.create({
  searchHeader: { backgroundColor: '#0B0F14', paddingBottom: 4 }, layer: { ...StyleSheet.absoluteFill, zIndex: 30, justifyContent: 'flex-end' }, scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,.65)' }, sheet: { maxHeight: '94%', backgroundColor: '#0B0F14', borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 20 }, handle: { width: 32, height: 4, borderRadius: 3, alignSelf: 'center', backgroundColor: '#62666B', marginTop: 13, marginBottom: 20 }, content: { paddingBottom: 4 }, headingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }, heading: { color: '#fff', fontSize: 21, fontWeight: '800', letterSpacing: -.5 }, section: { color: colors.faint, fontSize: 10.5, fontWeight: '700', letterSpacing: 1, marginBottom: 8 }, preview: { width: '84%', alignSelf: 'flex-end', borderRadius: 20, borderBottomRightRadius: 7, overflow: 'hidden', backgroundColor: '#1B2331' }, previewMedia: { height: 140, alignItems: 'center', justifyContent: 'center' }, previewRing: { padding: 3, borderRadius: 40, borderWidth: 2, borderColor: '#7799BC' }, previewCopy: { paddingHorizontal: 13, paddingVertical: 12 }, previewTitle: { color: '#fff', fontSize: 13, fontWeight: '800' }, previewSubtitle: { color: colors.muted, fontSize: 11, marginTop: 6 }, domainLine: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 9 }, domain: { color: colors.faint, fontSize: 10 }, sendHeading: { marginTop: 18 }, search: { minHeight: 40, paddingHorizontal: 15, paddingVertical: 10, borderRadius: 99, color: '#fff', fontSize: 12.5, borderWidth: 1, borderColor: '#252A32', backgroundColor: '#10151B' }, people: { flexDirection: 'row', flexWrap: 'wrap', paddingTop: 13 }, person: { width: '25%', alignItems: 'center', marginBottom: 14 }, ring: { width: 58, height: 58, borderRadius: 30, borderWidth: 2, borderColor: '#7398BF', alignItems: 'center', justifyContent: 'center' }, chosen: { borderColor: '#fff', backgroundColor: '#21384F' }, badge: { position: 'absolute', right: -3, bottom: -3, width: 19, height: 19, borderRadius: 10, borderWidth: 1, borderColor: '#47647E', backgroundColor: '#0C1014', alignItems: 'center', justifyContent: 'center' }, chosenBadge: { backgroundColor: colors.blue }, status: { fontSize: 9 }, personName: { maxWidth: '94%', color: colors.muted, fontSize: 9, marginTop: 7 }, loader: { minHeight: 170 }, empty: { color: colors.faint, textAlign: 'center', fontSize: 12, lineHeight: 18, paddingVertical: 18, flexGrow: 1 }, retry: { color: colors.blue, padding: 10, textAlign: 'center' }, notice: { color: colors.blue, fontSize: 12, lineHeight: 17, textAlign: 'center', paddingVertical: 9 }, shortcuts: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 14, marginTop: 2 }, shortcut: { width: '20%', alignItems: 'center' }, shortcutCircle: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#171D25', borderWidth: 1, borderColor: '#29303A', alignItems: 'center', justifyContent: 'center' }, shortcutLabel: { color: colors.faint, fontSize: 8.5, fontWeight: '600', marginTop: 6 }, compose: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 10 }, selectedLabel: { color: colors.blue, fontSize: 10, marginBottom: 8 }, emojis: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 }, emoji: { fontSize: 20 }, messageRow: { flexDirection: 'row', gap: 8 }, message: { flex: 1, borderRadius: 24, paddingHorizontal: 14, paddingVertical: 11, fontSize: 12, backgroundColor: '#18202A', color: '#fff' }, send: { minWidth: 80, borderRadius: 24, backgroundColor: colors.blue, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 }, sendText: { color: '#07101A', fontWeight: '800', fontSize: 12 }, disabled: { opacity: .4 },
});
