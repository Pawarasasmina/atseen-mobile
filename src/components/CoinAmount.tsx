import { COIN_IMAGE } from './CoinIcon';
import { Image, StyleSheet, Text, View } from 'react-native';

export function CoinAmount({ color = '#FFFFFF', size = 13, value }: { color?: string; size?: number; value: number }) {
  return <View style={s.row}><Image resizeMode="contain" source={COIN_IMAGE} style={{ width: size, height: size }} /><Text style={[s.value, { color, fontSize: size }]}>{Number(value || 0).toLocaleString()}</Text></View>;
}

const s = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: 3 }, value: { fontWeight: '900', lineHeight: 17 } });
