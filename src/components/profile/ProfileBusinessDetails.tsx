import { useNativeNavigation } from '../NativeNavigation';
import { useState } from 'react';
import { BusinessContactSheet, type ContactKind } from './BusinessContactSheet';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { UnifiedProfile } from '../../types';
import { businessContactHrefs } from '../../utils/businessContacts';
import { colors } from '../../theme';

const actions = [
  { id: 'call', label: 'Call', icon: 'phone' },
  { id: 'directions', label: 'Directions', icon: 'map-pin' },
  { id: 'website', label: 'Website', icon: 'link' },
] as const;

export function ProfileBusinessDetails({ profile, onSaved, showCategory = true }: { profile: UnifiedProfile['profile']; onSaved?: () => void; showCategory?: boolean }) {
  const { openAppLink, nativeDestination } = useNativeNavigation();
  const [editing, setEditing] = useState<ContactKind | null>(null);
  const business = (profile.profileAccountType || profile.profileType) === 'business';
  const hrefs = business ? businessContactHrefs(profile.businessContact) : {};
  const available = business ? actions.filter(action => onSaved ? profile.businessContact?.enabled?.includes(action.id) : Boolean(hrefs[action.id])) : [];

  return <>
    {showCategory && profile.profileCategory ? <Text style={s.category}>{profile.profileCategory}</Text> : null}
    {available.length ? <View style={s.actions}>{available.map(action => <Pressable key={action.id} accessibilityRole="button" accessibilityLabel={action.label} onPress={() => { if (onSaved) { setEditing(action.id); return; } void openAppLink(hrefs[action.id]!).catch(() => Alert.alert(`Could not open ${action.label.toLowerCase()}`, 'Please check your device settings and try again.')); }} style={s.button}><Feather name={action.icon} size={14} color={colors.text} /><Text style={s.label}>{action.label}</Text></Pressable>)}</View> : null}
    {editing && onSaved ? <BusinessContactSheet key={editing} kind={editing} initialValue={profile.businessContact?.[editing] || ''} onClose={() => setEditing(null)} onSaved={onSaved} /> : null}
  {nativeDestination}</>;
}
const s = StyleSheet.create({
  category: { color: colors.faint, fontSize: 12, lineHeight: 18, marginTop: 8 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  button: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 40, paddingHorizontal: 14, borderRadius: 12, backgroundColor: '#181D25', borderWidth: 1, borderColor: colors.line },
  label: { color: colors.text, fontSize: 12, fontWeight: '600' },
});
