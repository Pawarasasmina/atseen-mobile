import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { api } from '../../services/api';
import { contentDiscoveryPreferences, contentPurposes, cycleContentTopic, toggleContentPurpose, toggleWatchLanguage, watchLanguages, type LocalContentPreferences } from '../../utils/contentPreferences';
import { SettingsButton, SettingsFeedback } from './SettingsPrimitives';
import { useSettingsResource } from './useSettingsResource';

export function ContentPanel({ busy, run, onSaved, accountId }: { busy: boolean; run: (action: () => Promise<void>) => Promise<void>; onSaved: () => void; accountId: string }) {
  const storageKey = `atseen_content_${Array.from(accountId).map(char => char.charCodeAt(0).toString(16)).join('')}`;
  const fetchPreferences = useCallback(async () => {
    const [data, account, stored] = await Promise.all([api.getContentSettings(), api.getAccountSettings(), SecureStore.getItemAsync(storageKey)]);
    let local: LocalContentPreferences = {};
    try { local = JSON.parse(stored || '{}') || {}; } catch { /* Use account defaults for invalid local data. */ }
    return { data, local, language: account.preferences?.preferredLanguage || 'en' };
  }, [storageKey]);
  const resource = useSettingsResource(fetchPreferences);
  const [purposes, setPurposes] = useState<string[]>([]), [languages, setLanguages] = useState<string[]>([]), [city, setCity] = useState('');
  const [topics, setTopics] = useState<Record<string, number>>({}), [message, setMessage] = useState(''), [error, setError] = useState('');
  useEffect(() => {
    if (!resource.data) return;
    const { data, local, language } = resource.data;
    setPurposes(Array.isArray(local.purposes) ? local.purposes.slice(0, 2) : ['watch']);
    setLanguages(Array.isArray(local.languages) && local.languages.length ? local.languages : [language]);
    setCity(typeof local.city === 'string' && local.city ? local.city : data.profile?.city || '');
    setTopics(Object.fromEntries(data.categories.map(item => [item.id, data.profile?.interests?.includes(item.id) ? 1 : local.topicStates?.[item.id] === -1 ? -1 : 0])));
  }, [resource.data]);
  const selected = Object.keys(topics).filter(key => topics[key] === 1);
  const change = (action: () => void) => { setMessage(''); setError(''); action(); };
  const save = () => {
    if (selected.length < 3 || selected.length > 8) { setError(selected.length < 3 ? 'Choose at least 3 topics you want to see more of.' : 'Choose up to 8 topics.'); return; }
    void run(async () => {
      setError(''); setMessage('');
      await api.updateContentInterests(selected);
      await api.updateDiscoveryPreferences(contentDiscoveryPreferences(resource.data!.data.profile?.discoveryPreferences || {}, purposes));
      await SecureStore.setItemAsync(storageKey, JSON.stringify({ purposes, languages, city: city.trim(), topicStates: topics }));
      setMessage('Content preferences saved.'); onSaved();
    });
  };
  return <><SettingsFeedback loading={resource.loading} error={resource.error} retry={() => void resource.reload()} />{resource.data && !resource.error ? <>
    <Text style={s.label}>WHAT IS @SEEN FOR YOU</Text><Text style={s.copy}>Pick up to two — they decide what leads your Seen, Discover and Wall.</Text>
    <View style={s.purposes}>{contentPurposes.map(([key, title, detail]) => <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: purposes.includes(key), disabled: busy }} disabled={busy} onPress={() => change(() => setPurposes(old => toggleContentPurpose(old, key)))} style={[s.purpose, purposes.includes(key) && s.selected]}><Text style={[s.title, purposes.includes(key) && s.blue]}>{title}</Text><Text style={s.detail}>{detail}</Text></Pressable>)}</View>
    <Text style={s.label}>LANGUAGES YOU WATCH</Text><View style={s.chips}>{watchLanguages.map(([key, title]) => <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: languages.includes(key) }} disabled={busy} onPress={() => change(() => setLanguages(old => toggleWatchLanguage(old, key)))} style={[s.chip, languages.includes(key) && s.selected]}><Text style={[s.chipText, languages.includes(key) && s.blue]}>{title}</Text></Pressable>)}</View>
    <Text style={s.label}>YOUR CITY</Text><TextInput accessibilityLabel="Your city" value={city} editable={!busy} onChangeText={value => change(() => setCity(value))} placeholder="City for nearby recommendations" placeholderTextColor="#727A87" style={s.input} />
    <Text style={s.label}>TOPICS</Text><Text style={s.hint}>Tap: more · tap again: less · once more: neutral</Text><View style={s.chips}>{resource.data.data.categories.map(item => { const state = topics[item.id] || 0; const title = item.name || item.label || item.id; return <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`${title}: ${state === 1 ? 'more' : state === -1 ? 'less' : 'neutral'}`} accessibilityState={{ selected: state === 1 }} disabled={busy} onPress={() => change(() => setTopics(old => ({ ...old, [item.id]: cycleContentTopic(old[item.id] || 0) })))} style={[s.chip, state === 1 && s.selected, state === -1 && s.lessChip]}><Text style={[s.chipText, state === 1 && s.blue, state === -1 && s.lessText]}>{state === -1 ? '− ' : ''}{title}</Text></Pressable>; })}</View><Text style={s.detail}>{selected.length} of 8 topics selected</Text>
    <Text style={s.label}>HOW IT LEARNS</Text><Text style={s.copy}>Discover learns only from what you do inside @seen: what you finish, save, repost, and who you follow. “Not interested” weighs the most. Nothing is bought and nothing is boosted.</Text>
    <SettingsFeedback error={error} />{message ? <Text accessibilityRole="alert" style={s.blue}>{message}</Text> : null}<SettingsButton title={busy ? 'Saving...' : 'Save preferences'} primary disabled={busy || resource.loading} onPress={save} />
  </> : null}</>;
}
const s = StyleSheet.create({
  label: { color: 'rgba(255,255,255,.4)', fontSize: 10, fontWeight: '700', letterSpacing: 1.6, marginTop: 28, marginBottom: 10 },
  copy: { color: 'rgba(255,255,255,.62)', fontSize: 14, lineHeight: 23 }, purposes: { gap: 8, marginTop: 12 }, purpose: { padding: 16, minHeight: 66, borderRadius: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,.08)', backgroundColor: '#181D25' },
  title: { color: '#FFF', fontSize: 14, fontWeight: '700' }, detail: { color: 'rgba(255,255,255,.4)', fontSize: 11, lineHeight: 17, marginTop: 4 }, blue: { color: '#9CCBFF' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, chip: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: '#181D25', borderWidth: 1, borderColor: 'rgba(255,255,255,.08)' }, chipText: { color: 'rgba(255,255,255,.62)', fontSize: 12, fontWeight: '700' },
  selected: { borderColor: 'rgba(156,203,255,.6)', backgroundColor: 'rgba(156,203,255,.1)' }, lessChip: { backgroundColor: 'transparent', borderColor: 'rgba(255,255,255,.05)' }, lessText: { color: 'rgba(255,255,255,.3)', textDecorationLine: 'line-through' },
  input: { color: '#FFF', fontSize: 14, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,255,255,.08)', backgroundColor: '#11151B', minHeight: 44 }, hint: { color: 'rgba(255,255,255,.4)', fontSize: 10, marginBottom: 12 },
});
