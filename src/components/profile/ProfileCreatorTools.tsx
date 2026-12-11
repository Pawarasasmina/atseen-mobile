import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { colors } from '../../theme';

export function ProfileCreatorTools({ waiting, joined, business, onDirectAccess, onSettings, onDashboard }: {
  waiting: number | null; joined: number | null; business: boolean;
  onDirectAccess: () => void; onSettings: () => void; onDashboard: () => void;
}) {
  return <View style={s.card}>
    <View style={s.directRow}>
      <Pressable accessibilityRole="button" accessibilityLabel="Direct Access inbox" onPress={onDirectAccess} style={s.directMain}>
        <View style={s.directIcon}><Feather name="message-circle" size={11} color={colors.blue} /></View>
        <View style={s.directLabels}><Text style={s.directTitle}>Direct Access</Text><Text style={s.waiting}>· {waiting == null ? '—' : waiting.toLocaleString('en-US')} waiting</Text></View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Direct Access settings" hitSlop={8} onPress={onSettings} style={s.settings}><Feather name="settings" size={15} color={colors.faint} /></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Open Direct Access" hitSlop={8} onPress={onDirectAccess}><Feather name="chevron-right" size={11} color={colors.faint} /></Pressable>
    </View>
    <View style={s.divider} />
    <Pressable accessibilityRole="button" accessibilityLabel="Professional dashboard" onPress={onDashboard} style={s.dashboardRow}>
      <Feather name="bar-chart-2" size={14} color={colors.muted} style={s.chart} />
      <View style={s.dashboardCopy}>
        <View style={s.dashboardHeading}><Text style={s.dashboardTitle}>{business ? 'Business dashboard' : 'Creator dashboard'}</Text><View style={s.badge}><Text style={s.badgeText}>NEW</Text></View></View>
        <Text style={s.joined}>{joined == null ? '—' : joined.toLocaleString('en-US')} joined through your link</Text>
      </View>
      <Feather name="chevron-right" size={11} color={colors.faint} />
    </Pressable>
  </View>;
}
const s = StyleSheet.create({
  card: { marginTop: 14, borderRadius: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,.1)', backgroundColor: '#111416', overflow: 'hidden' },
  directRow: { minHeight: 48, paddingVertical: 12, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  directMain: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  directIcon: { width: 22, height: 22, borderRadius: 11, borderWidth: 1, borderColor: 'rgba(156,203,255,.35)', backgroundColor: 'rgba(156,203,255,.08)', alignItems: 'center', justifyContent: 'center' },
  directLabels: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6, rowGap: 2 },
  directTitle: { color: colors.text, fontSize: 12.5, fontWeight: '700' }, waiting: { color: colors.blue, fontSize: 9, fontWeight: '600' },
  settings: { width: 22, alignItems: 'center', justifyContent: 'center' }, divider: { height: 1, backgroundColor: 'rgba(255,255,255,.06)', marginHorizontal: 14 },
  dashboardRow: { minHeight: 56, paddingHorizontal: 14, paddingVertical: 11, flexDirection: 'row', alignItems: 'center', gap: 10 },
  chart: { width: 22, textAlign: 'center' }, dashboardCopy: { flex: 1, minWidth: 0 },
  dashboardHeading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  dashboardTitle: { color: colors.muted, fontSize: 12.5, fontWeight: '700' },
  badge: { borderRadius: 7, paddingHorizontal: 7, paddingVertical: 1, backgroundColor: colors.blue }, badgeText: { color: '#08101A', fontSize: 9, fontWeight: '800', letterSpacing: .3 },
  joined: { color: colors.faint, fontSize: 10.5, lineHeight: 15, marginTop: 2 },
});
