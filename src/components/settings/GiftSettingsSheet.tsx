import { COIN_IMAGE } from '../CoinIcon';
import { useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { api, resolveMediaUrl } from '../../services/api';
import { giftCollections, toggleGiftCollection, type GiftPreference } from '../../utils/monetizationPresentation';
import { SettingsBottomSheet } from './SettingsBottomSheet';
import { SettingsFeedback } from './SettingsPrimitives';
import { useSettingsResource } from './useSettingsResource';

export function GiftSettingsSheet({ onClose, onSaved }: { onClose: () => void; onSaved: (gifts: GiftPreference[]) => void }) {
  const resource = useSettingsResource(api.getGiftSettings);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const locked = useRef(false);
  const collections = giftCollections(resource.data?.gifts || []);
  const toggle = async (id: string) => {
    if (locked.current || !resource.data || resource.loading || resource.error) return;
    locked.current = true; setBusy(true); setError('');
    try {
      const gifts = toggleGiftCollection(resource.data.gifts, id);
      await api.updateGiftSettings(gifts.filter(gift => gift.enabled).map(gift => gift.id));
      resource.setData({ gifts }); onSaved(gifts);
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to update gifts. Please try again.'); }
    finally { locked.current = false; setBusy(false); }
  };
  return <SettingsBottomSheet title="Gifts" busy={busy} onClose={onClose} closeLabel="Close gift settings" pageKey="gift-collections">
    <Text accessibilityRole="header" style={s.title}>Gifts</Text>
    <Text style={s.subtitle}>What fans can send you — coins go to your balance</Text>
    <SettingsFeedback loading={resource.loading} error={resource.error} retry={() => void resource.reload()} />
    {resource.data && !resource.error ? <View style={s.collections}>{collections.map((collection, index) => {
      const preview = collection.gifts[0], enabled = collection.gifts.every(gift => gift.enabled);
      const minimum = Math.min(...collection.gifts.map(gift => gift.stars)), maximum = Math.max(...collection.gifts.map(gift => gift.stars));
      const uri = resolveMediaUrl(preview.imageUrl || preview.image || '');
      return <Pressable key={collection.id} accessibilityRole="switch" accessibilityLabel={collection.name} accessibilityState={{ checked: enabled, disabled: busy || resource.loading }} disabled={busy || resource.loading} onPress={() => void toggle(collection.id)} style={[s.row, index > 0 && s.divider]}>
        <View style={s.preview}>{uri ? <Image source={{ uri }} resizeMode="contain" style={{ width: 32, height: 32, transform: [{ translateX: 32 * (preview.imagePositionX || 0) / 100 }, { translateY: 32 * (preview.imagePositionY || 0) / 100 }, { scale: (preview.displayScale || 100) / 100 }] }} /> : null}</View>
        <View style={s.copy}><Text style={s.name}>{collection.name}</Text><View style={s.price}><Text style={s.detail}>{collection.gifts.length} ·</Text><Image source={COIN_IMAGE} style={s.coin} /><Text style={s.detail}>{minimum.toLocaleString()}{maximum !== minimum ? `–${maximum.toLocaleString()}` : ''}</Text></View></View>
        <View accessible={false} style={[s.toggle, enabled && s.toggleOn]}><View style={[s.knob, enabled && s.knobOn]} /></View>
      </Pressable>;
    })}{collections.length ? <Text style={s.footer}>{collections.filter(collection => collection.gifts.every(gift => gift.enabled)).length}/{collections.length} collections on · The Vault is where legends live</Text> : <Text style={s.detail}>No gifts are available right now.</Text>}</View> : null}
    {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
  </SettingsBottomSheet>;
}
const s = StyleSheet.create({
  title: { color: '#FFF', fontSize: 16, fontWeight: '700', lineHeight: 22 }, subtitle: { color: 'rgba(255,255,255,.4)', fontSize: 11, lineHeight: 17, marginTop: 4 },
  collections: { marginTop: 12 }, row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, minHeight: 63 }, divider: { borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,.08)' },
  preview: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }, copy: { flex: 1, minWidth: 0 }, name: { color: '#FFF', fontSize: 13.5, fontWeight: '700', lineHeight: 20 },
  price: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 3 }, detail: { color: 'rgba(255,255,255,.4)', fontSize: 12, lineHeight: 18 }, coin: { width: 12, height: 12, resizeMode: 'contain' },
  toggle: { width: 48, height: 28, padding: 4, borderRadius: 16, backgroundColor: 'rgba(255,255,255,.15)' }, toggleOn: { backgroundColor: '#9CCBFF' }, knob: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#0A0C0F' }, knobOn: { alignSelf: 'flex-end' },
  footer: { borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,.08)', paddingTop: 12, color: 'rgba(255,255,255,.35)', fontSize: 10, lineHeight: 16, textAlign: 'center' }, error: { color: '#FF969D', fontSize: 12, lineHeight: 19, marginTop: 12 },
});
