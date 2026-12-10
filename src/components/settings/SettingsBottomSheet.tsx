import { useEffect, useRef, type ComponentRef, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export function SettingsBottomSheet({ title, busy, onClose, children, pageKey, showScrollIndicator = false, closeLabel = 'Close account ownership and control', visible = true, onDismiss }: { visible?: boolean; onDismiss?: () => void; title: string; busy: boolean; onClose: () => void; children: ReactNode; pageKey: string; closeLabel?: string; showScrollIndicator?: boolean }) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => { scroll.current?.scrollTo({ y: 0, animated: false }); }, [pageKey]);
  return <Modal visible={visible} onDismiss={onDismiss} transparent animationType="fade" statusBarTranslucent onRequestClose={() => { if (!busy) onClose(); }}>
    <View style={s.layer}><Pressable accessibilityRole="button" accessibilityLabel={closeLabel} disabled={busy} onPress={onClose} style={s.dim} />
      <View accessibilityViewIsModal accessibilityLabel={title} style={[s.sheet, { maxHeight: height * .88 }]}>
        <ScrollView ref={scroll} bounces={false} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={showScrollIndicator} style={{ flexGrow: 0 }} contentContainerStyle={[s.content, { paddingBottom: 36 + insets.bottom }]}>
          <View accessible={false} style={s.handle} />{children}
        </ScrollView>
      </View>
    </View>
  </Modal>;
}
const s = StyleSheet.create({
  layer: { flex: 1, justifyContent: 'flex-end' }, dim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(0,0,0,.6)' },
  sheet: { position: 'relative', zIndex: 1, backgroundColor: '#0A0C0F', borderTopLeftRadius: 16, borderTopRightRadius: 16, overflow: 'hidden' },
  content: { paddingTop: 8, paddingHorizontal: 20 }, handle: { width: 32, height: 4, borderRadius: 4, backgroundColor: 'rgba(255,255,255,.28)', alignSelf: 'center', marginTop: 4, marginBottom: 16 },
});
