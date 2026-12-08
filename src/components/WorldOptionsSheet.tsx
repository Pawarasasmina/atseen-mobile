import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export function WorldOptionsSheet({ first, onClose, onShare, onGift, onManage, onReport }: { first: string; onClose: () => void; onShare: () => void; onGift?: () => void; onManage?: () => void; onReport?: () => void }) {
  const insets = useSafeAreaInsets(), offset = useRef(new Animated.Value(35)).current;
  useEffect(() => { const animation = Animated.timing(offset, { toValue: 0, duration: 220, useNativeDriver: true }); animation.start(); return () => animation.stop(); }, [offset]);
  const rows = [{ label: 'Share this World', action: onShare }, ...(onGift ? [{ label: `Send ${first} a gift`, action: onGift }] : []), ...(onManage ? [{ label: 'Manage membership', action: onManage }] : []), ...(onReport ? [{ label: 'Report', action: onReport }] : [])];
  return <View style={s.overlay}><Pressable accessibilityLabel="Close World options" onPress={onClose} style={StyleSheet.absoluteFill} /><Animated.View accessibilityViewIsModal style={[s.sheet, { paddingBottom: Math.max(insets.bottom, 22), transform: [{ translateY: offset }] }]}><View style={s.handle} />{rows.map(row => <Pressable accessibilityRole="menuitem" key={row.label} onPress={() => { onClose(); row.action(); }} style={s.row}><Text style={[s.text, row.label === 'Report' && s.danger]}>{row.label}</Text></Pressable>)}</Animated.View></View>;
}
const s = StyleSheet.create({ overlay: { ...StyleSheet.absoluteFill, zIndex: 40, justifyContent: 'flex-end', backgroundColor: '#0009' }, sheet: { backgroundColor: '#1C232E', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 28 }, handle: { width: 32, height: 4, borderRadius: 2, backgroundColor: '#555C66', alignSelf: 'center', marginTop: 11, marginBottom: 14 }, row: { paddingVertical: 17, paddingHorizontal: 10 }, text: { color: '#F0F6FF', fontSize: 14, fontWeight: '700' }, danger: { color: '#FF5268' } });
