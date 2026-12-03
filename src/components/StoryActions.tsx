import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { StoryGiftPicker } from './StoryGiftPicker';
import { StoryShareSheet } from './StoryShareSheet';
import { api, WEB_BASE_URL } from '../services/api';
import { discoverName } from '../utils/discoverPresentation';
import { storyShareLink } from '../utils/storyShare';
import { colors } from '../theme';
import type { DiscoverPerson, DiscoverStory } from '../types';
import { UniversalReportSheet } from './UniversalReportSheet';

export function StoryActions({ person, story, initialMode = 'menu', bottomInset, onClose, onAbout, onMuted, onBusyChange }: { person: DiscoverPerson; story: DiscoverStory; initialMode?: 'menu' | 'share'; bottomInset: number; onClose: () => void; onAbout: () => void; onMuted: () => void; onBusyChange?: (busy: boolean) => void }) {
  const [mode, setMode] = useState<'menu' | 'share' | 'gift'>(initialMode), [busy, setBusy] = useState(false), [notice, setNotice] = useState('');
  const [reportOpen, setReportOpen] = useState(false);
  const locked = useRef(false);
  const name = discoverName(person).split(' ')[0], url = storyShareLink(WEB_BASE_URL, story.id), sharingAllowed = story.allowSharing !== false;
  const run = async (action: () => Promise<void>) => {
    if (locked.current) return;
    locked.current = true; setBusy(true); setNotice(''); onBusyChange?.(true);
    try { await action(); } catch (cause) { setNotice(cause instanceof Error ? cause.message : 'Could not complete the action. Please try again.'); }
    finally { locked.current = false; setBusy(false); onBusyChange?.(false); }
  };
  const row = (icon: keyof typeof Feather.glyphMap, label: string, action: () => void, danger = false, disabled = false) => <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={busy || disabled} onPress={action} style={[s.row, disabled && s.disabled]}><Feather name={icon} size={20} color={danger ? '#FF4B61' : '#D0D4DC'} /><Text style={[s.label, danger && s.danger]}>{label}</Text></Pressable>;
  if (mode === 'gift') return <StoryGiftPicker person={person} bottomInset={bottomInset} onClose={onClose} onBack={() => setMode('menu')} onBusyChange={onBusyChange} />;
  if (mode === 'share') return <StoryShareSheet person={person} story={story} bottomInset={bottomInset} onClose={onClose} onBusyChange={onBusyChange} />;
  return <View style={[s.layer, { bottom: -bottomInset }]} accessibilityViewIsModal><Pressable accessibilityLabel="Close story options" onPress={() => { if (!locked.current) onClose(); }} style={s.scrim} /><View style={[s.sheet, { paddingBottom: Math.max(20, bottomInset) }]}><View style={s.handle} />
    {row('gift', 'Send a gift', () => setMode('gift'))}
    {row('send', 'Send to…', () => setMode('share'), false, !sharingAllowed)}
    {row('link', 'Copy link', () => void run(async () => { await Clipboard.setStringAsync(url); setNotice('Link copied'); }), false, !sharingAllowed)}
    {row('user', 'About this account', onAbout)}
    {row('eye-off', `Mute ${name}’s stories`, () => void run(async () => { await api.muteDiscoverStories(story.id); onMuted(); }))}
    {row('flag', 'Report', () => setReportOpen(true), true)}
    {busy ? <ActivityIndicator style={s.loading} color={colors.blue} /> : null}{notice ? <Text accessibilityLiveRegion="polite" style={s.notice}>{notice}</Text> : null}
  </View><UniversalReportSheet visible={reportOpen} title="Report story" onClose={() => setReportOpen(false)} onSubmit={(reason) => api.reportDiscoverStory(story.id, reason)} /></View>;
}
const s = StyleSheet.create({ layer: { ...StyleSheet.absoluteFill, zIndex: 20, justifyContent: 'flex-end' }, scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,.5)' }, sheet: { backgroundColor: '#1C232D', borderTopLeftRadius: 26, borderTopRightRadius: 26, maxHeight: '85%', paddingTop: 10, paddingHorizontal: 24 }, handle: { width: 38, height: 4, borderRadius: 2, backgroundColor: '#636A73', alignSelf: 'center', marginBottom: 14 }, row: { minHeight: 49, flexDirection: 'row', alignItems: 'center', gap: 18 }, label: { color: '#fff', fontSize: 14, fontWeight: '600', flex: 1 }, danger: { color: '#FF4B61' }, disabled: { opacity: .4 }, notice: { color: colors.muted, fontSize: 12, textAlign: 'center', paddingVertical: 12, lineHeight: 18 }, loading: { marginVertical: 8 } });
