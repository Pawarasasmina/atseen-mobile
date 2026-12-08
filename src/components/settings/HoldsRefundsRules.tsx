import type { ComponentProps } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';

type Rule = { icon: ComponentProps<typeof Feather>['name']; title: string; detail: string };

export function HoldsRefundsRules({ clearingDays }: { clearingDays?: number }) {
  const days = typeof clearingDays === 'number' && Number.isFinite(clearingDays) && clearingDays > 0 ? clearingDays : null;
  const rules: Rule[] = [
    { icon: 'check', title: 'Credited instantly', detail: 'The moment someone spends coins on you, the money is on your balance — the same wherever they bought the coins.' },
    { icon: 'calendar', title: days ? `Withdrawable after ${days} days` : 'Clearing period', detail: 'New creators: 14 days. After 60 days without disputes: 7. Top creators: 3. Levels go up by themselves.' },
    { icon: 'shield', title: 'If a payment is refunded', detail: 'When the App Store, Google Play or a bank refunds a fan, the same amount comes off your balance and shows in activity. If the balance is short it goes negative and is covered by future earnings — we never charge your card.' },
    { icon: 'lock', title: 'No reserves', detail: 'Nothing is held back beyond the clearing days. If a refund arrives after a payout, it comes off future earnings.' },
    { icon: 'message-circle', title: 'Direct Access and paid Seens', detail: 'Unanswered Direct Access returns to the fan after 48h and is never counted. A paid Seen can be refunded within 24h — it is deducted.' },
    { icon: 'gift', title: 'Gifts and Dream support', detail: 'Final for fans — no refunds except store or bank refunds and confirmed fraud.' },
    { icon: 'credit-card', title: 'Before the first payout', detail: '18+, a country where payouts work, and review by the @seen team. Earning itself needs no documents.' },
    { icon: 'gift', title: 'Bonus coins', detail: 'Fans get bonus coins with bigger packs and their first pack. They earn you the same as bought coins — @seen covers them.' },
    { icon: 'shield', title: 'Up to $500 before verification', detail: 'Earn freely up to $500. After that gifts keep coming for 30 days — verify once to keep receiving and to withdraw.' },
    { icon: 'shield', title: 'Fair play', detail: 'Gifts between accounts on the same device or network are blocked. New cards on the web have a daily limit. Confirmed fraud is reversed.' },
  ];
  return <View style={s.rules}>{rules.map(rule => <View key={rule.title} style={s.row}>
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={s.icon}><Feather name={rule.icon} size={16} color="rgba(255,255,255,.62)" /></View>
    <View style={s.copy}><Text style={s.title}>{rule.title}</Text><Text style={s.detail}>{rule.detail}</Text></View>
  </View>)}</View>;
}

const s = StyleSheet.create({
  rules: { marginTop: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 16, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,.05)' },
  icon: { width: 16, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, minWidth: 0 },
  title: { color: '#FFF', fontSize: 13.5, fontWeight: '700', lineHeight: 20 },
  detail: { marginTop: 3, color: 'rgba(255,255,255,.62)', fontSize: 12.5, lineHeight: 19.375 },
});
