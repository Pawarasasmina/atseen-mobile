import { useEffect, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { api } from '../../services/api';
import { activeLibraryMembership } from '../../utils/libraryPresentation';
import { subscriptionRowDetail } from '../../utils/settingsPresentation';
import { Avatar } from '../Avatar';
import { WorldMembershipFlow } from '../profile/WorldMembershipFlow';
import { SettingsBottomSheet } from './SettingsBottomSheet';
import { SettingsFeedback, settingsStyles } from './SettingsPrimitives';
import { useSettingsResource } from './useSettingsResource';

export function SubscriptionsSheet({ onClose, onSaved, onWallet }: { onClose: () => void; onSaved: () => void; onWallet: () => void }) {
  const memberships = useSettingsResource(api.getSettingsMemberships);
  const [selected, setSelected] = useState<string | null>(null);
  useEffect(() => {
    const listener = AppState.addEventListener('change', state => { if (state === 'active') void memberships.reload(); });
    return () => listener.remove();
  }, [memberships.reload]);
  const items = (memberships.data?.items || []).filter(item => activeLibraryMembership(item));
  const saved = () => { void memberships.reload(); onSaved(); };
  // Unmount the sheet while the full-screen flow is visible so native modal
  // presentation and Android back always target the current membership screen.
  if (selected) return <WorldMembershipFlow membershipId={selected} onClose={() => { setSelected(null); void memberships.reload(); }} onSaved={saved} onWallet={onWallet} />;
  return <SettingsBottomSheet title="Subscriptions" closeLabel="Close subscriptions" busy={false} pageKey="subscriptions" onClose={onClose}>
    <Text accessibilityRole="header" style={settingsStyles.title}>Subscriptions</Text>
    <SettingsFeedback loading={memberships.loading} error={memberships.error} retry={() => void memberships.reload()} />
    {!memberships.error ? <>
      {items.length ? <View style={s.group}>{items.map(item => {
        const title = item.premiumPublication?.title || item.title || `${(item.creator?.name || item.creator?.displayName || 'Creator').split(' ')[0]}'s World`;
        return <Pressable accessibilityRole="button" key={item.id} onPress={() => setSelected(item.id)} style={({ pressed }) => [s.row, pressed && { opacity: .65 }]}>
          <Avatar user={{ ...item.creator, avatar: item.creator?.avatarUrl || item.creator?.avatar }} size={40} />
          <View style={s.copy}><Text style={s.title}>{title}</Text><Text style={s.detail}>{subscriptionRowDetail(item)}</Text></View>
          <Feather name="chevron-right" size={17} color="#62676F" />
        </Pressable>;
      })}</View> : !memberships.loading ? <Text style={settingsStyles.paragraph}>You’re not in any Worlds yet. When you join one, you can manage or cancel it here.</Text> : null}
      <Text style={s.footnote}>We remind you 3 days before every renewal. Cancel anytime — access stays until the end of the period.</Text>
    </> : null}
  </SettingsBottomSheet>;
}

const s = StyleSheet.create({
  group: { marginTop: 16, borderRadius: 16, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,.035)' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,.08)' },
  copy: { flex: 1, minWidth: 0 }, title: { color: '#FFF', fontSize: 14, fontWeight: '600', lineHeight: 21 },
  detail: { color: 'rgba(255,255,255,.4)', fontSize: 12.5, lineHeight: 19, marginTop: 3 },
  footnote: { color: 'rgba(255,255,255,.4)', fontSize: 11.5, lineHeight: 18, marginTop: 12, marginHorizontal: 4 },
});
