import { setUiLanguage } from '../../i18n/runtime';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { api } from '../../services/api';
import type { AccountSettings } from '../../services/settingsTypes';
import { SettingsBottomSheet } from './SettingsBottomSheet';

export const settingsLanguages = [
  { code: 'en', name: 'English', detail: 'English' },
  { code: 'ar', name: 'العربية', detail: 'Arabic' },
  { code: 'ru', name: 'Русский', detail: 'Russian' },
  { code: 'uk', name: 'Українська', detail: 'Ukrainian' },
  { code: 'es', name: 'Español', detail: 'Spanish' },
  { code: 'pt', name: 'Português', detail: 'Portuguese (Portugal)' },
  { code: 'fr', name: 'Français', detail: 'French' },
  { code: 'de', name: 'Deutsch', detail: 'German' },
] as const;

export function LanguageSettingsSheet({ account, onClose, onSaved }: { account: AccountSettings; onClose: () => void; onSaved: (account: AccountSettings) => void }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const locked = useRef(false);
  const current = account.preferences?.preferredLanguage || 'en';
  const choose = async (code: string) => {
    if (locked.current) return;
    locked.current = true; setBusy(true); setError('');
    try {
      const result = await api.updateAccountSettings({ preferredLanguage: code });
      setUiLanguage(code);
      onSaved({ ...account, ...result, account: { ...account.account, ...result.account }, preferences: { ...account.preferences, ...result.preferences } });
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to save your language. Please try again.'); }
    finally { locked.current = false; setBusy(false); }
  };
  return <SettingsBottomSheet title="Language" busy={busy} onClose={onClose} closeLabel="Close language settings" pageKey="language">
    <Text accessibilityRole="header" style={s.title}>Language</Text>
    <Text style={s.description}>Choose the language for @seen. Posts stay in the language people wrote them in — tap “See translation” to read them in yours.</Text>
    <Text style={s.section}>All languages</Text>
    <View accessibilityRole="radiogroup">{settingsLanguages.map((item, index) => {
      const selected = item.code === current;
      return <Pressable key={item.code} accessibilityRole="radio" accessibilityLabel={`${item.name}, ${item.detail}`} accessibilityState={{ selected, disabled: busy }} disabled={busy} onPress={() => void choose(item.code)} style={[s.row, index > 0 && s.divider]}>
        <View style={s.copy}><Text style={[s.name, item.code === 'ar' && { writingDirection: 'rtl' }]}>{item.name}</Text>{!selected ? <Text style={s.detail}>{item.detail}</Text> : null}</View>
        <View accessible={false} style={[s.radio, selected && s.selected]}>{selected ? <Feather name="check" size={12} color="#0A0C0F" /> : null}</View>
      </Pressable>;
    })}</View>
    {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
  </SettingsBottomSheet>;
}
const s = StyleSheet.create({
  title: { color: '#FFF', fontSize: 20, fontWeight: '700', lineHeight: 26, letterSpacing: -.3 },
  description: { marginTop: 4, color: 'rgba(255,255,255,.62)', fontSize: 14, lineHeight: 21.7 },
  section: { marginTop: 16, marginBottom: 2, color: 'rgba(255,255,255,.4)', fontSize: 11, fontWeight: '600', letterSpacing: 1.6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, minHeight: 48 }, divider: { borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,.06)' },
  copy: { flex: 1, minWidth: 0, alignItems: 'flex-start' }, name: { color: '#FFF', fontSize: 15, fontWeight: '600', lineHeight: 22 }, detail: { marginTop: 2, color: 'rgba(255,255,255,.4)', fontSize: 12, lineHeight: 18 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: 'rgba(255,255,255,.22)', alignItems: 'center', justifyContent: 'center' }, selected: { backgroundColor: '#9CCBFF', borderColor: '#9CCBFF' },
  error: { color: '#FF969D', fontSize: 12, lineHeight: 19, marginTop: 12 },
});
