import { useEffect, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { api } from '../../services/api';
import { Avatar } from '../Avatar';
import { SettingsBottomSheet } from './SettingsBottomSheet';
import { SettingsFeedback } from './SettingsPrimitives';
import { useSettingsResource } from './useSettingsResource';

const getBlocked = () => api.getSettingsAccounts('blocked');
type BlockedAccounts = Awaited<ReturnType<typeof getBlocked>>;

export function BlockedUsersSheet({ onClose, onChanged }: { onClose: () => void; onChanged: (data: BlockedAccounts) => void }) {
  const accounts = useSettingsResource(getBlocked);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const locked = useRef(false), mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    const listener = AppState.addEventListener('change', state => { if (state === 'active' && !locked.current) void accounts.reload(); });
    return () => listener.remove();
  }, [accounts.reload]);
  const unblock = async (id: string) => {
    if (locked.current || !accounts.data || accounts.loading || accounts.error) return;
    locked.current = true; setPendingId(id); setError('');
    try {
      await api.removeSettingsAccount('blocked', id);
      const data = { items: accounts.data.items.filter(item => item.id !== id) };
      if (mounted.current) { accounts.setData(data); onChanged(data); }
    } catch (failure) {
      if (mounted.current) setError(failure instanceof Error ? failure.message : 'Unable to unblock this account. Please try again.');
    } finally { locked.current = false; if (mounted.current) setPendingId(null); }
  };
  return <SettingsBottomSheet title="Blocked users" closeLabel="Close blocked users" pageKey="blocked-users" busy={pendingId !== null} onClose={onClose}>
    <Text accessibilityRole="header" style={s.heading}>Blocked users</Text>
    <SettingsFeedback loading={accounts.loading} error={accounts.error} retry={() => void accounts.reload()} />
    {!accounts.loading && !accounts.error && !accounts.data?.items.length ? <Text style={s.empty}>You haven’t blocked anyone.</Text> : null}
    {!accounts.error ? accounts.data?.items.map(person => {
      const name = person.displayName || (person.username ? `@${person.username}` : 'Account');
      const disabled = pendingId !== null || accounts.loading;
      return <View key={person.id} style={s.row}>
        <Avatar size={44} user={{ name, username: person.username, avatar: person.profilePhoto }} />
        <View style={s.copy}><Text style={s.name}>{name}</Text>{person.username ? <Text style={s.username}>@{person.username}</Text> : null}</View>
        <Pressable accessibilityRole="button" accessibilityLabel={`Unblock ${name}`} accessibilityState={{ disabled, busy: pendingId === person.id }} disabled={disabled} onPress={() => void unblock(person.id)} style={({ pressed }) => [s.button, (disabled || pressed) && { opacity: .5 }]}><Text style={s.buttonText}>{pendingId === person.id ? 'Unblocking…' : 'Unblock'}</Text></Pressable>
      </View>;
    }) : null}
    {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
  </SettingsBottomSheet>;
}

const s = StyleSheet.create({
  heading: { color: '#FFF', fontSize: 20, fontWeight: '700', letterSpacing: -.3, lineHeight: 24 },
  empty: { color: 'rgba(255,255,255,.6)', fontSize: 14, lineHeight: 20, marginTop: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,.07)' },
  copy: { flex: 1, minWidth: 0 }, name: { color: '#FFF', fontSize: 14, fontWeight: '700' }, username: { color: 'rgba(255,255,255,.4)', fontSize: 12, marginTop: 3 },
  button: { borderWidth: 1, borderColor: 'rgba(156,203,255,.5)', borderRadius: 24, paddingHorizontal: 16, paddingVertical: 10, minHeight: 44, justifyContent: 'center' },
  buttonText: { color: '#9CCBFF', fontSize: 12, fontWeight: '700' },
  error: { color: '#FF969D', fontSize: 13, lineHeight: 20, marginTop: 12 },
});
