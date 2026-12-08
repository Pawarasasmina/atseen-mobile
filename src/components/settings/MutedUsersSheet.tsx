import { useEffect, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { api } from '../../services/api';
import { Avatar } from '../Avatar';
import { SettingsBottomSheet } from './SettingsBottomSheet';
import { SettingsFeedback } from './SettingsPrimitives';
import { useSettingsResource } from './useSettingsResource';

const getMuted = () => api.getSettingsAccounts('muted');
type MutedAccounts = Awaited<ReturnType<typeof getMuted>>;
const scopeLabels: Record<string, string> = { posts: 'Posts', stories: 'Stories', messages: 'Message notifications', group: 'Group notifications' };

export function MutedUsersSheet({ onClose, onChanged }: { onClose: () => void; onChanged: (data: MutedAccounts) => void }) {
  const accounts = useSettingsResource(getMuted);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState<{ text: string } | null>(null);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 2800);
    return () => clearTimeout(timer);
  }, [notice]);
  const locked = useRef(false), mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    const listener = AppState.addEventListener('change', state => { if (state === 'active' && !locked.current) void accounts.reload(); });
    return () => listener.remove();
  }, [accounts.reload]);
  const unmute = async (id: string) => {
    if (locked.current || !accounts.data || accounts.loading || accounts.error) return;
    locked.current = true; setPendingId(id); setError(''); setNotice(null);
    try {
      await api.removeSettingsAccount('muted', id);
      const data = { items: accounts.data.items.filter(item => item.id !== id) };
      if (mounted.current) { accounts.setData(data); setNotice({ text: 'Unmuted ✓' }); onChanged(data); }
    } catch (failure) {
      if (mounted.current) setError(failure instanceof Error ? failure.message : 'Unable to unmute this account. Please try again.');
    } finally { locked.current = false; if (mounted.current) setPendingId(null); }
  };
  return <SettingsBottomSheet title="Muted" closeLabel="Close muted accounts" pageKey="muted-users" busy={pendingId !== null} onClose={onClose}>
    <Text accessibilityRole="header" style={s.heading}>Muted</Text>
    <Text style={s.description}>You stay connected — their posts and stories just don’t show. They never know.</Text>
    <SettingsFeedback loading={accounts.loading} error={accounts.error} retry={() => void accounts.reload()} />
    {!accounts.loading && !accounts.error && !accounts.data?.items.length ? <Text style={s.empty}>You haven’t muted anyone.</Text> : null}
    {!accounts.error ? accounts.data?.items.map(person => {
      const name = person.displayName || (person.username ? `@${person.username}` : 'Account');
      const detail = person.muteTypes?.length ? person.muteTypes.map(scope => scopeLabels[scope] || scope).join(' · ') : person.username ? `@${person.username}` : '';
      const disabled = pendingId !== null || accounts.loading;
      return <View key={person.id} style={s.row}>
        <Avatar size={44} user={{ name, username: person.username, avatar: person.profilePhoto }} />
        <View style={s.copy}><Text style={s.name}>{name}</Text>{detail ? <Text style={s.username}>{detail}</Text> : null}</View>
        <Pressable accessibilityRole="button" accessibilityLabel={`Unmute ${name}`} accessibilityState={{ disabled, busy: pendingId === person.id }} disabled={disabled} onPress={() => void unmute(person.id)} style={({ pressed }) => [s.button, (disabled || pressed) && { opacity: .5 }]}><Text style={s.buttonText}>{pendingId === person.id ? 'Unmuteing…' : 'Unmute'}</Text></Pressable>
      </View>;
    }) : null}
    {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
    {notice ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={s.notice}>{notice.text}</Text> : null}
  </SettingsBottomSheet>;
}

const s = StyleSheet.create({
  heading: { color: '#FFF', fontSize: 20, fontWeight: '700', letterSpacing: -.3, lineHeight: 24 },
  description: { color: 'rgba(255,255,255,.6)', fontSize: 14, lineHeight: 20, marginTop: 6 },
  notice: { color: '#9CCBFF', fontSize: 12, marginTop: 12, textAlign: 'center' },
  empty: { color: 'rgba(255,255,255,.6)', fontSize: 14, lineHeight: 20, marginTop: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,.07)' },
  copy: { flex: 1, minWidth: 0 }, name: { color: '#FFF', fontSize: 14, fontWeight: '700' }, username: { color: 'rgba(255,255,255,.4)', fontSize: 12, marginTop: 3 },
  button: { borderWidth: 1, borderColor: 'rgba(156,203,255,.5)', borderRadius: 24, paddingHorizontal: 16, paddingVertical: 10, minHeight: 44, justifyContent: 'center' },
  buttonText: { color: '#9CCBFF', fontSize: 12, fontWeight: '700' },
  error: { color: '#FF969D', fontSize: 13, lineHeight: 20, marginTop: 12 },
});
