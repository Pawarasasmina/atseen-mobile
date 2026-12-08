import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';

export function OwnershipButton({ title, onPress, busy = false, disabled = false, blue = false, danger = false }: { title: string; onPress: () => void; busy?: boolean; disabled?: boolean; blue?: boolean; danger?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ disabled: disabled || busy }} disabled={busy || disabled} onPress={onPress} style={[o.button, blue && o.blueButton, (busy || disabled) && o.disabled]}>{busy ? <ActivityIndicator accessibilityLabel="Submitting request" color={blue ? '#0A0C0F' : '#9CCBFF'} /> : <Text style={[o.buttonText, blue && o.blueButtonText, danger && o.danger]}>{title}</Text>}</Pressable>;
}
export function OwnershipLink({ title, onPress, disabled = false, blue = false }: { title: string; onPress: () => void; disabled?: boolean; blue?: boolean }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[o.link, disabled && o.disabled]}><Text style={[o.linkText, blue && { color: '#9CCBFF' }]}>{title}</Text></Pressable>;
}
export const o = StyleSheet.create({
  title: { color: '#FFF', fontSize: 20, fontWeight: '700', lineHeight: 25, letterSpacing: -.3 },
  subtitle: { color: 'rgba(255,255,255,.62)', fontSize: 14, lineHeight: 20.3, marginTop: 4, marginBottom: 8 },
  centered: { paddingTop: 6, paddingHorizontal: 4, paddingBottom: 2 }, center: { textAlign: 'center' },
  body: { color: 'rgba(255,255,255,.62)', fontSize: 14, lineHeight: 22.4, marginTop: 8 },
  flex: { flex: 1, minWidth: 0 }, row: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, paddingVertical: 13, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,.055)' },
  rowTitle: { color: '#FFF', fontSize: 14, fontWeight: '600', lineHeight: 21 }, detail: { color: 'rgba(255,255,255,.4)', fontSize: 12.5, lineHeight: 22 },
  button: { minHeight: 50, marginTop: 16, padding: 15, borderRadius: 14, backgroundColor: 'rgba(255,255,255,.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,.08)', alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: '#F2F4F7', fontSize: 15.5, lineHeight: 21, fontWeight: '600', textAlign: 'center' },
  blueButton: { backgroundColor: '#9CCBFF', borderColor: '#9CCBFF', padding: 14 }, blueButtonText: { color: '#0A0C0F', fontSize: 13 },
  link: { marginTop: 12, paddingVertical: 3, alignItems: 'center' }, linkText: { color: 'rgba(255,255,255,.62)', fontSize: 13, lineHeight: 19 },
  disabled: { opacity: .45 }, danger: { color: '#F17878' }, error: { color: '#FF969D', fontSize: 13, lineHeight: 21, marginTop: 12 },
});
