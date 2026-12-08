import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { api } from '../../services/api';
import { loadNotificationWeek, notificationDefinitions, notificationPayload, sheetPreferences } from '../../utils/notificationSettings';
import Svg, { Circle, Path } from 'react-native-svg';
import { SettingsBottomSheet } from './SettingsBottomSheet';
import { SettingsFeedback, SettingsToggle } from './SettingsPrimitives';
import { useSettingsResource } from './useSettingsResource';

export function NotificationSettingsSheet({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const resource = useSettingsResource(api.getNotificationSettings);
  const [week, setWeek] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const locked = useRef(false);
  const preferences = sheetPreferences(resource.data?.notificationPreferences || {});
  const role = resource.data?.role || 'fan';
  const definitions: ReadonlyArray<readonly [string, string, string]> = role === 'admin' ? [...notificationDefinitions.slice(0, 2), ['security', 'Security alerts', 'Required protection for administrator accounts']] : notificationDefinitions;
  const toggle = async (key: string, enabled: boolean) => {
    if (locked.current || !resource.data || key === 'security') return;
    locked.current = true; setBusy(true); setError('');
    const previous = resource.data;
    resource.setData({ ...previous, notificationPreferences: { ...previous.notificationPreferences, [key]: enabled } });
    try { resource.setData(await api.updateNotificationSettings(notificationPayload(previous.notificationPreferences, key, enabled, role))); onSaved(); }
    catch (failure) { resource.setData(previous); setError(failure instanceof Error ? failure.message : 'Unable to save notification settings.'); }
    finally { locked.current = false; setBusy(false); }
  };
  return <SettingsBottomSheet title={week ? 'Your first week' : 'Notifications'} busy={busy} onClose={() => week ? setWeek(false) : onClose()} pageKey={week ? 'week' : 'notifications'} closeLabel={week ? 'Back to notification settings' : 'Close notification settings'}>
    <Text accessibilityRole="header" style={s.title}>{week ? 'Your first week' : 'Notifications'}</Text>
    {week ? <FirstWeek /> : <>
      <SettingsFeedback loading={resource.loading && !resource.data} error={resource.error} retry={() => void resource.reload()} />
      {resource.data && !resource.error ? <View style={s.list}>{definitions.map(([key, title, detail]) => <View key={key} style={s.divider}><SettingsToggle title={title} detail={detail} value={key === 'security' || preferences[key] !== false} disabled={busy || resource.loading || key === 'security'} onChange={enabled => void toggle(key, enabled)} /></View>)}</View> : null}
      <SettingsFeedback error={error} />
      <Text style={s.note}>Views and shares are always silent — never a notification.</Text>
      <Pressable accessibilityRole="button" onPress={() => setWeek(true)} style={s.entry}><View style={s.flex}><Text style={s.entryTitle}>Your first week</Text><Text style={s.detail}>What we send — at most one a day</Text></View><Feather name="chevron-right" size={16} color="#777D86" /></Pressable>
    </>}
  </SettingsBottomSheet>;
}
function FirstWeek() {
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const [fetchWeek] = useState(() => async () => {
    controller.current?.abort();
    const request = new AbortController(); controller.current = request;
    const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - 6);
    return loadNotificationWeek(page => api.getNotificationWeekActivity(page, request.signal), start.toISOString(), request.signal);
  });
  const resource = useSettingsResource(fetchWeek);
  return <><Text style={s.intro}>At most one a day — and only when something real happened. Quiet day, no notification.</Text>
    <SettingsFeedback loading={resource.loading} error={resource.error ? 'Your first-week activity is unavailable right now.' : ''} retry={() => void resource.reload()} />
    {!resource.loading && !resource.error && !resource.data?.length ? <Text style={s.intro}>No activity recorded in the last seven days. Quiet day, no notification.</Text> : null}
    {(resource.data || []).map(item => <View accessible accessibilityLabel={`@seen, ${new Date(item.createdAt).toLocaleDateString()}, ${item.text}`} key={item.id} style={s.card}><LinearGradient colors={['#1B2840', '#0B1120']} style={s.icon}><View style={s.eye}><Svg width={16} height={10} viewBox="0 0 64 40" accessible={false}><Path d="M2 20C14 3 50 3 62 20C50 37 14 37 2 20Z" fill="#9CCBFF" /><Circle cx="32" cy="20" r="8.5" fill="#0A0C0F" /></Svg></View></LinearGradient><View style={s.flex}><View style={s.line}><Text style={s.brand}>@seen</Text><Text style={s.date}>{new Date(item.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</Text></View><Text style={s.cardText}>{item.text}</Text></View></View>)}
  </>;
}
const s = StyleSheet.create({
  title: { color: '#FFF', fontSize: 20, fontWeight: '700', letterSpacing: -.3, marginBottom: 4 },
  flex: { flex: 1 }, list: { marginTop: 8 }, divider: { borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,.06)' },
  note: { color: 'rgba(255,255,255,.4)', fontSize: 10, textAlign: 'center', marginTop: 12, lineHeight: 16 },
  entry: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14, paddingVertical: 13, paddingHorizontal: 14, borderRadius: 16, backgroundColor: 'rgba(156,203,255,.07)', borderWidth: 1, borderColor: 'rgba(156,203,255,.16)' },
  entryTitle: { color: '#FFF', fontSize: 13.5, fontWeight: '700' }, detail: { color: 'rgba(255,255,255,.4)', fontSize: 12, marginTop: 2 },
  intro: { color: 'rgba(255,255,255,.6)', fontSize: 14, lineHeight: 21, marginTop: 4, marginBottom: 14 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 11, marginTop: 8, paddingVertical: 11, paddingHorizontal: 13, borderRadius: 18, backgroundColor: 'rgba(255,255,255,.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,.06)' },
  icon: { width: 34, height: 34, borderRadius: 9, borderWidth: 1, borderColor: 'rgba(156,203,255,.25)', alignItems: 'center', justifyContent: 'center' }, eye: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#0B0F15', alignItems: 'center', justifyContent: 'center' },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 }, brand: { color: '#FFF', fontSize: 12.5, fontWeight: '700' }, date: { color: 'rgba(255,255,255,.4)', fontSize: 11 }, cardText: { color: '#EDEFF3', fontSize: 13, lineHeight: 19, marginTop: 1 },
});
