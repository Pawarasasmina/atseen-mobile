import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { UnifiedProfile } from '../../types';
import { colors } from '../../theme';
export function ProfileStarter({ data, onPhoto, onStatus, onSeen }: { data: UnifiedProfile; onPhoto: () => void; onStatus: () => void; onSeen: () => void }) {
  const steps = [
    { key: 'photo', title: 'Add a profile photo', detail: 'People follow faces', icon: 'user' as const, done: Boolean(data.profile.avatar), action: onPhoto },
    { key: 'status', title: 'Set your status', detail: 'What you are up to', icon: 'message-circle' as const, done: Boolean(data.profile.activeStatus?.label), action: onStatus },
    { key: 'seen', title: 'Post your first Seen', detail: 'Share a moment from your life', icon: 'file-text' as const, done: Boolean(data.seens?.length), action: onSeen },
  ];
  const completed = steps.filter(step => step.done).length;
  if (!data.viewerCapabilities?.isOwner || completed === 3) return null;
  return <View style={s.section}><View style={s.heading}><Text style={s.title}>Get started</Text><Text style={s.count}>{completed} of 3</Text></View><View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 3, now: completed }} style={s.track}><View style={[s.fill, { width: `${completed / 3 * 100}%` }]} /></View><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.cards}>{steps.map(step => <Pressable accessibilityRole="button" accessibilityLabel={step.title} disabled={step.done} key={step.key} onPress={step.action} style={s.card}><View style={s.icon}><Feather name={step.done ? 'check' : step.icon} size={17} color={colors.blue} /></View><Text style={s.cardTitle}>{step.title}</Text><Text style={s.detail}>{step.detail}</Text><Text style={s.start}>{step.done ? 'Done' : 'Start ›'}</Text></Pressable>)}</ScrollView></View>;
}
const s = StyleSheet.create({ section: { marginTop: 18, marginBottom: 6 }, heading: { flexDirection: 'row', alignItems: 'baseline', gap: 8 }, title: { color: colors.text, fontSize: 15, fontWeight: '800' }, count: { color: colors.faint, fontSize: 12 }, track: { height: 3, backgroundColor: '#FFFFFF14', marginTop: 10, marginBottom: 16 }, fill: { height: 3, backgroundColor: colors.blue }, cards: { gap: 12, paddingRight: 12 }, card: { width: 160, minHeight: 150, padding: 14, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: '#121619' }, icon: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#9CCBFF12', alignItems: 'center', justifyContent: 'center', marginBottom: 14 }, cardTitle: { color: colors.text, fontSize: 13, fontWeight: '700' }, detail: { color: colors.faint, fontSize: 11, lineHeight: 16, marginTop: 3 }, start: { color: colors.blue, fontSize: 12, fontWeight: '700', marginTop: 12 } });
