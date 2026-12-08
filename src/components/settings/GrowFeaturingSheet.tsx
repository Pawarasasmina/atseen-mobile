import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { SettingsBottomSheet } from './SettingsBottomSheet';

const details = [
  {
    icon: 'user-check',
    title: 'Real people only',
    description: 'Someone counts once they join through your link, confirm their phone and stay active for 7 days. Accounts from your own device don’t count.',
  },
  {
    icon: 'shield',
    title: 'Recommendation guidelines',
    description: 'Your profile needs your own content, no violations and no strikes in the last 90 days.',
  },
  {
    icon: 'tag',
    title: 'Clearly labelled',
    description: 'People see a small “Featured on @seen” label, so it’s clear why you’re shown to them.',
  },
  {
    icon: 'repeat',
    title: 'Shared fairly',
    description: 'Featured creators take turns and are shown to people with similar interests.',
  },
] as const;

export function GrowFeaturingSheet({ onClose }: { onClose: () => void }) {
  return <SettingsBottomSheet title="How featuring works" pageKey="grow-featuring" busy={false} onClose={onClose} closeLabel="Close featuring information">
    <Text accessibilityRole="header" style={s.title}>How featuring works</Text>
    <Text style={s.subtitle}>Free, earned — and never for sale.</Text>
    {details.map(item => <View key={item.title} style={s.row}>
      <View style={s.icon}><Feather name={item.icon} size={15} color="#BFE3FF" /></View>
      <View style={s.copy}><Text style={s.rowTitle}>{item.title}</Text><Text style={s.description}>{item.description}</Text></View>
    </View>)}
    <Pressable accessibilityRole="button" onPress={onClose} style={({ pressed }) => [s.button, pressed && { opacity: .85 }]}><Text style={s.buttonText}>Got it</Text></Pressable>
  </SettingsBottomSheet>;
}

const s = StyleSheet.create({
  title: { color: '#FFF', fontSize: 20, fontWeight: '700', letterSpacing: -.4, marginBottom: 4 },
  subtitle: { color: 'rgba(255,255,255,.62)', fontSize: 13, lineHeight: 20, marginBottom: 8 },
  row: { flexDirection: 'row', gap: 12, paddingVertical: 12, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,.05)' },
  icon: { width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(156,203,255,.1)', alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1 }, rowTitle: { color: '#FFF', fontSize: 13.5, lineHeight: 20, fontWeight: '700' },
  description: { color: 'rgba(255,255,255,.62)', fontSize: 12.5, lineHeight: 19.4, marginTop: 3 },
  button: { minHeight: 47, backgroundColor: '#9CCBFF', borderRadius: 14, alignItems: 'center', justifyContent: 'center', padding: 14, marginTop: 14 },
  buttonText: { color: '#080D12', fontSize: 13, fontWeight: '700' },
});
