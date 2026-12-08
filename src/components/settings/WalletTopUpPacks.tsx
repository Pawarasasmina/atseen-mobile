import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { WalletPack } from '../../services/walletTypes';
import { validWalletPacks, walletMoney } from '../../utils/walletPresentation';
import { SettingsFeedback } from './SettingsPrimitives';

export function WalletTopUpPacks({ balance, packs, busy, loading, onSelect, onRetry }: { balance: number; packs?: WalletPack[]; busy: boolean; loading: boolean; onSelect: (pack: WalletPack) => void; onRetry: () => void }) {
  const [more, setMore] = useState(false);
  const available = validWalletPacks(packs);
  const visible = more ? available : available.slice(0, 3);
  return <>
    <View style={s.header}><Text accessibilityRole="header" style={s.title}>Coins</Text><View style={s.balance}><Text style={s.muted}>You have</Text><Image source={require('../../../assets/profile-coin.png')} style={s.smallCoin} /><Text style={s.muted}>{balance.toLocaleString()}</Text></View></View>
    <SettingsFeedback loading={loading} />
    {!loading && !available.length ? <SettingsFeedback error="Coin packs are unavailable." retry={onRetry} /> : null}
    <View style={s.grid}>{visible.map((pack, index) => {
      const bonus = pack.bonusStars || 0, total = pack.stars + bonus;
      const badge = pack.badge === 'popular' ? 'Popular' : pack.badge === 'best_value' ? 'Best value' : '';
      return <Pressable key={pack.usd} accessibilityRole="button" accessibilityLabel={`${pack.stars.toLocaleString()} coins${bonus ? ` plus ${bonus.toLocaleString()} bonus coins` : ''}, ${walletMoney(pack.totalUsd ?? pack.usd)}${pack.taxUsd ? ` including ${walletMoney(pack.taxUsd)} tax` : ''}`} accessibilityState={{ disabled: busy || loading }} disabled={busy || loading} onPress={() => onSelect(pack)} style={[s.pack, badge && s.featured, busy && s.disabled]}>
        {badge ? <Text style={s.badge}>{badge}</Text> : null}
        <View accessible={false} style={s.art}><Image source={require('../../../assets/profile-coin.png')} style={[s.artCoin, { transform: [{ rotate: '-12deg' }] }]} />{index > 1 ? <Image source={require('../../../assets/profile-coin.png')} style={[s.artCoin, s.extraCoin]} /> : null}</View>
        <View style={s.amount}><Image source={require('../../../assets/profile-coin.png')} style={s.smallCoin} /><Text style={s.coins}>{pack.stars.toLocaleString()}</Text></View>
        <Text style={[s.bonus, bonus > 0 && s.green]}>{bonus ? `+${bonus.toLocaleString()} extra` : 'Coins'}</Text>
        <View style={s.price}><Text style={s.priceText}>{walletMoney(pack.totalUsd ?? pack.usd)}</Text></View>
        {Number(pack.taxUsd) > 0 ? <Text style={s.tax}>{walletMoney(pack.usd)} + {walletMoney(pack.taxUsd)} tax</Text> : null}
        <Text style={s.total}>{total.toLocaleString()} total</Text>
      </Pressable>;
    })}</View>
    {!more && available.length > 3 ? <Pressable accessibilityRole="button" disabled={busy} onPress={() => setMore(true)} style={s.more}><Text style={s.muted}>More packs</Text></Pressable> : null}
    <Text style={s.note}>Secure checkout · Coins never convert back to money</Text>
  </>;
}
const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 16 }, title: { color: '#FFF', fontSize: 20, fontWeight: '700', letterSpacing: -.4 }, balance: { flexDirection: 'row', alignItems: 'center', gap: 4 }, muted: { color: 'rgba(255,255,255,.62)', fontSize: 12 }, smallCoin: { width: 13, height: 13 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, pack: { flexBasis: '30%', flexGrow: 1, minWidth: 90, paddingHorizontal: 10, paddingTop: 14, paddingBottom: 12, borderRadius: 18, backgroundColor: 'rgba(255,255,255,.04)', borderWidth: 1, borderColor: 'rgba(255,255,255,.06)', alignItems: 'center' }, featured: { borderColor: 'rgba(156,203,255,.5)' }, disabled: { opacity: .5 }, badge: { color: '#9CCBFF', fontSize: 10, fontWeight: '700', marginBottom: 6 },
  art: { height: 46, width: 64, justifyContent: 'center', alignItems: 'center' }, artCoin: { width: 40, height: 40 }, extraCoin: { position: 'absolute', width: 28, height: 28, right: 0, bottom: 0 }, amount: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6 }, coins: { color: '#FFF', fontSize: 17, fontWeight: '700' }, bonus: { color: 'rgba(255,255,255,.4)', fontSize: 11, marginTop: 2, minHeight: 15 }, green: { color: '#8FDDAF' }, price: { marginTop: 9, paddingVertical: 7, width: '100%', borderRadius: 11, backgroundColor: 'rgba(255,255,255,.07)', alignItems: 'center' }, priceText: { color: '#FFF', fontSize: 13, fontWeight: '700' }, tax: { color: 'rgba(255,255,255,.4)', fontSize: 10, textAlign: 'center', marginTop: 6 }, total: { color: 'rgba(255,255,255,.4)', fontSize: 10, marginTop: 5 }, more: { padding: 12, alignItems: 'center' }, note: { color: 'rgba(255,255,255,.4)', fontSize: 11, lineHeight: 17, textAlign: 'center', marginTop: 14 },
});
