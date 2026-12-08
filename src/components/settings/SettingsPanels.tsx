import { useRef, useState } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';
import { api } from '../../services/api';
import type { AccountSettings } from '../../services/settingsTypes';
import { SettingsButton as Button, SettingsFeedback as Feedback, SettingsRow as Row, SettingsSection as Section, SettingsToggle as Toggle, settingsStyles as s } from './SettingsPrimitives';
import { useSettingsResource } from './useSettingsResource';

type Actions = { busy: boolean; run: (action: () => Promise<void>) => Promise<void>; onSaved: () => void; openWeb: (path: string) => void };
export function AiPanel() {
  const status = useSettingsResource(api.getAiStatus);
  return <><Section title="AI-assisted Seens" /><Text style={s.paragraph}>Create a Seen with AI assistance. Review and edit the result before publishing.</Text><Feedback {...status} retry={() => void status.reload()} />{status.data ? <>{[['Remaining today', status.data.remaining], ['Daily limit', status.data.dailyLimit], ['Tries per Seen', status.data.maxTriesPerSeen], ['Resets', new Date(status.data.resetAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })]].map(([title, detail]) => <View key={title} style={s.row}><Text style={[s.rowTitle, s.copy]}>{title}</Text><Text style={s.blue}>{detail}</Text></View>)}</> : null}<Section title="You stay in control" /><Text style={s.paragraph}>AI does not publish on your behalf. The limits shown here come from your account.</Text></>;
}

export { AccountPreferencesPanel } from './AccountPreferencesPanel';

export { ContentPanel } from './ContentPreferencesPanel';

export function SubscriptionsPanel({ busy, run, onSaved, membershipId }: Actions & { membershipId?: string }) {
  const resource = useSettingsResource(api.getSettingsMemberships);
  const command = useRef<{ id: string; renew: boolean; key: string } | null>(null);
  return <><Feedback {...resource} retry={() => void resource.reload()} />{resource.data?.items.length === 0 ? <Text style={s.paragraph}>No subscriptions yet.</Text> : null}{resource.data?.items.filter(item => !membershipId || item.id === membershipId).map(item => {
    const active = ['ACTIVE', 'CANCEL_AT_PERIOD_END'].includes(item.status) && new Date(item.currentPeriodEnd).getTime() > Date.now();
    const renew = item.status === 'CANCEL_AT_PERIOD_END' || !item.autoRenew;
    return <View key={item.id}><Section title={item.title || item.premiumPublication?.title || 'World subscription'} /><Text style={s.paragraph}>{item.starsPerPeriod.toLocaleString()} coins · {active ? item.autoRenew && item.status === 'ACTIVE' ? 'Renews' : 'Access until' : item.status.replace(/_/g, ' ')} {new Date(item.currentPeriodEnd).toLocaleDateString()}</Text>{active ? <Button title={renew ? 'Resume renewal' : 'Cancel renewal'} disabled={busy || Boolean(resource.error)} onPress={() => Alert.alert(renew ? 'Resume this subscription?' : 'Cancel renewal?', renew ? 'Automatic renewal will be enabled again.' : 'You keep access until the end of your current period. No further renewal will be charged.', [{ text: 'Keep current state', style: 'cancel' }, { text: renew ? 'Resume renewal' : 'Confirm cancellation', onPress: () => void run(async () => {
      if (command.current?.id !== item.id || command.current.renew !== renew) command.current = { id: item.id, renew, key: `mobile-membership-${Date.now()}-${Math.random().toString(36).slice(2)}` };
      await api.setMembershipRenewal(item.id, renew, command.current.key);
      command.current = null; await resource.reload(); onSaved();
    }) }])} /> : null}</View>;
  })}</>;
}
