import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';

export const settingsStyles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#0A0C0F' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 22, paddingBottom: 8 },
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#1B1E21', alignItems: 'center', justifyContent: 'center' },
  title: { color: '#FFF', fontSize: 21, fontWeight: '700', letterSpacing: -0.4 },
  body: { paddingHorizontal: 20, paddingBottom: 100 },
  section: { fontSize: 11, fontWeight: '600', letterSpacing: 1.6, color: 'rgba(255,255,255,0.4)', marginTop: 14, marginBottom: 10 },
  row: { paddingVertical: 13, flexDirection: 'row', alignItems: 'center', gap: 14 },
  copy: { flex: 1 }, rowTitle: { color: '#FFF', fontSize: 14.5, fontWeight: '600', lineHeight: 22 },
  detail: { fontSize: 12.5, lineHeight: 20, color: 'rgba(255,255,255,0.4)' },
  paragraph: { fontSize: 14, lineHeight: 23, color: '#A8AEB7', marginVertical: 12 },
  blue: { color: '#9CCBFF', fontSize: 13, fontWeight: '600' },
  button: { marginTop: 18, minHeight: 51, padding: 14, backgroundColor: '#1D1F22', borderWidth: 1, borderColor: '#2A2C30', borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  primary: { backgroundColor: '#9CCBFF', borderColor: '#9CCBFF' },
  buttonText: { color: '#FFF', fontSize: 15, fontWeight: '700', textAlign: 'center' },
  primaryText: { color: '#0A0D10' }, danger: { color: '#FF858D' },
  disabled: { opacity: 0.45 },
  footer: { color: '#747B85', fontSize: 10.5, textAlign: 'center', marginTop: 16 },
  error: { color: '#FF969D', fontSize: 13, lineHeight: 21, marginTop: 12 },
  input: { color: '#FFF', backgroundColor: '#14171B', borderWidth: 1, borderColor: '#30343B', borderRadius: 12, padding: 14, fontSize: 14, marginTop: 12, minHeight: 48 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 14 },
  chip: { borderRadius: 20, borderWidth: 1, borderColor: '#34383F', paddingVertical: 10, paddingHorizontal: 14 },
  selected: { borderColor: '#9CCBFF', backgroundColor: '#192B3D' },
  toggle: { width: 49, height: 30, borderRadius: 16, backgroundColor: '#34383F', justifyContent: 'center', padding: 4 },
  toggleOn: { backgroundColor: '#9CCBFF' },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#0A0D10' },
  knobOn: { alignSelf: 'flex-end' },
});

export function SettingsRow({ title, detail, onPress, disabled, trailing }: { title: string; detail?: ReactNode; onPress: () => void; disabled?: boolean; trailing?: ReactNode }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => [settingsStyles.row, pressed && { opacity: 0.65 }]}>
    <View style={settingsStyles.copy}><Text style={settingsStyles.rowTitle}>{title}</Text>{detail !== undefined && detail !== null ? typeof detail === 'string' || typeof detail === 'number' ? <Text style={settingsStyles.detail}>{detail}</Text> : <View>{detail}</View> : null}</View>
    {trailing || <Feather name="chevron-right" size={17} color="#62676F" />}
  </Pressable>;
}
export function SettingsToggle({ title, detail, value, disabled, onChange, prototype }: { title: string; detail?: string; value: boolean; disabled?: boolean; onChange: (value: boolean) => void; prototype?: boolean }) {
  return <Pressable accessibilityRole="switch" accessibilityLabel={title} accessibilityState={{ checked: value, disabled }} disabled={disabled} onPress={() => onChange(!value)} style={[settingsStyles.row, disabled && settingsStyles.disabled]}>
    <View style={settingsStyles.copy}><Text style={settingsStyles.rowTitle}>{title}</Text>{detail ? <Text style={settingsStyles.detail}>{detail}</Text> : null}</View>
    <View importantForAccessibility="no-hide-descendants" style={[settingsStyles.toggle, prototype && { width: 46, height: 28, flexShrink: 0, backgroundColor: '#181D25', borderWidth: 1, borderColor: 'rgba(255,255,255,.08)', padding: 3 }, value && settingsStyles.toggleOn]}><View style={[settingsStyles.knob, prototype && { width: 20, height: 20, backgroundColor: value ? '#0A0C0F' : '#A6A9AE' }, value && settingsStyles.knobOn]} /></View>
  </Pressable>;
}
export function SettingsButton({ title, onPress, disabled, primary, danger }: { title: string; onPress: () => void; disabled?: boolean; primary?: boolean; danger?: boolean }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[settingsStyles.button, primary && settingsStyles.primary, disabled && settingsStyles.disabled]}><Text style={[settingsStyles.buttonText, primary && settingsStyles.primaryText, danger && settingsStyles.danger]}>{title}</Text></Pressable>;
}
export function SettingsSection({ title }: { title: string }) { return <Text style={settingsStyles.section}>{title.toUpperCase()}</Text>; }
export function SettingsFeedback({ loading, error, retry }: { loading?: boolean; error?: string; retry?: () => void }) {
  return <>{loading ? <ActivityIndicator accessibilityLabel="Loading settings" color="#9CCBFF" style={{ marginVertical: 14 }} /> : null}{error ? <View><Text accessibilityRole="alert" style={settingsStyles.error}>{error}</Text>{retry ? <SettingsButton title="Try again" onPress={retry} /> : null}</View> : null}</>;
}
