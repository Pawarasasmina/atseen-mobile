import { useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GiftArt } from '../GiftArt';
import { colors } from '../../theme';
import type { ProfileGift } from '../../types';

export function MyGiftsSheet({ gifts, busy, onAction, onClose }: {
  gifts: ProfileGift[];
  busy: boolean;
  onAction: (gift: ProfileGift, action: 'thank' | 'pin' | 'hide') => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = gifts.find(gift => gift.id === selectedId);
  return <Modal transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
    <View style={s.layer}>
      <Pressable accessibilityRole="button" accessibilityLabel="Close my gifts" onPress={onClose} style={s.scrim} />
      <View accessibilityViewIsModal style={[s.sheet, { marginTop: insets.top + 80, paddingBottom: Math.max(insets.bottom, 16) }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close my gifts" onPress={onClose} style={s.handleArea}><View style={s.handle} /></Pressable>
        <View style={s.heading}><Feather name="gift" size={13} color={colors.muted} /><View><Text style={s.title}>My gifts</Text><Text style={s.count}>{gifts.length} {gifts.length === 1 ? 'gift' : 'gifts'}</Text></View></View>
        <FlatList data={gifts} numColumns={3} keyExtractor={gift => gift.id} extraData={selectedId} contentContainerStyle={s.grid} showsVerticalScrollIndicator={false}
          ListEmptyComponent={<Text style={s.empty}>No gifts yet.</Text>}
          ListFooterComponent={gifts.length >= 100 ? <Text style={s.empty}>Showing your latest 100 gifts.</Text> : undefined}
          renderItem={({ item }) => <Pressable accessibilityRole="button" accessibilityLabel={`${item.name || 'Gift'} from ${item.sender?.name || 'Private supporter'}`} accessibilityState={{ selected: selectedId === item.id }} onPress={() => setSelectedId(selectedId === item.id ? null : item.id)} style={s.tile}>
            <GiftArt gift={{ ...item, name: item.name || 'Gift', stars: item.stars || 0 }} size={88} />
            <Text numberOfLines={1} style={s.name}>{item.name || 'Gift'}</Text>
            <Text numberOfLines={1} style={s.sender}>{item.sender?.username || item.sender?.name || 'Private supporter'}{item.visibility === 'RECIPIENT_ONLY' ? ' · private' : ''}{item.hiddenFromProfile ? ' · hidden' : ''}</Text>
          </Pressable>} />
        {selected ? <View style={s.actions}><Text numberOfLines={1} style={s.selectedName}>{selected.name}</Text><View style={s.actionRow}>
          <Pressable disabled={busy || Boolean(selected.thankedAt) || (selected.source === 'Dream' && selected.visibility === 'RECIPIENT_ONLY')} onPress={() => onAction(selected, 'thank')} style={s.action}><Text style={s.actionText}>{selected.source === 'Dream' && selected.visibility === 'RECIPIENT_ONLY' ? 'Private' : selected.thankedAt ? 'Thanked' : 'Thank'}</Text></Pressable>
          <Pressable disabled={busy} onPress={() => onAction(selected, 'pin')} style={s.action}><Text style={s.actionText}>{selected.featuredOnProfile ? 'Unpin' : 'Pin'}</Text></Pressable>
          <Pressable disabled={busy} onPress={() => onAction(selected, 'hide')} style={s.action}><Text style={s.actionText}>{selected.hiddenFromProfile ? 'Show' : 'Hide'}</Text></Pressable>
        </View></View> : null}
      </View>
    </View>
  </Modal>;
}

const s = StyleSheet.create({
  layer: { flex: 1, justifyContent: 'flex-end' },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,.65)' },
  sheet: { flex: 1, backgroundColor: '#0C0F13', borderTopLeftRadius: 20, borderTopRightRadius: 20, overflow: 'hidden' },
  handleArea: { height: 32, alignItems: 'center', justifyContent: 'center' },
  handle: { width: 32, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,.28)' },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 22, paddingTop: 5, paddingBottom: 18 },
  title: { color: colors.text, fontSize: 14, fontWeight: '700' },
  count: { color: colors.faint, fontSize: 10, marginTop: 4 },
  grid: { paddingHorizontal: 16, paddingBottom: 16 },
  tile: { width: '33.333333%', alignItems: 'center', paddingHorizontal: 4, paddingTop: 4, paddingBottom: 28 },
  name: { color: colors.text, fontSize: 10, fontWeight: '600', marginTop: 10, maxWidth: '100%' },
  sender: { color: colors.faint, fontSize: 9, marginTop: 3, maxWidth: '100%' },
  empty: { color: colors.faint, textAlign: 'center', paddingVertical: 24, fontSize: 12 },
  actions: { borderTopWidth: 1, borderTopColor: colors.line, paddingHorizontal: 22, paddingTop: 12 },
  selectedName: { color: colors.text, fontSize: 12, fontWeight: '600' },
  actionRow: { flexDirection: 'row', gap: 24 },
  action: { paddingVertical: 14, minWidth: 48 },
  actionText: { color: colors.blue, fontSize: 12, fontWeight: '600' },
});
