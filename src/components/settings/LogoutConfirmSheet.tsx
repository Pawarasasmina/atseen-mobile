import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import { SettingsBottomSheet } from './SettingsBottomSheet';

export function LogoutConfirmSheet({ onClose, onConfirm }: { onClose: () => void; onConfirm: () => Promise<void> }) {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const confirm = async () => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError('');
    try { await onConfirm(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not log out. Please try again.'); }
    finally { lock.current = false; setBusy(false); }
  };
  return <SettingsBottomSheet title="Log out of @seen?" pageKey="logout" busy={busy} onClose={onClose} closeLabel="Cancel logout">
    <Text accessibilityRole="header" style={s.title}>Log out of @seen?</Text>
    <Text style={s.description}>You can log back in at any time.</Text>
    {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
    <Pressable accessibilityRole="button" accessibilityLabel="Log out" accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => void confirm()} style={[s.confirm, busy && s.disabled]}>{busy ? <ActivityIndicator color="#0A0C0F" /> : <Text style={s.confirmText}>Log out</Text>}</Pressable>
    <Pressable accessibilityRole="button" disabled={busy} onPress={onClose} style={s.cancel}><Text style={s.cancelText}>Cancel</Text></Pressable>
  </SettingsBottomSheet>;
}

const s = StyleSheet.create({
  title: { color: '#FFFFFF', fontSize: 20, fontWeight: '700', textAlign: 'center', marginTop: 10 },
  description: { color: '#A8AEB7', fontSize: 14, textAlign: 'center', marginTop: 10, marginBottom: 20 },
  confirm: { minHeight: 48, borderRadius: 14, backgroundColor: '#9CCBFF', alignItems: 'center', justifyContent: 'center' },
  confirmText: { color: '#0A0C0F', fontSize: 16, fontWeight: '700' },
  cancel: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  cancelText: { color: '#A8AEB7', fontSize: 13 }, disabled: { opacity: .6 },
  error: { color: '#FF858D', textAlign: 'center', marginBottom: 14 },
});
