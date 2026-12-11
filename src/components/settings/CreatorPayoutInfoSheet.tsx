import { useNativeNavigation } from '../NativeNavigation';
import { COIN_IMAGE } from '../CoinIcon';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather, Ionicons } from '@expo/vector-icons';
import { api } from '../../services/api';
import { SettingsBottomSheet } from './SettingsBottomSheet';
import { SettingsFeedback } from './SettingsPrimitives';
import { useSettingsResource } from './useSettingsResource';
import { HoldsRefundsRules } from './HoldsRefundsRules';

export function CreatorPayoutInfoSheet({ onClose, openWeb: _openWeb }: { onClose: () => void; openWeb: (path: string) => void }) {
  const { openAppLink: openWeb, nativeDestination } = useNativeNavigation();
  const resource = useSettingsResource(api.getPayoutWallet);
  const [view, setView] = useState<'summary' | 'holds'>('summary');
  const wallet = resource.data?.wallet;
  const rate = wallet?.starsPerUsd;
  const days = wallet?.clearingDays;
  const day = wallet?.automaticPayoutDayOfMonth;
  const ordinal = day == null ? '' : `${day}${day === 1 ? 'st' : day === 2 ? 'nd' : day === 3 ? 'rd' : 'th'}`;
  const minimum = wallet?.requestedPayoutMinimumUsd ?? wallet?.withdrawalMinimumUsd;
  const monthlyMinimum = wallet?.automaticPayoutMinimumUsd;
  const fee = wallet?.payouts?.standard?.feeUsd;
  const bankCopy = [
    day != null && monthlyMinimum != null ? `On the ${ordinal}, from $${monthlyMinimum}.` : 'Monthly payouts follow your account’s payout schedule.',
    minimum != null ? `Need it sooner? Withdraw anytime from $${minimum}${fee === 0 ? ' — free.' : fee != null ? ` — $${fee} fee.` : '.'}` : 'Withdrawal minimums are shown in your Wallet.',
    'Instant payouts are not available.',
  ].join(' ');
  const link = (title: string, action: () => void) => <Pressable accessibilityRole="button" onPress={action} style={s.linkButton}><Text style={s.link}>{title}</Text></Pressable>;
  const rows = [
    { icon: <Image source={COIN_IMAGE} style={{ width: 17, height: 17 }} />, title: rate ? `${rate} coins = $1, always` : 'Coins to dollars', copy: rate ? `Gifts, paid Seens, your World and Direct Access — every ${rate} coins spent on you are $1 on your balance the moment they arrive. Wherever the fan bought them, bonus coins included.` : 'Gifts, paid Seens, your World and Direct Access are credited in dollars at your Wallet’s exchange rate.' },
    { icon: <Feather name="calendar" size={15} color="#BFE3FF" />, title: days ? `Ready in ${days} days` : 'Clearing period', copy: 'New creators wait 14 days, then 7, then 3 as trust grows.' },
    { icon: <Ionicons name="business-outline" size={15} color="#BFE3FF" />, title: 'To your bank, monthly', copy: bankCopy },
    { icon: <Feather name="check" size={15} color="#BFE3FF" />, title: 'Free to create', copy: 'No subscription, no listing fees.' },
  ];
  return <SettingsBottomSheet title={view === 'holds' ? 'Holds & refunds' : 'How payouts work'} pageKey={`creator-payout-${view}`} busy={false} onClose={onClose} closeLabel="Close payout information" showScrollIndicator={view === 'holds'}>
    <Text accessibilityRole="header" style={s.title}>{view === 'holds' ? 'Holds & refunds' : 'How payouts work'}</Text>
    <Text style={s.subtitle}>{view === 'holds' ? 'Clear rules, no surprises.' : 'The same for everyone.'}</Text>
    <SettingsFeedback loading={resource.loading && !wallet} error={resource.error} retry={() => void resource.reload()} />
    {view === 'holds' ? <><HoldsRefundsRules clearingDays={days} />{link('Back to how payouts work', () => setView('summary'))}</> : <>
      {wallet && !resource.error ? rows.map(row => <View key={row.title} style={s.row}><View style={s.icon}>{row.icon}</View><View style={s.copy}><Text style={s.rowTitle}>{row.title}</Text><Text style={s.detail}>{row.copy}</Text></View></View>) : null}
      <View style={s.links}>{link('Holds & refunds', () => setView('holds'))}{link('Payout terms', () => openWeb('/settings/support/terms'))}</View>
    </>}
  {nativeDestination}</SettingsBottomSheet>;
}
const s = StyleSheet.create({
  title: { color: '#FFF', fontSize: 20, fontWeight: '700', letterSpacing: -.4, marginBottom: 2 }, subtitle: { color: 'rgba(255,255,255,.62)', fontSize: 13, lineHeight: 20, marginBottom: 8 },
  row: { flexDirection: 'row', gap: 12, paddingVertical: 12, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,.05)' }, icon: { width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(156,203,255,.1)', alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1 }, rowTitle: { color: '#FFF', fontSize: 13.5, lineHeight: 20, fontWeight: '700' }, detail: { color: 'rgba(255,255,255,.62)', fontSize: 12.5, lineHeight: 18.75, marginTop: 2 },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 16, marginTop: 14 }, linkButton: { paddingVertical: 10 }, link: { color: '#9CCBFF', fontSize: 12.5 },
});
