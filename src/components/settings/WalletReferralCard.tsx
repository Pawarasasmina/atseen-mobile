import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { walletReferralSummary } from '../../utils/walletPresentation';
import type { Wallet } from '../../services/walletTypes';

export function WalletReferralCard({ referral, busy, onPress }: { referral?: Wallet['referralIncome']; busy: boolean; onPress: () => void }) {
  const summary = walletReferralSummary(referral);
  return <Pressable accessibilityRole="button" accessibilityLabel={`From creators you brought. ${summary.detail}. ${summary.amount}. Open Grow`} accessibilityState={{ disabled: busy }} disabled={busy} onPress={onPress} style={[s.card, busy && { opacity: .5 }]}>
    <View accessible={false} style={s.icon}><Feather name="users" size={18} color="#9CCBFF" /></View>
    <View style={s.copy}><Text style={s.title}>From creators you brought</Text><Text style={s.detail}>{summary.detail}</Text></View>
    <Text style={s.amount}>{summary.amount}</Text><Feather name="chevron-right" size={13} color="#7D8795" />
  </Pressable>;
}
const s = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 14, marginTop: 12, backgroundColor: '#11171D', borderWidth: 1, borderColor: 'rgba(156,203,255,.16)', minHeight: 64 },
  icon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(156,203,255,.08)' },
  copy: { flex: 1, minWidth: 0 }, title: { color: '#FFF', fontSize: 13, fontWeight: '700', lineHeight: 19 }, detail: { color: 'rgba(255,255,255,.4)', fontSize: 11, lineHeight: 17, marginTop: 2 }, amount: { color: '#6ECF97', fontSize: 13, fontWeight: '700' },
});
