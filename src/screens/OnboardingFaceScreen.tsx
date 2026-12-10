import { useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { resolveMediaUrl } from '../services/api';

const statuses = ['At seen', '\u2615 Coffee walk', '\uD83D\uDCAA At the gym', '\uD83C\uDFA7 Deep work', '\u2708\uFE0F Traveling', '\uD83D\uDCDA Reading', '\uD83C\uDF05 Morning person', '\uD83C\uDFBE Tennis?'];
type Props = { name: string; avatar: string; status: string; busy: boolean; error: string; onStatus: (value: string) => void; onPhoto: () => void; onContinue: () => void };
export function OnboardingFaceScreen({ name, avatar, status, busy, error, onStatus, onPhoto, onContinue }: Props) {
  const [customOpen, setCustomOpen] = useState(false), [custom, setCustom] = useState('');
  const setOwn = () => { if (custom.trim()) { onStatus(custom.trim()); setCustomOpen(false); } };
  return <SafeAreaView style={s.safe}><KeyboardAvoidingView style={s.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
    <Text style={s.title}>Show your face</Text>
    <Text style={s.subtitle}>{'People follow faces. One real photo and what you\u2019re up to \u2014 that\u2019s all.'}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={avatar ? 'Change photo' : 'Add photo'} disabled={busy} onPress={onPhoto} style={s.photoWrap}>
      <View style={[s.photo, avatar ? s.photoSelected : null]}>{avatar ? <Image accessibilityLabel="Your photo" source={{ uri: /^(file:|content:|ph:|data:|blob:)/i.test(avatar) ? avatar : resolveMediaUrl(avatar) }} style={s.image} /> : <><Feather name="camera" size={24} color="#FFFFFF9E" /><Text style={s.addPhoto}>Add photo</Text></>}</View>
      {avatar ? <View style={s.camera}><Feather name="camera" size={15} color="#FFF" /></View> : null}
    </Pressable>
    <Text style={s.name}>{name || 'You'}</Text>
    <View style={s.preview}>{status ? <Text style={s.statusPreview}>{status}</Text> : <Text style={s.hint}>This is how people will see you</Text>}</View>
    <Text style={s.eyebrow}>RIGHT NOW</Text>
    <View style={s.chips}>{statuses.map(value => <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: status === value }} disabled={busy} onPress={() => onStatus(status === value ? '' : value)} style={[s.chip, status === value && s.selected]}><Text style={s.chipText}>{value}</Text></Pressable>)}
      <Pressable accessibilityRole="button" disabled={busy} onPress={() => { setCustom(statuses.includes(status) ? '' : status); setCustomOpen(true); }} style={s.chip}><Text style={[s.chipText, s.blue]}>{'Your own\u2026'}</Text></Pressable>
    </View>
    {customOpen ? <View style={s.custom}><TextInput autoFocus accessibilityLabel="Your own status" placeholder="e.g. Surfing at JBR" placeholderTextColor="#FFFFFF66" value={custom} editable={!busy} onChangeText={setCustom} maxLength={24} onSubmitEditing={setOwn} returnKeyType="done" style={s.input} /><Pressable accessibilityRole="button" disabled={busy || !custom.trim()} onPress={setOwn} style={s.set}><Text style={s.buttonText}>Set</Text></Pressable></View> : null}
    {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
    <Pressable accessibilityRole="button" disabled={busy} onPress={avatar ? onContinue : onPhoto} style={[s.button, busy && s.disabled]}>{busy ? <ActivityIndicator color="#0A0C0F" /> : <Text style={s.buttonText}>{avatar ? 'Continue' : 'Add a photo'}</Text>}</Pressable>
    {!avatar ? <Pressable accessibilityRole="button" disabled={busy} onPress={onContinue} style={s.later}><Text style={s.laterText}>Later</Text></Pressable> : null}
  </ScrollView></KeyboardAvoidingView></SafeAreaView>;
}
const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#0A0C10' }, flex: { flex: 1 }, body: { paddingHorizontal: 22, paddingTop: 44, paddingBottom: 36 },
  title: { color: '#FFF', fontSize: 26, fontWeight: '800', letterSpacing: -.6, lineHeight: 30 }, subtitle: { color: '#FFFFFF9E', fontSize: 14, lineHeight: 20.3, marginTop: 8 },
  photoWrap: { width: 132, height: 132, alignSelf: 'center', marginTop: 30, alignItems: 'center', justifyContent: 'center' }, photo: { width: 118, height: 118, borderRadius: 59, backgroundColor: '#FFFFFF09', alignItems: 'center', justifyContent: 'center', gap: 7 }, photoSelected: { borderWidth: 2, borderColor: '#9CCBFF' }, image: { width: 114, height: 114, borderRadius: 57 }, addPhoto: { fontSize: 11.5, fontWeight: '600', color: '#FFFFFF9E' }, camera: { position: 'absolute', right: 4, bottom: 4, width: 32, height: 32, borderRadius: 16, borderWidth: 1, borderColor: '#FFFFFF29', backgroundColor: '#0A0C10', alignItems: 'center', justifyContent: 'center' },
  name: { color: '#FFF', fontSize: 16, fontWeight: '700', textAlign: 'center', marginTop: 14 }, preview: { alignItems: 'center', marginTop: 7, minHeight: 26 }, hint: { color: '#FFFFFF66', fontSize: 12 }, statusPreview: { color: '#9CCBFF', backgroundColor: '#9CCBFF14', paddingVertical: 5, paddingHorizontal: 12, borderRadius: 16, fontSize: 12 },
  eyebrow: { color: '#FFFFFF66', fontSize: 11, fontWeight: '700', letterSpacing: 1.2, marginTop: 26, marginBottom: 10 }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, chip: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999, backgroundColor: '#FFFFFF0D', borderWidth: 1, borderColor: '#FFFFFF14' }, selected: { backgroundColor: '#9CCBFF1A', borderColor: '#9CCBFF99' }, chipText: { color: '#FFFFFFB3', fontSize: 12, fontWeight: '600' }, blue: { color: '#9CCBFF' },
  custom: { flexDirection: 'row', gap: 8, marginTop: 12 }, input: { flex: 1, color: '#FFF', padding: 12, borderRadius: 12, borderWidth: 1, borderColor: '#FFFFFF29', backgroundColor: '#12151B' }, set: { justifyContent: 'center', backgroundColor: '#9CCBFF', borderRadius: 12, paddingHorizontal: 18 },
  button: { marginTop: 28, minHeight: 51, borderRadius: 14, backgroundColor: '#9CCBFF', alignItems: 'center', justifyContent: 'center' }, buttonText: { color: '#0A0C0F', fontSize: 15, fontWeight: '700' }, later: { minHeight: 44, alignItems: 'center', justifyContent: 'center' }, laterText: { color: '#FFFFFF9E', fontSize: 13 }, disabled: { opacity: .5 }, error: { color: '#F17878', fontSize: 13, lineHeight: 20, marginTop: 16 },
});
