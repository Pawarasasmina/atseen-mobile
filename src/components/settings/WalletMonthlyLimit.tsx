import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { walletMoney } from '../../utils/walletPresentation';
import { SettingsFeedback } from './SettingsPrimitives';

export function WalletMonthlyLimit({ current, options, spent, busy, onSelect, onRetry }: { current?: number; options?: number[]; spent?: number; busy: boolean; onSelect: (value: number) => void; onRetry: () => void }) {
  const [width, setWidth] = useState(0);
  const choices = [...new Set(options || [])].filter(value => Number.isFinite(value) && value >= 0);
  return <>
    <Text accessibilityRole="header" style={s.title}>Monthly limit</Text>
    <Text style={s.description}>A quiet stop when you reach it. Change it anytime.</Text>
    <View style={s.choices} onLayout={event => setWidth(event.nativeEvent.layout.width)}>{choices.map(value => {
      const selected = current === value;
      return <Pressable key={value} accessibilityRole="button" accessibilityLabel={value === 0 ? 'Monthly limit off' : `Monthly limit $${value}`} accessibilityState={{ selected, disabled: busy }} disabled={busy} onPress={() => onSelect(value)} style={[s.choice, { width: width ? (width - 21) / 4 : '23%' }, selected && s.active, busy && s.disabled]}><Text style={[s.text, selected && s.activeText]}>{value === 0 ? 'Off' : `$${value}`}</Text></Pressable>;
    })}</View>
    {!choices.length ? <SettingsFeedback error="Monthly limit options are unavailable." retry={onRetry} /> : null}
    <Text style={s.month}>This month: {walletMoney(spent)}</Text>
  </>;
}
const s = StyleSheet.create({
  title: { color: '#FFF', fontSize: 20, fontWeight: '800', letterSpacing: -.4 },
  description: { color: 'rgba(255,255,255,.6)', fontSize: 13, lineHeight: 20, marginTop: 6 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 16 },
  choice: { paddingVertical: 12, minHeight: 44, borderRadius: 13, backgroundColor: 'rgba(255,255,255,.06)', justifyContent: 'center', alignItems: 'center' },
  active: { backgroundColor: '#EDEFF3' }, text: { color: 'rgba(255,255,255,.6)', fontSize: 13.5, fontWeight: '700' }, activeText: { color: '#0A0C0F' }, disabled: { opacity: .5 },
  month: { color: 'rgba(255,255,255,.4)', fontSize: 11.5, marginTop: 14 },
});
