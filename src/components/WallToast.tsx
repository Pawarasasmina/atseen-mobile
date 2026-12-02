import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, DeviceEventEmitter, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export function showWallToast(message: string) {
  DeviceEventEmitter.emit('wall:toast', message);
}

export function WallToast() {
  const [message, setMessage] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const insets = useSafeAreaInsets();
  useEffect(() => {
    const listener = DeviceEventEmitter.addListener('wall:toast', (text: string) => {
      if (timer.current) clearTimeout(timer.current);
      setMessage(text);
      AccessibilityInfo.announceForAccessibility(text);
      timer.current = setTimeout(() => setMessage(''), 2600);
    });
    return () => { listener.remove(); if (timer.current) clearTimeout(timer.current); };
  }, []);
  return message ? <View pointerEvents="none" style={[s.overlay, { top: insets.top + 18 }]}><View style={s.pill}><Text style={s.text}>{message}</Text></View></View> : null;
}
const s = StyleSheet.create({
  overlay: { position: 'absolute', left: 16, right: 16, alignItems: 'center', zIndex: 1000, elevation: 20 },
  pill: { borderRadius: 24, paddingHorizontal: 16, paddingVertical: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,.1)', backgroundColor: '#181D25' },
  text: { color: '#EDEFF3', fontSize: 12, fontWeight: '700', textAlign: 'center' },
});
