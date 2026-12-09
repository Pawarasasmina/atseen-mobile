import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { ProfileSheet } from './ProfileSheets';
import { GlobalLocationSheet } from '../WallLocationSheet';
import { api } from '../../services/api';
import { colors } from '../../theme';
export type ContactKind = 'call' | 'directions' | 'website';
const labels = { call: 'Call', directions: 'Directions', website: 'Website' };
export function BusinessContactSheet({ kind, initialValue, onClose, onSaved }: { kind: ContactKind; initialValue: string; onClose: () => void; onSaved: () => void }) {
  const [value, setValue] = useState(initialValue), [locationOpen, setLocationOpen] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const lock = useRef(false);
  const close = () => { if (!lock.current) onClose(); };
  const save = async () => {
    if (lock.current || !value.trim()) return;
    lock.current = true; setBusy(true); setError('');
    try { await api.updateBusinessContact(kind, value.trim()); onSaved(); onClose(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not save contact details. Please retry.'); }
    finally { lock.current = false; setBusy(false); }
  };
  return <ProfileSheet title={labels[kind]} onClose={close}>
    <Text style={s.label}>{kind === 'call' ? 'Phone number' : kind === 'directions' ? 'Business location' : 'Website URL'}</Text>
    {kind === 'directions' ? <Pressable accessibilityRole="button" accessibilityLabel="Choose business location" disabled={busy} onPress={() => setLocationOpen(true)} style={s.location}><Feather name="map-pin" size={18} color={colors.blue} /><Text style={s.locationText}>{value || 'Search a city, district or place'}</Text><Feather name="chevron-right" size={18} color={colors.faint} /></Pressable> : <TextInput accessibilityLabel={kind === 'call' ? 'Phone number' : 'Website URL'} value={value} onChangeText={setValue} editable={!busy} autoFocus autoCapitalize="none" autoCorrect={false} keyboardType={kind === 'call' ? 'phone-pad' : 'url'} maxLength={kind === 'call' ? 40 : 500} placeholder={kind === 'call' ? '+94 77 123 4567' : 'https://example.com'} placeholderTextColor={colors.faint} style={s.input} onSubmitEditing={() => { void save(); }} />}
    <Text style={s.help}>{kind === 'directions' ? 'Visitors open this location in Google Maps.' : kind === 'call' ? 'Visitors can call this number. Include the country code.' : 'Visitors open this link in their browser.'}</Text>
    {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
    <Pressable accessibilityRole="button" disabled={busy || !value.trim()} onPress={() => { void save(); }} style={[s.save, (busy || !value.trim()) && s.disabled]}>{busy ? <ActivityIndicator color="#0A0C0F" /> : <Text style={s.saveText}>Save</Text>}</Pressable>
    {kind === 'directions' ? <GlobalLocationSheet allowManualAddress visible={locationOpen} value={value} onClose={() => setLocationOpen(false)} onSelect={place => { setValue(place.label); setError(''); setLocationOpen(false); }} /> : null}
  </ProfileSheet>;
}
const s = StyleSheet.create({ label: { color: colors.muted, fontSize: 12, marginBottom: 10 }, input: { color: colors.text, minHeight: 50, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: '#11151B', borderWidth: 1, borderColor: colors.line, borderRadius: 14, fontSize: 15 }, location: { flexDirection: 'row', gap: 10, alignItems: 'center', minHeight: 50, padding: 14, borderRadius: 14, backgroundColor: '#11151B', borderWidth: 1, borderColor: colors.line }, locationText: { flex: 1, color: colors.text, fontSize: 14, lineHeight: 20 }, help: { color: colors.faint, fontSize: 12, lineHeight: 18, marginTop: 10 }, save: { minHeight: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.blue, borderRadius: 14, marginTop: 20 }, saveText: { color: '#0A0C0F', fontWeight: '700', fontSize: 14 }, disabled: { opacity: .45 }, error: { color: colors.danger, fontSize: 12, lineHeight: 18, marginTop: 10 } });
