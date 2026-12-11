import { SeenEye } from './SeenEye';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme';

export function BrandMark() { return <View style={styles.row}><SeenEye color={colors.blue} size={25} /><Text style={styles.text}>@seen</Text></View>; }
const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: 9 }, text: { color: colors.text, fontSize: 27, fontWeight: '900', letterSpacing: -1 } });
